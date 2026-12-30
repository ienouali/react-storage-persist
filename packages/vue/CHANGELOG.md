# @storage-persist/vue

## 2.0.0-next.2

### Patch Changes

- e0ef47c: Fix lost changes when writing faster than the engine saves, most visible when typing into an input bound to IndexedDB (`useStorageState`, `useStorage`). When an older write from the same binding finished after a newer one had started, its value replaced the newer one, and the next change was built on top of it. A finished save no longer replaces a newer change. Changes from `storage.set()`, other tabs and other instances are still applied.
- Updated dependencies [e0ef47c]
- Updated dependencies [2410708]
  - @storage-persist/core@2.0.0-next.2

## 2.0.0-next.1

### Minor Changes

- 47150eb: `useStorage` and `useStorageState` now save changes made inside objects and arrays, such as `user.value.name = 'Ada'`, `list.value.push(item)` or `v-model="user.name"`. Changes in the same tick are saved together in one write. Each ref holds its own copy, so changing it never alters the shared cached value other components read. The new `deep` option (default `true`) can be set to `false` to keep the old behaviour, where only assigning `.value` saves. `useStorageState`'s `set(updater)` now sees unsaved changes and gives the updater a copy.

## 2.0.0-next.0

### Major Changes

- a77b57d: First release of `@storage-persist/vue`: the `StoragePersist` plugin and the `useStorage`, `useStorageState` and `useStorageEvent` composables, built on the same bindings as the React hooks. Requires Vue 3.3 or newer.

### Patch Changes

- Updated dependencies [4400432]
  - @storage-persist/core@2.0.0-next.1
