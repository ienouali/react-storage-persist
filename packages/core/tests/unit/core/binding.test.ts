import { describe, it, expect, vi, afterEach } from 'vitest';
import { Storage } from '../../../src/core/storage';
import { getStorageBinding } from '../../../src/core/binding';

const storages: Storage[] = [];

function createMemoryStorage() {
  const storage = new Storage({ engine: 'memory' });
  storages.push(storage);
  return storage;
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

afterEach(() => {
  storages.splice(0).forEach((storage) => storage.destroy());
});

// Holds engine writes and removals in a queue, so a test decides when each one finishes.
function holdWrites(storage: Storage) {
  const engine = (storage as any).engine;
  const setItem = engine.setItem.bind(engine);
  const removeItem = engine.removeItem.bind(engine);
  const queue: Array<{ run: () => void; resolve: () => void; reject: (e: unknown) => void }> = [];

  const hold = (run: () => void) =>
    new Promise<void>((resolve, reject) => queue.push({ run, resolve, reject }));
  engine.setItem = (key: string, value: string) => hold(() => setItem(key, value));
  engine.removeItem = (key: string) => hold(() => removeItem(key));

  return {
    get size() {
      return queue.length;
    },
    async release() {
      const next = queue.shift()!;
      next.run();
      next.resolve();
      await flush();
    },
    async fail(error: Error) {
      queue.shift()!.reject(error);
      await flush();
    },
  };
}

describe('own writes that finish after a newer change', () => {
  async function setup() {
    const storage = createMemoryStorage();
    const gate = holdWrites(storage);
    const binding = getStorageBinding<string>(storage, 'draft');
    const unsubscribe = binding.subscribe(() => {});
    await flush();
    return { storage, gate, binding, unsubscribe };
  }

  it('keeps the newer value when an older save finishes', async () => {
    const { storage, gate, binding, unsubscribe } = await setup();

    void binding.set('t');
    void binding.set('to');
    await flush();
    expect(gate.size).toBe(2);

    await gate.release();
    expect(binding.getSnapshot().value).toBe('to');

    await gate.release();
    expect(binding.getSnapshot().value).toBe('to');
    expect(await storage.get('draft')).toBe('to');
    unsubscribe();
  });

  it('builds on the newest value when each key reads the previous one', async () => {
    const { storage, gate, binding, unsubscribe } = await setup();
    const type = (char: string) => void binding.set((binding.getSnapshot().value ?? '') + char);

    type('a');
    type('b');
    await flush();
    await gate.release();
    type('c');
    await flush();
    await gate.release();
    type('d');
    await flush();
    while (gate.size) await gate.release();

    expect(binding.getSnapshot().value).toBe('abcd');
    expect(await storage.get('draft')).toBe('abcd');
    unsubscribe();
  });

  it('stays removed when remove() follows set() quickly', async () => {
    const { storage, gate, binding, unsubscribe } = await setup();

    void binding.set('x');
    void binding.remove();
    await flush();

    await gate.release();
    expect(binding.getSnapshot().hasValue).toBe(false);

    await gate.release();
    expect(binding.getSnapshot().hasValue).toBe(false);
    expect(await storage.has('draft')).toBe(false);
    unsubscribe();
  });

  it('keeps the new value when set() follows remove() quickly', async () => {
    const { storage, gate, binding, unsubscribe } = await setup();
    const seeded = storage.set('draft', 'old');
    await flush();
    await gate.release();
    await seeded;

    void binding.remove();
    void binding.set('new');
    await flush();

    await gate.release();
    expect(binding.getSnapshot()).toMatchObject({ hasValue: true, value: 'new' });

    await gate.release();
    expect(await storage.get('draft')).toBe('new');
    unsubscribe();
  });

  it('still follows a direct storage.set() made while its own save is pending', async () => {
    const { storage, gate, binding, unsubscribe } = await setup();

    void binding.set('mine');
    const direct = storage.set('draft', 'theirs');
    await flush();

    await gate.release();
    await gate.release();
    await direct;

    expect(binding.getSnapshot().value).toBe('theirs');
    expect(await storage.get('draft')).toBe('theirs');
    unsubscribe();
  });
});

describe('getStorageBinding', () => {
  it('returns one shared binding per storage and key', () => {
    const storage = createMemoryStorage();
    const other = createMemoryStorage();

    expect(getStorageBinding(storage, 'a')).toBe(getStorageBinding(storage, 'a'));
    expect(getStorageBinding(storage, 'a')).not.toBe(getStorageBinding(storage, 'b'));
    expect(getStorageBinding(storage, 'a')).not.toBe(getStorageBinding(other, 'a'));
  });

  it('starts idle and loads the stored value on first subscribe', async () => {
    const storage = createMemoryStorage();
    await storage.set('theme', 'dark');
    const binding = getStorageBinding<string>(storage, 'theme');

    expect(binding.getSnapshot()).toMatchObject({ status: 'idle', hasValue: false });

    const unsubscribe = binding.subscribe(() => {});
    expect(binding.getSnapshot().status).toBe('loading');

    await flush();
    expect(binding.getSnapshot()).toMatchObject({ status: 'ready', hasValue: true, value: 'dark' });
    unsubscribe();
  });

  it('reports a missing key as hasValue false and keeps a stored null', async () => {
    const storage = createMemoryStorage();
    await storage.set('empty', null);

    const missing = getStorageBinding(storage, 'missing');
    const empty = getStorageBinding(storage, 'empty');
    const stop = [missing.subscribe(() => {}), empty.subscribe(() => {})];
    await flush();

    expect(missing.getSnapshot()).toMatchObject({ status: 'ready', hasValue: false });
    expect(empty.getSnapshot()).toMatchObject({ status: 'ready', hasValue: true, value: null });
    stop.forEach((fn) => fn());
  });

  it('keeps a write that lands while the first read is still pending', async () => {
    const storage = createMemoryStorage();
    const engine = (storage as any).engine;
    const originalGetItem = engine.getItem.bind(engine);
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    let first = true;
    engine.getItem = async (key: string) => {
      const value = originalGetItem(key);
      if (first) {
        first = false;
        await gate;
      }
      return value;
    };

    const binding = getStorageBinding<string>(storage, 'late');
    const unsubscribe = binding.subscribe(() => {});

    await storage.set('late', 'fresh');
    release();
    await flush();

    expect(binding.getSnapshot()).toMatchObject({ status: 'ready', value: 'fresh' });
    unsubscribe();
  });

  it('updates the snapshot synchronously on set and writes once', async () => {
    const storage = createMemoryStorage();
    const setItem = vi.spyOn((storage as any).engine, 'setItem');
    const binding = getStorageBinding<number>(storage, 'count');
    const listener = vi.fn();
    const unsubscribe = binding.subscribe(listener);
    await flush();

    const pending = binding.set(1);
    expect(binding.getSnapshot()).toMatchObject({ hasValue: true, value: 1 });
    await pending;

    expect(await storage.get('count')).toBe(1);
    expect(setItem).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalled();
    unsubscribe();
  });

  it('follows changes made directly on the storage without writing them back', async () => {
    const storage = createMemoryStorage();
    const binding = getStorageBinding<string>(storage, 'name');
    const unsubscribe = binding.subscribe(() => {});
    await flush();

    const setItem = vi.spyOn((storage as any).engine, 'setItem');
    await storage.set('name', 'alice');
    expect(binding.getSnapshot()).toMatchObject({ hasValue: true, value: 'alice' });

    await storage.remove('name');
    expect(binding.getSnapshot()).toMatchObject({ hasValue: false });
    expect(setItem).toHaveBeenCalledTimes(1);
    unsubscribe();
  });

  it('remove() clears the value', async () => {
    const storage = createMemoryStorage();
    await storage.set('token', 'abc');
    const binding = getStorageBinding<string>(storage, 'token');
    const unsubscribe = binding.subscribe(() => {});
    await flush();

    await binding.remove();

    expect(binding.getSnapshot()).toMatchObject({ hasValue: false, value: undefined });
    expect(await storage.has('token')).toBe(false);
    unsubscribe();
  });

  it('stops listening and is dropped from the cache after the last unsubscribe', async () => {
    const storage = createMemoryStorage();
    const binding = getStorageBinding<string>(storage, 'key');
    const listener = vi.fn();
    const unsubscribe = binding.subscribe(listener);
    await flush();
    unsubscribe();
    listener.mockClear();

    await storage.set('key', 'value');

    expect(listener).not.toHaveBeenCalled();
    expect(getStorageBinding(storage, 'key')).not.toBe(binding);
  });

  it('stores the error and rethrows when a write fails', async () => {
    const storage = createMemoryStorage();
    storage.use({
      name: 'reject',
      beforeSet: () => {
        throw new Error('nope');
      },
    });
    const binding = getStorageBinding<string>(storage, 'key');
    const unsubscribe = binding.subscribe(() => {});
    await flush();

    await expect(binding.set('value')).rejects.toThrow('nope');
    expect(binding.getSnapshot().error).toBeInstanceOf(Error);
    unsubscribe();
  });

  it('drops the error of an older write once a newer one replaced it', async () => {
    const storage = createMemoryStorage();
    const gate = holdWrites(storage);
    const binding = getStorageBinding<string>(storage, 'key');
    const unsubscribe = binding.subscribe(() => {});
    await flush();

    const first = binding.set('a').catch((error) => error);
    const second = binding.set('ab');
    await flush();
    await gate.fail(new Error('disk full'));
    await gate.release();

    expect(await first).toBeInstanceOf(Error);
    await second;
    expect(binding.getSnapshot()).toMatchObject({ value: 'ab', error: null });
    unsubscribe();
  });

  it('refresh() reloads the value', async () => {
    const storage = createMemoryStorage();
    const binding = getStorageBinding<string>(storage, 'key');
    const unsubscribe = binding.subscribe(() => {});
    await flush();

    await storage.set('key', 'silent', { silent: true });
    expect(binding.getSnapshot().hasValue).toBe(false);

    await binding.refresh();
    expect(binding.getSnapshot()).toMatchObject({ status: 'ready', value: 'silent' });
    unsubscribe();
  });
});
