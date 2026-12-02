import { useEffect, useState } from 'react';
import { ParseError, parseProcess, serializeProcess } from '../model/yaml';
import type { Process } from '../model/types';
import { useStore } from '../store';

/** the file as it will be saved; can be edited directly, e.g. to paste an AI answer */
export function YamlView({ process }: { process: Process }) {
  const replaceProcess = useStore((s) => s.replaceProcess);
  const notify = useStore((s) => s.notify);
  const current = serializeProcess(process);
  const [text, setText] = useState(current);
  const [error, setError] = useState<ParseError>();
  useEffect(() => {
    setText(current);
    setError(undefined);
  }, [current]);

  const changed = text !== current;
  const apply = () => {
    try {
      const p = parseProcess(text);
      // keep the diagram positions when the pasted text has none
      if (!p.layout && process.layout) p.layout = process.layout;
      replaceProcess(p);
      notify('YAML übernommen');
    } catch (e) {
      setError(e as ParseError);
    }
  };

  return (
    <div className="yamlview">
      <div className="yaml-bar">
        <span className="muted">So wird die Datei gespeichert. Direkt bearbeitbar, z. B. um eine KI-Antwort einzufügen.</span>
        <span className="spacer" />
        <button disabled={!changed} onClick={() => setText(current)}>
          Verwerfen
        </button>
        <button className="primary" disabled={!changed} onClick={apply}>
          Übernehmen
        </button>
      </div>
      {error && (
        <div className="error-box">
          <strong>{error.message}</strong>
          <ul>
            {error.details.map((d, i) => (
              <li key={i}>{d}</li>
            ))}
          </ul>
        </div>
      )}
      <textarea
        spellCheck={false}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Tab') {
            e.preventDefault();
            const t = e.currentTarget;
            const { selectionStart: s, selectionEnd: end } = t;
            setText(text.slice(0, s) + '  ' + text.slice(end));
            requestAnimationFrame(() => (t.selectionStart = t.selectionEnd = s + 2));
          }
          if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') apply();
        }}
      />
    </div>
  );
}
