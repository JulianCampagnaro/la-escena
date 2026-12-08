import { createHash, randomBytes } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { defaultTheme, normalizeTheme } from './public/theme.js';
import { adPlacements, campaignPlacements, demo, published, sections } from './public/content.js';

export const mediaPattern = /^\/media\/([a-f0-9]{64})\.(png|jpg|webp|gif)$/;
export const videoPattern = /^\/media\/([a-f0-9]{64})\.(mp4|webm)$/;
const videoDataPattern = /^data:video\/(mp4|webm);base64,([A-Za-z0-9+/]+={0,2})$/;
const samplePattern = /^\/img\/(portada|tv|pareja|musica)\.webp$/;
const dataPattern = /^data:image\/(png|jpeg|webp|gif);base64,([A-Za-z0-9+/]+={0,2})$/;
const clean = (value, max) => typeof value === 'string' ? value.trim().slice(0, max) : '';
export const initial = {
  revision: 0, name: 'La Escena', description: 'Noticias de espectáculos, televisión, música y tendencias.',
  contact: '', logo: '', socials: { Instagram: '', TikTok: '', YouTube: '', Facebook: '' },
  ad: { enabled: false, placement: 'popup', title: '', description: '', image: '', url: '', button: '', delay: 4, frequency: 'session' },
  theme: defaultTheme, campaigns: [], articles: null, subscribers: [], accounts: []
};

function link(value) {
  if (!value) return '';
  let url;
  try { url = new URL(clean(value, 2048)); } catch {}
  if (!url || !['https:', 'http:'].includes(url.protocol) || url.username || url.password) throw new Error('Ingresá enlaces válidos que empiecen con https:// o http://.');
  return url.href;
}
function image(value) {
  if (!value) return '';
  if (typeof value !== 'string' || !(samplePattern.test(value) || mediaPattern.test(value) || (value.length <= 2_800_000 && dataPattern.test(value)))) throw new Error('Seleccioná una imagen válida.');
  return value;
}
export const email = value => {
  const address = clean(value, 254).toLowerCase();
  if (!/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(address)) throw new Error('Ingresá un correo válido.');
  return address;
};

function normalizeAd(ad, previous, placements) {
  if (ad.enabled && !clean(ad.title, 100)) throw new Error('Agregá un título para activar la publicidad.');
  const nextAd = {
    enabled: !!ad.enabled, placement: ['banner', 'both', ...campaignPlacements].includes(ad.placement) ? ad.placement : 'popup',
    title: clean(ad.title, 100), description: clean(ad.description, 500), image: videoPattern.test(ad.image) ? ad.image : image(ad.image),
    url: link(ad.url), button: clean(ad.button, 50), delay: Math.max(0, Math.min(60, Number(ad.delay) || 0)),
    frequency: ['session', 'day', 'always'].includes(ad.frequency) ? ad.frequency : 'session'
  };
  nextAd.targets = Array.isArray(ad.targets) ? [...new Set(ad.targets.filter(target => ['inicio', ...Object.keys(sections)].includes(target)))].sort() : [];
  if (placements) nextAd.placements = placements;
  const unchanged = previous && Object.entries(nextAd).every(([key, value]) => {
    const prior = key === 'placements' ? adPlacements(previous) : key === 'targets' ? previous.targets || [] : previous[key];
    return JSON.stringify(prior) === JSON.stringify(value);
  });
  nextAd.revision = unchanged ? previous.revision : randomBytes(8).toString('hex');
  return nextAd;
}

export function normalize(input, current) {
  if (!input || typeof input !== 'object') throw new Error('El formulario no tiene el formato esperado.');
  const ad = input.ad || {};
  const articles = Array.isArray(input.articles) ? input.articles : null;
  if (articles && articles.length > 500) throw new Error('La edición admite hasta 500 notas.');
  const ids = new Set();
  const owners = new Map((current.articles || []).map(note => [note.id, note.ownerId]));
  const notes = articles?.map(article => {
    const id = clean(article.id, 80);
    const title = clean(article.title, 180);
    const category = clean(article.category, 30);
    if (!/^[a-z0-9-]+$/.test(id) || ids.has(id) || !title || !Object.values(sections).includes(category)) throw new Error('Revisá el título, la sección y el identificador de cada nota.');
    ids.add(id);
    const status = ['published', 'draft', 'scheduled'].includes(article.status) ? article.status : 'published';
    const timestamp = Date.parse(article.publishedAt);
    if (status === 'scheduled' && !Number.isFinite(timestamp)) throw new Error('Elegí fecha y hora para programar «' + title + '».');
    return {
      id, title, category, status, ownerId: owners.get(id) || '', publishedAt: Number.isFinite(timestamp) ? new Date(timestamp).toISOString() : '',
      author: clean(article.author, 100), imageAlt: clean(article.imageAlt, 180), imageCredit: clean(article.imageCredit, 100),
      tags: clean(article.tags, 200).split(',').map(tag => tag.trim()).filter(Boolean).join(', '),
      summary: clean(article.summary, 350), body: clean(article.body, 16000), image: image(article.image),
      time: clean(article.time, 45), label: clean(article.label, 30)
    };
  });
  const nextAd = normalizeAd(ad, current.ad);
  const campaigns = Array.isArray(input.campaigns) ? input.campaigns : current.campaigns;
  if (campaigns.length > 25) throw new Error('Podés guardar hasta 25 campañas por sección.');
  const campaignIds = new Set();
  const nextCampaigns = campaigns.map(campaign => {
    const id = clean(campaign.id, 80);
    if (!/^[a-z0-9-]+$/.test(id) || campaignIds.has(id)) throw new Error('Identificador de campaña inválido.');
    campaignIds.add(id);
    const requested = adPlacements(campaign);
    if (requested.some(format => !campaignPlacements.includes(format))) throw new Error('Elegí un formato válido para la campaña.');
    const placements = campaignPlacements.filter(format => requested.includes(format));
    if (campaign.enabled && !placements.length) throw new Error('Elegí al menos una ubicación para activar la campaña.');
    const previous = current.campaigns.find(item => item.id === id);
    const next = normalizeAd({ ...campaign, placement: placements[0] }, previous, placements);
    if (next.enabled && !next.targets.length) throw new Error('Seleccioná al menos una sección o la portada para activar la campaña.');
    return { ...next, id };
  });
  return {
    ...current, revision: current.revision + 1,
    name: clean(input.name, 65) || initial.name, description: clean(input.description, 250) || initial.description,
    contact: input.contact ? email(input.contact) : '', logo: image(input.logo),
    socials: Object.fromEntries(Object.keys(initial.socials).map(name => [name, link(input.socials?.[name])])),
    theme: normalizeTheme(input.theme ?? current.theme),
    ad: nextAd, campaigns: nextCampaigns, articles: notes || null
  };
}
export function publicSettings(config) {
  const { subscribers, accounts, revision, ...visible } = config;
  return { ...visible, articles: published(config.articles || demo).map(({ ownerId, ...note }) => note), campaigns: (config.campaigns || []).filter(item => item.enabled), ad: config.ad.enabled ? config.ad : { enabled: false } };
}

export async function loadStore(directory) {
  const file = join(directory, 'settings.json');
  let state = initial;
  try { state = { ...initial, ...JSON.parse(await readFile(file, 'utf8')) }; }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
  let pending = Promise.resolve();
  return {
    get: () => state,
    update(change) {
      const operation = pending.then(async () => {
        const next = await change(state);
        if (next === state) return state;
        await mkdir(directory, { recursive: true });
        await writeFile(file + '.tmp', JSON.stringify(next, null, 2), { mode: 0o600 });
        await rename(file + '.tmp', file);
        state = next;
        return state;
      });
      pending = operation.catch(() => {});
      return operation;
    }
  };
}

export function decodeMedia(data) {
  const [, format, encoded] = typeof data === 'string' ? (data.match(dataPattern) || []) : [];
  if (!encoded || encoded.length > 2_666_668) throw new Error('Usá PNG, JPG, WebP o GIF de hasta 2 MB.');
  const bytes = Buffer.from(encoded, 'base64');
  const signature = bytes.subarray(0, 12);
  const valid = {
    png: signature.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex')),
    jpeg: signature.subarray(0, 3).equals(Buffer.from('ffd8ff', 'hex')),
    webp: signature.toString('ascii', 0, 4) === 'RIFF' && signature.toString('ascii', 8, 12) === 'WEBP',
    gif: ['GIF87a', 'GIF89a'].includes(signature.toString('ascii', 0, 6))
  };
  if (!valid[format] || bytes.length > 2_000_000) throw new Error('El contenido de la imagen no coincide con un formato admitido.');
  return { bytes, filename: createHash('sha256').update(bytes).digest('hex') + '.' + (format === 'jpeg' ? 'jpg' : format) };
}

export function decodeVideo(data) {
  const [, format, encoded] = typeof data === 'string' ? (data.match(videoDataPattern) || []) : [];
  if (!encoded || encoded.length > 3_333_336) throw new Error('Usá MP4 o WebM de hasta 2,5 MB.');
  const bytes = Buffer.from(encoded, 'base64');
  const mp4 = bytes.length >= 24 && bytes.toString('ascii', 4, 8) === 'ftyp' &&
    bytes.readUInt32BE(0) >= 16 && bytes.readUInt32BE(0) <= bytes.length;
  const webm = bytes.subarray(0, 4).equals(Buffer.from('1a45dfa3', 'hex')) &&
    bytes.subarray(0, 128).includes(Buffer.from('4282847765626d', 'hex'));
  if (bytes.length > 2_500_000 || !(format === 'mp4' ? mp4 : webm)) {
    throw new Error('El archivo no corresponde a un video MP4 o WebM válido.');
  }
  return { bytes, filename: createHash('sha256').update(bytes).digest('hex') + '.' + format };
}

export async function persistInlineMedia(config, save) {
  const persist = value => value.startsWith('data:') ? save(value) : value;
  return {
    ...config,
    logo: await persist(config.logo),
    ad: { ...config.ad, image: await persist(config.ad.image) },
    campaigns: await Promise.all(config.campaigns.map(async campaign => ({ ...campaign, image: await persist(campaign.image) }))),
    articles: config.articles && await Promise.all(config.articles.map(async article => ({ ...article, image: await persist(article.image) })))
  };
}
