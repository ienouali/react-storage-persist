# @storage-persist/core

## 2.0.0-next.3

### Patch Changes

- c4dd6e8: IndexedDB writes are now reported as saved only once their transaction has committed. Before, `set()` could resolve and send its change event even though the browser then dropped the write, for example when the storage quota was full. Such a write now rejects, with `QUOTA_EXCEEDED` when that is the cause. `setMany` and `removeMany` work the same way.

  `StorageProvider` now returns `ReactElement` instead of the global `JSX.Element`, which React 19 types no longer have, so projects on React 19 no longer need `skipLibCheck`. React 18 still works.

## 2.0.0-next.2

### Patch Changes

- e0ef47c: Fix lost changes when writing faster than the engine saves, most visible when typing into an input bound to IndexedDB (`useStorageState`, `useStorage`). When an older write from the same binding finished after a newer one had started, its value replaced the newer one, and the next change was built on top of it. A finished save no longer replaces a newer change. Changes from `storage.set()`, other tabs and other instances are still applied.
- 2410708: IndexedDB now works in service workers and web workers (including Chrome extension service workers). It was judged unavailable there because the check needed `window`, so storage fell back to memory. A `ttl` no longer crashes without `window` (workers and server rendering), and IndexedDB changes are shared between instances in workers too. When a persistent engine is not available and memory is used instead, a warning is now shown once in browsers and workers, even without `debug`. Choosing `engine: 'memory'` shows no warning.

## 2.0.0-next.1

### Minor Changes

- 4400432: Add `getStorageBinding(storage, key)`, a shared subscribable view of one key that framework adapters build on. IndexedDB storage now syncs across tabs through `BroadcastChannel`.

  The React hooks are rebuilt on bindings and `useSyncExternalStore`, so hooks using the same key share one read and always agree. `@storage-persist/react` now requires React 18 or newer.

## 2.0.0-next.0

### Major Changes

- 2dd869f: The library is now published as `@storage-persist/core` and `@storage-persist/react`.

  `react-storage-persist` re-exports both packages, so existing imports (including `/core`, `/react` and `/middleware`) keep working. To migrate, replace `react-storage-persist` with `@storage-persist/react` and import core and middleware APIs from `@storage-persist/core`.
