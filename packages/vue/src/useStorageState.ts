import { computed, type ComputedRef, type MaybeRefOrGetter, type Ref } from 'vue';
import type { StorageError } from '@storage-persist/core';
import { readValue, useBinding } from './useBinding';
import { clone, splitOptions, useValueRef, type UseStorageOptions } from './useValueRef';

export interface UseStorageStateResult<T> {
  value: Ref<T>;
  loading: ComputedRef<boolean>;
  error: ComputedRef<StorageError | null>;
  set: (value: T | ((prev: T) => T)) => Promise<void>;
  remove: () => Promise<void>;
  refresh: () => Promise<void>;
}

/** Like `useStorage`, plus load status, errors and actions that can be awaited. */
export function useStorageState<T = any>(
  key: MaybeRefOrGetter<string>,
  defaultValue: T,
  options?: UseStorageOptions
): UseStorageStateResult<T> {
  const { snapshot, binding } = useBinding<T>(key);
  const { deep, storageOptions } = splitOptions(options);
  const value = useValueRef(snapshot, binding, defaultValue, options, 'useStorageState');

  const set = async (next: T | ((prev: T) => T)) => {
    // Save pending in-place changes first, so the updater sees them.
    value.flush();
    const prev = readValue(binding.value.getSnapshot(), defaultValue);
    // In deep mode the updater gets a copy and the stored value is a copy,
    // so neither `prev` nor the object passed in is shared with the cache.
    const resolved = next instanceof Function ? next(deep ? clone(prev) : prev) : next;
    await binding.value.set(deep ? clone(resolved) : resolved, storageOptions);
  };

  return {
    value: value.value,
    loading: computed(
      () => snapshot.value.status === 'idle' || snapshot.value.status === 'loading'
    ),
    error: computed(() => (snapshot.value.error as StorageError | null) ?? null),
    set,
    remove: () => binding.value.remove(),
    refresh: () => binding.value.refresh(),
  };
}
