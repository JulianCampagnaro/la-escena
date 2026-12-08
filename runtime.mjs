import { resolve, join } from 'node:path';
import { loadStore } from './editorial.mjs';
import { blobMedia, localMedia } from './media.mjs';
import { openPostgres } from './postgres.mjs';
import { localAnalytics } from './analytics.mjs';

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

export function remoteConfig(env) {
  const databaseUrl = env.DATABASE_URL || env.DATABASE_DATABASE_URL || env.DATABASE_POSTGRES_URL || env.POSTGRES_URL;
  const blob = env.BLOB_READ_WRITE_TOKEN ? { token: env.BLOB_READ_WRITE_TOKEN } :
    env.BLOB_STORE_ID ? { storeId: env.BLOB_STORE_ID } : null;
  return { databaseUrl, blob };
}

export async function runtime(env) {
  const { databaseUrl, blob } = remoteConfig(env);
  if (env.VERCEL === '1' && (!databaseUrl || !blob || !env.ADMIN_PASSWORD)) {
    throw new Error('Conectá Postgres y Vercel Blob y configurá ADMIN_PASSWORD en Vercel.');
  }
  if (databaseUrl || blob) {
    if (!databaseUrl || !blob) throw new Error('Para usar almacenamiento remoto conectá Postgres y Vercel Blob.');
    const database = openPostgres(databaseUrl);
    return { store: database, sessions: database.sessions, limits: database.limits, analytics: database.analytics, media: blobMedia(database.media, blob) };
  }
  const directory = resolve(env.DATA_DIR || 'data');
  return { store: await loadStore(directory), analytics: await localAnalytics(join(directory, 'analytics')), media: localMedia(join(directory, 'media')), ...localAccess() };
}
