import { type Catalog, type Process, type Step, type VariantKey, stepTypeLabel } from './types';

export type ProblemLevel = 'error' | 'warning' | 'info';

export interface Problem {
  level: ProblemLevel;
  message: string;
  variant?: VariantKey;
  stepId?: string;
}

/**
 * Checks a process for modelling mistakes the schema cannot see:
 * dangling references, unreachable steps, decisions without conditions.
 */
export function validateProcess(p: Process, catalog: Catalog, processIds: string[] = []): Problem[] {
  const problems: Problem[] = [];
  const roleIds = new Set(catalog.roles.map((r) => r.id));
  const systemIds = new Set(catalog.systems.map((s) => s.id));
  const asIsIds = new Set(p.variants.as_is.steps.map((s) => s.id));

  for (const key of ['as_is', 'to_be'] as VariantKey[]) {
    const variant = p.variants[key];
    if (!variant) continue;
    const add = (level: ProblemLevel, message: string, stepId?: string) => problems.push({ level, message, variant: key, stepId });
    const steps = variant.steps;
    const byId = new Map<string, Step>();

    for (const s of steps) {
      if (byId.has(s.id)) add('error', `Schritt-ID "${s.id}" ist doppelt vergeben`, s.id);
      byId.set(s.id, s);
    }

    const starts = steps.filter((s) => s.type === 'start');
    if (steps.length && !starts.length) add('warning', 'Kein Start-Schritt vorhanden');
    if (steps.length && !steps.some((s) => s.type === 'end')) add('warning', 'Kein Ende-Schritt vorhanden');

    const incoming = new Map<string, number>();
    for (const s of steps) {
      const next = s.next ?? [];
      for (const l of next) {
        if (!byId.has(l.to)) add('error', `"${s.name}" verweist auf unbekannten Schritt "${l.to}"`, s.id);
        incoming.set(l.to, (incoming.get(l.to) ?? 0) + 1);
      }
      const label = `${stepTypeLabel(s.type)} "${s.name}"`;
      switch (s.type) {
        case 'end':
          if (next.length) add('warning', `${label} hat Nachfolger`, s.id);
          break;
        case 'decision':
          if (next.length < 2) add('warning', `${label} braucht mindestens zwei Zweige`, s.id);
          if (next.some((l) => !l.when)) add('warning', `${label}: Zweig ohne Bedingung (when)`, s.id);
          break;
        case 'parallel':
          if (next.length < 2) add('warning', `${label} braucht mindestens zwei parallele Zweige`, s.id);
          break;
        default:
          if (!next.length) add('warning', `${label} hat keinen Nachfolger`, s.id);
          if (next.length > 1) add('warning', `${label} hat mehrere Nachfolger – Entscheidung oder Parallel-Schritt verwenden`, s.id);
      }
      if (s.type === 'subprocess') {
        if (!s.subprocess) add('warning', `${label}: kein Teilprozess ausgewählt`, s.id);
        else if (processIds.length && !processIds.includes(s.subprocess)) add('warning', `${label}: Prozess "${s.subprocess}" nicht gefunden`, s.id);
      }
      if (s.type === 'task' && !s.role) add('info', `Aufgabe "${s.name}" hat keine Rolle`, s.id);
      if (s.role && !roleIds.has(s.role)) add('info', `Rolle "${s.role}" fehlt im Katalog`, s.id);
      if (s.system && !systemIds.has(s.system)) add('info', `System "${s.system}" fehlt im Katalog`, s.id);
      if (s.replaces?.length) {
        if (key === 'as_is') add('warning', `"${s.name}": "ersetzt" ist nur im TO-BE sinnvoll`, s.id);
        for (const r of s.replaces) if (!asIsIds.has(r)) add('error', `"${s.name}" ersetzt unbekannten AS-IS-Schritt "${r}"`, s.id);
      }
    }

    for (const s of steps) {
      if (s.type === 'join' && (incoming.get(s.id) ?? 0) < 2) add('warning', `Zusammenführung "${s.name}" hat weniger als zwei eingehende Zweige`, s.id);
    }

    // reachability from all start steps
    if (starts.length) {
      const seen = new Set<string>();
      const queue = starts.map((s) => s.id);
      while (queue.length) {
        const id = queue.shift()!;
        if (seen.has(id)) continue;
        seen.add(id);
        for (const l of byId.get(id)?.next ?? []) queue.push(l.to);
      }
      for (const s of steps) if (!seen.has(s.id)) add('warning', `"${s.name}" ist vom Start aus nicht erreichbar`, s.id);
    }
  }
  return problems;
}

export const countByLevel = (problems: Problem[]) => ({
  error: problems.filter((p) => p.level === 'error').length,
  warning: problems.filter((p) => p.level === 'warning').length,
  info: problems.filter((p) => p.level === 'info').length,
});
