import pg from 'pg';
import { initial } from './editorial.mjs';

const schema = `
CREATE TABLE IF NOT EXISTS escena_state (
  id integer PRIMARY KEY CHECK (id = 1),
  document jsonb NOT NULL
);
CREATE TABLE IF NOT EXISTS escena_sessions (
  token_hash text PRIMARY KEY,
  expires_at timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS escena_throttles (
  key text PRIMARY KEY,
  hits integer NOT NULL,
  expires_at timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS escena_analytics (
  day date NOT NULL,
  type text NOT NULL,
  target text NOT NULL,
  placement text NOT NULL,
  category text NOT NULL,
  label text NOT NULL,
  total bigint NOT NULL,
  PRIMARY KEY (day, type, target, placement, category)
);
CREATE TABLE IF NOT EXISTS escena_media (
  filename text PRIMARY KEY,
  url text NOT NULL
);
`;

export function openPostgres(connectionString) {
  const pool = new pg.Pool({ connectionString, max: 2, allowExitOnIdle: true, connectionTimeoutMillis: 8000 });
  pool.on('error', error => console.error('Conexión inactiva de Postgres:', error.code || error.name));
  let ready;

  async function transaction(work) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const result = await work(client);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      throw error;
    } finally {
      client.release();
    }
  }

  function initialize() {
    ready ||= transaction(async client => {
      await client.query('SELECT pg_advisory_xact_lock(773012425)');
      await client.query(schema);
      await client.query('INSERT INTO escena_state VALUES (1, $1) ON CONFLICT DO NOTHING', [initial]);
    }).catch(error => { ready = undefined; throw error; });
    return ready;
  }

  async function query(sql, values) {
    await initialize();
    return pool.query(sql, values);
  }

  return {
    async get() {
      const result = await query('SELECT document FROM escena_state WHERE id = 1');
      return { ...initial, ...result.rows[0].document };
    },
    async update(change) {
      await initialize();
      return transaction(async client => {
        const result = await client.query('SELECT document FROM escena_state WHERE id = 1 FOR UPDATE');
        const current = { ...initial, ...result.rows[0].document };
        const next = await change(current);
        if (next !== current) await client.query('UPDATE escena_state SET document = $1 WHERE id = 1', [next]);
        return next;
      });
    },
    sessions: {
      async has(key) {
        const result = await query('SELECT 1 FROM escena_sessions WHERE token_hash = $1 AND expires_at > now()', [key]);
        return result.rowCount === 1;
      },
      async add(key, expiresAt) {
        await query('DELETE FROM escena_sessions WHERE expires_at <= now()');
        await query('INSERT INTO escena_sessions VALUES ($1, $2)', [key, new Date(expiresAt)]);
      },
      async remove(key) {
        await query('DELETE FROM escena_sessions WHERE token_hash = $1', [key]);
      }
    },
    limits: {
      async increment(key) {
        const result = await query(`
          INSERT INTO escena_throttles VALUES ($1, 1, now() + interval '15 minutes')
          ON CONFLICT (key) DO UPDATE SET
            hits = CASE WHEN escena_throttles.expires_at <= now() THEN 1 ELSE escena_throttles.hits + 1 END,
            expires_at = CASE WHEN escena_throttles.expires_at <= now() THEN excluded.expires_at ELSE escena_throttles.expires_at END
          RETURNING hits
        `, [key]);
        if (result.rows[0].hits === 1) await query('DELETE FROM escena_throttles WHERE expires_at <= now()');
        return result.rows[0].hits;
      },
      async reset(key) {
        await query('DELETE FROM escena_throttles WHERE key = $1', [key]);
      }
    },
    analytics: {
      async add(day, rows) {
        await query(`
          INSERT INTO escena_analytics (day, type, target, placement, category, label, total)
          SELECT $1::date, type, target, placement, "group", label, total
          FROM jsonb_to_recordset($2::jsonb) AS event(type text, target text, placement text, "group" text, label text, total bigint)
          ORDER BY type, target, placement, "group"
          ON CONFLICT (day, type, target, placement, category) DO UPDATE
          SET total = escena_analytics.total + excluded.total, label = excluded.label
        `, [day, JSON.stringify(rows)]);
      },
      async read(since) {
        const result = await query(`
          SELECT to_char(day, 'YYYY-MM-DD') AS day, type, target, placement, category AS "group", label, total
          FROM escena_analytics WHERE day >= $1
        `, [since]);
        return result.rows.map(row => ({ ...row, total: Number(row.total) }));
      }
    },
    media: {
      async find(filename) {
        const result = await query('SELECT url FROM escena_media WHERE filename = $1', [filename]);
        return result.rows[0]?.url;
      },
      async add(filename, url) {
        await query('INSERT INTO escena_media VALUES ($1, $2) ON CONFLICT (filename) DO UPDATE SET url = excluded.url', [filename, url]);
      },
      async list() {
        const result = await query('SELECT filename FROM escena_media ORDER BY filename');
        return result.rows.map(row => row.filename);
      }
    },
    close: () => pool.end()
  };
}
