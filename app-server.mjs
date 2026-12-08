import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { demo } from './public/content.js';
import { email, mediaPattern, normalize, persistInlineMedia, publicSettings, videoPattern } from './editorial.mjs';
import { html, pageInfo, rss, sitemap } from './seo.mjs';
import { runtime } from './runtime.mjs';
import { mediaTypes } from './media.mjs';
import template, { bootScript } from './template.mjs';
import { themeVariables } from './public/theme.js';
import { siteIcon } from './identity.mjs';
import { analyticsCounters, analyticsDay, analyticsReport, analyticsStart } from './analytics.mjs';
import { accountChanges, accountView, passwordMatches, username } from './accounts.mjs';

export const password = process.env.ADMIN_PASSWORD || randomBytes(12).toString('hex');
const productionHost = process.env.VERCEL_PROJECT_PRODUCTION_URL;
const siteUrl = process.env.SITE_URL || (productionHost && 'https://' + productionHost);
const site = siteUrl ? new URL(siteUrl).origin : '';
if (site && !/^https?:\/\//.test(site)) throw new Error('SITE_URL debe empezar con http:// o https://.');
const { store, sessions, limits, media, analytics } = await runtime(process.env);
const mime = { html: 'text/html; charset=utf-8', css: 'text/css; charset=utf-8', js: 'text/javascript; charset=utf-8', ...mediaTypes };
const json = 'application/json; charset=utf-8';
const sessionLife = 8 * 3600000;
const cookieKey = 'la_escena_session';
const bootHash = createHash('sha256').update(bootScript).digest('base64');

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
    'Content-Security-Policy': "default-src 'self'; script-src 'self' 'sha256-" + bootHash + "'; style-src 'self'; img-src 'self' data: https://*.public.blob.vercel-storage.com; media-src 'self' https://*.public.blob.vercel-storage.com; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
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
const rootUser = { username: '', name: 'Administración principal', role: 'admin', active: true };
function tokenHash(token, account) {
  return createHmac('sha256', account.passwordHash || password).update(account.username ? account.username + '|' + account.sessionVersion + '|' + token : token).digest('hex');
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
async function currentSession(req) {
  const cookie = req.headers.cookie?.split(';').map(item => item.trim()).find(item => item.startsWith(cookieKey + '='));
  const value = cookie?.slice(cookieKey.length + 1) || '';
  const match = value.match(/^([a-z0-9._-]{3,40})~([a-f0-9]{64})$/);
  if (!match && !/^[a-f0-9]{64}$/.test(value)) return null;
  const account = match ? (await store.get()).accounts.find(item => item.username === match[1]) : rootUser;
  if (!account?.active) return null;
  const key = tokenHash(match?.[2] || value, account);
  return await sessions.has(key) ? { account, key } : null;
}

function verifyActor(state, actor) {
  if (!actor.username) return;
  const current = state.accounts.find(item => item.username === actor.username);
  if (!current?.active || current.role !== actor.role || current.sessionVersion !== actor.sessionVersion) {
    throw new ResponseError(403, 'Tu acceso cambió. Volvé a iniciar sesión.');
  }
}

function canEditDraft(note, actor) {
  return note.status === 'draft' && note.ownerId === actor.username;
}
function panelSettings(config, actor) {
  const { subscribers, accounts, ...editorial } = config;
  const notes = config.articles || demo;
  if (actor.role === 'admin') return { ...editorial, articles: notes, actor: accountView(actor), subscriberCount: subscribers.length };
  return {
    revision: config.revision, name: config.name, logo: config.logo, socials: config.socials,
    articles: actor.role === 'author' ? notes.filter(note => canEditDraft(note, actor)) : notes,
    actor: accountView(actor)
  };
}
function editableInput(input, snapshot, actor) {
  if (actor.role === 'admin') return input;
  if (!Array.isArray(input?.articles)) throw new ResponseError(400, 'Ingresá una lista de notas.');
  if (actor.role === 'editor') return { ...snapshot, articles: input.articles };
  const notes = snapshot.articles || demo;
  const byId = new Map(notes.map(note => [note.id, note]));
  const drafts = new Map();
  for (const draft of input.articles) {
    if (!draft || draft.status !== 'draft' || drafts.has(draft.id) ||
        (byId.has(draft.id) && !canEditDraft(byId.get(draft.id), actor))) {
      throw new ResponseError(403, 'Los autores solo pueden guardar sus propios borradores.');
    }
    drafts.set(draft.id, draft);
  }
  const retained = notes.flatMap(note => {
    if (!canEditDraft(note, actor)) return [note];
    const draft = drafts.get(note.id);
    drafts.delete(note.id);
    return draft ? [draft] : [];
  });
  return { ...snapshot, articles: [...retained, ...drafts.values()] };
}
function setCookie(req, token, age) {
  const secure = site.startsWith('https:') || req.socket.encrypted || req.headers['x-forwarded-proto'] === 'https';
  return { 'Set-Cookie': cookieKey + '=' + token + '; Path=/; HttpOnly; SameSite=Strict; Max-Age=' + age + (secure ? '; Secure' : '') };
}
const hash = value => createHash('sha256').update(value).digest();
async function payload(req, maxSize = 4_000_000) {
  if (!req.headers['content-type']?.startsWith('application/json')) throw new ResponseError(415, 'Se esperaba un formulario JSON.');
  if (Number(req.headers['content-length']) > maxSize) throw new ResponseError(413, 'El formulario supera el tamaño permitido.');
  const chunks = [];
  let size = 0;
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > maxSize) { req.resume(); throw new ResponseError(413, 'El formulario supera el tamaño permitido.'); }
    chunks.push(chunk);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString()); }
  catch { throw new ResponseError(400, 'El formulario no tiene el formato esperado.'); }
}
const csvCell = raw => '"' + String(raw).replace(/^[=+@\-\t\r\n]/, char => "'" + char).replace(/"/g, '""') + '"';
function newsletterCsv(config) {
  return ['correo,fecha,baja', ...config.subscribers.map(item => [item.email, item.createdAt, site + '/baja?token=' + item.token].map(csvCell).join(','))].join('\r\n');
}
function statisticsCsv(report) {
  const metrics = item => [item.views, item.clicks, item.impressions, item.adClicks];
  const groups = { notes: 'Notas', pages: 'Páginas y secciones', actions: 'Enlaces y acciones', ads: 'Publicidad' };
  const slots = { popup: 'Popup de entrada', top: 'Banner superior', left: 'Lateral izquierdo', right: 'Lateral derecho',
    below: 'Debajo del contenido', sticky: 'Barra inferior fija', banner: 'Banner de portada' };
  const rows = [
    ['Tipo', 'Desde', 'Hasta', 'Grupo', 'Contenido', 'Ubicación', 'Vistas', 'Clics en contenido', 'Impresiones', 'Clics en anuncios', 'CTR (%)'],
    ['Total', report.first, report.today, '', '', '', ...metrics(report.totals), ''],
    ...report.series.map(item => ['Día', item.day, item.day, '', '', '', ...metrics(item), '']),
    ...report.entries.map(item => ['Detalle', report.first, report.today, groups[item.group], item.label, slots[item.placement] || '',
      ...metrics(item), item.impressions ? (100 * item.adClicks / item.impressions).toFixed(2).replace('.', ',') : ''])
  ];
  return '\uFEFF' + rows.map(row => row.map(csvCell).join(';')).join('\r\n') + '\r\n';
}
const publicFiles = /^\/(app\.js|content\.js|theme\.js|style\.css|img\/(portada|tv|pareja|musica)\.webp)$/;
const appRoutes = /^\/(?:admin|archivo|contacto|privacidad|baja|seccion\/[a-z]+|nota\/[a-z0-9-]+)?$/;

export async function handleRequest(req, res, requestPath = new URL(req.url, 'http://localhost').pathname) {
  const path = requestPath.replace(/\/$/, '') || '/';
  const method = req.method;
  try {
    if (!['GET', 'HEAD'].includes(method) && !sameOrigin(req)) {
      throw new ResponseError(403, 'Solicitud de otro sitio.');
    }
    const session = ['/api/session', '/api/login', '/api/logout'].includes(path) || path.startsWith('/api/admin/')
      ? await currentSession(req) : null;
    if (path === '/api/settings' && method === 'GET') return send(res, 200, publicSettings(await store.get()));
    if (path === '/api/session' && method === 'GET') return send(res, 200, { authenticated: !!session });
    if (path === '/api/login' && method === 'POST') {
      const limitKey = await throttle(req, 'login', 10);
      const data = await payload(req);
      const user = username(data?.username);
      const account = user ? (await store.get()).accounts.find(item => item.username === user) : rootUser;
      const valid = user ? await passwordMatches(data?.password, account) :
        typeof data?.password === 'string' && data.password.length <= 256 && timingSafeEqual(hash(data.password), hash(password));
      if (!valid) throw new ResponseError(401, user ? 'El usuario o la contraseña no coinciden.' : 'La contraseña no coincide.');
      await limits.reset(limitKey);
      if (session) await sessions.remove(session.key);
      const token = randomBytes(32).toString('hex');
      await sessions.add(tokenHash(token, account), Date.now() + sessionLife);
      return send(res, 200, { ok: true }, json, setCookie(req, user ? user + '~' + token : token, sessionLife / 1000));
    }
    if (path === '/api/logout' && method === 'POST') {
      if (session) await sessions.remove(session.key);
      return send(res, 200, { ok: true }, json, setCookie(req, '', 0));
    }
    if (path === '/api/analytics' && method === 'POST') {
      if (req.headers.dnt === '1' || req.headers['sec-gpc'] === '1') return send(res, 202, { ok: true });
      if (Number(req.headers['content-length']) > 8192) throw new ResponseError(413, 'El lote de estadísticas es demasiado grande.');
      const events = (await payload(req, 8192))?.events;
      if (!Array.isArray(events) || !events.length || events.length > 32) throw new ResponseError(400, 'Lote de estadísticas inválido.');
      await throttle(req, 'analytics', 180);
      const rows = analyticsCounters(events, await store.get());
      if (rows.length) await analytics.add(analyticsDay(), rows);
      return send(res, 202, { ok: true });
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
    const actor = session?.account;
    if (path.startsWith('/api/admin/') && !actor) throw new ResponseError(401, 'Ingresá al panel para continuar.');
    if (['/api/admin/accounts', '/api/admin/subscribers.csv', '/api/admin/analytics', '/api/admin/analytics.csv'].includes(path) && actor.role !== 'admin') {
      throw new ResponseError(403, 'Esta función requiere un administrador.');
    }
    if (['/api/admin/analytics', '/api/admin/analytics.csv'].includes(path) && method === 'GET') {
      const days = Number(new URL(req.url, 'http://localhost').searchParams.get('days'));
      const period = [7, 30, 90].includes(days) ? days : 30;
      const report = analyticsReport(await analytics.read(analyticsStart(analyticsDay(), period)), period);
      if (path.endsWith('.csv')) {
        return send(res, 200, statisticsCsv(report), 'text/csv; charset=utf-8', {
          'Content-Disposition': 'attachment; filename="la-escena-estadisticas-' + report.today + '.csv"'
        });
      }
      return send(res, 200, report);
    }
    if (path === '/api/admin/accounts' && method === 'GET') {
      return send(res, 200, (await store.get()).accounts.map(accountView));
    }
    if (path === '/api/admin/accounts' && ['POST', 'PUT'].includes(method)) {
      const changes = await accountChanges(await payload(req));
      const next = await store.update(current => {
        verifyActor(current, actor);
        const previous = current.accounts.find(account => account.username === changes.username);
        if (method === 'POST' && previous) throw new ResponseError(409, 'Ese usuario ya existe.');
        if (method === 'PUT' && !previous) throw new ResponseError(404, 'No se encontró la cuenta.');
        if (!previous && !changes.passwordHash) throw new ResponseError(400, 'Ingresá una contraseña inicial.');
        if (!previous && current.accounts.length >= 100) throw new ResponseError(400, 'Se alcanzó el límite de cuentas.');
        if (!previous || changes.role !== previous.role || changes.active !== previous.active || changes.passwordHash) {
          changes.sessionVersion = randomBytes(16).toString('hex');
        }
        const accounts = previous ? current.accounts.map(account => account === previous ? { ...previous, ...changes } : account) : [...current.accounts, changes];
        return { ...current, accounts };
      });
      return send(res, method === 'POST' ? 201 : 200, next.accounts.map(accountView));
    }
    if (path === '/api/admin/settings' && method === 'GET') {
      return send(res, 200, panelSettings(await store.get(), actor));
    }
    if (path === '/api/admin/settings' && method === 'PUT') {
      const input = await payload(req);
      function checkRevision(current) {
        verifyActor(current, actor);
        if (input?.revision !== current.revision) throw new ResponseError(409, 'Hay cambios más recientes en el servidor. Recargá el panel antes de volver a guardar.');
      }
      const snapshot = await store.get();
      checkRevision(snapshot);
      const editorialSettings = await persistInlineMedia(normalize(editableInput(input, snapshot, actor), snapshot), media.save);
      const oldIds = new Set((snapshot.articles || demo).map(note => note.id));
      for (const note of editorialSettings.articles || []) {
        if (!oldIds.has(note.id)) note.ownerId = actor.username;
      }
      const next = await store.update(current => {
        checkRevision(current);
        return { ...editorialSettings, subscribers: current.subscribers, accounts: current.accounts };
      });
      return send(res, 200, panelSettings(next, actor));
    }
    if (path === '/api/admin/media' && method === 'POST') {
      const input = await payload(req);
      if (input?.video !== undefined) {
        if (actor.role !== 'admin') throw new ResponseError(403, 'La carga de videos publicitarios requiere un administrador.');
        return send(res, 201, { url: await media.save(input.video, true) });
      }
      return send(res, 201, { url: await media.save(input?.image) });
    }
    if (path === '/api/admin/media' && method === 'GET') {
      const files = await media.list();
      return send(res, 200, files.map(file => '/media/' + file).filter(file => mediaPattern.test(file) || actor.role === 'admin' && videoPattern.test(file)).sort());
    }
    if (path === '/api/admin/subscribers.csv' && method === 'GET') {
      return send(res, 200, newsletterCsv(await store.get()), 'text/csv; charset=utf-8', { 'Content-Disposition': 'attachment; filename="suscriptores.csv"' });
    }
    if (method === 'GET' || method === 'HEAD') {
      if (path === '/tema.css') {
        const { theme } = await store.get();
        const rules = Object.entries(themeVariables(theme)).map(([name, value]) => name + ':' + value).join(';');
        return send(res, 200, method === 'HEAD' ? '' : '.portal-theme{' + rules + '}', mime.css, { 'Cache-Control': 'public, max-age=60' });
      }
      if (['/favicon.png', '/favicon.ico', '/apple-touch-icon.png'].includes(path)) {
        if (path === '/favicon.ico') return send(res, 302, '', 'text/plain; charset=utf-8', { Location: '/favicon.png' });
        if (method === 'HEAD') return send(res, 200, '', mime.png);
        const { logo } = await store.get();
        const { image, fallback } = await siteIcon(logo, path === '/apple-touch-icon.png' ? 180 : 32, media);
        return send(res, 200, image, mime.png, { 'Cache-Control': fallback ? 'no-store' : 'public, max-age=300' });
      }
      const video = path.match(videoPattern);
      const match = video || path.match(mediaPattern);
      if (match) {
        const file = await media.read(match[1] + '.' + match[2]);
        if (!file) throw new ResponseError(404, 'Archivo no encontrado.');
        const headers = { 'Cache-Control': 'public, max-age=31536000, immutable' };
        if (file.redirect) return send(res, 302, '', 'text/plain; charset=utf-8', { ...headers, Location: file.redirect });
        if (video && method === 'GET' && req.headers.range) {
          const range = req.headers.range.match(/^bytes=(\d*)-(\d*)$/);
          const size = file.body.length;
          const start = range?.[1] ? Number(range[1]) : Math.max(0, size - Number(range?.[2]));
          const end = range?.[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
          if (!range || !Number.isSafeInteger(start) || start > end) {
            return send(res, 416, '', mime[match[2]], { 'Content-Range': 'bytes */' + size });
          }
          return send(res, 206, file.body.subarray(start, end + 1), mime[match[2]], {
            ...headers, 'Accept-Ranges': 'bytes', 'Content-Range': 'bytes ' + start + '-' + end + '/' + size
          });
        }
        return send(res, 200, method === 'HEAD' ? '' : file.body, mime[match[2]], video ? {
          ...headers, 'Accept-Ranges': 'bytes', 'Content-Length': file.body.length
        } : headers);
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
