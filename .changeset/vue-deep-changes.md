---
"@storage-persist/vue": minor
---

`useStorage` and `useStorageState` now save changes made inside objects and arrays, such as `user.value.name = 'Ada'`, `list.value.push(item)` or `v-model="user.name"`. Changes in the same tick are saved together in one write. Each ref holds its own copy, so changing it never alters the shared cached value other components read. The new `deep` option (default `true`) can be set to `false` to keep the old behaviour, where only assigning `.value` saves. `useStorageState`'s `set(updater)` now sees unsaved changes and gives the updater a copy.
