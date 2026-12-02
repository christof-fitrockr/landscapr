import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';
import type { ChangeStatus } from '../model/compare';
import type { Step } from '../model/types';
import { NODE_SIZE } from '../model/layout';

export interface StepNodeData extends Record<string, unknown> {
  step: Step;
  roleName?: string;
  systemName?: string;
  status?: ChangeStatus;
  problem?: 'error' | 'warning';
}

export type StepNode = Node<StepNodeData, 'step'>;

const handles = (
  <>
    <Handle type="target" position={Position.Top} />
    <Handle type="source" position={Position.Bottom} />
  </>
);

export function StepNodeView({ data, selected }: NodeProps<StepNode>) {
  const { step, status, problem } = data;
  const { w, h } = NODE_SIZE[step.type];
  const cls = ['node', `node-${step.type}`, status && `st-${status}`, problem && `pb-${problem}`, selected && 'selected']
    .filter(Boolean)
    .join(' ');

  if (step.type === 'task' || step.type === 'subprocess') {
    return (
      <div className={cls} style={{ width: w, minHeight: h }} title={step.description}>
        {handles}
        <div className="node-name">{step.name}</div>
        <div className="node-meta">
          {data.roleName && <span className="chip role">{data.roleName}</span>}
          {data.systemName && <span className="chip system">{data.systemName}</span>}
          {step.duration_min != null && <span className="chip">{step.duration_min} min</span>}
          {!!step.pain_points?.length && (
            <span className="chip pain" title={step.pain_points.join('\n')}>
              ⚠ {step.pain_points.length}
            </span>
          )}
        </div>
        {step.type === 'subprocess' && <div className="node-sub">⊞ {step.subprocess ?? '—'}</div>}
      </div>
    );
  }

  const symbol = { start: '', end: '', decision: '?', parallel: '+', join: '+' }[step.type];
  return (
    <div className={cls} style={{ width: w, height: h }} title={step.description}>
      {handles}
      <div className="shape">
        <span>{symbol}</span>
      </div>
      <div className="node-caption">{step.name}</div>
    </div>
  );
}

export const nodeTypes = { step: StepNodeView };
