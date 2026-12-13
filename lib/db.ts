import { neon } from "@neondatabase/serverless";

const url = process.env.DATABASE_URL || process.env.POSTGRES_URL || "";
// 로컬 시험 전용: 개발 모드에서 LOCAL_PG_URL이 있으면 로컬 Postgres를 같은 방식으로 쓴다 (배포에선 동작 안 함)
const localPg = (process.env.NODE_ENV !== "production" || process.env.LOCAL_TEST === "1") ? process.env.LOCAL_PG_URL || "" : "";
export const hasDb = Boolean(url || localPg);

type Sql = ReturnType<typeof neon>;
function localSql(conn: string): Sql {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { Pool } = require("pg");
  const pool = new Pool({ connectionString: conn });
  const run = async (text: string, params: unknown[] = []) => (await pool.query(text, params)).rows;
  const fn = ((strings: TemplateStringsArray, ...vals: unknown[]) =>
    run(strings.reduce((a, s, i) => a + s + (i < vals.length ? `$${i + 1}` : ""), ""), vals)) as unknown as Sql;
  (fn as unknown as { query: typeof run }).query = run;
  return fn;
}
export const sql: Sql = localPg ? localSql(localPg) : url ? neon(url) : (null as unknown as Sql);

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
  `alter table episodes add column if not exists is_sample boolean default false`,
  `alter table episodes add column if not exists audio_pathname text`,
  `alter table episodes add column if not exists audio_size bigint`,
  `alter table episodes add column if not exists audio_mime text`,
  `alter table episodes add column if not exists audio_expires_at timestamptz`,
  `alter table episodes add column if not exists gem_file text`,
  `alter table episodes add column if not exists gem_uri text`,
  `alter table episodes add column if not exists gem_mime text`,
  `alter table episodes add column if not exists chunk_total int default 0`,
  `alter table episodes add column if not exists chunk_done int default 0`,
  `alter table episodes add column if not exists chunk_attempts int default 0`,
  `alter table episodes add column if not exists job_token text`,
  `alter table episodes add column if not exists lock_until timestamptz`,
  `alter table episodes add column if not exists transcript_done boolean default false`,
  `alter table episodes add column if not exists job_error text`,
  `alter table episodes add column if not exists job_updated_at timestamptz`,
  `alter table episodes add column if not exists draft_state text`,
  `alter table episodes add column if not exists draft_error text`,
  `alter table episodes add column if not exists sample_kind text`,
  `alter table episodes add column if not exists plan_state text`,
  `alter table login_tokens add column if not exists code_hash text`,
  `alter table login_tokens add column if not exists attempts int not null default 0`,
  `alter table users add column if not exists provider text`,
  `alter table users add column if not exists agreed_at timestamptz`,
  `alter table sessions add column if not exists device_id text`,
  `alter table sessions add column if not exists user_agent text`,
  `alter table sessions add column if not exists ip text`,
  `alter table sessions add column if not exists last_seen timestamptz`,
  `alter table episodes add column if not exists plan_error text`,
  `alter table episodes add column if not exists plan_json jsonb`,
  `alter table episodes add column if not exists plan_files jsonb`,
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
