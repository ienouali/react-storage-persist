---
'@storage-persist/core': patch
---

IndexedDB now works in service workers and web workers (including Chrome extension service workers). It was judged unavailable there because the check needed `window`, so storage fell back to memory. A `ttl` no longer crashes without `window` (workers and server rendering), and IndexedDB changes are shared between instances in workers too. When a persistent engine is not available and memory is used instead, a warning is now shown once in browsers and workers, even without `debug`. Choosing `engine: 'memory'` shows no warning.
