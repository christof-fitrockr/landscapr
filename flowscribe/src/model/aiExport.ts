import { variantMetrics, compareVariants, CHANGE_LABEL, type VariantMetrics } from './compare';
import { serializeProcess } from './yaml';
import type { Catalog, Process } from './types';

export type AiTask = 'as_is' | 'to_be' | 'gap' | 'free';

export const AI_TASKS: { key: AiTask; label: string; prompt: string }[] = [
  {
    key: 'as_is',
    label: 'AS-IS analysieren',
    prompt:
      'Analysiere den AS-IS-Prozess. Nenne die wichtigsten Schwachstellen (Medienbrüche, manuelle Schritte, Übergaben zwischen Rollen, Wartezeiten, Schleifen), jeweils mit Bezug auf die Schritt-IDs. Schlage priorisierte Verbesserungen mit geschätztem Nutzen und Aufwand vor.',
  },
  {
    key: 'to_be',
    label: 'TO-BE entwerfen',
    prompt:
      'Entwirf auf Basis des AS-IS einen verbesserten TO-BE-Prozess. Antworte mit einem vollständigen YAML-Block im selben Format (flowscribe/v1), der `variants.to_be` enthält. Verweise mit `replaces` auf die AS-IS-Schritte, die ein neuer Schritt ersetzt, und behalte die IDs unveränderter Schritte bei. Lass `layout` weg. Erkläre danach kurz die wichtigsten Änderungen.',
  },
  {
    key: 'gap',
    label: 'AS-IS/TO-BE bewerten',
    prompt:
      'Bewerte den Übergang von AS-IS zu TO-BE: Welche Veränderungen ergeben sich je Rolle und System, welche Risiken und Abhängigkeiten gibt es, was fehlt im TO-BE noch? Leite eine Umsetzungs-Roadmap in sinnvollen Schritten ab.',
  },
  { key: 'free', label: 'Eigene Frage', prompt: '' },
];

const FORMAT_GUIDE = `Format flowscribe/v1:
- variants.as_is = Prozess heute, variants.to_be = geplanter Zielprozess
- steps[].type: start | task | decision | parallel | join | subprocess | end
- steps[].next = Nachfolger (Schritt-ID oder {to, when} für Entscheidungszweige)
- role/system verweisen auf den Katalog unten, duration_min = Bearbeitungszeit in Minuten
- pain_points = bekannte Probleme eines Schritts
- replaces (nur TO-BE) = IDs der AS-IS-Schritte, die dieser Schritt ersetzt`;

function metricsTable(asIs: VariantMetrics, toBe?: VariantMetrics) {
  const rows: [string, (m: VariantMetrics) => string | number][] = [
    ['Aufgaben', (m) => m.tasks],
    ['Entscheidungen', (m) => m.decisions],
    ['Summe Bearbeitungszeit (min)', (m) => m.durationMin],
    ['Manuelle Aufgaben (ohne System)', (m) => m.manualTasks],
    ['Übergaben zwischen Rollen', (m) => m.handovers],
    ['Pain Points', (m) => m.painPoints],
  ];
  const head = toBe ? '| Kennzahl | AS-IS | TO-BE |\n|---|---|---|' : '| Kennzahl | AS-IS |\n|---|---|';
  return [head, ...rows.map(([l, f]) => `| ${l} | ${f(asIs)} |${toBe ? ` ${f(toBe)} |` : ''}`)].join('\n');
}

/** Builds a self-contained Markdown prompt: task, format guide, figures, catalog and the YAML. */
export function buildAiPrompt(p: Process, catalog: Catalog, task: AiTask, customQuestion = ''): string {
  const def = AI_TASKS.find((t) => t.key === task)!;
  const question = task === 'free' ? customQuestion.trim() || '(Frage hier eintragen)' : def.prompt;
  const asIs = variantMetrics(p.variants.as_is, catalog);
  const toBe = p.variants.to_be ? variantMetrics(p.variants.to_be, catalog) : undefined;

  const used = (key: 'role' | 'system') =>
    new Set([...p.variants.as_is.steps, ...(p.variants.to_be?.steps ?? [])].map((s) => s[key]).filter(Boolean));
  const roles = catalog.roles.filter((r) => used('role').has(r.id));
  const systems = catalog.systems.filter((s) => used('system').has(s.id));
  const list = (items: { id: string; name: string; description?: string }[]) =>
    items.length ? items.map((e) => `- ${e.id}: ${e.name}${e.description ? ` – ${e.description}` : ''}`).join('\n') : '- (keine)';

  let changes = '';
  if (p.variants.to_be) {
    const rows = compareVariants(p).filter((r) => r.status !== 'unchanged');
    changes =
      '\n\n## Änderungen AS-IS → TO-BE\n' +
      (rows.length
        ? rows
            .map((r) => {
              const from = r.asIs.map((s) => `${s.id} "${s.name}"`).join(', ');
              const to = r.toBe ? `${r.toBe.id} "${r.toBe.name}"` : '';
              return `- ${CHANGE_LABEL[r.status]}: ${[from, to].filter(Boolean).join(' → ')}${r.fields?.length ? ` (${r.fields.join(', ')})` : ''}`;
            })
            .join('\n')
        : '- keine');
  }

  return `# Aufgabe
${question}

# Prozess: ${p.name}${p.owner ? ` (Verantwortlich: ${p.owner})` : ''}
${p.description ?? ''}

## Kennzahlen (automatisch berechnet)
${metricsTable(asIs, toBe)}${changes}

## Katalog
Rollen:
${list(roles)}

Systeme:
${list(systems)}

## Prozessmodell
${FORMAT_GUIDE}

\`\`\`yaml
${serializeProcess(p, false).trim()}
\`\`\`
`;
}
