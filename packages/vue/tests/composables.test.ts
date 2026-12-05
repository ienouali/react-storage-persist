import { describe, it, expect, vi, afterEach } from 'vitest';
import { createApp, defineComponent, effectScope, nextTick, ref } from 'vue';
import {
  StoragePersist,
  STORAGE_INJECTION_KEY,
  useStorage,
  useStorageEvent,
  useStorageInstance,
  useStorageState,
} from '../src';
import {
  createStorage,
  getDefaultStorage,
  getStorageBinding,
  resetDefaultStorage,
  type Storage,
  type StorageChangeEvent,
} from '@storage-persist/core';

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
const storages: Storage[] = [];

function memoryStorage() {
  const storage = createStorage({ engine: 'memory' });
  storages.push(storage);
  return storage;
}

function mount<R>(setup: () => R, storage?: Storage) {
  let result!: R;
  const app = createApp(
    defineComponent({
      setup() {
        result = setup();
        return () => null;
      },
    })
  );
  if (storage) app.provide(STORAGE_INJECTION_KEY, storage);
  app.mount(document.createElement('div'));
  return { result, unmount: () => app.unmount() };
}

afterEach(() => {
  storages.splice(0).forEach((storage) => storage.destroy());
  resetDefaultStorage();
});

describe('useStorage', () => {
  it('returns the default, then the stored value', async () => {
    const storage = memoryStorage();
    await storage.set('theme', 'dark');

    const { result: theme } = mount(() => useStorage('theme', 'light'), storage);
    expect(theme.value).toBe('light');

    await flush();
    expect(theme.value).toBe('dark');
  });

  it('saves on assignment and updates other refs on the same key', async () => {
    const storage = memoryStorage();
    const { result } = mount(
      () => ({ a: useStorage('count', 0), b: useStorage('count', 0) }),
      storage
    );
    await flush();

    result.a.value = 5;
    expect(result.b.value).toBe(5);

    await flush();
    expect(await storage.get('count')).toBe(5);
  });

  it('follows changes made directly on the storage', async () => {
    const storage = memoryStorage();
    const { result: name } = mount(() => useStorage<string | null>('name', null), storage);
    await flush();

    await storage.set('name', 'alice');
    expect(name.value).toBe('alice');

    await storage.remove('name');
    expect(name.value).toBeNull();
  });

  it('switches to a new key when a reactive key changes', async () => {
    const storage = memoryStorage();
    await storage.set('draft:a', 'first');
    await storage.set('draft:b', 'second');
    const id = ref('a');

    const { result: draft } = mount(() => useStorage(() => `draft:${id.value}`, ''), storage);
    await flush();
    expect(draft.value).toBe('first');

    id.value = 'b';
    await nextTick();
    await flush();
    expect(draft.value).toBe('second');

    draft.value = 'edited';
    await flush();
    expect(await storage.get('draft:b')).toBe('edited');
    expect(await storage.get('draft:a')).toBe('first');
  });

  it('stops listening after unmount', async () => {
    const storage = memoryStorage();
    const { result: value, unmount } = mount(() => useStorage('key', 'initial'), storage);
    await flush();
    const binding = getStorageBinding(storage, 'key');

    unmount();
    await storage.set('key', 'changed');

    expect(value.value).toBe('initial');
    expect(getStorageBinding(storage, 'key')).not.toBe(binding);
  });

  it('works inside an effectScope with the default storage', async () => {
    await getDefaultStorage().set('scoped', 'yes');
    const scope = effectScope();
    const value = scope.run(() => useStorage('scoped', 'no'))!;

    await flush();
    expect(value.value).toBe('yes');
    scope.stop();
  });
});

describe('useStorageState', () => {
  it('reports loading, then the value', async () => {
    const storage = memoryStorage();
    await storage.set('user', { name: 'alice' });
    const { result } = mount(() => useStorageState('user', null as { name: string } | null), storage);

    expect(result.loading.value).toBe(true);
    await flush();
    expect(result.loading.value).toBe(false);
    expect(result.value.value).toEqual({ name: 'alice' });
  });

  it('set() accepts an updater, remove() clears and refresh() reloads', async () => {
    const storage = memoryStorage();
    const { result } = mount(() => useStorageState('count', 1), storage);
    await flush();

    await result.set((prev) => prev + 1);
    expect(result.value.value).toBe(2);
    expect(await storage.get('count')).toBe(2);

    await result.remove();
    expect(result.value.value).toBe(1);
    expect(await storage.has('count')).toBe(false);

    await storage.set('count', 7, { silent: true });
    expect(result.value.value).toBe(1);
    await result.refresh();
    expect(result.value.value).toBe(7);
  });

  it('rejects and exposes the error when a write fails', async () => {
    const storage = memoryStorage();
    storage.use({
      name: 'reject',
      beforeSet: () => {
        throw new Error('nope');
      },
    });
    const { result } = mount(() => useStorageState('key', ''), storage);
    await flush();

    await expect(result.set('value')).rejects.toThrow('nope');
    expect(result.error.value).toBeInstanceOf(Error);
  });
});

describe('useStorageEvent', () => {
  it('receives events for its key until unmount', async () => {
    const storage = memoryStorage();
    const events: StorageChangeEvent[] = [];
    const { unmount } = mount(() => useStorageEvent('user', (event) => events.push(event)), storage);

    await storage.set('user', 'bob');
    await storage.set('other', 'x');
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ type: 'set', key: 'user', newValue: 'bob' });

    unmount();
    await storage.remove('user');
    expect(events).toHaveLength(1);
  });
});

describe('StoragePersist plugin', () => {
  it('provides one configured storage to every component', async () => {
    let instance: Storage | undefined;
    const app = createApp(
      defineComponent({
        setup() {
          instance = useStorageInstance();
          return () => null;
        },
      })
    );
    app.use(StoragePersist, { engine: 'memory', prefix: 'app_' });
    app.mount(document.createElement('div'));

    expect(instance).toBeDefined();
    expect(instance).not.toBe(getDefaultStorage());

    await instance!.set('key', 'value');
    expect(localStorage.getItem('app_key')).toBeNull();
    app.unmount();
  });

  it('falls back to the default storage without the plugin', () => {
    const { result } = mount(() => useStorageInstance());
    expect(result).toBe(getDefaultStorage());
  });

  it('logs instead of throwing when a ref assignment fails', async () => {
    const storage = memoryStorage();
    storage.use({
      name: 'reject',
      beforeSet: () => {
        throw new Error('nope');
      },
    });
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { result } = mount(() => useStorage('key', ''), storage);
    await flush();

    result.value = 'value';
    await flush();

    expect(errorSpy).toHaveBeenCalled();
  });
});
