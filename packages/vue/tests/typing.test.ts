import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { createApp, defineComponent, nextTick } from 'vue';
import { IDBFactory } from 'fake-indexeddb';
import { STORAGE_INJECTION_KEY, useStorage, useStorageState } from '../src';
import { createStorage, type Storage } from '@storage-persist/core';

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
const settle = async () => {
  for (let i = 0; i < 20; i++) await tick();
};
const text = 'total is 250 DH';

function mount<R>(setup: () => R, storage: Storage) {
  let result!: R;
  const app = createApp(
    defineComponent({
      setup() {
        result = setup();
        return () => null;
      },
    })
  );
  app.provide(STORAGE_INJECTION_KEY, storage);
  app.mount(document.createElement('div'));
  return { result, unmount: () => app.unmount() };
}

// Types one key at a time, sometimes letting saves finish in between.
async function typeFast(press: (char: string) => void | Promise<void>) {
  for (const [i, char] of [...text].entries()) {
    void press(char);
    await nextTick();
    if (i % 2) await tick();
  }
  await settle();
}

describe('typing fast on IndexedDB', () => {
  let storage: Storage;

  beforeEach(() => {
    global.indexedDB = new IDBFactory();
    storage = createStorage({ engine: 'indexedDB', prefix: 'vue_typing_' });
  });

  afterEach(() => {
    storage.destroy();
  });

  it.each([true, false])('useStorage keeps every character (deep: %s)', async (deep) => {
    const { result: draft, unmount } = mount(() => useStorage('draft', '', { deep }), storage);
    await settle();

    await typeFast((char) => {
      draft.value = draft.value + char;
    });

    expect(draft.value).toBe(text);
    expect(await storage.get('draft')).toBe(text);
    unmount();
  });

  it('useStorageState keeps every character with set(prev => ...)', async () => {
    const { result: state, unmount } = mount(() => useStorageState('draft', ''), storage);
    await settle();

    await typeFast((char) => state.set((prev) => prev + char));

    expect(state.value.value).toBe(text);
    expect(await storage.get('draft')).toBe(text);
    unmount();
  });

  it('keeps every in-place change to an object (deep)', async () => {
    const { result: note, unmount } = mount(() => useStorage('note', { text: '' }), storage);
    await settle();

    await typeFast((char) => {
      note.value.text += char;
    });

    expect(note.value.text).toBe(text);
    expect(await storage.get('note')).toEqual({ text });
    unmount();
  });
});
