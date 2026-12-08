import { createHash } from 'node:crypto';
import { normalizeTheme } from './public/theme.js';
import { iconVersion } from './identity.mjs';
import { sections } from './public/content.js';

export const escape = (value = '') => String(value).replace(/[<>&"']/g, char => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&#39;' })[char]);
export const pages = { '/archivo': 'Archivo', '/contacto': 'Contacto', '/privacidad': 'Privacidad', '/baja': 'Baja del boletín', '/admin': 'Panel editorial' };
export function pageInfo(path, config) {
  const article = path.startsWith('/nota/') ? config.articles.find(note => '/nota/' + note.id === path) : null;
  const key = path.startsWith('/seccion/') ? path.split('/')[2] : '';
  const section = Object.hasOwn(sections, key) ? sections[key] : null;
  return { article, section, title: article?.title || section || pages[path] || (path === '/' ? '' : 'Página no encontrada'), found: Boolean(path === '/' || article || section || pages[path]) };
}
export function html(template, path, config, site) {
  const { article, section, title, found } = pageInfo(path, config);
  const label = title ? title + ' | ' + config.name : config.name + ' | Espectáculos y cultura pop';
  const description = article?.summary || config.description;
  const robots = !found || ['/admin', '/baja'].includes(path) ? '<meta name="robots" content="noindex">' : '';
  const canonical = site && found && !robots ? '<link rel="canonical" href="' + escape(site + path) + '"><meta property="og:url" content="' + escape(site + path) + '">' : '';
  const photo = site && article?.image?.startsWith('/') ? '<meta property="og:image" content="' + escape(site + article.image) + '">' : '';
  const structured = site && article ? '<script type="application/ld+json">' + JSON.stringify({
    '@context': 'https://schema.org', '@type': 'NewsArticle', headline: article.title, description,
    author: { '@type': article.author ? 'Person' : 'Organization', name: article.author || config.name },
    publisher: { '@type': 'Organization', name: config.name },
    datePublished: article.publishedAt || undefined, image: article.image?.startsWith('/') ? [site + article.image] : undefined,
    mainEntityOfPage: site + path
  }).replace(/</g, '\\u003c') + '</script>' : '';
  const collection = (section ? config.articles.filter(note => note.category === section) : config.articles).slice(0, 18);
  const showCollection = !title || section || path === '/archivo';
  const loadingBrand = config.logo
    ? '<img src="' + escape(config.logo) + '" alt="' + escape(config.name) + '">'
    : '<span class="brand-icon" aria-hidden="true">✦</span><span>' + escape(config.name) + '</span>';
  const loader = '<div id="navigation-progress" aria-hidden="true" hidden></div><div id="page-loader" class="page-loader" role="status" hidden><div class="page-loader-brand">' +
    loadingBrand + '</div><span>Cargando…</span><span class="loading-track" aria-hidden="true"></span></div>';
  const fallback = '<header class="wrap"><a href="/">' + escape(config.name) + '</a></header><main class="wrap inner"><h1>' + escape(title || config.name) + '</h1>' +
    (article ? '<p>' + escape(description) + '</p>' + article.body.split(/\n+/).map(p => '<p>' + escape(p) + '</p>').join('') : '') +
    (showCollection ? '<ul>' + collection.map(note => '<li><a href="/nota/' + note.id + '">' + escape(note.title) + '</a></li>').join('') + '</ul>' : '') +
    '</main>';
  const iconQuery = '?v=' + iconVersion(config.logo || '');
  const identity = '<link rel="icon" type="image/png" sizes="32x32" href="/favicon.png' + iconQuery + '">' +
    '<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png' + iconQuery + '">' +
    '<meta name="apple-mobile-web-app-title" content="' + escape(config.name) + '"><meta name="application-name" content="' + escape(config.name) + '">';
  const publicPage = path !== '/admin';
  const theme = normalizeTheme(config.theme);
  const themeVersion = createHash('sha256').update(JSON.stringify(theme)).digest('hex').slice(0, 16);
  return template.replace('<!--HEAD-->', () => '<title>' + escape(label) + '</title><meta name="description" content="' + escape(description) + '"><meta property="og:title" content="' + escape(label) + '"><meta property="og:description" content="' + escape(description) + '"><meta property="og:type" content="' + (article ? 'article' : 'website') + '"><link rel="alternate" type="application/rss+xml" title="RSS" href="/rss.xml">' + robots + canonical + photo + structured + identity + '<meta name="theme-color" content="' + (publicPage ? theme.colors.accent : '#651cde') + '">')
    .replace('<!--THEME_CLASS-->', publicPage ? ' class="portal-theme"' : '')
    .replace('<!--THEME_CSS-->', publicPage ? '<link rel="stylesheet" href="/tema.css?v=' + themeVersion + '">' : '')
    .replace('<!--LOADER-->', () => loader)
    .replace('<!--CONTENT-->', () => fallback);
}

const element = (name, value) => '<' + name + '>' + escape(value) + '</' + name + '>';
export function sitemap(config, site) {
  const urls = ['/', '/archivo', '/contacto', '/privacidad', ...Object.keys(sections).map(key => '/seccion/' + key), ...config.articles.map(note => '/nota/' + note.id)];
  return '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' + urls.map(url => '<url>' + element('loc', site + url) + '</url>').join('') + '</urlset>';
}
export function rss(config, site) {
  const items = [...config.articles].sort((a, b) => (Date.parse(b.publishedAt) || 0) - (Date.parse(a.publishedAt) || 0)).slice(0, 30);
  return '<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel>' + element('title', config.name) + element('link', site) + element('description', config.description) + element('language', 'es-AR') +
    items.map(note => {
      const url = site + '/nota/' + note.id;
      return '<item>' + element('title', note.title) + element('link', url) + element('guid', url) + element('description', note.summary) + element('category', note.category) + (note.publishedAt ? element('pubDate', new Date(note.publishedAt).toUTCString()) : '') + '</item>';
    }).join('') + '</channel></rss>';
}
