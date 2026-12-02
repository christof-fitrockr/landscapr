import { CommitInput, Field } from './fields';
import { VARIANT_LABEL, type Process, type VariantKey } from '../model/types';
import { useStore } from '../store';

export function ProcessForm({ process, variant }: { process: Process; variant: VariantKey }) {
  const edit = useStore((s) => s.edit);
  const notify = useStore((s) => s.notify);
  const docs = useStore((s) => s.docs);
  const v = process.variants[variant];

  return (
    <div className="form">
      <Field label="Name">
        <input value={process.name} onChange={(e) => edit((p) => void (p.name = e.target.value), 'p:name')} />
      </Field>
      <div className="row">
        <Field label="ID" hint="= Dateiname">
          <CommitInput
            value={process.id}
            onCommit={(val) => {
              if (!/^[a-z0-9][a-z0-9_-]*$/.test(val)) return notify('ID: Kleinbuchstaben, Ziffern, - und _', 'error');
              if (docs.some((d) => d.process.id === val)) return notify(`ID "${val}" ist schon vergeben`, 'error');
              edit((p) => void (p.id = val));
            }}
          />
        </Field>
        <Field label="Verantwortlich">
          <input value={process.owner ?? ''} onChange={(e) => edit((p) => void (p.owner = e.target.value || undefined), 'p:owner')} />
        </Field>
      </div>
      <Field label="Beschreibung">
        <textarea rows={3} value={process.description ?? ''} onChange={(e) => edit((p) => void (p.description = e.target.value || undefined), 'p:desc')} />
      </Field>
      <Field label="Tags" hint="mit Komma getrennt">
        <CommitInput
          value={(process.tags ?? []).join(', ')}
          onCommit={(val) =>
            edit((p) => {
              const tags = val.split(',').map((t) => t.trim()).filter(Boolean);
              if (tags.length) p.tags = tags;
              else delete p.tags;
            })
          }
        />
      </Field>
      {v && (
        <Field label={`Beschreibung ${VARIANT_LABEL[variant]}`}>
          <textarea
            rows={2}
            value={v.description ?? ''}
            onChange={(e) => edit((p) => void (p.variants[variant]!.description = e.target.value || undefined), `p:vdesc:${variant}`)}
          />
        </Field>
      )}
      <KpiEditor process={process} />
    </div>
  );
}

function KpiEditor({ process }: { process: Process }) {
  const edit = useStore((s) => s.edit);
  const kpis = process.kpis ?? [];
  const num = (v: string) => (v === '' ? undefined : Number(v));
  const set = (i: number, k: 'name' | 'unit' | 'as_is' | 'to_be', val: string) =>
    edit((p) => {
      const kpi = p.kpis![i] as unknown as Record<string, unknown>;
      const value = k === 'as_is' || k === 'to_be' ? num(val) : val || undefined;
      if (value === undefined) delete kpi[k];
      else kpi[k] = value;
    }, `kpi:${i}:${k}`);

  return (
    <Field label="Kennzahlen (KPIs)" hint="Ist- und Zielwerte">
      <table className="kpis">
        <thead>
          <tr>
            <th>Name</th>
            <th>Einheit</th>
            <th>AS-IS</th>
            <th>TO-BE</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {kpis.map((k, i) => (
            <tr key={i}>
              <td>
                <input value={k.name} onChange={(e) => set(i, 'name', e.target.value)} />
              </td>
              <td>
                <input value={k.unit ?? ''} onChange={(e) => set(i, 'unit', e.target.value)} />
              </td>
              <td>
                <input type="number" value={k.as_is ?? ''} onChange={(e) => set(i, 'as_is', e.target.value)} />
              </td>
              <td>
                <input type="number" value={k.to_be ?? ''} onChange={(e) => set(i, 'to_be', e.target.value)} />
              </td>
              <td>
                <button
                  className="icon"
                  onClick={() =>
                    edit((p) => {
                      p.kpis!.splice(i, 1);
                      if (!p.kpis!.length) delete p.kpis;
                    })
                  }
                >
                  ×
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <button className="small" onClick={() => edit((p) => void (p.kpis ??= []).push({ name: 'Neue Kennzahl' }))}>
        + Kennzahl
      </button>
    </Field>
  );
}
