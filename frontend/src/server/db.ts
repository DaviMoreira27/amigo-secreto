import { neon, NeonQueryFunction } from '@neondatabase/serverless';

let sqlInstance: NeonQueryFunction<false, false> | null = null;

export function getSql(): NeonQueryFunction<false, false> {
  if (!sqlInstance) {
    const url = process.env['DATABASE_URL'];
    if (!url) {
      throw new Error('DATABASE_URL não configurada');
    }
    sqlInstance = neon(url);
  }
  return sqlInstance;
}

const SCHEMA: string[] = [
  `CREATE TABLE IF NOT EXISTS organizers (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    email text NOT NULL UNIQUE,
    password_hash text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS groups (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    organizer_id uuid NOT NULL REFERENCES organizers(id) ON DELETE CASCADE,
    name text NOT NULL,
    gift_limit_cents integer NOT NULL CHECK (gift_limit_cents > 0),
    event_date date NULL,
    invite_token text NOT NULL UNIQUE,
    status text NOT NULL DEFAULT 'drawn',
    created_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS participants (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    group_id uuid NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
    name text NOT NULL,
    pin_hash text NULL,
    failed_attempts integer NOT NULL DEFAULT 0,
    first_access_at timestamptz NULL
  )`,
  `CREATE TABLE IF NOT EXISTS assignments (
    group_id uuid NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
    giver_id uuid NOT NULL UNIQUE REFERENCES participants(id) ON DELETE CASCADE,
    receiver_id uuid NOT NULL UNIQUE REFERENCES participants(id) ON DELETE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS wishes (
    participant_id uuid NOT NULL REFERENCES participants(id) ON DELETE CASCADE,
    position smallint NOT NULL CHECK (position BETWEEN 1 AND 3),
    description text NOT NULL,
    link text NULL,
    PRIMARY KEY (participant_id, position)
  )`,
  `CREATE INDEX IF NOT EXISTS participants_group_idx ON participants(group_id)`,
];

let schemaPromise: Promise<void> | null = null;

export function ensureSchema(): Promise<void> {
  if (!schemaPromise) {
    schemaPromise = (async () => {
      const sql = getSql();
      for (const stmt of SCHEMA) {
        await sql.query(stmt);
      }
    })().catch((err) => {
      schemaPromise = null;
      throw err;
    });
  }
  return schemaPromise;
}
