import type { Catalog, Process, Step, Variant } from './types';

export type ChangeStatus = 'unchanged' | 'modified' | 'replaced' | 'new' | 'removed';

export const CHANGE_LABEL: Record<ChangeStatus, string> = {
  unchanged: 'unverändert',
  modified: 'geändert',
  replaced: 'ersetzt',
  new: 'neu',
  removed: 'entfällt',
};

export interface ChangeRow {
  status: ChangeStatus;
  asIs: Step[];
  toBe?: Step;
  /** for modified: which fields differ */
  fields?: string[];
}

const COMPARED_FIELDS: (keyof Step)[] = ['type', 'name', 'description', 'role', 'system', 'duration_min', 'pain_points', 'subprocess'];
const FIELD_LABEL: Record<string, string> = {
  type: 'Typ',
  name: 'Name',
  description: 'Beschreibung',
  role: 'Rolle',
  system: 'System',
  duration_min: 'Dauer',
  pain_points: 'Pain Points',
  subprocess: 'Teilprozess',
};

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/**
 * Lines up TO-BE against AS-IS. A TO-BE step either replaces AS-IS steps
 * (explicit `replaces`), keeps the AS-IS step with the same id (unchanged or
 * modified), or is new. AS-IS steps nobody keeps or replaces are dropped.
 */
export function compareVariants(p: Process): ChangeRow[] {
  const asIs = p.variants.as_is.steps;
  const toBe = p.variants.to_be?.steps ?? [];
  const asIsById = new Map(asIs.map((s) => [s.id, s]));
  const covered = new Set<string>();
  const rows: ChangeRow[] = [];

  for (const t of toBe) {
    if (t.replaces?.length) {
      t.replaces.forEach((r) => covered.add(r));
      rows.push({ status: 'replaced', asIs: t.replaces.map((r) => asIsById.get(r)).filter(Boolean) as Step[], toBe: t });
      continue;
    }
    const a = asIsById.get(t.id);
    if (a) {
      covered.add(a.id);
      const fields = COMPARED_FIELDS.filter((f) => !same(a[f], t[f])).map((f) => FIELD_LABEL[f]);
      rows.push({ status: fields.length ? 'modified' : 'unchanged', asIs: [a], toBe: t, fields });
    } else {
      rows.push({ status: 'new', asIs: [], toBe: t });
    }
  }
  for (const a of asIs) if (!covered.has(a.id)) rows.push({ status: 'removed', asIs: [a] });
  return rows;
}

/** status per step id, for colouring the diagrams */
export function statusMaps(p: Process) {
  const toBe: Record<string, ChangeStatus> = {};
  const asIs: Record<string, ChangeStatus> = {};
  if (!p.variants.to_be) return { asIs, toBe };
  for (const row of compareVariants(p)) {
    if (row.toBe) toBe[row.toBe.id] = row.status;
    for (const a of row.asIs) asIs[a.id] = row.status === 'replaced' ? 'replaced' : row.status;
  }
  return { asIs, toBe };
}

export interface VariantMetrics {
  tasks: number;
  decisions: number;
  durationMin: number;
  manualTasks: number;
  handovers: number;
  painPoints: number;
  roles: string[];
  systems: string[];
}

/** figures that make a variant comparable at a glance */
export function variantMetrics(v: Variant | undefined, catalog?: Catalog): VariantMetrics {
  const steps = v?.steps ?? [];
  const byId = new Map(steps.map((s) => [s.id, s]));
  const tasks = steps.filter((s) => s.type === 'task' || s.type === 'subprocess');
  let handovers = 0;
  // a handover is a flow from one role to another, looking through gateways
  for (const s of tasks) {
    if (!s.role) continue;
    const seen = new Set<string>();
    const queue = (s.next ?? []).map((l) => l.to);
    while (queue.length) {
      const id = queue.shift()!;
      if (seen.has(id)) continue;
      seen.add(id);
      const n = byId.get(id);
      if (!n) continue;
      if (n.type === 'task' || n.type === 'subprocess') {
        if (n.role && n.role !== s.role) handovers++;
      } else if (n.type !== 'end') {
        queue.push(...(n.next ?? []).map((l) => l.to));
      }
    }
  }
  const name = (list: Catalog['roles'] | undefined, id: string) => list?.find((e) => e.id === id)?.name ?? id;
  return {
    tasks: tasks.length,
    decisions: steps.filter((s) => s.type === 'decision').length,
    durationMin: steps.reduce((sum, s) => sum + (s.duration_min ?? 0), 0),
    manualTasks: steps.filter((s) => s.type === 'task' && !s.system).length,
    handovers,
    painPoints: steps.reduce((sum, s) => sum + (s.pain_points?.length ?? 0), 0),
    roles: [...new Set(steps.map((s) => s.role).filter(Boolean) as string[])].map((id) => name(catalog?.roles, id)),
    systems: [...new Set(steps.map((s) => s.system).filter(Boolean) as string[])].map((id) => name(catalog?.systems, id)),
  };
}
