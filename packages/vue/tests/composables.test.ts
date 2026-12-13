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
    const { result } = mount(
      () => useStorageState('user', null as { name: string } | null),
      storage
    );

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
    const { unmount } = mount(
      () => useStorageEvent('user', (event) => events.push(event)),
      storage
    );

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

describe('changes inside objects and arrays (deep, the default)', () => {
  type Todo = { title: string; done: boolean };
  type Board = { name: string; todos: Todo[] };
  const board = (): Board => ({ name: 'Week', todos: [{ title: 'Gym', done: false }] });

  it('saves a nested change and updates other refs on the same key', async () => {
    const storage = memoryStorage();
    await storage.set('board', board());
    const { result } = mount(
      () => ({ a: useStorage<Board>('board', board()), b: useStorage<Board>('board', board()) }),
      storage
    );
    await flush();

    result.a.value.todos[0].done = true;
    result.a.value.todos.push({ title: 'Read', done: false });
    await flush();

    expect(await storage.get('board')).toEqual({
      name: 'Week',
      todos: [
        { title: 'Gym', done: true },
        { title: 'Read', done: false },
      ],
    });
    expect(result.b.value.todos).toHaveLength(2);
    expect(result.b.value.todos[0].done).toBe(true);
  });

  it('writes once for several changes in the same tick', async () => {
    const storage = memoryStorage();
    const { result } = mount(() => useStorage<Board>('board', board()), storage);
    await flush();
    const setSpy = vi.spyOn(storage, 'set');

    result.value.name = 'Next week';
    result.value.todos[0].done = true;
    result.value.todos.push({ title: 'Read', done: false });
    await flush();

    expect(setSpy).toHaveBeenCalledTimes(1);
    expect((await storage.get<Board>('board'))!.todos).toHaveLength(2);
  });

  it('never changes the shared stored object in place', async () => {
    const storage = memoryStorage();
    await storage.set('board', board());
    const { result } = mount(() => useStorage<Board>('board', board()), storage);
    await flush();
    const binding = getStorageBinding<Board>(storage, 'board');
    const before = binding.getSnapshot().value;

    result.value.todos[0].done = true;

    // Not saved yet, and the cached snapshot other components read is untouched.
    expect(before!.todos[0].done).toBe(false);
    expect(binding.getSnapshot().value!.todos[0].done).toBe(false);
    await flush();
    expect(binding.getSnapshot().value!.todos[0].done).toBe(true);
    expect(before!.todos[0].done).toBe(false);
  });

  it('saves the change to the old key when the key changes in the same tick', async () => {
    const storage = memoryStorage();
    await storage.set('board:a', { name: 'A', todos: [] });
    await storage.set('board:b', { name: 'B', todos: [] });
    const id = ref('a');
    const { result } = mount(() => useStorage<Board>(() => `board:${id.value}`, board()), storage);
    await flush();

    result.value.name = 'A edited';
    id.value = 'b';
    await nextTick();
    await flush();

    expect((await storage.get<Board>('board:a'))!.name).toBe('A edited');
    expect((await storage.get<Board>('board:b'))!.name).toBe('B');
    expect(result.value.name).toBe('B');
  });

  it('takes changes made elsewhere, as a fresh copy', async () => {
    const storage = memoryStorage();
    const { result } = mount(() => useStorage<Board>('board', board()), storage);
    await flush();

    const incoming = { name: 'From another tab', todos: [] };
    await storage.set('board', incoming);
    expect(result.value.name).toBe('From another tab');

    result.value.name = 'Changed here';
    expect(incoming.name).toBe('From another tab');
  });

  it('copies Date, Map and Set values', async () => {
    const storage = memoryStorage();
    const value = { at: new Date(0), tags: new Set(['a']), counts: new Map([['x', 1]]) };
    const { result } = mount(() => useStorage('misc', value), storage);
    await flush();

    result.value.tags.add('b');
    result.value.counts.set('x', 2);
    await flush();

    const binding = getStorageBinding<typeof value>(storage, 'misc');
    expect([...binding.getSnapshot().value!.tags]).toEqual(['a', 'b']);
    expect(binding.getSnapshot().value!.counts.get('x')).toBe(2);
    expect(binding.getSnapshot().value!.at).toBeInstanceOf(Date);
    expect([...value.tags]).toEqual(['a']); // the default is never changed
  });

  it('with deep: false, only assignment saves', async () => {
    const storage = memoryStorage();
    await storage.set('board', board());
    const { result } = mount(() => useStorage<Board>('board', board(), { deep: false }), storage);
    await flush();
    const setSpy = vi.spyOn(storage, 'set');

    result.value.todos[0].done = true;
    await flush();
    expect(setSpy).not.toHaveBeenCalled();

    result.value = { ...result.value, name: 'Replaced' };
    await flush();
    expect(setSpy).toHaveBeenCalledTimes(1);
  });

  it('useStorageState: set() with an updater sees unsaved changes and gets a copy', async () => {
    const storage = memoryStorage();
    const { result } = mount(() => useStorageState<Board>('board', board()), storage);
    await flush();
    const binding = getStorageBinding<Board>(storage, 'board');

    result.value.value.name = 'Edited';
    await result.set((prev) => {
      prev.todos.push({ title: 'Read', done: false });
      return prev;
    });

    const saved = await storage.get<Board>('board');
    expect(saved!.name).toBe('Edited');
    expect(saved!.todos).toHaveLength(2);
    expect(result.value.value.todos).toHaveLength(2);
    expect(binding.getSnapshot().value).not.toBe(result.value.value);
  });

  it('useStorageState: the value supports nested changes too', async () => {
    const storage = memoryStorage();
    const { result } = mount(() => useStorageState<Board>('board', board()), storage);
    await flush();

    result.value.value.todos[0].title = 'Gym · Upper A';
    await flush();

    expect((await storage.get<Board>('board'))!.todos[0].title).toBe('Gym · Upper A');
  });
});
