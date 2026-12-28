import { Link } from 'react-router-dom';
import {
  Background,
  Controls,
  MarkerType,
  ReactFlow,
  type Edge,
  type Node,
} from '@xyflow/react';
import { motion } from 'framer-motion';
import {
  Activity,
  GitBranch,
  Layers,
  MessageSquareCode,
  Network,
  ShieldAlert,
} from 'lucide-react';
import { RepoVerseLogo } from '@/components/RepoVerseLogo';
import '@xyflow/react/dist/style.css';

const DEMO_NODES: Node[] = [
  {
    id: 'server',
    position: { x: 185, y: 16 },
    data: { label: 'server.ts' },
    style: { background: 'var(--surface)', color: 'var(--text-primary)', border: '1px solid var(--accent-red)', borderRadius: 4, fontSize: 12, fontFamily: 'var(--font-mono)', padding: '6px 12px' },
  },
  {
    id: 'routes',
    position: { x: 40, y: 108 },
    data: { label: 'auth.routes.ts' },
    style: { background: 'var(--surface)', color: 'var(--text-primary)', border: '1px solid var(--border-default)', borderRadius: 4, fontSize: 12, fontFamily: 'var(--font-mono)', padding: '6px 12px' },
  },
  {
    id: 'insights',
    position: { x: 265, y: 108 },
    data: { label: 'insights.routes.ts' },
    style: { background: 'var(--surface)', color: 'var(--text-primary)', border: '1px solid var(--border-default)', borderRadius: 4, fontSize: 12, fontFamily: 'var(--font-mono)', padding: '6px 12px' },
  },
  {
    id: 'service',
    position: { x: 40, y: 204 },
    data: { label: 'auth.service.ts' },
    style: { background: 'var(--surface)', color: 'var(--text-secondary)', border: '1px solid var(--border-default)', borderRadius: 4, fontSize: 12, fontFamily: 'var(--font-mono)', padding: '6px 12px' },
  },
  {
    id: 'arch',
    position: { x: 265, y: 204 },
    data: { label: 'architecture.ts' },
    style: { background: 'var(--surface)', color: 'var(--text-secondary)', border: '1px solid var(--border-default)', borderRadius: 4, fontSize: 12, fontFamily: 'var(--font-mono)', padding: '6px 12px' },
  },
  {
    id: 'db',
    position: { x: 160, y: 292 },
    data: { label: 'graphNode.model.ts' },
    style: { background: 'var(--sidebar)', color: 'var(--text-primary)', border: '1px solid var(--border-strong)', borderRadius: 4, fontSize: 12, fontFamily: 'var(--font-mono)', padding: '6px 12px' },
  },
];

const DEMO_EDGES: Edge[] = [
  { id: 'e1', source: 'server', target: 'routes', animated: true, style: { stroke: '#E5483F' }, markerEnd: { type: MarkerType.ArrowClosed, color: '#E5483F' } },
  { id: 'e2', source: 'server', target: 'insights', animated: true, style: { stroke: '#E5483F' }, markerEnd: { type: MarkerType.ArrowClosed, color: '#E5483F' } },
  { id: 'e3', source: 'routes', target: 'service', style: { stroke: '#4B5056' }, markerEnd: { type: MarkerType.ArrowClosed, color: '#4B5056' } },
  { id: 'e4', source: 'insights', target: 'arch', style: { stroke: '#4B5056' }, markerEnd: { type: MarkerType.ArrowClosed, color: '#4B5056' } },
  { id: 'e5', source: 'service', target: 'db', style: { stroke: '#4B5056' }, markerEnd: { type: MarkerType.ArrowClosed, color: '#4B5056' } },
  { id: 'e6', source: 'arch', target: 'db', style: { stroke: '#4B5056' }, markerEnd: { type: MarkerType.ArrowClosed, color: '#4B5056' } },
];

const FEATURES = [
  {
    icon: Network,
    title: 'Interactive Codebase Map',
    desc: 'Explore file-level and symbol-level import, call, and inheritance graphs with progressive filtering, minimap, and inspector panels.',
  },
  {
    icon: Layers,
    title: 'Architectural X-Ray',
    desc: 'Automatically detect layers, entry points, module roles, architectural patterns, bottlenecks, and unexpected dependency directions.',
  },
  {
    icon: Activity,
    title: 'Change Impact Simulator',
    desc: 'Estimate static blast radius for hypothetical signature, method, or interface changes — distinguishing confirmed from inferred edges.',
  },
  {
    icon: MessageSquareCode,
    title: 'Ask Your Codebase',
    desc: 'Multi-turn, repository-aware AI conversations grounded in hybrid RAG evidence, citations, and static execution-flow chains.',
  },
  {
    icon: ShieldAlert,
    title: 'Technical Debt Radar',
    desc: 'Prioritize complexity, coupling, cycles, duplication candidates, and dead code with transparent breakdowns and AI remediation ideas.',
  },
  {
    icon: GitBranch,
    title: 'Repository Evolution',
    desc: 'Compare analyzed commit versions across files, symbols, edges, architecture patterns, code health, and technical debt trends.',
  },
];

export function LandingPage() {
  return (
    <div className="rv-landing">
      <nav className="rv-landing__nav">
        <RepoVerseLogo variant="dark" layout="horizontal" size={26} />
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <Link to="/login" className="btn btn--ghost btn--sm">
            Sign in
          </Link>
          <Link to="/register" className="btn btn--primary btn--sm">
            Explore your repository
          </Link>
        </div>
      </nav>

      <section className="rv-landing__hero">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35 }}
        >
          <div className="rv-pill rv-pill--accent" style={{ marginBottom: 18 }}>
            Codebase Intelligence Platform
          </div>
          <h1 className="rv-landing__title">
            Understand your codebase.
            <br />
            Beyond the code.
          </h1>
          <p className="rv-landing__sub">
            Turn any GitHub repository into an interactive map of its architecture,
            dependencies and intelligence. Explore connections, uncover risks and
            ask questions about your codebase.
          </p>
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            <Link to="/register" className="btn btn--primary">
              Explore your repository
            </Link>
            <a href="#capabilities" className="btn btn--ghost">
              See how it works
            </a>
          </div>
        </motion.div>

        <motion.div
          className="rv-landing__graph-box"
          initial={{ opacity: 0, scale: 0.98 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.4 }}
        >
          <ReactFlow
            nodes={DEMO_NODES}
            edges={DEMO_EDGES}
            fitView
            nodesDraggable
            panOnDrag
            zoomOnScroll={false}
            proOptions={{ hideAttribution: true }}
          >
            <Background color="#26292D" gap={24} size={1} />
            <Controls showInteractive={false} />
          </ReactFlow>
        </motion.div>
      </section>

      <section id="capabilities" className="rv-landing__grid">
        {FEATURES.map(({ icon: FeatureIcon, title, desc }, idx) => (
          <motion.div
            key={title}
            className="rv-landing__feature"
            initial={{ opacity: 0, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.28, delay: idx * 0.04, ease: [0.16, 1, 0.3, 1] }}
          >
            <FeatureIcon size={18} color="var(--accent-red)" style={{ marginBottom: 12 }} />
            <h3>{title}</h3>
            <p>{desc}</p>
          </motion.div>
        ))}
      </section>

      <footer className="rv-landing__footer">
        RepoVerse — Built as a read-only static codebase intelligence instrument. No raw source persistence.
      </footer>
    </div>
  );
}
