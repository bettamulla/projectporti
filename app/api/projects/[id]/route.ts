import { get, save } from "@/lib/store";
import { getFile, snapshot } from "@/lib/github";
import { run } from "@/lib/pipeline";

export const maxDuration = 60;
type Ctx = { params: Promise<{ id: string }> };
const err = (e: any, s = 500) => Response.json({ error: e.message ?? String(e) }, { status: s });

export async function GET(req: Request, { params }: Ctx) {
  try {
    const p = await get((await params).id);
    if (!p) return err({ message: "Not found" }, 404);
    const file = new URL(req.url).searchParams.get("file");
    if (file) return Response.json({ path: file, content: (await getFile(p.owner, p.repo, file)).slice(0, 30000) });
    return Response.json(p);
  } catch (e) { return err(e); }
}

// Confirm vision / answer questions → re-assess against what you said.
export async function PATCH(req: Request, { params }: Ctx) {
  try {
    const p = await get((await params).id);
    if (!p) return err({ message: "Not found" }, 404);
    const { vision, answers } = await req.json();
    return Response.json(await run(p.owner, p.repo, { ...p, vision: vision ?? p.vision, answers: { ...p.answers, ...(answers ?? {}) } }));
  } catch (e) { return err(e); }
}

// Sync: re-analyse when the repo changed, the project has no reading, or its last run failed.
export async function POST(_: Request, { params }: Ctx) {
  try {
    const p = await get((await params).id);
    if (!p) return err({ message: "Not found" }, 404);
    if (["importing", "analyzing", "syncing"].includes(p.status ?? "")) {
      return Response.json({ ...p, unchanged: true, statusMessage: p.statusMessage || "Analysis in progress" });
    }
    const head = (await snapshot(p.owner, p.repo)).sha;
    if (head === p.sha && p.analysis?.summary && p.status !== "error") {
      const ready = { ...p, status: "ready" as const, statusMessage: "Up to date", error: undefined, updated: new Date().toISOString() };
      await save(ready);
      return Response.json({ ...ready, unchanged: true });
    }
    return Response.json(await run(p.owner, p.repo, p));
  } catch (e) { return err(e); }
}
