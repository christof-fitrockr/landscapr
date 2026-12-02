import { CatalogSelect } from './fields';
import { STEP_TYPES, type Process, type StepType, type VariantKey } from '../model/types';
import { addStep, updateStep } from '../model/ops';
import { useStore } from '../store';

/** the whole variant as an editable table, for quick entry without drawing */
export function StepList({ process, variant }: { process: Process; variant: VariantKey }) {
  const edit = useStore((s) => s.edit);
  const selected = useStore((s) => s.selectedStepId);
  const selectStep = useStore((s) => s.selectStep);
  const steps = process.variants[variant]?.steps ?? [];

  const move = (i: number, dir: -1 | 1) =>
    edit((p) => {
      const list = p.variants[variant]!.steps;
      const j = i + dir;
      if (j < 0 || j >= list.length) return;
      [list[i], list[j]] = [list[j], list[i]];
    });

  return (
    <div className="steplist">
      <table>
        <thead>
          <tr>
            <th>Name</th>
            <th>Typ</th>
            <th>Rolle</th>
            <th>System</th>
            <th title="Minuten">min</th>
            <th>→</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {steps.map((s, i) => (
            <tr key={s.id} className={s.id === selected ? 'sel' : ''} onClick={() => selectStep(s.id)}>
              <td>
                <input value={s.name} onChange={(e) => edit((p) => updateStep(p, variant, s.id, { name: e.target.value }), `${s.id}:name`)} />
              </td>
              <td>
                <select value={s.type} onChange={(e) => edit((p) => updateStep(p, variant, s.id, { type: e.target.value as StepType }))}>
                  {STEP_TYPES.map((t) => (
                    <option key={t.type} value={t.type}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </td>
              <td>{(s.type === 'task' || s.type === 'subprocess') && <CatalogSelect kind="roles" value={s.role} onChange={(v) => edit((p) => updateStep(p, variant, s.id, { role: v }))} />}</td>
              <td>{(s.type === 'task' || s.type === 'subprocess') && <CatalogSelect kind="systems" value={s.system} onChange={(v) => edit((p) => updateStep(p, variant, s.id, { system: v }))} />}</td>
              <td>
                {(s.type === 'task' || s.type === 'subprocess') && (
                  <input
                    className="num"
                    type="number"
                    min={0}
                    value={s.duration_min ?? ''}
                    onChange={(e) =>
                      edit((p) => updateStep(p, variant, s.id, { duration_min: e.target.value === '' ? undefined : Number(e.target.value) }), `${s.id}:dur`)
                    }
                  />
                )}
              </td>
              <td className="next-ids">{(s.next ?? []).map((l) => (l.when ? `${l.when}: ${l.to}` : l.to)).join(', ')}</td>
              <td className="nowrap">
                <button className="icon" title="nach oben" onClick={() => move(i, -1)}>
                  ↑
                </button>
                <button className="icon" title="nach unten" onClick={() => move(i, 1)}>
                  ↓
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="list-actions">
        <button
          onClick={() => {
            let id = '';
            const last = selected ?? [...steps].reverse().find((s) => s.type !== 'end')?.id;
            edit((p) => (id = addStep(p, variant, 'task', last).id));
            selectStep(id);
          }}
        >
          + Aufgabe {selected ? 'nach Auswahl' : 'anhängen'}
        </button>
        <span className="muted">Verbindungen und Details im Tab „Schritt“ oder direkt im Diagramm.</span>
      </div>
    </div>
  );
}
