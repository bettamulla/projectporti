const H = (raw = false): Record<string, string> => ({
  Accept: raw ? "application/vnd.github.raw+json" : "application/vnd.github+json",
  ...(process.env.GITHUB_TOKEN ? { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {}),
});
const SKIP = /(^|\/)(node_modules|\.git|\.next|dist|build|vendor|__pycache__)\/|\.(png|jpe?g|gif|webp|svg|ico|woff2?|ttf|mp[34]|pdf|zip|lock|map)$|package-lock\.json$|pnpm-lock/i;
const score = (p: string) =>
  /^readme/i.test(p) ? 100 : p === "package.json" ? 90 : /^(src|app|lib|pages)\//.test(p) ? 50 - p.split("/").length : 20 - p.split("/").length;

export function parseRepo(url: string) {
  const m = url.match(/github\.com[/:]([^/\s]+)\/([^/\s#?]+?)(?:\.git)?(?:[/#?].*)?$/);
  if (!m) throw new Error("Not a GitHub repo URL");
  return { owner: m[1], repo: m[2] };
}

async function gh(url: string, raw = false): Promise<Response> {
  const r = await fetch(url, { headers: H(raw), cache: "no-store" });
  if (r.ok) return r;
  let message = `${r.status} ${r.statusText}`;
  try { const j = await r.json(); message = j.message ?? message; } catch {}
  const limited = (r.status === 403 || r.status === 429) &&
    (r.headers.get("x-ratelimit-remaining") === "0" || /rate limit/i.test(message));
  if (limited) {
    throw new Error(
      `GitHub rate limit reached. Set GITHUB_TOKEN (a GitHub token with public repo read access) in the environment and retry. ${message}`
    );
  }
  if (r.status === 404) throw new Error(`Not found on GitHub: ${url.replace("https://api.github.com", "")} (private repo? set GITHUB_TOKEN)`);
  throw new Error(message);
}

export async function getFile(owner: string, repo: string, path: string) {
  return (await gh(`https://api.github.com/repos/${owner}/${repo}/contents/${path}`, true)).text();
}

export async function snapshot(owner: string, repo: string) {
  const meta = await (await gh(`https://api.github.com/repos/${owner}/${repo}`)).json();
  if (!meta.default_branch) throw new Error(meta.message ?? "Repo not found (private? set GITHUB_TOKEN)");
  const tree = await (await gh(`https://api.github.com/repos/${owner}/${repo}/git/trees/${meta.default_branch}?recursive=1`)).json();
  const blobs = (tree.tree ?? []).filter((n: any) => n.type === "blob" && !SKIP.test(n.path) && n.size < 60000);
  const paths: string[] = blobs.map((n: any) => n.path);
  const top = [...paths].sort((a, b) => score(b) - score(a)).slice(0, 24);
  const files = (await Promise.all(top.map(async (path) => {
    try { return { path, content: await getFile(owner, repo, path) }; } catch { return null; }
  }))).filter(Boolean) as { path: string; content: string }[];
  return { sha: tree.sha as string, branch: meta.default_branch as string, description: (meta.description ?? "") as string, paths, files };
}
