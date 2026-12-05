# Storage Persist

[![@storage-persist/react](https://img.shields.io/npm/v/@storage-persist/react/next?label=%40storage-persist%2Freact)](https://www.npmjs.com/package/@storage-persist/react)
[![@storage-persist/core](https://img.shields.io/npm/v/@storage-persist/core/next?label=%40storage-persist%2Fcore)](https://www.npmjs.com/package/@storage-persist/core)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

Persistent browser storage with one async API over localStorage, sessionStorage, IndexedDB and memory. TTL, middleware (encryption, compression, validation), cross-tab sync, automatic fallbacks and full TypeScript support.

> **Formerly `react-storage-persist`.** v2 splits the library into framework-agnostic packages. It is currently in preview on the `next` tag. The stable release is still [`react-storage-persist@1.2.1`](https://www.npmjs.com/package/react-storage-persist).

## Packages

| Package | Description |
|---|---|
| [`@storage-persist/core`](packages/core) | Storage engines, TTL, middleware, events. No framework needed. |
| [`@storage-persist/react`](packages/react) | React hooks and `StorageProvider`. Re-exports core, so one install is enough. |
| [`@storage-persist/vue`](packages/vue) | Vue 3 composables and plugin. Re-exports core. |
| [`react-storage-persist`](packages/react-storage-persist) | The old name. Re-exports the new packages so existing apps keep working. |

## Quick start

### React

```bash
npm install @storage-persist/react@next
```

```tsx
import { useStorage } from '@storage-persist/react';

function ThemeToggle() {
  const [theme, setTheme] = useStorage('theme', 'light');

  return (
    <button onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}>
      Theme: {theme}
    </button>
  );
}
```

The value is saved to localStorage and stays in sync across tabs. See the [React package README](packages/react) for all hooks and `StorageProvider`.

### Vue

```bash
npm install @storage-persist/vue@next
```

```ts
import { useStorage } from '@storage-persist/vue';

const theme = useStorage('theme', 'light'); // a ref, works with v-model
```

See the [Vue package README](packages/vue) for all composables and the plugin.

### Any framework, or none

```bash
npm install @storage-persist/core@next
```

```ts
import { createStorage } from '@storage-persist/core';

const storage = createStorage({
  engine: 'indexedDB',
  fallback: ['localStorage', 'memory'],
  prefix: 'myapp_',
  ttl: 3600,
});

await storage.set('user', { name: 'Alice' });
const user = await storage.get('user');
```

See the [core package README](packages/core) for the full API, middleware and engines.

## Features

- **One API, four engines**: localStorage, sessionStorage, IndexedDB and memory, with automatic fallbacks when one isn't available (private mode, SSR)
- **TTL**: expiry per instance or per value, in seconds
- **Middleware**: AES-GCM encryption, gzip/deflate compression, validation, logging, or your own
- **Events**: subscribe to changes, including changes made in other tabs
- **Namespaces**: prefix and suffix keys to avoid collisions
- **TypeScript**: written in TypeScript, types included

### About encryption

Only `algorithm: 'aes-gcm'` is real encryption. `base64` and `simple-xor` only obfuscate data and are deprecated. A key that ships in your client bundle can be read by anyone who can read the page, so client-side encryption protects data at rest from other scripts and casual inspection, not from a determined attacker.

## Migrating from `react-storage-persist`

The API is the same. Replace the package name in your imports:

| Old import | New import |
|---|---|
| `react-storage-persist` | `@storage-persist/react` |
| `react-storage-persist/react` | `@storage-persist/react` |
| `react-storage-persist/core` | `@storage-persist/core` |
| `react-storage-persist/middleware` | `@storage-persist/react/middleware` |

You don't have to migrate right away: `react-storage-persist@2` re-exports the new packages. v2 requires React 18 or newer, so apps on React 16 or 17 should stay on 1.x.

## Development

The repo is a pnpm workspace and uses Node 22 (see `.nvmrc`).

```bash
git clone https://github.com/ienouali/react-storage-persist.git
cd react-storage-persist
nvm use
corepack enable pnpm
pnpm install
```

| Command | What it does |
|---|---|
| `pnpm test` | Unit tests (Vitest) |
| `pnpm test:e2e` | End-to-end tests (Playwright) |
| `pnpm type-check` / `pnpm lint` | Type-check and lint all packages |
| `pnpm build` | Build every package |
| `pnpm demo` | Run the React demo app |
| `pnpm changeset` | Describe a change for the next release |

```
packages/
  core/                   @storage-persist/core
  react/                  @storage-persist/react
  vue/                    @storage-persist/vue
  react-storage-persist/  compatibility package
examples/
  react-demo/
```

Contributions are welcome. Please read the [Contributing Guide](CONTRIBUTING.md) first.

## Support

- [Report an issue](https://github.com/ienouali/react-storage-persist/issues)
- [Discussions](https://github.com/ienouali/react-storage-persist/discussions)
- [v1 documentation](https://react-storage-persist.vercel.app/)

## License

MIT © [ienouali](https://github.com/ienouali)
