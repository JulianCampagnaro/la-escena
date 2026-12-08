import { resolve, join } from 'node:path';
import { loadStore } from './editorial.mjs';
import { blobMedia, localMedia } from './media.mjs';
import { openPostgres } from './postgres.mjs';

function localAccess() {
  const sessions = new Map();
  const limits = new Map();
  const timeToLive = 15 * 60_000;
  setInterval(() => {
    const now = Date.now();
    for (const [key, expires] of sessions) if (expires <= now) sessions.delete(key);
    for (const [key, entry] of limits) if (entry.expires <= now) limits.delete(key);
  }, 60_000).unref();
  return {
    sessions: {
      has: key => sessions.get(key) > Date.now(),
      add: (key, expires) => sessions.set(key, expires),
      remove: key => sessions.delete(key)
    },
    limits: {
      increment(key) {
        const now = Date.now();
        let entry = limits.get(key);
        if (!entry || entry.expires <= now) {
          entry = { expires: now + timeToLive, hits: 0 };
          limits.set(key, entry);
        }
        return ++entry.hits;
      },
      reset: key => limits.delete(key)
    }
  };
}

export async function runtime(env) {
  const databaseUrl = env.DATABASE_URL;
  const blobToken = env.BLOB_READ_WRITE_TOKEN;
  if (env.VERCEL === '1' && (!databaseUrl || !blobToken || !env.ADMIN_PASSWORD)) {
    throw new Error('Configurá DATABASE_URL, BLOB_READ_WRITE_TOKEN y ADMIN_PASSWORD en Vercel.');
  }
  if (databaseUrl || blobToken) {
    if (!databaseUrl || !blobToken) throw new Error('Para usar almacenamiento remoto configurá DATABASE_URL y BLOB_READ_WRITE_TOKEN.');
    const database = openPostgres(databaseUrl);
    return { store: database, sessions: database.sessions, limits: database.limits, media: blobMedia(database.media, blobToken) };
  }
  const directory = resolve(env.DATA_DIR || 'data');
  return { store: await loadStore(directory), media: localMedia(join(directory, 'media')), ...localAccess() };
}
