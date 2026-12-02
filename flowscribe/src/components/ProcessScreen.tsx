import { useEffect, useMemo, useState } from 'react';
import { ReactFlowProvider } from '@xyflow/react';
import { Canvas } from './Canvas';
import { StepForm } from './StepForm';
import { StepList } from './StepList';
import { ProcessForm } from './ProcessForm';
import { CompareView } from './CompareView';
import { YamlView } from './YamlView';
import { AiDialog } from './AiDialog';
import { countByLevel, validateProcess, type Problem } from '../model/validate';
import { createToBe } from '../model/ops';
import { serializeProcess } from '../model/yaml';
import { downloadText } from '../storage/backend';
import { VARIANT_LABEL, type VariantKey } from '../model/types';
import { useActiveDoc, useStore, type Doc, type View } from '../store';

type PanelTab = 'step' | 'list' | 'process';

export function ProcessScreen() {
  const doc = useActiveDoc();
  if (!doc) return <div className="empty">Lege links einen Prozess an oder wähle einen aus.</div>;
  return <ProcessEditor doc={doc} />;
}

function ProcessEditor({ doc }: { doc: Doc }) {
  const process = doc.process;
  const view = useStore((s) => s.view);
  const setView = useStore((s) => s.setView);
  const edit = useStore((s) => s.edit);
  const catalog = useStore((s) => s.catalog);
  const docs = useStore((s) => s.docs);
  const deleteProcess = useStore((s) => s.deleteProcess);
  const selectedStepId = useStore((s) => s.selectedStepId);
  const selectStep = useStore((s) => s.selectStep);
  const [panel, setPanel] = useState<PanelTab>('step');
  const [ai, setAi] = useState(false);
  const [showProblems, setShowProblems] = useState(false);

  const problems = useMemo(
    () => validateProcess(process, catalog, docs.map((d) => d.process.id)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [process, catalog, docs.length],
  );
  const counts = countByLevel(problems);

  useEffect(() => {
    if (selectedStepId && panel === 'process') setPanel('step');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedStepId]);

  const isVariant = view === 'as_is' || view === 'to_be';
  const variant = view as VariantKey;
  const step = isVariant ? process.variants[variant]?.steps.find((s) => s.id === selectedStepId) : undefined;

  const tabs: { key: View; label: string }[] = [
    { key: 'as_is', label: 'AS-IS' },
    { key: 'to_be', label: 'TO-BE' },
    { key: 'compare', label: 'Vergleich' },
    { key: 'yaml', label: 'YAML' },
  ];

  const gotoProblem = (p: Problem) => {
    if (p.variant) setView(p.variant);
    if (p.stepId) {
      selectStep(p.stepId);
      setPanel('step');
    }
  };

  return (
    <div className="editor">
      <header className="proc-head">
        <div className="title">
          <h2>{process.name}</h2>
          <span className="muted">
            {process.id}.yaml{process.owner ? ` · ${process.owner}` : ''}
          </span>
        </div>
        <nav className="tabs">
          {tabs.map((t) =>
            t.key === 'to_be' && !process.variants.to_be ? (
              <button
                key={t.key}
                className="ghost"
                title="TO-BE als Kopie des AS-IS anlegen"
                onClick={() => {
                  edit(createToBe);
                  setView('to_be');
                }}
              >
                + TO-BE
              </button>
            ) : (
              <button key={t.key} className={view === t.key ? 'active' : ''} onClick={() => setView(t.key)}>
                {t.label}
              </button>
            ),
          )}
        </nav>
        <div className="head-actions">
          <button
            className={`problems-btn ${counts.error ? 'has-err' : counts.warning ? 'has-warn' : 'ok'}`}
            onClick={() => setShowProblems((v) => !v)}
            title="Modellprüfung"
          >
            {counts.error + counts.warning === 0 ? '✓ Modell ok' : `⚠ ${counts.error} Fehler · ${counts.warning} Hinweise`}
          </button>
          <button onClick={() => setAi(true)}>✦ KI-Export</button>
          <button onClick={() => downloadText(`${process.id}.yaml`, serializeProcess(process))} title="YAML herunterladen">
            ⭳
          </button>
          <button
            className="danger"
            title="Prozess löschen"
            onClick={() => window.confirm(`„${process.name}“ wirklich löschen? Die Datei wird entfernt.`) && deleteProcess(doc.key)}
          >
            🗑
          </button>
        </div>
      </header>

      {showProblems && (
        <div className="problems">
          {problems.length === 0 && <div className="muted">Keine Auffälligkeiten.</div>}
          {problems.map((p, i) => (
            <div key={i} className={`problem lvl-${p.level}`} onClick={() => gotoProblem(p)}>
              <span className="lvl">{p.level === 'error' ? 'Fehler' : p.level === 'warning' ? 'Hinweis' : 'Info'}</span>
              {p.variant && <span className="var">{VARIANT_LABEL[p.variant]}</span>}
              {p.message}
            </div>
          ))}
        </div>
      )}

      {isVariant && process.variants[variant] && (
        <div className={`workspace panel-${panel}`}>
          <ReactFlowProvider key={`${doc.key}:${variant}`}>
            <Canvas process={process} variant={variant} problems={problems} />
          </ReactFlowProvider>
          <aside className="panel">
            <nav className="tabs small">
              <button className={panel === 'step' ? 'active' : ''} onClick={() => setPanel('step')}>
                Schritt
              </button>
              <button className={panel === 'list' ? 'active' : ''} onClick={() => setPanel('list')}>
                Liste
              </button>
              <button className={panel === 'process' ? 'active' : ''} onClick={() => setPanel('process')}>
                Prozess
              </button>
            </nav>
            <div className="panel-body">
              {panel === 'step' &&
                (step ? (
                  <StepForm key={`${variant}:${step.id}`} process={process} variant={variant} step={step} problems={problems} />
                ) : (
                  <div className="hint">
                    <p>Wähle einen Schritt im Diagramm oder füge über die Leiste oben einen hinzu.</p>
                    <ul>
                      <li>Verbinden: vom unteren Punkt eines Schritts auf einen anderen ziehen</li>
                      <li>Löschen: Schritt oder Pfeil anklicken, dann Entf</li>
                      <li>Mit Auswahl fügt die Leiste den neuen Schritt direkt danach ein</li>
                    </ul>
                    {variant === 'to_be' && (
                      <p>
                        Im TO-BE markierst du unter „Ersetzt AS-IS-Schritte“, welche alten Schritte ein neuer ersetzt. Farben: <span className="badge st-new">neu</span>{' '}
                        <span className="badge st-replaced">ersetzt</span> <span className="badge st-modified">geändert</span>
                      </p>
                    )}
                  </div>
                ))}
              {panel === 'list' && <StepList process={process} variant={variant} />}
              {panel === 'process' && <ProcessForm process={process} variant={variant} />}
            </div>
          </aside>
        </div>
      )}
      {view === 'compare' && <CompareView process={process} />}
      {view === 'yaml' && <YamlView process={process} />}
      {ai && <AiDialog process={process} onClose={() => setAi(false)} />}
    </div>
  );
}
