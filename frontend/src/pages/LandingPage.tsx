import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, useScroll, useTransform } from 'framer-motion';
import {
  Activity,
  ArrowRight,
  GitBranch,
  Layers,
  MessageSquareCode,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { MOTION_EASE } from '@/animations/motionTokens';
import { NexusNetwork } from '@/components/NexusNetwork';
import { Pill } from '@/components/Pill';
import { RepoVerseLogo } from '@/components/RepoVerseLogo';

const TICKER_ITEMS = [
  'Dependency Graph Intelligence',
  'Architectural X-Ray',
  'Change Impact Simulator',
  'Grounded Ask Your Codebase',
  'Technical Debt Radar',
  'Commit Evolution Intelligence',
  'Read-Only Static Analysis',
  'Zero Raw Source Persistence',
];

const ARCH_LAYERS = [
  { id: 'entry', label: 'Entry Points', count: 'server.ts · app.ts', role: 'Bootstrap & runtime setup' },
  { id: 'api', label: 'API Layer', count: 'routes · controllers', role: 'HTTP contracts & validation' },
  { id: 'services', label: 'Domain Services', count: 'analyzer · rag · debt', role: 'Core static & AI intelligence' },
  { id: 'persistence', label: 'Persistence', count: 'mongoose models', role: 'Graphs, snapshots & metadata' },
];

const IMPACT_TARGETS: Record<string, { label: string; hits: string[]; risk: string }> = {
  'auth.service.ts': {
    label: 'auth.service.ts',
    hits: ['auth.controller.ts', 'requireAuth.ts', 'socket/index.ts'],
    risk: 'High · 3 direct dependents',
  },
  'graphNode.model.ts': {
    label: 'graphNode.model.ts',
    hits: ['architecture.ts', 'impactSimulator.ts', 'technicalDebt.ts', 'codebaseRag.ts'],
    risk: 'Critical · 4 intelligence modules',
  },
  'api.routes.ts': {
    label: 'api.routes.ts',
    hits: ['app.ts', 'e2e.workflow.test.ts'],
    risk: 'Moderate · 2 downstream paths',
  },
};

const DEBT_BARS = [
  { label: 'Critical hotspots', pct: 18, color: 'var(--accent-red)', count: 'Cycle / coupling alerts' },
  { label: 'High complexity', pct: 34, color: 'var(--accent-brass)', count: 'Long functions & fan-in' },
  { label: 'Medium heuristics', pct: 52, color: 'var(--accent-steel)', count: 'Large files & dup candidates' },
  { label: 'Clean modules', pct: 85, color: 'var(--accent-olive)', count: 'Healthy dependency score' },
];

const EVOLUTION_SNAPSHOTS = [
  { sha: '372f51e', title: 'Initial Backend', delta: 'Baseline AST parser & dependency graph' },
  { sha: '2e5ee87', title: 'Phases 0–7 Intelligence', delta: '+X-Ray, Impact Sim, RAG, Debt Radar, Evolution' },
  { sha: 'd3ccd4f', title: 'Map & X-Ray Overhaul', delta: '+Balanced grid layout, sortable modules, scroll fix' },
];

export function LandingPage() {
  const heroStageRef = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({
    target: heroStageRef,
    offset: ['start end', 'end start'],
  });
  const floatY1 = useTransform(scrollYProgress, [0, 1], [18, -22]);
  const floatY2 = useTransform(scrollYProgress, [0, 1], [-16, 20]);

  const [activeLayer, setActiveLayer] = useState('services');
  const [impactKey, setImpactKey] = useState<string>('graphNode.model.ts');
  const [evoIdx, setEvoIdx] = useState(1);

  const selectedImpact = IMPACT_TARGETS[impactKey]!;

  return (
    <div className="pl-page">
      {/* 1. Top Ticker Bar */}
      <div className="pl-ticker" aria-hidden="true">
        <div className="pl-ticker__track">
          {[...TICKER_ITEMS, ...TICKER_ITEMS].map((item, i) => (
            <span key={`${item}-${i}`}>
              <i className="pl-ticker__dot" />
              {item}
            </span>
          ))}
        </div>
      </div>

      {/* 2. Minimal Sticky Navigation */}
      <header className="pl-nav">
        <div className="pl-nav__inner">
          <Link to="/welcome" style={{ textDecoration: 'none' }}>
            <RepoVerseLogo variant="dark" layout="horizontal" size={26} />
          </Link>

          <nav className="pl-nav__links" aria-label="Landing navigation">
            <a href="#dependency" className="pl-nav__link">Dependency Map</a>
            <a href="#architecture" className="pl-nav__link">X-Ray</a>
            <a href="#impact" className="pl-nav__link">Impact Sim</a>
            <a href="#debt" className="pl-nav__link">Debt Radar</a>
            <a href="#evolution" className="pl-nav__link">Evolution</a>
          </nav>

          <div className="pl-nav__actions">
            <Link to="/login" className="btn btn--ghost btn--sm">Sign in</Link>
            <Link to="/register" className="btn btn--primary btn--sm">Analyze a repository</Link>
          </div>
        </div>
      </header>

      {/* 3. Massive Editorial Hero + Floating Layered Showcase */}
      <section className="pl-hero">
        <motion.div
          className="pl-hero__eyebrow"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.32, ease: MOTION_EASE.out }}
        >
          <span style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--accent-red)' }} />
          Interactive Codebase Intelligence · Demo Preview Below
        </motion.div>

        <motion.h1
          className="pl-hero__title"
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.42, delay: 0.06, ease: MOTION_EASE.out }}
        >
          See beyond the code.
          <br />
          <span>Understand the connections.</span>
        </motion.h1>

        <motion.p
          className="pl-hero__sub"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.38, delay: 0.12, ease: MOTION_EASE.out }}
        >
          Transform any GitHub repository into an interactive map of its architecture,
          dependencies and hidden risks. Understand your codebase before changing it.
        </motion.p>

        <motion.div
          className="pl-hero__ctas"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.36, delay: 0.18, ease: MOTION_EASE.out }}
        >
          <Link to="/register" className="btn btn--primary btn--lg">
            Analyze a repository <ArrowRight size={15} />
          </Link>
          <a href="#dependency" className="btn btn--ghost btn--lg">
            Explore RepoVerse
          </a>
        </motion.div>

        <div ref={heroStageRef} className="pl-stage">
          <div className="pl-stage__chrome">
            <span>repoverse // interactive preview · click any node to inspect</span>
            <span>read-only static analysis</span>
          </div>

          <NexusNetwork />

          <motion.div className="pl-float-card pl-float-card--tl" style={{ y: floatY1 }}>
            <div className="pl-float-card__k">Architecture X-Ray</div>
            <div className="pl-float-card__v">Layered Pattern</div>
            <div className="pl-float-card__m">Entry → API → Services → Data</div>
          </motion.div>

          <motion.div className="pl-float-card pl-float-card--tr" style={{ y: floatY2 }}>
            <div className="pl-float-card__k">Sample Health</div>
            <div className="pl-float-card__v" style={{ color: 'var(--accent-olive)' }}>85 / 100</div>
            <div className="pl-float-card__m">0 circular dependencies</div>
          </motion.div>

          <motion.div className="pl-float-card pl-float-card--bl" style={{ y: floatY2 }}>
            <div className="pl-float-card__k">Grounded Citation</div>
            <div className="pl-float-card__m" style={{ color: 'var(--accent-red)' }}>
              auth.service.ts:42
            </div>
            <div className="pl-float-card__m">Refresh-token rotation</div>
          </motion.div>

          <motion.div className="pl-float-card pl-float-card--br" style={{ y: floatY1 }}>
            <div className="pl-float-card__k">Privacy Guarantee</div>
            <div className="pl-float-card__m">Temporary isolated clone</div>
            <div className="pl-float-card__m" style={{ color: 'var(--accent-olive)' }}>
              Raw source not persisted
            </div>
          </motion.div>
        </div>
      </section>

      {/* 4. Supported Languages & Integrations Strip */}
      <div className="pl-strip">
        <span className="pl-strip__label">Analyzes real repositories built with</span>
        <div className="pl-strip__items">
          <span>TypeScript</span>
          <span>JavaScript</span>
          <span>Python</span>
          <span>Java</span>
          <span>Go</span>
          <span>Express</span>
          <span>React</span>
          <span>GitHub APIs</span>
        </div>
      </div>

      {/* 5A. Dependency Intelligence */}
      <section id="dependency" className="pl-section">
        <div className="pl-split">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: 0.35, ease: MOTION_EASE.out }}
          >
            <span className="pl-sec-num">01 — DEPENDENCY INTELLIGENCE</span>
            <h2 className="pl-sec-title">Every file, symbol and edge in one navigable map.</h2>
            <p className="pl-sec-desc">
              Switch between hierarchical LR, TB, and compact Grid layouts automatically.
              Highlight incoming dependencies, outgoing imports, and circular chains without
              losing your place on large repositories.
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              <Pill variant="steel">File &amp; symbol levels</Pill>
              <Pill variant="steel">LR / TB / Grid layouts</Pill>
              <Pill variant="accent">Cycle detection</Pill>
            </div>
          </motion.div>
          <div className="pl-demo-box">
            <NexusNetwork />
          </div>
        </div>
      </section>

      {/* 5B. Architecture Discovery (Interactive Layer Stack) */}
      <section id="architecture" className="pl-section">
        <div className="pl-split pl-split--reverse">
          <div className="pl-demo-box">
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--text-muted)', marginBottom: 12 }}>
              <Layers size={13} style={{ verticalAlign: 'middle', marginRight: 6 }} />
              Click a layer to inspect its role
            </div>
            <div className="pl-layer-stack">
              {ARCH_LAYERS.map((layer) => {
                const active = activeLayer === layer.id;
                return (
                  <button
                    key={layer.id}
                    type="button"
                    className={`pl-layer-row ${active ? 'pl-layer-row--active' : ''}`}
                    onClick={() => setActiveLayer(layer.id)}
                  >
                    <div>
                      <strong style={{ display: 'block', fontSize: 14, color: 'var(--text-primary)' }}>
                        {layer.label}
                      </strong>
                      <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{layer.role}</span>
                    </div>
                    <span className="rv-mono" style={{ fontSize: 11, color: active ? 'var(--accent-red)' : 'var(--text-muted)' }}>
                      {layer.count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: 0.35, ease: MOTION_EASE.out }}
          >
            <span className="pl-sec-num">02 — ARCHITECTURE DISCOVERY</span>
            <h2 className="pl-sec-title">Reveal the real structure hiding in folders.</h2>
            <p className="pl-sec-desc">
              Architectural X-Ray detects layers, entry points, module roles, fan-in/fan-out,
              and unexpected cross-layer dependencies — backed by actual graph evidence instead
              of folder names alone.
            </p>
            <Link to="/register" className="btn btn--ghost">Run X-Ray on your repo <ArrowRight size={14} /></Link>
          </motion.div>
        </div>
      </section>

      {/* 5C. Change Impact Simulator (Interactive Blast Radius) */}
      <section id="impact" className="pl-section">
        <div className="pl-split">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: 0.35, ease: MOTION_EASE.out }}
          >
            <span className="pl-sec-num">03 — CHANGE IMPACT</span>
            <h2 className="pl-sec-title">Know the blast radius before you edit.</h2>
            <p className="pl-sec-desc">
              Select a component to trace direct and transitive dependents across layers.
              Static analysis estimates risk transparently — distinguishing confirmed edges
              from inferred ones.
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {Object.keys(IMPACT_TARGETS).map((k) => (
                <Pill
                  key={k}
                  interactive
                  selected={impactKey === k}
                  onClick={() => setImpactKey(k)}
                >
                  {k}
                </Pill>
              ))}
            </div>
          </motion.div>
          <div className="pl-demo-box">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <span className="rv-mono" style={{ fontSize: 12, color: 'var(--text-primary)' }}>
                <Activity size={13} color="var(--accent-red)" style={{ verticalAlign: 'middle', marginRight: 6 }} />
                Target: {selectedImpact.label}
              </span>
              <Pill variant="danger">{selectedImpact.risk}</Pill>
            </div>
            <div className="pl-impact-grid">
              {['auth.controller.ts', 'requireAuth.ts', 'socket/index.ts', 'architecture.ts', 'impactSimulator.ts', 'technicalDebt.ts', 'codebaseRag.ts', 'app.ts', 'e2e.workflow.test.ts'].map((node) => {
                const hit = selectedImpact.hits.includes(node);
                return (
                  <div key={node} className={`pl-impact-node ${hit ? 'pl-impact-node--hit' : ''}`}>
                    {node}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* 5D. Technical Debt & Grounded AI */}
      <section id="debt" className="pl-section">
        <div className="pl-split pl-split--reverse">
          <div className="pl-demo-box" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--text-muted)' }}>
              <ShieldAlert size={13} color="var(--accent-brass)" style={{ verticalAlign: 'middle', marginRight: 6 }} />
              Illustrative health &amp; debt distribution
            </div>
            {DEBT_BARS.map((bar) => (
              <div key={bar.label}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, marginBottom: 5 }}>
                  <span style={{ color: 'var(--text-primary)' }}>{bar.label}</span>
                  <span className="rv-mono" style={{ color: 'var(--text-muted)' }}>{bar.count}</span>
                </div>
                <div style={{ height: 6, borderRadius: 999, background: 'var(--surface-elevated)', overflow: 'hidden' }}>
                  <motion.div
                    initial={{ width: 0 }}
                    whileInView={{ width: `${bar.pct}%` }}
                    viewport={{ once: true }}
                    transition={{ duration: 0.65, ease: MOTION_EASE.out }}
                    style={{ height: '100%', background: bar.color, borderRadius: 999 }}
                  />
                </div>
              </div>
            ))}
          </div>

          <motion.div
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: 0.35, ease: MOTION_EASE.out }}
          >
            <span className="pl-sec-num">04 — DEBT RADAR &amp; GROUNDED AI</span>
            <h2 className="pl-sec-title">Prioritize real hotspots. Ask grounded questions.</h2>
            <p className="pl-sec-desc">
              Every finding maps to a file, symbol, and explanation — never vague scores.
              Ask Your Codebase retrieves hybrid graph evidence and cites exact paths before
              generating answers.
            </p>
            <div style={{ padding: 14, borderRadius: 8, background: 'var(--sidebar)', border: '1px solid var(--border-subtle)', fontSize: 13 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: 'var(--accent-red)', fontFamily: 'var(--font-mono)', fontSize: 11, marginBottom: 6 }}>
                <MessageSquareCode size={13} /> Sample grounded query
              </div>
              <div style={{ color: 'var(--text-primary)', marginBottom: 8 }}>“How does refresh-token rotation work?”</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                <Pill variant="steel">auth.controller.ts</Pill>
                <Pill variant="steel">auth.service.ts</Pill>
                <Pill variant="steel">user.model.ts</Pill>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* 5E. Repository Evolution */}
      <section id="evolution" className="pl-section">
        <div className="pl-split">
          <div>
            <span className="pl-sec-num">05 — REPOSITORY EVOLUTION</span>
            <h2 className="pl-sec-title">Track how architecture shifts commit by commit.</h2>
            <p className="pl-sec-desc">
              Compare any two analyzed snapshots to inspect added/removed files, symbol deltas,
              coupling trends, and technical debt changes over time.
            </p>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {EVOLUTION_SNAPSHOTS.map((s, idx) => (
                <Pill key={s.sha} interactive selected={evoIdx === idx} onClick={() => setEvoIdx(idx)}>
                  <GitBranch size={11} /> {s.sha}
                </Pill>
              ))}
            </div>
          </div>
          <div className="pl-demo-box">
            <div className="rv-mono" style={{ fontSize: 11.5, color: 'var(--accent-red)', marginBottom: 6 }}>
              Snapshot {EVOLUTION_SNAPSHOTS[evoIdx]!.sha}
            </div>
            <h3 style={{ fontFamily: 'var(--font-display)', fontSize: 22, margin: '0 0 8px' }}>
              {EVOLUTION_SNAPSHOTS[evoIdx]!.title}
            </h3>
            <p style={{ fontSize: 14, color: 'var(--text-secondary)', margin: 0 }}>
              {EVOLUTION_SNAPSHOTS[evoIdx]!.delta}
            </p>
          </div>
        </div>
      </section>

      {/* 6. Strong Final CTA */}
      <section className="pl-cta">
        <h2>Ready to map your codebase?</h2>
        <p>
          Connect any public or private GitHub repository and explore its real dependency
          graph, architecture, and risk surface in seconds.
        </p>
        <div style={{ display: 'flex', justifyContent: 'center', gap: 12, flexWrap: 'wrap' }}>
          <Link to="/register" className="btn btn--primary btn--lg">
            Analyze a repository <ArrowRight size={15} />
          </Link>
          <Link to="/login" className="btn btn--ghost btn--lg">
            Sign in
          </Link>
        </div>
      </section>

      {/* 7. Minimal Footer */}
      <footer className="pl-footer">
        <div className="pl-footer__inner">
          <RepoVerseLogo variant="dark" layout="horizontal" size={22} />
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5 }}>
            <ShieldCheck size={14} color="var(--accent-olive)" />
            Read-only static analysis · Temporary workspaces · No raw source persistence
          </span>
          <div style={{ display: 'flex', gap: 18 }}>
            <Link to="/login" className="pl-nav__link">Sign in</Link>
            <Link to="/register" className="pl-nav__link">Create account</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
