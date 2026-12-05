import { shallowRef, toValue, watch, type MaybeRefOrGetter, type ShallowRef } from 'vue';
import { getStorageBinding } from '@storage-persist/core';
import type { BindingSnapshot, StorageBinding } from '@storage-persist/core';
import { useStorageInstance } from './plugin';

export function useBinding<T>(key: MaybeRefOrGetter<string>): {
  snapshot: ShallowRef<BindingSnapshot<T>>;
  binding: ShallowRef<StorageBinding<T>>;
} {
  const storage = useStorageInstance();
  const initial = getStorageBinding<T>(storage, toValue(key));
  const binding = shallowRef(initial);
  const snapshot = shallowRef(initial.getSnapshot());

  watch(
    () => toValue(key),
    (currentKey, _previous, onCleanup) => {
      const next = getStorageBinding<T>(storage, currentKey);
      const unsubscribe = next.subscribe(() => {
        snapshot.value = next.getSnapshot();
      });
      binding.value = next;
      snapshot.value = next.getSnapshot();
      onCleanup(unsubscribe);
    },
    { immediate: true }
  );

  return { snapshot, binding };
}

export function readValue<T>(snapshot: BindingSnapshot<T>, fallback: T): T {
  return snapshot.hasValue ? (snapshot.value as T) : fallback;
}
