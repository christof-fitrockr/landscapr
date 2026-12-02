import { useMemo, useState } from 'react';
import { catalogDirty, isDirty, useStore } from '../store';
import { validateProcess } from '../model/validate';

export function Sidebar() {
  const docs = useStore((s) => s.docs);
  const activeKey = useStore((s) => s.activeKey);
  const screen = useStore((s) => s.screen);
  const catalog = useStore((s) => s.catalog);
  const catalogChanged = useStore(catalogDirty);
  const loadIssues = useStore((s) => s.loadIssues);
  const select = useStore((s) => s.select);
  const setScreen = useStore((s) => s.setScreen);
  const createProcess = useStore((s) => s.createProcess);
  const [filter, setFilter] = useState('');

  const ids = docs.map((d) => d.process.id);
  const errorCounts = useMemo(
    () => Object.fromEntries(docs.map((d) => [d.key, validateProcess(d.process, catalog, ids).filter((p) => p.level === 'error').length])),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [docs, catalog],
  );
  const shown = docs.filter((d) => (d.process.name + ' ' + (d.process.tags ?? []).join(' ')).toLowerCase().includes(filter.toLowerCase()));

  return (
    <aside className="sidebar">
      <div className="side-head">
        <span>Prozesse</span>
        <button
          className="small primary"
          onClick={() => {
            const name = window.prompt('Name des neuen Prozesses:')?.trim();
            if (name) createProcess(name);
          }}
        >
          + Neu
        </button>
      </div>
      {docs.length > 6 && <input className="filter" placeholder="Filtern …" value={filter} onChange={(e) => setFilter(e.target.value)} />}
      <ul className="proc-list">
        {shown.map((d) => (
          <li key={d.key} className={screen === 'process' && d.key === activeKey ? 'active' : ''} onClick={() => select(d.key)}>
            <span className="proc-name">{d.process.name}</span>
            <span className="proc-flags">
              {d.process.variants.to_be && <span className="mini tobe" title="hat TO-BE">TO-BE</span>}
              {errorCounts[d.key] > 0 && (
                <span className="mini err" title="Fehler">
                  {errorCounts[d.key]}
                </span>
              )}
              {isDirty(d) && <span className="dirty" title="Ungespeichert" />}
            </span>
          </li>
        ))}
        {!docs.length && <li className="muted none">Noch keine Prozesse</li>}
      </ul>
      {loadIssues.length > 0 && (
        <div className="load-issues">
          <strong>Nicht geladen:</strong>
          {loadIssues.map((i) => (
            <details key={i.file}>
              <summary>
                {i.file} – {i.message}
              </summary>
              <ul>
                {i.details.map((d, k) => (
                  <li key={k}>{d}</li>
                ))}
              </ul>
            </details>
          ))}
        </div>
      )}
      <div className="side-foot">
        <button className={`side-link ${screen === 'catalog' ? 'active' : ''}`} onClick={() => setScreen('catalog')}>
          Katalog: {catalog.roles.length} Rollen · {catalog.systems.length} Systeme
          {catalogChanged && <span className="dirty" />}
        </button>
      </div>
    </aside>
  );
}
