/**
 * Edit operations on a process draft. They mutate the draft they are given;
 * the store clones before calling them so history stays intact.
 */
import { NODE_SIZE } from './layout';
import { nextStepId, type Position, type Process, type Step, type StepType, type Variant, type VariantKey } from './types';

export function variantOf(p: Process, key: VariantKey): Variant {
  const v = p.variants[key];
  if (!v) throw new Error(`Variante ${key} fehlt`);
  return v;
}

const DEFAULT_NAME: Record<StepType, string> = {
  start: 'Start',
  task: 'Neue Aufgabe',
  decision: 'Entscheidung?',
  parallel: 'Parallel',
  join: 'Zusammenführung',
  subprocess: 'Teilprozess',
  end: 'Ende',
};

const branchLabel = (n: number) => (n === 0 ? 'ja' : n === 1 ? 'nein' : 'sonst');

/** adds a step; when `after` is given it is linked from that step and placed below it */
export function addStep(p: Process, key: VariantKey, type: StepType, after?: string, at?: Position): Step {
  const v = variantOf(p, key);
  const prefix = type === 'end' ? 'end' : type === 'start' ? 'start' : type === 'decision' ? 'd' : type === 'parallel' || type === 'join' ? 'g' : 's';
  const id = nextStepId(v.steps, prefix);
  const step: Step = { id, type, name: DEFAULT_NAME[type] };
  v.steps.push(step);
  const layout = (p.layout ??= {});
  const pos = (layout[key] ??= {});
  if (after) {
    const prev = v.steps.find((s) => s.id === after);
    if (prev) {
      // hand over the previous step's single successor so the new step slots in between
      const keepOn = prev.type !== 'decision' && prev.type !== 'parallel' && prev.next?.length === 1 && type !== 'end';
      if (keepOn) {
        step.next = type === 'decision' ? prev.next!.map((l) => ({ to: l.to, when: branchLabel(0) })) : prev.next;
        prev.next = [{ to: id }];
      } else {
        const n = prev.next?.length ?? 0;
        (prev.next ??= []).push(prev.type === 'decision' ? { to: id, when: branchLabel(n) } : { to: id });
      }
      const pp = pos[after];
      if (pp) {
        const ps = NODE_SIZE[prev.type];
        const ns = NODE_SIZE[type];
        const siblings = (prev.next ?? []).length - 1;
        pos[id] = [Math.round(pp[0] + ps.w / 2 - ns.w / 2 + siblings * 230), pp[1] + ps.h + 60];
        if (keepOn) shiftBelow(pos, pos[id][1], ns.h + 60, id);
      }
    }
  } else if (at) {
    pos[id] = at;
  }
  return step;
}

/** moves everything at or below y down, so an inserted step gets room */
function shiftBelow(pos: Record<string, Position>, y: number, by: number, except: string) {
  for (const [id, p] of Object.entries(pos)) if (id !== except && p[1] >= y - 10) pos[id] = [p[0], p[1] + by];
}

export function deleteSteps(p: Process, key: VariantKey, ids: string[]) {
  const v = variantOf(p, key);
  const gone = new Set(ids);
  // bridge a removed step with exactly one predecessor link and one successor
  for (const id of ids) {
    const s = v.steps.find((x) => x.id === id);
    const succ = s?.next?.length === 1 ? s.next[0].to : undefined;
    for (const other of v.steps) {
      if (gone.has(other.id) || !other.next) continue;
      other.next = other.next.flatMap((l) => (l.to === id ? (succ && !gone.has(succ) && !other.next!.some((x) => x.to === succ) ? [{ ...l, to: succ }] : []) : [l]));
    }
  }
  v.steps = v.steps.filter((s) => !gone.has(s.id));
  for (const s of v.steps) if (s.next && !s.next.length) delete s.next;
  const pos = p.layout?.[key];
  if (pos) for (const id of ids) delete pos[id];
}

export function connect(p: Process, key: VariantKey, from: string, to: string) {
  if (from === to) return;
  const s = variantOf(p, key).steps.find((x) => x.id === from);
  if (!s || s.next?.some((l) => l.to === to)) return;
  (s.next ??= []).push(s.type === 'decision' ? { to, when: branchLabel(s.next?.length ?? 0) } : { to });
}

export function disconnect(p: Process, key: VariantKey, from: string, to: string) {
  const s = variantOf(p, key).steps.find((x) => x.id === from);
  if (!s?.next) return;
  s.next = s.next.filter((l) => l.to !== to);
  if (!s.next.length) delete s.next;
}

/** renames a step id and every reference to it within the process */
export function renameStep(p: Process, key: VariantKey, oldId: string, newId: string): boolean {
  const v = variantOf(p, key);
  if (!newId || oldId === newId || v.steps.some((s) => s.id === newId)) return false;
  for (const s of v.steps) {
    if (s.id === oldId) s.id = newId;
    s.next?.forEach((l) => l.to === oldId && (l.to = newId));
  }
  const pos = p.layout?.[key];
  if (pos?.[oldId]) {
    pos[newId] = pos[oldId];
    delete pos[oldId];
  }
  if (key === 'as_is') p.variants.to_be?.steps.forEach((s) => (s.replaces = s.replaces?.map((r) => (r === oldId ? newId : r))));
  return true;
}

/** starts the TO-BE as a copy of the AS-IS, so planning begins from reality */
export function createToBe(p: Process) {
  p.variants.to_be = structuredClone(p.variants.as_is);
  delete p.variants.to_be.description;
  for (const s of p.variants.to_be.steps) {
    delete s.pain_points;
    delete s.replaces;
  }
  if (p.layout?.as_is) p.layout.to_be = structuredClone(p.layout.as_is);
}

export function updateStep(p: Process, key: VariantKey, id: string, patch: Partial<Step>) {
  const s = variantOf(p, key).steps.find((x) => x.id === id);
  if (!s) return;
  for (const [k, val] of Object.entries(patch)) {
    if (val === undefined || val === '' || (Array.isArray(val) && !val.length)) delete s[k];
    else s[k] = val;
  }
}
