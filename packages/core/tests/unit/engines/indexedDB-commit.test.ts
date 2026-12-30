import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { IDBFactory } from 'fake-indexeddb';
import { IndexedDBEngine } from '../../../src/engines/indexedDB';
import { Storage } from '../../../src/core/storage';

// Makes the next readwrite transaction abort right after its request succeeded,
// as a browser does when the quota is exceeded at commit time.
async function abortNextWrite(engine: IndexedDBEngine) {
  const db: IDBDatabase = await (engine as any).getDB();
  const transaction = db.transaction.bind(db);

  db.transaction = ((names: string | string[], mode?: IDBTransactionMode) => {
    const tx = transaction(names, mode);
    if (mode !== 'readwrite') return tx;
    db.transaction = transaction;

    const objectStore = tx.objectStore.bind(tx);
    tx.objectStore = (name: string) => {
      const store = objectStore(name);
      for (const method of ['put', 'delete'] as const) {
        const original = (store[method] as (...args: any[]) => IDBRequest).bind(store);
        (store as any)[method] = (...args: any[]) => {
          const request = original(...args);
          request.addEventListener('success', () => tx.abort());
          return request;
        };
      }
      return store;
    };
    return tx;
  }) as IDBDatabase['transaction'];
}

describe('IndexedDB writes are only reported once committed', () => {
  let engine: IndexedDBEngine;

  beforeEach(() => {
    global.indexedDB = new IDBFactory();
    engine = new IndexedDBEngine();
  });

  afterEach(async () => {
    await engine.close();
  });

  it('setItem rejects when the transaction aborts after the request succeeded', async () => {
    await abortNextWrite(engine);

    await expect(engine.setItem('key', 'value')).rejects.toThrow();
    expect(await engine.getItem('key')).toBeNull();
  });

  it('removeItem rejects when the transaction aborts', async () => {
    await engine.setItem('key', 'value');
    await abortNextWrite(engine);

    await expect(engine.removeItem('key')).rejects.toThrow();
    expect(await engine.getItem('key')).toBe('value');
  });

  it('setMany rejects when the transaction aborts', async () => {
    await abortNextWrite(engine);

    await expect(engine.setMany(new Map([['a', '1']]))).rejects.toBeDefined();
    expect(await engine.getItem('a')).toBeNull();
  });

  it('a committed write is readable by a new connection right away', async () => {
    await engine.setItem('key', 'value');

    const other = new IndexedDBEngine();
    expect(await other.getItem('key')).toBe('value');
    await other.close();
  });
});

describe('Storage on IndexedDB', () => {
  beforeEach(() => {
    global.indexedDB = new IDBFactory();
  });

  it('does not report a write as saved when it was not committed', async () => {
    const storage = new Storage({ engine: 'indexedDB', prefix: 'commit_' });
    const listener = vi.fn();
    storage.subscribe('key', listener);
    await abortNextWrite((storage as any).engine);

    await expect(storage.set('key', 'value')).rejects.toThrow();
    expect(listener).not.toHaveBeenCalledWith(expect.objectContaining({ type: 'set' }));
    expect(await storage.get('key')).toBeNull();
    storage.destroy();
  });
});
