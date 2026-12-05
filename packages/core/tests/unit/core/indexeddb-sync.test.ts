import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { IDBFactory } from 'fake-indexeddb';
import { Storage } from '../../../src/core/storage';
import type { StorageChangeEvent } from '../../../src/types';

describe('IndexedDB cross-tab sync', () => {
  let tabA: Storage;
  let tabB: Storage;

  beforeEach(() => {
    global.indexedDB = new IDBFactory();
    tabA = new Storage({ engine: 'indexedDB', prefix: 'sync_' });
    tabB = new Storage({ engine: 'indexedDB', prefix: 'sync_' });
  });

  afterEach(() => {
    tabA.destroy();
    tabB.destroy();
  });

  it('tells other instances about writes and removals', async () => {
    const events: StorageChangeEvent[] = [];
    tabB.subscribe('user', (event) => events.push(event));

    await tabA.set('user', { name: 'alice' });
    await vi.waitFor(() => {
      expect(events.at(-1)).toMatchObject({ type: 'set', newValue: { name: 'alice' } });
    });

    await tabA.remove('user');
    await vi.waitFor(() => {
      expect(events.at(-1)).toMatchObject({ type: 'remove', key: 'user' });
    });
  });

  it('does not echo its own writes back to itself', async () => {
    const events: StorageChangeEvent[] = [];
    tabA.subscribe('user', (event) => events.push(event));

    await tabA.set('user', 'bob');
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(events.filter((event) => event.type === 'set')).toHaveLength(1);
  });

  it('ignores instances with a different namespace', async () => {
    const other = new Storage({ engine: 'indexedDB', prefix: 'other_' });
    const listener = vi.fn();
    other.subscribe('user', listener);

    await tabA.set('user', 'carol');
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(listener).not.toHaveBeenCalled();
    other.destroy();
  });

  it('stops receiving after destroy()', async () => {
    const listener = vi.fn();
    tabB.subscribe('user', listener);
    tabB.destroy();

    await tabA.set('user', 'dave');
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(listener).not.toHaveBeenCalled();
  });
});
