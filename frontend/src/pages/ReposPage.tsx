import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  ExternalLink,
  Lock,
  Plus,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { useRegisterRepo, useRepos } from '@/api/hooks';
import { useAuth } from '@/auth/AuthProvider';
import { Badge, Button, ErrorNotice, Spinner } from '@/components/ui';
import { AddRepoDialog } from '@/features/repos/AddRepoDialog';
import { NexusNetwork } from '@/components/NexusNetwork';
import { formatBytesFromKb, formatDate } from '@/lib/format';
import { parseGitHubUrl } from '@/lib/githubUrl';
import { friendlyMessage, toAppError } from '@/lib/errors';

export function ReposPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [page, setPage] = useState(1);
  const [addOpen, setAddOpen] = useState(false);
  const [filter, setFilter] = useState('');
  const [inlineUrl, setInlineUrl] = useState('');
  const [inlineError, setInlineError] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const reposQuery = useRepos(page);
  const register = useRegisterRepo();

  const allRepos = reposQuery.data?.repos ?? [];
  const pagination = reposQuery.data?.pagination;

  const parsedInline = useMemo(() => {
    const trimmed = inlineUrl.trim();
    if (!trimmed) return null;
    return parseGitHubUrl(trimmed);
  }, [inlineUrl]);

  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return allRepos;
    return allRepos.filter((r) => `${r.owner}/${r.name}`.toLowerCase().includes(q));
  }, [allRepos, filter]);

  const privateCount = allRepos.filter((r) => r.isPrivate).length;
  const publicCount = allRepos.length - privateCount;

  const handleInlineSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setInlineError(null);
    if (!parsedInline) {
      setInlineError('Enter a valid https://github.com/owner/repo URL.');
      return;
    }
    try {
      const result = await register.mutateAsync({ url: inlineUrl.trim() });
      navigate(`/analyses/${result.analysisId}`);
    } catch (err) {
      setInlineError(friendlyMessage(toAppError(err)));
    }
  };

  const handleCopy = (id: string, url: string) => {
    void navigator.clipboard?.writeText(url);
    setCopiedId(id);
    window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1600);
  };

  return (
    <motion.div
      className="nx-page"
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
    >
      <header className="nx-header">
        <div>
          <div className="nx-crumb">workspace / repositories</div>
          <h1>Repositories</h1>
          <p>Your codebases, mapped and understood.</p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          {allRepos.length > 0 ? (
            <div className="toolbar__search">
              <Search size={14} />
              <input
                className="input input--sm"
                placeholder="Filter repositories…"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
              />
            </div>
          ) : null}
          <Button variant="primary" size="sm" onClick={() => setAddOpen(true)}>
            <Plus size={15} /> Add Repository
          </Button>
        </div>
      </header>

      {reposQuery.isLoading ? (
        <div className="loading-block">
          <Spinner label="Loading repositories…" />
        </div>
      ) : reposQuery.error ? (
        <ErrorNotice
          error={{
            code: 'REPOS_UNAVAILABLE',
            message:
              reposQuery.error instanceof Error
                ? reposQuery.error.message
                : 'Could not load repositories.',
          }}
          onRetry={() => void reposQuery.refetch()}
        />
      ) : allRepos.length === 0 ? (
        <>
          <section className="nx-onboard-hero">
            <div>
              <div className="nx-onboard-eyebrow">Codebase intelligence</div>
              <h2 className="nx-onboard-title">
                Every codebase has a structure. Discover yours.
              </h2>
              <p className="nx-onboard-desc">
                Paste a GitHub repository URL. RepoVerse parses source code, constructs a
                queryable dependency graph, detects architecture patterns, and unlocks
                change-impact simulation and grounded AI Q&amp;A.
              </p>

              <form className="nx-inline-ingest" onSubmit={(e) => void handleInlineSubmit(e)}>
                <input
                  type="url"
                  placeholder="https://github.com/owner/repository"
                  value={inlineUrl}
                  onChange={(e) => {
                    setInlineUrl(e.target.value);
                    if (inlineError) setInlineError(null);
                  }}
                  aria-label="GitHub repository URL"
                />
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  disabled={!parsedInline}
                  loading={register.isPending}
                >
                  Analyze
                </Button>
              </form>

              <AnimatePresence mode="wait">
                {parsedInline ? (
                  <motion.div
                    key="valid"
                    initial={{ opacity: 0, y: -4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.16 }}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                      marginTop: 8,
                      fontSize: 12,
                      fontFamily: 'var(--font-mono)',
                      color: 'var(--accent-olive)',
                    }}
                  >
                    <CheckCircle2 size={13} />
                    <span>
                      Ready: {parsedInline.owner}/{parsedInline.name}
                    </span>
                  </motion.div>
                ) : inlineError ? (
                  <motion.p
                    key="error"
                    initial={{ opacity: 0, y: -4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    style={{ fontSize: 12, color: 'var(--accent-red)', marginTop: 8 }}
                  >
                    {inlineError}
                  </motion.p>
                ) : null}
              </AnimatePresence>

              <div className="nx-privacy-line">
                <ShieldCheck size={13} color="var(--accent-olive)" />
                <span>
                  Repository source files are analyzed in an isolated temporary workspace and are
                  not permanently stored.
                </span>
              </div>
            </div>

            <NexusNetwork />
          </section>

          <section className="nx-steps" aria-label="How RepoVerse works">
            <div className="nx-step">
              <div className="nx-step__num">01 — Connect</div>
              <h3>Submit a GitHub repository</h3>
              <p>Public repositories work immediately; connect a read-only PAT in Settings for private repos.</p>
            </div>
            <div className="nx-step">
              <div className="nx-step__num">02 — Analyze</div>
              <h3>Parse &amp; build the graph</h3>
              <p>Extracts files, symbols, imports, calls, cycles, health scores, and architectural layers.</p>
            </div>
            <div className="nx-step">
              <div className="nx-step__num">03 — Explore</div>
              <h3>Inspect architecture &amp; risk</h3>
              <p>Navigate the interactive map, simulate change blast radius, track debt, and ask grounded questions.</p>
            </div>
          </section>
        </>
      ) : (
        <>
          <div className="kv-dash">
            <div className="kv-hero-grid">
              <div className="kv-pulse-card">
                <div>
                  <p className="kv-pulse-eyebrow">
                    Welcome back{user?.name ? `, ${user.name}` : ''} · Repository Intelligence Pulse
                  </p>
                  <div className="kv-pulse-big">
                    <span>
                      {(pagination?.total ?? allRepos.length)}{' '}
                      {(pagination?.total ?? allRepos.length) === 1 ? 'Repository' : 'Repositories'}
                    </span>
                    <span className="kv-delta-pill">Live Index</span>
                  </div>
                  <div className="kv-pulse-meta">
                    <span>{publicCount} public</span>
                    <span>·</span>
                    <span>{privateCount} private</span>
                    <span>·</span>
                    <span>{formatBytesFromKb(allRepos.reduce((acc, r) => acc + (r.sizeKb ?? 0), 0))} total</span>
                  </div>
                </div>

                {/* Minimal decorative trend curve representing repository visibility mix */}
                <svg viewBox="0 0 220 96" width="100%" height="96" aria-hidden="true">
                  <defs>
                    <linearGradient id="kvYellowGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#EAC35A" stopOpacity="0.34" />
                      <stop offset="100%" stopColor="#EAC35A" stopOpacity="0.02" />
                    </linearGradient>
                  </defs>
                  <path
                    d="M8,66 C48,60 66,34 112,44 C156,54 178,24 212,28 L212,86 L8,86 Z"
                    fill="url(#kvYellowGrad)"
                  />
                  <path
                    d="M8,66 C48,60 66,34 112,44 C156,54 178,24 212,28"
                    fill="none"
                    stroke="#EAC35A"
                    strokeWidth="2.8"
                    strokeLinecap="round"
                  />
                  <path
                    d="M8,74 C52,70 78,62 122,56 C162,50 182,42 212,34"
                    fill="none"
                    stroke="#75B9E8"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                  />
                  <circle cx="112" cy="44" r="4.5" fill="#17191D" stroke="#FFFFFF" strokeWidth="2" />
                </svg>
              </div>

              <div className="kv-right-stack">
                <div className="kv-quick-row">
                  <button type="button" className="kv-quick-btn" onClick={() => setAddOpen(true)}>
                    <Plus size={18} />
                    <span>Add Repository</span>
                  </button>
                  <button
                    type="button"
                    className="kv-quick-btn"
                    onClick={() => allRepos[0] && navigate(`/repos/${allRepos[0].id}`)}
                  >
                    <ExternalLink size={17} />
                    <span>Open Latest</span>
                  </button>
                </div>

                <div className="kv-kpi-2x2">
                  <div className="kv-mini-kpi">
                    <span>Total Repos</span>
                    <strong>{pagination?.total ?? allRepos.length}</strong>
                  </div>
                  <div className="kv-mini-kpi">
                    <span>Public</span>
                    <strong>
                      {publicCount}
                      <em style={{ color: '#5d8a2d' }}>open</em>
                    </strong>
                  </div>
                  <div className="kv-mini-kpi">
                    <span>Private</span>
                    <strong>
                      {privateCount}
                      <em style={{ color: '#b38909' }}>PAT</em>
                    </strong>
                  </div>
                  <div className="kv-mini-kpi">
                    <span>Modules</span>
                    <strong>
                      6
                      <em style={{ color: '#2279b0' }}>active</em>
                    </strong>
                  </div>
                </div>
              </div>
            </div>

          {filtered.length === 0 ? (
            <div style={{ padding: 32, textAlign: 'center', color: 'var(--text-secondary)', fontSize: 13 }}>
              No repositories match &ldquo;{filter}&rdquo;.{' '}
              <button type="button" className="link-button" onClick={() => setFilter('')}>
                Clear filter
              </button>
            </div>
          ) : (
            <div className="nx-repo-list">
              <div className="nx-repo-row nx-repo-row--head">
                <span>Repository</span>
                <span>Visibility</span>
                <span>Branch</span>
                <span>Size</span>
                <span>Added</span>
                <span />
              </div>
              {filtered.map((repo) => {
                const isOpen = expandedId === repo.id;
                return (
                  <div key={repo.id} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                    <div
                      className="nx-repo-row"
                      style={{ borderBottom: 'none', cursor: 'pointer' }}
                      onClick={() => setExpandedId((prev) => (prev === repo.id ? null : repo.id))}
                    >
                      <span className="nx-repo-name">
                        <span className="nx-repo-dot" />
                        <Link
                          to={`/repos/${repo.id}`}
                          style={{ color: 'inherit', textDecoration: 'none' }}
                          onClick={(e) => e.stopPropagation()}
                        >
                          {repo.owner}
                          <span style={{ color: 'var(--text-muted)' }}>/</span>
                          {repo.name}
                        </Link>
                      </span>
                      <span className="nx-repo-row__hide-sm">
                        {repo.isPrivate ? (
                          <Badge tone="amber"><Lock size={11} /> private</Badge>
                        ) : (
                          <Badge tone="green">public</Badge>
                        )}
                      </span>
                      <span className="rv-mono nx-repo-row__hide-sm">{repo.branch}</span>
                      <span className="rv-mono nx-repo-row__hide-sm">{formatBytesFromKb(repo.sizeKb)}</span>
                      <span className="rv-mono nx-repo-row__hide-sm">{formatDate(repo.createdAt)}</span>
                      {isOpen ? (
                        <ChevronDown size={15} color="var(--accent-red)" />
                      ) : (
                        <ChevronRight size={15} color="var(--text-muted)" />
                      )}
                    </div>

                    <AnimatePresence initial={false}>
                      {isOpen ? (
                        <motion.div
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: 'auto', opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          transition={{ duration: 0.18 }}
                          style={{ overflow: 'hidden', background: 'var(--surface)' }}
                        >
                          <div
                            style={{
                              padding: '10px 16px 14px 33px',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              flexWrap: 'wrap',
                              gap: 10,
                              fontSize: 12,
                            }}
                          >
                            <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', color: 'var(--text-secondary)' }}>
                              <span className="rv-mono">{repo.url}</span>
                              <span>Default branch: <strong style={{ color: 'var(--text-primary)' }}>{repo.defaultBranch ?? repo.branch}</strong></span>
                            </div>
                            <div style={{ display: 'flex', gap: 8 }}>
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => handleCopy(repo.id, repo.url)}
                              >
                                {copiedId === repo.id ? <Check size={13} /> : <Copy size={13} />}
                                {copiedId === repo.id ? 'Copied' : 'Copy URL'}
                              </Button>
                              <Link to={`/repos/${repo.id}`} className="btn btn--primary btn--sm">
                                Open Repository <ExternalLink size={13} />
                              </Link>
                            </div>
                          </div>
                        </motion.div>
                      ) : null}
                    </AnimatePresence>
                  </div>
                );
              })}
            </div>
          )}

          {pagination && pagination.totalPages > 1 ? (
            <nav className="pagination" aria-label="Repository pages">
              <Button
                size="sm"
                variant="ghost"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Previous
              </Button>
              <span>
                Page {pagination.page} of {pagination.totalPages}
              </span>
              <Button
                size="sm"
                variant="ghost"
                disabled={page >= pagination.totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </Button>
            </nav>
          ) : null}
          </div>
        </>
      )}

      <AddRepoDialog open={addOpen} onClose={() => setAddOpen(false)} />
    </motion.div>
  );
}
