import { computed, type MaybeRefOrGetter, type Ref } from 'vue';
import type { StorageOptions } from '@storage-persist/core';
import { readValue, useBinding } from './useBinding';

/**
 * A ref backed by storage. Assigning `.value` saves it and updates every other
 * ref, component and tab using the same key.
 */
export function useStorage<T = any>(
  key: MaybeRefOrGetter<string>,
  defaultValue: T,
  options?: StorageOptions
): Ref<T> {
  const { snapshot, binding } = useBinding<T>(key);

  return computed({
    get: () => readValue(snapshot.value, defaultValue),
    set: (value) => {
      binding.value.set(value, options).catch((error) => {
        console.error('useStorage: Failed to set value', error);
      });
    },
  }) as Ref<T>;
}
