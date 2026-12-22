// Postgres via node-postgres using DATABASE_URL (works with Supabase, Neon, etc.).
import pg from "pg";
import type { Analysis } from "./analyze";

export type ProjectStatus = "idle" | "importing" | "analyzing" | "syncing" | "ready" | "error";

export type Project = {
  id: string; owner: string; repo: string; url: string; sha: string; branch: string;
  paths: string[]; analysis: Analysis; provider: string;
  vision: string; answers: Record<string, string>;
  history: { at: string; sha: string; summary: string }[]; updated: string;
  status?: ProjectStatus;
  statusMessage?: string;
  error?: string;
};

type Row = {
  id: string; owner: string; repo: string; url: string; sha: string; branch: string;
  paths: string[]; analysis: Analysis; provider: string;
  vision: string; answers: Record<string, string>;
  history: { at: string; sha: string; summary: string }[]; updated: Date | string;
  status: ProjectStatus; status_message: string; error: string | null;
};

const toProject = (r: Row): Project => ({
  id: r.id, owner: r.owner, repo: r.repo, url: r.url, sha: r.sha, branch: r.branch,
  paths: r.paths ?? [], analysis: r.analysis, provider: r.provider ?? "",
  vision: r.vision ?? "", answers: r.answers ?? {}, history: r.history ?? [],
  updated: r.updated instanceof Date ? r.updated.toISOString() : String(r.updated),
  status: r.status ?? "ready", statusMessage: r.status_message ?? "", error: r.error ?? undefined,
});

let pool: pg.Pool | null = null;
function db() {
  const connectionString = (process.env.DATABASE_URL || "").trim();
  if (!connectionString || !/^postgres(ql)?:\/\//i.test(connectionString)) {
    throw new Error("Storage not configured: set DATABASE_URL to a postgresql:// connection string");
  }
  if (!pool) pool = new pg.Pool({ connectionString, ssl: { rejectUnauthorized: false }, max: 3 });
  return pool;
}

export async function save(p: Project) {
  await db().query(
    `insert into public.projects
      (id, owner, repo, url, sha, branch, paths, analysis, provider, vision, answers, history, updated, status, status_message, error)
     values ($1,$2,$3,$4,$5,$6,$7::jsonb,$8::jsonb,$9,$10,$11::jsonb,$12::jsonb,$13,$14,$15,$16)
     on conflict (id) do update set
      owner=excluded.owner, repo=excluded.repo, url=excluded.url, sha=excluded.sha, branch=excluded.branch,
      paths=excluded.paths, analysis=excluded.analysis, provider=excluded.provider, vision=excluded.vision,
      answers=excluded.answers, history=excluded.history, updated=excluded.updated,
      status=excluded.status, status_message=excluded.status_message, error=excluded.error`,
    [p.id, p.owner, p.repo, p.url, p.sha, p.branch, JSON.stringify(p.paths ?? []), JSON.stringify(p.analysis),
     p.provider ?? "", p.vision ?? "", JSON.stringify(p.answers ?? {}), JSON.stringify(p.history ?? []),
     p.updated, p.status ?? "ready", p.statusMessage ?? "", p.error ?? null]
  );
}

export async function get(id: string): Promise<Project | null> {
  const r = await db().query<Row>("select * from public.projects where id = $1", [id]);
  return r.rows[0] ? toProject(r.rows[0]) : null;
}

export async function list(): Promise<Project[]> {
  const r = await db().query<Row>("select * from public.projects order by updated desc");
  return r.rows.map(toProject);
}
