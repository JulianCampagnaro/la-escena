import assert from 'node:assert/strict';
import { once } from 'node:events';
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import sharp from 'sharp';

async function start(directory) {
  const child = spawn(process.execPath, ['--input-type=module', '-e', `
    import { createServer } from 'node:http';
    import { handleRequest } from './app-server.mjs';
    const server = createServer(handleRequest).listen(0, '127.0.0.1', () => console.log(server.address().port));
  `], {
    cwd: new URL('..', import.meta.url),
    env: { ...process.env, VERCEL: '', DATABASE_URL: '', DATABASE_DATABASE_URL: '', DATABASE_POSTGRES_URL: '', POSTGRES_URL: '',
      BLOB_READ_WRITE_TOKEN: '', BLOB_STORE_ID: '', VERCEL_PROJECT_PRODUCTION_URL: '',
      ADMIN_PASSWORD: 'contraseña-local-de-prueba', DATA_DIR: directory, SITE_URL: 'http://example.test' },
    stdio: ['ignore', 'pipe', 'inherit']
  });
  const stop = async () => {
    if (child.exitCode !== null || child.signalCode !== null) return;
    const closed = once(child, 'exit');
    child.kill();
    await closed;
  };
  try {
    const port = await Promise.race([
      once(child.stdout, 'data').then(([data]) => String(data).trim()),
      once(child, 'exit').then(() => { throw new Error('El servidor de pruebas terminó antes de iniciar.'); })
    ]);
    const origin = 'http://127.0.0.1:' + port;
    return { stop, origin, request: (route, init) => fetch(origin + route, init) };
  } catch (error) {
    await stop();
    throw error;
  }
}

const json = (method, data, headers = {}) => ({
  method, headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(data)
});
const identify = async response => sharp(Buffer.from(await response.arrayBuffer())).metadata();

test('Portal completo: acceso, edición, medios, identidad, campañas, boletín y persistencia', { timeout: 20_000 }, async () => {
  const directory = await mkdtemp(join(tmpdir(), 'escena-portal-'));
  let app;
  try {
    app = await start(directory);
    const originalHome = await app.request('/');
    assert.equal(originalHome.status, 200);
    assert.equal(originalHome.headers.get('x-frame-options'), 'DENY');
    assert.match(originalHome.headers.get('content-security-policy'), /frame-ancestors 'none'/);
    assert.match(await originalHome.text(), /\/favicon.png\?v=default/);
    assert.equal((await identify(await app.request('/apple-touch-icon.png'))).width, 180);
    assert.equal((await app.request('/archivo?q=TV')).status, 200);
    assert.equal((await app.request('/seccion/tv')).status, 200);
    assert.equal((await app.request('/api/admin/settings')).status, 401);
    assert.equal((await app.request('/api/admin/subscribers.csv')).status, 401);
    assert.equal((await app.request('/api/newsletter', json('POST', { email: 'lectora@example.test' }, { Origin: 'https://other.example' }))).status, 403);
    assert.equal((await app.request('/api/login', json('POST', { password: 'incorrecta' }))).status, 401);
    const login = await app.request('/api/login', json('POST', { password: 'contraseña-local-de-prueba' }, { Origin: app.origin }));
    assert.equal(login.status, 200);
    const setCookie = login.headers.get('set-cookie');
    assert.match(setCookie, /HttpOnly; SameSite=Strict/);
    const auth = { Cookie: setCookie.split(';')[0] };

    const bytes = await readFile(new URL('../public/img/tv.webp', import.meta.url));
    const data = 'data:image/webp;base64,' + bytes.toString('base64');
    const invalid = await app.request('/api/admin/media', json('POST', { image: 'data:image/webp;base64,' + bytes.subarray(0, 12).toString('base64') }, auth));
    assert.equal(invalid.status, 400);
    const uploaded = await app.request('/api/admin/media', json('POST', { image: data }, auth));
    assert.equal(uploaded.status, 201);
    const { url } = await uploaded.json();
    assert.deepEqual(await (await app.request('/api/admin/media', { headers: auth })).json(), [url]);
    assert.equal((await app.request(url)).status, 200);

    const input = await (await app.request('/api/admin/settings', { headers: auth })).json();
    input.name = 'Revista & Escena';
    input.logo = url;
    input.campaigns = [{ id: 'pub-tv', title: 'Campaña TV', enabled: true, placements: ['popup', 'left', 'below'], targets: ['tv'] }];
    input.articles = [
      { id: 'publicada', status: 'published', title: 'Publicada', category: 'TV', image: url },
      { id: 'borrador', status: 'draft', title: 'Borrador', category: 'TV' },
      { id: 'futura', status: 'scheduled', title: 'Futura', category: 'TV', publishedAt: '2999-01-01' },
      { id: 'programada', status: 'scheduled', title: 'Programada', category: 'TV', publishedAt: '2023-01-01' }
    ];
    const save = await app.request('/api/admin/settings', json('PUT', input, auth));
    assert.equal(save.status, 200);
    assert.equal((await app.request('/api/admin/settings', json('PUT', input, auth))).status, 409);
    const published = await (await app.request('/api/settings')).json();
    assert.deepEqual(published.articles.map(article => article.id), ['publicada', 'programada']);
    assert.deepEqual(published.campaigns[0].placements, ['popup', 'left', 'below']);
    assert.equal((await app.request('/nota/borrador')).status, 404);
    assert.equal((await app.request('/nota/futura')).status, 404);
    for (const feed of ['/rss.xml', '/sitemap.xml']) {
      const xml = await (await app.request(feed)).text();
      assert.match(xml, /\/nota\/publicada/);
      assert.doesNotMatch(xml, /\/nota\/(borrador|futura)/);
    }
    const html = await (await app.request('/nota/publicada')).text();
    assert.match(html, /name="apple-mobile-web-app-title" content="Revista &amp; Escena"/);
    const [, favicon] = html.match(/href="(\/favicon.png\?v=[a-f0-9]+)"/);
    const [, apple] = html.match(/href="(\/apple-touch-icon.png\?v=[a-f0-9]+)"/);
    for (const [path, pixels] of [[favicon, 32], [apple, 180]]) {
      const iconResponse = await app.request(path);
      assert.equal(iconResponse.headers.get('content-type'), 'image/png');
      const icon = await identify(iconResponse);
      assert.equal(icon.width, pixels);
      assert.equal(icon.height, pixels);
    }

    const address = { email: 'lectora@example.test' };
    for (let i = 0; i < 2; i++) assert.equal((await app.request('/api/newsletter', json('POST', address))).status, 200);
    const csv = await (await app.request('/api/admin/subscribers.csv', { headers: auth })).text();
    assert.equal(csv.match(/lectora@example.test/g).length, 1);
    const [, token] = csv.match(/token=([a-f0-9]{48})/);
    assert.equal((await app.request('/api/newsletter/unsubscribe', json('POST', { token }))).status, 200);
    assert.doesNotMatch(await (await app.request('/api/admin/subscribers.csv', { headers: auth })).text(), /lectora@/);
    await app.request('/api/logout', json('POST', {}, auth));
    assert.deepEqual(await (await app.request('/api/session', { headers: auth })).json(), { authenticated: false });
    await app.stop();
    app = await start(directory);
    assert.equal((await (await app.request('/api/settings')).json()).logo, url);
    assert.equal((await app.request(url)).status, 200);
  } finally {
    await app?.stop();
    await rm(directory, { recursive: true, force: true });
  }
});
