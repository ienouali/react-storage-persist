import { useCallback, useRef } from 'react';
import type { StorageOptions } from '@storage-persist/core';
import { readValue, useStorageBinding } from './useStorageBinding';

export function useStorage<T = any>(
  key: string,
  defaultValue: T,
  options?: StorageOptions
): [T, (value: T | ((prev: T) => T)) => Promise<void>] {
  const [snapshot, binding] = useStorageBinding<T>(key);
  const defaultValueRef = useRef(defaultValue);
  const optionsRef = useRef(options);
  optionsRef.current = options;

  const setValue = useCallback(
    async (value: T | ((prev: T) => T)) => {
      const prev = readValue(binding.getSnapshot(), defaultValueRef.current);
      const next = value instanceof Function ? value(prev) : value;
      try {
        await binding.set(next, optionsRef.current);
      } catch (error) {
        console.error('useStorage: Failed to set value', error);
      }
    },
    [binding]
  );

  return [readValue(snapshot, defaultValueRef.current), setValue];
}
