import { describe, it, expect, beforeEach } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { IDBFactory } from 'fake-indexeddb';
import { StorageProvider, useStorageState } from '../src';

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
const text = 'total is 250 DH';

function wrapper({ children }: { children: ReactNode }) {
  return (
    <StorageProvider config={{ engine: 'indexedDB', prefix: 'react_typing_' }}>
      {children}
    </StorageProvider>
  );
}

describe('useStorageState on IndexedDB, typing fast', () => {
  beforeEach(() => {
    global.indexedDB = new IDBFactory();
  });

  it.each([
    ['the rendered value', (value: string, char: string) => value + char],
    ['a functional update', (_value: string, char: string) => (prev: string) => prev + char],
  ])('keeps every character when each key uses %s', async (_name, nextFor) => {
    const { result, unmount } = renderHook(() => useStorageState('draft', ''), { wrapper });
    await waitFor(() => expect(result.current[2].loading).toBe(false));

    const saves: Promise<void>[] = [];
    for (const [i, char] of [...text].entries()) {
      await act(async () => {
        saves.push(result.current[1](nextFor(result.current[0], char)));
        if (i % 2) await tick();
      });
    }
    await act(async () => {
      await Promise.all(saves);
      await tick();
    });

    expect(result.current[0]).toBe(text);
    unmount();
  });
});
