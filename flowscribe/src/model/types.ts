/**
 * The flowscribe/v1 process format.
 *
 * A process file holds one process with up to two variants: the process as
 * it runs today (as_is) and the planned target (to_be). Steps form a graph
 * through `next`; positions for the diagram live apart from the steps in
 * `layout`, so the steps stay clean for reading by people and AI.
 */

export const FORMAT = 'flowscribe/v1';

export type StepType = 'start' | 'task' | 'decision' | 'parallel' | 'join' | 'subprocess' | 'end';

export const STEP_TYPES: { type: StepType; label: string; hint: string }[] = [
  { type: 'start', label: 'Start', hint: 'Auslöser des Prozesses' },
  { type: 'task', label: 'Aufgabe', hint: 'Tätigkeit einer Rolle, ggf. mit System' },
  { type: 'decision', label: 'Entscheidung', hint: 'Genau ein Zweig wird genommen (when)' },
  { type: 'parallel', label: 'Parallel', hint: 'Alle Zweige laufen gleichzeitig' },
  { type: 'join', label: 'Zusammenführung', hint: 'Wartet auf alle parallelen Zweige' },
  { type: 'subprocess', label: 'Teilprozess', hint: 'Verweist auf einen anderen Prozess' },
  { type: 'end', label: 'Ende', hint: 'Ergebnis des Prozesses' },
];

export const stepTypeLabel = (t: StepType) => STEP_TYPES.find((s) => s.type === t)?.label ?? t;

export interface Link {
  /** id of the following step */
  to: string;
  /** condition of a decision branch, e.g. "ja" or "Betrag > 5.000 €" */
  when?: string;
}

export interface Step {
  id: string;
  type: StepType;
  name: string;
  description?: string;
  /** role id from the catalog */
  role?: string;
  /** system id from the catalog */
  system?: string;
  duration_min?: number;
  pain_points?: string[];
  /** id of the referenced process, for type subprocess */
  subprocess?: string;
  /** to_be only: ids of as_is steps this step replaces */
  replaces?: string[];
  next?: Link[];
  [extra: string]: unknown;
}

export type VariantKey = 'as_is' | 'to_be';
export const VARIANT_LABEL: Record<VariantKey, string> = { as_is: 'AS-IS', to_be: 'TO-BE' };

export interface Variant {
  description?: string;
  steps: Step[];
}

export interface Kpi {
  name: string;
  unit?: string;
  as_is?: number;
  to_be?: number;
}

export type Position = [number, number];
export type Layout = Partial<Record<VariantKey, Record<string, Position>>>;

export interface Process {
  format: typeof FORMAT;
  id: string;
  name: string;
  description?: string;
  owner?: string;
  tags?: string[];
  variants: { as_is: Variant; to_be?: Variant };
  kpis?: Kpi[];
  layout?: Layout;
  [extra: string]: unknown;
}

export interface CatalogEntry {
  id: string;
  name: string;
  description?: string;
}

export interface Catalog {
  format: typeof FORMAT;
  roles: CatalogEntry[];
  systems: CatalogEntry[];
}

export const emptyCatalog = (): Catalog => ({ format: FORMAT, roles: [], systems: [] });

export function slugify(text: string): string {
  return (
    text
      .toLowerCase()
      .replace(/ä/g, 'ae')
      .replace(/ö/g, 'oe')
      .replace(/ü/g, 'ue')
      .replace(/ß/g, 'ss')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'prozess'
  );
}

/** next free id like "s7" within a list of steps */
export function nextStepId(steps: Step[], prefix = 's'): string {
  const used = new Set(steps.map((s) => s.id));
  let i = steps.length + 1;
  while (used.has(`${prefix}${i}`)) i++;
  return `${prefix}${i}`;
}

export function newProcess(name: string, id = slugify(name)): Process {
  return {
    format: FORMAT,
    id,
    name,
    variants: {
      as_is: {
        steps: [
          { id: 'start', type: 'start', name: 'Auslöser', next: [{ to: 's1' }] },
          { id: 's1', type: 'task', name: 'Erste Aufgabe', next: [{ to: 'end' }] },
          { id: 'end', type: 'end', name: 'Ergebnis' },
        ],
      },
    },
  };
}
