import { computed, ref, toRaw, watch, type Ref, type ShallowRef } from 'vue';
import type { BindingSnapshot, StorageBinding, StorageOptions } from '@storage-persist/core';
import { readValue } from './useBinding';

export interface UseStorageOptions extends StorageOptions {
  /**
   * Save changes made inside objects and arrays, such as `user.value.name = 'Ada'`
   * or `v-model="user.name"`. Defaults to `true`.
   *
   * With `false`, only assigning `.value` saves, and the value is the shared stored
   * object: don't change it in place. Use it for very large values you only replace.
   */
  deep?: boolean;
}

export function splitOptions(options?: UseStorageOptions) {
  const { deep = true, ...storageOptions } = options ?? {};
  return { deep, storageOptions };
}

/**
 * Deep copy that also unwraps Vue proxies. Plain objects, arrays, Date, Map and Set
 * are copied; anything else (class instances, functions) is kept as is.
 */
export function clone<T>(value: T): T {
  const raw = toRaw(value) as unknown;
  if (raw === null || typeof raw !== 'object') return raw as T;
  if (Array.isArray(raw)) return raw.map(clone) as T;
  if (raw instanceof Date) return new Date(raw.getTime()) as T;
  if (raw instanceof Map) return new Map([...raw].map(([k, v]) => [clone(k), clone(v)])) as T;
  if (raw instanceof Set) return new Set([...raw].map(clone)) as T;

  const proto = Object.getPrototypeOf(raw);
  if (proto !== Object.prototype && proto !== null) return raw as T;
  const copy: Record<string, unknown> = {};
  for (const key of Object.keys(raw)) copy[key] = clone((raw as Record<string, unknown>)[key]);
  return copy as T;
}

interface ValueRef<T> {
  value: Ref<T>;
  /** Saves pending in-place changes now instead of at the end of the tick. */
  flush: () => void;
}

/**
 * The ref components read and write.
 *
 * Shallow: reads the shared snapshot; assigning saves.
 * Deep: a reactive copy of the snapshot. Assigning saves at once; changes inside it are
 * saved together once per tick. The shared snapshot is never handed out, so a change in
 * one component can't silently alter what others read.
 */
export function useValueRef<T>(
  snapshot: ShallowRef<BindingSnapshot<T>>,
  binding: ShallowRef<StorageBinding<T>>,
  defaultValue: T,
  options: UseStorageOptions | undefined,
  label: string
): ValueRef<T> {
  const { deep, storageOptions } = splitOptions(options);

  const write = (target: StorageBinding<T>, value: T) => {
    target.set(value, storageOptions).catch((error) => {
      console.error(`${label}: Failed to set value`, error);
    });
  };

  if (!deep) {
    return {
      value: computed({
        get: () => readValue(snapshot.value, defaultValue),
        set: (value) => write(binding.value, value),
      }) as Ref<T>,
      flush: () => {},
    };
  }

  const local = ref() as Ref<T>;
  let replacing = false;
  // The last value this ref saved, so its own write coming back is not copied again.
  let lastSaved: unknown = Symbol('none');
  // A scheduled save: the binding it belongs to, so a key change can't redirect it.
  let pending: StorageBinding<T> | null = null;

  const replace = (value: T) => {
    replacing = true;
    try {
      local.value = clone(value);
    } finally {
      replacing = false;
    }
  };

  const save = (target: StorageBinding<T>) => {
    const value = clone(local.value);
    lastSaved = value;
    write(target, value);
  };

  const flush = () => {
    const target = pending;
    pending = null;
    if (target) save(target);
  };

  watch(
    () => snapshot.value,
    (current) => {
      const value = readValue(current, defaultValue);
      if (value === lastSaved) return;
      if (pending === binding.value) {
        // Unsaved edits win over the incoming value: saving them updates the snapshot again.
        flush();
        return;
      }
      flush(); // the key changed: unsaved edits still go to the old key
      replace(value);
    },
    { immediate: true, flush: 'sync' }
  );

  watch(
    local,
    () => {
      if (replacing || pending) return;
      pending = binding.value;
      queueMicrotask(flush);
    },
    { deep: true, flush: 'sync' }
  );

  return {
    value: computed({
      get: () => local.value,
      set: (value) => {
        pending = null;
        replace(value);
        save(binding.value);
      },
    }) as Ref<T>,
    flush,
  };
}
