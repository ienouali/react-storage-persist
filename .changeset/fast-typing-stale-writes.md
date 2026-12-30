---
'@storage-persist/core': patch
'@storage-persist/react': patch
'@storage-persist/vue': patch
---

Fix lost changes when writing faster than the engine saves, most visible when typing into an input bound to IndexedDB (`useStorageState`, `useStorage`). When an older write from the same binding finished after a newer one had started, its value replaced the newer one, and the next change was built on top of it. A finished save no longer replaces a newer change. Changes from `storage.set()`, other tabs and other instances are still applied.
