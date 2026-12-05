# react-storage-persist

## 2.0.0-next.1

### Major Changes

- 4400432: Add `getStorageBinding(storage, key)`, a shared subscribable view of one key that framework adapters build on. IndexedDB storage now syncs across tabs through `BroadcastChannel`.

  The React hooks are rebuilt on bindings and `useSyncExternalStore`, so hooks using the same key share one read and always agree. `@storage-persist/react` now requires React 18 or newer.

### Patch Changes

- Updated dependencies [4400432]
  - @storage-persist/core@2.0.0-next.1
  - @storage-persist/react@2.0.0-next.1

## 1.3.0-next.0

### Minor Changes

- 2dd869f: The library is now published as `@storage-persist/core` and `@storage-persist/react`.

  `react-storage-persist` re-exports both packages, so existing imports (including `/core`, `/react` and `/middleware`) keep working. To migrate, replace `react-storage-persist` with `@storage-persist/react` and import core and middleware APIs from `@storage-persist/core`.

### Patch Changes

- Updated dependencies [2dd869f]
  - @storage-persist/core@2.0.0-next.0
  - @storage-persist/react@2.0.0-next.0
