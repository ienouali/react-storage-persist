import { hasInjectionContext, inject, type App, type InjectionKey } from 'vue';
import { createStorage, getDefaultStorage } from '@storage-persist/core';
import type { Storage, StorageConfig } from '@storage-persist/core';

export const STORAGE_INJECTION_KEY: InjectionKey<Storage> = Symbol('storage-persist');

export const StoragePersist = {
  install(app: App, config?: StorageConfig) {
    const storage = createStorage(config);
    app.provide(STORAGE_INJECTION_KEY, storage);

    // app.onUnmount exists since Vue 3.5
    const onUnmount = (app as App & { onUnmount?: (fn: () => void) => void }).onUnmount;
    onUnmount?.call(app, () => storage.destroy());
  },
};

/** The storage provided by the plugin, or the shared default one. */
export function useStorageInstance(): Storage {
  const provided = hasInjectionContext() ? inject(STORAGE_INJECTION_KEY, null) : null;
  return provided ?? getDefaultStorage();
}
