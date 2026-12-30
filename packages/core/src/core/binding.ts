import type { Storage } from './storage';
import type { StorageChangeEvent, StorageOptions } from '../types';

export type BindingStatus = 'idle' | 'loading' | 'ready' | 'error';

export interface BindingSnapshot<T> {
  status: BindingStatus;
  hasValue: boolean;
  value: T | undefined;
  error: unknown;
}

export interface StorageBinding<T> {
  readonly key: string;
  getSnapshot: () => BindingSnapshot<T>;
  subscribe: (listener: () => void) => () => void;
  set: (value: T, options?: StorageOptions) => Promise<void>;
  remove: () => Promise<void>;
  refresh: () => Promise<void>;
}

const NOT_FOUND = Symbol('not-found');

interface Write {
  removed: boolean;
  value: unknown;
}

const bindingsByStorage = new WeakMap<Storage, Map<string, StorageBinding<any>>>();

/**
 * Returns the binding for `key` on `storage`, shared by everyone who asks for the same pair.
 * Framework adapters read from it instead of talking to the storage directly.
 */
export function getStorageBinding<T = any>(storage: Storage, key: string): StorageBinding<T> {
  let bindings = bindingsByStorage.get(storage);
  if (!bindings) {
    bindings = new Map();
    bindingsByStorage.set(storage, bindings);
  }

  let binding = bindings.get(key) as StorageBinding<T> | undefined;
  if (!binding) {
    binding = createBinding<T>(storage, key, bindings);
    bindings.set(key, binding);
  }
  return binding;
}

function createBinding<T>(
  storage: Storage,
  key: string,
  bindings: Map<string, StorageBinding<any>>
): StorageBinding<T> {
  let snapshot: BindingSnapshot<T> = {
    status: 'idle',
    hasValue: false,
    value: undefined,
    error: null,
  };
  const listeners = new Set<() => void>();
  let detach: (() => void) | null = null;
  // Bumped on every change, so a read that started earlier can tell it is stale.
  let version = 0;

  const update = (patch: Partial<BindingSnapshot<T>>) => {
    const next = { ...snapshot, ...patch };
    if (
      next.status === snapshot.status &&
      next.hasValue === snapshot.hasValue &&
      Object.is(next.value, snapshot.value) &&
      Object.is(next.error, snapshot.error)
    ) {
      return;
    }
    snapshot = next;
    listeners.forEach((listener) => listener());
  };

  // This binding's writes that are still being saved, oldest first. When one finishes,
  // storage emits its value; if a newer local change exists by then, that event is stale.
  const inFlight: Write[] = [];

  const track = (write: Write) => {
    inFlight.push(write);
    return () => {
      const index = inFlight.indexOf(write);
      if (index !== -1) inFlight.splice(index, 1);
    };
  };

  const isStaleEcho = (event: StorageChangeEvent) => {
    const latest = inFlight[inFlight.length - 1];
    return inFlight.some(
      (write) =>
        write !== latest &&
        (event.type === 'remove'
          ? write.removed
          : !write.removed && Object.is(write.value, event.newValue))
    );
  };

  const handleEvent = (event: StorageChangeEvent) => {
    if ((event.type === 'set' || event.type === 'remove') && isStaleEcho(event)) return;

    if (event.type === 'set') {
      version++;
      update({ status: 'ready', hasValue: true, value: event.newValue as T, error: null });
    } else if (event.type === 'remove') {
      version++;
      update({ status: 'ready', hasValue: false, value: undefined, error: null });
    }
  };

  const load = async () => {
    const startedAt = version;
    if (snapshot.status === 'idle' || snapshot.status === 'error') {
      update({ status: 'loading', error: null });
    }

    try {
      const result = await storage.get<T | typeof NOT_FOUND>(key, NOT_FOUND);
      if (version !== startedAt) {
        if (snapshot.status === 'loading') update({ status: 'ready' });
        return;
      }
      update({
        status: 'ready',
        hasValue: result !== NOT_FOUND,
        value: result === NOT_FOUND ? undefined : (result as T),
        error: null,
      });
    } catch (error) {
      if (version === startedAt) update({ status: 'error', error });
    }
  };

  const binding: StorageBinding<T> = {
    key,

    getSnapshot: () => snapshot,

    subscribe: (listener) => {
      listeners.add(listener);

      if (listeners.size === 1) {
        detach = storage.subscribe(key, handleEvent);
        if (!bindings.has(key)) bindings.set(key, binding);
        void load();
      }

      return () => {
        listeners.delete(listener);
        if (listeners.size > 0) return;

        detach?.();
        detach = null;
        if (bindings.get(key) === binding) bindings.delete(key);
      };
    },

    set: async (value, options) => {
      version++;
      update({ status: 'ready', hasValue: true, value, error: null });
      const done = track({ removed: false, value });
      try {
        await storage.set(key, value, options);
      } catch (error) {
        update({ error });
        throw error;
      } finally {
        done();
      }
    },

    remove: async () => {
      version++;
      update({ status: 'ready', hasValue: false, value: undefined, error: null });
      const done = track({ removed: true, value: undefined });
      try {
        await storage.remove(key);
      } finally {
        done();
      }
    },

    refresh: async () => {
      update({ status: 'loading', error: null });
      await load();
    },
  };

  return binding;
}
