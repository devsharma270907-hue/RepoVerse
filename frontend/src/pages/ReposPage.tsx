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
import { Badge, Button, ErrorNotice, Spinner } from '@/components/ui';
import { AddRepoDialog } from '@/features/repos/AddRepoDialog';
import { NexusNetwork } from '@/components/NexusNetwork';
import { formatBytesFromKb, formatDate } from '@/lib/format';
import { parseGitHubUrl } from '@/lib/githubUrl';
import { friendlyMessage, toAppError } from '@/lib/errors';

export function ReposPage() {
  const navigate = useNavigate();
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
          <div className="nx-kpis">
            <div className="nx-kpi">
              <span>Total Repositories</span>
              <strong>{pagination?.total ?? allRepos.length}</strong>
            </div>
            <div className="nx-kpi">
              <span>Public</span>
              <strong>{publicCount}</strong>
            </div>
            <div className="nx-kpi">
              <span>Private</span>
              <strong>{privateCount}</strong>
            </div>
            <div className="nx-kpi">
              <span>Intelligence Modules</span>
              <strong style={{ fontSize: 14, color: 'var(--text-primary)', fontFamily: 'var(--font-mono)' }}>
                Map · X-Ray · AI · Debt
              </strong>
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
        </>
      )}

      <AddRepoDialog open={addOpen} onClose={() => setAddOpen(false)} />
    </motion.div>
  );
}
