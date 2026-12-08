import { readFile, readdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { initial, mediaPattern, persistInlineMedia, videoPattern } from '../editorial.mjs';
import { blobMedia, mediaTypes } from '../media.mjs';
import { openPostgres } from '../postgres.mjs';

const { DATABASE_URL, BLOB_READ_WRITE_TOKEN, DATA_DIR } = process.env;
if (!DATABASE_URL || !BLOB_READ_WRITE_TOKEN) throw new Error('Configurá DATABASE_URL y BLOB_READ_WRITE_TOKEN antes de importar.');
const directory = resolve(DATA_DIR || 'data');
const snapshot = { ...initial, ...JSON.parse(await readFile(join(directory, 'settings.json'), 'utf8')) };
const database = openPostgres(DATABASE_URL);
const media = blobMedia(database.media, { token: BLOB_READ_WRITE_TOKEN });

try {
  const files = await readdir(join(directory, 'media')).catch(error => {
    if (error.code === 'ENOENT') return [];
    throw error;
  });
  const current = await database.get();
  if (current.revision || current.subscribers.length) throw new Error('La base ya contiene datos. La importación se hace sobre una base vacía.');
  for (const name of files) {
    const video = videoPattern.test('/media/' + name);
    if (!video && !mediaPattern.test('/media/' + name)) continue;
    const bytes = await readFile(join(directory, 'media', name));
    const mime = mediaTypes[name.split('.').at(-1)];
    const imported = await media.save('data:' + mime + ';base64,' + bytes.toString('base64'), video);
    if (imported !== '/media/' + name) throw new Error('El contenido del archivo no corresponde con su nombre: ' + name);
  }
  const imported = await persistInlineMedia(snapshot, media.save);
  await database.update(state => {
    if (state.revision || state.subscribers.length) throw new Error('La base recibió cambios durante la importación.');
    return { ...imported, revision: Math.max(1, imported.revision) };
  });
  console.log('Importación completa. Verificá la portada, el panel y la biblioteca.');
} finally {
  await database.close();
}
