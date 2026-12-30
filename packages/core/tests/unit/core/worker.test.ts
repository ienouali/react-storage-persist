import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { IDBFactory } from 'fake-indexeddb';

// A service worker or web worker: indexedDB and timers exist, window does not.
function actLikeWorker() {
  vi.stubGlobal('window', undefined);
  vi.stubGlobal('WorkerGlobalScope', function WorkerGlobalScope() {});
}

// Server rendering: neither window nor indexedDB.
function actLikeServer() {
  vi.stubGlobal('window', undefined);
  vi.stubGlobal('indexedDB', undefined);
}

async function freshStorage() {
  vi.resetModules();
  return (await import('../../../src/core/storage')).Storage;
}

describe('in a worker', () => {
  beforeEach(() => {
    globalThis.indexedDB = new IDBFactory();
    actLikeWorker();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('IndexedDB is available', async () => {
    const { IndexedDBEngine } = await import('../../../src/engines/indexedDB');
    expect(new IndexedDBEngine().isAvailable()).toBe(true);
  });

  it('uses IndexedDB and keeps the data', async () => {
    const Storage = await freshStorage();
    const storage = new Storage({ engine: 'indexedDB', prefix: 'worker_' });

    expect((storage as any).engine.name).toBe('indexedDB');
    await storage.set('user', { name: 'ada' });
    expect(await storage.get('user')).toEqual({ name: 'ada' });
    storage.destroy();
  });

  it('works with a ttl and can be destroyed', async () => {
    const Storage = await freshStorage();
    let storage: InstanceType<typeof Storage> | undefined;

    expect(() => {
      storage = new Storage({ engine: 'indexedDB', ttl: 60 });
    }).not.toThrow();
    expect(() => storage!.destroy()).not.toThrow();
  });

  it('tells other instances about writes', async () => {
    const Storage = await freshStorage();
    const a = new Storage({ engine: 'indexedDB', prefix: 'worker_sync_' });
    const b = new Storage({ engine: 'indexedDB', prefix: 'worker_sync_' });
    const listener = vi.fn();
    b.subscribe('user', listener);

    await a.set('user', 'bob');
    await vi.waitFor(() =>
      expect(listener).toHaveBeenCalledWith(expect.objectContaining({ newValue: 'bob' }))
    );
    a.destroy();
    b.destroy();
  });

  it('warns once when IndexedDB is missing and memory is used instead', async () => {
    vi.stubGlobal('indexedDB', undefined);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const Storage = await freshStorage();

    new Storage({ engine: 'indexedDB' }).destroy();
    new Storage({ engine: 'indexedDB' }).destroy();

    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0]?.[0])).toContain('indexedDB');
  });
});

describe('falling back to memory', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('warns once in the browser when the chosen engine is missing', async () => {
    vi.stubGlobal('indexedDB', undefined);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const Storage = await freshStorage();

    new Storage({ engine: 'indexedDB' }).destroy();
    new Storage({ engine: 'indexedDB' }).destroy();

    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('does not warn when memory was chosen', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const Storage = await freshStorage();

    new Storage({ engine: 'memory' }).destroy();
    new Storage({ engine: 'memory', fallback: 'memory' }).destroy();

    expect(warn).not.toHaveBeenCalled();
  });

  it('does not warn or crash during server rendering, even with a ttl', async () => {
    actLikeServer();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const Storage = await freshStorage();

    const storage = new Storage({ ttl: 60 });
    expect((storage as any).engine.name).toBe('memory');
    await storage.set('a', 1);
    expect(await storage.get('a')).toBe(1);
    storage.destroy();

    expect(warn).not.toHaveBeenCalled();
  });
});
