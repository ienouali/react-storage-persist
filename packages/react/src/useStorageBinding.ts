import { useMemo, useSyncExternalStore } from 'react';
import { getStorageBinding } from '@storage-persist/core';
import type { BindingSnapshot, StorageBinding } from '@storage-persist/core';
import { useStorageInstance } from './useStorageInstance';

export function useStorageBinding<T>(key: string): [BindingSnapshot<T>, StorageBinding<T>] {
  const storage = useStorageInstance();
  const binding = useMemo(() => getStorageBinding<T>(storage, key), [storage, key]);
  const snapshot = useSyncExternalStore(
    binding.subscribe,
    binding.getSnapshot,
    binding.getSnapshot
  );
  return [snapshot, binding];
}

export function readValue<T>(snapshot: BindingSnapshot<T>, fallback: T): T {
  return snapshot.hasValue ? (snapshot.value as T) : fallback;
}
