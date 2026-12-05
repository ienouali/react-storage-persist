import { computed, type ComputedRef, type MaybeRefOrGetter, type Ref } from 'vue';
import type { StorageError, StorageOptions } from '@storage-persist/core';
import { readValue, useBinding } from './useBinding';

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
  options?: StorageOptions
): UseStorageStateResult<T> {
  const { snapshot, binding } = useBinding<T>(key);

  const set = async (value: T | ((prev: T) => T)) => {
    const prev = readValue(binding.value.getSnapshot(), defaultValue);
    const next = value instanceof Function ? value(prev) : value;
    await binding.value.set(next, options);
  };

  return {
    value: computed({
      get: () => readValue(snapshot.value, defaultValue),
      set: (value) => {
        set(value).catch((error) => {
          console.error('useStorageState: Failed to set value', error);
        });
      },
    }) as Ref<T>,
    loading: computed(
      () => snapshot.value.status === 'idle' || snapshot.value.status === 'loading'
    ),
    error: computed(() => (snapshot.value.error as StorageError | null) ?? null),
    set,
    remove: () => binding.value.remove(),
    refresh: () => binding.value.refresh(),
  };
}
