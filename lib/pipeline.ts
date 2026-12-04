import { snapshot } from "./github";
import { analyze } from "./analyze";
import { save, type Project } from "./store";

export async function run(owner: string, repo: string, existing?: Project) {
  const s = await snapshot(owner, repo);
  const { analysis, provider } = await analyze({
    name: repo, description: s.description, files: s.files,
    vision: existing?.vision, answers: existing?.answers, prev: existing?.analysis.summary,
  });
  const history = existing
    ? [{ at: existing.updated, sha: existing.sha, summary: existing.analysis.summary }, ...existing.history].slice(0, 20)
    : [];
  const p: Project = {
    id: `${owner}__${repo}`.toLowerCase(), owner, repo, url: `https://github.com/${owner}/${repo}`,
    sha: s.sha, branch: s.branch, paths: s.paths, analysis, provider,
    vision: existing?.vision ?? "", answers: existing?.answers ?? {}, history, updated: new Date().toISOString(),
  };
  await save(p);
  return p;
}
