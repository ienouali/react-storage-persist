import type { MaybeRefOrGetter, Ref } from 'vue';
import { useBinding } from './useBinding';
import { useValueRef, type UseStorageOptions } from './useValueRef';

/**
 * A ref backed by storage. Assigning `.value`, or changing an object or array inside it,
 * saves it and updates every other ref, component and tab using the same key.
 */
export function useStorage<T = any>(
  key: MaybeRefOrGetter<string>,
  defaultValue: T,
  options?: UseStorageOptions
): Ref<T> {
  const { snapshot, binding } = useBinding<T>(key);
  return useValueRef(snapshot, binding, defaultValue, options, 'useStorage').value;
}
