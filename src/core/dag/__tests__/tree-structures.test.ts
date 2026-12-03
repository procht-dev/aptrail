import { describe, expect, it } from "vitest";
import { sanitizeAndInstantiatePortableBoard } from "../../portable/sanitizer";
import {
  TREE_STRUCTURES,
  buildTreeStructureDocument,
} from "../../../features/templates/tree-structures";
import { evaluateGraph } from "../unlock-engine";

describe("Tree Structure Templates", () => {
  it("builds valid DAGs for every template and flow direction", () => {
    const directions = ["RADIAL", "TB", "LR"] as const;

    for (const tpl of TREE_STRUCTURES) {
      for (const dir of directions) {
        const doc = buildTreeStructureDocument(tpl.id, "My Custom Goal", dir);
        expect(doc.board.title).toBe("My Custom Goal");
        expect(doc.board.layoutDirection).toBe(dir);
        expect(doc.nodes).toHaveLength(tpl.defaultNodeCount);

        const instantiated = sanitizeAndInstantiatePortableBoard(doc);
        expect(instantiated.prunedCyclicEdgeCount).toBe(0);
        expect(instantiated.needsAutoLayout).toBe(true);

        const evalResult = evaluateGraph(instantiated.nodes, instantiated.edges);
        expect(evalResult.isValidDag).toBe(true);
        expect(evalResult.totalActiveCount).toBe(tpl.defaultNodeCount);
      }
    }

    // Dynamic node count slider scaling
    const scaled = buildTreeStructureDocument("branching", "Scaled", "RADIAL", 15);
    expect(scaled.nodes).toHaveLength(15);
    expect(scaled.edges).toHaveLength(14);
  });

  it("falls back to Untitled Goal when title is blank", () => {
    const doc = buildTreeStructureDocument("blank", "   ", "TB");
    expect(doc.board.title).toBe("Untitled Goal");
    expect(doc.nodes[0]?.title).toBe("Untitled Goal");
  });
});
