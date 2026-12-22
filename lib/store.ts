// Supabase Postgres via PostgREST (service-role key, server-side only).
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
  history: { at: string; sha: string; summary: string }[]; updated: string;
  status: ProjectStatus; status_message: string; error: string | null;
};

const toProject = (r: Row): Project => ({
  id: r.id, owner: r.owner, repo: r.repo, url: r.url, sha: r.sha, branch: r.branch,
  paths: r.paths ?? [], analysis: r.analysis, provider: r.provider ?? "",
  vision: r.vision ?? "", answers: r.answers ?? {}, history: r.history ?? [],
  updated: r.updated, status: r.status ?? "ready", statusMessage: r.status_message ?? "",
  error: r.error ?? undefined,
});

const toRow = (p: Project) => ({
  id: p.id, owner: p.owner, repo: p.repo, url: p.url, sha: p.sha, branch: p.branch,
  paths: p.paths ?? [], analysis: p.analysis, provider: p.provider ?? "",
  vision: p.vision ?? "", answers: p.answers ?? {}, history: p.history ?? [],
  updated: p.updated, status: p.status ?? "ready",
  status_message: p.statusMessage ?? "", error: p.error ?? null,
});

function config() {
  const url = (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || "").trim().replace(/\/+$/, "");
  const key = (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY || "").trim();
  const missing: string[] = [];
  if (!url) missing.push("SUPABASE_URL");
  else if (!/^https?:\/\//.test(url)) missing.push("SUPABASE_URL is not a valid http(s) URL");
  if (!key) missing.push("SUPABASE_SERVICE_ROLE_KEY");
  if (missing.length) throw new Error(`Storage not configured: ${missing.join(", ")}`);
  return { base: `${url}/rest/v1/projects`, headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" } };
}

export async function save(p: Project) {
  const { base, headers } = config();
  const r = await fetch(base, {
    method: "POST",
    headers: { ...headers, Prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify(toRow(p)),
    cache: "no-store",
  });
  if (!r.ok) throw new Error(`Supabase save failed: ${r.status} ${await r.text()}`);
}

export async function get(id: string): Promise<Project | null> {
  const { base, headers } = config();
  const r = await fetch(`${base}?id=eq.${encodeURIComponent(id)}&select=*`, { headers, cache: "no-store" });
  if (!r.ok) throw new Error(`Supabase get failed: ${r.status} ${await r.text()}`);
  const rows: Row[] = await r.json();
  return rows[0] ? toProject(rows[0]) : null;
}

export async function list(): Promise<Project[]> {
  const { base, headers } = config();
  const r = await fetch(`${base}?select=*&order=updated.desc`, { headers, cache: "no-store" });
  if (!r.ok) throw new Error(`Supabase list failed: ${r.status} ${await r.text()}`);
  const rows: Row[] = await r.json();
  return rows.map(toProject).sort((a, b) => b.updated.localeCompare(a.updated));
}
