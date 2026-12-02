import { CHANGE_LABEL, compareVariants, variantMetrics, type ChangeStatus, type VariantMetrics } from '../model/compare';
import { createToBe } from '../model/ops';
import type { Process, Step } from '../model/types';
import { useStore } from '../store';

const METRICS: { label: string; get: (m: VariantMetrics) => number; better: 'lower' | 'higher' }[] = [
  { label: 'Aufgaben', get: (m) => m.tasks, better: 'lower' },
  { label: 'Entscheidungen', get: (m) => m.decisions, better: 'lower' },
  { label: 'Bearbeitungszeit (min)', get: (m) => m.durationMin, better: 'lower' },
  { label: 'Manuelle Aufgaben', get: (m) => m.manualTasks, better: 'lower' },
  { label: 'Übergaben zw. Rollen', get: (m) => m.handovers, better: 'lower' },
];

function delta(a: number, b: number, better: 'lower' | 'higher') {
  if (a === b) return <span className="delta">±0</span>;
  const good = better === 'lower' ? b < a : b > a;
  const pct = a ? ` (${Math.round(((b - a) / a) * 100)} %)` : '';
  return (
    <span className={`delta ${good ? 'good' : 'bad'}`}>
      {b > a ? '+' : ''}
      {Math.round((b - a) * 10) / 10}
      {pct}
    </span>
  );
}

export function CompareView({ process }: { process: Process }) {
  const catalog = useStore((s) => s.catalog);
  const edit = useStore((s) => s.edit);
  const setView = useStore((s) => s.setView);
  const selectStep = useStore((s) => s.selectStep);

  if (!process.variants.to_be) {
    return (
      <div className="empty">
        <p>Für diesen Prozess gibt es noch kein TO-BE.</p>
        <button
          className="primary"
          onClick={() => {
            edit(createToBe);
            setView('to_be');
          }}
        >
          TO-BE aus AS-IS anlegen
        </button>
      </div>
    );
  }

  const a = variantMetrics(process.variants.as_is, catalog);
  const b = variantMetrics(process.variants.to_be, catalog);
  const rows = compareVariants(process);
  const counts = rows.reduce((acc, r) => ({ ...acc, [r.status]: (acc[r.status] ?? 0) + 1 }), {} as Partial<Record<ChangeStatus, number>>);
  const addedSystems = b.systems.filter((s) => !a.systems.includes(s));
  const droppedSystems = a.systems.filter((s) => !b.systems.includes(s));

  const goto = (variant: 'as_is' | 'to_be', s?: Step) => {
    if (!s) return;
    setView(variant);
    selectStep(s.id);
  };

  return (
    <div className="compare">
      <section className="cards">
        <div className="card">
          <h3>Kennzahlen aus dem Modell</h3>
          <table>
            <thead>
              <tr>
                <th />
                <th>AS-IS</th>
                <th>TO-BE</th>
                <th>Δ</th>
              </tr>
            </thead>
            <tbody>
              {METRICS.map((m) => (
                <tr key={m.label}>
                  <td>{m.label}</td>
                  <td>{m.get(a)}</td>
                  <td>{m.get(b)}</td>
                  <td>{delta(m.get(a), m.get(b), m.better)}</td>
                </tr>
              ))}
              <tr>
                <td>Pain Points (AS-IS)</td>
                <td>{a.painPoints}</td>
                <td />
                <td />
              </tr>
            </tbody>
          </table>
        </div>

        {!!process.kpis?.length && (
          <div className="card">
            <h3>KPIs</h3>
            <table>
              <thead>
                <tr>
                  <th />
                  <th>AS-IS</th>
                  <th>TO-BE</th>
                  <th>Δ</th>
                </tr>
              </thead>
              <tbody>
                {process.kpis.map((k, i) => (
                  <tr key={i}>
                    <td>
                      {k.name}
                      {k.unit && <span className="muted"> [{k.unit}]</span>}
                    </td>
                    <td>{k.as_is ?? '–'}</td>
                    <td>{k.to_be ?? '–'}</td>
                    <td>{k.as_is != null && k.to_be != null ? delta(k.as_is, k.to_be, 'lower') : ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="card">
          <h3>Systeme</h3>
          <p>
            <strong>Neu:</strong> {addedSystems.length ? addedSystems.join(', ') : '–'}
          </p>
          <p>
            <strong>Entfallen:</strong> {droppedSystems.length ? droppedSystems.join(', ') : '–'}
          </p>
          <p className="muted">Rollen AS-IS: {a.roles.join(', ') || '–'}</p>
          <p className="muted">Rollen TO-BE: {b.roles.join(', ') || '–'}</p>
        </div>
      </section>

      <section className="card">
        <h3>
          Schritt für Schritt{' '}
          <span className="legend">
            {(Object.keys(CHANGE_LABEL) as ChangeStatus[]).map((s) => (
              <span key={s} className={`badge st-${s}`}>
                {CHANGE_LABEL[s]} {counts[s] ?? 0}
              </span>
            ))}
          </span>
        </h3>
        <table className="changes">
          <thead>
            <tr>
              <th>Status</th>
              <th>AS-IS</th>
              <th />
              <th>TO-BE</th>
              <th>Details</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} className={`row-${r.status}`}>
                <td>
                  <span className={`badge st-${r.status}`}>{CHANGE_LABEL[r.status]}</span>
                </td>
                <td>
                  {r.asIs.map((s) => (
                    <a key={s.id} onClick={() => goto('as_is', s)}>
                      <code>{s.id}</code> {s.name}
                      <br />
                    </a>
                  ))}
                </td>
                <td>{r.asIs.length && r.toBe ? '→' : ''}</td>
                <td>
                  {r.toBe && (
                    <a onClick={() => goto('to_be', r.toBe)}>
                      <code>{r.toBe.id}</code> {r.toBe.name}
                    </a>
                  )}
                </td>
                <td className="muted">
                  {r.fields?.join(', ')}
                  {r.status === 'removed' && !!r.asIs[0]?.pain_points?.length && `löst: ${r.asIs[0].pain_points.join('; ')}`}
                  {r.status === 'replaced' &&
                    r.asIs.flatMap((s) => s.pain_points ?? []).length > 0 &&
                    `löst: ${r.asIs.flatMap((s) => s.pain_points ?? []).join('; ')}`}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
