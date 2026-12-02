import { useEffect, useState, type ReactNode } from 'react';
import { slugify, type CatalogEntry } from '../model/types';
import { useStore } from '../store';

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="field">
      <span className="field-label">
        {label}
        {hint && <em>{hint}</em>}
      </span>
      {children}
    </label>
  );
}

/** text input that only reports on blur or Enter, for values like ids */
export function CommitInput({ value, onCommit, ...rest }: { value: string; onCommit: (v: string) => void } & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'>) {
  const [v, setV] = useState(value);
  useEffect(() => setV(value), [value]);
  const commit = () => v !== value && onCommit(v.trim());
  return (
    <input
      {...rest}
      value={v}
      onChange={(e) => setV(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') commit();
        if (e.key === 'Escape') setV(value);
      }}
    />
  );
}

/** textarea with one entry per line */
export function LinesInput({ value, onChange, placeholder }: { value: string[] | undefined; onChange: (v: string[]) => void; placeholder?: string }) {
  const [text, setText] = useState((value ?? []).join('\n'));
  useEffect(() => {
    const joined = (value ?? []).join('\n');
    if (joined !== text.split('\n').map((l) => l.trim()).filter(Boolean).join('\n')) setText(joined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  return (
    <textarea
      rows={Math.max(2, (value?.length ?? 0) + 1)}
      value={text}
      placeholder={placeholder}
      onChange={(e) => {
        setText(e.target.value);
        onChange(e.target.value.split('\n').map((l) => l.trim()).filter(Boolean));
      }}
    />
  );
}

const NEW = '__new__';

/** picks a role or system; can add a new catalog entry on the spot */
export function CatalogSelect({ kind, value, onChange }: { kind: 'roles' | 'systems'; value?: string; onChange: (id: string | undefined) => void }) {
  const entries = useStore((s) => s.catalog[kind]);
  const editCatalog = useStore((s) => s.editCatalog);
  const known = !value || entries.some((e) => e.id === value);
  const noun = kind === 'roles' ? 'Rolle' : 'System';
  return (
    <select
      value={value ?? ''}
      onChange={(e) => {
        const v = e.target.value;
        if (v !== NEW) return onChange(v || undefined);
        const name = window.prompt(`Name der neuen ${noun === 'Rolle' ? 'Rolle' : 'Systems'}:`)?.trim();
        if (!name) return;
        let id = slugify(name);
        const ids = new Set(entries.map((x) => x.id));
        for (let i = 2; ids.has(id); i++) id = `${slugify(name)}-${i}`;
        const entry: CatalogEntry = { id, name };
        editCatalog((c) => c[kind].push(entry));
        onChange(id);
      }}
    >
      <option value="">— keine —</option>
      {entries.map((e) => (
        <option key={e.id} value={e.id}>
          {e.name}
        </option>
      ))}
      {!known && <option value={value}>{value} (nicht im Katalog)</option>}
      <option value={NEW}>+ {noun === 'Rolle' ? 'Neue Rolle' : 'Neues System'}…</option>
    </select>
  );
}
