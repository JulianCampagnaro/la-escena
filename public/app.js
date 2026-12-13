import { defaultTheme, normalizeTheme, themeColors, themeFonts, themeLevels, themeVariables, themeWarnings } from '/theme.js';
import { adPlacements, campaignPlacements, demo, sections } from "/content.js";
const root = document.querySelector('#app');
const modal = document.querySelector('#modal');
const icons = { search: '<circle cx="10.8" cy="10.8" r="6.4"/><path d="m16 16 4 4"/>', arrow: '<path d="M4 12h15m-6-6 6 6-6 6"/>', Instagram: '<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><path d="M17.5 6.5h.01"/>', TikTok: '<path d="M14 3v13a4 4 0 1 1-4-4m4-9c0 4 2.5 6 6 6"/>', YouTube: '<rect x="3" y="5" width="18" height="14" rx="4"/><path d="m10 9 5 3-5 3z"/>', Facebook: '<path d="M14 21V11h4m-7 0h3V7c0-2 1-3 3-3h2"/>', menu: '<path d="M4 6h16M4 12h16M4 18h16"/>', close: '<path d="m6 6 12 12M18 6 6 18"/>' };
const icon = name => '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + icons[name] + '</svg>';
const esc = (value = '') => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
let feedbackTimer;
function showFeedback(message, tone = 'success') {
  root.querySelector('.action-feedback')?.remove();
  clearTimeout(feedbackTimer);
  const toast = document.createElement('div');
  toast.className = 'action-feedback';
  toast.dataset.tone = tone;
  toast.setAttribute('role', 'status');
  const mark = document.createElement('span');
  mark.className = 'feedback-mark';
  mark.setAttribute('aria-hidden', 'true');
  mark.textContent = tone === 'success' ? '✓' : tone === 'error' ? '!' : '•';
  const text = document.createElement('span');
  toast.append(mark, text);
  root.append(toast);
  text.textContent = message;
  feedbackTimer = setTimeout(() => toast.remove(), tone === 'error' ? 4800 : 3400);
}
function startAction(button, label) {
  const content = button.innerHTML;
  const hadFocus = document.activeElement === button;
  const width = button.getBoundingClientRect().width;
  if (width) button.style.setProperty('--action-width', width + 'px');
  button.disabled = true;
  button.setAttribute('aria-busy', 'true');
  button.textContent = label;
  return ({ disabled = false } = {}) => {
    button.innerHTML = content;
    button.removeAttribute('aria-busy');
    button.style.removeProperty('--action-width');
    button.disabled = disabled;
    if (hadFocus && !disabled && button.isConnected && document.activeElement === document.body) {
      button.focus({ preventScroll: true });
    }
  };
}
function revealAction(element) {
  if (!element || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  element.getAnimations().filter(animation => animation.id === 'escena-reveal').forEach(animation => animation.cancel());
  const animation = element.animate([{ opacity: .65, transform: 'translateY(4px)' }, { opacity: 1, transform: 'none' }], {
    duration: 180, easing: 'cubic-bezier(.2,.75,.25,1)'
  });
  animation.id = 'escena-reveal';
}
function setOutcome(status, message, tone = 'success') {
  status.dataset.tone = tone;
  status.textContent = message;
  revealAction(status);
}
const request = async (url, method = 'GET', data, signal) => {
  const response = await fetch(url, { method, signal, ...(data ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) } : {}) });
  const result = await response.json();
  if (!response.ok) throw Object.assign(new Error(result.error), { status: response.status });
  return result;
};
let settings;
let articles;
const getRoute = url => url.pathname.split('/').filter(Boolean);
let route = getRoute(location);
let selected = '';
const isAdmin = route[0] === 'admin';
const siteName = () => settings.name || 'La Escena';
const brand = () => '<a href="/" aria-label="' + esc(siteName()) + ', inicio" class="brand">' + (settings.logo ? '<img src="' + esc(settings.logo) + '" alt="' + esc(siteName()) + '">' : '<span class="brand-icon">✦</span>' + (siteName() === 'La Escena' ? '<span>la<span class="accent">escena</span><b>.</b></span>' : '<span class="custom-brand">' + esc(siteName()) + '</span>')) + '</a>';
const socialLinks = () => Object.entries(settings.socials).map(([name, url]) => '<a aria-label="' + name + '" title="' + name + '" href="' + esc(url || ({ Instagram: 'https://www.instagram.com/', TikTok: 'https://www.tiktok.com/', YouTube: 'https://www.youtube.com/', Facebook: 'https://www.facebook.com/' })[name]) + '" target="_blank" rel="noopener noreferrer">' + icon(name) + '</a>').join('');
function header() {
  return '<div class="top"><div class="wrap"><span><i></i> ESPECTÁCULOS AL INSTANTE</span><div class="social">' + socialLinks() + '</div></div></div><header class="mast"><div class="wrap nav">' + brand() + '<nav aria-label="Secciones"><a href="/" ' + (!selected && !route.length ? 'class="active" aria-current="page"' : '') + '>Inicio</a>' + Object.entries(sections).map(([key, name]) => '<a href="/seccion/' + key + '" ' + (selected === name ? 'class="active" aria-current="page"' : '') + '>' + name + '</a>').join('') + '</nav><div class="actions"><button class="icon-button" id="search" aria-label="Buscar">' + icon('search') + '</button><button class="icon-button mobile" id="menu" aria-label="Abrir menú" aria-expanded="false">' + icon('menu') + '</button></div></div></header>';
}
const footer = () => '<footer><div class="wrap">' + brand() + '<span>© ' + new Date().getFullYear() + ' ' + esc(siteName()) + '</span><nav aria-label="Información"><a href="/archivo">Archivo</a><a href="/contacto">Contacto</a><a href="/privacidad">Privacidad</a><a href="/rss.xml">RSS</a><a href="/admin">Panel editorial</a></nav></div></footer>';
const media = (article, lazy = false) => article.image ? '<img ' + (lazy ? 'loading="lazy" ' : '') + 'src="' + esc(article.image) + '" alt="' + esc(article.imageAlt || '') + '">' : '';
const articleDate = article => article.publishedAt ? new Intl.DateTimeFormat('es-AR', { dateStyle: 'medium', timeZone: 'America/Argentina/Buenos_Aires' }).format(new Date(article.publishedAt)) : article.time;
const tag = article => '<span class="tag">' + esc(article.label || article.category) + '</span>';
const date = (value = new Date()) => new Intl.DateTimeFormat('es-AR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'America/Argentina/Buenos_Aires' }).format(value);
function hero(article, size) {
  return '<a class="feature ' + size + '" href="/nota/' + article.id + '">' + media(article) + '<div class="feature-copy">' + tag(article) + (size === 'lead' ? '<h1>' : '<h2>') + esc(article.title) + (size === 'lead' ? '</h1><p>' + esc(article.summary) + '</p>' : '</h2>') + '</div>' + (size === 'lead' ? '<span class="feature-arrow">' + icon('arrow') + '</span>' : '') + '</a>';
}
function card(article) {
  return '<article class="card"><a href="/nota/' + article.id + '"><div class="card-image">' + media(article, true) + '</div><div class="card-meta"><b>' + esc(article.category) + '</b><span>' + esc(articleDate(article)) + '</span></div><h3>' + esc(article.title) + '</h3><p>' + esc(article.summary) + '</p></a></article>';
}
function home() {
  if (!articles.length) return '<main class="wrap inner"><h1>En primera plana<em>.</em></h1><p>Todavía no hay notas publicadas.</p>' + newsletter() + '</main>';
  const headline = articles[1] || articles[0];
  const extra = articles.slice(1, 3);
  return '<div class="ticker"><div class="wrap"><b><i></i> EN TENDENCIA</b><a href="/nota/' + headline.id + '">' + esc(headline.title) + '</a><time>' + date() + '</time></div></div><main class="wrap home"><div class="section-heading"><div><p class="eyebrow"><span></span> EL FOCO DEL DÍA</p><h2>En primera <em>plana.</em></h2></div><a class="pill" href="#ultimas">Ver lo último ' + icon('arrow') + '</a></div><div class="hero ' + (extra.length ? '' : 'solo') + '">' + hero(articles[0], 'lead') + (extra.length ? '<div class="side">' + extra.map(article => hero(article, 'secondary')).join('') + '</div>' : '') + '</div><section id="ultimas"><div class="section-heading lower"><div><p class="eyebrow"><span></span> ACTUALIDAD</p><h2>Lo <em>último.</em></h2></div><p class="section-note">Espectáculos, tele y cultura pop</p></div><div class="cards">' + articles.slice(1, 7).map(card).join('') + (articles.length === 1 ? card(articles[0]) : '') + '</div><p><a class="pill" href="/archivo">Ver el archivo ' + icon('arrow') + '</a></p></section>' + (settings.ad.enabled && ['banner', 'both'].includes(settings.ad.placement) ? '<aside class="ad-banner">' + adMarkup(settings.ad) + '</aside>' : '') + newsletter() + '</main>';
}
function category() {
  const matches = articles.filter(article => article.category === selected);
  return '<main class="wrap inner"><p class="eyebrow"><span></span> SECCIONES</p><h1>' + esc(selected) + '<em>.</em></h1>' + (matches.length ? '<div class="cards">' + matches.map(card).join('') + '</div>' : '<p>Todavía no hay notas en esta sección.</p>') + '</main>';
}
function story(article, preview = false) {
  if (!article) return '<main class="wrap inner"><h1>Página no encontrada</h1><a class="pill" href="/">Volver a inicio</a></main>';
  const tags = (article.tags || '').split(',').map(tag => tag.trim()).filter(Boolean);
  const related = articles.filter(note => note.id !== article.id && note.category === article.category).slice(0, 3);
  return '<main class="wrap article">' + (preview ? '' : '<a class="back" href="/">← Volver a la portada</a>') + '<p class="eyebrow"><span></span> ' + esc(article.category) + '</p><h1>' + esc(article.title) + '</h1><p class="dek">' + esc(article.summary) + '</p><p class="byline">' + esc(article.author || 'Redacción ' + siteName()) + ' · ' + esc(articleDate(article)) + '</p>' + (article.image ? '<figure class="article-image">' + media(article) + (article.imageCredit ? '<figcaption>' + esc(article.imageCredit) + '</figcaption>' : '') + '</figure>' : '') + '<div class="prose">' + article.body.split(/\n+/).filter(Boolean).map(paragraph => '<p>' + esc(paragraph) + '</p>').join('') + '</div>' + (preview ? '' : '<div class="story-actions">' + tags.map(tag => '<a class="pill" href="/archivo?q=' + encodeURIComponent(tag) + '">' + esc(tag) + '</a>').join('') + '<button class="pill" id="share">Copiar enlace</button><a class="pill" target="_blank" rel="noopener noreferrer" href="https://wa.me/?text=' + encodeURIComponent(article.title + ' ' + location.href) + '">WhatsApp</a></div>' + (related.length ? '<section><h2>También te puede interesar</h2><div class="cards">' + related.map(card).join('') + '</div></section>' : '')) + '</main>';
}
const normalized = term => term.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '');
function archive() {
  const params = new URLSearchParams(location.search);
  const query = params.get('q') || '';
  const category = params.get('categoria') || '';
  const matches = articles.filter(note => (!category || note.category === category) &&
    normalized([note.title, note.summary, note.author, note.tags, note.category].join(' ')).includes(normalized(query.trim())));
  const sorted = [...matches].sort((a, b) => (Date.parse(b.publishedAt) || 0) - (Date.parse(a.publishedAt) || 0));
  const last = Math.max(1, Math.ceil(sorted.length / 12));
  const page = Math.max(1, Math.min(last, Number.parseInt(params.get('pagina'), 10) || 1));
  const pageLink = next => '/archivo?' + new URLSearchParams({ q: query, categoria: category, pagina: String(next) });
  return '<main class="wrap inner"><p class="eyebrow"><span></span> NOTAS PUBLICADAS</p><h1>Archivo<em>.</em></h1><form class="archive-filter" action="/archivo"><label>Buscar<input type="search" name="q" value="' + esc(query) + '"></label><label>Sección<select name="categoria">' + options({ '': 'Todas', ...Object.fromEntries(Object.values(sections).map(name => [name, name])) }, category) + '</select></label><button class="button">Buscar</button></form>' + (sorted.length ? '<div class="cards">' + sorted.slice((page - 1) * 12, page * 12).map(card).join('') + '</div>' : '<p>No encontramos notas.</p>') + '<div class="pagination">' + (page > 1 ? '<a class="pill" href="' + esc(pageLink(page - 1)) + '">Anterior</a>' : '') + '<span>Página ' + page + ' de ' + last + '</span>' + (page < last ? '<a class="pill" href="' + esc(pageLink(page + 1)) + '">Siguiente</a>' : '') + '</div></main>';
}
function newsletter() {
  return '<section class="newsletter"><div><p class="eyebrow"><span></span> BOLETÍN</p><h2>Recibí las novedades</h2><p>Dejá tu correo para recibir novedades de ' + esc(siteName()) + '. <a href="/privacidad">Privacidad</a>.</p></div><form id="subscribe"><label for="subscriber-email">Correo electrónico</label><div><input id="subscriber-email" name="email" type="email" required maxlength="254" placeholder="tu@email.com"><button class="button">Suscribirme</button></div><p role="status" class="notice"></p></form></section>';
}
function information(page) {
  const contactLink = settings.contact ? '<a href="mailto:' + esc(settings.contact) + '">' + esc(settings.contact) + '</a>' : '';
  const pages = {
    contacto: ['Contacto', contactLink ? '<p>Para consultas editoriales, publicidad o rectificaciones, escribinos a ' + contactLink + '.</p>' : '<p>El equipo editorial todavía no configuró un correo de contacto.</p>'],
    privacidad: ['Privacidad', '<p>Guardamos el correo que ingresás al suscribirte, la fecha del registro y un código de baja. Usamos esos datos para gestionar el boletín.</p><p>Contamos vistas, clics e impresiones de forma agregada. Esos recuentos no guardan tu correo ni usan cookies de seguimiento.</p><p>El panel usa una cookie de sesión. Si se activa el popup, el navegador puede guardar cuándo lo viste para respetar la frecuencia configurada.</p><p>Podés cancelar el boletín desde el enlace de baja incluido en cada envío.' + (contactLink ? ' Para consultas sobre tus datos, escribinos a ' + contactLink + '.' : '') + '</p>'],
    baja: ['Baja del boletín', '<p>Confirmá que querés retirar tu correo de la lista.</p><button class="button" id="unsubscribe">Dar de baja</button><p class="notice" role="status"></p>']
  };
  const [title, content] = pages[page];
  return '<main class="wrap inner info"><h1>' + title + '<em>.</em></h1>' + content + '</main>';
}
function openModal(content, className, label) {
  modal.className = className;
  modal.setAttribute('aria-label', label);
  modal.innerHTML = '<button class="icon-button close" aria-label="Cerrar">' + icon('close') + '</button>' + content;
  modal.querySelector('.close').onclick = () => modal.close();
  if (!modal.open) modal.showModal();
}
modal.addEventListener('click', event => { if (event.target === modal) modal.close(); });
modal.addEventListener('close', () => { if (!modal.open) modal.querySelector('video')?.pause(); });
function search() {
  openModal('<h2>Buscar en La Escena</h2><input id="query" type="search" placeholder="Escribí un título o tema" aria-label="Buscar notas"><div id="results" aria-live="polite"></div>', 'search-dialog', 'Buscar notas');
  const input = document.querySelector('#query');
  input.focus();
  const normalize = value => value.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '');
  input.oninput = () => {
    const term = normalize(input.value.trim());
    const matches = term ? articles.filter(a => normalize(a.title + ' ' + a.summary + ' ' + a.category).includes(term)) : [];
    document.querySelector('#results').innerHTML = matches.length ? matches.map(a => '<a href="/nota/' + a.id + '">' + esc(a.title) + '</a>').join('') : term ? '<p>No encontramos notas para esa búsqueda.</p>' : '';
  };
}
const videoAsset = url => /\.(mp4|webm)$/i.test(url || '');
const imageAccept = 'image/png,image/jpeg,image/webp,image/gif';
const adAccept = imageAccept + ',video/mp4,video/webm';
const adAssetHint = 'Imagen: PNG, JPG, WebP o GIF hasta 2 MB. Video: MP4 o WebM hasta 2,5 MB.';

function adVideo(ad, compact = false) {
  const playback = matchMedia('(prefers-reduced-motion: reduce)').matches
    ? 'controls preload="metadata"' : 'autoplay loop' + (compact ? '' : ' controls');
  return '<video class="ad-video" src="' + esc(ad.image) + '" aria-label="' + esc(ad.title) +
    '" muted playsinline ' + playback + '></video>';
}
const adMarkup = ad => (videoAsset(ad.image) ? adVideo(ad) : ad.image ? '<img class="ad-image" src="' + esc(ad.image) + '" alt="">' : '') + '<div class="ad-copy"><p class="eyebrow"><span></span> PUBLICIDAD</p><h2>' + esc(ad.title) + '</h2><p>' + esc(ad.description) + '</p>' + (ad.url ? '<a class="button" target="_blank" rel="noopener noreferrer sponsored" href="' + esc(ad.url) + '">' + esc(ad.button || 'Más información') + ' ' + icon('arrow') + '</a>' : '') + '</div>';
const pendingStats = [];
let statsTimer;
let adObserver;
const measuredActions = new Set(['instagram', 'tiktok', 'youtube', 'facebook']);

function flushStats() {
  clearTimeout(statsTimer);
  statsTimer = undefined;
  if (!pendingStats.length) return;
  const body = JSON.stringify({ events: pendingStats.splice(0, 32) });
  void fetch('/api/analytics', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: true
  }).catch(() => {});
  if (pendingStats.length) statsTimer = setTimeout(flushStats, 450);
}

function measure(type, target, placement) {
  if (isAdmin || navigator.globalPrivacyControl || navigator.doNotTrack === '1') return;
  pendingStats.push({ type, target, placement });
  if (pendingStats.length >= 32) flushStats();
  else statsTimer ??= setTimeout(flushStats, 450);
}

function measureAd(element, ad, placement) {
  if (isAdmin) return;
  element.dataset.analyticsAd = ad.id || '@general';
  element.dataset.analyticsPlacement = placement;
  adObserver ||= new IntersectionObserver(entries => {
    for (const { target, intersectionRatio } of entries) {
      if (intersectionRatio < .25 || !target.isConnected) continue;
      adObserver.unobserve(target);
      if (modal.open && !modal.contains(target)) {
        modal.addEventListener('close', () => { if (target.isConnected) adObserver.observe(target); }, { once: true });
        continue;
      }
      measure('impression', target.dataset.analyticsAd, target.dataset.analyticsPlacement);
    }
  }, { threshold: .25 });
  adObserver.observe(element);
}

function measureClick(event) {
  const link = event.target.closest('a[href]');
  if (link) {
    const ad = link.closest('[data-analytics-ad]');
    if (ad) {
      measure('ad_click', ad.dataset.analyticsAd, ad.dataset.analyticsPlacement);
      return;
    }
    const url = new URL(link.href, location.href);
    const social = link.closest('.social') && link.getAttribute('aria-label')?.toLowerCase();
    if (social && measuredActions.has(social)) measure('action', social);
    else if (url.protocol === 'mailto:') measure('action', 'email');
    else if (url.hostname === 'wa.me') measure('action', 'whatsapp');
    else if (link.getAttribute('href') === '#ultimas') measure('action', 'latest');
    else if (url.origin === location.origin && (publicPath.test(url.pathname) || url.pathname === '/rss.xml')) {
      measure('click', url.pathname.replace(/\/$/, '') || '/');
    }
  } else if (event.target.closest('#search')) measure('action', 'search');
  else if (event.target.closest('#share')) measure('action', 'share');
}

function bannerCreative(ad) {
  if (!ad.image) return adMarkup(ad);
  if (videoAsset(ad.image)) return '<div class="compact-ad-video">' + adVideo(ad, true) +
    (ad.url ? '<a class="pill" href="' + esc(ad.url) + '" target="_blank" rel="noopener noreferrer sponsored">' +
      esc(ad.button || 'Ver anuncio') + '</a>' : '') + '</div>';
  const photo = '<img src="' + esc(ad.image) + '" alt="' + esc(ad.title) + '">';
  return ad.url ? '<a href="' + esc(ad.url) + '" target="_blank" rel="noopener noreferrer sponsored">' + photo + '</a>' : photo;
}
let activeDock;
function removeDock() {
  activeDock?.observer.disconnect();
  activeDock?.bar.remove();
  activeDock = undefined;
  root.style.removeProperty('--dock-height');
}
function dockDismissed(ad, record = false) {
  const key = 'la-escena-dock-closed-' + ad.id + '-' + (ad.revision || 'default');
  try {
    if (record) sessionStorage.setItem(key, '1');
    return sessionStorage.getItem(key) === '1';
  } catch { return false; }
}
function stickyAd(ad, preview = false) {
  removeDock();
  const bar = document.createElement('aside');
  bar.className = 'sticky-ad';
  bar.setAttribute('aria-label', preview ? 'Vista previa de la barra publicitaria' : 'Publicidad inferior');
  bar.innerHTML = '<div class="sticky-controls"><span>Publicidad</span><button type="button" aria-expanded="true">⌄ Plegar publicidad</button>' +
    '<button type="button" aria-label="Cerrar publicidad">×</button></div><div class="sticky-content">' + bannerCreative(ad) + '</div>';
  const [toggle, close] = bar.querySelectorAll('button');
  const content = bar.querySelector('.sticky-content');
  toggle.onclick = () => {
    content.hidden = !content.hidden;
    const video = content.querySelector('video');
    if (content.hidden) video?.pause();
    else if (video?.autoplay) video.play().catch(() => {});
    toggle.setAttribute('aria-expanded', String(!content.hidden));
    toggle.textContent = content.hidden ? '⌃ Mostrar publicidad' : '⌄ Plegar publicidad';
  };
  close.onclick = () => {
    if (!preview) dockDismissed(ad, true);
    removeDock();
  };
  const observer = new ResizeObserver(() => {
    root.style.setProperty('--dock-height', bar.offsetHeight + 'px');
  });
  root.append(bar);
  observer.observe(bar);
  activeDock = { bar, observer };
  if (!preview) measureAd(content, ad, 'sticky');
}
function campaignSlots(campaigns) {
  const main = root.querySelector('main');
  const rails = {};
  for (const placement of ['top', 'left', 'right', 'below']) {
    const ads = campaigns.filter(ad => adPlacements(ad).includes(placement));
    if (!ads.length) continue;
    const slot = document.createElement('aside');
    slot.className = 'sponsored-slot sponsored-' + placement;
    slot.setAttribute('aria-label', 'Publicidad');
    slot.innerHTML = ads.map(ad => '<div class="sponsored-card">' +
      (placement === 'top' ? bannerCreative(ad) : adMarkup(ad)) + '</div>').join('');
    [...slot.children].forEach((card, i) => measureAd(card, ads[i], placement));
    if (placement === 'top') main.before(slot);
    else if (placement === 'below') main.append(slot);
    else rails[placement] = slot;
  }
  if (rails.left || rails.right) {
    const layout = document.createElement('div');
    layout.className = 'sponsored-layout';
    main.before(layout);
    if (rails.left) layout.append(rails.left);
    layout.append(main);
    if (rails.right) layout.append(rails.right);
  }
}
function canShowAd(ad, format, record = false) {
  if (ad.frequency === 'always') return true;
  const key = 'la-escena-ad-' + (ad.id ? ad.id + '-' : '') + (ad.revision || 'default');
  const primary = !ad.id || adPlacements(ad)[0] === format;
  try {
    const storage = ad.frequency === 'day' ? localStorage : sessionStorage;
    const slotKey = primary ? key : key + '-' + format;
    const previous = Number(storage.getItem(slotKey));
    if ((ad.frequency === 'session' && previous) || (ad.frequency === 'day' && Date.now() - previous < 86400000)) return false;
    if (record) storage.setItem(slotKey, Date.now());
  } catch {}
  return true;
}
function scheduleAds(article, signal) {
  const canceled = () => signal.aborted || leavingPage;
  const target = !route.length ? 'inicio' : route[0] === 'seccion' && selected ? route[1] :
    Object.keys(sections).find(key => sections[key] === article?.category);
  const scoped = (settings.campaigns || []).filter(ad => ad.targets.includes(target));
  campaignSlots(scoped);
  const general = settings.ad;
  const banner = root.querySelector('.ad-banner');
  if (banner) measureAd(banner, general, 'banner');
  const popups = scoped.filter(ad => adPlacements(ad).includes('popup') && canShowAd(ad, 'popup'));
  if (general.enabled && ['popup', 'both'].includes(general.placement || 'popup') && canShowAd(general, 'popup')) popups.unshift(general);
  const started = Date.now();

  function nextPopup() {
    const ad = popups.shift();
    if (!ad || canceled()) return;
    function show() {
      if (canceled()) return;
      if (modal.open) { modal.addEventListener('close', show, { once: true, signal }); return; }
      if (!canShowAd(ad, 'popup', true)) { nextPopup(); return; }
      openModal('<div class="measured-popup">' + adMarkup(ad) + '</div>', ad.id ? 'ad-dialog campaign-popup' : 'ad-dialog', 'Publicidad');
      measureAd(modal.querySelector('.measured-popup'), ad, 'popup');
      modal.addEventListener('close', () => setTimeout(nextPopup, 250), { once: true, signal });
    }
    setTimeout(show, Math.max(0, started + ad.delay * 1000 - Date.now()));
  }
  nextPopup();

  const sticky = scoped.find(ad => adPlacements(ad).includes('sticky') && !dockDismissed(ad) && canShowAd(ad, 'sticky'));
  if (sticky) setTimeout(() => {
    if (!canceled() && canShowAd(sticky, 'sticky', true)) stickyAd(sticky);
  }, sticky.delay * 1000);
}
function connectHeader() {
  document.querySelector('#search').onclick = search;
  const menu = document.querySelector('#menu');
  menu.onclick = () => menu.setAttribute('aria-expanded', String(document.querySelector('nav').classList.toggle('expanded')));
}
const inputField = (label, name, value, options = '') => '<label>' + label + '<input name="' + name + '" value="' + esc(value) + '" ' + options + '></label>';
const area = (label, name, value, max) => '<label>' + label + '<textarea name="' + name + '" maxlength="' + max + '">' + esc(value) + '</textarea></label>';
function assetPreview(url) {
  if (!url) return '';
  return videoAsset(url) ? '<video src="' + esc(url) + '" muted playsinline preload="metadata"></video>' :
    '<img src="' + esc(url) + '" alt="Vista previa" loading="lazy">';
}
function upload(label, name, value, allowVideo = false) {
  return '<div class="upload" data-video="' + allowVideo + '"><label>' + label + '<input type="file" accept="' +
    (allowVideo ? adAccept : imageAccept) + '"></label><input type="hidden" name="' + name + '" value="' + esc(value) +
    '"><button type="button" class="subtle" data-library>Elegir de la biblioteca</button><span class="upload-status notice" role="status"></span>' +
    '<div class="upload-preview" ' + (value ? '' : 'hidden') + '><span class="upload-sample">' + assetPreview(value) +
    '</span><button type="button" class="subtle" data-remove>Quitar archivo</button></div></div>';
}
function readAsset(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('No se pudo leer el archivo.'));
    reader.readAsDataURL(file);
  });
}
async function uploadAsset(file, allowVideo = false) {
  const video = allowVideo && ['video/mp4', 'video/webm'].includes(file.type);
  if (file.size > (video ? 2_500_000 : 2_000_000) || !(video || imageAccept.split(',').includes(file.type))) {
    throw new Error(allowVideo ? adAssetHint : 'Usá PNG, JPG, WebP o GIF de hasta 2 MB.');
  }
  return request('/api/admin/media', 'POST', { [video ? 'video' : 'image']: await readAsset(file) });
}
async function library(choose, allowVideo) {
  openModal('<h2>Biblioteca de medios</h2><p role="status">Cargando…</p><div class="media-grid"></div>', 'search-dialog library', 'Biblioteca de medios');
  const grid = modal.querySelector('.media-grid');
  const status = modal.querySelector('[role=status]');
  try {
    const files = (await request('/api/admin/media')).filter(url => allowVideo || !videoAsset(url));
    if (!grid.isConnected) return;
    status.textContent = files.length ? '' : 'Todavía no hay archivos disponibles para este campo.';
    grid.innerHTML = files.map((url, index) => '<button type="button" data-file="' + esc(url) + '" aria-label="Elegir ' +
      (videoAsset(url) ? 'video ' : 'imagen ') + (index + 1) + '">' + assetPreview(url) + '</button>').join('');
    grid.onclick = event => {
      const item = event.target.closest('[data-file]');
      if (item) { choose(item.dataset.file); modal.close(); }
    };
  } catch (error) { status.textContent = error.message; }
}
function bindUploads(container) {
  container.querySelectorAll('.upload').forEach(upload => {
    const input = upload.querySelector('[type=file]');
    const hidden = upload.querySelector('[type=hidden]');
    const preview = upload.querySelector('.upload-preview');
    const picture = preview.querySelector('.upload-sample');
    const allowVideo = upload.dataset.video === 'true';
    const status = upload.querySelector('[role=status]');
    const libraryButton = upload.querySelector('[data-library]');
    const remove = upload.querySelector('[data-remove]');
    function select(url) {
      if (hidden.value !== url) hidden.dispatchEvent(new Event('editor-change', { bubbles: true }));
      hidden.value = url;
      picture.innerHTML = assetPreview(url);
      preview.hidden = !url;
      if (url) revealAction(preview);
    }
    input.onchange = async () => {
      const file = input.files[0];
      if (!file) return;
      upload.dataset.pending = '';
      input.disabled = libraryButton.disabled = remove.disabled = true;
      status.textContent = 'Subiendo archivo…';
      status.dataset.tone = 'working';
      try {
        const result = await uploadAsset(file, allowVideo);
        select(result.url);
        setOutcome(status, 'Archivo cargado.');
      } catch (error) {
        setOutcome(status, error.message, 'error');
      } finally {
        delete upload.dataset.pending;
        input.value = '';
        input.disabled = libraryButton.disabled = remove.disabled = false;
      }
    };
    libraryButton.onclick = () => library(select, allowVideo);
    remove.onclick = () => { select(''); status.textContent = ''; };
  });
}
const options = (choices, current) => Object.entries(choices).map(([value, label]) => '<option value="' + esc(value) + '"' + (value === current ? ' selected' : '') + '>' + esc(label) + '</option>').join('');
function login() {
  root.innerHTML = `<main class="login-page">
    <div class="login-layout">
      <section class="login-identity" aria-label="Identidad del medio">
        ${brand()}
      </section>
      <div class="login-content">
        <a class="login-back" href="/"><span aria-hidden="true">←</span> Volver al portal</a>
        <form id="login">
          <p class="eyebrow"><span></span> ACCESO PRIVADO</p>
          <h1>Panel editorial<em>.</em></h1>
          <p class="login-intro">Ingresá con tu cuenta editorial.</p>
          <label for="editor-username">Usuario</label>
          <input id="editor-username" name="username" autocomplete="username" maxlength="40" aria-describedby="editor-username-hint">
          <p id="editor-username-hint" class="login-hint">Para el acceso principal, dejá el usuario vacío.</p>
          <label for="editor-password">Contraseña</label>
          <div class="password-field">
            <input id="editor-password" name="password" type="password" autocomplete="current-password" required aria-describedby="login-notice">
            <button type="button" id="show-password" aria-controls="editor-password">Mostrar</button>
          </div>
          <button class="button login-submit">Iniciar sesión ${icon('arrow')}</button>
          <p id="login-notice" class="notice" role="status"></p>
        </form>
      </div>
    </div>
  </main>`;
  const form = root.querySelector('#login');
  const password = form.elements.password;
  const toggle = form.querySelector('#show-password');
  const submit = form.querySelector('.login-submit');
  const notice = form.querySelector('#login-notice');
  toggle.onclick = () => {
    const show = password.type === 'password';
    password.type = show ? 'text' : 'password';
    toggle.textContent = show ? 'Ocultar' : 'Mostrar';
  };
  form.onsubmit = async event => {
    event.preventDefault();
    if (submit.disabled) return;
    const attempt = password.value;
    const finish = startAction(submit, 'Ingresando…');
    toggle.disabled = true;
    password.readOnly = true;
    password.removeAttribute('aria-invalid');
    notice.textContent = '';
    form.setAttribute('aria-busy', 'true');
    try {
      await request('/api/login', 'POST', { username: form.elements.username.value, password: attempt });
      await loadAdmin();
      root.querySelector('h1')?.focus();
      revealAction(root.querySelector('.workspace-layout'));
    } catch (error) {
      setOutcome(notice, error.message, 'error');
      if (error.status === 401) password.setAttribute('aria-invalid', 'true');
      password.focus();
    } finally {
      finish();
      toggle.disabled = password.readOnly = false;
      form.removeAttribute('aria-busy');
    }
  };
}
function localDate(timestamp) {
  if (!timestamp) return '';
  const date = new Date(timestamp);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}
const roleLabels = { admin: 'Administrador', editor: 'Editor', author: 'Autor' };
const states = { draft: 'Borrador', published: 'Publicada', scheduled: 'Programada' };
function articleEditor(article, index) {
  const authorOnly = settings.actor.role === 'author';
  const statusFields = authorOnly ? '<input type="hidden" name="status" value="draft"><input type="hidden" name="publishedAt" value="">' :
    '<div class="fields"><label>Estado<select name="status">' + options(states, article.status || 'published') + '</select></label>' +
    inputField('Fecha y hora (zona del dispositivo)', 'publishedAt', localDate(article.publishedAt), 'type="datetime-local"') + '</div>';
  return '<details class="editor" data-article="' + esc(article.id) + '"><summary>' + (!authorOnly && index === 0 ? 'Portada · ' : '') + esc(article.title || 'Nueva nota') + ' · ' + states[article.status || 'published'] + '</summary><div class="editor-fields">' + inputField('Título', 'title', article.title, 'required maxlength="180"') + '<div class="fields">' + '<label>Sección<select name="category">' + options(Object.fromEntries(Object.values(sections).map(name => [name, name])), article.category) + '</select></label>' + inputField('Etiqueta de portada', 'label', article.label || '', 'maxlength="30"') + '</div>' + statusFields + inputField('Autoría', 'author', article.author || '', 'maxlength="100"') + inputField('Etiquetas separadas por comas', 'tags', article.tags || '', 'maxlength="200"') + inputField('Texto alternativo de la foto', 'imageAlt', article.imageAlt || '', 'maxlength="180"') + inputField('Crédito de la foto', 'imageCredit', article.imageCredit || '', 'maxlength="100"') + '<input type="hidden" name="time" value="' + esc(article.time || '') + '">' + area('Bajada', 'summary', article.summary || '', 350) + area('Cuerpo de la nota', 'body', article.body || '', 16000) + upload('Foto de la nota', 'image', article.image || '') + '<div class="admin-actions"><button type="button" class="subtle" data-preview>Vista previa</button>' + (authorOnly ? '' : '<button type="button" class="subtle" data-up>Subir posición</button>') + '<button type="button" class="subtle" data-delete>Eliminar nota</button></div></div></details>';
}
async function loadAdmin() {
  settings = await request('/api/admin/settings');
  articles = settings.articles;
  admin();
}
function readArticle(editor) {
  const values = [...editor.querySelectorAll('[name]')].map(field => [field.name, field.value]);
  const draft = { id: editor.dataset.article, ...Object.fromEntries(values) };
  if (draft.publishedAt) draft.publishedAt = new Date(draft.publishedAt).toISOString();
  if (!draft.publishedAt && draft.status === 'published' && !draft.time) draft.publishedAt = new Date().toISOString();
  return draft;
}
const campaignFormats = {
  popup: 'Popup de entrada', top: 'Banner superior', left: 'Lateral izquierdo', right: 'Lateral derecho',
  below: 'Debajo del contenido', sticky: 'Barra inferior fija y plegable'
};
const campaignTargets = { inicio: 'Portada', ...sections };
const creativeGuide = {
  popup: 'Imagen vertical recomendada de 600 × 900 px (2:3). Se muestra completa dentro del popup.',
  top: 'Imagen horizontal recomendada de 970 × 90 px. Aparece arriba del contenido.',
  left: 'Imagen recomendada de 300 × 600 px para el lateral izquierdo. En escritorio acompaña el desplazamiento. En pantallas angostas pasa debajo del contenido.',
  right: 'Imagen recomendada de 300 × 600 px para el lateral derecho. En escritorio acompaña el desplazamiento. En pantallas angostas pasa debajo del contenido.',
  below: 'Imagen horizontal recomendada de 970 × 250 px para el espacio debajo del contenido.',
  sticky: 'Imagen recomendada de 728 × 90 px, o 640 × 160 px para una pieza pensada para celular. La barra se mantiene abajo mientras el lector hace scroll.'
};
function campaignEditor(ad) {
  const formats = adPlacements(ad);
  return '<details class="editor campaign" data-campaign="' + esc(ad.id) + '"><summary>' + esc(ad.title || 'Nueva campaña') + '</summary><div class="editor-fields">' +
    '<label class="check"><input type="checkbox" name="campaign-enabled" ' + (ad.enabled ? 'checked' : '') + '> Activar campaña</label>' +
    '<fieldset class="campaign-targets"><legend>Ubicaciones del anuncio</legend>' +
    campaignPlacements.map(key => '<label class="check"><input type="checkbox" data-placement="' + key + '" ' + (formats.includes(key) ? 'checked' : '') + '> ' + campaignFormats[key] + '</label>').join('') + '</fieldset>' +
    '<div class="creative-guide" aria-live="polite">' + campaignGuide(formats) + '</div>' +
    '<fieldset class="campaign-targets"><legend>En qué páginas aparece</legend><label class="check"><input type="checkbox" data-all-targets ' + (Object.keys(campaignTargets).every(key => ad.targets?.includes(key)) ? 'checked' : '') + '> Seleccionar portada y todas las secciones</label>' +
    Object.entries(campaignTargets).map(([key, name]) => '<label class="check"><input type="checkbox" data-target="' + key + '" ' + (ad.targets?.includes(key) ? 'checked' : '') + '> ' + name + '</label>').join('') +
    '</fieldset>' + inputField('Título del anuncio', 'campaign-title', ad.title || '', 'maxlength="100"') +
    area('Descripción', 'campaign-description', ad.description || '', 500) + upload('Imagen o video de la campaña', 'campaign-image', ad.image || '', true) +
    inputField('Enlace del anuncio', 'campaign-url', ad.url || '', 'type="url" placeholder="https://"') +
    inputField('Texto del botón', 'campaign-button', ad.button || '', 'maxlength="50"') +
    '<p class="creative-guide">La demora y la frecuencia se aplican al popup y a la barra plegable. Los anuncios laterales y los de abajo son visibles al cargar.</p><div class="fields">' + inputField('Demora (segundos)', 'campaign-delay', ad.delay ?? 0, 'type="number" min="0" max="60"') +
    '<label>Frecuencia<select name="campaign-frequency">' + options({ session: 'Una vez por sesión', day: 'Una vez por día', always: 'En cada página' }, ad.frequency || 'session') +
    '</select></label></div><div class="admin-actions"><span class="campaign-previews">' + campaignPreviews(formats) + '</span><button type="button" class="subtle" data-campaign-up>Subir en la lista</button><button type="button" class="subtle" data-campaign-delete>Eliminar campaña</button></div></div></details>';
}
function campaignGuide(formats) {
  return formats.map(key => '<p><strong>' + campaignFormats[key] + '</strong> · ' + creativeGuide[key] + '</p>').join('') +
    (formats.length ? '<p>' + adAssetHint + '</p>' : '');
}
function campaignPreviews(formats) {
  return formats.map(key => '<button type="button" class="pill" data-campaign-preview="' + key + '">Ver ' + campaignFormats[key].toLowerCase() + '</button>').join('');
}
function readCampaign(editor) {
  const val = name => editor.querySelector('[name="campaign-' + name + '"]').value;
  return { id: editor.dataset.campaign, enabled: editor.querySelector('[name=campaign-enabled]').checked,
    targets: [...editor.querySelectorAll('[data-target]:checked')].map(input => input.dataset.target),
    placements: [...editor.querySelectorAll('[data-placement]:checked')].map(input => input.dataset.placement), title: val('title'), description: val('description'), image: val('image'),
    url: val('url'), button: val('button'), delay: val('delay'), frequency: val('frequency') };
}
function accountForm(account = null) {
  return '<form class="account-form" data-existing="' + Boolean(account) + '">' +
    inputField('Usuario', 'username', account?.username || '', 'required maxlength="40"' + (account ? ' readonly' : '')) +
    inputField('Nombre visible', 'name', account?.name || '', 'required maxlength="100"') +
    '<label>Rol<select name="role">' + options(roleLabels, account?.role || 'author') + '</select></label>' +
    inputField(account ? 'Nueva contraseña (opcional)' : 'Contraseña inicial', 'password', '', 'type="password" autocomplete="new-password" minlength="12" maxlength="256"' + (account ? '' : ' required')) +
    '<label class="check"><input type="checkbox" name="active" ' + (account?.active === false ? '' : 'checked') + '> Cuenta activa</label>' +
    '<button class="pill">' + (account ? 'Guardar cuenta' : 'Crear cuenta') + '</button><p class="notice" role="status"></p></form>';
}
async function manageAccounts(panel) {
  const list = panel.querySelector('.account-list');
  const note = panel.querySelector('.account-notice');
  function render(accounts) {
    list.innerHTML = accounts.map(account => '<details class="editor"><summary>' + esc(account.name) + ' · ' +
      roleLabels[account.role] + (account.active ? '' : ' · Desactivada') + '</summary>' + accountForm(account) + '</details>').join('');
  }
  try { render(await request('/api/admin/accounts')); }
  catch (error) { note.textContent = error.message; }
  panel.onsubmit = async event => {
    if (!event.target.matches('.account-form')) return;
    event.preventDefault();
    const form = event.target;
    const submit = form.querySelector('button');
    if (submit.disabled) return;
    const values = Object.fromEntries(new FormData(form));
    const finish = startAction(submit, 'Guardando cuenta…');
    note.textContent = '';
    try {
      render(await request('/api/admin/accounts', form.dataset.existing === 'true' ? 'PUT' : 'POST', {
        ...values, active: form.elements.active.checked
      }));
      if (form.dataset.existing === 'false') form.reset();
      showFeedback('Cuenta guardada.', 'success');
    } catch (error) {
      setOutcome(form.querySelector('.notice'), error.message, 'error');
    } finally { finish(); form.elements.password.value = ''; }
  };
}
const workspaceViews = {
  inicio: ['Resumen', 'Accedé a las tareas del equipo editorial.', '⌂'],
  notas: ['Notas', 'Editá tus notas y encontrá rápidamente tus borradores y publicaciones.', '▤'],
  medios: ['Medios', 'Subí imágenes y reutilizalas en notas, logos o anuncios.', '▧'],
  publicidad: ['Publicidad', 'Gestioná campañas, popups y banners por sección.', '◇'],
  identidad: ['Identidad y redes', 'Editá el nombre, el logo y los enlaces de tu medio.', '✦'],
  apariencia: ['Apariencia', 'Personalizá las tipografías y los colores del sitio.', '◐'],
  usuarios: ['Usuarios y roles', 'Creá cuentas y administrá los permisos del equipo.', '◎'],
  boletin: ['Boletín', 'Consultá y descargá los suscriptores.', '✉︎'],
  estadisticas: ['Estadísticas', 'Consultá visitas, clics y rendimiento publicitario.', '▥']
};
const editableViews = ['notas', 'publicidad', 'identidad', 'apariencia'];

function workspacePanel(key, content) {
  return '<section class="workspace-view" id="' + key + '" data-view="' + key + '" hidden>' + content + '</section>';
}

function workspaceSummary(views) {
  const counts = {
    notas: articles.length,
    publicidad: (settings.campaigns || []).filter(campaign => campaign.enabled).length + Number(!!settings.ad?.enabled),
    boletin: settings.subscriberCount
  };
  const subtitles = { notas: 'notas en el panel', publicidad: 'anuncios activos', boletin: 'suscripciones' };
  return workspacePanel('inicio', '<div class="workspace-cards">' + views.filter(key => key !== 'inicio').map(key => {
    const [title, description, glyph] = workspaceViews[key];
    return '<a class="workspace-card" href="#' + key + '" data-workspace-link="' + key + '"><span class="workspace-glyph" aria-hidden="true">' + glyph +
      '</span><strong>' + title + '</strong><span>' + description + '</span>' +
      (key in counts ? '<span class="workspace-metric"><b data-metric="' + key + '">' + counts[key] + '</b> ' + subtitles[key] + '</span>' : '') +
      '<span class="workspace-arrow">' + icon('arrow') + '</span></a>';
  }).join('') + '</div>');
}

function identityPanel() {
  return workspacePanel('identidad', `<div class="workspace-columns">
    <section class="panel"><h2>Marca del portal</h2>
      ${inputField('Nombre del medio', 'site-name', settings.name, 'required maxlength="65"')}
      ${area('Descripción del medio', 'site-description', settings.description, 250)}
      ${upload('Logo del portal', 'logo', settings.logo)}
    </section>
    <section class="panel"><h2>Contacto y redes</h2>
      ${inputField('Correo de contacto', 'site-contact', settings.contact, 'type="email" maxlength="254"')}
      ${Object.entries(settings.socials).map(([name, value]) => inputField(name, 'social-' + name, value, 'type="url" placeholder="https://"')).join('')}
    </section></div>`);
}

function applyAppearance(element, theme) {
  for (const [name, value] of Object.entries(themeVariables(theme))) element.style.setProperty(name, value);
}
function appearanceFields(theme) {
  const fonts = Object.fromEntries(Object.entries(themeFonts).map(([key, [label]]) => [key, label]));
  const weights = { 400: 'Normal', 500: 'Medio', 600: 'Seminegrita', 700: 'Negrita', 750: 'Negrita de portada', 800: 'Extra negrita', 900: 'Máximo' };
  return Object.entries(themeLevels).map(([key, title]) => `<fieldset class="theme-type"><legend>${title}</legend>
    <label>Fuente<select name="theme-${key}-font">${options(fonts, theme.type[key].font)}</select></label>
    <label>Tamaño (%)<input type="number" name="theme-${key}-size" min="80" max="135" required value="${theme.type[key].size}"></label>
    <label>Grosor<select name="theme-${key}-weight">${options(weights, String(theme.type[key].weight))}</select></label>
  </fieldset>`).join('');
}
function appearancePanel() {
  const theme = normalizeTheme(settings.theme);
  return workspacePanel('apariencia', `<div class="appearance-layout">
    <div class="appearance-controls">
      <section class="panel">
        <div class="workspace-section-heading"><div><h2>Tipografía</h2><p>Elegí la fuente, el tamaño y el grosor de cada nivel.</p></div></div>
        ${appearanceFields(theme)}
      </section>
      <section class="panel">
        <div class="workspace-section-heading"><h2>Colores</h2><button type="button" class="pill" id="theme-reset">Restablecer apariencia</button></div>
        <div class="theme-palette">${Object.entries(themeColors).map(([key, title]) => `<label>
          <input type="color" name="theme-${key}" value="${theme.colors[key]}"><span>${title}<output data-color="${key}">${theme.colors[key]}</output></span>
        </label>`).join('')}</div>
        <p class="notice theme-warning" role="status"></p>
      </section>
    </div>
    <section class="panel appearance-preview"><h2>Vista previa</h2>
      <div class="theme-sample portal-theme">
        <div class="theme-sample-header"><strong>${esc(siteName())}</strong><span>Portada · TV</span></div>
        <div class="theme-sample-main">
          <p class="eyebrow"><span></span> ESPECTÁCULOS</p>
          <h3 class="sample-headline">Las historias que dan que hablar</h3>
          <h4 class="sample-section">Últimas noticias</h4>
          <div class="theme-sample-card"><h5 class="sample-card-title">La noticia destacada del día</h5><p>Así se ven los títulos de tarjetas y el texto de las notas en tu portal.</p></div>
          <span class="button">Leer la nota</span>
        </div>
        <div class="theme-sample-footer">© ${esc(siteName())}</div>
      </div>
    </section>
  </div>`);
}
function appearanceFromForm(form) {
  return normalizeTheme({
    type: Object.fromEntries(Object.keys(themeLevels).map(key => [key, {
      font: form.elements['theme-' + key + '-font'].value,
      size: form.elements['theme-' + key + '-size'].value,
      weight: form.elements['theme-' + key + '-weight'].value
    }])),
    colors: Object.fromEntries(Object.keys(themeColors).map(key => [key, form.elements['theme-' + key].value]))
  });
}

function advertisingPanel() {
  const ad = settings.ad;
  return workspacePanel('publicidad', `<div class="ad-explainer">
    <div><strong>Campañas por ubicación</strong><p>Usalas para colocar banners, laterales o popups. Elegí en qué páginas aparecen y marcá todas si querés cubrir portada y secciones.</p></div>
    <div><strong>Un anuncio general, si lo necesitás</strong><p>Usalo para un primer popup en todo el portal o un banner en portada. Si activás el popup general, aparece antes de los popups de campaña.</p></div>
  </div><section class="panel">
    <div class="workspace-section-heading"><div><h2>Campañas por ubicación</h2><p>Los popups de campaña se muestran en el orden de esta lista.</p></div>
      <button type="button" class="button" id="add-campaign">＋ Nueva campaña</button>
    </div>
    <div id="campaign-list">${settings.campaigns.map(campaignEditor).join('')}</div><p class="workspace-empty" id="campaign-empty">Todavía no hay campañas.</p>
  </section>
  <details class="panel workspace-disclosure">
    <summary>Anuncio general <span class="ad-state">${ad.enabled ? 'Activo' : 'Opcional'}</span></summary>
    <div class="workspace-general"><p class="creative-guide">${adAssetHint}</p>
      <label class="check"><input type="checkbox" name="enabled" ${ad.enabled ? 'checked' : ''}> Mostrar publicidad en el portal</label>
      <label>Ubicación<select name="ad-placement">${options({ popup: 'Popup', banner: 'Banner de portada', both: 'Popup y banner' }, ad.placement || 'popup')}</select></label>
      ${inputField('Título', 'ad-title', ad.title, 'maxlength="100"')}
      ${area('Descripción', 'ad-description', ad.description, 500)}
      ${upload('Imagen o video del anuncio', 'ad-image', ad.image, true)}
      ${inputField('Enlace del anuncio', 'ad-url', ad.url, 'type="url" placeholder="https://"')}
      ${inputField('Texto del botón', 'ad-button', ad.button, 'maxlength="50"')}
      <div class="fields">${inputField('Demora (segundos)', 'ad-delay', ad.delay, 'type="number" min="0" max="60"')}
        <label>Frecuencia<select name="ad-frequency">${options({ session: 'Una vez por sesión', day: 'Una vez por día', always: 'En cada página' }, ad.frequency)}</select></label>
      </div>
      <button type="button" class="pill" id="preview-ad">Previsualizar popup</button>
    </div>
  </details>`);
}

function notesPanel(authorOnly) {
  const filters = authorOnly ? '' : '<label class="workspace-filter"><span>Estado</span><select id="note-status">' + options({ '': 'Todos los estados', ...states }, '') + '</select></label>';
  return workspacePanel('notas', `<section class="panel">
    <div class="workspace-section-heading"><div><h2>${authorOnly ? 'Mis borradores' : 'Listado de notas'}</h2>
    <p>${authorOnly ? 'Un editor o administrador puede publicar tus borradores.' : 'La primera nota publicada se destaca en la portada.'}</p></div>
    <button type="button" class="button" id="add-note">＋ Nueva nota</button></div>
    <div class="workspace-filters">
      <label class="workspace-filter"><span>Buscar por título</span><input type="search" id="note-search" placeholder="Buscar por título…"></label>
      ${filters}
    </div>
    <div id="note-list">${articles.map(articleEditor).join('')}</div>
    <p class="workspace-empty" id="notes-empty" hidden></p>
  </section>`);
}

function buildWorkspace(views, actor) {
  const isManager = actor.role === 'admin';
  return `<main class="workspace">
    <header class="workspace-header"><div class="workspace-header-inner">
      ${brand()}<span class="workspace-header-label">Panel editorial</span>
      <div class="workspace-header-actions"><a class="pill" href="/">Ver portal ${icon('arrow')}</a><button type="button" class="subtle" id="logout">Cerrar sesión</button></div>
    </div></header>
    <div class="workspace-layout">
      <aside class="workspace-sidebar">
        <div class="workspace-account"><span class="workspace-avatar" aria-hidden="true">${esc(actor.name.trim().slice(0, 2).toUpperCase())}</span>
          <div><strong>${esc(actor.name)}</strong><span>${roleLabels[actor.role]}</span></div>
        </div>
        <nav aria-label="Áreas del panel" class="workspace-nav">${views.map(key => '<a href="#' + key + '" data-workspace-link="' + key + '"><span aria-hidden="true">' + workspaceViews[key][2] + '</span>' + workspaceViews[key][0] + '</a>').join('')}</nav>
      </aside>
      <div class="workspace-content">
        <div class="workspace-title"><h1 tabindex="-1">Resumen</h1><p></p></div>
        ${workspaceSummary(views)}
        <form id="settings" novalidate>
          ${notesPanel(actor.role === 'author')}
          ${isManager ? advertisingPanel() + identityPanel() + appearancePanel() : ''}
          <div class="save-row workspace-save" hidden><div><strong id="workspace-save-state">Cambios guardados</strong><p class="notice" role="status"></p></div>
          <button class="button">Guardar cambios ${icon('arrow')}</button></div>
        </form>
        ${workspacePanel('medios', '<section class="panel"><div class="workspace-section-heading"><h2>Biblioteca de medios</h2><label class="workspace-media-upload">' +
          (isManager ? 'Subir imagen o video' : 'Subir imagen') + '<input id="media-upload" type="file" accept="' +
          (isManager ? adAccept : imageAccept) + '"></label></div><p class="notice" id="media-status" role="status"></p><div id="workspace-media" class="media-grid"></div></section>')}
        ${isManager ? workspacePanel('usuarios', '<section class="panel" id="accounts"><details class="editor"><summary>＋ Nueva cuenta</summary>' + accountForm() + '</details><div class="account-list"></div><p class="notice account-notice" role="status"></p></section>') +
          workspacePanel('boletin', '<section class="panel workspace-subscribers"><div><h2>Suscripciones</h2><strong>' + settings.subscriberCount + '</strong></div><a class="button" href="/api/admin/subscribers.csv">Descargar CSV ' + icon('arrow') + '</a></section>') +
          statisticsPanel() : ''}
        <p class="workspace-feedback notice" role="status"></p>
      </div>
    </div></main>`;
}
const statsNumber = new Intl.NumberFormat('es-AR');
const statsDay = new Intl.DateTimeFormat('es-AR', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const statsLabels = { views: 'Vistas de página', clicks: 'Clics en contenido', impressions: 'Impresiones de anuncios', adClicks: 'Clics en anuncios' };
const statsGroups = { notes: 'Notas', pages: 'Páginas y secciones', actions: 'Enlaces y acciones', ads: 'Publicidad' };
const statsHelp = {
  views: 'Veces que se abrieron páginas o notas.',
  clicks: 'Clics en notas, enlaces y acciones del portal.',
  impressions: 'Veces que un anuncio entró en pantalla.',
  adClicks: 'Clics que abrieron el enlace de un anuncio.'
};

function statisticsPanel() {
  return workspacePanel('estadisticas', `<section class="panel stats-panel stats-report">
    <div class="workspace-section-heading">
      <div><h2>Actividad del portal</h2><p id="statistics-period">Elegí un período para consultar los datos.</p></div>
      <a class="pill stats-export" id="statistics-export" href="/api/admin/analytics.csv?days=30" download>↓ Descargar CSV</a>
    </div>
    <div class="stats-segments" id="statistics-days" role="group" aria-label="Período">
      ${[7, 30, 90].map(days => '<button type="button" data-days="' + days + '" aria-pressed="' + (days === 30) + '">' + days + ' días</button>').join('')}
    </div>
    <p class="notice" id="statistics-status" role="status"></p>
    <div id="statistics-totals" class="statistics-totals" role="group" aria-label="Métrica del gráfico"></div>
    <div id="statistics-trend" class="stats-trend" hidden>
      <div class="stats-chart-header"><div><h3 id="statistics-chart-title"></h3><p id="statistics-chart-help"></p></div><output id="statistics-point"></output></div>
      <div class="stats-chart-layout"><div class="stats-axis" aria-hidden="true"><span id="statistics-peak"></span><span>0</span></div><div id="statistics-chart" class="stats-chart" role="group" aria-label="Actividad por fecha"></div></div>
      <div class="stats-chart-dates" aria-hidden="true"><span id="statistics-first"></span><span id="statistics-last"></span></div>
      <p id="statistics-no-chart" class="statistics-caption" hidden>Todavía no hay actividad para esta métrica en el período elegido.</p>
    </div>
    <details class="statistics-history"><summary>Ver tabla por día</summary><div id="statistics-history"></div></details>
  </section>
  <section class="panel stats-panel">
    <div class="workspace-section-heading"><div><h2>Rendimiento por contenido</h2><p>Buscá una nota, sección, enlace o campaña.</p></div></div>
    <div class="stats-segments" id="statistics-group" role="group" aria-label="Tipo de contenido">
      ${Object.entries(statsGroups).map(([key, label]) => '<button type="button" data-stats-group="' + key + '" aria-pressed="' + (key === 'notes') + '">' + label + '</button>').join('')}
    </div>
    <div class="stats-filters">
      <label>Buscar en el detalle<input type="search" id="statistics-search" placeholder="Escribí un nombre o título"></label>
      <label>Ordenar por<select id="statistics-sort"></select></label>
    </div>
    <div id="statistics-detail"></div>
    <p class="statistics-caption">Los recuentos incluyen acciones repetidas. El CTR indica qué porcentaje de las impresiones publicitarias generó clics.</p>
  </section>`);
}

function bindStatistics(panel) {
  const find = selector => panel.querySelector(selector);
  const periods = find('#statistics-days');
  const groups = find('#statistics-group');
  const totals = find('#statistics-totals');
  const chart = find('#statistics-chart');
  const search = find('#statistics-search');
  const sort = find('#statistics-sort');
  const status = find('#statistics-status');
  const format = value => statsNumber.format(value);
  const shortDate = day => statsDay.format(new Date(day + 'T00:00:00Z'));
  const cleanText = value => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
  const ctr = row => row.impressions ? row.adClicks / row.impressions : 0;
  let days = 30;
  let metric = 'views';
  let group = 'notes';
  let data;
  let requestId = 0;

  function selectButtons(container, attribute, value) {
    for (const button of container.querySelectorAll('button')) {
      button.setAttribute('aria-pressed', String(button.dataset[attribute] === String(value)));
    }
  }
  function updateSort() {
    const choices = group === 'ads' ? { adClicks: 'Clics', impressions: 'Impresiones', ctr: 'CTR' } :
      group === 'actions' ? { clicks: 'Clics' } : { clicks: 'Clics', views: 'Vistas' };
    sort.innerHTML = options(choices, Object.keys(choices)[0]);
  }
  function renderDetail() {
    if (!data) return;
    const ads = group === 'ads';
    const query = cleanText(search.value.trim());
    const sortKey = sort.value;
    const get = row => sortKey === 'ctr' ? ctr(row) : row[sortKey];
    const found = data.entries.filter(row => row.group === group).filter(row =>
      cleanText(row.label + ' ' + (ads ? campaignFormats[row.placement] || 'Banner de portada' : '')).includes(query)
    ).sort((a, b) => get(b) - get(a) || a.label.localeCompare(b.label, 'es'));
    const detail = find('#statistics-detail');
    if (!found.length) {
      detail.innerHTML = '<p class="stats-empty">' + (query ? 'No hay resultados para esa búsqueda.' : 'Todavía no hay actividad de este tipo en el período elegido.') + '</p>';
      return;
    }
    const columns = ads ? ['Ubicación', 'Impresiones', 'Clics', 'CTR'] : group === 'actions' ? ['Clics'] : ['Vistas', 'Clics'];
    const rows = found.map(row => {
      const values = ads ? [campaignFormats[row.placement] || 'Banner de portada', format(row.impressions), format(row.adClicks),
        row.impressions ? format(Math.round(ctr(row) * 1000) / 10) + ' %' : '—']
        : group === 'actions' ? [format(row.clicks)] : [format(row.views), format(row.clicks)];
      return '<tr><th scope="row">' + esc(row.label) + '</th>' + values.map((value, i) => '<td data-label="' + columns[i] + '">' + esc(value) + '</td>').join('') + '</tr>';
    });
    detail.innerHTML = '<p class="stats-count">' + format(found.length) + (found.length === 1 ? ' resultado' : ' resultados') +
      '</p><div class="statistics-table stats-detail-table"><table><thead><tr><th scope="col">' + statsGroups[group] +
      '</th>' + columns.map(label => '<th scope="col">' + label + '</th>').join('') + '</tr></thead><tbody>' + rows.join('') + '</tbody></table></div>';
  }
  function renderChart() {
    if (!data) return;
    const step = data.series.length === 90 ? 7 : 1;
    const points = [];
    for (let i = 0; i < data.series.length; i += step) {
      const block = data.series.slice(i, i + step);
      const first = shortDate(block[0].day);
      points.push({ label: block.length === 1 ? first : first + ' a ' + shortDate(block.at(-1).day),
        value: block.reduce((sum, row) => sum + row[metric], 0) });
    }
    const peak = Math.max(0, ...points.map(point => point.value));
    find('#statistics-trend').hidden = false;
    find('#statistics-chart-title').textContent = statsLabels[metric];
    find('#statistics-chart-help').textContent = statsHelp[metric] + (step === 7 ? ' Agrupado en bloques de 7 días.' : '');
    find('#statistics-peak').textContent = format(peak);
    find('#statistics-first').textContent = shortDate(data.first);
    find('#statistics-last').textContent = shortDate(data.today);
    find('#statistics-no-chart').hidden = peak > 0;
    chart.replaceChildren();
    const bars = points.map(point => {
      const bar = document.createElement('button');
      bar.type = 'button';
      bar.tabIndex = -1;
      bar.setAttribute('aria-label', point.label + ': ' + format(point.value));
      bar.style.setProperty('--bar-height', (peak ? point.value / peak * 100 : 0) + '%');
      bar.dataset.empty = String(point.value === 0);
      chart.append(bar);
      return bar;
    });
    let active;
    function inspect(index) {
      if (active !== undefined) {
        bars[active].tabIndex = -1;
        bars[active].classList.remove('current');
      }
      active = index;
      bars[index].tabIndex = 0;
      bars[index].classList.add('current');
      find('#statistics-point').textContent = points[index].label + ' · ' + format(points[index].value);
    }
    bars.forEach((bar, i) => {
      bar.onpointerenter = () => inspect(i);
      bar.onfocus = () => inspect(i);
      bar.onclick = () => inspect(i);
      bar.onkeydown = event => {
        const next = { ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: bars.length - 1 }[event.key];
        if (next === undefined) return;
        event.preventDefault();
        bars[Math.max(0, Math.min(bars.length - 1, next))].focus();
      };
    });
    if (bars.length) inspect(bars.length - 1);
    revealAction(chart);
  }
  async function reload() {
    const attempt = ++requestId;
    status.textContent = 'Cargando estadísticas…';
    panel.setAttribute('aria-busy', 'true');
    try {
      const result = await request('/api/admin/analytics?days=' + days);
      if (attempt !== requestId) return;
      data = result;
      find('#statistics-period').textContent = shortDate(data.first) + ' al ' + shortDate(data.today) + ' · Hora argentina';
      find('#statistics-export').href = '/api/admin/analytics.csv?days=' + days;
      totals.innerHTML = Object.entries(statsLabels).map(([key, label]) => '<button type="button" data-metric="' + key + '" aria-pressed="' +
        (key === metric) + '"><span>' + label + '</span><strong>' + format(data.totals[key]) + '</strong></button>').join('');
      find('#statistics-history').innerHTML = '<div class="statistics-table"><table><thead><tr><th>Fecha</th><th>Vistas</th><th>Clics en contenido</th><th>Impresiones</th><th>Clics en anuncios</th></tr></thead><tbody>' +
        [...data.series].reverse().map(row => '<tr><th scope="row">' + shortDate(row.day) + '</th><td>' + format(row.views) + '</td><td>' +
          format(row.clicks) + '</td><td>' + format(row.impressions) + '</td><td>' + format(row.adClicks) + '</td></tr>').join('') + '</tbody></table></div>';
      renderChart();
      renderDetail();
      status.textContent = '';
    } catch {
      if (attempt === requestId) status.textContent = 'No pudimos actualizar las estadísticas. Volvé a seleccionar el período.';
    } finally {
      if (attempt === requestId) panel.removeAttribute('aria-busy');
    }
  }
  periods.onclick = event => {
    const button = event.target.closest('[data-days]');
    if (!button) return;
    days = Number(button.dataset.days);
    selectButtons(periods, 'days', days);
    find('#statistics-export').href = '/api/admin/analytics.csv?days=' + days;
    void reload();
  };
  groups.onclick = event => {
    const button = event.target.closest('[data-stats-group]');
    if (!button || button.dataset.statsGroup === group) return;
    group = button.dataset.statsGroup;
    search.value = '';
    selectButtons(groups, 'statsGroup', group);
    updateSort();
    renderDetail();
  };
  totals.onclick = event => {
    const button = event.target.closest('[data-metric]');
    if (!button) return;
    metric = button.dataset.metric;
    selectButtons(totals, 'metric', metric);
    renderChart();
  };
  search.oninput = sort.onchange = renderDetail;
  updateSort();
  return { reload };
}

function admin() {
  const { actor } = settings;
  const isManager = actor.role === 'admin';
  const authorOnly = actor.role === 'author';
  const views = isManager ? Object.keys(workspaceViews) : ['inicio', 'notas', 'medios'];
  root.innerHTML = buildWorkspace(views, actor);
  const form = root.querySelector('#settings');
  const list = form.querySelector('#note-list');
  const notice = form.querySelector('.save-row .notice');
  const workspace = root.querySelector('.workspace');
  const feedback = workspace.querySelector('.workspace-feedback');
  const saveRow = form.querySelector('.save-row');
  const saveLabel = form.querySelector('#workspace-save-state');
  const heading = workspace.querySelector('.workspace-title h1');
  const noteSearch = form.querySelector('#note-search');
  const noteStatus = form.querySelector('#note-status');
  const mediaInput = workspace.querySelector('#media-upload');
  const mediaStatus = workspace.querySelector('#media-status');
  const mediaGrid = workspace.querySelector('#workspace-media');
  let dirty = false;
  let activeView = '';
  const stats = isManager ? bindStatistics(workspace.querySelector('#estadisticas')) : null;
  let loadMediaRequest = 0;

  function syncSave() {
    saveRow.hidden = !(dirty || editableViews.includes(activeView));
    saveLabel.textContent = dirty ? 'Cambios sin guardar' : 'Cambios guardados';
  }
  function changed() {
    dirty = true;
    notice.textContent = '';
    syncSave();
  }
  function showView(key, focus = true) {
    const view = views.includes(key) ? key : 'inicio';
    if (view === activeView) return;
    activeView = view;
    removeDock();
    for (const section of workspace.querySelectorAll('[data-view]')) section.hidden = section.dataset.view !== view;
    for (const link of workspace.querySelectorAll('.workspace-nav a')) {
      if (link.dataset.workspaceLink === view) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    }
    heading.textContent = workspaceViews[view][0];
    heading.nextElementSibling.textContent = workspaceViews[view][1];
    feedback.textContent = '';
    syncSave();
    if (view === 'medios') void refreshMedia();
    if (view === 'estadisticas') void stats?.reload();
    if (focus) {
      heading.focus({ preventScroll: true });
      window.scrollTo({ top: 0, behavior: 'instant' });
      revealAction(workspace.querySelector('[data-view="' + view + '"]'));
    }
  }
  function navigateWorkspace(key) {
    const hash = '#' + key;
    if (location.hash !== hash) history.pushState(null, '', hash);
    showView(key);
  }
  workspace.addEventListener('click', event => {
    const link = event.target.closest('[data-workspace-link]');
    if (!link || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    navigateWorkspace(link.dataset.workspaceLink);
  });
  window.addEventListener('popstate', () => showView(location.hash.slice(1)));
  window.addEventListener('hashchange', () => showView(location.hash.slice(1)));
  window.addEventListener('beforeunload', event => {
    if (!dirty) return;
    event.preventDefault();
    event.returnValue = true;
  });

  function filterNotes() {
    const query = noteSearch.value.trim().toLocaleLowerCase('es');
    const state = noteStatus?.value;
    let shown = 0;
    for (const editor of list.children) {
      const title = editor.querySelector('[name=title]').value.toLocaleLowerCase('es');
      editor.hidden = !title.includes(query) || !!state && editor.querySelector('[name=status]').value !== state;
      if (!editor.hidden) shown++;
    }
    const empty = form.querySelector('#notes-empty');
    empty.hidden = shown > 0;
    empty.textContent = list.children.length ? 'No encontramos notas con esos filtros.' : 'Todavía no hay notas.';
  }
  async function refreshMedia() {
    const attempt = ++loadMediaRequest;
    mediaStatus.textContent = 'Cargando biblioteca…';
    try {
      const urls = await request('/api/admin/media');
      if (attempt !== loadMediaRequest) return;
      mediaGrid.innerHTML = urls.map((url, i) => '<a href="' + esc(url) + '" target="_blank" rel="noopener" aria-label="Abrir ' +
        (videoAsset(url) ? 'video ' : 'imagen ') + (i + 1) + '">' + assetPreview(url) + '</a>').join('');
      mediaStatus.textContent = urls.length ? '' : 'Todavía no hay archivos cargados.';
    } catch (error) {
      if (attempt === loadMediaRequest) mediaStatus.textContent = error.message;
    }
  }
  mediaInput.onchange = async () => {
    const file = mediaInput.files[0];
    if (!file) return;
    mediaInput.disabled = true;
    mediaStatus.textContent = 'Subiendo archivo…';
    mediaStatus.dataset.tone = 'working';
    try {
      await uploadAsset(file, isManager);
      await refreshMedia();
      showFeedback('Archivo agregado a la biblioteca.', 'success');
    } catch (error) {
      setOutcome(mediaStatus, error.message, 'error');
    }
    finally { if (mediaStatus.dataset.tone === 'working') delete mediaStatus.dataset.tone; mediaInput.disabled = false; mediaInput.value = ''; }
  };
  form.addEventListener('input', event => {
    if (event.target === noteSearch || event.target === noteStatus) filterNotes();
    else if (event.target.type !== 'file') changed();
  });
  form.addEventListener('editor-change', changed);
  filterNotes();
  showView(location.hash.slice(1), false);
  if (isManager) {
    const appearance = form.querySelector('#apariencia');
    const preview = appearance.querySelector('.theme-sample');
    function refreshAppearance() {
      const theme = appearanceFromForm(form);
      applyAppearance(preview, theme);
      for (const output of appearance.querySelectorAll('[data-color]')) output.value = theme.colors[output.dataset.color];
      const warnings = themeWarnings(theme);
      appearance.querySelector('.theme-warning').textContent = warnings.length
        ? 'Contraste bajo: ' + warnings.join('; ') + '.' : '';
    }
    appearance.addEventListener('input', refreshAppearance);
    appearance.querySelector('#theme-reset').onclick = () => {
      for (const [key, style] of Object.entries(defaultTheme.type)) {
        for (const [option, value] of Object.entries(style)) form.elements['theme-' + key + '-' + option].value = value;
      }
      for (const [key, color] of Object.entries(defaultTheme.colors)) form.elements['theme-' + key].value = color;
      refreshAppearance();
      changed();
      showFeedback('Apariencia original restaurada. Guardá para publicarla.', 'info');
    };
    refreshAppearance();
  }
  function readAd() {
    const value = name => form.elements['ad-' + name].value;
    return { enabled: form.elements.enabled.checked, placement: value('placement'), title: value('title'), description: value('description'), image: value('image'), url: value('url'), button: value('button'), delay: value('delay'), frequency: value('frequency') };
  }
  bindUploads(form);
  const campaigns = form.querySelector('#campaign-list');
  if (isManager) {
    manageAccounts(root.querySelector('#accounts'));
    form.querySelector('#add-campaign').onclick = () => {
      if (campaigns.children.length >= 25) { notice.textContent = 'Podés guardar hasta 25 campañas.'; return; }
      const id = Array.from(crypto.getRandomValues(new Uint8Array(12)), byte => byte.toString(16).padStart(2, '0')).join('');
      campaigns.insertAdjacentHTML('beforeend', campaignEditor({ id }));
      campaigns.lastElementChild.open = true;
      bindUploads(campaigns.lastElementChild);
      campaigns.lastElementChild.querySelector('[name=campaign-title]').focus();
      revealAction(campaigns.lastElementChild);
      changed();
    };
    campaigns.addEventListener('input', event => {
      const editor = event.target.closest('.campaign');
      if (event.target.matches('[data-all-targets]')) {
        for (const checkbox of editor.querySelectorAll('[data-target]')) checkbox.checked = event.target.checked;
      } else if (event.target.matches('[data-target]')) {
        editor.querySelector('[data-all-targets]').checked = [...editor.querySelectorAll('[data-target]')].every(checkbox => checkbox.checked);
      }
      if (event.target.matches('[data-placement]')) {
        const { placements } = readCampaign(editor);
        editor.querySelector('.creative-guide').innerHTML = campaignGuide(placements);
        editor.querySelector('.campaign-previews').innerHTML = campaignPreviews(placements);
      }
      if (event.target.name === 'campaign-title') editor.querySelector('summary').textContent = event.target.value.trim() || 'Nueva campaña';
    });
    campaigns.addEventListener('click', event => {
      const editor = event.target.closest('.campaign');
      if (event.target.matches('[data-campaign-delete]')) {
        editor.remove();
        form.querySelector('#add-campaign').focus();
        changed();
        showFeedback('Campaña retirada de la lista. Guardá para aplicar.', 'info');
      }
      if (event.target.matches('[data-campaign-up]') && editor.previousElementSibling) {
        campaigns.insertBefore(editor, editor.previousElementSibling);
        event.target.focus();
        revealAction(editor);
        changed();
        showFeedback('Campaña movida. Guardá para aplicar el orden.', 'info');
      }
      if (!event.target.matches('[data-campaign-preview]')) return;
      const draft = readCampaign(editor);
      if (draft.url && !/^https?:\/\//i.test(draft.url)) { notice.textContent = 'Usá un enlace http:// o https://.'; return; }
      draft.title ||= 'Tu anuncio';
      const format = event.target.dataset.campaignPreview;
      if (format === 'sticky') stickyAd(draft, true);
      else if (format === 'popup') openModal(adMarkup(draft), 'ad-dialog campaign-popup', 'Vista previa de la publicidad');
      else openModal('<div class="sponsored-card">' + (format === 'top' ? bannerCreative(draft) : adMarkup(draft)) + '</div>', 'ad-dialog sponsored-preview sponsored-preview-' + format, 'Vista previa de la publicidad');
    });
    form.elements.enabled.addEventListener('input', () => {
      workspace.querySelector('.ad-state').textContent = form.elements.enabled.checked ? 'Activo' : 'Opcional';
    });
    root.querySelector('#preview-ad').onclick = () => {
      const draft = readAd();
      if (draft.url && !/^https?:\/\//i.test(draft.url)) { form.elements['ad-url'].reportValidity(); notice.textContent = 'Usá un enlace http:// o https://.'; return; }
      openModal(adMarkup({ ...draft, title: draft.title || 'Tu anuncio' }), 'ad-dialog', 'Vista previa de la publicidad');
    };
  }
  root.querySelector('#logout').onclick = async event => {
    const button = event.currentTarget;
    if (button.disabled) return;
    const finish = startAction(button, 'Cerrando sesión…');
    try { await request('/api/logout', 'POST'); location.reload(); }
    catch (error) { showFeedback(error.message, 'error'); }
    finally { finish(); }
  };
  root.querySelector('#add-note').onclick = () => {
    list.insertAdjacentHTML('beforeend', articleEditor({ id: Array.from(crypto.getRandomValues(new Uint8Array(12)), byte => byte.toString(16).padStart(2, '0')).join(''), title: '', category: 'Farándula', status: 'draft' }, list.children.length));
    const editor = list.lastElementChild;
    editor.open = true;
    bindUploads(editor);
    noteSearch.value = '';
    if (noteStatus) noteStatus.value = '';
    filterNotes();
    changed();
    editor.querySelector('[name=title]').focus();
    revealAction(editor);
  };
  function updateSummaries() {
    [...list.children].forEach((editor, i) => {
      editor.querySelector('summary').textContent = (!authorOnly && i === 0 ? 'Portada · ' : '') + (editor.querySelector('[name=title]').value.trim() || 'Nueva nota') + ' · ' + states[editor.querySelector('[name=status]').value];
    });
  }
  list.addEventListener('input', event => { if (['title', 'status'].includes(event.target.name)) updateSummaries(); });
  list.addEventListener('click', event => {
    const editor = event.target.closest('.editor');
    if (!editor) return;
    if (event.target.matches('[data-up]') && editor.previousElementSibling) {
      list.insertBefore(editor, editor.previousElementSibling);
      event.target.focus();
      revealAction(editor);
      changed();
      showFeedback('Nota movida. Guardá para aplicar el orden.', 'info');
    }
    if (event.target.matches('[data-delete]')) {
      editor.remove();
      filterNotes();
      root.querySelector('#add-note').focus();
      changed();
      showFeedback('Nota retirada de la lista. Guardá para aplicar.', 'info');
    }
    if (event.target.matches('[data-preview]')) openModal(story(readArticle(editor), true), 'story-preview', 'Vista previa de la nota');
    updateSummaries();
  });
  form.onsubmit = async event => {
    event.preventDefault();
    const submit = form.querySelector('.save-row button');
    if (submit.disabled) return;
    const invalid = [...form.elements].find(field => field.willValidate && !field.validity.valid);
    if (invalid) {
      navigateWorkspace(invalid.closest('[data-view]').dataset.view);
      const filtered = invalid.closest('[data-article]');
      if (filtered?.hidden) {
        noteSearch.value = '';
        if (noteStatus) noteStatus.value = '';
        filterNotes();
      }
      for (let parent = invalid.parentElement; parent !== form; parent = parent.parentElement) {
        if (parent.matches('details')) parent.open = true;
      }
      invalid.reportValidity();
      return;
    }
    if (form.querySelector('[data-pending]')) { notice.textContent = 'Esperá a que termine la carga de imágenes.'; return; }
    const finish = startAction(submit, 'Guardando…');
    notice.textContent = '';
    const editable = [...form.elements].filter(element => !element.disabled);
    editable.forEach(element => { element.disabled = true; });
    try {
      const notes = [...list.children].map(readArticle);
      const update = { revision: settings.revision, articles: notes };
      if (isManager) Object.assign(update, {
        name: form.elements['site-name'].value, description: form.elements['site-description'].value,
        contact: form.elements['site-contact'].value, logo: form.elements.logo.value,
        socials: Object.fromEntries(Object.keys(settings.socials).map(name => [name, form.elements['social-' + name].value])),
        theme: appearanceFromForm(form), ad: readAd(), campaigns: [...campaigns.children].map(readCampaign)
      });
      settings = await request('/api/admin/settings', 'PUT', update);
      articles = settings.articles || demo;
      articles.forEach((article, index) => { list.children[index].querySelector('[name=publishedAt]').value = localDate(article.publishedAt); });
      root.querySelectorAll('.brand').forEach(element => { element.outerHTML = brand(); });
      workspace.querySelector('[data-metric="notas"]').textContent = articles.length;
      const adMetric = workspace.querySelector('[data-metric="publicidad"]');
      if (adMetric) adMetric.textContent = settings.campaigns.filter(campaign => campaign.enabled).length + Number(!!settings.ad.enabled);
      dirty = false;
      syncSave();
      loader.querySelector('.page-loader-brand').innerHTML = settings.logo
        ? '<img src="' + esc(settings.logo) + '" alt="' + esc(siteName()) + '">'
        : '<span class="brand-icon" aria-hidden="true">✦</span><span>' + esc(siteName()) + '</span>';
      document.querySelector('meta[name="apple-mobile-web-app-title"]').content = siteName();
      document.querySelector('meta[name="application-name"]').content = siteName();
      for (const iconLink of document.querySelectorAll('link[rel="icon"], link[rel="apple-touch-icon"]')) {
        const url = new URL(iconLink.href);
        url.searchParams.set('v', 'panel-' + settings.revision);
        iconLink.href = url.href;
      }
      setOutcome(saveRow.hidden ? feedback : notice, authorOnly ? 'Borradores guardados.' : 'Cambios guardados.');
    } catch (error) {
      setOutcome(saveRow.hidden ? feedback : notice, error.message, 'error');
    } finally { editable.forEach(element => { element.disabled = false; }); finish(); }
  };
}
const loader = document.querySelector('#page-loader');
const progress = document.querySelector('#navigation-progress');
let leavingPage = false;
let loaderTimer;
let navigationTimeout;
function hideLoader() {
  clearTimeout(loaderTimer);
  clearTimeout(navigationTimeout);
  loader.hidden = true;
  progress.hidden = true;
  root.removeAttribute('aria-busy');
  leavingPage = false;
}
function showLoader({ navigation = false, cover = true } = {}) {
  clearTimeout(loaderTimer);
  progress.hidden = false;
  root.setAttribute('aria-busy', 'true');
  if (cover) loaderTimer = setTimeout(() => { loader.hidden = false; }, 180);
  if (navigation) {
    leavingPage = true;
    clearTimeout(navigationTimeout);
    navigationTimeout = setTimeout(hideLoader, 10000);
  }
}
const publicPath = /^\/(?:archivo|contacto|privacidad|baja|seccion\/[a-z]+|nota\/[a-z0-9-]+)?\/?$/;
let displayedUrl = new URL(location.href);
let navigation;
let pageAds;
const scrollPositions = new Map();

function renderPublic() {
  route = getRoute(location);
  selected = route[0] === 'seccion' && Object.hasOwn(sections, route[1]) ? sections[route[1]] : '';
  pageAds?.abort();
  adObserver?.disconnect();
  removeDock();
  if (modal.open) modal.close();
  pageAds = new AbortController();
  applyAppearance(document.documentElement, settings.theme);
  document.querySelector('meta[name="theme-color"]').content = normalizeTheme(settings.theme).colors.accent;
  const article = route[0] === 'nota' && articles.find(candidate => candidate.id === route[1]);
  const pages = ['contacto', 'privacidad', 'baja'];
  const content = !route.length ? home() : route[0] === 'seccion' && selected ? category() : route[0] === 'archivo' ? archive() : pages.includes(route[0]) ? information(route[0]) : story(article);
  root.innerHTML = header() + content + footer();
  const label = article?.title || ({ archivo: 'Archivo', contacto: 'Contacto', privacidad: 'Privacidad', baja: 'Baja del boletín' })[route[0]] || selected;
  document.title = label ? label + ' | ' + siteName() : route.length ? 'Página no encontrada | ' + siteName() : siteName() + ' | Espectáculos y cultura pop';
  connectHeader();
  const share = root.querySelector('#share');
  if (share) share.onclick = async () => {
    try {
      await navigator.clipboard.writeText(location.href);
      showFeedback('Enlace copiado.', 'success');
    }
    catch { window.prompt('Copiá el enlace de la nota', location.href); }
  };
  const signup = root.querySelector('#subscribe');
  if (signup) signup.onsubmit = async event => {
    event.preventDefault();
    const status = signup.querySelector('[role=status]');
    const submit = signup.querySelector('button');
    if (submit.disabled) return;
    const finish = startAction(submit, 'Enviando…');
    status.textContent = '';
    try {
      await request('/api/newsletter', 'POST', { email: new FormData(signup).get('email') });
      signup.reset();
      measure('action', 'newsletter');
      setOutcome(status, 'Recibimos tu solicitud.');
    } catch (error) { setOutcome(status, error.message, 'error'); }
    finally { finish(); }
  };
  const unsubscribe = root.querySelector('#unsubscribe');
  if (unsubscribe) unsubscribe.onclick = async () => {
    const status = root.querySelector('.info [role=status]');
    if (unsubscribe.disabled) return;
    const finish = startAction(unsubscribe, 'Confirmando…');
    let completed = false;
    try {
      await request('/api/newsletter/unsubscribe', 'POST', { token: new URLSearchParams(location.search).get('token') });
      completed = true;
      setOutcome(status, 'Tu baja quedó confirmada.');
    } catch (error) { setOutcome(status, error.message, 'error'); }
    finally { finish({ disabled: completed }); }
  };
  if (route[0] !== 'baja') {
    measure('view', location.pathname.replace(/\/$/, '') || '/');
    scheduleAds(article, pageAds.signal);
  }
}

function positionPage(url, restore) {
  if (!restore && url.hash) {
    let id;
    try { id = decodeURIComponent(url.hash.slice(1)); } catch { return; }
    const target = document.getElementById(id);
    if (target) { target.scrollIntoView({ behavior: 'instant' }); return; }
  }
  window.scrollTo({ top: restore ? scrollPositions.get(url.href) || 0 : 0, behavior: 'instant' });
}

async function navigate(url, { restore = false } = {}) {
  navigation?.abort();
  const controller = new AbortController();
  navigation = controller;
  scrollPositions.set(displayedUrl.href, window.scrollY);
  showLoader({ navigation: true, cover: false });
  if (modal.open) modal.close();
  try {
    const next = await request('/api/settings', 'GET', undefined, AbortSignal.any([controller.signal, AbortSignal.timeout(9000)]));
    if (controller.signal.aborted) return;
    function commit() {
      if (controller.signal.aborted) return;
      if (!restore) history.pushState(null, '', url);
      displayedUrl = new URL(location.href);
      settings = next;
      articles = settings.articles || demo;
      hideLoader();
      renderPublic();
      const heading = root.querySelector('main h1, main h2');
      if (heading) {
        heading.tabIndex = -1;
        heading.focus({ preventScroll: true });
      }
      positionPage(url, restore);
    }
    if (typeof document.startViewTransition === 'function' && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      await document.startViewTransition(commit).updateCallbackDone;
    } else {
      commit();
      revealAction(root.querySelector('main'));
    }
  } catch {
    if (controller.signal.aborted) return;
    if (restore) { location.reload(); return; }
    let status = document.querySelector('#navigation-error');
    if (!status) {
      status = document.createElement('p');
      status.id = 'navigation-error';
      status.setAttribute('role', 'status');
      document.body.append(status);
    }
    status.textContent = 'No pudimos abrir esa página. Volvé a intentarlo.';
  } finally {
    if (navigation === controller) {
      navigation = undefined;
      hideLoader();
    }
  }
}

document.addEventListener('click', event => {
  if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  const anchor = event.target.closest('a[href]');
  if (!anchor || (anchor.target && anchor.target !== '_self') || anchor.hasAttribute('download')) return;
  const url = new URL(anchor.href, location.href);
  if (url.origin !== location.origin) return;
  if (url.pathname === location.pathname && url.search === location.search) return;
  if (!isAdmin && settings && publicPath.test(url.pathname)) {
    event.preventDefault();
    document.querySelector('#navigation-error')?.remove();
    void navigate(url);
  } else if (publicPath.test(url.pathname) || url.pathname === '/admin') {
    showLoader({ navigation: true });
    if (modal.open) modal.close();
  }
});
document.addEventListener('submit', event => {
  if (event.defaultPrevented || !event.target.matches('.archive-filter')) return;
  event.preventDefault();
  measure('action', 'search-submit');
  const url = new URL(event.target.action);
  url.search = new URLSearchParams(new FormData(event.target));
  document.querySelector('#navigation-error')?.remove();
  void navigate(url);
});
if (!isAdmin) {
  document.addEventListener('click', measureClick);
  document.addEventListener('auxclick', event => { if (event.button === 1) measureClick(event); });
  window.addEventListener('pagehide', flushStats);
  document.addEventListener('visibilitychange', () => { if (document.hidden) flushStats(); });
  history.scrollRestoration = 'manual';
  window.addEventListener('popstate', () => {
    const url = new URL(location.href);
    if (url.pathname === displayedUrl.pathname && url.search === displayedUrl.search) {
      navigation?.abort();
      navigation = undefined;
      hideLoader();
      displayedUrl = url;
      positionPage(url, !url.hash);
      return;
    }
    if (publicPath.test(url.pathname)) void navigate(url, { restore: true });
  });
}
window.addEventListener('pageshow', event => { if (event.persisted) hideLoader(); });
showLoader();
try {
  settings = await request('/api/settings', 'GET', undefined, AbortSignal.timeout(9000));
  articles = settings.articles || demo;
  if (isAdmin) {
    const session = await request('/api/session');
    if (session.authenticated) await loadAdmin(); else login();
  } else {
    renderPublic();
    if (location.hash) positionPage(new URL(location.href), false);
  }
} catch (error) {
  root.innerHTML = '<main class="wrap inner"><h1>No pudimos cargar el portal</h1><p>' + esc(error.message) + '</p><a class="pill" href="/">Volver a intentar</a></main>';
} finally {
  document.documentElement.classList.remove('portal-booting');
  hideLoader();
}
