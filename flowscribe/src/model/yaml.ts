import { dump, load } from 'js-yaml';
import Ajv from 'ajv';
import schema from './process.schema.json';
import { FORMAT, type Catalog, type CatalogEntry, type Link, type Process, type Step, type Variant } from './types';

const ajv = new Ajv({ allErrors: true, strict: false });
const validateSchema = ajv.compile(schema);

export class ParseError extends Error {
  constructor(message: string, readonly details: string[] = []) {
    super(message);
  }
}

/* ------------------------------------------------------------------ parse */

function normalizeLink(raw: unknown): Link {
  if (typeof raw === 'string') return { to: raw };
  const l = raw as Link;
  return l.when ? { to: l.to, when: String(l.when) } : { to: l.to };
}

function normalizeVariant(v: Variant): Variant {
  return {
    ...v,
    steps: (v.steps ?? []).map((s) => ({
      ...s,
      id: String(s.id),
      next: s.next ? (s.next as unknown[]).map(normalizeLink) : undefined,
    })),
  };
}

/** Reads a process file. Throws ParseError with readable details. */
export function parseProcess(text: string): Process {
  let data: unknown;
  try {
    data = load(text);
  } catch (e) {
    throw new ParseError('YAML ist nicht lesbar', [(e as Error).message]);
  }
  if (!data || typeof data !== 'object') throw new ParseError('Datei enthält kein Prozess-Objekt');
  if (!validateSchema(data)) {
    const details = (validateSchema.errors ?? []).map(
      (e) => `${e.instancePath || '/'} ${e.message}${e.params && 'allowedValues' in e.params ? ': ' + (e.params as { allowedValues: unknown[] }).allowedValues.join(', ') : ''}`,
    );
    throw new ParseError('Datei entspricht nicht dem Format flowscribe/v1', details);
  }
  const p = data as Process;
  return {
    ...p,
    variants: {
      as_is: normalizeVariant(p.variants.as_is),
      ...(p.variants.to_be ? { to_be: normalizeVariant(p.variants.to_be) } : {}),
    },
  };
}

export function parseCatalog(text: string): Catalog {
  let data: unknown;
  try {
    data = load(text) ?? {};
  } catch (e) {
    throw new ParseError('catalog.yaml ist nicht lesbar', [(e as Error).message]);
  }
  const c = data as Partial<Catalog>;
  const entries = (list: unknown): CatalogEntry[] =>
    Array.isArray(list)
      ? list
          .filter((e) => e && typeof e === 'object' && 'id' in e)
          .map((e) => ({ ...(e as CatalogEntry), id: String((e as CatalogEntry).id), name: String((e as CatalogEntry).name ?? (e as CatalogEntry).id) }))
      : [];
  return { format: FORMAT, roles: entries(c.roles), systems: entries(c.systems) };
}

/* -------------------------------------------------------------- serialize */

const STEP_KEY_ORDER = ['id', 'type', 'name', 'description', 'role', 'system', 'duration_min', 'pain_points', 'subprocess', 'replaces', 'next'];
const PROCESS_KEY_ORDER = ['format', 'id', 'name', 'description', 'owner', 'tags', 'variants', 'kpis'];

const isEmpty = (v: unknown) =>
  v === undefined || v === null || v === '' || (Array.isArray(v) && v.length === 0);

/** copies the known keys in a fixed order, then any extra keys, dropping empty values */
function ordered<T extends object>(obj: T, order: string[], skip: string[] = []): Record<string, unknown> {
  const src = obj as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const k of order) if (!isEmpty(src[k])) out[k] = src[k];
  for (const k of Object.keys(src)) if (!order.includes(k) && !skip.includes(k) && !isEmpty(src[k])) out[k] = src[k];
  return out;
}

function serializeStep(s: Step): Record<string, unknown> {
  const out = ordered(s, STEP_KEY_ORDER);
  if (s.next?.length) out.next = s.next.map((l) => (l.when ? { to: l.to, when: l.when } : l.to));
  return out;
}

function serializeVariant(v: Variant) {
  const out: Record<string, unknown> = {};
  if (v.description) out.description = v.description;
  out.steps = v.steps.map(serializeStep);
  return out;
}

const HEADER = '# Flowscribe-Prozess (Format flowscribe/v1) – bearbeitbar mit Flowscribe oder per Hand\n';

/** Writes a process as YAML. Steps first, diagram positions last and compact. */
export function serializeProcess(p: Process, withLayout = true): string {
  const body = ordered(p, PROCESS_KEY_ORDER, ['layout']);
  body.format = FORMAT;
  body.variants = {
    as_is: serializeVariant(p.variants.as_is),
    ...(p.variants.to_be ? { to_be: serializeVariant(p.variants.to_be) } : {}),
  };
  let text = HEADER + dump(body, { noRefs: true, lineWidth: 100 });
  const layout = p.layout && Object.fromEntries(Object.entries(p.layout).filter(([, v]) => v && Object.keys(v).length));
  if (withLayout && layout && Object.keys(layout).length) {
    text += '\n# Diagramm-Positionen (nur Darstellung)\n' + dump({ layout }, { flowLevel: 3, noRefs: true });
  }
  return text;
}

export function serializeCatalog(c: Catalog): string {
  const entry = (e: CatalogEntry) => ordered(e, ['id', 'name', 'description']);
  return (
    '# Flowscribe-Katalog: Rollen und Systeme, auf die Prozesse per id verweisen\n' +
    dump({ format: FORMAT, roles: c.roles.map(entry), systems: c.systems.map(entry) }, { noRefs: true, lineWidth: 100 })
  );
}
