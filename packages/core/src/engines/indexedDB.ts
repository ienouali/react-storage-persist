import { BaseStorageEngine } from './base';
import type { StorageEngine } from '../types';
import { StorageError, StorageErrorCode } from '../types/errors';

const DB_NAME = 'StorageLib';
const STORE_NAME = 'keyval';
const DB_VERSION = 1;

// A request can succeed and its transaction still abort (a full quota is reported at
// commit time), so a write only counts once the transaction is complete.
function settle(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => {
      reject(transaction.error ?? new DOMException('IndexedDB transaction aborted', 'AbortError'));
    };
  });
}

export class IndexedDBEngine extends BaseStorageEngine {
  readonly name: StorageEngine = 'indexedDB';
  private dbPromise: Promise<IDBDatabase> | null = null;

  isAvailable(): boolean {
    try {
      // globalThis, not window: workers and service workers have indexedDB but no window.
      return typeof globalThis.indexedDB !== 'undefined' && globalThis.indexedDB !== null;
    } catch {
      return false;
    }
  }

  private getDB(): Promise<IDBDatabase> {
    if (this.dbPromise) {
      return this.dbPromise;
    }

    this.dbPromise = new Promise((resolve, reject) => {
      const request = globalThis.indexedDB.open(DB_NAME, DB_VERSION);

      request.onerror = () => {
        reject(
          new StorageError(
            'Failed to open IndexedDB',
            StorageErrorCode.OPERATION_FAILED,
            request.error || undefined
          )
        );
      };

      request.onsuccess = () => {
        resolve(request.result);
      };

      request.onupgradeneeded = (event) => {
        const db = (event.target as IDBOpenDBRequest).result;

        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
    });

    return this.dbPromise;
  }

  private async withStore<T>(
    mode: IDBTransactionMode,
    callback: (store: IDBObjectStore) => IDBRequest<T>
  ): Promise<T> {
    const db = await this.getDB();

    const transaction = db.transaction(STORE_NAME, mode);
    const committed = settle(transaction);
    const request = callback(transaction.objectStore(STORE_NAME));
    await committed;
    return request.result;
  }

  async getItem(key: string): Promise<string | null> {
    try {
      const value = await this.withStore('readonly', (store) => store.get(key));
      return value ?? null;
    } catch (error) {
      throw new StorageError(
        `Failed to get item "${key}" from IndexedDB`,
        StorageErrorCode.OPERATION_FAILED,
        error as Error
      );
    }
  }

  async setItem(key: string, value: string): Promise<void> {
    try {
      await this.withStore('readwrite', (store) => store.put(value, key));
    } catch (error) {
      if (error instanceof Error && error.name === 'QuotaExceededError') {
        throw new StorageError(
          `Storage quota exceeded when setting "${key}"`,
          StorageErrorCode.QUOTA_EXCEEDED,
          error
        );
      }
      throw new StorageError(
        `Failed to set item "${key}" in IndexedDB`,
        StorageErrorCode.OPERATION_FAILED,
        error as Error
      );
    }
  }

  async removeItem(key: string): Promise<void> {
    try {
      await this.withStore('readwrite', (store) => store.delete(key));
    } catch (error) {
      throw new StorageError(
        `Failed to remove item "${key}" from IndexedDB`,
        StorageErrorCode.OPERATION_FAILED,
        error as Error
      );
    }
  }

  async clear(): Promise<void> {
    try {
      await this.withStore('readwrite', (store) => store.clear());
    } catch (error) {
      throw new StorageError(
        'Failed to clear IndexedDB',
        StorageErrorCode.OPERATION_FAILED,
        error as Error
      );
    }
  }

  async keys(): Promise<string[]> {
    try {
      const allKeys = await this.withStore('readonly', (store) => store.getAllKeys());
      return allKeys.map(String);
    } catch (error) {
      throw new StorageError(
        'Failed to get keys from IndexedDB',
        StorageErrorCode.OPERATION_FAILED,
        error as Error
      );
    }
  }

  async length(): Promise<number> {
    try {
      const allKeys = await this.keys();
      return allKeys.length;
    } catch (error) {
      throw new StorageError(
        'Failed to get IndexedDB length',
        StorageErrorCode.OPERATION_FAILED,
        error as Error
      );
    }
  }

  override async getMany(keys: string[]): Promise<Map<string, string | null>> {
    const db = await this.getDB();
    const transaction = db.transaction(STORE_NAME, 'readonly');
    const committed = settle(transaction);
    const store = transaction.objectStore(STORE_NAME);
    const requests = keys.map((key) => [key, store.get(key)] as const);
    await committed;

    return new Map(requests.map(([key, request]) => [key, request.result ?? null]));
  }

  override async setMany(entries: Map<string, string>): Promise<void> {
    const db = await this.getDB();
    const transaction = db.transaction(STORE_NAME, 'readwrite');
    const committed = settle(transaction);
    const store = transaction.objectStore(STORE_NAME);
    for (const [key, value] of entries) store.put(value, key);
    await committed;
  }

  override async removeMany(keys: string[]): Promise<void> {
    const db = await this.getDB();
    const transaction = db.transaction(STORE_NAME, 'readwrite');
    const committed = settle(transaction);
    const store = transaction.objectStore(STORE_NAME);
    for (const key of keys) store.delete(key);
    await committed;
  }

  async close(): Promise<void> {
    if (this.dbPromise) {
      const db = await this.dbPromise;
      db.close();
      this.dbPromise = null;
    }
  }
}
