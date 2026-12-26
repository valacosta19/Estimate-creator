import 'fake-indexeddb/auto';
import { openDB } from 'idb';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

beforeEach(() => {
  vi.resetModules();
  vi.stubGlobal('indexedDB', new IDBFactory());
});
afterEach(() => vi.unstubAllGlobals());

it('creates the Knalet store for a new installation', async () => {
  const { queueCount } = await import('./offline');
  expect(await queueCount()).toBe(0);
  expect((await indexedDB.databases()).map(db => db.name)).toEqual(['knalet-field-v1']);
});

it('keeps cached data and pending edits accessible after the rename', async () => {
  const db = await openDB('rivet-field-v1', 1, {
    upgrade(database) {
      database.createObjectStore('cache');
      database.createObjectStore('queue', { keyPath: 'mutationId' });
    }
  });
  await db.put('cache', { quotes: [{ number: '1001' }] }, 'state');
  await db.put('queue', { mutationId: 'pending-edit' });
  db.close();

  const { cacheGet, queueCount } = await import('./offline');
  expect(await cacheGet('state')).toEqual({ quotes: [{ number: '1001' }] });
  expect(await queueCount()).toBe(1);
});
