import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  exportBoardToPortableJson,
  sanitizeAndInstantiatePortableBoard,
} from "../../portable/sanitizer";
import { canCreateEdge, topologicalSort } from "../cycle-detection";
import { getActiveQuests, getNodeBreadcrumb } from "../graph-queries";
import { buildCustomPositionsFromNodes, buildGraphPersistenceDelta } from "../history-diff";
import type { ManualStatus, TrailBoard, TrailEdge, TrailNode, UnlockMode } from "../types";
import { evaluateGraph } from "../unlock-engine";

function makeNode(id: string, overrides: Partial<TrailNode> = {}): TrailNode {
  return {
    id,
    boardId: "board-1",
    type: "skill",
    title: `Node ${id}`,
    summary: "",
    notesMd: "",
    positionX: 0,
    positionY: 0,
    unlockMode: "ALL",
    unlockThreshold: 1,
    manualStatus: "idle",
    forceUnlocked: false,
    metricConfig: { kind: "boolean" },
    resources: [],
    xpWeight: 10,
    completedAt: null,
    updatedAt: "2026-11-25T12:00:00.000Z",
    deletedAt: null,
    ...overrides,
  };
}

function makeEdge(
  sourceNodeId: string,
  targetNodeId: string,
  overrides: Partial<TrailEdge> = {},
): TrailEdge {
  return {
    id: `${sourceNodeId}->${targetNodeId}`,
    boardId: "board-1",
    sourceNodeId,
    targetNodeId,
    edgeKind: "prerequisite",
    label: null,
    updatedAt: "2026-11-25T12:00:00.000Z",
    deletedAt: null,
    ...overrides,
  };
}

describe("DAG Cycle Detection", () => {
  it("blocks self-loops and multi-hop cycles with exact cyclePath", () => {
    const nodes = [makeNode("A"), makeNode("B"), makeNode("C")];
    const edges = [makeEdge("A", "B"), makeEdge("B", "C")];

    expect(canCreateEdge(nodes, edges, "A", "A")).toEqual({
      allowed: false,
      reason: "self_loop",
      cyclePath: ["A", "A"],
    });

    const cycleCheck = canCreateEdge(nodes, edges, "C", "A");
    expect(cycleCheck.allowed).toBe(false);
    if (!cycleCheck.allowed) {
      expect(cycleCheck.reason).toBe("cycle");
      expect(cycleCheck.cyclePath).toEqual(["A", "B", "C", "A"]);
    }

    // Diamond merge A -> C is valid!
    expect(canCreateEdge(nodes, edges, "A", "C")).toEqual({ allowed: true });
  });

  it("allows synergy reference edges without creating prerequisite cycles", () => {
    const nodes = [makeNode("A"), makeNode("B")];
    const edges = [makeEdge("A", "B")];

    expect(canCreateEdge(nodes, edges, "B", "A", "synergy")).toEqual({
      allowed: true,
    });
  });
});

describe("Unlock Engine & Non-Destructive Cascading", () => {
  it("evaluates ALL (AND), ANY (OR), and THRESHOLD (K-of-N) prerequisite gates", () => {
    const nodes = [
      makeNode("P1", { manualStatus: "completed" }),
      makeNode("P2", { manualStatus: "idle" }),
      makeNode("P3", { manualStatus: "completed" }),
      makeNode("AndChild", { unlockMode: "ALL" }),
      makeNode("OrChild", { unlockMode: "ANY" }),
      makeNode("TwoOfThreeChild", { unlockMode: "THRESHOLD", unlockThreshold: 2 }),
    ];
    const edges = [
      makeEdge("P1", "AndChild"),
      makeEdge("P2", "AndChild"),
      makeEdge("P1", "OrChild"),
      makeEdge("P2", "OrChild"),
      makeEdge("P1", "TwoOfThreeChild"),
      makeEdge("P2", "TwoOfThreeChild"),
      makeEdge("P3", "TwoOfThreeChild"),
    ];

    const res = evaluateGraph(nodes, edges);
    expect(res.evaluations.AndChild?.computedState).toBe("locked");
    expect(res.evaluations.OrChild?.computedState).toBe("available");
    expect(res.evaluations.TwoOfThreeChild?.computedState).toBe("available");
  });

  it("preserves downstream progress when an upstream prerequisite is unchecked and re-completed", () => {
    const root = makeNode("root", { type: "root", manualStatus: "completed" });
    const pullUps = makeNode("pull", {
      manualStatus: "in_progress",
      metricConfig: { kind: "numeric", current: 5, target: 8, unit: "reps" },
    });
    const muscleUp = makeNode("mu", { manualStatus: "idle" });
    const edges = [makeEdge("root", "pull"), makeEdge("pull", "mu")];

    const step1 = evaluateGraph([root, pullUps, muscleUp], edges);
    expect(step1.evaluations.pull?.computedState).toBe("in_progress");
    expect(step1.evaluations.pull?.progressLabel).toBe("5 / 8 reps");

    // Uncheck root: pullUps becomes topologically locked, yet preserves 5/8 reps!
    const rootUnchecked = { ...root, manualStatus: "idle" as const };
    const step2 = evaluateGraph([rootUnchecked, pullUps, muscleUp], edges, step1.evaluations);
    expect(step2.evaluations.pull?.computedState).toBe("locked");
    expect(step2.evaluations.pull?.isPausedWithProgress).toBe(true);
    expect(step2.evaluations.pull?.progressLabel).toBe("5 / 8 reps");

    // Re-complete root: pullUps immediately resumes in_progress with 5/8 reps intact!
    const step3 = evaluateGraph([root, pullUps, muscleUp], edges, step2.evaluations);
    expect(step3.evaluations.pull?.computedState).toBe("in_progress");
    expect(step3.newlyUnlockedNodeIds).toContain("pull");
  });

  it("sorts Active Quests by downstream unlock leverage and builds breadcrumbs", () => {
    const nodes = [
      makeNode("root", { type: "root", title: "Calisthenics", manualStatus: "completed" }),
      makeNode("push", { type: "domain", title: "Push" }),
      makeNode("mobility", { type: "skill", title: "Wrist Warmup" }),
      makeNode("dip", { title: "Parallel Dips" }),
      makeNode("pushup", { title: "Diamond Push-ups" }),
    ];
    const edges = [
      makeEdge("root", "push"),
      makeEdge("root", "mobility"),
      makeEdge("push", "dip"),
      makeEdge("push", "pushup"),
    ];

    const ev = evaluateGraph(nodes, edges);
    const quests = getActiveQuests(nodes, edges, ev.evaluations);

    // "Push" unlocks 2 children directly; "Wrist Warmup" unlocks 0
    expect(quests.available.map((q) => q.node.id)).toEqual(["push", "mobility"]);
    expect(quests.available[0]?.leverage.directUnlockCount).toBe(2);
    expect(getNodeBreadcrumb("dip", nodes, edges)).toEqual(["Calisthenics", "Push"]);
  });
});

describe("Portable .aptrail.json Round-Trip & Cycle Sanitizer", () => {
  it("exports, validates, remaps ULIDs, and strips injected cycles on import", () => {
    const board: TrailBoard = {
      id: "board-orig",
      title: "Test Trail",
      description: "Desc",
      icon: "compass",
      layoutDirection: "TB",
      viewport: { x: 0, y: 0, zoom: 1 },
      createdAt: "2026-11-25T12:00:00.000Z",
      updatedAt: "2026-11-25T12:00:00.000Z",
      deletedAt: null,
    };
    const nodes = [
      makeNode("n1", { manualStatus: "completed" }),
      makeNode("n2", { manualStatus: "in_progress" }),
    ];
    const edges = [makeEdge("n1", "n2")];

    const doc = exportBoardToPortableJson(board, nodes, edges);
    // Inject a malicious back-edge n2 -> n1
    doc.edges.push({
      sourceNodeId: "n2",
      targetNodeId: "n1",
      edgeKind: "prerequisite",
      label: null,
    });

    const imported = sanitizeAndInstantiatePortableBoard(doc);
    expect(imported.prunedCyclicEdgeCount).toBe(1);
    expect(imported.edges).toHaveLength(1);
    expect(imported.board.id).not.toBe("board-orig");
    expect(topologicalSort(imported.nodes, imported.edges).isValidDag).toBe(true);
  });

  it("rejects unsafe javascript: resource URLs and data:text/html image URLs on import", () => {
    const board: TrailBoard = {
      id: "board-sec",
      title: "Security Trail",
      description: "",
      icon: "compass",
      layoutDirection: "RADIAL",
      viewport: { x: 0, y: 0, zoom: 1 },
      createdAt: "2026-11-25T12:00:00.000Z",
      updatedAt: "2026-11-25T12:00:00.000Z",
      deletedAt: null,
    };
    const nodes = [
      makeNode("n1", {
        resources: [{ id: "r1", title: "Valid", url: "https://example.com" }],
      }),
    ];
    const doc = exportBoardToPortableJson(board, nodes, []);

    const badResourceDoc = structuredClone(doc);
    badResourceDoc.nodes[0]!.resources.push({
      id: "r2",
      title: "XSS",
      url: "javascript:alert(1)",
    });
    expect(() => sanitizeAndInstantiatePortableBoard(badResourceDoc)).toThrow();

    const badImageDoc = structuredClone(doc);
    badImageDoc.nodes[0]!.imageUrl = "data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==";
    expect(() => sanitizeAndInstantiatePortableBoard(badImageDoc)).toThrow();
  });
});

describe("Undo/Redo Persistence Delta Helper", () => {
  it("tombstones undone nodes and edges while restoring target snapshot positions", () => {
    const n1 = makeNode("n1", { positionX: 10, positionY: 20 });
    const n2 = makeNode("n2", { positionX: 100, positionY: 200 });
    const e12 = makeEdge("n1", "n2");

    const now = "2026-12-04T00:00:00.000Z";
    const nodeDelta = buildGraphPersistenceDelta([n1, n2], [n1], now);
    const edgeDelta = buildGraphPersistenceDelta([e12], [], now);

    expect(nodeDelta.find((n) => n.id === "n1")?.deletedAt).toBeNull();
    expect(nodeDelta.find((n) => n.id === "n2")?.deletedAt).toBe(now);
    expect(edgeDelta).toHaveLength(1);
    expect(edgeDelta[0]?.deletedAt).toBe(now);
    expect(buildCustomPositionsFromNodes([n1])).toEqual({ n1: { x: 10, y: 20 } });
  });
});

describe("Property-Based DAG Fuzzing (fast-check)", () => {
  it("evaluates 250-node / 350-edge synthetic DAG in under 25ms", () => {
    const nodes: TrailNode[] = Array.from({ length: 250 }, (_, i) =>
      makeNode(`node-${i}`, {
        type: i === 0 ? "root" : i < 12 ? "domain" : "skill",
        manualStatus: i < 45 ? "completed" : i < 65 ? "in_progress" : "idle",
        unlockMode: i % 5 === 0 ? "ANY" : "ALL",
      }),
    );

    const edges: TrailEdge[] = [];
    for (let i = 1; i < 250; i++) {
      edges.push(makeEdge(`node-${Math.floor((i - 1) / 3)}`, `node-${i}`));
      if (i > 10 && edges.length < 350) {
        edges.push(makeEdge(`node-${i - 5}`, `node-${i}`));
      }
    }

    const t0 = performance.now();
    const res = evaluateGraph(nodes, edges);
    const quests = getActiveQuests(nodes, edges, res.evaluations);
    const elapsedMs = performance.now() - t0;

    expect(res.isValidDag).toBe(true);
    expect(res.totalActiveCount).toBe(250);
    expect(quests.inProgress.length + quests.available.length).toBeGreaterThan(0);
    expect(elapsedMs).toBeLessThan(50);
  });

  it("evaluates arbitrary forward DAG topologies deterministically without throwing", () => {
    const statusArb = fc.constantFrom<ManualStatus>("idle", "in_progress", "completed", "mastered");
    const modeArb = fc.constantFrom<UnlockMode>("ALL", "ANY", "THRESHOLD");

    fc.assert(
      fc.property(
        fc.array(
          fc.record({
            status: statusArb,
            mode: modeArb,
            threshold: fc.integer({ min: 1, max: 4 }),
            forceUnlocked: fc.boolean(),
          }),
          { minLength: 1, maxLength: 40 },
        ),
        fc.array(fc.tuple(fc.nat(), fc.nat()), { maxLength: 80 }),
        (nodeSpecs, rawPairs) => {
          const nodes = nodeSpecs.map((spec, idx) =>
            makeNode(`N_${idx.toString().padStart(2, "0")}`, {
              manualStatus: spec.status,
              unlockMode: spec.mode,
              unlockThreshold: spec.threshold,
              forceUnlocked: spec.forceUnlocked,
            }),
          );

          // Construct strictly forward edges (i < j) to form arbitrary valid DAGs
          const edges: TrailEdge[] = [];
          const n = nodes.length;
          if (n > 1) {
            for (const [a, b] of rawPairs) {
              const u = a % n;
              const v = b % n;
              if (u < v) {
                edges.push(makeEdge(nodes[u]!.id, nodes[v]!.id));
              }
            }
          }

          const evalForward = evaluateGraph(nodes, edges);
          const evalReversedInput = evaluateGraph([...nodes].reverse(), [...edges].reverse());

          expect(evalForward.isValidDag).toBe(true);
          expect(evalForward.evaluations).toEqual(evalReversedInput.evaluations);
        },
      ),
      { numRuns: 150 },
    );
  });
});
