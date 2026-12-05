import { toValue, watch, type MaybeRefOrGetter } from 'vue';
import type { StorageChangeEvent } from '@storage-persist/core';
import { useStorageInstance } from './plugin';

export function useStorageEvent(
  key: MaybeRefOrGetter<string>,
  callback: (event: StorageChangeEvent) => void
): void {
  const storage = useStorageInstance();

  watch(
    () => toValue(key),
    (currentKey, _previous, onCleanup) => {
      onCleanup(storage.subscribe(currentKey, callback));
    },
    { immediate: true }
  );
}
