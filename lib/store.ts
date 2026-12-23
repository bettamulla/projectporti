// Postgres via node-postgres using DATABASE_URL (works with Supabase, Neon, etc.).
import pg from "pg";
import type { Analysis } from "./analyze";

export type ProjectStatus = "idle" | "importing" | "analyzing" | "syncing" | "ready" | "error";

export type Project = {
  id: string; owner: string; repo: string; url: string; description?: string; sha: string; branch: string;
  paths: string[]; analysis: Analysis; provider: string;
  vision: string; answers: Record<string, string>;
  history: { at: string; sha: string; summary: string }[]; updated: string;
  status?: ProjectStatus;
  statusMessage?: string;
  error?: string;
};

type Row = {
  id: string; owner: string; repo: string; url: string; description: string | null; sha: string; branch: string;
  paths: string[]; analysis: Analysis; provider: string;
  vision: string; answers: Record<string, string>;
  history: { at: string; sha: string; summary: string }[]; updated: Date | string;
  status: ProjectStatus; status_message: string; error: string | null;
};

const IN_FLIGHT: ProjectStatus[] = ["importing", "analyzing", "syncing"];
const STALE_MS = 5 * 60 * 1000;

const toProject = (r: Row): Project => {
  const updated = r.updated instanceof Date ? r.updated.toISOString() : String(r.updated);
  let status: ProjectStatus = r.status ?? "ready";
  let statusMessage = r.status_message ?? "";
  let error = r.error ?? undefined;
  // A killed request (platform timeout, server restart) never writes its own error.
  if (IN_FLIGHT.includes(status) && Date.now() - new Date(updated).getTime() > STALE_MS) {
    status = "error";
    statusMessage = "Stalled";
    error = "The analysis stopped responding. Use Sync with GitHub to retry.";
  }
  return {
    id: r.id, owner: r.owner, repo: r.repo, url: r.url, description: r.description ?? "", sha: r.sha, branch: r.branch,
    paths: r.paths ?? [], analysis: r.analysis, provider: r.provider ?? "",
    vision: r.vision ?? "", answers: r.answers ?? {}, history: r.history ?? [],
    updated, status, statusMessage, error,
  };
};

let pool: pg.Pool | null = null;
let ready: Promise<void> | null = null;

async function init(client: pg.PoolClient) {
  await client.query(`create table if not exists public.projects (
    id text primary key,
    owner text not null,
    repo text not null,
    url text not null,
    description text not null default '',
    sha text not null default '',
    branch text not null default '',
    paths jsonb not null default '[]'::jsonb,
    analysis jsonb not null default '{}'::jsonb,
    provider text not null default '',
    vision text not null default '',
    answers jsonb not null default '{}'::jsonb,
    history jsonb not null default '[]'::jsonb,
    updated timestamptz not null default now(),
    status text not null default 'ready',
    status_message text not null default '',
    error text
  )`);
  // Additive migration for databases created before the description column existed.
  await client.query(`alter table public.projects add column if not exists description text not null default ''`);
}

function db() {
  const connectionString = (process.env.DATABASE_URL || "").trim();
  if (!connectionString || !/^postgres(ql)?:\/\//i.test(connectionString)) {
    throw new Error("Storage not configured: set DATABASE_URL to a postgresql:// connection string");
  }
  if (!pool) pool = new pg.Pool({ connectionString, ssl: { rejectUnauthorized: false }, max: 3 });
  if (!ready) {
    ready = (async () => {
      const c = await pool!.connect();
      try { await init(c); } finally { c.release(); }
    })().catch((e) => { ready = null; throw e; });
  }
  return { pool, ready };
}

export async function save(p: Project) {
  const { pool, ready } = db();
  await ready;
  await pool.query(
    `insert into public.projects
      (id, owner, repo, url, description, sha, branch, paths, analysis, provider, vision, answers, history, updated, status, status_message, error)
     values ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9::jsonb,$10,$11,$12::jsonb,$13::jsonb,$14,$15,$16,$17)
     on conflict (id) do update set
      owner=excluded.owner, repo=excluded.repo, url=excluded.url, description=excluded.description,
      sha=excluded.sha, branch=excluded.branch,
      paths=excluded.paths, analysis=excluded.analysis, provider=excluded.provider, vision=excluded.vision,
      answers=excluded.answers, history=excluded.history, updated=excluded.updated,
      status=excluded.status, status_message=excluded.status_message, error=excluded.error`,
    [p.id, p.owner, p.repo, p.url, p.description ?? "", p.sha, p.branch, JSON.stringify(p.paths ?? []), JSON.stringify(p.analysis),
     p.provider ?? "", p.vision ?? "", JSON.stringify(p.answers ?? {}), JSON.stringify(p.history ?? []),
     p.updated, p.status ?? "ready", p.statusMessage ?? "", p.error ?? null]
  );
}

export async function get(id: string): Promise<Project | null> {
  const { pool, ready } = db();
  await ready;
  const r = await pool.query<Row>("select * from public.projects where id = $1", [id]);
  return r.rows[0] ? toProject(r.rows[0]) : null;
}

export async function list(): Promise<Project[]> {
  const { pool, ready } = db();
  await ready;
  const r = await pool.query<Row>("select * from public.projects order by updated desc");
  return r.rows.map(toProject);
}
