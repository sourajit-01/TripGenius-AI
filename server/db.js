import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import pg from 'pg'

const schema = `
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, name TEXT NOT NULL, password TEXT,
  google_sub TEXT UNIQUE, preferences TEXT NOT NULL DEFAULT '{}', created TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS trips (
  id TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  data TEXT NOT NULL, rev INTEGER NOT NULL DEFAULT 1, share TEXT UNIQUE, updated TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS collaborators (
  trip TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE, email TEXT NOT NULL, user_id TEXT REFERENCES users(id) ON DELETE CASCADE, invite TEXT NOT NULL, PRIMARY KEY(trip,email)
);
CREATE TABLE IF NOT EXISTS wishlist (
  owner TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, destination TEXT NOT NULL, PRIMARY KEY(owner,destination)
);
CREATE TABLE IF NOT EXISTS reviews (
  owner TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, destination TEXT NOT NULL,
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5), body TEXT NOT NULL, updated TEXT NOT NULL,
  PRIMARY KEY(owner,destination)
);
CREATE INDEX IF NOT EXISTS trip_owner_idx ON trips(owner);
CREATE INDEX IF NOT EXISTS session_expiry_idx ON sessions(expires);
CREATE INDEX IF NOT EXISTS session_user_idx ON sessions(user_id);
CREATE INDEX IF NOT EXISTS collaborator_email_idx ON collaborators(email);
CREATE INDEX IF NOT EXISTS review_destination_idx ON reviews(destination);
`

export async function connect() {
  if (process.env.DATABASE_URL) {
    const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 4, idleTimeoutMillis: 15_000, connectionTimeoutMillis: 8_000, allowExitOnIdle: true })
    pool.on('error', error => console.error('Database connection:', error.code))
    const client = await pool.connect()
    try {
      await client.query('BEGIN')
      await client.query("SELECT pg_advisory_xact_lock(hashtext('tripgenius/schema/v1'))")
      await client.query(schema)
      await client.query('COMMIT')
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {})
      throw err
    } finally {
      client.release()
    }
    return {
      async all(sql, ...args) {
        let i = 0
        return (await pool.query(sql.replace(/\?/g, () => '$' + ++i), args)).rows
      }
    }
  }
  if (process.env.NODE_ENV === 'production' || process.env.VERCEL === '1') throw new Error('Set DATABASE_URL for production.')
  const { DatabaseSync } = await import('node:sqlite')
  const file = process.env.DEMO_DB_PATH || 'data/tripgenius.sqlite'
  if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true })
  const db = new DatabaseSync(file)
  db.exec('PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000; PRAGMA journal_mode = WAL;')
  db.exec(schema)
  return { async all(sql, ...args) { return db.prepare(sql).all(...args) } }
}
