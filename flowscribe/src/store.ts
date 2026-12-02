import { create } from 'zustand';
import type { Backend } from './storage/backend';
import { emptyCatalog, newProcess, slugify, type Catalog, type Process, type VariantKey } from './model/types';
import { ParseError, parseCatalog, parseProcess, serializeCatalog, serializeProcess } from './model/yaml';

export const CATALOG_FILE = 'catalog.yaml';
const HISTORY_LIMIT = 100;

export type View = VariantKey | 'compare' | 'yaml';

export interface Doc {
  /** stable key in the store, independent of the process id */
  key: string;
  /** file the process was loaded from or last saved to */
  fileName?: string;
  process: Process;
  /** text last read or written, to tell whether there are unsaved changes */
  savedText?: string;
  past: Process[];
  future: Process[];
  lastEditTag?: string;
  lastEditAt?: number;
}

export interface LoadIssue {
  file: string;
  message: string;
  details: string[];
}

interface State {
  backend?: Backend;
  docs: Doc[];
  catalog: Catalog;
  catalogSavedText?: string;
  loadIssues: LoadIssue[];
  activeKey?: string;
  screen: 'process' | 'catalog';
  view: View;
  selectedStepId?: string;
  toast?: { text: string; kind: 'ok' | 'error' };

  openWorkspace(backend: Backend, seed?: { processes: Process[]; catalog: Catalog }): Promise<void>;
  reload(): Promise<void>;
  closeWorkspace(): void;
  select(key: string | undefined): void;
  setScreen(s: State['screen']): void;
  setView(v: View): void;
  selectStep(id: string | undefined): void;
  /** applies a change to the active process; edits with the same tag within a second merge into one undo step */
  edit(fn: (p: Process) => void, tag?: string): void;
  editCatalog(fn: (c: Catalog) => void): void;
  replaceProcess(p: Process): void;
  undo(): void;
  redo(): void;
  createProcess(name: string): void;
  importProcess(p: Process, fileName?: string): void;
  deleteProcess(key: string): Promise<void>;
  save(key?: string): Promise<void>;
  saveAll(): Promise<void>;
  notify(text: string, kind?: 'ok' | 'error'): void;
}

let keySeq = 0;
const newKey = () => `doc${++keySeq}`;

export const fileNameFor = (p: Process) => `${p.id}.yaml`;
export const isDirty = (d: Doc) => d.savedText !== serializeProcess(d.process);
export const catalogDirty = (s: Pick<State, 'catalog' | 'catalogSavedText'>) => s.catalogSavedText !== serializeCatalog(s.catalog);

export const useStore = create<State>((set, get) => {
  const patchActive = (fn: (d: Doc) => Doc) =>
    set((s) => ({ docs: s.docs.map((d) => (d.key === s.activeKey ? fn(d) : d)) }));

  return {
    docs: [],
    catalog: emptyCatalog(),
    loadIssues: [],
    screen: 'process',
    view: 'as_is',

    async openWorkspace(backend, seed) {
      if (seed) {
        const existing = await backend.list();
        for (const p of seed.processes) if (!existing.includes(fileNameFor(p))) await backend.write(fileNameFor(p), serializeProcess(p));
        if (!existing.includes(CATALOG_FILE)) await backend.write(CATALOG_FILE, serializeCatalog(seed.catalog));
      }
      set({ backend });
      await get().reload();
    },

    async reload() {
      const backend = get().backend;
      if (!backend) return;
      const files = await backend.list();
      const docs: Doc[] = [];
      const loadIssues: LoadIssue[] = [];
      let catalog = emptyCatalog();
      let catalogSavedText: string | undefined;
      for (const file of files) {
        const text = await backend.read(file);
        try {
          if (file === CATALOG_FILE) {
            catalog = parseCatalog(text);
            catalogSavedText = serializeCatalog(catalog);
          } else {
            const process = parseProcess(text);
            // savedText is the normalised form, so formatting differences do not count as changes
            docs.push({ key: newKey(), fileName: file, process, savedText: serializeProcess(process), past: [], future: [] });
          }
        } catch (e) {
          const err = e as ParseError;
          loadIssues.push({ file, message: err.message, details: err.details ?? [] });
        }
      }
      docs.sort((a, b) => a.process.name.localeCompare(b.process.name));
      set({ docs, catalog, catalogSavedText, loadIssues, activeKey: docs[0]?.key, selectedStepId: undefined, view: 'as_is', screen: 'process' });
    },

    closeWorkspace() {
      set({ backend: undefined, docs: [], catalog: emptyCatalog(), catalogSavedText: undefined, loadIssues: [], activeKey: undefined });
    },

    select(key) {
      const d = get().docs.find((x) => x.key === key);
      const view = get().view;
      set({
        activeKey: key,
        screen: 'process',
        selectedStepId: undefined,
        view: view === 'to_be' && !d?.process.variants.to_be ? 'as_is' : view,
      });
    },
    setScreen: (screen) => set({ screen }),
    setView: (view) => set({ view, selectedStepId: undefined }),
    selectStep: (selectedStepId) => set({ selectedStepId }),

    edit(fn, tag) {
      patchActive((d) => {
        const next = structuredClone(d.process);
        fn(next);
        const now = Date.now();
        const merge = tag && d.lastEditTag === tag && now - (d.lastEditAt ?? 0) < 1000;
        return {
          ...d,
          process: next,
          past: merge ? d.past : [...d.past, d.process].slice(-HISTORY_LIMIT),
          future: [],
          lastEditTag: tag,
          lastEditAt: now,
        };
      });
    },

    editCatalog(fn) {
      const c = structuredClone(get().catalog);
      fn(c);
      set({ catalog: c });
    },

    replaceProcess(p) {
      get().edit((draft) => {
        for (const k of Object.keys(draft)) delete draft[k];
        Object.assign(draft, structuredClone(p));
      });
    },

    undo() {
      patchActive((d) => {
        const prev = d.past[d.past.length - 1];
        if (!prev) return d;
        return { ...d, process: prev, past: d.past.slice(0, -1), future: [d.process, ...d.future], lastEditTag: undefined };
      });
    },
    redo() {
      patchActive((d) => {
        const [next, ...rest] = d.future;
        if (!next) return d;
        return { ...d, process: next, past: [...d.past, d.process], future: rest, lastEditTag: undefined };
      });
    },

    createProcess(name) {
      const used = new Set(get().docs.map((d) => d.process.id));
      let id = slugify(name);
      for (let i = 2; used.has(id); i++) id = `${slugify(name)}-${i}`;
      const doc: Doc = { key: newKey(), process: newProcess(name, id), past: [], future: [] };
      set((s) => ({ docs: [...s.docs, doc], activeKey: doc.key, screen: 'process', view: 'as_is', selectedStepId: undefined }));
    },

    importProcess(p) {
      const existing = get().docs.find((d) => d.process.id === p.id);
      if (existing) {
        set({ activeKey: existing.key });
        get().replaceProcess(p);
        return;
      }
      const doc: Doc = { key: newKey(), process: p, past: [], future: [] };
      set((s) => ({ docs: [...s.docs, doc], activeKey: doc.key, screen: 'process', view: 'as_is' }));
    },

    async deleteProcess(key) {
      const { backend, docs } = get();
      const d = docs.find((x) => x.key === key);
      if (!d) return;
      if (backend && d.fileName) await backend.remove(d.fileName);
      const rest = docs.filter((x) => x.key !== key);
      set({ docs: rest, activeKey: rest[0]?.key, selectedStepId: undefined });
    },

    async save(key) {
      const { backend, docs } = get();
      const d = docs.find((x) => x.key === (key ?? get().activeKey));
      if (!backend || !d) return;
      const clash = docs.find((x) => x !== d && x.process.id === d.process.id);
      if (clash) throw new Error(`Die Prozess-ID "${d.process.id}" wird schon von "${clash.process.name}" verwendet`);
      const text = serializeProcess(d.process);
      const file = fileNameFor(d.process);
      await backend.write(file, text);
      if (d.fileName && d.fileName !== file) await backend.remove(d.fileName);
      set((s) => ({ docs: s.docs.map((x) => (x.key === d.key ? { ...x, fileName: file, savedText: text } : x)) }));
    },

    async saveAll() {
      const { backend } = get();
      if (!backend) return;
      for (const d of get().docs) if (isDirty(d)) await get().save(d.key);
      if (catalogDirty(get())) {
        const text = serializeCatalog(get().catalog);
        await backend.write(CATALOG_FILE, text);
        set({ catalogSavedText: text });
      }
    },

    notify(text, kind = 'ok') {
      set({ toast: { text, kind } });
      setTimeout(() => get().toast?.text === text && set({ toast: undefined }), 3500);
    },
  };
});

export const useActiveDoc = () => useStore((s) => s.docs.find((d) => d.key === s.activeKey));
