import { useCallback, useMemo, useRef } from 'react';
import type { BindingSnapshot, StorageOptions } from '@storage-persist/core';
import { useStorageBinding } from './useStorageBinding';

export interface UseStorageListActions<T> {
  /** Append one item to the end of the list */
  push: (item: T) => Promise<void>;
  /** Remove the item at the given index */
  removeAt: (index: number) => Promise<void>;
  /** Update the item at the given index */
  update: (index: number, item: T) => Promise<void>;
  /** Replace the entire list */
  set: (items: T[]) => Promise<void>;
  /** Empty the list */
  clear: () => Promise<void>;
  /** Insert an item at the given index */
  insert: (index: number, item: T) => Promise<void>;
  /** Move an item from one index to another */
  move: (fromIndex: number, toIndex: number) => Promise<void>;
  /** Filter the list in-place */
  filter: (predicate: (item: T, index: number) => boolean) => Promise<void>;
}

export type UseStorageListResult<T> = [T[], UseStorageListActions<T>];

function readList<T>(snapshot: BindingSnapshot<T[]>, fallback: T[]): T[] {
  return snapshot.hasValue && Array.isArray(snapshot.value) ? snapshot.value : fallback;
}

export function useStorageList<T = any>(
  key: string,
  defaultValue: T[] = [],
  options?: StorageOptions
): UseStorageListResult<T> {
  const [snapshot, binding] = useStorageBinding<T[]>(key);
  const defaultValueRef = useRef(defaultValue);
  const optionsRef = useRef(options);
  optionsRef.current = options;

  const change = useCallback(
    (fn: (items: T[]) => T[]) => {
      const current = readList(binding.getSnapshot(), defaultValueRef.current);
      return binding.set(fn(current), optionsRef.current);
    },
    [binding]
  );

  const actions = useMemo<UseStorageListActions<T>>(
    () => ({
      push: (item) => change((items) => [...items, item]),
      removeAt: (index) => change((items) => items.filter((_, i) => i !== index)),
      update: (index, item) =>
        change((items) => items.map((existing, i) => (i === index ? item : existing))),
      set: (items) => change(() => items),
      clear: () => change(() => []),
      insert: (index, item) =>
        change((items) => {
          const next = [...items];
          next.splice(index, 0, item);
          return next;
        }),
      move: (fromIndex, toIndex) =>
        change((items) => {
          const next = [...items];
          const [moved] = next.splice(fromIndex, 1) as [T];
          next.splice(toIndex, 0, moved);
          return next;
        }),
      filter: (predicate) => change((items) => items.filter(predicate)),
    }),
    [change]
  );

  return [readList(snapshot, defaultValueRef.current), actions];
}
