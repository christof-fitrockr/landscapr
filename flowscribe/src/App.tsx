import { useEffect, useRef } from 'react';
import { StartScreen } from './components/StartScreen';
import { Sidebar } from './components/Sidebar';
import { ProcessScreen } from './components/ProcessScreen';
import { CatalogEditor } from './components/CatalogEditor';
import { catalogDirty, isDirty, useActiveDoc, useStore } from './store';
import { ParseError, parseProcess } from './model/yaml';

export function App() {
  const backend = useStore((s) => s.backend);
  const screen = useStore((s) => s.screen);
  const toast = useStore((s) => s.toast);
  const doc = useActiveDoc();
  const anyDirty = useStore((s) => s.docs.some(isDirty) || catalogDirty(s));
  const { saveAll, undo, redo, notify, reload, closeWorkspace, importProcess } = useStore.getState();
  const fileInput = useRef<HTMLInputElement>(null);

  const save = async () => {
    try {
      await saveAll();
      notify('Gespeichert');
    } catch (e) {
      notify((e as Error).message, 'error');
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      if (!mod) return;
      const inText = (e.target as HTMLElement).closest('input, textarea, select');
      if (e.key === 's') {
        e.preventDefault();
        save();
      } else if (e.key.toLowerCase() === 'z' && !inText) {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if (e.key === 'y' && !inText) {
        e.preventDefault();
        redo();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (anyDirty) e.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [anyDirty]);

  const onImport = async (files: FileList | null) => {
    for (const f of Array.from(files ?? [])) {
      try {
        importProcess(parseProcess(await f.text()));
        notify(`${f.name} importiert – zum Übernehmen speichern`);
      } catch (e) {
        const err = e as ParseError;
        notify(`${f.name}: ${err.message}${err.details?.[0] ? ' – ' + err.details[0] : ''}`, 'error');
      }
    }
    if (fileInput.current) fileInput.current.value = '';
  };

  return (
    <div className="app">
      {!backend ? (
        <StartScreen />
      ) : (
        <>
          <header className="topbar">
            <span className="brand">
              <span className="logo">◇</span> Flowscribe
            </span>
            <span className="workspace-name" title={backend.kind === 'folder' ? 'Lokaler Ordner' : 'Im Browser gespeichert'}>
              {backend.kind === 'folder' ? '📁' : '🌐'} {backend.name}
            </span>
            <span className="spacer" />
            <button onClick={undo} disabled={!doc?.past.length} title="Rückgängig (Strg+Z)">
              ↶
            </button>
            <button onClick={redo} disabled={!doc?.future.length} title="Wiederholen (Strg+Umschalt+Z)">
              ↷
            </button>
            <button onClick={() => fileInput.current?.click()} title="YAML-Dateien importieren">
              Importieren
            </button>
            <input ref={fileInput} type="file" accept=".yaml,.yml" multiple hidden onChange={(e) => onImport(e.target.files)} />
            <button
              onClick={() => (!anyDirty || window.confirm('Ungespeicherte Änderungen verwerfen und neu laden?')) && reload()}
              title="Dateien neu einlesen"
            >
              ⟳
            </button>
            <button className={anyDirty ? 'primary' : ''} onClick={save} title="Alles speichern (Strg+S)">
              {anyDirty ? '● Speichern' : 'Gespeichert'}
            </button>
            <button
              className="ghost"
              title="Arbeitsbereich schließen"
              onClick={() => (!anyDirty || window.confirm('Ungespeicherte Änderungen verwerfen?')) && closeWorkspace()}
            >
              ✕
            </button>
          </header>
          <div className="main">
            <Sidebar />
            <main className="content">{screen === 'catalog' ? <CatalogEditor /> : <ProcessScreen />}</main>
          </div>
        </>
      )}
      {toast && <div className={`toast ${toast.kind}`}>{toast.text}</div>}
    </div>
  );
}
