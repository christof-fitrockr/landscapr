import { CatalogSelect, CommitInput, Field, LinesInput } from './fields';
import { STEP_TYPES, stepTypeLabel, type Process, type Step, type StepType, type VariantKey } from '../model/types';
import { deleteSteps, renameStep, updateStep, connect } from '../model/ops';
import { useStore } from '../store';
import type { Problem } from '../model/validate';

interface Props {
  process: Process;
  variant: VariantKey;
  step: Step;
  problems: Problem[];
}

export function StepForm({ process, variant, step, problems }: Props) {
  const edit = useStore((s) => s.edit);
  const selectStep = useStore((s) => s.selectStep);
  const notify = useStore((s) => s.notify);
  const docs = useStore((s) => s.docs);
  const select = useStore((s) => s.select);
  const steps = process.variants[variant]!.steps;
  const others = steps.filter((s) => s.id !== step.id);
  const patch = (p: Partial<Step>, tag: string) => edit((d) => updateStep(d, variant, step.id, p), `${step.id}:${tag}`);
  const isTaskLike = step.type === 'task' || step.type === 'subprocess';
  const isGateway = step.type === 'decision' || step.type === 'parallel';
  const own = problems.filter((p) => p.variant === variant && p.stepId === step.id);

  const setLink = (i: number, change: { to?: string; when?: string }) =>
    edit((d) => {
      const s = d.variants[variant]!.steps.find((x) => x.id === step.id)!;
      const l = s.next![i];
      if (change.to !== undefined) l.to = change.to;
      if (change.when !== undefined) {
        if (change.when) l.when = change.when;
        else delete l.when;
      }
    }, `${step.id}:link${i}`);

  const removeLink = (i: number) =>
    edit((d) => {
      const s = d.variants[variant]!.steps.find((x) => x.id === step.id)!;
      s.next!.splice(i, 1);
      if (!s.next!.length) delete s.next;
    });

  return (
    <div className="form">
      <div className="form-head">
        <span className={`type-dot t-${step.type}`} />
        <strong>{stepTypeLabel(step.type)}</strong>
        <span className="spacer" />
        <button
          className="danger small"
          onClick={() => {
            edit((d) => deleteSteps(d, variant, [step.id]));
            selectStep(undefined);
          }}
        >
          Löschen
        </button>
      </div>

      {own.length > 0 && (
        <ul className="inline-problems">
          {own.map((p, i) => (
            <li key={i} className={`lvl-${p.level}`}>
              {p.message}
            </li>
          ))}
        </ul>
      )}

      <Field label="Name">
        <input value={step.name} onChange={(e) => patch({ name: e.target.value }, 'name')} />
      </Field>

      <div className="row">
        <Field label="ID" hint="eindeutig, für Verweise">
          <CommitInput
            value={step.id}
            onCommit={(v) => {
              if (!/^[A-Za-z0-9_-]+$/.test(v)) return notify('ID: nur Buchstaben, Ziffern, - und _', 'error');
              let ok = false;
              edit((d) => (ok = renameStep(d, variant, step.id, v)));
              if (ok) selectStep(v);
              else notify(`ID "${v}" ist schon vergeben`, 'error');
            }}
          />
        </Field>
        <Field label="Typ">
          <select value={step.type} onChange={(e) => patch({ type: e.target.value as StepType }, 'type')}>
            {STEP_TYPES.map((t) => (
              <option key={t.type} value={t.type}>
                {t.label}
              </option>
            ))}
          </select>
        </Field>
      </div>

      {isTaskLike && (
        <>
          <div className="row">
            <Field label="Rolle">
              <CatalogSelect kind="roles" value={step.role} onChange={(v) => patch({ role: v }, 'role')} />
            </Field>
            <Field label="System">
              <CatalogSelect kind="systems" value={step.system} onChange={(v) => patch({ system: v }, 'system')} />
            </Field>
          </div>
          <Field label="Dauer" hint="Minuten Bearbeitungszeit">
            <input
              type="number"
              min={0}
              value={step.duration_min ?? ''}
              onChange={(e) => patch({ duration_min: e.target.value === '' ? undefined : Number(e.target.value) }, 'duration')}
            />
          </Field>
        </>
      )}

      {step.type === 'subprocess' && (
        <Field label="Teilprozess">
          <div className="row tight">
            <select value={step.subprocess ?? ''} onChange={(e) => patch({ subprocess: e.target.value || undefined }, 'sub')}>
              <option value="">— auswählen —</option>
              {docs
                .filter((d) => d.process.id !== process.id)
                .map((d) => (
                  <option key={d.key} value={d.process.id}>
                    {d.process.name}
                  </option>
                ))}
            </select>
            {step.subprocess && (
              <button
                className="small"
                onClick={() => {
                  const d = docs.find((x) => x.process.id === step.subprocess);
                  if (d) select(d.key);
                }}
              >
                Öffnen
              </button>
            )}
          </div>
        </Field>
      )}

      <Field label="Beschreibung">
        <textarea rows={3} value={step.description ?? ''} onChange={(e) => patch({ description: e.target.value }, 'desc')} />
      </Field>

      {variant === 'as_is' && step.type !== 'start' && step.type !== 'end' && (
        <Field label="Pain Points" hint="eins pro Zeile">
          <LinesInput value={step.pain_points} onChange={(v) => patch({ pain_points: v }, 'pain')} placeholder="z. B. Medienbruch" />
        </Field>
      )}

      {variant === 'to_be' && (
        <Field label="Ersetzt AS-IS-Schritte" hint="für den Vergleich">
          <div className="checks">
            {process.variants.as_is.steps
              .filter((s) => s.type !== 'start' && s.type !== 'end')
              .map((s) => (
                <label key={s.id} className="check">
                  <input
                    type="checkbox"
                    checked={!!step.replaces?.includes(s.id)}
                    onChange={(e) => {
                      const cur = step.replaces ?? [];
                      patch({ replaces: e.target.checked ? [...cur, s.id] : cur.filter((r) => r !== s.id) }, 'replaces');
                    }}
                  />
                  <code>{s.id}</code> {s.name}
                </label>
              ))}
          </div>
        </Field>
      )}

      {step.type !== 'end' && (
        <Field label={isGateway ? 'Zweige' : 'Nachfolger'}>
          <div className="links">
            {(step.next ?? []).map((l, i) => (
              <div className="link-row" key={i}>
                {(step.type === 'decision' || l.when) && (
                  <input className="when" placeholder="Bedingung" value={l.when ?? ''} onChange={(e) => setLink(i, { when: e.target.value })} />
                )}
                <span className="arrow">→</span>
                <select value={l.to} onChange={(e) => setLink(i, { to: e.target.value })}>
                  {!steps.some((s) => s.id === l.to) && <option value={l.to}>{l.to} (fehlt)</option>}
                  {others.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.id})
                    </option>
                  ))}
                </select>
                <button className="icon" title="Verbindung entfernen" onClick={() => removeLink(i)}>
                  ×
                </button>
              </div>
            ))}
            <select
              className="add-link"
              value=""
              onChange={(e) => e.target.value && edit((d) => connect(d, variant, step.id, e.target.value))}
            >
              <option value="">+ Verbindung zu …</option>
              {others
                .filter((s) => !step.next?.some((l) => l.to === s.id))
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.id})
                  </option>
                ))}
            </select>
          </div>
        </Field>
      )}
    </div>
  );
}
