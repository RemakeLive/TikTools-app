import { readRules, rulesId, rulesSchema, type HostedRules } from '../hosted-rules.ts';

const databaseName = 'tiktools-web-automations';
const table = 'workspaces';
const timeoutMs = 1500;
const abandonedAfterMs = 24 * 60 * 60 * 1000;

function openDatabase(): Promise<IDBDatabase | undefined> {
  return new Promise(resolve => {
    let expired = false;
    function fail() {
      expired = true;
      clearTimeout(timer);
      resolve(undefined);
    }
    const timer = setTimeout(fail, timeoutMs);
    try {
      const request = indexedDB.open(databaseName, 1);
      request.onerror = request.onblocked = fail;
      request.onupgradeneeded = () => {
        const rows = request.result.createObjectStore(table, { keyPath: 'session' });
        rows.createIndex('revision', ['session', 'revision'], { unique: true });
        rows.createIndex('expires', 'expires');
      };
      request.onsuccess = () => {
        clearTimeout(timer);
        const db = request.result;
        if (expired) return db.close();
        db.onversionchange = () => db.close();
        resolve(db);
      };
    } catch {
      fail();
    }
  });
}

// The cache is optional. Blocked storage, quota errors and aborted transactions
// should never change whether a cloud write has succeeded.
function transact(db: IDBDatabase, mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest): Promise<unknown> {
  return new Promise(resolve => {
    let tx: IDBTransaction | undefined;
    function fail() {
      clearTimeout(timer);
      resolve(undefined);
    }
    const timer = setTimeout(() => {
      try { tx?.abort(); } catch { /* Already completed. */ }
      fail();
    }, timeoutMs);
    try {
      tx = db.transaction(table, mode);
      tx.onabort = fail;
      const request = run(tx.objectStore(table));
      tx.oncomplete = () => {
        clearTimeout(timer);
        resolve(request.result);
      };
    } catch {
      fail();
    }
  });
}

/** One atomic copy of the latest cloud-confirmed workspace per signed-in tab.
 * The random scope is never restored from browser storage on a later login. */
export function browserRecords() {
  const session = globalThis.crypto?.randomUUID?.();
  let opening: Promise<IDBDatabase | undefined> | undefined;
  let latest = -1;
  let closed = false;

  function validated(revision: number, workspace: unknown) {
    return readRules({ id: rulesId, revision, document: { schema: rulesSchema, workspace } });
  }

  async function replace(revision: number, workspace: HostedRules): Promise<void> {
    if (!session || closed || !Number.isSafeInteger(revision) || revision < 0 || revision < latest) return;
    latest = revision;
    let copy: HostedRules;
    try {
      // Vue proxies cannot be stored directly. Restrict the copy to portable fields.
      copy = JSON.parse(JSON.stringify(validated(revision, workspace)));
    } catch {
      return;
    }
    const db = await (opening ??= openDatabase());
    if (!db || closed || latest !== revision) return;
    await transact(db, 'readwrite', rows => {
      // A crash or tab eviction can skip close(). Reclaim those sessions too.
      const expired = rows.index('expires').getAllKeys(IDBKeyRange.upperBound(Date.now()));
      expired.onsuccess = () => {
        for (const key of expired.result) rows.delete(key);
      };
      return rows.put({ session, revision, workspace: copy, expires: Date.now() + abandonedAfterMs });
    });
  }

  async function read(revision: number): Promise<HostedRules | undefined> {
    if (!session || closed || revision !== latest) return;
    const db = await opening;
    if (!db || closed || revision !== latest) return;
    const row = await transact(db, 'readonly', rows => rows.index('revision').get([session, revision]));
    if (closed || revision !== latest || !row || typeof row !== 'object' || !('workspace' in row)
      || !('expires' in row) || typeof row.expires !== 'number' || row.expires <= Date.now()) return;
    try {
      return validated(revision, row.workspace);
    } catch {
      return;
    }
  }

  function close(): void {
    if (closed || !session) return;
    closed = true;
    window.removeEventListener('pagehide', onPageHide);
    void opening?.then(db => {
      if (!db) return;
      void transact(db, 'readwrite', rows => rows.delete(session));
      db.close();
    });
  }

  function onPageHide(event: PageTransitionEvent): void {
    if (!event.persisted) close();
  }
  if (session) window.addEventListener('pagehide', onPageHide);

  return { replace, read, close };
}
