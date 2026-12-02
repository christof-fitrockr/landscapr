import { useEffect, useState } from 'react';
import { BrowserBackend, folderSupported, lastFolderName, pickFolder, reopenLastFolder } from '../storage/backend';
import { sampleCatalog, sampleProcess } from '../model/sample';
import { useStore } from '../store';

export function StartScreen() {
  const openWorkspace = useStore((s) => s.openWorkspace);
  const notify = useStore((s) => s.notify);
  const [last, setLast] = useState<string>();
  const [withSample, setWithSample] = useState(true);
  useEffect(() => {
    if (folderSupported()) lastFolderName().then(setLast);
  }, []);

  const seed = withSample ? { processes: [sampleProcess], catalog: sampleCatalog } : undefined;
  const run = async (fn: () => Promise<void>) => {
    try {
      await fn();
    } catch (e) {
      if ((e as Error).name !== 'AbortError') notify((e as Error).message, 'error');
    }
  };

  return (
    <div className="start">
      <div className="start-box">
        <h1>
          <span className="logo">◇</span> Flowscribe
        </h1>
        <p className="lead">Prozesse modellieren – AS-IS und TO-BE – und als lesbares YAML speichern, bereit für Git und KI.</p>

        {folderSupported() ? (
          <div className="start-actions">
            <button className="primary big" onClick={() => run(async () => openWorkspace(await pickFolder(), seed))}>
              Ordner öffnen …
            </button>
            {last && (
              <button
                className="big"
                onClick={() =>
                  run(async () => {
                    const b = await reopenLastFolder();
                    if (b) await openWorkspace(b);
                    else notify('Kein Zugriff auf den Ordner erhalten', 'error');
                  })
                }
              >
                Zuletzt: {last}
              </button>
            )}
          </div>
        ) : (
          <p className="warn">
            Dieser Browser kann keine lokalen Ordner öffnen. Nutze Chrome oder Edge für die Ordner-Speicherung – oder arbeite im
            Browser-Speicher und lade die YAML-Dateien herunter.
          </p>
        )}
        <button className="link" onClick={() => run(() => openWorkspace(new BrowserBackend(), seed))}>
          Ohne Ordner im Browser-Speicher arbeiten
        </button>
        <label className="check">
          <input type="checkbox" checked={withSample} onChange={(e) => setWithSample(e.target.checked)} />
          Beispielprozess „Rechnungsfreigabe“ anlegen, falls noch nicht vorhanden
        </label>

        <ul className="howto">
          <li>
            Jeder Prozess ist eine Datei <code>&lt;id&gt;.yaml</code>, Rollen und Systeme stehen in <code>catalog.yaml</code>.
          </li>
          <li>Diagramm zeichnen oder Schritte als Liste pflegen – beides bleibt synchron.</li>
          <li>Speichern mit Strg+S, Rückgängig mit Strg+Z.</li>
        </ul>
      </div>
    </div>
  );
}
