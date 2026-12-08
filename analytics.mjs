import { loadStore, publicSettings } from './editorial.mjs';
import { sections, adPlacements } from './public/content.js';

const dayFormat = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Argentina/Buenos_Aires', year: 'numeric', month: '2-digit', day: '2-digit' });
export const analyticsDay = () => dayFormat.format(new Date());
export function analyticsStart(day, days) {
  const date = new Date(day + 'T00:00:00Z');
  date.setUTCDate(date.getUTCDate() - days + 1);
  return date.toISOString().slice(0, 10);
}

const pages = new Map([
  ['/', 'Portada'], ['/archivo', 'Archivo'], ['/contacto', 'Contacto'], ['/privacidad', 'Privacidad'], ['/rss.xml', 'RSS'],
  ...Object.entries(sections).map(([key, title]) => ['/seccion/' + key, title])
]);
const actions = new Map([
  ['search', 'Abrir el buscador'], ['search-submit', 'Buscar en el archivo'], ['latest', 'Ver lo último'],
  ['share', 'Copiar enlace de una nota'], ['whatsapp', 'Compartir por WhatsApp'], ['email', 'Abrir el correo de contacto'],
  ['newsletter', 'Suscribirse al boletín'], ['instagram', 'Instagram'], ['tiktok', 'TikTok'], ['youtube', 'YouTube'], ['facebook', 'Facebook']
]);

export function analyticsCounters(events, config) {
  const visible = publicSettings(config);
  const notes = new Map(visible.articles.map(note => ['/nota/' + note.id, note.title]));
  const ads = new Map(visible.campaigns.map(ad => [ad.id, { title: ad.title, placements: adPlacements(ad) }]));
  if (visible.ad.enabled) ads.set('@general', {
    title: visible.ad.title,
    placements: visible.ad.placement === 'both' ? ['popup', 'banner'] : [visible.ad.placement || 'popup']
  });
  const counters = new Map();
  for (const event of events) {
    if (!event || typeof event.target !== 'string' || event.target.length > 90) continue;
    const { type, target } = event;
    let group;
    let label;
    let placement = '';
    if (type === 'view' || type === 'click') {
      group = notes.has(target) ? 'notes' : 'pages';
      label = notes.get(target) || pages.get(target);
      if (type === 'view' && target === '/rss.xml') continue;
    } else if (type === 'action') {
      group = 'actions';
      label = actions.get(target);
    } else if (type === 'impression' || type === 'ad_click') {
      const ad = ads.get(target);
      if (!ad?.placements.includes(event.placement)) continue;
      group = 'ads';
      placement = event.placement;
      label = ad.title;
    }
    if (!label) continue;
    const row = { type, target, placement, group, label, total: 1 };
    const key = JSON.stringify([type, target, placement, group]);
    if (counters.has(key)) counters.get(key).total++;
    else counters.set(key, row);
  }
  return [...counters.values()];
}

export async function localAnalytics(directory) {
  const state = await loadStore(directory);
  return {
    async add(day, rows) {
      await state.update(current => {
        const counts = { ...(current.counts || {}) };
        for (const row of rows) {
          const key = JSON.stringify([day, row.type, row.target, row.placement, row.group]);
          counts[key] = { ...row, day, total: row.total + (counts[key]?.total || 0) };
        }
        return { counts };
      });
    },
    async read(since) { return Object.values(state.get().counts || {}).filter(row => row.day >= since); }
  };
}

export function analyticsReport(rows, days) {
  const today = analyticsDay();
  const first = analyticsStart(today, days);
  const series = new Map();
  for (let i = days; i > 0; i--) {
    const day = analyticsStart(today, i);
    series.set(day, { day, views: 0, clicks: 0, impressions: 0, adClicks: 0 });
  }
  const totals = { views: 0, clicks: 0, impressions: 0, adClicks: 0 };
  const entries = new Map();
  const fields = { view: 'views', click: 'clicks', action: 'clicks', impression: 'impressions', ad_click: 'adClicks' };
  for (const row of rows) {
    const field = fields[row.type];
    const point = series.get(row.day);
    if (!field || !point) continue;
    const key = JSON.stringify([row.group, row.target, row.placement]);
    const entry = entries.get(key) || { group: row.group, target: row.target, label: row.label, placement: row.placement,
      views: 0, clicks: 0, impressions: 0, adClicks: 0, last: '' };
    if (row.day >= entry.last) { entry.label = row.label; entry.last = row.day; }
    entry[field] += row.total;
    entries.set(key, entry);
    totals[field] += row.total;
    point[field] += row.total;
  }
  return { first, today, totals, series: [...series.values()],
    entries: [...entries.values()].map(({ last, ...entry }) => entry) };
}
