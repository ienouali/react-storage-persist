---
'@storage-persist/core': patch
'@storage-persist/react': patch
---

IndexedDB writes are now reported as saved only once their transaction has committed. Before, `set()` could resolve and send its change event even though the browser then dropped the write, for example when the storage quota was full. Such a write now rejects, with `QUOTA_EXCEEDED` when that is the cause. `setMany` and `removeMany` work the same way.

`StorageProvider` now returns `ReactElement` instead of the global `JSX.Element`, which React 19 types no longer have, so projects on React 19 no longer need `skipLibCheck`. React 18 still works.
