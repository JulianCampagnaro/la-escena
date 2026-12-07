import { createServer } from 'node:http';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { demo } from './public/content.js';
import { decodeMedia, email, loadStore, mediaPattern, normalize, persistInlineMedia, publicSettings } from './editorial.mjs';
import { html, pageInfo, rss, sitemap } from './seo.mjs';

const port = Number(process.env.PORT || 3000);
const password = process.env.ADMIN_PASSWORD || randomBytes(12).toString('hex');
const site = process.env.SITE_URL ? new URL(process.env.SITE_URL).origin : '';
if (site && !/^https?:\/\//.test(site)) throw new Error('SITE_URL debe empezar con http:// o https://.');
const dir = resolve(process.env.DATA_DIR || 'data');
const uploads = join(dir, 'media');
const store = await loadStore(dir);
const template = await readFile(new URL('public/index.html', import.meta.url), 'utf8');
const mime = { html: 'text/html; charset=utf-8', css: 'text/css; charset=utf-8', js: 'text/javascript; charset=utf-8', webp: 'image/webp', png: 'image/png', jpg: 'image/jpeg', gif: 'image/gif' };
const json = 'application/json; charset=utf-8';
const sessions = new Map();
const throttles = new Map();
const hour = 3600000;
const sessionLife = 8 * hour;
const cookieKey = 'la_escena_session';
setInterval(() => {
  const now = Date.now();
  for (const [key, expiry] of sessions) if (expiry <= now) sessions.delete(key);
  for (const [key, info] of throttles) if (info.expiry <= now) throttles.delete(key);
}, 60_000).unref();

class ResponseError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
function send(res, status, body, type = json, headers = {}) {
  res.writeHead(status, {
    'Content-Type': type, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
    ...headers
  });
  res.end(type === json ? JSON.stringify(body) : body);
}
function throttle(req, action, max) {
  const key = action + ':' + req.socket.remoteAddress;
  const now = Date.now();
  const old = throttles.get(key);
  const limit = old?.expiry > now ? old : { expiry: now + 15 * 60000, count: 0 };
  throttles.set(key, limit);
  if (++limit.count > max) throw new ResponseError(429, 'Demasiados intentos. Volvé a probar más tarde.');
  return key;
}
function session(req) {
  const cookie = req.headers.cookie?.split(';').map(item => item.trim()).find(item => item.startsWith(cookieKey + '='));
  const token = cookie?.slice(cookieKey.length + 1);
  return sessions.get(token) > Date.now() ? token : '';
}
function setCookie(req, token, age) {
  const secure = site.startsWith('https:') || req.socket.encrypted || req.headers['x-forwarded-proto'] === 'https';
  return { 'Set-Cookie': cookieKey + '=' + token + '; Path=/; HttpOnly; SameSite=Strict; Max-Age=' + age + (secure ? '; Secure' : '') };
}
const hash = value => createHash('sha256').update(value).digest();
async function payload(req) {
  if (!req.headers['content-type']?.startsWith('application/json')) throw new ResponseError(415, 'Se esperaba un formulario JSON.');
  const chunks = [];
  let size = 0;
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > 4_000_000) { req.resume(); throw new ResponseError(413, 'El formulario supera el tamaño permitido.'); }
    chunks.push(chunk);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString()); }
  catch { throw new ResponseError(400, 'El formulario no tiene el formato esperado.'); }
}
async function saveMedia(data) {
  const file = decodeMedia(data);
  await mkdir(uploads, { recursive: true });
  try { await writeFile(join(uploads, file.filename), file.bytes, { flag: 'wx' }); }
  catch (error) { if (error.code !== 'EEXIST') throw error; }
  return '/media/' + file.filename;
}
const csvCell = raw => '"' + String(raw).replace(/^[=+@\-\t\r\n]/, char => "'" + char).replace(/"/g, '""') + '"';
function newsletterCsv(config) {
  return ['correo,fecha,baja', ...config.subscribers.map(item => [item.email, item.createdAt, site + '/baja?token=' + item.token].map(csvCell).join(','))].join('\r\n');
}
const publicFiles = /^\/(app\.js|content\.js|style\.css|img\/(portada|tv|pareja|musica)\.webp)$/;
const appRoutes = /^\/(?:admin|archivo|contacto|privacidad|baja|seccion\/[a-z]+|nota\/[a-z0-9-]+)?$/;

createServer(async (req, res) => {
  const path = new URL(req.url, 'http://localhost').pathname.replace(/\/$/, '') || '/';
  const method = req.method;
  const config = store.get();
  const activeSession = session(req);
  try {
    if (req.headers['sec-fetch-site'] === 'cross-site' && !['GET', 'HEAD'].includes(method)) {
      throw new ResponseError(403, 'Solicitud de otro sitio.');
    }
    if (path === '/api/settings' && method === 'GET') return send(res, 200, publicSettings(config));
    if (path === '/api/session' && method === 'GET') return send(res, 200, { authenticated: !!activeSession });
    if (path === '/api/login' && method === 'POST') {
      const limitKey = throttle(req, 'login', 10);
      const data = await payload(req);
      if (typeof data?.password !== 'string' || !timingSafeEqual(hash(data.password), hash(password))) throw new ResponseError(401, 'La contraseña no coincide.');
      throttles.delete(limitKey);
      sessions.delete(activeSession);
      const token = randomBytes(32).toString('hex');
      sessions.set(token, Date.now() + sessionLife);
      return send(res, 200, { ok: true }, json, setCookie(req, token, sessionLife / 1000));
    }
    if (path === '/api/logout' && method === 'POST') {
      sessions.delete(activeSession);
      return send(res, 200, { ok: true }, json, setCookie(req, '', 0));
    }
    if (path === '/api/newsletter' && method === 'POST') {
      throttle(req, 'newsletter', 20);
      const address = email((await payload(req))?.email);
      await store.update(current => {
        if (current.subscribers.some(item => item.email === address)) return current;
        if (current.subscribers.length >= 20000) throw new ResponseError(503, 'El registro al boletín está momentáneamente cerrado.');
        return { ...current, subscribers: [...current.subscribers, { email: address, token: randomBytes(24).toString('hex'), createdAt: new Date().toISOString() }] };
      });
      return send(res, 200, { ok: true });
    }
    if (path === '/api/newsletter/unsubscribe' && method === 'POST') {
      const { token } = await payload(req) || {};
      if (typeof token !== 'string' || !/^[a-f0-9]{48}$/.test(token)) throw new ResponseError(400, 'El enlace de baja no es válido.');
      await store.update(current => {
        const remaining = current.subscribers.filter(item => item.token !== token);
        return remaining.length === current.subscribers.length ? current : { ...current, subscribers: remaining };
      });
      return send(res, 200, { ok: true });
    }
    if (path.startsWith('/api/admin/') && !activeSession) throw new ResponseError(401, 'Ingresá al panel para continuar.');
    if (path === '/api/admin/settings' && method === 'GET') {
      const { subscribers, ...editorial } = config;
      return send(res, 200, { ...editorial, articles: config.articles || demo, subscriberCount: subscribers.length });
    }
    if (path === '/api/admin/settings' && method === 'PUT') {
      const input = await payload(req);
      const next = await store.update(async current => {
        if (input?.revision !== current.revision) throw new ResponseError(409, 'Hay cambios más recientes en el servidor. Recargá el panel antes de volver a guardar.');
        return persistInlineMedia(normalize(input, current), saveMedia);
      });
      const { subscribers, ...editorial } = next;
      return send(res, 200, { ...editorial, subscriberCount: subscribers.length });
    }
    if (path === '/api/admin/media' && method === 'POST') {
      return send(res, 201, { url: await saveMedia((await payload(req))?.image) });
    }
    if (path === '/api/admin/media' && method === 'GET') {
      const files = await readdir(uploads).catch(error => { if (error.code === 'ENOENT') return []; throw error; });
      return send(res, 200, files.map(file => '/media/' + file).filter(file => mediaPattern.test(file)).sort());
    }
    if (path === '/api/admin/subscribers.csv' && method === 'GET') {
      return send(res, 200, newsletterCsv(config), 'text/csv; charset=utf-8', { 'Content-Disposition': 'attachment; filename="suscriptores.csv"' });
    }
    if (method === 'GET' || method === 'HEAD') {
      const media = path.match(mediaPattern);
      if (media || publicFiles.test(path)) {
        const file = media ? join(uploads, media[1] + '.' + media[2]) : new URL('public' + path, import.meta.url);
        const body = await readFile(file);
        return send(res, 200, method === 'HEAD' ? '' : body, mime[path.split('.').at(-1)], media ? { 'Cache-Control': 'public, max-age=31536000, immutable' } : {});
      }
      const visible = publicSettings(config);
      if (path === '/rss.xml' || path === '/sitemap.xml') {
        const feed = path === '/rss.xml';
        if (!site) return send(res, 503, 'Configurá SITE_URL para generar URLs absolutas.', 'text/plain; charset=utf-8');
        return send(res, 200, method === 'HEAD' ? '' : (feed ? rss(visible, site) : sitemap(visible, site)), feed ? 'application/rss+xml; charset=utf-8' : 'application/xml; charset=utf-8');
      }
      if (path === '/robots.txt') return send(res, 200, method === 'HEAD' ? '' : 'User-agent: *\nDisallow: /admin\nDisallow: /api/\n' + (site ? 'Sitemap: ' + site + '/sitemap.xml\n' : ''), 'text/plain; charset=utf-8');
      if (appRoutes.test(path)) return send(res, pageInfo(path, visible).found ? 200 : 404, method === 'HEAD' ? '' : html(template, path, visible, site), mime.html);
    }
    return send(res, 404, { error: 'Página no encontrada.' });
  } catch (error) {
    if (error instanceof ResponseError) return send(res, error.status, { error: error.message });
    if (error.code === 'ENOENT') return send(res, 404, { error: 'Archivo no encontrado.' });
    if (error.code) { console.error(error); return send(res, 500, { error: 'No se pudo completar la operación.' }); }
    return send(res, 400, { error: error.message });
  }
}).listen(port, '0.0.0.0', () => {
  console.log('La Escena en el puerto ' + port);
  if (!process.env.ADMIN_PASSWORD) console.log('Contraseña temporal del panel: ' + password);
});
