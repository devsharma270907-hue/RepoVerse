import { useCallback, useMemo, useState } from 'react';
import {
  Background,
  Controls,
  MarkerType,
  ReactFlow,
  ReactFlowProvider,
  useNodesState,
  useReactFlow,
  type Edge,
  type Node,
} from '@xyflow/react';
import { RotateCcw, Maximize2, X } from 'lucide-react';
import '@xyflow/react/dist/style.css';

interface DemoMeta {
  label: string;
  layer: string;
  color: string;
  role: string;
  kind: string;
  summary: string;
}

const DEMO_META: Record<string, DemoMeta> = {
  entry: {
    label: 'server.ts',
    layer: 'entry',
    color: 'var(--text-primary)',
    role: 'entrypoint',
    kind: 'file',
    summary: 'Application bootstrap — connects MongoDB, Socket.io, and HTTP server.',
  },
  routes: {
    label: 'api.routes.ts',
    layer: 'api',
    color: 'var(--text-primary)',
    role: 'orchestrator',
    kind: 'file',
    summary: 'Mounts feature routers under /api/v1 with auth & validation.',
  },
  socket: {
    label: 'socket/index.ts',
    layer: 'realtime',
    color: 'var(--text-secondary)',
    role: 'stream',
    kind: 'file',
    summary: 'JWT-authenticated WebSocket server emitting analysis progress.',
  },
  auth: {
    label: 'auth.service.ts',
    layer: 'auth',
    color: 'var(--text-primary)',
    role: 'service',
    kind: 'file',
    summary: 'Handles password hashing, JWT issuance, and refresh token rotation.',
  },
  xray: {
    label: 'architecture.ts',
    layer: 'intelligence',
    color: 'var(--text-primary)',
    role: 'analyzer',
    kind: 'file',
    summary: 'Detects layers, entry points, module roles, and unexpected deps.',
  },
  rag: {
    label: 'codebaseRag.ts',
    layer: 'ai',
    color: 'var(--text-primary)',
    role: 'retrieval',
    kind: 'file',
    summary: 'Hybrid keyword, symbol, vector, and graph retrieval for Q&A.',
  },
  graph: {
    label: 'graphNode.model.ts',
    layer: 'data',
    color: 'var(--text-secondary)',
    role: 'hub',
    kind: 'model',
    summary: 'Persisted graph node schema powering Map, X-Ray, Impact & Debt.',
  },
};

const INITIAL_POSITIONS: Record<string, { x: number; y: number }> = {
  entry: { x: 185, y: 14 },
  routes: { x: 55, y: 102 },
  socket: { x: 315, y: 102 },
  auth: { x: 10, y: 196 },
  xray: { x: 185, y: 196 },
  rag: { x: 350, y: 196 },
  graph: { x: 170, y: 286 },
};

const RAW_EDGES: Array<{ id: string; source: string; target: string; kind: string }> = [
  { id: 'e1', source: 'entry', target: 'routes', kind: 'imports' },
  { id: 'e2', source: 'entry', target: 'socket', kind: 'imports' },
  { id: 'e3', source: 'routes', target: 'auth', kind: 'imports' },
  { id: 'e4', source: 'routes', target: 'xray', kind: 'imports' },
  { id: 'e5', source: 'routes', target: 'rag', kind: 'imports' },
  { id: 'e6', source: 'auth', target: 'graph', kind: 'imports' },
  { id: 'e7', source: 'xray', target: 'graph', kind: 'imports' },
  { id: 'e8', source: 'rag', target: 'graph', kind: 'imports' },
  { id: 'e9', source: 'socket', target: 'xray', kind: 'calls' },
];

function buildInitialNodes(): Node[] {
  return Object.entries(DEMO_META).map(([id, meta]) => ({
    id,
    position: { ...INITIAL_POSITIONS[id]! },
    data: { label: meta.label },
  }));
}

function InteractiveTopologyInner() {
  const { fitView } = useReactFlow();
  const [nodes, setNodes, onNodesChange] = useNodesState<Node>(buildInitialNodes());
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const activeId = selectedId ?? hoveredId;

  const connected = useMemo(() => {
    const incoming = new Set<string>();
    const outgoing = new Set<string>();
    if (!activeId) return { incoming, outgoing, all: new Set<string>() };
    for (const edge of RAW_EDGES) {
      if (edge.target === activeId) incoming.add(edge.source);
      if (edge.source === activeId) outgoing.add(edge.target);
    }
    const all = new Set<string>([activeId, ...incoming, ...outgoing]);
    return { incoming, outgoing, all };
  }, [activeId]);

  const styledNodes = useMemo<Node[]>(
    () =>
      nodes.map((n) => {
        const meta = DEMO_META[n.id]!;
        const isSelected = selectedId === n.id;
        const isHovered = hoveredId === n.id;
        const isRelated = connected.all.has(n.id);
        const dimmed = Boolean(activeId) && !isRelated;
        return {
          ...n,
          // NEVER set `transform` on React Flow node.style — React Flow uses it for translate(x,y) positioning.
          // Render visual scale cleanly on the inner label element instead.
          data: {
            label: (
              <span
                className="nx-topo-node-label"
                style={{
                  display: 'inline-block',
                  transform: isHovered || isSelected ? 'scale(1.06)' : 'scale(1)',
                  transition: 'transform 180ms cubic-bezier(0.16, 1, 0.3, 1)',
                }}
              >
                {meta.label}
              </span>
            ),
          },
          style: {
            background: isSelected ? 'var(--accent-muted)' : 'var(--surface)',
            color: 'var(--text-primary)',
            border: `1px solid ${isSelected ? 'var(--accent-red)' : isRelated ? 'var(--text-primary)' : 'var(--border-default)'}`,
            borderRadius: 4,
            fontSize: 11,
            fontFamily: 'var(--font-mono)',
            padding: '6px 10px',
            opacity: dimmed ? 0.28 : 1,
            boxShadow: isSelected
              ? '0 0 0 2px rgba(229, 72, 63, 0.3), 0 6px 16px rgba(0, 0, 0, 0.3)'
              : isHovered
                ? '0 4px 12px rgba(0, 0, 0, 0.25)'
                : 'none',
            transition: 'opacity 180ms ease, border-color 180ms ease, background 180ms ease, box-shadow 180ms ease',
            cursor: 'pointer',
            zIndex: isSelected ? 10 : isHovered ? 8 : 1,
          },
        };
      }),
    [nodes, selectedId, hoveredId, activeId, connected]
  );

  const styledEdges = useMemo<Edge[]>(
    () =>
      RAW_EDGES.map((e) => {
        const touchesActive = Boolean(activeId) && (e.source === activeId || e.target === activeId);
        const stroke = touchesActive ? '#E5483F' : '#4B5056';
        return {
          id: e.id,
          source: e.source,
          target: e.target,
          animated: touchesActive,
          style: {
            stroke,
            strokeWidth: touchesActive ? 1.8 : 1.1,
            strokeDasharray: e.kind === 'calls' ? '4 4' : undefined,
            opacity: activeId && !touchesActive ? 0.14 : 0.9,
            transition: 'opacity 150ms ease, stroke 150ms ease',
          },
          markerEnd: { type: MarkerType.ArrowClosed, color: stroke, width: 13, height: 13 },
        };
      }),
    [activeId]
  );

  const handleReset = useCallback(() => {
    setNodes(buildInitialNodes());
    setSelectedId(null);
    window.setTimeout(() => void fitView({ padding: 0.18, duration: 220 }), 20);
  }, [setNodes, fitView]);

  const inspected = selectedId ? DEMO_META[selectedId] : hoveredId ? DEMO_META[hoveredId] : null;

  return (
    <div className="nx-topo" aria-label="Interactive codebase topology demo">
      <div className="nx-topo__bar">
        <span>Interactive topology preview · click any node</span>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <button
            type="button"
            className="nx-collapse-btn"
            title="Fit to view"
            aria-label="Fit to view"
            onClick={() => void fitView({ padding: 0.18, duration: 200 })}
          >
            <Maximize2 size={12} />
          </button>
          <button
            type="button"
            className="nx-collapse-btn"
            title="Reset layout"
            aria-label="Reset layout"
            onClick={handleReset}
          >
            <RotateCcw size={12} />
          </button>
        </div>
      </div>

      <div style={{ height: 320, borderRadius: 4, overflow: 'hidden', background: 'var(--background)' }}>
        <ReactFlow
          nodes={styledNodes}
          edges={styledEdges}
          onNodesChange={onNodesChange}
          onNodeClick={(_evt, node) =>
            setSelectedId((prev) => (prev === node.id ? null : node.id))
          }
          onNodeMouseEnter={(_evt, node) => setHoveredId(node.id)}
          onNodeMouseLeave={() => setHoveredId(null)}
          onPaneClick={() => setSelectedId(null)}
          fitView
          fitViewOptions={{ padding: 0.18 }}
          nodesDraggable
          panOnDrag
          zoomOnScroll
          proOptions={{ hideAttribution: true }}
        >
          <Background color="#26292D" gap={24} size={1} />
          <Controls showInteractive={false} />
        </ReactFlow>
      </div>

      {inspected ? (
        <div
          style={{
            marginTop: 8,
            padding: '10px 12px',
            borderRadius: 4,
            background: 'var(--surface)',
            border: `1px solid ${selectedId ? 'var(--accent-red)' : 'var(--border-default)'}`,
            display: 'flex',
            flexDirection: 'column',
            gap: 4,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <span className="rv-mono" style={{ fontSize: 12, color: 'var(--text-primary)' }}>
              <strong style={{ color: selectedId ? 'var(--accent-red)' : 'var(--text-secondary)' }}>{inspected.layer}</strong> · {inspected.label}
              <span style={{ color: 'var(--text-muted)', marginLeft: 8 }}>{inspected.role}</span>
            </span>
            {selectedId ? (
              <button
                type="button"
                className="nx-collapse-btn"
                aria-label="Clear selection"
                onClick={() => setSelectedId(null)}
              >
                <X size={12} />
              </button>
            ) : null}
          </div>
          <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{inspected.summary}</span>
          <span className="rv-mono" style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
            {connected.incoming.size} incoming · {connected.outgoing.size} outgoing · drag nodes or scroll to zoom
          </span>
        </div>
      ) : (
        <div style={{ marginTop: 8, fontSize: 11.5, fontFamily: 'var(--font-mono)', color: 'var(--text-muted)', textAlign: 'center' }}>
          Click or hover a node to inspect dependencies · Drag to rearrange
        </div>
      )}
    </div>
  );
}

/**
 * Interactive React Flow dependency graph preview for the onboarding hero.
 * Uses clearly labeled demo data so it is never confused with real analysis output.
 */
export function NexusNetwork() {
  return (
    <ReactFlowProvider>
      <InteractiveTopologyInner />
    </ReactFlowProvider>
  );
}
