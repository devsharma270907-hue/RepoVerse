import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Download, GitBranch, GitCommit } from 'lucide-react';
import {
  compareVersions,
  exportEvolutionReport,
  getCommitHistory,
  getEvolutionHistory,
  type VersionComparisonDto,
} from '@/api/intelligenceApi';
import { Button, Spinner } from '@/components/ui';
import { downloadBlob } from '@/lib/download';
import { shortSha } from '@/lib/format';

export function EvolutionView({ repoId }: { repoId: string }) {
  const [baseId, setBaseId] = useState('');
  const [headId, setHeadId] = useState('');
  const [comparison, setComparison] = useState<VersionComparisonDto | null>(null);

  const history = useQuery({
    queryKey: ['evolution-history', repoId],
    queryFn: () => getEvolutionHistory(repoId),
  });

  const commits = useQuery({
    queryKey: ['evolution-commits', repoId],
    queryFn: () => getCommitHistory(repoId),
  });

  const compare = useMutation({
    mutationFn: () => compareVersions(baseId, headId),
    onSuccess: (res) => setComparison(res),
  });

  const points = history.data?.points ?? [];

  const handleExport = async () => {
    if (!baseId || !headId) return;
    const blob = await exportEvolutionReport(baseId, headId);
    downloadBlob(blob, `evolution-${baseId}-${headId}.md`);
  };

  return (
    <div className="rv-panel">
      <div className="rv-disclaimer">
        {history.data?.note ?? 'Timeline reflects only actually recorded completed analyses.'}
      </div>

      <div>
        <h3 className="rv-section-title"><GitBranch size={15} color="var(--accent-orange, #f15a24)" /> Analysis History &amp; Version Comparison</h3>
        {history.isLoading ? (
          <Spinner label="Loading evolution history…" />
        ) : points.length === 0 ? (
          <p style={{ fontSize: 13.5, color: 'var(--text-secondary)' }}>No completed analyses recorded yet.</p>
        ) : (
          <>
            <div className="rv-table-wrap">
            <table className="rv-table">
              <thead>
                <tr><th>Commit</th><th>Files</th><th>Symbols</th><th>Health</th><th>Debt</th><th>Pattern</th><th>Modularity</th></tr>
              </thead>
              <tbody>
                {points.map((p) => (
                  <tr key={p.analysisId}>
                    <td className="rv-mono" style={{ color: 'var(--text-primary)', fontWeight: 600 }}>{shortSha(p.commitSha ?? undefined)}</td>
                    <td>{p.fileCount}</td>
                    <td>{p.symbolCount}</td>
                    <td>{p.healthScore ?? '—'}</td>
                    <td>{p.debtScore ?? '—'}</td>
                    <td><span className="rv-pill">{p.primaryPattern ?? '—'}</span></td>
                    <td>{p.modularityScore ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>

            {points.length >= 2 ? (
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 14, alignItems: 'center' }}>
                <select className="input" style={{ width: 'auto' }} value={baseId} onChange={(e) => setBaseId(e.target.value)}>
                  <option value="">Base analysis…</option>
                  {points.map((p) => (
                    <option key={p.analysisId} value={p.analysisId}>
                      {shortSha(p.commitSha ?? undefined)} ({p.fileCount} files)
                    </option>
                  ))}
                </select>
                <span style={{ color: 'var(--text-muted)' }}>→</span>
                <select className="input" style={{ width: 'auto' }} value={headId} onChange={(e) => setHeadId(e.target.value)}>
                  <option value="">Head analysis…</option>
                  {points.map((p) => (
                    <option key={p.analysisId} value={p.analysisId}>
                      {shortSha(p.commitSha ?? undefined)} ({p.fileCount} files)
                    </option>
                  ))}
                </select>
                <Button variant="primary" size="sm" disabled={!baseId || !headId} loading={compare.isPending} onClick={() => compare.mutate()}>
                  Compare Versions
                </Button>
                {comparison ? (
                  <Button variant="ghost" size="sm" onClick={() => void handleExport()}>
                    <Download size={14} /> Export MD
                  </Button>
                ) : null}
              </div>
            ) : (
              <p style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 10 }}>
                Run at least two analyses to compare versions over time.
              </p>
            )}
          </>
        )}
      </div>

      {comparison ? (
        <div className="rv-kpi-grid">
          <div className="rv-kpi">
            <span className="rv-kpi__label">Files Δ</span>
            <span className="rv-kpi__value">+{comparison.files.added.length} / -{comparison.files.removed.length}</span>
            <span className="rv-kpi__sub">{comparison.files.modified.length} modified</span>
          </div>
          <div className="rv-kpi">
            <span className="rv-kpi__label">Symbols Δ</span>
            <span className="rv-kpi__value">+{comparison.symbols.added.length} / -{comparison.symbols.removed.length}</span>
            <span className="rv-kpi__sub">{comparison.symbols.modified.length} modified</span>
          </div>
          <div className="rv-kpi">
            <span className="rv-kpi__label">Health / Debt Δ</span>
            <span className="rv-kpi__value">{comparison.health.scoreDelta >= 0 ? '+' : ''}{comparison.health.scoreDelta} / {comparison.health.debtScoreDelta >= 0 ? '+' : ''}{comparison.health.debtScoreDelta}</span>
            <span className="rv-kpi__sub">modularity {comparison.architecture.modularityDelta >= 0 ? '+' : ''}{comparison.architecture.modularityDelta}</span>
          </div>
          <div className="rv-kpi">
            <span className="rv-kpi__label">Cycles Δ</span>
            <span className="rv-kpi__value">+{comparison.cycles.newCycles.length} / -{comparison.cycles.resolvedCycles.length}</span>
            <span className="rv-kpi__sub">{comparison.cycles.persistentCount} persistent</span>
          </div>
        </div>
      ) : null}

      <div>
        <h3 className="rv-section-title"><GitCommit size={15} color="var(--text-primary)" /> Recent Commits (GitHub)</h3>
        {commits.isLoading ? (
          <Spinner label="Fetching commits…" />
        ) : commits.error ? (
          <p style={{ fontSize: 13, color: 'var(--text-muted)' }}>Commit history unavailable (GitHub API limit or offline).</p>
        ) : (
          <div className="rv-table-wrap">
          <table className="rv-table">
            <thead>
              <tr><th>SHA</th><th>Message</th><th>Author</th></tr>
            </thead>
            <tbody>
              {(commits.data?.commits ?? []).map((c) => (
                <tr key={c.sha}>
                  <td className="rv-mono" style={{ color: '#2279b0', fontWeight: 500 }}>{shortSha(c.sha)}</td>
                  <td style={{ color: 'var(--text-primary)', fontWeight: 500 }}>{c.message}</td>
                  <td style={{ color: 'var(--text-secondary)' }}>{c.authorName}</td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        )}
      </div>
    </div>
  );
}
