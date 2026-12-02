import { CommitInput } from './fields';
import { slugify, type Catalog } from '../model/types';
import { useStore } from '../store';

const KINDS: { kind: 'roles' | 'systems'; title: string; noun: string }[] = [
  { kind: 'roles', title: 'Rollen', noun: 'Rolle' },
  { kind: 'systems', title: 'Systeme', noun: 'System' },
];

/** roles and systems kept once in catalog.yaml and referenced by id */
export function CatalogEditor() {
  const catalog = useStore((s) => s.catalog);
  const editCatalog = useStore((s) => s.editCatalog);
  const docs = useStore((s) => s.docs);
  const notify = useStore((s) => s.notify);

  const usage = (key: 'role' | 'system', id: string) =>
    docs.filter((d) => [...d.process.variants.as_is.steps, ...(d.process.variants.to_be?.steps ?? [])].some((s) => s[key] === id)).map((d) => d.process.name);

  return (
    <div className="catalog">
      <p className="muted">
        Rollen und Systeme werden in <code>catalog.yaml</code> gepflegt. Prozesse verweisen nur auf die ID – Umbenennen des Namens wirkt
        überall.
      </p>
      {KINDS.map(({ kind, title, noun }) => (
        <section key={kind} className="card">
          <h3>{title}</h3>
          <table>
            <thead>
              <tr>
                <th>ID</th>
                <th>Name</th>
                <th>Beschreibung</th>
                <th>Verwendet in</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {catalog[kind].map((e, i) => {
                const used = usage(kind === 'roles' ? 'role' : 'system', e.id);
                return (
                  <tr key={e.id}>
                    <td>
                      <code>{e.id}</code>
                    </td>
                    <td>
                      <input value={e.name} onChange={(ev) => editCatalog((c: Catalog) => void (c[kind][i].name = ev.target.value))} />
                    </td>
                    <td>
                      <CommitInput
                        value={e.description ?? ''}
                        onCommit={(v) =>
                          editCatalog((c: Catalog) => {
                            if (v) c[kind][i].description = v;
                            else delete c[kind][i].description;
                          })
                        }
                      />
                    </td>
                    <td className="muted">{used.join(', ') || '–'}</td>
                    <td>
                      <button
                        className="icon"
                        title={used.length ? 'Wird noch verwendet' : 'Entfernen'}
                        disabled={used.length > 0}
                        onClick={() => editCatalog((c: Catalog) => void c[kind].splice(i, 1))}
                      >
                        ×
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <button
            className="small"
            onClick={() => {
              const name = window.prompt(`Name ${noun === 'Rolle' ? 'der neuen Rolle' : 'des neuen Systems'}:`)?.trim();
              if (!name) return;
              const id = slugify(name);
              if (catalog[kind].some((x) => x.id === id)) return notify(`ID "${id}" gibt es schon`, 'error');
              editCatalog((c: Catalog) => void c[kind].push({ id, name }));
            }}
          >
            + {noun}
          </button>
        </section>
      ))}
    </div>
  );
}
