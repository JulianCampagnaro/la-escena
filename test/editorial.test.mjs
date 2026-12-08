import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { decodeMedia, initial, loadStore, normalize, publicSettings } from '../editorial.mjs';
import { html, pageInfo, rss, sitemap } from '../seo.mjs';

const note = (id, status, publishedAt = '') => ({ id, status, publishedAt, category: 'TV', title: id, body: 'Artículo de prueba.' });

test('El sitio público excluye borradores, fechas futuras y suscripciones', () => {
  const state = normalize({
    ...initial,
    articles: [
      note('borrador', 'draft'),
      note('futuro', 'scheduled', '2999-01-01'),
      note('vencido', 'scheduled', '2020-01-01'),
      note('publicado', 'published')
    ]
  }, { ...initial, subscribers: [{ email: 'private@example.com' }] });
  const publicState = publicSettings(state);
  assert.deepEqual(publicState.articles.map(article => article.id), ['vencido', 'publicado']);
  assert.equal(publicState.subscribers, undefined);
  assert.equal(pageInfo('/nota/borrador', publicState).found, false);
  assert.equal(pageInfo('/seccion/constructor', publicState).found, false);
  for (const feed of [sitemap, rss]) {
    assert.match(feed(publicState, 'https://example.com'), /\/nota\/publicado/);
    assert.doesNotMatch(feed(publicState, 'https://example.com'), /borrador|futuro|private/);
  }
});

test('Valida formatos, publicación programada y URLs', async () => {
  const bytes = await readFile(new URL('../public/img/portada.webp', import.meta.url));
  const { filename } = decodeMedia('data:image/webp;base64,' + bytes.toString('base64'));
  assert.match(filename, /^[a-f0-9]{64}\.webp$/);
  assert.throws(() => decodeMedia('data:image/png;base64,' + bytes.toString('base64')), /formato/);
  assert.throws(() => normalize({ ...initial, articles: [note('nota', 'scheduled')] }, initial), /fecha/);
  assert.throws(() => normalize({ ...initial, socials: { Instagram: 'javascript:alert(1)' } }, initial), /enlace/);
});

test('Los metadatos y el texto editorial se escapan en HTML inicial', () => {
  const danger = '<script>alert("hola")</script> $&';
  const publicState = publicSettings(normalize({ ...initial, articles: [{ ...note('nota', 'published'), title: danger }] }, initial));
  const rendered = html('<!--HEAD--><div><!--CONTENT--></div>', '/nota/nota', publicState, 'https://example.com');
  assert.match(rendered, /&lt;script&gt;/);
  assert.match(rendered, /\\u003cscript>/);
  assert.match(rendered, /\$&amp;/);
  assert.doesNotMatch(rendered, /<script>alert/);
});

test('El almacenamiento serializa cambios y recupera el estado guardado', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'la-escena-'));
  try {
    const store = await loadStore(dir);
    await Promise.all(Array.from({ length: 10 }, () => store.update(current => ({ ...current, revision: current.revision + 1 }))));
    await assert.rejects(store.update(() => { throw new Error('cambio inválido'); }), /inválido/);
    await store.update(current => ({ ...current, name: 'Revista' }));
    const reopened = await loadStore(dir);
    assert.equal(reopened.get().revision, 10);
    assert.equal(reopened.get().name, 'Revista');
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test('Las campañas activas requieren destinos y conservan la frecuencia al volver a guardar', () => {
  const campaign = { id: 'campana-tv', enabled: true, title: 'Anuncio', placement: 'sticky', targets: ['tv', 'tv', 'invalido'] };
  assert.throws(() => normalize({ ...initial, campaigns: [{ ...campaign, targets: [] }] }, initial), /sección/);
  const saved = normalize({ ...initial, campaigns: [campaign, { ...campaign, id: 'oculta', enabled: false }] }, initial);
  assert.deepEqual(publicSettings(saved).campaigns.map(item => item.targets), [['tv']]);
  assert.equal(normalize(saved, saved).campaigns[0].revision, saved.campaigns[0].revision);
});

test('Una campaña admite varias ubicaciones y conserva campañas anteriores', () => {
  const campaign = { id: 'campana-tv', enabled: true, title: 'Anuncio', placement: 'popup', targets: ['tv'] };
  const previous = normalize({ ...initial, campaigns: [campaign] }, initial);
  const edited = normalize({
    ...previous, campaigns: [{ ...campaign, placements: ['below', 'right', 'popup', 'popup'] }]
  }, previous);
  assert.deepEqual(edited.campaigns[0].placements, ['popup', 'right', 'below']);
  assert.deepEqual(publicSettings(edited).campaigns[0].placements, ['popup', 'right', 'below']);
  assert.throws(() => normalize({ ...initial, campaigns: [{ ...campaign, placements: [] }] }, initial), /ubicación/);
});
