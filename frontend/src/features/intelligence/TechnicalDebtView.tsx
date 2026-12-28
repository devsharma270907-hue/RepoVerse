import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'framer-motion';
import { Download, ShieldAlert, Sparkles } from 'lucide-react';
import { collapseVariants } from '@/animations/variants';
import {
  exportDebtReport,
  getDebtOverview,
  listDebtFindings,
  remediateDebtFinding,
} from '@/api/intelligenceApi';
import { Button, ErrorNotice, Spinner } from '@/components/ui';
import { downloadBlob } from '@/lib/download';

export function TechnicalDebtView({
  analysisId,
  onSelectFile,
}: {
  analysisId: string;
  onSelectFile: (path: string) => void;
}) {
  const [severity, setSeverity] = useState<string>('');
  const [category, setCategory] = useState<string>('');
  const [page, setPage] = useState(1);
  const [remediation, setRemediation] = useState<{
    findingId: string;
    explanation: string;
    suggestedSteps: string[];
    tradeOffs: string[];
  } | null>(null);

  const overview = useQuery({
    queryKey: ['debt-overview', analysisId],
    queryFn: () => getDebtOverview(analysisId),
  });

  const findings = useQuery({
    queryKey: ['debt-findings', analysisId, severity, category, page],
    queryFn: () =>
      listDebtFindings(analysisId, {
        ...(severity ? { severity } : {}),
        ...(category ? { category } : {}),
        page,
        limit: 15,
      }),
  });

  const remediate = useMutation({
    mutationFn: (findingId: string) => remediateDebtFinding(analysisId, findingId),
    onSuccess: (res, findingId) => {
      setRemediation({ findingId, ...res.remediation });
    },
  });

  if (overview.isLoading) {
    return <div className="loading-block"><Spinner label="Scanning Technical Debt Radar…" /></div>;
  }
  if (overview.error || !overview.data) {
    return (
      <ErrorNotice
        error={{ code: 'DEBT_ERROR', message: overview.error instanceof Error ? overview.error.message : 'Debt radar unavailable' }}
        onRetry={() => void overview.refetch()}
      />
    );
  }

  const d = overview.data;
  const handleExport = async () => {
    const blob = await exportDebtReport(analysisId);
    downloadBlob(blob, `technical-debt-${analysisId}.md`);
  };

  return (
    <div className="rv-panel">
      <div className="rv-disclaimer">{d.disclaimer}</div>

      <div className="rv-kpi-grid">
        <div className="rv-kpi">
          <span className="rv-kpi__label">Technical Debt Score</span>
          <span className="rv-kpi__value">{d.totalDebtScore}</span>
          <span className="rv-kpi__sub">weighted pressure (0–100)</span>
        </div>
        <div className="rv-kpi">
          <span className="rv-kpi__label">Code Health Score</span>
          <span className="rv-kpi__value">{d.repoHealthScore}</span>
          <span className="rv-kpi__sub">existing health metric</span>
        </div>
        <div className="rv-kpi">
          <span className="rv-kpi__label">Total Findings</span>
          <span className="rv-kpi__value">{d.findingCount}</span>
          <span className="rv-kpi__sub">{d.severityDistribution.critical} critical · {d.severityDistribution.high} high</span>
        </div>
        <div className="rv-kpi">
          <span className="rv-kpi__label">Hotspots</span>
          <span className="rv-kpi__value">{d.topHotspots.length}</span>
          <span className="rv-kpi__sub">top files by debt</span>
        </div>
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <select className="input" style={{ width: 'auto' }} value={severity} onChange={(e) => { setSeverity(e.target.value); setPage(1); }}>
            <option value="">All severities</option>
            <option value="critical">Critical</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>
          <select className="input" style={{ width: 'auto' }} value={category} onChange={(e) => { setCategory(e.target.value); setPage(1); }}>
            <option value="">All categories</option>
            {Object.keys(d.categoryDistribution).map((cat) => (
              <option key={cat} value={cat}>{cat}</option>
            ))}
          </select>
        </div>
        <Button size="sm" variant="ghost" onClick={() => void handleExport()}>
          <Download size={14} /> Export Report
        </Button>
      </div>

      <h3 className="rv-section-title"><ShieldAlert size={15} color="var(--accent-brass)" /> Findings</h3>
      <table className="rv-table">
        <thead>
          <tr><th>Priority</th><th>Severity</th><th>Category</th><th>Location</th><th>Title</th><th>AI</th></tr>
        </thead>
        <tbody>
          {(findings.data?.findings ?? []).map((f) => (
            <tr key={f.id}>
              <td className="rv-mono" style={{ color: 'var(--text-primary)' }}>P{f.priority}</td>
              <td>
                <span className={`rv-pill ${f.severity === 'critical' || f.severity === 'high' ? 'rv-pill--danger' : f.severity === 'medium' ? 'rv-pill--warn' : ''}`}>
                  {f.severity}
                </span>
              </td>
              <td><span className="rv-pill">{f.category}{f.heuristic ? ' · heuristic' : ''}</span></td>
              <td>
                <button type="button" className="link-button rv-mono" onClick={() => onSelectFile(f.path)}>
                  {f.path}{f.line ? `:${f.line}` : ''}
                </button>
              </td>
              <td>{f.title}</td>
              <td>
                <Button size="sm" variant="ghost" loading={remediate.isPending} onClick={() => remediate.mutate(f.id)}>
                  <Sparkles size={13} /> Fix idea
                </Button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {findings.data && findings.data.pagination.totalPages > 1 ? (
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <Button size="sm" variant="ghost" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Prev</Button>
          <span style={{ fontSize: 12, color: 'var(--text-secondary)', alignSelf: 'center' }}>
            Page {page} / {findings.data.pagination.totalPages}
          </span>
          <Button size="sm" variant="ghost" disabled={page >= findings.data.pagination.totalPages} onClick={() => setPage((p) => p + 1)}>Next</Button>
        </div>
      ) : null}

      <AnimatePresence>
        {remediation ? (
          <motion.div
            key={remediation.findingId}
            className="rv-kpi"
            style={{ borderColor: 'var(--accent-red)', overflow: 'hidden' }}
            variants={collapseVariants}
            initial="initial"
            animate="animate"
            exit="exit"
          >
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <strong style={{ fontSize: 13 }}>AI Remediation Suggestion (not applied)</strong>
              <button type="button" className="link-button" onClick={() => setRemediation(null)}>close</button>
            </div>
            <p style={{ fontSize: 13, margin: '6px 0', color: 'var(--text-secondary)' }}>{remediation.explanation}</p>
            <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12, color: 'var(--text-primary)' }}>
              {remediation.suggestedSteps.map((s) => <li key={s}>{s}</li>)}
            </ul>
            {remediation.tradeOffs.length > 0 ? (
              <div style={{ fontSize: 12, color: 'var(--accent-brass)', marginTop: 6 }}>
                Trade-offs: {remediation.tradeOffs.join(' · ')}
              </div>
            ) : null}
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
