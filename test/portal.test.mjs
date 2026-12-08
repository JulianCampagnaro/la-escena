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
    input.theme = { colors: { accent: '#006C55', background: 'red;} broken' }, type: {
      headline: { font: 'georgia', size: 120, weight: 700 }, body: { font: 'unknown', size: 999, weight: 999 }
    } };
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
    assert.equal(published.theme.colors.accent, '#006c55');
    assert.equal(published.theme.colors.background, '#fcfafd');
    assert.deepEqual(published.theme.type.headline, { font: 'georgia', size: 120, weight: 700 });
    assert.deepEqual(published.theme.type.body, { font: 'system', size: 100, weight: 400 });
    const themeResponse = await app.request('/tema.css');
    assert.match(themeResponse.headers.get('content-type'), /text\/css/);
    const css = await themeResponse.text();
    assert.match(css, /--purple:#006c55/);
    assert.doesNotMatch(css, /broken/);
    assert.deepEqual(published.articles.map(article => article.id), ['publicada', 'programada']);
    assert.deepEqual(published.campaigns[0].placements, ['popup', 'left', 'below']);
    const events = [
      { type: 'view', target: '/nota/publicada' },
      { type: 'click', target: '/nota/publicada' },
      { type: 'click', target: '/nota/publicada' },
      { type: 'view', target: '/nota/borrador' },
      { type: 'impression', target: 'pub-tv', placement: 'left' },
      { type: 'ad_click', target: 'pub-tv', placement: 'left' },
      { type: 'ad_click', target: 'pub-tv', placement: 'right' }
    ];
    assert.equal((await app.request('/api/analytics', json('POST', { events }))).status, 202);
    assert.equal((await app.request('/api/analytics', json('POST', { events }, { 'Sec-GPC': '1' }))).status, 202);
    assert.equal((await app.request('/api/admin/analytics')).status, 401);
    const stats = await (await app.request('/api/admin/analytics?days=7', { headers: auth })).json();
    assert.equal(stats.series.length, 7);
    assert.deepEqual(stats.totals, { views: 1, clicks: 2, impressions: 1, adClicks: 1 });
    assert.ok(stats.entries.some(row => row.group === 'ads' && row.label === 'Campaña TV' && row.placement === 'left'));
    assert.equal((await app.request('/api/admin/analytics.csv')).status, 401);
    const exportResponse = await app.request('/api/admin/analytics.csv?days=7', { headers: auth });
    assert.equal(exportResponse.status, 200);
    assert.match(exportResponse.headers.get('content-disposition'), /attachment; filename="la-escena-estadisticas-.*\.csv"/);
    const exported = Buffer.from(await exportResponse.arrayBuffer());
    assert.equal(exported.subarray(0, 3).toString('hex'), 'efbbbf');
    const reportCsv = exported.toString('utf8');
    assert.equal(reportCsv.split('\r\n').filter(row => row.startsWith('"Día";')).length, 7);
    assert.match(reportCsv, /"Publicidad";"Campaña TV";"Lateral izquierdo";"0";"0";"1";"1";"100,00"/);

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

test('Cuentas editoriales: permisos, borradores propios y revocación de sesiones', { timeout: 20_000 }, async () => {
  const directory = await mkdtemp(join(tmpdir(), 'escena-roles-'));
  let app;
  try {
    app = await start(directory);
    async function login(username, password) {
      const response = await app.request('/api/login', json('POST', { username, password }));
      assert.equal(response.status, 200);
      return { Cookie: response.headers.get('set-cookie').split(';')[0] };
    }
    const get = async headers => (await (await app.request('/api/admin/settings', { headers })).json());
    const admin = await login('', 'contraseña-local-de-prueba');
    const password = 'cuenta-editorial-de-prueba';
    for (const [username, role] of [['autora.a', 'author'], ['autor.b', 'author'], ['editora', 'editor'], ['admin.extra', 'admin']]) {
      const created = await app.request('/api/admin/accounts', json('POST', { username, role, name: username, password }, admin));
      assert.equal(created.status, 201);
      assert.doesNotMatch(await created.text(), /passwordHash|sessionVersion/);
    }
    const author = await login('autora.a', password);
    const other = await login('autor.b', password);
    const editor = await login('editora', password);
    const secondaryAdmin = await login('admin.extra', password);
    assert.equal((await app.request('/api/admin/accounts', { headers: secondaryAdmin })).status, 200);
    for (const headers of [author, other, editor]) {
      assert.equal((await app.request('/api/admin/accounts', { headers })).status, 403);
      assert.equal((await app.request('/api/admin/accounts', json('POST', {}, headers))).status, 403);
      assert.equal((await app.request('/api/admin/subscribers.csv', { headers })).status, 403);
      assert.equal((await app.request('/api/admin/analytics', { headers })).status, 403);
      assert.equal((await app.request('/api/admin/analytics.csv', { headers })).status, 403);
    }
    assert.deepEqual((await get(author)).articles, []);
    const draft = { id: 'borrador-de-autora', title: 'Borrador de autora', category: 'TV', status: 'draft' };
    let revision = (await get(author)).revision;
    assert.equal((await app.request('/api/admin/settings', json('PUT', { revision, articles: [draft] }, author))).status, 200);
    assert.deepEqual((await get(author)).articles.map(note => note.id), [draft.id]);
    assert.deepEqual((await get(other)).articles, []);
    revision = (await get(other)).revision;
    assert.equal((await app.request('/api/admin/settings', json('PUT', { revision, articles: [draft] }, other))).status, 403);
    assert.equal((await app.request('/api/admin/settings', json('PUT', { revision, articles: [{ ...draft, status: 'published' }] }, author))).status, 403);
    const panel = await get(editor);
    panel.articles.find(note => note.id === draft.id).status = 'published';
    const updated = await app.request('/api/admin/settings', json('PUT', { ...panel, name: 'Cambio prohibido' }, editor));
    assert.equal(updated.status, 200);
    const published = await (await app.request('/api/settings')).json();
    assert.equal(published.name, 'La Escena');
    assert.equal(published.accounts, undefined);
    assert.equal(published.articles.find(note => note.id === draft.id).ownerId, undefined);
    assert.deepEqual((await get(author)).articles, []);
    assert.equal((await app.request('/api/admin/settings', json('PUT', { revision: (await get(author)).revision, articles: [draft] }, author))).status, 403);
    const editAccount = active => app.request('/api/admin/accounts', json('PUT', { username: 'editora', name: 'Editora', role: 'editor', active }, admin));
    assert.equal((await editAccount(false)).status, 200);
    assert.equal((await app.request('/api/admin/settings', { headers: editor })).status, 401);
    assert.equal((await editAccount(true)).status, 200);
    assert.equal((await app.request('/api/admin/settings', { headers: editor })).status, 401);
    assert.equal((await get(await login('editora', password))).actor.role, 'editor');
  } finally {
    await app?.stop();
    await rm(directory, { recursive: true, force: true });
  }
});
