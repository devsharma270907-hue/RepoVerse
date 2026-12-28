import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Layers, AlertTriangle, Compass } from 'lucide-react';
import {
  getArchitectureModules,
  getArchitectureOverview,
} from '@/api/intelligenceApi';
import { Button, ErrorNotice, Spinner } from '@/components/ui';

export function ArchitectureView({
  analysisId,
  onSelectFile,
}: {
  analysisId: string;
  onSelectFile: (path: string) => void;
}) {
  const [layerFilter, setLayerFilter] = useState<string>('');
  const overview = useQuery({
    queryKey: ['architecture', analysisId],
    queryFn: () => getArchitectureOverview(analysisId),
  });
  const modules = useQuery({
    queryKey: ['architecture-modules', analysisId, layerFilter],
    queryFn: () =>
      getArchitectureModules(
        analysisId,
        layerFilter ? { layer: layerFilter } : undefined
      ),
  });

  if (overview.isLoading) {
    return <div className="loading-block"><Spinner label="Running Architectural X-Ray…" /></div>;
  }
  if (overview.error || !overview.data) {
    return (
      <ErrorNotice
        error={{ code: 'ARCH_ERROR', message: overview.error instanceof Error ? overview.error.message : 'Architecture unavailable' }}
        onRetry={() => void overview.refetch()}
      />
    );
  }

  const data = overview.data;
  return (
    <div className="rv-panel">
      <div className="rv-kpi-grid">
        <div className="rv-kpi">
          <span className="rv-kpi__label">Detected Pattern</span>
          <span className="rv-kpi__value" style={{ fontSize: 17 }}>{data.primaryPattern.replace(/_/g, ' ')}</span>
          <span className="rv-kpi__sub">{Math.round(data.patternConfidence * 100)}% confidence</span>
        </div>
        <div className="rv-kpi">
          <span className="rv-kpi__label">Modularity</span>
          <span className="rv-kpi__value">{data.metrics.modularityScore}</span>
          <span className="rv-kpi__sub">out of 100</span>
        </div>
        <div className="rv-kpi">
          <span className="rv-kpi__label">Layers / Modules</span>
          <span className="rv-kpi__value">{data.metrics.layerCount} / {data.metrics.moduleCount}</span>
          <span className="rv-kpi__sub">{Math.round(data.metrics.crossLayerRatio * 100)}% cross-layer</span>
        </div>
        <div className="rv-kpi">
          <span className="rv-kpi__label">Entry Points</span>
          <span className="rv-kpi__value">{data.metrics.entryPointCount}</span>
          <span className="rv-kpi__sub">{data.metrics.unexpectedDependencyCount} unexpected deps</span>
        </div>
      </div>

      <div>
        <h3 className="rv-section-title"><Layers size={15} color="#E53935" /> Detected Layers</h3>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          <Button size="sm" variant={layerFilter === '' ? 'primary' : 'ghost'} onClick={() => setLayerFilter('')}>
            All layers
          </Button>
          {data.layers.map((layer) => (
            <Button
              key={layer.layer}
              size="sm"
              variant={layerFilter === layer.layer ? 'primary' : 'ghost'}
              onClick={() => setLayerFilter(layer.layer)}
            >
              {layer.layer} ({layer.fileCount})
            </Button>
          ))}
        </div>
      </div>

      {data.entryPoints.length > 0 ? (
        <div>
          <h3 className="rv-section-title"><Compass size={15} color="#F5F5F5" /> Entry Points</h3>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {data.entryPoints.map((ep) => (
              <button
                key={ep.path}
                type="button"
                className="rv-pill rv-pill--cyan rv-mono"
                style={{ cursor: 'pointer' }}
                onClick={() => onSelectFile(ep.path)}
              >
                {ep.path} · {ep.kind}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      <div>
        <h3 className="rv-section-title">Modules</h3>
        <table className="rv-table">
          <thead>
            <tr>
              <th>Module</th>
              <th>Layer</th>
              <th>Role</th>
              <th>Files</th>
              <th>Fan-In / Out</th>
              <th>Instability</th>
            </tr>
          </thead>
          <tbody>
            {(modules.data?.modules ?? []).map((mod) => (
              <tr key={mod.id}>
                <td className="rv-mono" style={{ color: '#F2F3F7' }}>
                  <button
                    type="button"
                    className="link-button rv-mono"
                    onClick={() => mod.files[0] && onSelectFile(mod.files[0])}
                  >
                    {mod.id}
                  </button>
                </td>
                <td><span className="rv-pill rv-pill--accent">{mod.primaryLayer}</span></td>
                <td><span className="rv-pill">{mod.role}</span></td>
                <td>{mod.fileCount}</td>
                <td className="rv-mono">{mod.fanIn} / {mod.fanOut}</td>
                <td className="rv-mono">{mod.instability.toFixed(2)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {data.findings.length > 0 ? (
        <div>
          <h3 className="rv-section-title"><AlertTriangle size={15} color="#E9B96E" /> Architectural Findings</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {data.findings.map((f, idx) => (
              <div key={`${f.code}-${idx}`} className="rv-kpi">
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span className={`rv-pill ${f.severity === 'high' ? 'rv-pill--danger' : f.severity === 'medium' ? 'rv-pill--warn' : ''}`}>
                    {f.severity}
                  </span>
                  <strong style={{ fontSize: 13 }}>{f.title}</strong>
                </div>
                <span className="rv-kpi__sub">{f.message}</span>
                <span className="rv-mono" style={{ fontSize: 11, color: '#6D7482' }}>
                  Evidence: {f.evidence.join(' · ')}
                </span>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
