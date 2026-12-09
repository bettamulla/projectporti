// Upstash Redis (free tier, REST). Add via Vercel Marketplace → env vars auto-set.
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

async function cmd(...a: (string | number)[]) {
  const urlRaw = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL || "";
  const tokenRaw = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN || "";
  const url = urlRaw.trim();
  const token = tokenRaw.trim();
  const missing: string[] = [];
  if (!url) missing.push("UPSTASH_REDIS_REST_URL (or KV_REST_API_URL)");
  if (!token) missing.push("UPSTASH_REDIS_REST_TOKEN (or KV_REST_API_TOKEN)");
  if (url && !/^https?:\/\//.test(url)) missing.push("URL is not a valid http(s) URL");
  if (missing.length) throw new Error(`Storage not configured: ${missing.join(", ")}`);
  const r = await fetch(url, { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: JSON.stringify(a), cache: "no-store" });
  const j = await r.json();
  if (j.error) throw new Error(j.error);
  return j.result;
}
export async function save(p: Project) { await cmd("SET", `proj:${p.id}`, JSON.stringify(p)); await cmd("SADD", "proj:ids", p.id); }
export async function get(id: string): Promise<Project | null> { const v = await cmd("GET", `proj:${id}`); return v ? JSON.parse(v) : null; }
export async function list(): Promise<Project[]> {
  const ids: string[] = await cmd("SMEMBERS", "proj:ids");
  if (!ids?.length) return [];
  const vals: (string | null)[] = await cmd("MGET", ...ids.map((i) => `proj:${i}`));
  return vals.filter(Boolean).map((v) => JSON.parse(v as string)).sort((a, b) => b.updated.localeCompare(a.updated));
}
