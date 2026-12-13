# @storage-persist/vue

Vue 3 composables for persistent state in localStorage, sessionStorage, IndexedDB or memory. TTL, middleware, cross-tab sync and TypeScript support included.

This package also re-exports everything from [`@storage-persist/core`](https://www.npmjs.com/package/@storage-persist/core), so one install is enough.

> **Preview:** 2.0 is in prerelease. Install with `@next` to try it.

## Install

```bash
npm install @storage-persist/vue@next
```

Requires Vue 3.3 or newer.

## Quick start

```vue
<script setup lang="ts">
import { useStorage } from '@storage-persist/vue';

const theme = useStorage('theme', 'light');
</script>

<template>
  <button @click="theme = theme === 'light' ? 'dark' : 'light'">Theme: {{ theme }}</button>
  <input v-model="theme" />
</template>
```

Assigning the ref saves the value. Every ref, component and tab using the same key updates with it.

## Composables

| Composable | Returns | Use it for |
|---|---|---|
| `useStorage(key, default, options?)` | `Ref<T>` | Simple persisted values, `v-model` |
| `useStorageState(key, default, options?)` | `{ value, loading, error, set, remove, refresh }` | Loading and error state, awaiting writes |
| `useStorageEvent(key, callback)` | `void` | Reacting to `set`, `remove` and `clear` |
| `useStorageInstance()` | `Storage` | Direct access to the storage |

`key` can be a string, a ref or a getter. When it changes, the composable switches to the new key:

```ts
const draft = useStorage(() => `draft:${postId.value}`, '');
```

`options` accepts `ttl` (seconds), `silent` and `deep` (see below).

Composables clean up when their component unmounts or their `effectScope` stops, so they work in Pinia stores too.

### Objects and arrays

Change them in place or assign a new value: both are saved.

```ts
const user = useStorage('user', { name: '', tags: [] as string[] });

user.value.name = 'Alice'; // saved
user.value.tags.push('admin'); // saved
user.value = { name: 'Bob', tags: [] }; // saved
```

```vue
<input v-model="user.name" />
```

- Assigning `.value` saves right away. Changes inside the value are saved together once per tick, so several changes in a row make one write.
- Each ref holds its own copy. Other refs, components and tabs get the change when it is saved.
- Plain objects, arrays, `Date`, `Map` and `Set` are supported.

For a very large value that you only ever replace, pass `{ deep: false }`. The ref then skips
deep tracking and only assigning `.value` saves. Don't change that value in place: it is the
shared stored object.

```ts
const log = useStorage('log', [] as Entry[], { deep: false });
log.value = [...log.value, entry]; // saved
```

## Configure storage for your app

```ts
import { createApp } from 'vue';
import { StoragePersist } from '@storage-persist/vue';

createApp(App)
  .use(StoragePersist, { engine: 'indexedDB', fallback: 'memory', prefix: 'myapp_', ttl: 3600 })
  .mount('#app');
```

Without the plugin, composables use a shared default instance (localStorage).

## Middleware

```ts
import { getDefaultStorage } from '@storage-persist/vue';
import { encryptionMiddleware } from '@storage-persist/vue/middleware';

getDefaultStorage().use(encryptionMiddleware({ key: 'your-secret', algorithm: 'aes-gcm' }));
```

With the plugin, register middleware through `useStorageInstance()` in your root component. See the [core docs](https://www.npmjs.com/package/@storage-persist/core) for all middleware and engines.

## License

MIT
