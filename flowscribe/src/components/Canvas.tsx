import { useEffect, useMemo, useState } from 'react';
import {
  Background,
  Controls,
  MarkerType,
  MiniMap,
  ReactFlow,
  applyEdgeChanges,
  applyNodeChanges,
  type Connection,
  type Edge,
  type EdgeChange,
  type NodeChange,
  useReactFlow,
} from '@xyflow/react';
import { nodeTypes, type StepNode } from './nodes';
import { positionsFor, autoLayout } from '../model/layout';
import { statusMaps } from '../model/compare';
import { connect, deleteSteps, disconnect, addStep } from '../model/ops';
import { STEP_TYPES, type Process, type StepType, type VariantKey } from '../model/types';
import type { Problem } from '../model/validate';
import { useStore } from '../store';

interface Props {
  process: Process;
  variant: VariantKey;
  problems: Problem[];
}

export function Canvas({ process, variant, problems }: Props) {
  const edit = useStore((s) => s.edit);
  const catalog = useStore((s) => s.catalog);
  const selectedStepId = useStore((s) => s.selectedStepId);
  const selectStep = useStore((s) => s.selectStep);
  const { fitView } = useReactFlow();

  const steps = process.variants[variant]?.steps ?? [];
  const stored = process.layout?.[variant];
  const positions = useMemo(() => positionsFor(steps, stored), [steps, stored]);
  const status = useMemo(() => statusMaps(process)[variant === 'as_is' ? 'asIs' : 'toBe'], [process, variant]);

  const derivedNodes = useMemo<StepNode[]>(() => {
    const problemOf = (id: string) => {
      const own = problems.filter((p) => p.variant === variant && p.stepId === id);
      return own.some((p) => p.level === 'error') ? 'error' : own.some((p) => p.level === 'warning') ? 'warning' : undefined;
    };
    return steps.map((s) => ({
      id: s.id,
      type: 'step',
      position: { x: positions[s.id]?.[0] ?? 0, y: positions[s.id]?.[1] ?? 0 },
      selected: s.id === selectedStepId,
      data: {
        step: s,
        roleName: s.role ? (catalog.roles.find((r) => r.id === s.role)?.name ?? s.role) : undefined,
        systemName: s.system ? (catalog.systems.find((r) => r.id === s.system)?.name ?? s.system) : undefined,
        status: variant === 'to_be' || status[s.id] === 'removed' || status[s.id] === 'replaced' ? status[s.id] : undefined,
        problem: problemOf(s.id),
      },
    }));
  }, [steps, positions, selectedStepId, catalog, status, problems, variant]);

  // local copy so dragging is smooth; the store only learns the final position
  const [nodes, setNodes] = useState<StepNode[]>(derivedNodes);
  useEffect(() => setNodes(derivedNodes), [derivedNodes]);

  const edges = useMemo<Edge[]>(
    () =>
      steps.flatMap((s) =>
        (s.next ?? []).map((l) => ({
          id: `${s.id}->${l.to}`,
          source: s.id,
          target: l.to,
          label: l.when,
          type: 'smoothstep',
          markerEnd: { type: MarkerType.ArrowClosed, width: 18, height: 18 },
          labelBgPadding: [6, 3] as [number, number],
          labelBgBorderRadius: 4,
          className: l.when ? 'edge-cond' : undefined,
        })),
      ),
    [steps],
  );
  const [edgeState, setEdgeState] = useState<Edge[]>(edges);
  useEffect(() => setEdgeState(edges), [edges]);

  const onNodesChange = (changes: NodeChange<StepNode>[]) => {
    setNodes((ns) => applyNodeChanges(changes, ns));
    const moved = changes.filter((c) => c.type === 'position' && c.dragging === false && c.position);
    if (moved.length) {
      edit((p) => {
        const pos = ((p.layout ??= {})[variant] ??= { ...positions });
        for (const c of moved) if (c.type === 'position' && c.position) pos[c.id] = [Math.round(c.position.x), Math.round(c.position.y)];
      });
    }
    for (const c of changes) {
      if (c.type !== 'select') continue;
      if (c.selected) selectStep(c.id);
      else if (useStore.getState().selectedStepId === c.id) selectStep(undefined);
    }
  };

  const ensureLayout = (p: Process) => {
    const l = (p.layout ??= {});
    l[variant] = { ...positions, ...(l[variant] ?? {}) };
  };

  const onConnect = (c: Connection) =>
    edit((p) => {
      ensureLayout(p);
      connect(p, variant, c.source, c.target);
    });

  const onDelete = ({ nodes: ns, edges: es }: { nodes: StepNode[]; edges: Edge[] }) => {
    if (!ns.length && !es.length) return;
    edit((p) => {
      const gone = new Set(ns.map((n) => n.id));
      // edges of deleted steps are left to deleteSteps, which bridges the gap
      for (const e of es) if (!gone.has(e.source) && !gone.has(e.target)) disconnect(p, variant, e.source, e.target);
      if (ns.length) deleteSteps(p, variant, [...gone]);
    });
    if (ns.some((n) => n.id === selectedStepId)) selectStep(undefined);
  };

  const add = (type: StepType) => {
    let newId = '';
    edit((p) => {
      ensureLayout(p);
      // without a selection the new step goes below the diagram, where nothing is in the way
      const all = Object.values(positions);
      const free: [number, number] = all.length ? [Math.min(...all.map((q) => q[0])), Math.max(...all.map((q) => q[1])) + 130] : [0, 0];
      newId = addStep(p, variant, type, selectedStepId, free).id;
    });
    selectStep(newId);
    if (!selectedStepId) setTimeout(() => fitView({ duration: 300, padding: 0.15, maxZoom: 1 }), 50);
  };

  const relayout = () => {
    edit((p) => {
      (p.layout ??= {})[variant] = autoLayout(p.variants[variant]?.steps ?? []);
    });
    setTimeout(() => fitView({ duration: 300, padding: 0.15, maxZoom: 1 }), 50);
  };

  return (
    <div className="canvas">
      <div className="palette">
        <span className="palette-hint">{selectedStepId ? 'Einfügen nach Auswahl:' : 'Hinzufügen:'}</span>
        {STEP_TYPES.map((t) => (
          <button key={t.type} className={`pal pal-${t.type}`} title={t.hint} onClick={() => add(t.type)}>
            <i />
            {t.label}
          </button>
        ))}
        <span className="spacer" />
        <button onClick={relayout} title="Diagramm automatisch anordnen">⤓ Auto-Layout</button>
      </div>
      <ReactFlow<StepNode, Edge>
        nodes={nodes}
        edges={edgeState}
        onEdgesChange={(c: EdgeChange[]) => setEdgeState((es) => applyEdgeChanges(c, es))}
        nodeTypes={nodeTypes}
        onNodesChange={onNodesChange}
        onConnect={onConnect}
        onDelete={onDelete}
        onPaneClick={() => selectStep(undefined)}
        deleteKeyCode={['Delete', 'Backspace']}
        fitView
        fitViewOptions={{ padding: 0.15, maxZoom: 1 }}
        minZoom={0.2}
        proOptions={{ hideAttribution: true }}
      >
        <Background gap={16} size={1} />
        <Controls showInteractive={false} />
        {steps.length > 10 && <MiniMap pannable zoomable nodeStrokeWidth={2} />}
      </ReactFlow>
    </div>
  );
}
