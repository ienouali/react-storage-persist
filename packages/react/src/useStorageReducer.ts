import type { Reducer, Dispatch } from 'react';
import { useCallback, useRef } from 'react';
import type { StorageOptions } from '@storage-persist/core';
import { readValue, useStorageBinding } from './useStorageBinding';

export function useStorageReducer<S, A>(
  key: string,
  reducer: Reducer<S, A>,
  initialState: S,
  options?: StorageOptions
): [S, Dispatch<A>] {
  const [snapshot, binding] = useStorageBinding<S>(key);
  const initialStateRef = useRef(initialState);
  const reducerRef = useRef(reducer);
  reducerRef.current = reducer;
  const optionsRef = useRef(options);
  optionsRef.current = options;

  const dispatch = useCallback(
    (action: A) => {
      const prev = readValue(binding.getSnapshot(), initialStateRef.current);
      const next = reducerRef.current(prev, action);
      if (Object.is(next, prev)) return;

      binding.set(next, optionsRef.current).catch((error) => {
        console.error('useStorageReducer: Failed to save state', error);
      });
    },
    [binding]
  );

  return [readValue(snapshot, initialStateRef.current), dispatch];
}
