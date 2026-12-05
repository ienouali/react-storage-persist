---
"@storage-persist/core": minor
"@storage-persist/react": major
"react-storage-persist": minor
---

Add `getStorageBinding(storage, key)`, a shared subscribable view of one key that framework adapters build on. IndexedDB storage now syncs across tabs through `BroadcastChannel`.

The React hooks are rebuilt on bindings and `useSyncExternalStore`, so hooks using the same key share one read and always agree. `@storage-persist/react` now requires React 18 or newer.
