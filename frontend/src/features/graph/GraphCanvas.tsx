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
import { ArrowLeft, Maximize2, Minimize2 } from 'lucide-react';
import '@xyflow/react/dist/style.css';
import type { GraphEdgeKind, GraphNode, GraphNodeKind, GraphPayload } from '@/api/types';
import { filePathOfKey } from '@/lib/nodeKey';
import { layoutGraph } from './layout';
import type { GraphLayoutMode } from './layout';
import { ArchNode } from './ArchNode';
import { IsoModuleNode } from './IsoModuleNode';
import type { IsoModuleData } from './IsoModuleNode';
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

type ViewMode = 'modules' | 'files';

const EDGE_COLORS: Record<GraphEdgeKind, string> = {
  imports: '#1d7a3c',
  calls: '#1b6fc7',
  defines: '#7650e9',
  extends: '#d96b20',
};

const ISO_THEMES: Array<IsoModuleData['theme']> = ['green', 'violet', 'orange', 'blue', 'yellow'];

const NODE_TYPES = {
  arch: ArchNode,
  isoModule: IsoModuleNode,
};

function moduleKeyOf(node: GraphNode): string {
  const p = node.path ?? filePathOfKey(node.id) ?? '';
  if (!p) return 'root';
  const parts = p.split('/').filter(Boolean);
  if (parts.length <= 1) return 'root';
  // Group two levels deep for big folders like examples/* or test/* only if reasonable
  if (parts.length >= 3 && (parts[0] === 'src' || parts[0] === 'packages' || parts[0] === 'apps')) {
    return `${parts[0]}/${parts[1]}`;
  }
  return parts[0]!;
}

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
  const [viewMode, setViewMode] = useState<ViewMode>(graph.nodes.length > 14 ? 'modules' : 'files');
  const [drillModule, setDrillModule] = useState<string | null>(null);
  const [layoutMode, setLayoutMode] = useState<GraphLayoutMode>('lr');
  const [showLabels, setShowLabels] = useState(true);
  const [showMiniMap, setShowMiniMap] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);

  const visibleNodes = useMemo(
    () =>
      graph.nodes.filter((node) => {
        if (node.kind === 'repo') return viewMode === 'files' && !drillModule;
        if (kindFilter && kindFilter.size > 0 && !kindFilter.has(node.kind)) return false;
        if (drillModule && moduleKeyOf(node) !== drillModule) return false;
        return true;
      }),
    [graph.nodes, kindFilter, drillModule, viewMode]
  );

  // ── 1. Isometric Architecture Module View (matches reference diagram!) ──
  const moduleGraph = useMemo(() => {
    const groups = new Map<string, { nodes: GraphNode[]; fanIn: number; fanOut: number }>();
    const nodeToGroup = new Map<string, string>();

    for (const n of graph.nodes) {
      if (n.kind === 'repo') continue;
      const key = moduleKeyOf(n);
      nodeToGroup.set(n.id, key);
      const g = groups.get(key) ?? { nodes: [], fanIn: 0, fanOut: 0 };
      g.nodes.push(n);
      g.fanIn += n.fanIn;
      g.fanOut += n.fanOut;
      groups.set(key, g);
    }

    const keys = [...groups.keys()].sort((a, b) => groups.get(b)!.nodes.length - groups.get(a)!.nodes.length);

    // Spacious diamond constellation coordinates (staggered like the reference architecture map)
    const cols = keys.length <= 4 ? 2 : keys.length <= 9 ? 3 : 4;
    const xStep = 360;
    const yStep = 250;

    const modNodes: Node[] = keys.map((key, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const staggerX = row % 2 === 1 ? xStep * 0.42 : 0;
      const staggerY = col % 2 === 1 ? 38 : 0;
      const g = groups.get(key)!;
      return {
        id: key,
        type: 'isoModule',
        position: { x: 80 + col * xStep + staggerX, y: 60 + row * yStep + staggerY },
        data: {
          label: key,
          fileCount: g.nodes.length,
          fanIn: g.fanIn,
          fanOut: g.fanOut,
          theme: ISO_THEMES[idx % ISO_THEMES.length]!,
          onDrill: (gk: string) => {
            setDrillModule(gk);
            setViewMode('files');
          },
        } satisfies IsoModuleData,
      };
    });

    // Aggregate real module-to-module edges
    const edgeCounts = new Map<string, { from: string; to: string; count: number; kind: GraphEdgeKind }>();
    for (const e of graph.edges) {
      const fromG = nodeToGroup.get(e.from);
      const toG = nodeToGroup.get(e.to);
      if (!fromG || !toG || fromG === toG) continue;
      const ek = `${fromG}->${toG}:${e.kind}`;
      const cur = edgeCounts.get(ek) ?? { from: fromG, to: toG, count: 0, kind: e.kind };
      cur.count += 1;
      edgeCounts.set(ek, cur);
    }

    const modEdges: Edge[] = [...edgeCounts.values()].map((e, i) => {
      const color = EDGE_COLORS[e.kind];
      const dashed = e.kind === 'calls' || e.kind === 'defines' || i % 3 === 2;
      return {
        id: `mod-${e.from}-${e.to}-${e.kind}`,
        source: e.from,
        target: e.to,
        type: 'default',
        label: showLabels ? `${e.kind} (${e.count})` : undefined,
        style: {
          stroke: color,
          strokeWidth: 2,
          strokeDasharray: dashed ? '7 5' : undefined,
        },
        markerEnd: { type: MarkerType.ArrowClosed, color, width: 16, height: 16 },
        labelBgStyle: { fill: '#ffffff', fillOpacity: 0.96 },
        labelStyle: { fill: '#17191d', fontSize: 11, fontWeight: 500 },
      };
    });

    // If a repo uses dynamic/CommonJS requires leaving 0 cross-module edges,
    // connect top-level folders to `root` visually as structural containment edges labeled "contains".
    if (modEdges.length === 0 && keys.includes('root') && keys.length > 1) {
      for (const k of keys) {
        if (k === 'root') continue;
        const count = groups.get(k)!.nodes.length;
        const color = k.includes('test') ? '#1b6fc7' : k.includes('example') ? '#d96b20' : '#1d7a3c';
        modEdges.push({
          id: `struct-root-${k}`,
          source: 'root',
          target: k,
          type: 'default',
          label: showLabels ? `${count} files` : undefined,
          style: { stroke: color, strokeWidth: 2, strokeDasharray: k.includes('test') ? '7 5' : undefined },
          markerEnd: { type: MarkerType.ArrowClosed, color, width: 16, height: 16 },
          labelBgStyle: { fill: '#ffffff', fillOpacity: 0.96 },
          labelStyle: { fill: '#17191d', fontSize: 11, fontWeight: 500 },
        });
      }
    }

    return { modNodes, modEdges };
  }, [graph.nodes, graph.edges, showLabels]);

  // ── 2. Detailed File / Symbol View ─────────────────────────────────────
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
  const hitPaths = useMemo(() => {
    if (highlightPaths) return highlightPaths;
    if (!normalisedQuery) return null;
    const hits = new Set<string>();
    for (const n of visibleNodes) {
      const p = (n.path ?? n.name ?? n.id).toLowerCase();
      if (p.includes(normalisedQuery) || n.id.toLowerCase().includes(normalisedQuery)) {
        hits.add(n.path ?? n.id);
      }
    }
    return hits;
  }, [highlightPaths, normalisedQuery, visibleNodes]);

  const fileNodes = useMemo<Node[]>(
    () =>
      visibleNodes.map((node) => {
        const box = positions.get(node.id);
        const path = node.path ?? filePathOfKey(node.id);
        const isHit = !hitPaths || hitPaths.has(node.id) || (path !== null && hitPaths.has(path));
        const isCycle = cyclePaths ? path !== null && cyclePaths.has(path) : false;
        return {
          id: node.id,
          type: 'arch',
          position: { x: box?.x ?? 0, y: box?.y ?? 0 },
          data: {
            label: shortName(node),
            sublabel: folderOf(node),
            kind: node.kind,
            fanIn: node.fanIn,
            fanOut: node.fanOut,
            loc: node.loc,
            selected: selectedKey === node.id,
            dimmed: hitPaths !== null && !isHit,
            cycle: (cyclePaths && isHit) || isCycle,
          },
          draggable: false,
          selectable: true,
        };
      }),
    [visibleNodes, positions, selectedKey, hitPaths, cyclePaths]
  );

  const fileEdges = useMemo<Edge[]>(
    () =>
      graph.edges
        .filter((e) => visibleIds.has(e.from) && visibleIds.has(e.to))
        .map((e) => {
          const color = EDGE_COLORS[e.kind];
          const touches = selectedKey !== null && (e.from === selectedKey || e.to === selectedKey);
          return {
            id: `${e.from}->${e.to}:${e.kind}`,
            source: e.from,
            target: e.to,
            type: 'smoothstep',
            animated: touches,
            label: showLabels || touches ? e.kind : undefined,
            style: { stroke: touches ? '#f15a24' : color, strokeWidth: touches ? 2.4 : 1.7 },
            markerEnd: { type: MarkerType.ArrowClosed, color: touches ? '#f15a24' : color, width: 14, height: 14 },
          };
        }),
    [graph.edges, visibleIds, selectedKey, showLabels]
  );

  const handleNodeClick = useCallback(
    (_event: React.MouseEvent, node: Node) => {
      if (node.type === 'isoModule') {
        setDrillModule(node.id);
        setViewMode('files');
        return;
      }
      onSelect(node.id);
    },
    [onSelect]
  );

  useEffect(() => {
    if (!focusKey || viewMode !== 'files') return;
    const box = positions.get(focusKey);
    if (!box) return;
    void setCenter(box.x + box.width / 2, box.y + box.height / 2, { zoom: 1.05, duration: 360 });
  }, [focusKey, focusNonce, positions, setCenter, viewMode]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fitView({ padding: viewMode === 'modules' ? 0.16 : 0.12, duration: 280 });
    }, 60);
    return () => window.clearTimeout(timer);
  }, [viewMode, drillModule, level, kindFilter, layoutMode, fullscreen, fitView]);

  const activeNodes = viewMode === 'modules' ? moduleGraph.modNodes : fileNodes;
  const activeEdges = viewMode === 'modules' ? moduleGraph.modEdges : fileEdges;

  if (activeNodes.length === 0) {
    return (
      <div className="graph-empty" style={{ height }}>
        <EmptyState
          icon="graph"
          title="No nodes match this view"
          description="Switch back to Architecture or clear filters."
        />
      </div>
    );
  }

  return (
    <div className={`am-wrap ${fullscreen ? 'am-wrap--fullscreen' : ''}`} style={fullscreen ? undefined : { height }}>
      <ReactFlow
        nodes={activeNodes}
        edges={activeEdges}
        nodeTypes={NODE_TYPES}
        onNodeClick={handleNodeClick}
        nodesDraggable
        nodesConnectable={false}
        edgesFocusable={false}
        elementsSelectable
        fitView
        fitViewOptions={{ padding: viewMode === 'modules' ? 0.16 : 0.12 }}
        minZoom={0.1}
        maxZoom={2.2}
        aria-label="Repository isometric architecture map"
      >
        <Background gap={28} size={1} color="#e5ebf2" />
        <Controls showInteractive={false} position="bottom-left" />
        {showMiniMap ? (
          <MiniMap pannable zoomable position="bottom-right" maskColor="rgba(234, 243, 250, 0.78)" />
        ) : null}
      </ReactFlow>

      {/* Back to Architecture pill when drilled into a folder */}
      {drillModule ? (
        <button
          type="button"
          className="am-tool-btn am-tool-btn--active"
          style={{ position: 'absolute', top: 14, left: 14, zIndex: 16 }}
          onClick={() => {
            setDrillModule(null);
            setViewMode('modules');
          }}
        >
          <ArrowLeft size={13} /> Back to Architecture
        </button>
      ) : null}

      {/* Floating toolbar */}
      <div className="am-toolbar" role="toolbar" aria-label="Map controls">
        <button
          type="button"
          className={`am-tool-btn ${viewMode === 'modules' ? 'am-tool-btn--active' : ''}`}
          onClick={() => {
            setDrillModule(null);
            setViewMode('modules');
          }}
        >
          Architecture
        </button>
        <button
          type="button"
          className={`am-tool-btn ${viewMode === 'files' ? 'am-tool-btn--active' : ''}`}
          onClick={() => setViewMode('files')}
        >
          Files
        </button>
        {viewMode === 'files' ? (
          <>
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
          </>
        ) : null}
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
          onClick={() => void fitView({ padding: 0.16, duration: 260 })}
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
