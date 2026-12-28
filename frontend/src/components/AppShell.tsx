import { useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { indicatorTransition } from '@/animations/transitions';
import { overlayVariants } from '@/animations/variants';
import { AnimatedPage } from '@/components/AnimatedPage';
import {
  Activity,
  ChevronLeft,
  FolderGit2,
  GitBranch,
  Layers,
  LogOut,
  Maximize2,
  Menu,
  MessageSquareCode,
  Minimize2,
  Moon,
  Network,
  Plus,
  Search,
  Settings,
  ShieldAlert,
  Sun,
} from 'lucide-react';
import { useAuth } from '@/auth/AuthProvider';
import { useAnalysisEvents } from '@/features/realtime/useAnalysisEvents';
import { usePalette } from '@/features/palette/PaletteProvider';
import { CommandPalette } from '@/features/palette/CommandPalette';
import { RepoVerseCube } from '@/components/RepoVerseLogo';
import { useTheme } from '@/lib/theme';

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');
}

/** Official RepoVerse Modular Open Cube mark. */
function RepoVerseMark({ theme }: { theme: 'light' | 'dark' }) {
  return <RepoVerseCube variant={theme === 'dark' ? 'dark' : 'light'} size={20} />;
}

export function AppShell() {
  const { user, logout } = useAuth();
  const { theme, toggle } = useTheme();
  const { openPalette, workspace } = usePalette();
  const navigate = useNavigate();
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      void document.documentElement.requestFullscreen?.().then(() => setFullscreen(true)).catch(() => undefined);
    } else {
      void document.exitFullscreen?.().then(() => setFullscreen(false)).catch(() => undefined);
    }
  };

  useAnalysisEvents(Boolean(user));

  const closeMobile = (): void => setMobileOpen(false);
  const hasAnalysis = Boolean(workspace?.analysisId);

  const navClass = ({ isActive }: { isActive: boolean }) =>
    `nx-nav-item ${isActive ? 'nx-nav-item--active' : ''}`;

  return (
    <div className={`nx-shell ${mobileOpen ? 'nx-shell--mobile-open' : ''}`}>
      <aside
        className={`nx-sidebar ${collapsed ? 'nx-sidebar--collapsed' : ''}`}
        aria-label="Primary navigation"
      >
        <div className="nx-brand-row">
          <button
            type="button"
            className="nx-brand"
            style={{ background: 'transparent', border: 'none', padding: 0, cursor: 'pointer', textAlign: 'left' }}
            title="Go to RepoVerse homepage"
            onClick={() => {
              closeMobile();
              navigate('/welcome');
            }}
          >
            <span className="nx-brand__logo">
              <RepoVerseMark theme={theme} />
            </span>
            {!collapsed ? (
              <span>
                <div className="nx-brand__word">RepoVerse</div>
                <div className="nx-brand__ws">Codebase workspace</div>
              </span>
            ) : null}
          </button>
          <button
            type="button"
            className="nx-collapse-btn"
            onClick={() => setCollapsed((c) => !c)}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            <ChevronLeft
              size={14}
              style={{ transform: collapsed ? 'rotate(180deg)' : 'rotate(0deg)' }}
            />
          </button>
        </div>

        <button
          type="button"
          className="nx-cmd-trigger"
          onClick={() => openPalette()}
          title="Search or command palette (Ctrl/Cmd + K)"
        >
          <Search size={14} />
          {!collapsed ? (
            <>
              <span>Search…</span>
              <kbd>⌘K</kbd>
            </>
          ) : null}
        </button>

        <nav className="nx-nav-group">
          {!collapsed ? <div className="nx-nav-label">Core</div> : null}
          <NavLink to="/" end className={navClass} onClick={closeMobile} title="Repositories">
            {({ isActive }) => (
              <>
                {isActive ? (
                  <motion.span
                    className="nx-nav-active-bar"
                    layoutId="nx-nav-active"
                    transition={indicatorTransition}
                  />
                ) : null}
                <FolderGit2 size={15} />
                {!collapsed ? <span>Repositories</span> : null}
              </>
            )}
          </NavLink>

          {!collapsed ? <div className="nx-nav-label">Intelligence</div> : null}
          <button
            type="button"
            className="nx-nav-item"
            title="Codebase Map"
            onClick={() => {
              closeMobile();
              if (hasAnalysis) workspace?.onSetView('map');
              else navigate('/');
            }}
          >
            <Network size={15} />
            {!collapsed ? <span>Codebase Map</span> : null}
          </button>
          <button
            type="button"
            className="nx-nav-item"
            title="Architecture"
            onClick={() => {
              closeMobile();
              if (hasAnalysis) workspace?.onSetView('architecture');
              else navigate('/');
            }}
          >
            <Layers size={15} />
            {!collapsed ? <span>Architecture</span> : null}
          </button>
          <button
            type="button"
            className="nx-nav-item"
            title="Impact Analysis"
            onClick={() => {
              closeMobile();
              if (hasAnalysis) workspace?.onSetView('impact');
              else navigate('/');
            }}
          >
            <Activity size={15} />
            {!collapsed ? <span>Impact Analysis</span> : null}
          </button>
          <button
            type="button"
            className="nx-nav-item"
            title="AI Assistant"
            onClick={() => {
              closeMobile();
              if (hasAnalysis) workspace?.onSetView('assistant');
              else navigate('/');
            }}
          >
            <MessageSquareCode size={15} />
            {!collapsed ? <span>AI Assistant</span> : null}
          </button>
          <button
            type="button"
            className="nx-nav-item"
            title="Technical Debt"
            onClick={() => {
              closeMobile();
              if (hasAnalysis) workspace?.onSetView('debt');
              else navigate('/');
            }}
          >
            <ShieldAlert size={15} />
            {!collapsed ? <span>Technical Debt</span> : null}
          </button>
          <button
            type="button"
            className="nx-nav-item"
            title="Evolution"
            onClick={() => {
              closeMobile();
              if (hasAnalysis) workspace?.onSetView('evolution');
              else navigate('/');
            }}
          >
            <GitBranch size={15} />
            {!collapsed ? <span>Evolution</span> : null}
          </button>
        </nav>

        <div className="nx-nav-spacer" />

        <nav className="nx-nav-group">
          <button
            type="button"
            className={`nx-nav-item ${location.pathname === '/settings' ? 'nx-nav-item--active' : ''}`}
            title="Settings"
            onClick={() => {
              closeMobile();
              navigate('/settings');
            }}
          >
            <Settings size={15} />
            {!collapsed ? <span>Settings</span> : null}
          </button>
        </nav>

        <div className="nx-user-rail">
          <span className="nx-avatar" aria-hidden="true">
            {initials(user?.name ?? 'RV')}
          </span>
          {!collapsed ? (
            <>
              <div className="nx-user-meta">
                <strong>{user?.name}</strong>
                <span>{user?.email}</span>
              </div>
              <button
                type="button"
                className="nx-collapse-btn"
                onClick={toggle}
                title="Toggle theme"
                aria-label="Toggle theme"
              >
                {theme === 'dark' ? <Sun size={14} /> : <Moon size={14} />}
              </button>
              <button
                type="button"
                className="nx-collapse-btn"
                title="Log out"
                aria-label="Log out"
                onClick={() => void logout().then(() => navigate('/login'))}
              >
                <LogOut size={14} />
              </button>
            </>
          ) : null}
        </div>
      </aside>

      <div className="kv-main">
        <div className="kv-topbar" role="banner">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <button
              type="button"
              className="kv-icon-pill nx-mobile-only"
              aria-label="Open navigation"
              onClick={() => setMobileOpen(true)}
              style={{ display: 'none' }}
            >
              <Menu size={16} />
            </button>
            <button
              type="button"
              className="kv-topbar__ws"
              style={{ cursor: 'pointer' }}
              title="Go to RepoVerse homepage"
              onClick={() => navigate('/welcome')}
            >
              <span className="kv-topbar__badge">RV</span>
              <span>RepoVerse Studio</span>
            </button>
          </div>

          <button
            type="button"
            className="kv-topbar__search"
            onClick={() => openPalette()}
            aria-label="Search repositories, files, symbols"
          >
            <Search size={14} />
            <span>Search repos, files, symbols…</span>
            <kbd>Ctrl K</kbd>
          </button>

          <div className="kv-topbar__actions">
            <button
              type="button"
              className="kv-icon-pill"
              onClick={toggle}
              title="Toggle theme"
              aria-label="Toggle theme"
            >
              {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
            </button>
            <button
              type="button"
              className="kv-icon-pill"
              onClick={toggleFullscreen}
              title="Toggle fullscreen"
              aria-label="Toggle fullscreen"
            >
              {fullscreen ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
            </button>
            <NavLink to="/" className="btn btn--primary btn--sm">
              <Plus size={14} /> Analyze repo
            </NavLink>
          </div>
        </div>

        <header className="nx-mobile-bar">
          <button
            type="button"
            className="nx-collapse-btn"
            aria-label="Open navigation"
            onClick={() => setMobileOpen(true)}
          >
            <Menu size={18} />
          </button>
          <span style={{ fontWeight: 600, fontSize: 14 }}>RepoVerse</span>
          <button
            type="button"
            className="nx-collapse-btn"
            aria-label="Search"
            onClick={() => openPalette()}
          >
            <Search size={16} />
          </button>
        </header>
        <main className="app-content">
          <AnimatedPage key={location.pathname}>
            <Outlet />
          </AnimatedPage>
        </main>
      </div>

      <AnimatePresence>
        {mobileOpen ? (
          <motion.button
            type="button"
            className="sidebar-scrim"
            aria-label="Close navigation"
            variants={overlayVariants}
            initial="initial"
            animate="animate"
            exit="exit"
            onClick={closeMobile}
          />
        ) : null}
      </AnimatePresence>

      <CommandPalette />
    </div>
  );
}
