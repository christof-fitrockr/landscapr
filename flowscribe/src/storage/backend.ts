import { del, get, set } from 'idb-keyval';

/** Where YAML files are read from and written to. */
export interface Backend {
  kind: 'folder' | 'browser';
  name: string;
  list(): Promise<string[]>;
  read(file: string): Promise<string>;
  write(file: string, text: string): Promise<void>;
  remove(file: string): Promise<void>;
}

/* --------------------------------------------- local folder (Chrome/Edge) */

type PermissionMode = { mode: 'readwrite' };
interface FsDirHandle extends FileSystemDirectoryHandle {
  queryPermission(opts: PermissionMode): Promise<PermissionState>;
  requestPermission(opts: PermissionMode): Promise<PermissionState>;
}
declare global {
  interface Window {
    showDirectoryPicker?: (opts?: { mode?: 'read' | 'readwrite'; id?: string }) => Promise<FileSystemDirectoryHandle>;
  }
}

export const folderSupported = () => typeof window !== 'undefined' && !!window.showDirectoryPicker;

const HANDLE_KEY = 'flowscribe:lastFolder';

class FolderBackend implements Backend {
  kind = 'folder' as const;
  constructor(private dir: FsDirHandle) {}
  get name() {
    return this.dir.name;
  }
  async list() {
    const files: string[] = [];
    for await (const h of this.dir.values()) if (h.kind === 'file' && /\.ya?ml$/i.test(h.name)) files.push(h.name);
    return files.sort();
  }
  async read(file: string) {
    const fh = await this.dir.getFileHandle(file);
    return (await fh.getFile()).text();
  }
  async write(file: string, text: string) {
    const fh = await this.dir.getFileHandle(file, { create: true });
    const w = await fh.createWritable();
    await w.write(text);
    await w.close();
  }
  async remove(file: string) {
    await this.dir.removeEntry(file);
  }
}

export async function pickFolder(): Promise<Backend> {
  const dir = (await window.showDirectoryPicker!({ mode: 'readwrite', id: 'flowscribe' })) as unknown as FsDirHandle;
  await set(HANDLE_KEY, dir);
  return new FolderBackend(dir);
}

/** name of the last folder, if the browser kept its handle */
export async function lastFolderName(): Promise<string | undefined> {
  try {
    const dir = (await get(HANDLE_KEY)) as FsDirHandle | undefined;
    return dir?.name;
  } catch {
    return undefined;
  }
}

/** reopens the last folder; must run in a click handler because the browser asks again */
export async function reopenLastFolder(): Promise<Backend | undefined> {
  const dir = (await get(HANDLE_KEY)) as FsDirHandle | undefined;
  if (!dir) return undefined;
  let state = await dir.queryPermission({ mode: 'readwrite' });
  if (state !== 'granted') state = await dir.requestPermission({ mode: 'readwrite' });
  if (state !== 'granted') return undefined;
  return new FolderBackend(dir);
}

export const forgetLastFolder = () => del(HANDLE_KEY);

/* --------------------------------------- browser storage (all browsers) */

const PREFIX = 'flowscribe:file:';

export class BrowserBackend implements Backend {
  kind = 'browser' as const;
  name = 'Browser-Speicher';
  async list() {
    return Object.keys(localStorage)
      .filter((k) => k.startsWith(PREFIX))
      .map((k) => k.slice(PREFIX.length))
      .sort();
  }
  async read(file: string) {
    return localStorage.getItem(PREFIX + file) ?? '';
  }
  async write(file: string, text: string) {
    localStorage.setItem(PREFIX + file, text);
  }
  async remove(file: string) {
    localStorage.removeItem(PREFIX + file);
  }
}

/* --------------------------------------------------------------- helpers */

export function downloadText(fileName: string, text: string, type = 'text/yaml') {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
