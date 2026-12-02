import { describe, expect, it } from "vitest";
import { parseOutlineToPortableDoc } from "../../portable/outline-parser";
import { sanitizeAndInstantiatePortableBoard } from "../../portable/sanitizer";
import { evaluateGraph } from "../unlock-engine";

describe("Outline Goal-Map Parser", () => {
  it("parses a deeply nested multi-path outline into a valid DAG", () => {
    const outline = [
      "- Main Goal",
      "  - 1st Path",
      "    - Child Path A1",
      "    - Child Path A2",
      "  - 2nd Path",
      "    - Child Path B1",
      "    - Child Path B2",
      "      - Deep Path C1",
      "        - Deep Path D1",
      "      - Deep Path C2",
      "        - Deep Path D2",
      "          - Deep Path E1",
    ].join("\n");

    const parsed = parseOutlineToPortableDoc(outline);
    expect(parsed).not.toBeNull();
    expect(parsed!.document.board.title).toBe("Main Goal");
    expect(parsed!.nodeCount).toBe(12);
    expect(parsed!.maxDepth).toBe(6);

    const { nodes, edges } = parsed!.document;
    expect(nodes[0]?.type).toBe("root");
    expect(nodes[1]?.type).toBe("domain");
    expect(nodes[2]?.type).toBe("skill");
    expect(edges).toHaveLength(11);

    // Verify 2nd Path connects to Main Goal, not 1st Path
    const secondPath = nodes.find((n) => n.title === "2nd Path")!;
    const secondPathEdge = edges.find((e) => e.targetNodeId === secondPath.id)!;
    expect(secondPathEdge.sourceNodeId).toBe(nodes[0]!.id);

    // Verify full sanitization + DAG evaluation succeeds with zero cycles
    const instantiated = sanitizeAndInstantiatePortableBoard(parsed!.document);
    expect(instantiated.prunedCyclicEdgeCount).toBe(0);
    expect(instantiated.needsAutoLayout).toBe(true);

    const evalResult = evaluateGraph(instantiated.nodes, instantiated.edges);
    expect(evalResult.isValidDag).toBe(true);
    expect(evalResult.totalActiveCount).toBe(12);
  });

  it("handles tab indentation, blank lines, and missing bullet markers", () => {
    const outline =
      "\nTauri Roadmap\n\tStatic Export\n\t\tConfigure next.config\n\n\tDesktop Shell\n";
    const parsed = parseOutlineToPortableDoc(outline);
    expect(parsed).not.toBeNull();
    expect(parsed!.document.board.title).toBe("Tauri Roadmap");
    expect(parsed!.nodeCount).toBe(4);
    expect(parsed!.document.edges).toHaveLength(3);
  });

  it("returns null for empty or whitespace-only input", () => {
    expect(parseOutlineToPortableDoc("   \n  -  \n\t")).toBeNull();
  });
});
