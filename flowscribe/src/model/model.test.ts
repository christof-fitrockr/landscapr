import { describe, expect, it } from 'vitest';
import { parseProcess, serializeProcess, parseCatalog, serializeCatalog, ParseError } from './yaml';
import { validateProcess } from './validate';
import { compareVariants, variantMetrics } from './compare';
import { addStep, connect, createToBe, deleteSteps, renameStep } from './ops';
import { buildAiPrompt } from './aiExport';
import { sampleCatalog, sampleProcess } from './sample';
import { newProcess } from './types';

const clone = <T,>(v: T): T => structuredClone(v);

describe('yaml', () => {
  it('round-trips the sample process', () => {
    const text = serializeProcess(sampleProcess);
    expect(parseProcess(text)).toEqual(sampleProcess);
  });

  it('writes plain links as ids and conditions as objects', () => {
    const text = serializeProcess(sampleProcess);
    expect(text).toMatch(/next:\n\s+- s2\n/);
    expect(text).toMatch(/- to: s4\n\s+when: ja/);
  });

  it('keeps layout compact at the end', () => {
    const p = clone(sampleProcess);
    p.layout = { as_is: { start: [10, 20] } };
    const text = serializeProcess(p);
    expect(text.trimEnd().endsWith('start: [10, 20]')).toBe(true);
    expect(parseProcess(text).layout).toEqual({ as_is: { start: [10, 20] } });
  });

  it('accepts hand written short forms', () => {
    const p = parseProcess(`
format: flowscribe/v1
id: mini
name: Mini
variants:
  as_is:
    steps:
      - {id: a, type: start, name: A, next: [b]}
      - {id: b, type: end, name: B}
`);
    expect(p.variants.as_is.steps[0].next).toEqual([{ to: 'b' }]);
  });

  it('reports schema violations readably', () => {
    try {
      parseProcess('format: flowscribe/v1\nid: x\nname: X\nvariants:\n  as_is:\n    steps:\n      - {id: a, type: foo, name: A}\n');
      expect.fail('should throw');
    } catch (e) {
      expect(e).toBeInstanceOf(ParseError);
      expect((e as ParseError).details.join()).toContain('/variants/as_is/steps/0/type');
    }
  });

  it('keeps unknown extra fields', () => {
    const p = clone(sampleProcess);
    p.variants.as_is.steps[1].x_cost = 12;
    expect(parseProcess(serializeProcess(p)).variants.as_is.steps[1].x_cost).toBe(12);
  });

  it('round-trips the catalog', () => {
    expect(parseCatalog(serializeCatalog(sampleCatalog))).toEqual(sampleCatalog);
  });
});

describe('validate', () => {
  it('finds nothing serious in the sample', () => {
    const problems = validateProcess(sampleProcess, sampleCatalog);
    expect(problems.filter((p) => p.level !== 'info')).toEqual([]);
  });

  it('finds dangling links, missing conditions and unreachable steps', () => {
    const p = clone(sampleProcess);
    const steps = p.variants.as_is.steps;
    steps.find((s) => s.id === 's1')!.next = [{ to: 'nope' }];
    steps.find((s) => s.id === 'd1')!.next![0].when = undefined;
    const msgs = validateProcess(p, sampleCatalog).map((x) => x.message);
    expect(msgs.some((m) => m.includes('unbekannten Schritt "nope"'))).toBe(true);
    expect(msgs.some((m) => m.includes('ohne Bedingung'))).toBe(true);
    expect(msgs.some((m) => m.includes('nicht erreichbar'))).toBe(true);
  });

  it('flags replaces pointing nowhere', () => {
    const p = clone(sampleProcess);
    p.variants.to_be!.steps[1].replaces = ['zz'];
    expect(validateProcess(p, sampleCatalog).some((x) => x.level === 'error' && x.message.includes('"zz"'))).toBe(true);
  });
});

describe('compare', () => {
  it('lines up TO-BE against AS-IS', () => {
    const rows = compareVariants(sampleProcess);
    const by = (id: string) => rows.find((r) => r.toBe?.id === id);
    expect(by('t1')?.status).toBe('replaced');
    expect(by('t2')?.asIs.map((s) => s.id)).toEqual(['s2', 's3']);
    expect(by('d1')?.status).toBe('unchanged');
    expect(by('s4')?.status).toBe('modified');
    expect(by('s4')?.fields).toContain('System');
    expect(rows.filter((r) => r.status === 'removed')).toEqual([]);
  });

  it('computes metrics', () => {
    const a = variantMetrics(sampleProcess.variants.as_is);
    const b = variantMetrics(sampleProcess.variants.to_be);
    expect(a.durationMin).toBe(45);
    expect(b.durationMin).toBe(13);
    expect(a.handovers).toBeGreaterThan(b.handovers);
    expect(a.painPoints).toBe(4);
  });
});

describe('ops', () => {
  it('inserts a step after another and keeps the flow', () => {
    const p = newProcess('Test');
    const s = addStep(p, 'as_is', 'task', 's1');
    const steps = p.variants.as_is.steps;
    expect(steps.find((x) => x.id === 's1')!.next).toEqual([{ to: s.id }]);
    expect(s.next).toEqual([{ to: 'end' }]);
  });

  it('bridges the gap when deleting a step', () => {
    const p = newProcess('Test');
    deleteSteps(p, 'as_is', ['s1']);
    expect(p.variants.as_is.steps.find((x) => x.id === 'start')!.next).toEqual([{ to: 'end' }]);
  });

  it('labels decision branches when connecting', () => {
    const p = newProcess('Test');
    const d = addStep(p, 'as_is', 'decision');
    connect(p, 'as_is', d.id, 's1');
    connect(p, 'as_is', d.id, 'end');
    expect(d.next).toEqual([
      { to: 's1', when: 'ja' },
      { to: 'end', when: 'nein' },
    ]);
  });

  it('renames ids including references and replaces', () => {
    const p = clone(sampleProcess);
    expect(renameStep(p, 'as_is', 's3', 'pruefen')).toBe(true);
    expect(p.variants.as_is.steps.find((x) => x.id === 's2')!.next).toEqual([{ to: 'pruefen' }]);
    expect(p.variants.to_be!.steps.find((x) => x.id === 't2')!.replaces).toEqual(['s2', 'pruefen']);
    expect(renameStep(p, 'as_is', 's1', 's2')).toBe(false);
  });

  it('creates the TO-BE as a clean copy', () => {
    const p = clone(sampleProcess);
    delete p.variants.to_be;
    createToBe(p);
    expect(p.variants.to_be!.steps.length).toBe(p.variants.as_is.steps.length);
    expect(p.variants.to_be!.steps.some((s) => s.pain_points)).toBe(false);
    expect(compareVariants(p).every((r) => r.status === 'unchanged' || r.status === 'modified')).toBe(true);
  });
});

describe('ai export', () => {
  it('contains task, metrics, catalog and yaml without layout', () => {
    const p = clone(sampleProcess);
    p.layout = { as_is: { start: [1, 2] } };
    const text = buildAiPrompt(p, sampleCatalog, 'gap');
    expect(text).toContain('# Aufgabe');
    expect(text).toContain('| Summe Bearbeitungszeit (min) | 45 | 13 |');
    expect(text).toContain('- ocr: OCR-Eingangsrechnung');
    expect(text).toContain('ersetzt: s2 "Freigabe per Mail anfragen", s3');
    expect(text).not.toContain('layout:');
  });
});

describe('layout', () => {
  it('keeps a skipping branch clear of the steps it skips', async () => {
    const { autoLayout, NODE_SIZE } = await import('./layout');
    const pos = autoLayout(sampleProcess.variants.as_is.steps);
    const centre = (id: string, w: number) => pos[id][0] + w / 2;
    const d1 = centre('d1', NODE_SIZE.decision.w);
    expect(Math.abs(d1 - centre('s5', NODE_SIZE.task.w))).toBeLessThan(11);
    expect(pos.s4[0]).toBeGreaterThan(d1 + 20);
  });

  it('labels branches when inserting after a decision', () => {
    const p = newProcess('Test');
    const d = addStep(p, 'as_is', 'decision', 's1');
    expect(d.next).toEqual([{ to: 'end', when: 'ja' }]);
    const t = addStep(p, 'as_is', 'task', d.id);
    expect(d.next![1]).toEqual({ to: t.id, when: 'nein' });
  });
});
