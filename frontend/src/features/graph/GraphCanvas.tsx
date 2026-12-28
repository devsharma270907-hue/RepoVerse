import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import {
  Background,
  Controls,
  MarkerType,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
} from '@xyflow/react';
import type { Edge, Node } from '@xyflow/react';
import { Maximize2, Minimize2 } from 'lucide-react';
import '@xyflow/react/dist/style.css';
import type { GraphEdgeKind, GraphNode, GraphNodeKind, GraphPayload } from '@/api/types';
import { filePathOfKey } from '@/lib/nodeKey';
import { layoutGraph } from './layout';
import type { GraphLayoutMode } from './layout';
import { ArchNode } from './ArchNode';
import { EmptyState } from '@/components/ui';

export interface GraphCanvasProps {
  graph: GraphPayload;
  level: 'file' | 'symbol';
  selectedKey: string | null;
  onSelect: (key: string) => void;
  searchQuery?: string;
  kindFilter?: Set<GraphNodeKind> | null;
  highlightPaths?: Set<string> | null;
  cyclePaths?: Set<string> | null;
  focusKey?: string | null;
  focusNonce?: number;
  height?: number | string;
}

const NODE_TYPES = { arch: ArchNode };

const EDGE_COLORS: Record<GraphEdgeKind, string> = {
  imports: '#57a671',
  calls: '#4a9cd6',
  defines: '#8a73cf',
  extends: '#e07a3f',
};

const EDGE_DASH: Partial<Record<GraphEdgeKind, string>> = {
  calls: '6 4',
  defines: '3 4',
};

function shortName(node: GraphNode): string {
  if (node.kind === 'file' || node.kind === 'repo') {
    const p = node.path ?? node.name ?? node.id;
    const parts = p.split('/');
    return parts[parts.length - 1] || p;
  }
  return node.name ?? node.id;
}

function folderOf(node: GraphNode): string {
  const p = node.path ?? filePathOfKey(node.id) ?? '';
  const idx = p.lastIndexOf('/');
  return idx > 0 ? p.slice(0, idx) : 'root';
}

function topGroupOf(node: GraphNode): string {
  const f = folderOf(node);
  return f.split('/')[0] || 'root';
}

function nodeTitle(node: GraphNode): string {
  const parts = [node.id];
  if (node.loc) parts.push(`${node.loc} lines`);
  if (node.kind !== 'repo') parts.push(`fan-in ${node.fanIn} · fan-out ${node.fanOut}`);
  return parts.join('\n');
}

function GroupOverlayNode({ data }: { data: { label: string; count: number } }) {
  return (
    <div className="am-group" style={{ width: '100%', height: '100%', position: 'relative' }}>
      <span className="am-group__label">
        {data.label} ({data.count})
      </span>
    </div>
  );
}

const ALL_NODE_TYPES = {
  ...NODE_TYPES,
  archGroup: GroupOverlayNode,
};

function GraphCanvasInner({
  graph,
  level,
  selectedKey,
  onSelect,
  searchQuery = '',
  kindFilter = null,
  highlightPaths = null,
  cyclePaths = null,
  focusKey = null,
  focusNonce = 0,
  height = '100%',
}: GraphCanvasProps) {
  const { fitView, setCenter } = useReactFlow();
  const [layoutMode, setLayoutMode] = useState<GraphLayoutMode>('lr');
  const [showLabels, setShowLabels] = useState(false);
  const [showGroups, setShowGroups] = useState(true);
  const [showMiniMap, setShowMiniMap] = useState(true);
  const [fullscreen, setFullscreen] = useState(false);

  const visibleNodes = useMemo(
    () =>
      graph.nodes.filter(
        (node) =>
          !kindFilter ||
          kindFilter.size === 0 ||
          kindFilter.has(node.kind) ||
          node.kind === 'repo'
      ),
    [graph.nodes, kindFilter]
  );

  const visibleIds = useMemo(() => new Set(visibleNodes.map((n) => n.id)), [visibleNodes]);

  const positions = useMemo(
    () =>
      layoutGraph(
        visibleNodes,
        graph.edges.filter((edge) => visibleIds.has(edge.from) && visibleIds.has(edge.to)),
        layoutMode
      ),
    [visibleNodes, visibleIds, graph.edges, layoutMode]
  );

  const normalisedQuery = searchQuery.trim().toLowerCase();

  const searchHits = useMemo(() => {
    if (!normalisedQuery) return null;
    const hits = new Set<string>();
    for (const node of visibleNodes) {
      const p = (node.path ?? node.name ?? node.id).toLowerCase();
      if (p.includes(normalisedQuery) || node.id.toLowerCase().includes(normalisedQuery)) {
        hits.add(node.id);
      }
    }
    return hits;
  }, [visibleNodes, normalisedQuery]);

  const hitPaths = useMemo(() => {
    if (highlightPaths) return highlightPaths;
    if (searchHits) {
      const paths = new Set<string>();
      for (const node of visibleNodes) {
        if (searchHits.has(node.id) && node.path) paths.add(node.path);
      }
      return paths.size > 0 ? paths : searchHits;
    }
    return null;
  }, [highlightPaths, searchHits, visibleNodes]);

  const dimmed = hitPaths !== null;

  const nodes = useMemo<Node[]>(() => {
    const out: Node[] = [];

    // Optional dashed architecture group boundaries behind real directory clusters
    if (showGroups && visibleNodes.length > 0 && visibleNodes.length <= 320) {
      const bounds = new Map<string, { x0: number; y0: number; x1: number; y1: number; count: number }>();
      for (const node of visibleNodes) {
        if (node.kind === 'repo') continue;
        const box = positions.get(node.id);
        if (!box) continue;
        const grp = topGroupOf(node);
        const cur = bounds.get(grp);
        if (!cur) {
          bounds.set(grp, { x0: box.x, y0: box.y, x1: box.x + box.width, y1: box.y + box.height, count: 1 });
        } else {
          cur.x0 = Math.min(cur.x0, box.x);
          cur.y0 = Math.min(cur.y0, box.y);
          cur.x1 = Math.max(cur.x1, box.x + box.width);
          cur.y1 = Math.max(cur.y1, box.y + box.height);
          cur.count += 1;
        }
      }
      const pad = 26;
      const topPad = 38;
      for (const [grp, b] of bounds.entries()) {
        if (b.count < 2) continue;
        out.push({
          id: `__group__${grp}`,
          type: 'archGroup',
          position: { x: b.x0 - pad, y: b.y0 - topPad },
          data: { label: grp, count: b.count },
          selectable: false,
          draggable: false,
          style: {
            width: b.x1 - b.x0 + pad * 2,
            height: b.y1 - b.y0 + pad + topPad,
            zIndex: -1,
            pointerEvents: 'none',
          },
        });
      }
    }

    for (const node of visibleNodes) {
      const box = positions.get(node.id);
      const path = node.path ?? filePathOfKey(node.id);
      const isHit = !hitPaths || hitPaths.has(node.id) || (path !== null && hitPaths.has(path));
      const isCycle = cyclePaths ? path !== null && cyclePaths.has(path) : false;

      out.push({
        id: node.id,
        type: 'arch',
        position: { x: box?.x ?? 0, y: box?.y ?? 0 },
        data: {
          label: shortName(node),
          sublabel: node.kind === 'repo' ? 'repository' : folderOf(node),
          kind: node.kind,
          fanIn: node.fanIn,
          fanOut: node.fanOut,
          loc: node.loc,
          selected: selectedKey === node.id,
          dimmed: dimmed && !isHit,
          hot: node.fanIn >= 8,
          cycle: (cyclePaths && isHit) || isCycle,
          tooltip: nodeTitle(node),
        },
        draggable: false,
        selectable: true,
        style: { zIndex: selectedKey === node.id ? 20 : 5 },
      });
    }

    return out;
  }, [visibleNodes, positions, selectedKey, hitPaths, dimmed, cyclePaths, showGroups]);

  const edges = useMemo<Edge[]>(() => {
    return graph.edges
      .filter((edge) => visibleIds.has(edge.from) && visibleIds.has(edge.to))
      .map((edge) => {
        const color = EDGE_COLORS[edge.kind];
        const touchesSelection =
          selectedKey !== null && (edge.from === selectedKey || edge.to === selectedKey);

        let opacity = 0.72;
        let strokeWidth = 1.6;
        if (dimmed) {
          const fromPath = filePathOfKey(edge.from);
          const toPath = filePathOfKey(edge.to);
          const inHit =
            hitPaths &&
            ((fromPath !== null && hitPaths.has(fromPath)) ||
              (toPath !== null && hitPaths.has(toPath)));
          opacity = inHit ? 0.85 : 0.14;
        }
        if (touchesSelection) {
          strokeWidth = 2.6;
          opacity = 1;
        }

        return {
          id: `${edge.from}->${edge.to}:${edge.kind}`,
          source: edge.from,
          target: edge.to,
          type: 'smoothstep',
          animated: touchesSelection,
          label: showLabels || touchesSelection ? edge.kind : undefined,
          style: {
            stroke: touchesSelection ? '#f15a24' : color,
            strokeWidth,
            opacity,
            strokeDasharray: EDGE_DASH[edge.kind],
          },
          markerEnd: {
            type: MarkerType.ArrowClosed,
            color: touchesSelection ? '#f15a24' : color,
            width: 15,
            height: 15,
          },
          selectable: false,
        };
      });
  }, [graph.edges, visibleIds, selectedKey, dimmed, hitPaths, showLabels]);

  const handleNodeClick = useCallback(
    (_event: React.MouseEvent, node: Node) => {
      if (node.id.startsWith('__group__')) return;
      onSelect(node.id);
    },
    [onSelect]
  );

  useEffect(() => {
    if (!focusKey) return;
    const box = positions.get(focusKey);
    if (!box) return;
    void setCenter(box.x + box.width / 2, box.y + box.height / 2, { zoom: 1.05, duration: 400 });
  }, [focusKey, focusNonce, positions, setCenter]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fitView({ padding: 0.12, duration: 280 });
    }, 60);
    return () => window.clearTimeout(timer);
  }, [level, kindFilter, layoutMode, fullscreen, fitView]);

  if (visibleNodes.length === 0) {
    return (
      <div className="graph-empty" style={{ height }}>
        <EmptyState
          icon="graph"
          title="No nodes match this view"
          description="Change the level or clear the filters to see the map."
        />
      </div>
    );
  }

  return (
    <div className={`am-wrap ${fullscreen ? 'am-wrap--fullscreen' : ''}`} style={fullscreen ? undefined : { height }}>
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={ALL_NODE_TYPES}
        onNodeClick={handleNodeClick}
        nodesDraggable={false}
        nodesConnectable={false}
        edgesFocusable={false}
        elementsSelectable
        fitView
        fitViewOptions={{ padding: 0.12 }}
        minZoom={0.08}
        maxZoom={2.2}
        onlyRenderVisibleElements={visibleNodes.length > 260}
        aria-label="Repository architecture dependency map"
      >
        <Background gap={26} size={1.2} color="#dde4ec" />
        <Controls showInteractive={false} position="bottom-left" />
        {showMiniMap && visibleNodes.length <= 450 ? (
          <MiniMap
            pannable
            zoomable
            position="bottom-right"
            nodeStrokeWidth={0}
            maskColor="rgba(234, 243, 250, 0.78)"
            nodeColor={(node) => {
              if (node.id.startsWith('__group__')) return 'transparent';
              const d = node.data as { kind?: GraphNodeKind; selected?: boolean };
              if (d?.selected) return '#f15a24';
              if (d?.kind === 'class') return '#9785d8';
              if (d?.kind === 'function') return '#ed8b55';
              if (d?.kind === 'method') return '#79b78d';
              if (d?.kind === 'repo') return '#75b9e8';
              return '#eac35a';
            }}
          />
        ) : null}
      </ReactFlow>

      {/* Floating architecture toolbar */}
      <div className="am-toolbar" role="toolbar" aria-label="Map controls">
        {(['lr', 'tb', 'grid'] as GraphLayoutMode[]).map((m) => (
          <button
            key={m}
            type="button"
            className={`am-tool-btn ${layoutMode === m ? 'am-tool-btn--active' : ''}`}
            onClick={() => setLayoutMode(m)}
          >
            {m.toUpperCase()}
          </button>
        ))}
        <button
          type="button"
          className={`am-tool-btn ${showGroups ? 'am-tool-btn--active' : ''}`}
          onClick={() => setShowGroups((v) => !v)}
        >
          Groups
        </button>
        <button
          type="button"
          className={`am-tool-btn ${showLabels ? 'am-tool-btn--active' : ''}`}
          onClick={() => setShowLabels((v) => !v)}
        >
          Labels
        </button>
        <button
          type="button"
          className={`am-tool-btn ${showMiniMap ? 'am-tool-btn--active' : ''}`}
          onClick={() => setShowMiniMap((v) => !v)}
        >
          Minimap
        </button>
        <button
          type="button"
          className="am-tool-btn"
          onClick={() => void fitView({ padding: 0.12, duration: 260 })}
        >
          Fit
        </button>
        <button
          type="button"
          className="am-tool-btn"
          aria-label={fullscreen ? 'Exit fullscreen' : 'Fullscreen map'}
          onClick={() => setFullscreen((v) => !v)}
        >
          {fullscreen ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
        </button>
      </div>

      {/* High-contrast edge legend */}
      <div className="am-legend" aria-label="Edge legend">
        <span><i style={{ background: EDGE_COLORS.imports }} /> imports</span>
        <span><i style={{ background: EDGE_COLORS.calls }} /> calls</span>
        <span><i style={{ background: EDGE_COLORS.defines }} /> defines</span>
        <span><i style={{ background: EDGE_COLORS.extends }} /> extends</span>
      </div>
    </div>
  );
}

export const GraphCanvas = memo(function GraphCanvas(props: GraphCanvasProps) {
  return (
    <ReactFlowProvider>
      <GraphCanvasInner {...props} />
    </ReactFlowProvider>
  );
});
