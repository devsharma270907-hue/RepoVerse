import { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowUpRight, GitBranch, Layers, ShieldCheck, Sparkles } from 'lucide-react';
import { useAuth } from '@/auth/AuthProvider';
import { MOTION_EASE } from '@/animations/motionTokens';
import { RepoVerseLogo } from '@/components/RepoVerseLogo';
import { YouCursor } from '@/components/YouCursor';

const TECH_STRIP = [
  'GITHUB',
  'JAVASCRIPT',
  'TYPESCRIPT',
  'PYTHON',
  'DEPENDENCY INTELLIGENCE',
  'ARCHITECTURE ANALYSIS',
  'GROUNDED AI',
];

const IMPACT_DEMOS: Record<string, { risk: string; accent: string; affected: string[] }> = {
  'auth.service.ts': {
    risk: 'High impact',
    accent: '#f15a24',
    affected: ['auth.controller.ts', 'requireAuth.ts', 'socket/index.ts'],
  },
  'graphNode.model.ts': {
    risk: 'Critical impact',
    accent: '#7650e9',
    affected: ['architecture.ts', 'impactSimulator.ts', 'technicalDebt.ts', 'codebaseRag.ts'],
  },
  'api.routes.ts': {
    risk: 'Moderate impact',
    accent: '#72bceb',
    affected: ['app.ts', 'e2e.workflow.test.ts'],
  },
};

export function LandingPage() {
  const { user } = useAuth();
  const isAuthed = Boolean(user);
  const [cursorActive, setCursorActive] = useState(true);
  const [impactTarget, setImpactTarget] = useState('graphNode.model.ts');
  const [activeLayer, setActiveLayer] = useState<'entry' | 'api' | 'services' | 'data'>('services');

  const impact = IMPACT_DEMOS[impactTarget]!;

  return (
    <div
      className="pl2-page"
      onMouseEnter={() => setCursorActive(true)}
      onMouseLeave={() => setCursorActive(false)}
    >
      <YouCursor active={cursorActive} />

      {/* Minimal Light Navigation */}
      <header className="pl2-nav">
        <div className="pl2-nav__inner">
          <Link to="/welcome" style={{ textDecoration: 'none' }}>
            <RepoVerseLogo variant="light" layout="horizontal" size={26} />
          </Link>

          <nav className="pl2-nav__menu" aria-label="Primary">
            <a href="#platform" className="pl2-nav__link">Platform</a>
            <a href="#architecture" className="pl2-nav__link">Product</a>
            <a href="#impact" className="pl2-nav__link">Solutions</a>
            <a href="#ai" className="pl2-nav__link">Resources</a>
          </nav>

          <div className="pl2-nav__actions">
            {isAuthed ? (
              <Link to="/" className="pl2-btn pl2-btn--dark">
                Open workspace <ArrowUpRight size={15} />
              </Link>
            ) : (
              <>
                <Link to="/login" className="pl2-btn pl2-btn--light">Log in</Link>
                <Link to="/register" className="pl2-btn pl2-btn--dark">
                  Analyze repository <ArrowUpRight size={15} />
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Oversized Editorial Hero */}
      <section className="pl2-hero">
        <motion.h1
          className="pl2-hero__title"
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: MOTION_EASE.out }}
        >
          The{' '}
          <span className="pl2-sym pl2-sym--orange" aria-hidden="true">*</span>
          intelligence{' '}
          <span className="pl2-sym pl2-sym--sky" aria-hidden="true">↗</span>
          space
          <br />
          <span className="pl2-sym pl2-sym--yellow" aria-hidden="true">●</span>
          for{' '}
          <span className="pl2-sym pl2-sym--violet" aria-hidden="true">◆</span>
          developers.{' '}
          <span className="pl2-sym pl2-sym--green" aria-hidden="true">+</span>
        </motion.h1>

        <motion.p
          className="pl2-hero__sub"
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.42, delay: 0.08, ease: MOTION_EASE.out }}
        >
          One connected view of your codebase. Discover dependencies, understand architecture,
          trace change impact and explore your software with grounded AI.
        </motion.p>

        <motion.div
          className="pl2-hero__ctas"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.38, delay: 0.14, ease: MOTION_EASE.out }}
        >
          <Link to={isAuthed ? '/' : '/register'} className="pl2-btn pl2-btn--dark pl2-btn--lg">
            {isAuthed ? 'Open workspace ↗' : 'Analyze a repository ↗'}
          </Link>
          <a href="#platform" className="pl2-btn pl2-btn--light pl2-btn--lg">
            Explore the platform
          </a>
        </motion.div>
      </section>

      {/* Subtle Technology Strip */}
      <div className="pl2-strip" aria-label="Supported technologies and capabilities">
        {TECH_STRIP.map((item) => (
          <span key={item}>{item}</span>
        ))}
      </div>

      {/* Asymmetrical Floating Collage */}
      <section id="platform" className="pl2-collage-wrap">
        <div className="pl2-collage">
          <motion.div
            className="pl2-art-card pl2-art-card--a"
            data-cursor="pop"
            initial={{ opacity: 0, y: 24 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.4, ease: MOTION_EASE.out }}
          >
            <span className="pl2-chip pl2-chip--yellow">Code Health</span>
            <div style={{ fontFamily: 'var(--font-display)', fontSize: 38, fontWeight: 700, lineHeight: 1 }}>
              85<span style={{ fontSize: 18, color: '#777777' }}> /100</span>
            </div>
            <p style={{ fontSize: 13, color: '#555555', margin: '8px 0 0' }}>
              Sample score from Express.js analysis · 0 circular dependencies.
            </p>
          </motion.div>

          <motion.div
            className="pl2-art-card pl2-art-card--b"
            data-cursor="pop"
            initial={{ opacity: 0, y: 24 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.42, delay: 0.06, ease: MOTION_EASE.out }}
          >
            <span className="pl2-chip pl2-chip--orange">Dependency Graph</span>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: '#171717', lineHeight: 1.9 }}>
              <div>server.ts → <strong>api.routes.ts</strong></div>
              <div>api.routes.ts → <strong>auth.service.ts</strong></div>
              <div>auth.service.ts → <strong>user.model.ts</strong></div>
            </div>
          </motion.div>

          <motion.div
            className="pl2-art-card pl2-art-card--c"
            data-cursor="pop"
            initial={{ opacity: 0, y: 24 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.44, delay: 0.12, ease: MOTION_EASE.out }}
          >
            <span className="pl2-chip pl2-chip--sky">X-Ray Pattern</span>
            <div style={{ fontFamily: 'var(--font-display)', fontSize: 22, fontWeight: 600 }}>
              Layered Architecture
            </div>
            <p style={{ fontSize: 13, color: '#555555', margin: '6px 0 0' }}>
              Entry points, API layer, domain services &amp; persistence mapped automatically.
            </p>
          </motion.div>

          <motion.div
            className="pl2-art-card pl2-art-card--d"
            data-cursor="pop"
            initial={{ opacity: 0, y: 24 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.46, delay: 0.1, ease: MOTION_EASE.out }}
          >
            <span className="pl2-chip pl2-chip--violet"><Sparkles size={11} /> Grounded AI</span>
            <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 4 }}>
              “How does refresh-token rotation work?”
            </div>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: 11.5, color: '#5431c4' }}>
              Citations: auth.controller.ts · auth.service.ts
            </div>
          </motion.div>

          <motion.div
            className="pl2-art-card pl2-art-card--e"
            data-cursor="pop"
            initial={{ opacity: 0, y: 24 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.46, delay: 0.14, ease: MOTION_EASE.out }}
          >
            <span className="pl2-chip pl2-chip--green"><GitBranch size={11} /> Privacy</span>
            <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 4 }}>
              Read-only temporary clones
            </div>
            <p style={{ fontSize: 12.5, color: '#555555', margin: 0 }}>
              Source code is never permanently stored or executed during analysis.
            </p>
          </motion.div>
        </div>
      </section>

      {/* Architecture Discovery */}
      <section id="architecture" className="pl2-section">
        <div className="pl2-split">
          <div>
            <span className="pl2-chip pl2-chip--sky"><Layers size={11} /> Architecture Discovery</span>
            <h2 className="pl2-sec-h2">Understand the structure beneath the surface.</h2>
            <p className="pl2-sec-p">
              See how your repository is actually layered — modules, entry points, fan-in,
              fan-out, and unexpected cross-layer relationships derived straight from the graph.
            </p>
          </div>
          <div className="pl2-demo-panel" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {([
              { id: 'entry', label: 'Entry Points', desc: 'server.ts · app.ts', color: '#f15a24' },
              { id: 'api', label: 'API Layer', desc: 'routes · controllers · validators', color: '#72bceb' },
              { id: 'services', label: 'Domain Services', desc: 'analyzer · rag · debt · evolution', color: '#7650e9' },
              { id: 'data', label: 'Persistence', desc: 'mongoose models & graph edges', color: '#83b34a' },
            ] as const).map((layer) => {
              const selected = activeLayer === layer.id;
              return (
                <button
                  key={layer.id}
                  type="button"
                  onClick={() => setActiveLayer(layer.id)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '14px 16px',
                    borderRadius: 12,
                    border: `1.5px solid ${selected ? layer.color : 'rgba(23,23,23,0.1)'}`,
                    background: selected ? '#fafaf8' : '#ffffff',
                    cursor: 'pointer',
                    textAlign: 'left',
                    transition: 'border-color 160ms ease, transform 160ms ease',
                  }}
                >
                  <div>
                    <strong style={{ display: 'block', fontSize: 14.5, color: '#171717' }}>{layer.label}</strong>
                    <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11.5, color: '#777777' }}>{layer.desc}</span>
                  </div>
                  <span style={{ width: 10, height: 10, borderRadius: '50%', background: layer.color }} />
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Change Impact */}
      <section id="impact" className="pl2-section">
        <div className="pl2-split">
          <div className="pl2-demo-panel">
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
              {Object.keys(IMPACT_DEMOS).map((key) => (
                <button
                  key={key}
                  type="button"
                  className={`pl2-pill-btn ${impactTarget === key ? 'pl2-pill-btn--active' : ''}`}
                  onClick={() => setImpactTarget(key)}
                >
                  {key}
                </button>
              ))}
            </div>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: 11.5, color: impact.accent, marginBottom: 10, fontWeight: 600 }}>
              {impact.risk} · {impact.affected.length} dependent modules
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {impact.affected.map((file) => (
                <span
                  key={file}
                  style={{
                    padding: '8px 12px',
                    borderRadius: 10,
                    background: '#f8f8f6',
                    border: `1.5px solid ${impact.accent}`,
                    fontFamily: 'var(--font-mono)',
                    fontSize: 12,
                    color: '#171717',
                  }}
                >
                  {file}
                </span>
              ))}
            </div>
          </div>

          <div>
            <span className="pl2-chip pl2-chip--orange">Change Impact</span>
            <h2 className="pl2-sec-h2">Know what changes before you change it.</h2>
            <p className="pl2-sec-p">
              Select any file, class, or function to see direct and transitive dependents
              instantly — with confirmed relationships clearly distinguished from inferred ones.
            </p>
          </div>
        </div>
      </section>

      {/* Grounded AI */}
      <section id="ai" className="pl2-section">
        <div className="pl2-split">
          <div>
            <span className="pl2-chip pl2-chip--violet">Grounded AI</span>
            <h2 className="pl2-sec-h2">Ask questions. Get answers backed by code.</h2>
            <p className="pl2-sec-p">
              RepoVerse retrieves hybrid graph, symbol, and file evidence before answering, so
              every explanation points directly to real paths and line references.
            </p>
            <Link to="/register" className="pl2-btn pl2-btn--dark">
              Try Ask Your Codebase ↗
            </Link>
          </div>
          <div className="pl2-demo-panel">
            <div style={{ padding: 14, borderRadius: 12, background: '#f8f8f6', marginBottom: 12, fontSize: 14, fontWeight: 500 }}>
              “Where is the database connection established and how are refreshes rotated?”
            </div>
            <div style={{ fontSize: 13.5, color: '#555555', lineHeight: 1.6, marginBottom: 12 }}>
              MongoDB connects at startup via <code style={{ fontFamily: 'var(--font-mono)', color: '#171717' }}>src/config/db.ts</code>.
              Refresh tokens are rotated inside <code style={{ fontFamily: 'var(--font-mono)', color: '#171717' }}>auth.service.ts</code> and
              preserved in HttpOnly cookies.
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              <span className="pl2-chip pl2-chip--sky" style={{ margin: 0 }}>db.ts</span>
              <span className="pl2-chip pl2-chip--orange" style={{ margin: 0 }}>auth.service.ts</span>
              <span className="pl2-chip pl2-chip--green" style={{ margin: 0 }}>auth.controller.ts</span>
            </div>
          </div>
        </div>
      </section>

      {/* Final CTA */}
      <section className="pl2-cta">
        <h2>Start seeing your codebase clearly.</h2>
        <div style={{ display: 'flex', justifyContent: 'center', gap: 12, flexWrap: 'wrap', marginTop: 26 }}>
          <Link to="/register" className="pl2-btn pl2-btn--dark pl2-btn--lg">
            Analyze a repository ↗
          </Link>
          <Link to="/login" className="pl2-btn pl2-btn--light pl2-btn--lg">
            Log in
          </Link>
        </div>
      </section>

      {/* Minimal White Footer */}
      <footer className="pl2-footer">
        <div className="pl2-footer__inner">
          <RepoVerseLogo variant="light" layout="horizontal" size={22} />
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <ShieldCheck size={14} color="#83b34a" />
            Read-only static analysis · No raw source persistence
          </span>
          <div style={{ display: 'flex', gap: 18 }}>
            <Link to="/login" className="pl2-nav__link">Log in</Link>
            <Link to="/register" className="pl2-nav__link">Sign up</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
