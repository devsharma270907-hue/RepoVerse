import { memo } from 'react';
import { Handle, Position } from '@xyflow/react';
import type { NodeProps } from '@xyflow/react';
import { Boxes, Database, FileCode2, FolderGit2, Layers, ShieldCheck, Terminal, TestTube2 } from 'lucide-react';

export interface IsoModuleData {
  label: string;
  fileCount: number;
  fanIn: number;
  fanOut: number;
  theme: 'green' | 'violet' | 'orange' | 'blue' | 'yellow';
  selected?: boolean;
  onDrill?: (groupKey: string) => void;
  [key: string]: unknown;
}

const THEMES = {
  green: { bg: '#eff9f2', border: '#4e9a67', badgeBg: '#d8f0e0', badgeInk: '#1f6137', accent: '#1e7340' },
  violet: { bg: '#f4f0fe', border: '#876bd4', badgeBg: '#e4dbfc', badgeInk: '#493099', accent: '#5a3ec2' },
  orange: { bg: '#fff4eb', border: '#e5884a', badgeBg: '#fde2ce', badgeInk: '#9c420e', accent: '#d15a15' },
  blue: { bg: '#edf6fd', border: '#549cd6', badgeBg: '#d5ebfa', badgeInk: '#18578a', accent: '#1e72b8' },
  yellow: { bg: '#fdf8e8', border: '#d4a635', badgeBg: '#f8ebc2', badgeInk: '#7a5905', accent: '#a87d0d' },
} as const;

function pickIcon(label: string) {
  const l = label.toLowerCase();
  if (l.includes('auth') || l.includes('sec')) return ShieldCheck;
  if (l.includes('test') || l.includes('spec')) return TestTube2;
  if (l.includes('db') || l.includes('model') || l.includes('data')) return Database;
  if (l.includes('example') || l.includes('demo') || l.includes('bench')) return Terminal;
  if (l.includes('lib') || l.includes('core') || l.includes('src')) return Layers;
  if (l.includes('root') || l.includes('app')) return FolderGit2;
  if (l.includes('util') || l.includes('helper')) return Boxes;
  return FileCode2;
}

export const IsoModuleNode = memo(function IsoModuleNode({ id, data }: NodeProps) {
  const d = data as unknown as IsoModuleData;
  const t = THEMES[d.theme] ?? THEMES.green;
  const Icon = pickIcon(d.label);

  return (
    <div
      className={`iso-node ${d.selected ? 'iso-node--selected' : ''}`}
      onClick={() => d.onDrill?.(id)}
      title={`Click to inspect ${d.label} (${d.fileCount} files)`}
    >
      <Handle type="target" position={Position.Left} id="l-t" className="iso-handle" />
      <Handle type="target" position={Position.Right} id="r-t" className="iso-handle" />
      <Handle type="target" position={Position.Top} id="t-t" className="iso-handle" />
      <Handle type="target" position={Position.Bottom} id="b-t" className="iso-handle" />

      {/* Rotated isometric dashed diamond tile */}
      <div
        className="iso-diamond"
        style={{
          background: t.bg,
          borderColor: d.selected ? '#f15a24' : t.border,
          boxShadow: d.selected
            ? '0 0 0 4px rgba(241, 90, 36, 0.2), 0 18px 34px rgba(23, 25, 29, 0.14)'
            : '0 14px 28px rgba(23, 25, 29, 0.08)',
        }}
      />

      {/* Upright inner content: 3D-style pedestal icon + crisp label + pill badge */}
      <div className="iso-content">
        <div className="iso-pedestal" style={{ borderColor: t.border }}>
          <div className="iso-pedestal__base" />
          <div className="iso-pedestal__card" style={{ color: t.accent }}>
            <Icon size={26} strokeWidth={2} />
          </div>
        </div>

        <div className="iso-text">
          <div className="iso-title">{d.label}</div>
          <div className="iso-badges">
            <span className="iso-badge" style={{ background: t.badgeBg, color: t.badgeInk }}>
              {d.fileCount} {d.fileCount === 1 ? 'file' : 'files'}
            </span>
          </div>
        </div>
      </div>

      <Handle type="source" position={Position.Right} id="r-s" className="iso-handle" />
      <Handle type="source" position={Position.Left} id="l-s" className="iso-handle" />
      <Handle type="source" position={Position.Top} id="t-s" className="iso-handle" />
      <Handle type="source" position={Position.Bottom} id="b-s" className="iso-handle" />
    </div>
  );
});
