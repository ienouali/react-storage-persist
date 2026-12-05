import { useCallback, useRef } from 'react';
import type { StorageOptions, StorageError } from '@storage-persist/core';
import { readValue, useStorageBinding } from './useStorageBinding';

export interface UseStorageStateResult {
  loading: boolean;
  error: StorageError | null;
  sync: () => Promise<void>;
}

export function useStorageState<T = any>(
  key: string,
  defaultValue: T,
  options?: StorageOptions
): [T, (value: T | ((prev: T) => T)) => Promise<void>, UseStorageStateResult] {
  const [snapshot, binding] = useStorageBinding<T>(key);
  const defaultValueRef = useRef(defaultValue);
  const optionsRef = useRef(options);
  optionsRef.current = options;

  const setValue = useCallback(
    async (value: T | ((prev: T) => T)) => {
      const prev = readValue(binding.getSnapshot(), defaultValueRef.current);
      const next = value instanceof Function ? value(prev) : value;
      await binding.set(next, optionsRef.current);
    },
    [binding]
  );

  const sync = useCallback(() => binding.refresh(), [binding]);

  return [
    readValue(snapshot, defaultValueRef.current),
    setValue,
    {
      loading: snapshot.status === 'idle' || snapshot.status === 'loading',
      error: (snapshot.error as StorageError | null) ?? null,
      sync,
    },
  ];
}
