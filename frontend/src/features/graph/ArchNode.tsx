import { memo } from 'react';
import { Handle, Position } from '@xyflow/react';
import type { NodeProps } from '@xyflow/react';
import { Box, Braces, FileCode2, FolderGit2, FunctionSquare } from 'lucide-react';
import type { GraphNodeKind } from '@/api/types';

export interface ArchNodeData {
  label: string;
  sublabel?: string;
  kind: GraphNodeKind;
  fanIn: number;
  fanOut: number;
  loc?: number;
  selected?: boolean;
  dimmed?: boolean;
  hot?: boolean;
  cycle?: boolean;
  tooltip?: string;
  [key: string]: unknown;
}

const KIND_META: Record<
  GraphNodeKind,
  { color: string; bg: string; label: string; Icon: typeof FileCode2 }
> = {
  repo: { color: '#2579b8', bg: 'rgba(117, 185, 232, 0.2)', label: 'repository', Icon: FolderGit2 },
  file: { color: '#b38909', bg: 'rgba(234, 195, 90, 0.22)', label: 'file', Icon: FileCode2 },
  class: { color: '#6b4cc9', bg: 'rgba(151, 133, 216, 0.22)', label: 'class', Icon: Box },
  function: { color: '#d45a1e', bg: 'rgba(237, 139, 85, 0.22)', label: 'function', Icon: FunctionSquare },
  method: { color: '#3b8254', bg: 'rgba(121, 183, 141, 0.22)', label: 'method', Icon: Braces },
};

export const ArchNode = memo(function ArchNode({ data }: NodeProps) {
  const d = data as unknown as ArchNodeData;
  const meta = KIND_META[d.kind] ?? KIND_META.file;
  const { Icon } = meta;

  const classes = [
    'am-node',
    d.selected ? 'am-node--selected' : '',
    d.dimmed ? 'am-node--dim' : '',
    d.cycle ? 'am-node--cycle' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className={classes} title={d.tooltip} style={{ borderLeftColor: d.selected ? '#f15a24' : meta.color }}>
      <Handle type="target" position={Position.Left} className="am-handle" />
      <div className="am-node__top">
        <span className="am-node__icon" style={{ background: meta.bg, color: meta.color }}>
          <Icon size={14} />
        </span>
        <div className="am-node__titles">
          <div className="am-node__name">{d.label}</div>
          {d.sublabel ? <div className="am-node__sub">{d.sublabel}</div> : null}
        </div>
      </div>
      <div className="am-node__meta">
        <span className="am-node__kind" style={{ color: meta.color, background: meta.bg }}>
          {meta.label}
        </span>
        <span className="am-node__deg">
          in {d.fanIn} · out {d.fanOut}
        </span>
        {d.loc ? <span className="am-node__loc">{d.loc}L</span> : null}
      </div>
      <Handle type="source" position={Position.Right} className="am-handle" />
    </div>
  );
});
