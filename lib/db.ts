import { neon } from "@neondatabase/serverless";

const url = process.env.DATABASE_URL || process.env.POSTGRES_URL || "";
export const hasDb = Boolean(url);
export const sql = hasDb ? neon(url) : (null as unknown as ReturnType<typeof neon>);

// 첫 요청 때 표를 만든다 (있으면 건너뜀)
const SCHEMA = [
  `create table if not exists users (
     id bigserial primary key, email text unique not null, name text default '',
     plan text not null default 'free', created_at timestamptz default now())`,
  `create table if not exists login_tokens (
     token_hash text primary key, email text not null, expires_at timestamptz not null,
     used_at timestamptz, created_at timestamptz default now())`,
  `create table if not exists sessions (
     token_hash text primary key, user_id bigint not null references users(id) on delete cascade,
     expires_at timestamptz not null, created_at timestamptz default now())`,
  `create table if not exists episodes (
     id bigserial primary key, user_id bigint not null references users(id) on delete cascade,
     number int, title text not null, hosts jsonb not null default '[]', guests jsonb not null default '[]',
     duration_sec int, status text not null default 'input', guest_consent boolean default false,
     minutes_used int default 0, source text default 'audio', copied boolean default false,
     error text, created_at timestamptz default now(), updated_at timestamptz default now())`,
  `create table if not exists segments (
     id bigserial primary key, episode_id bigint not null references episodes(id) on delete cascade,
     start_sec int not null, speaker text not null, text text not null, idx int not null)`,
  `create table if not exists note_lines (
     id bigserial primary key, episode_id bigint not null references episodes(id) on delete cascade,
     text text not null, evidence_sec int, confirmed boolean default false, idx int not null)`,
  `create table if not exists chapters (
     id bigserial primary key, episode_id bigint not null references episodes(id) on delete cascade,
     start_sec int not null, title text not null, idx int not null)`,
  `create table if not exists links (
     id bigserial primary key, episode_id bigint not null references episodes(id) on delete cascade,
     mentioned_sec int, label text not null, url text default '', sponsored boolean default false,
     reachable boolean, idx int not null)`,
  `create table if not exists templates (
     user_id bigint primary key references users(id) on delete cascade,
     header text default '', footer text default '', ord jsonb default '["summary","chapters","links"]',
     hashtags jsonb default '[]', tone text default 'formal')`,
  `create table if not exists usage (
     user_id bigint not null references users(id) on delete cascade, month text not null,
     minutes_used int not null default 0, extra_minutes int not null default 0, primary key (user_id, month))`,
  `create table if not exists members (
     id bigserial primary key, owner_id bigint not null references users(id) on delete cascade,
     email text not null, status text default 'invited', created_at timestamptz default now(),
     unique (owner_id, email))`,
  `create table if not exists audit_log (
     id bigserial primary key, actor_id bigint, action text not null, target text,
     before jsonb, after jsonb, at timestamptz default now())`,
  `alter table episodes add column if not exists script text`,
  `alter table episodes add column if not exists script_format text`,
  `alter table episodes add column if not exists audio_name text`,
  `alter table episodes add column if not exists consent_guests jsonb default '[]'`,
  `alter table episodes add column if not exists consent_at timestamptz`,
  `create index if not exists episodes_user_idx on episodes(user_id, created_at desc)`,
];

let ready: Promise<void> | null = null;
export function ensureSchema() {
  if (!hasDb) return Promise.resolve();
  if (!ready) {
    ready = (async () => {
      for (const q of SCHEMA) await sql.query(q);
    })().catch((e) => {
      ready = null;
      throw e;
    });
  }
  return ready;
}

export async function audit(actorId: number | null, action: string, target: string, before?: unknown, after?: unknown) {
  await sql`insert into audit_log (actor_id, action, target, before, after)
            values (${actorId}, ${action}, ${target}, ${JSON.stringify(before ?? null)}, ${JSON.stringify(after ?? null)})`;
}
