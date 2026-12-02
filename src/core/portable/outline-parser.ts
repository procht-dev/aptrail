import type { AptrailPortableDocument } from "./schema";

export interface ParsedOutlineResult {
  document: AptrailPortableDocument;
  nodeCount: number;
  maxDepth: number;
}

interface OutlineLine {
  title: string;
  indent: number;
}

/**
 * Counts leading indentation in spaces (tabs count as 2 spaces).
 */
function measureIndent(rawLine: string): number {
  let spaces = 0;
  for (let i = 0; i < rawLine.length; i++) {
    const ch = rawLine[i];
    if (ch === " ") {
      spaces += 1;
    } else if (ch === "\t") {
      spaces += 2;
    } else {
      break;
    }
  }
  return spaces;
}

/**
 * Strips leading bullet markers (`- `, `* `, `+ `, `• `) and trims whitespace.
 */
function stripBulletPrefix(line: string): string {
  return line.replace(/^\s*(?:[-*+•]\s+)?/, "").trim();
}

/**
 * Parses an indented bullet outline into an AptrailPortableDocument.
 *
 * Example:
 * ```
 * - Main Goal
 *   - 1st Path
 *     - Child Path
 *   - 2nd Path
 *     - Child Path
 * ```
 *
 * Depth 0 becomes the board title & `root` node, depth 1 becomes `domain`,
 * and depth 2+ becomes `skill`. Prerequisite edges connect each node to its
 * nearest ancestor with strictly smaller indentation.
 */
export function parseOutlineToPortableDoc(
  rawOutline: string,
  layoutDirection: "TB" | "LR" | "RADIAL" = "RADIAL",
): ParsedOutlineResult | null {
  const rawLines = rawOutline.split(/\r?\n/);
  const parsedLines: OutlineLine[] = [];

  for (const raw of rawLines) {
    const title = stripBulletPrefix(raw);
    if (!title) continue;
    parsedLines.push({
      title,
      indent: measureIndent(raw),
    });
  }

  if (parsedLines.length === 0) return null;

  const nodes: AptrailPortableDocument["nodes"] = [];
  const edges: AptrailPortableDocument["edges"] = [];

  // Stack of { id, indent, depth } representing the current ancestor chain
  const stack: Array<{ id: string; indent: number; depth: number }> = [];
  let maxDepth = 0;

  for (let i = 0; i < parsedLines.length; i++) {
    const line = parsedLines[i]!;
    const id = `outline-${i + 1}`;

    // Pop ancestors whose indentation is >= current line's indentation
    while (stack.length > 0 && stack[stack.length - 1]!.indent >= line.indent) {
      stack.pop();
    }

    const parent = stack.length > 0 ? stack[stack.length - 1]! : null;
    const depth = parent ? parent.depth + 1 : 0;
    if (depth > maxDepth) {
      maxDepth = depth;
    }

    const nodeType: "root" | "domain" | "skill" =
      depth === 0 ? "root" : depth === 1 ? "domain" : "skill";

    nodes.push({
      id,
      type: nodeType,
      title: line.title,
      summary: "",
      notesMd: "",
      unlockMode: "ALL",
      unlockThreshold: 1,
      manualStatus: "idle",
      forceUnlocked: false,
      metricConfig: { kind: "boolean" },
      resources: [],
      xpWeight: depth === 0 ? 15 : depth === 1 ? 12 : 10,
      completedAt: null,
    });

    if (parent) {
      edges.push({
        sourceNodeId: parent.id,
        targetNodeId: id,
        edgeKind: "prerequisite",
        label: null,
      });
    }

    stack.push({ id, indent: line.indent, depth });
  }

  const boardTitle = parsedLines[0]!.title;

  return {
    document: {
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      board: {
        title: boardTitle,
        description: `Created from outline (${nodes.length} nodes)`,
        icon: "compass",
        layoutDirection,
      },
      nodes,
      edges,
    },
    nodeCount: nodes.length,
    maxDepth: maxDepth + 1,
  };
}
