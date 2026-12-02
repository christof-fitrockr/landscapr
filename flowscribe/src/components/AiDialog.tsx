import { useMemo, useState } from 'react';
import { AI_TASKS, buildAiPrompt, type AiTask } from '../model/aiExport';
import { downloadText } from '../storage/backend';
import type { Process } from '../model/types';
import { useStore } from '../store';

export function AiDialog({ process, onClose }: { process: Process; onClose: () => void }) {
  const catalog = useStore((s) => s.catalog);
  const notify = useStore((s) => s.notify);
  const [task, setTask] = useState<AiTask>(process.variants.to_be ? 'gap' : 'as_is');
  const [question, setQuestion] = useState('');
  const text = useMemo(() => buildAiPrompt(process, catalog, task, question), [process, catalog, task, question]);

  const copy = async () => {
    await navigator.clipboard.writeText(text);
    notify('In die Zwischenablage kopiert – jetzt in Claude o. ä. einfügen');
    onClose();
  };

  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h2>KI-Export</h2>
          <button className="icon" onClick={onClose}>
            ×
          </button>
        </div>
        <p className="muted">
          Erzeugt einen vollständigen Prompt mit Aufgabe, Formatbeschreibung, Kennzahlen, Katalog und dem Prozess als YAML. Eine
          TO-BE-Antwort im YAML-Format kannst du im Tab „YAML“ wieder einfügen.
        </p>
        <div className="tabs pills">
          {AI_TASKS.map((t) => (
            <button key={t.key} className={t.key === task ? 'active' : ''} onClick={() => setTask(t.key)}>
              {t.label}
            </button>
          ))}
        </div>
        {task === 'free' && (
          <textarea className="question" rows={2} placeholder="Deine Frage an die KI …" value={question} onChange={(e) => setQuestion(e.target.value)} />
        )}
        <pre className="prompt">{text}</pre>
        <div className="modal-foot">
          <span className="muted">{text.length.toLocaleString('de-DE')} Zeichen</span>
          <span className="spacer" />
          <button onClick={() => downloadText(`${process.id}-ki.md`, text, 'text/markdown')}>Als .md speichern</button>
          <button className="primary" onClick={copy}>
            Kopieren
          </button>
        </div>
      </div>
    </div>
  );
}
