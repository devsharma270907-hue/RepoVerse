import dagre from '@dagrejs/dagre';
import type { GraphEdge, GraphNode } from '@/api/types';

export interface Point {
  x: number;
  y: number;
}

export interface NodeBox extends Point {
  width: number;
  height: number;
}

export type GraphLayoutMode = 'lr' | 'tb' | 'grid';

const SIZE_BY_KIND: Record<string, { width: number; height: number }> = {
  repo: { width: 150, height: 48 },
  file: { width: 210, height: 56 },
  class: { width: 200, height: 58 },
  function: { width: 210, height: 58 },
  method: { width: 210, height: 58 },
};

export function nodeBox(kind: GraphNode['kind']): { width: number; height: number } {
  return SIZE_BY_KIND[kind] ?? SIZE_BY_KIND.file!;
}

function packGrid(
  nodes: GraphNode[],
  startX: number,
  startY: number,
  positions: Map<string, NodeBox>,
  colGap = 28,
  rowGap = 24
): void {
  if (nodes.length === 0) return;
  const cols = Math.max(3, Math.ceil(Math.sqrt(nodes.length * 1.6)));
  const cellW = 216;
  const cellH = 60;

  nodes.forEach((node, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const box = nodeBox(node.kind);
    positions.set(node.id, {
      x: startX + col * (cellW + colGap),
      y: startY + row * (cellH + rowGap),
      width: box.width,
      height: box.height,
    });
  });
}

/**
 * Deterministic graph layout supporting LR/TB hierarchical Dagre and compact grid modes.
 *
 * Key fix for large repos (e.g. expressjs/express with 142 files):
 * - Disconnected/isolated nodes (degree 0) are packed in a balanced multi-column grid
 *   beneath the connected Dagre graph so they never collapse into a 10,000px vertical strip.
 */
export function layoutGraph(
  nodes: GraphNode[],
  edges: GraphEdge[],
  mode: GraphLayoutMode = 'lr'
): Map<string, NodeBox> {
  const positions = new Map<string, NodeBox>();
  if (nodes.length === 0) return positions;

  const known = new Set(nodes.map((node) => node.id));
  const ordered = [...nodes].sort((a, b) => a.id.localeCompare(b.id));

  if (mode === 'grid') {
    packGrid(ordered, 40, 40, positions);
    return positions;
  }

  // Filter valid non-self edges and detect connected vs isolated nodes
  const validEdges: GraphEdge[] = [];
  const connectedIds = new Set<string>();
  const seen = new Set<string>();

  for (const edge of edges) {
    if (!known.has(edge.from) || !known.has(edge.to) || edge.from === edge.to) continue;
    const id = `${edge.from}->${edge.to}:${edge.kind}`;
    if (seen.has(id)) continue;
    seen.add(id);
    validEdges.push(edge);
    connectedIds.add(edge.from);
    connectedIds.add(edge.to);
  }

  const connectedNodes = ordered.filter((n) => connectedIds.has(n.id));
  const isolatedNodes = ordered.filter((n) => !connectedIds.has(n.id));

  let minX = 40;
  let maxY = 40;

  if (connectedNodes.length > 0) {
    const graph = new dagre.graphlib.Graph({ multigraph: true });
    graph.setGraph({
      rankdir: mode === 'tb' ? 'TB' : 'LR',
      nodesep: 32,
      ranksep: mode === 'tb' ? 90 : 120,
      marginx: 40,
      marginy: 40,
      ranker: 'network-simplex',
    });
    graph.setDefaultEdgeLabel(() => ({}));

    for (const node of connectedNodes) {
      const box = nodeBox(node.kind);
      graph.setNode(node.id, { width: box.width, height: box.height });
    }

    for (const edge of validEdges) {
      const id = `${edge.from}->${edge.to}:${edge.kind}`;
      graph.setEdge(edge.from, edge.to, {}, id);
    }

    dagre.layout(graph);

    let localMinX = Infinity;
    let localMaxY = -Infinity;

    for (const node of connectedNodes) {
      const laidOut = graph.node(node.id) as
        | { x: number; y: number; width: number; height: number }
        | undefined;
      if (!laidOut) continue;
      const x = laidOut.x - laidOut.width / 2;
      const y = laidOut.y - laidOut.height / 2;
      positions.set(node.id, { x, y, width: laidOut.width, height: laidOut.height });
      if (x < localMinX) localMinX = x;
      if (y + laidOut.height > localMaxY) localMaxY = y + laidOut.height;
    }

    if (Number.isFinite(localMinX)) minX = localMinX;
    if (Number.isFinite(localMaxY)) maxY = localMaxY + 80;
  }

  // Pack isolated nodes cleanly in a wide grid so the canvas stays balanced & legible
  if (isolatedNodes.length > 0) {
    packGrid(isolatedNodes, minX, maxY, positions);
  }

  // If the resulting Dagre aspect ratio is still an extreme vertical strip (e.g. wide root rank),
  // automatically re-pack connected nodes into a balanced grid when ratio > 3.5:1 vertical.
  if (connectedNodes.length > 24 && positions.size > 0) {
    let bx0 = Infinity;
    let by0 = Infinity;
    let bx1 = -Infinity;
    let by1 = -Infinity;
    for (const p of positions.values()) {
      bx0 = Math.min(bx0, p.x);
      by0 = Math.min(by0, p.y);
      bx1 = Math.max(bx1, p.x + p.width);
      by1 = Math.max(by1, p.y + p.height);
    }
    const w = Math.max(1, bx1 - bx0);
    const h = Math.max(1, by1 - by0);
    if (h / w > 3.2) {
      positions.clear();
      packGrid(ordered, 40, 40, positions);
    }
  }

  return positions;
}

/** Degrees used to size/rank nodes in the sidebar and legend. */
export function degreeOf(node: GraphNode): number {
  return node.fanIn + node.fanOut;
}

/**
 * Files that belong to a cycle, used to highlight cycle members on the map.
 */
export function cycleFileSet(cycles: Array<{ path: string[] }>): Set<string> {
  const files = new Set<string>();
  for (const cycle of cycles) {
    for (const path of cycle.path) files.add(path);
  }
  return files;
}
