import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Activity, Layers, Network, ShieldCheck, Sparkles } from 'lucide-react';
import { MOTION_EASE } from '@/animations/motionTokens';
import { RepoVerseLogo } from '@/components/RepoVerseLogo';
import { CinematicTopology } from './CinematicTopology';

const FEATURES = [
  {
    icon: Network,
    title: 'Dependency Intelligence',
    desc: 'Explore how files, modules and symbols connect.',
  },
  {
    icon: Activity,
    title: 'Change Impact',
    desc: 'Understand the blast radius before modifying code.',
  },
  {
    icon: Layers,
    title: 'Architecture Discovery',
    desc: 'Reveal the structure hidden inside repositories.',
  },
  {
    icon: Sparkles,
    title: 'Grounded AI',
    desc: 'Get explanations connected to actual source code.',
  },
];

export function AuthLayout({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer: ReactNode;
}) {
  return (
    <div className="rv-auth-shell">
      <aside className="rv-auth-stage" aria-label="RepoVerse overview">
        <CinematicTopology />
        <div className="rv-auth-vignette" aria-hidden="true" />

        {/* Subtle drifting editorial typography behind the foreground story */}
        <div className="rv-auth-marquee" aria-hidden="true">
          <div className="rv-auth-marquee__row rv-auth-marquee__row--left">
            UNDERSTAND · CONNECT · TRACE · UNDERSTAND · CONNECT · TRACE ·
          </div>
          <div className="rv-auth-marquee__row rv-auth-marquee__row--right rv-auth-marquee__row--accent">
            ARCHITECTURE · DISCOVER · ARCHITECTURE · DISCOVER ·
          </div>
          <div className="rv-auth-marquee__row rv-auth-marquee__row--left">
            DEPENDENCIES · INTELLIGENCE · DEPENDENCIES · INTELLIGENCE ·
          </div>
        </div>

        <div className="rv-auth-stage__inner">
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, ease: MOTION_EASE.out }}
          >
            <Link to="/welcome" className="rv-auth-brand">
              <RepoVerseLogo variant="light" layout="horizontal" size={26} />
              <span className="rv-auth-brand__tag">Codebase Intelligence</span>
            </Link>
          </motion.div>

          <div className="rv-auth-pitch">
            <motion.p
              className="rv-auth-eyebrow"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.32, delay: 0.05, ease: MOTION_EASE.out }}
            >
              Codebase Intelligence / 01
            </motion.p>

            <motion.h1
              className="rv-auth-hero-title"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.38, delay: 0.1, ease: MOTION_EASE.out }}
            >
              See beyond the code.
              <br />
              <span>Understand the connections.</span>
            </motion.h1>

            <motion.p
              className="rv-auth-lede"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.36, delay: 0.16, ease: MOTION_EASE.out }}
            >
              Transform complex repositories into navigable architecture. Discover dependencies,
              trace change impact and understand what actually happens inside your codebase.
            </motion.p>

            <motion.ul
              className="rv-auth-features"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.38, delay: 0.22, ease: MOTION_EASE.out }}
            >
              {FEATURES.map(({ icon: FeatureIcon, title: featTitle, desc }) => (
                <li key={featTitle}>
                  <FeatureIcon size={15} />
                  <div>
                    <strong>{featTitle}</strong>
                    <span>{desc}</span>
                  </div>
                </li>
              ))}
            </motion.ul>
          </div>

          <p className="rv-auth-security">
            <ShieldCheck size={14} />
            Read-only server-side analysis · Access tokens in memory · Refresh tokens in HttpOnly cookies
          </p>
        </div>
      </aside>

      <main className="rv-auth-panel">
        <motion.div
          className="rv-auth-form-wrap"
          initial={{ opacity: 0, y: 12, scale: 0.99 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.3, ease: MOTION_EASE.out }}
        >
          <header className="rv-auth-header">
            <h2>{title}</h2>
            <p>{subtitle}</p>
          </header>
          {children}
          <footer className="rv-auth-footer">{footer}</footer>
        </motion.div>

        <p className="rv-auth-legal">
          AI explanations are grounded in the repository dependency graph — always verify critical
          decisions against source.
        </p>
      </main>
    </div>
  );
}
