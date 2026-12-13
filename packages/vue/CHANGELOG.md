# @storage-persist/vue

## 2.0.0-next.1

### Minor Changes

- 47150eb: `useStorage` and `useStorageState` now save changes made inside objects and arrays, such as `user.value.name = 'Ada'`, `list.value.push(item)` or `v-model="user.name"`. Changes in the same tick are saved together in one write. Each ref holds its own copy, so changing it never alters the shared cached value other components read. The new `deep` option (default `true`) can be set to `false` to keep the old behaviour, where only assigning `.value` saves. `useStorageState`'s `set(updater)` now sees unsaved changes and gives the updater a copy.

## 2.0.0-next.0

### Major Changes

- a77b57d: First release of `@storage-persist/vue`: the `StoragePersist` plugin and the `useStorage`, `useStorageState` and `useStorageEvent` composables, built on the same bindings as the React hooks. Requires Vue 3.3 or newer.

### Patch Changes

- Updated dependencies [4400432]
  - @storage-persist/core@2.0.0-next.1
