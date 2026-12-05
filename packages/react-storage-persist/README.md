# react-storage-persist

**This package has moved to [`@storage-persist/react`](https://www.npmjs.com/package/@storage-persist/react).**

Starting with 2.0, `react-storage-persist` re-exports `@storage-persist/react` and `@storage-persist/core`, so your existing imports (including `/core`, `/react` and `/middleware`) keep working. 2.0 requires React 18 or newer. On React 16 or 17, stay on 1.x.

## Migrate

The API is the same. Install the new package and update your imports:

```bash
npm install @storage-persist/react
```

```diff
- import { useStorage } from 'react-storage-persist';
+ import { useStorage } from '@storage-persist/react';
```

| Old import | New import |
|---|---|
| `react-storage-persist` | `@storage-persist/react` |
| `react-storage-persist/react` | `@storage-persist/react` |
| `react-storage-persist/core` | `@storage-persist/core` |
| `react-storage-persist/middleware` | `@storage-persist/react/middleware` |

## License

MIT
