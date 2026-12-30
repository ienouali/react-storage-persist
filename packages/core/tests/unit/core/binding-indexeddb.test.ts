import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { IDBFactory } from 'fake-indexeddb';
import { Storage } from '../../../src/core/storage';
import { getStorageBinding } from '../../../src/core/binding';

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('binding on IndexedDB', () => {
  let storage: Storage;

  beforeEach(() => {
    global.indexedDB = new IDBFactory();
    storage = new Storage({ engine: 'indexedDB', prefix: 'typing_' });
  });

  afterEach(() => {
    storage.destroy();
  });

  async function ready(key: string) {
    const binding = getStorageBinding<string>(storage, key);
    const unsubscribe = binding.subscribe(() => {});
    await vi.waitFor(() => expect(binding.getSnapshot().status).toBe('ready'));
    return { binding, unsubscribe };
  }

  it('keeps every character when typing faster than saves finish', async () => {
    const { binding, unsubscribe } = await ready('draft');
    const text = 'total is 250 DH';
    const saves: Promise<void>[] = [];

    for (const [i, char] of [...text].entries()) {
      saves.push(binding.set((binding.getSnapshot().value ?? '') + char));
      if (i % 2) await tick();
    }
    await Promise.all(saves);

    expect(binding.getSnapshot().value).toBe(text);
    expect(await storage.get('draft')).toBe(text);
    unsubscribe();
  });

  it('follows a write made by another instance (another tab)', async () => {
    const other = new Storage({ engine: 'indexedDB', prefix: 'typing_' });
    const { binding, unsubscribe } = await ready('draft');

    await other.set('draft', 'from another tab');
    await vi.waitFor(() => expect(binding.getSnapshot().value).toBe('from another tab'));

    other.destroy();
    unsubscribe();
  });
});
