import { parseRepo } from "@/lib/github";
import { list } from "@/lib/store";
import { run } from "@/lib/pipeline";

export const maxDuration = 60;
const err = (e: any, s = 500) => Response.json({ error: e.message ?? String(e) }, { status: s });

export async function GET() {
  try { return Response.json((await list()).map(({ paths, ...p }) => ({ ...p, fileCount: paths.length }))); }
  catch (e) { return err(e); }
}
export async function POST(req: Request) {
  try {
    const { url } = await req.json();
    const { owner, repo } = parseRepo(url);
    return Response.json(await run(owner, repo));
  } catch (e) { return err(e); }
}
