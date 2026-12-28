import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Activity, Download } from 'lucide-react';
import {
  exportImpactReport,
  listImpactReports,
  simulateImpact,
  type ChangeType,
  type ImpactSimulationResponse,
} from '@/api/intelligenceApi';
import { Button, Input } from '@/components/ui';
import { downloadBlob } from '@/lib/download';

const CHANGE_OPTIONS: Array<{ value: ChangeType; label: string }> = [
  { value: 'modify_signature', label: 'Modify function signature' },
  { value: 'remove_method', label: 'Remove method' },
  { value: 'rename_symbol', label: 'Rename symbol' },
  { value: 'change_module_interface', label: 'Change module interface' },
  { value: 'remove_import', label: 'Remove import' },
  { value: 'change_class_implementation', label: 'Change class implementation' },
];

export function ImpactSimulatorView({
  analysisId,
  initialTarget,
  onSelectFile,
}: {
  analysisId: string;
  initialTarget?: string | null;
  onSelectFile: (path: string) => void;
}) {
  const [target, setTarget] = useState(initialTarget ?? '');
  const [changeType, setChangeType] = useState<ChangeType>('modify_signature');
  const [result, setResult] = useState<ImpactSimulationResponse | null>(null);

  const history = useQuery({
    queryKey: ['impact-reports', analysisId],
    queryFn: () => listImpactReports(analysisId),
  });

  const sim = useMutation({
    mutationFn: () => simulateImpact(analysisId, { target: target.trim(), changeType }),
    onSuccess: (data) => {
      setResult(data);
      void history.refetch();
    },
  });

  const handleExport = async (reportId: string) => {
    const blob = await exportImpactReport(analysisId, reportId);
    downloadBlob(blob, `impact-report-${reportId}.md`);
  };

  return (
    <div className="rv-panel">
      <h3 className="rv-section-title"><Activity size={15} color="var(--accent-orange, #f15a24)" /> Change Impact Simulator</h3>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        <div style={{ flex: '1 1 280px' }}>
          <Input
            placeholder="File path, node key (sym:...), or module id"
            value={target}
            onChange={(e) => setTarget(e.target.value)}
          />
        </div>
        <select
          className="input"
          style={{ width: 'auto', minWidth: 220 }}
          value={changeType}
          onChange={(e) => setChangeType(e.target.value as ChangeType)}
        >
          {CHANGE_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>{opt.label}</option>
          ))}
        </select>
        <Button
          variant="primary"
          loading={sim.isPending}
          disabled={!target.trim()}
          onClick={() => sim.mutate()}
        >
          Simulate Impact
        </Button>
      </div>

      {sim.error ? (
        <div className="rv-pill rv-pill--danger">
          {sim.error instanceof Error ? sim.error.message : 'Simulation failed'}
        </div>
      ) : null}

      {result ? (
        <>
          <div className="rv-disclaimer">{result.disclaimer}</div>
          <div className="rv-kpi-grid">
            <div className="rv-kpi">
              <span className="rv-kpi__label">Impact Risk</span>
              <span className="rv-kpi__value">{result.risk.score}/100</span>
              <span className={`rv-pill ${result.risk.category === 'critical' || result.risk.category === 'high' ? 'rv-pill--danger' : result.risk.category === 'medium' ? 'rv-pill--warn' : 'rv-pill--success'}`}>
                {result.risk.category}
              </span>
            </div>
            <div className="rv-kpi">
              <span className="rv-kpi__label">Dependents</span>
              <span className="rv-kpi__value">{result.summary.directDependents} / {result.summary.transitiveDependents}</span>
              <span className="rv-kpi__sub">direct / transitive</span>
            </div>
            <div className="rv-kpi">
              <span className="rv-kpi__label">Edge Certainty</span>
              <span className="rv-kpi__value">{result.summary.confirmedCount} / {result.summary.inferredCount}</span>
              <span className="rv-kpi__sub">confirmed / inferred</span>
            </div>
            <div className="rv-kpi">
              <span className="rv-kpi__label">Affected Layers</span>
              <span className="rv-kpi__value">{result.summary.affectedLayerCount}</span>
              <span className="rv-kpi__sub">{result.affectedLayers.join(', ') || 'none'}</span>
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <Button size="sm" variant="ghost" onClick={() => void handleExport(result.reportId)}>
              <Download size={14} /> Export Markdown
            </Button>
          </div>

          <div>
            <h4 className="rv-section-title">Risk Breakdown</h4>
            <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.7 }}>
              {result.risk.reasons.map((r) => <li key={r}>{r}</li>)}
            </ul>
          </div>

          {result.affectedFiles.length > 0 ? (
            <div>
              <h4 className="rv-section-title">Affected Files ({result.affectedFiles.length})</h4>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {result.affectedFiles.map((f) => (
                  <button
                    key={f}
                    type="button"
                    className="rv-pill rv-mono"
                    style={{ cursor: 'pointer' }}
                    onClick={() => onSelectFile(f)}
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          <div>
            <h4 className="rv-section-title">Recommended Verification & Tests</h4>
            <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.7 }}>
              {result.suggestedVerificationSteps.map((s) => <li key={s}>{s}</li>)}
              {result.recommendedTests.map((t) => <li key={t}>{t}</li>)}
            </ul>
          </div>
        </>
      ) : null}

      {(history.data?.reports.length ?? 0) > 0 ? (
        <div>
          <h4 className="rv-section-title">Saved Simulation Reports</h4>
          <table className="rv-table">
            <thead>
              <tr><th>Target</th><th>Change</th><th>Risk</th><th>Affected</th><th>Export</th></tr>
            </thead>
            <tbody>
              {history.data!.reports.map((r) => (
                <tr key={r.id}>
                  <td className="rv-mono">{r.target}</td>
                  <td>{r.changeType}</td>
                  <td><span className="rv-pill">{r.riskScore} ({r.riskCategory})</span></td>
                  <td>{r.affectedFileCount} files</td>
                  <td>
                    <button type="button" className="link-button" onClick={() => void handleExport(r.id)}>
                      MD
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  );
}
