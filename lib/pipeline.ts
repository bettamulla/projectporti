import { snapshot } from "./github";
import { analyze } from "./analyze";
import { save, type Project, type ProjectStatus } from "./store";

const emptyAnalysis = { summary: "", stack: [], inferred_vision: "", verify: [], feedback: { strengths: [], gaps: [], next: [] } };

export async function run(owner: string, repo: string, existing?: Project) {
  const id = `${owner}__${repo}`.toLowerCase();
  const base: Project = existing ?? {
    id, owner, repo, url: `https://github.com/${owner}/${repo}`, description: "",
    sha: "", branch: "", paths: [], analysis: emptyAnalysis, provider: "",
    vision: "", answers: {}, history: [], updated: new Date().toISOString(),
  };
  const mark = async (status: ProjectStatus, statusMessage: string, extra: Partial<Project> = {}) => {
    const p: Project = { ...base, ...extra, status, statusMessage, error: status === "error" ? statusMessage : undefined, updated: new Date().toISOString() };
    await save(p);
    return p;
  };
  try {
    await mark(existing ? "syncing" : "importing", existing ? "Syncing with GitHub..." : "Importing repository...");
    const s = await snapshot(owner, repo);
    await mark("analyzing", "Analyzing codebase...", { sha: s.sha, branch: s.branch, paths: s.paths, description: s.description });
    const { analysis, provider } = await analyze({
      name: repo, description: s.description, files: s.files,
      vision: base.vision, answers: base.answers, prev: existing?.analysis.summary,
    });
    const history = existing
      ? [{ at: existing.updated, sha: existing.sha, summary: existing.analysis.summary }, ...existing.history].slice(0, 20)
      : [];
    const p: Project = {
      ...base,
      sha: s.sha, branch: s.branch, paths: s.paths, description: s.description, analysis, provider,
      history, status: "ready", statusMessage: "Feedback ready", error: undefined, updated: new Date().toISOString(),
    };
    await save(p);
    return p;
  } catch (e: any) {
    await mark("error", e?.message ?? "Failed");
    throw e;
  }
}
