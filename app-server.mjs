import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { demo } from './public/content.js';
import { email, mediaPattern, normalize, persistInlineMedia, publicSettings } from './editorial.mjs';
import { html, pageInfo, rss, sitemap } from './seo.mjs';
import { runtime } from './runtime.mjs';
import { mediaTypes } from './media.mjs';
import template from './template.mjs';
import { siteIcon } from './identity.mjs';

export const password = process.env.ADMIN_PASSWORD || randomBytes(12).toString('hex');
const productionHost = process.env.VERCEL_PROJECT_PRODUCTION_URL;
const siteUrl = process.env.SITE_URL || (productionHost && 'https://' + productionHost);
const site = siteUrl ? new URL(siteUrl).origin : '';
if (site && !/^https?:\/\//.test(site)) throw new Error('SITE_URL debe empezar con http:// o https://.');
const { store, sessions, limits, media } = await runtime(process.env);
const mime = { html: 'text/html; charset=utf-8', css: 'text/css; charset=utf-8', js: 'text/javascript; charset=utf-8', ...mediaTypes };
const json = 'application/json; charset=utf-8';
const sessionLife = 8 * 3600000;
const cookieKey = 'la_escena_session';

class ResponseError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
function send(res, status, body, type = json, headers = {}) {
  res.writeHead(status, {
    'Content-Type': type, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'X-Frame-Options': 'DENY',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
    ...(process.env.VERCEL === '1' ? { 'Strict-Transport-Security': 'max-age=31536000' } : {}),
    'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: https://*.public.blob.vercel-storage.com; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
    ...headers
  });
  res.end(type === json ? JSON.stringify(body) : body);
}
async function throttle(req, action, max) {
  const forwarded = process.env.VERCEL === '1' ? req.headers['x-vercel-forwarded-for'] : '';
  const address = typeof forwarded === 'string' && forwarded.split(',')[0].trim();
  const key = action + ':' + hash(address || req.socket.remoteAddress || 'unknown').toString('hex');
  if (await limits.increment(key) > max) throw new ResponseError(429, 'Demasiados intentos. Volvé a probar más tarde.');
  return key;
}
function tokenHash(token) {
  return createHmac('sha256', password).update(token).digest('hex');
}
function sameOrigin(req) {
  if (req.headers['sec-fetch-site'] === 'cross-site') return false;
  if (!req.headers.origin) return true;
  try {
    const origin = new URL(req.headers.origin);
    return ['https:', 'http:'].includes(origin.protocol) && origin.host === req.headers.host;
  } catch {
    return false;
  }
}
function sessionKey(req) {
  const cookie = req.headers.cookie?.split(';').map(item => item.trim()).find(item => item.startsWith(cookieKey + '='));
  const token = cookie?.slice(cookieKey.length + 1);
  return token && /^[a-f0-9]{64}$/.test(token) ? tokenHash(token) : '';
}
function setCookie(req, token, age) {
  const secure = site.startsWith('https:') || req.socket.encrypted || req.headers['x-forwarded-proto'] === 'https';
  return { 'Set-Cookie': cookieKey + '=' + token + '; Path=/; HttpOnly; SameSite=Strict; Max-Age=' + age + (secure ? '; Secure' : '') };
}
const hash = value => createHash('sha256').update(value).digest();
async function payload(req) {
  if (!req.headers['content-type']?.startsWith('application/json')) throw new ResponseError(415, 'Se esperaba un formulario JSON.');
  if (Number(req.headers['content-length']) > 4_000_000) throw new ResponseError(413, 'El formulario supera el tamaño permitido.');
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
const csvCell = raw => '"' + String(raw).replace(/^[=+@\-\t\r\n]/, char => "'" + char).replace(/"/g, '""') + '"';
function newsletterCsv(config) {
  return ['correo,fecha,baja', ...config.subscribers.map(item => [item.email, item.createdAt, site + '/baja?token=' + item.token].map(csvCell).join(','))].join('\r\n');
}
const publicFiles = /^\/(app\.js|content\.js|style\.css|img\/(portada|tv|pareja|musica)\.webp)$/;
const appRoutes = /^\/(?:admin|archivo|contacto|privacidad|baja|seccion\/[a-z]+|nota\/[a-z0-9-]+)?$/;

export async function handleRequest(req, res, requestPath = new URL(req.url, 'http://localhost').pathname) {
  const path = requestPath.replace(/\/$/, '') || '/';
  const method = req.method;
  try {
    if (!['GET', 'HEAD'].includes(method) && !sameOrigin(req)) {
      throw new ResponseError(403, 'Solicitud de otro sitio.');
    }
    const key = sessionKey(req);
    if (path === '/api/settings' && method === 'GET') return send(res, 200, publicSettings(await store.get()));
    if (path === '/api/session' && method === 'GET') return send(res, 200, { authenticated: !!key && await sessions.has(key) });
    if (path === '/api/login' && method === 'POST') {
      const limitKey = await throttle(req, 'login', 10);
      const data = await payload(req);
      if (typeof data?.password !== 'string' || !timingSafeEqual(hash(data.password), hash(password))) throw new ResponseError(401, 'La contraseña no coincide.');
      await limits.reset(limitKey);
      if (key) await sessions.remove(key);
      const token = randomBytes(32).toString('hex');
      await sessions.add(tokenHash(token), Date.now() + sessionLife);
      return send(res, 200, { ok: true }, json, setCookie(req, token, sessionLife / 1000));
    }
    if (path === '/api/logout' && method === 'POST') {
      if (key) await sessions.remove(key);
      return send(res, 200, { ok: true }, json, setCookie(req, '', 0));
    }
    if (path === '/api/newsletter' && method === 'POST') {
      await throttle(req, 'newsletter', 20);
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
    if (path.startsWith('/api/admin/') && (!key || !await sessions.has(key))) throw new ResponseError(401, 'Ingresá al panel para continuar.');
    if (path === '/api/admin/settings' && method === 'GET') {
      const { subscribers, ...editorial } = await store.get();
      return send(res, 200, { ...editorial, articles: editorial.articles || demo, subscriberCount: subscribers.length });
    }
    if (path === '/api/admin/settings' && method === 'PUT') {
      const input = await payload(req);
      function checkRevision(current) {
        if (input?.revision !== current.revision) throw new ResponseError(409, 'Hay cambios más recientes en el servidor. Recargá el panel antes de volver a guardar.');
      }
      const snapshot = await store.get();
      checkRevision(snapshot);
      const editorialSettings = await persistInlineMedia(normalize(input, snapshot), media.save);
      const next = await store.update(current => {
        checkRevision(current);
        return { ...editorialSettings, subscribers: current.subscribers };
      });
      const { subscribers, ...editorial } = next;
      return send(res, 200, { ...editorial, subscriberCount: subscribers.length });
    }
    if (path === '/api/admin/media' && method === 'POST') {
      return send(res, 201, { url: await media.save((await payload(req))?.image) });
    }
    if (path === '/api/admin/media' && method === 'GET') {
      const files = await media.list();
      return send(res, 200, files.map(file => '/media/' + file).filter(file => mediaPattern.test(file)).sort());
    }
    if (path === '/api/admin/subscribers.csv' && method === 'GET') {
      return send(res, 200, newsletterCsv(await store.get()), 'text/csv; charset=utf-8', { 'Content-Disposition': 'attachment; filename="suscriptores.csv"' });
    }
    if (method === 'GET' || method === 'HEAD') {
      if (['/favicon.png', '/favicon.ico', '/apple-touch-icon.png'].includes(path)) {
        if (path === '/favicon.ico') return send(res, 302, '', 'text/plain; charset=utf-8', { Location: '/favicon.png' });
        if (method === 'HEAD') return send(res, 200, '', mime.png);
        const { logo } = await store.get();
        const { image, fallback } = await siteIcon(logo, path === '/apple-touch-icon.png' ? 180 : 32, media);
        return send(res, 200, image, mime.png, { 'Cache-Control': fallback ? 'no-store' : 'public, max-age=300' });
      }
      const match = path.match(mediaPattern);
      if (match) {
        const file = await media.read(match[1] + '.' + match[2]);
        if (!file) throw new ResponseError(404, 'Archivo no encontrado.');
        const headers = { 'Cache-Control': 'public, max-age=31536000, immutable' };
        if (file.redirect) return send(res, 302, '', 'text/plain; charset=utf-8', { ...headers, Location: file.redirect });
        return send(res, 200, method === 'HEAD' ? '' : file.body, mime[match[2]], headers);
      }
      if (publicFiles.test(path)) {
        const body = await readFile(new URL('public' + path, import.meta.url));
        return send(res, 200, method === 'HEAD' ? '' : body, mime[path.split('.').at(-1)]);
      }
      if (path === '/rss.xml' || path === '/sitemap.xml') {
        const visible = publicSettings(await store.get());
        const feed = path === '/rss.xml';
        if (!site) return send(res, 503, 'Configurá SITE_URL para generar URLs absolutas.', 'text/plain; charset=utf-8');
        return send(res, 200, method === 'HEAD' ? '' : (feed ? rss(visible, site) : sitemap(visible, site)), feed ? 'application/rss+xml; charset=utf-8' : 'application/xml; charset=utf-8');
      }
      if (path === '/robots.txt') return send(res, 200, method === 'HEAD' ? '' : 'User-agent: *\nDisallow: /admin\nDisallow: /api/\n' + (site ? 'Sitemap: ' + site + '/sitemap.xml\n' : ''), 'text/plain; charset=utf-8');
      if (appRoutes.test(path)) {
        const visible = publicSettings(await store.get());
        return send(res, pageInfo(path, visible).found ? 200 : 404, method === 'HEAD' ? '' : html(template, path, visible, site), mime.html);
      }
    }
    return send(res, 404, { error: 'Página no encontrada.' });
  } catch (error) {
    if (error instanceof ResponseError) return send(res, error.status, { error: error.message });
    if (error.code === 'ENOENT') return send(res, 404, { error: 'Archivo no encontrado.' });
    if (error.code) { console.error('La Escena:', error.code, error.name); return send(res, 500, { error: 'No se pudo completar la operación.' }); }
    return send(res, 400, { error: error.message });
  }
}
