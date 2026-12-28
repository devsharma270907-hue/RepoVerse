import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, ArrowUpDown, Compass, Layers, Search, X } from 'lucide-react';
import {
  getArchitectureModules,
  getArchitectureOverview,
} from '@/api/intelligenceApi';
import { Button, ErrorNotice, Input, Spinner } from '@/components/ui';

type SortKey = 'id' | 'fileCount' | 'fanIn' | 'fanOut' | 'instability';

export function ArchitectureView({
  analysisId,
  onSelectFile,
}: {
  analysisId: string;
  onSelectFile: (path: string) => void;
}) {
  const [layerFilter, setLayerFilter] = useState<string>('');
  const [search, setSearch] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('fileCount');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [selectedModId, setSelectedModId] = useState<string | null>(null);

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

  const filteredModules = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = (modules.data?.modules ?? []).filter((m) => {
      if (!q) return true;
      return (
        m.id.toLowerCase().includes(q) ||
        m.primaryLayer.toLowerCase().includes(q) ||
        m.role.toLowerCase().includes(q)
      );
    });
    const dir = sortDir === 'asc' ? 1 : -1;
    return [...list].sort((a, b) => {
      if (sortKey === 'id') return a.id.localeCompare(b.id) * dir;
      return (a[sortKey] - b[sortKey]) * dir;
    });
  }, [modules.data, search, sortKey, sortDir]);

  const selectedMod = useMemo(
    () => (modules.data?.modules ?? []).find((m) => m.id === selectedModId) ?? null,
    [modules.data, selectedModId]
  );

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSortKey(key);
      setSortDir(key === 'id' ? 'asc' : 'desc');
    }
  };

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
          <span className="rv-kpi__value" style={{ fontSize: 17, textTransform: 'capitalize' }}>
            {data.primaryPattern.replace(/_/g, ' ')}
          </span>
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
        <h3 className="rv-section-title"><Layers size={15} color="var(--accent-red)" /> Detected Layers</h3>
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
          <h3 className="rv-section-title"><Compass size={15} color="var(--text-primary)" /> Entry Points</h3>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {data.entryPoints.map((ep) => (
              <button
                key={ep.path}
                type="button"
                className="rv-pill rv-pill--steel rv-mono"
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
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, marginBottom: 10 }}>
          <h3 className="rv-section-title" style={{ margin: 0 }}>
            Modules ({filteredModules.length})
          </h3>
          <div style={{ position: 'relative', width: 'min(260px, 100%)' }}>
            <Search
              size={13}
              color="var(--text-muted)"
              style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }}
            />
            <Input
              placeholder="Filter modules…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              style={{ paddingLeft: 30, height: 32, fontSize: 12.5 }}
            />
          </div>
        </div>

        <div className="rv-table-wrap">
          <table className="rv-table">
            <thead>
              <tr>
                <th>
                  <button type="button" className="link-button" onClick={() => toggleSort('id')}>
                    Module <ArrowUpDown size={11} style={{ verticalAlign: 'middle' }} />
                  </button>
                </th>
                <th>Layer</th>
                <th>Role</th>
                <th>
                  <button type="button" className="link-button" onClick={() => toggleSort('fileCount')}>
                    Files <ArrowUpDown size={11} style={{ verticalAlign: 'middle' }} />
                  </button>
                </th>
                <th>
                  <button type="button" className="link-button" onClick={() => toggleSort('fanIn')}>
                    Fan-In <ArrowUpDown size={11} style={{ verticalAlign: 'middle' }} />
                  </button>
                </th>
                <th>
                  <button type="button" className="link-button" onClick={() => toggleSort('fanOut')}>
                    Fan-Out <ArrowUpDown size={11} style={{ verticalAlign: 'middle' }} />
                  </button>
                </th>
                <th>
                  <button type="button" className="link-button" onClick={() => toggleSort('instability')}>
                    Instability <ArrowUpDown size={11} style={{ verticalAlign: 'middle' }} />
                  </button>
                </th>
              </tr>
            </thead>
            <tbody>
              {filteredModules.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ textAlign: 'center', color: 'var(--text-muted)', padding: 20 }}>
                    No modules match the current filter.
                  </td>
                </tr>
              ) : (
                filteredModules.map((mod) => (
                  <tr
                    key={mod.id}
                    style={{
                      background: selectedModId === mod.id ? 'var(--accent-muted)' : undefined,
                    }}
                  >
                    <td className="rv-mono" style={{ color: 'var(--text-primary)' }}>
                      <button
                        type="button"
                        className="link-button rv-mono"
                        onClick={() => setSelectedModId((prev) => (prev === mod.id ? null : mod.id))}
                      >
                        {mod.id}
                      </button>
                    </td>
                    <td><span className="rv-pill rv-pill--accent">{mod.primaryLayer}</span></td>
                    <td><span className="rv-pill">{mod.role}</span></td>
                    <td className="rv-mono">{mod.fileCount}</td>
                    <td className="rv-mono">{mod.fanIn}</td>
                    <td className="rv-mono">{mod.fanOut}</td>
                    <td className="rv-mono">{mod.instability.toFixed(2)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {selectedMod ? (
          <div className="rv-kpi" style={{ marginTop: 12, borderColor: 'var(--accent-red)' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
              <strong className="rv-mono" style={{ fontSize: 13, color: 'var(--text-primary)' }}>
                {selectedMod.id} · {selectedMod.fileCount} files
              </strong>
              <button
                type="button"
                className="nx-collapse-btn"
                aria-label="Close module details"
                onClick={() => setSelectedModId(null)}
              >
                <X size={13} />
              </button>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {selectedMod.files.map((filePath) => (
                <button
                  key={filePath}
                  type="button"
                  className="rv-pill rv-pill--steel rv-mono"
                  style={{ cursor: 'pointer' }}
                  onClick={() => onSelectFile(filePath)}
                >
                  {filePath}
                </button>
              ))}
            </div>
          </div>
        ) : null}
      </div>

      {data.findings.length > 0 ? (
        <div>
          <h3 className="rv-section-title"><AlertTriangle size={15} color="var(--accent-brass)" /> Architectural Findings</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {data.findings.map((f, idx) => (
              <div key={`${f.code}-${idx}`} className="rv-kpi">
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <span className={`rv-pill ${f.severity === 'high' ? 'rv-pill--danger' : f.severity === 'medium' ? 'rv-pill--warning' : ''}`}>
                    {f.severity}
                  </span>
                  <strong style={{ fontSize: 13 }}>{f.title}</strong>
                </div>
                <span className="rv-kpi__sub">{f.message}</span>
                <span className="rv-mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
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
