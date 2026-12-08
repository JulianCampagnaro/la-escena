import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { blobMedia } from '../media.mjs';
import { openPostgres } from '../postgres.mjs';
import { remoteConfig } from '../runtime.mjs';

test('Blob conserva las URLs locales y reutiliza imágenes idénticas', async () => {
  const bytes = await readFile(new URL('../public/img/portada.webp', import.meta.url));
  const data = 'data:image/webp;base64,' + bytes.toString('base64');
  const entries = new Map();
  let writes = 0;
  const media = blobMedia({
    find: key => entries.get(key),
    add: (key, url) => entries.set(key, url),
    list: () => [...entries.keys()]
  }, { storeId: 'store_fixture' }, async (path, body, options) => {
    writes++;
    assert.deepEqual(body, bytes);
    assert.equal(options.contentType, 'image/webp');
    assert.equal(options.access, 'public');
    assert.equal(options.storeId, 'store_fixture');
    return { url: 'https://test.public.blob.vercel-storage.com/' + path };
  });
  const path = await media.save(data);
  const filename = path.slice('/media/'.length);
  assert.match(path, /^\/media\/[a-f0-9]{64}\.webp$/);
  assert.equal(path, await media.save(data));
  assert.equal(writes, 1);
  assert.deepEqual(await media.list(), [filename]);
  assert.equal((await media.read(filename)).redirect, 'https://test.public.blob.vercel-storage.com/la-escena/media/' + filename);
  assert.equal(await media.read('missing.webp'), null);
});

test('Postgres conserva estado y sesión entre instancias y serializa escrituras', {
  skip: !process.env.LA_ESCENA_TEST_DATABASE_URL && 'Usá una base de pruebas en LA_ESCENA_TEST_DATABASE_URL.'
}, async () => {
  const first = openPostgres(process.env.LA_ESCENA_TEST_DATABASE_URL);
  const second = openPostgres(process.env.LA_ESCENA_TEST_DATABASE_URL);
  try {
    const revision = (await first.get()).revision;
    await Promise.all(Array.from({ length: 6 }, (_, index) => (index % 2 ? first : second).update(current => ({
      ...current, revision: current.revision + 1, name: 'Revista de prueba'
    }))));
    assert.equal((await second.get()).revision, revision + 6);
    assert.equal((await second.get()).name, 'Revista de prueba');
    await first.sessions.add('hash-de-prueba', Date.now() + 30_000);
    assert.equal(await second.sessions.has('hash-de-prueba'), true);
    await second.sessions.remove('hash-de-prueba');
    assert.equal(await first.sessions.has('hash-de-prueba'), false);
    await first.limits.reset('login:pruebas');
    assert.equal(await first.limits.increment('login:pruebas'), 1);
    assert.equal(await second.limits.increment('login:pruebas'), 2);
    const day = '2026-01-01';
    const event = { type: 'view', target: '/prueba-' + revision, placement: '', group: 'pages', label: 'Prueba', total: 1 };
    await Promise.all([first.analytics.add(day, [event]), second.analytics.add(day, [event])]);
    const measured = (await second.analytics.read(day)).find(row => row.target === event.target);
    assert.deepEqual(measured, { ...event, day, total: 2 });
    await first.media.add('portada.webp', 'https://example.invalid/portada.webp');
    assert.equal(await second.media.find('portada.webp'), 'https://example.invalid/portada.webp');
  } finally {
    await Promise.all([first.close(), second.close()]);
  }
});

test('Vercel puede usar las variables entregadas por las integraciones', () => {
  assert.deepEqual(remoteConfig({ DATABASE_POSTGRES_URL: 'pooled', BLOB_STORE_ID: 'store_fixture' }), {
    databaseUrl: 'pooled', blob: { storeId: 'store_fixture' }
  });
  assert.deepEqual(remoteConfig({ DATABASE_URL: 'explicit', DATABASE_POSTGRES_URL: 'pooled', BLOB_READ_WRITE_TOKEN: 'fixture' }), {
    databaseUrl: 'explicit', blob: { token: 'fixture' }
  });
});
