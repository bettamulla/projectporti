import { chat } from "./llm";

export type Analysis = {
  summary: string; stack: string[]; inferred_vision: string; verify: string[];
  feedback: { strengths: string[]; gaps: string[]; next: string[] };
};
const arr = (x: any): string[] => (Array.isArray(x) ? x.map(String) : []);

export async function analyze(o: {
  name: string; description?: string; files: { path: string; content: string }[];
  vision?: string; answers?: Record<string, string>; prev?: string;
}) {
  // Keep the prompt small so free-tier endpoints respond well within the timeout.
  const ctx = o.files.slice(0, 12).map((f) => `### ${f.path}\n${f.content.slice(0, 1200)}`).join("\n\n").slice(0, 14000);
  const verified = Object.entries(o.answers ?? {}).filter(([, a]) => a?.trim()).map(([q, a]) => `Q: ${q}\nA: ${a}`).join("\n");
  const { text, provider } = await chat([
    {
      role: "system",
      content:
        "You analyse codebases for a founder's portfolio. Reply with JSON only: " +
        '{"summary":string,"stack":string[],"inferred_vision":string,"verify":string[],' +
        '"feedback":{"strengths":string[],"gaps":string[],"next":string[]}}. ' +
        "'verify' = up to 4 short questions that confirm or correct the inferred vision; none if the owner already answered them. " +
        "Treat the owner's stated vision and answers as ground truth and judge the code against them. Be terse and concrete.",
    },
    {
      role: "user",
      content: `Project: ${o.name}\nRepo description: ${o.description || "-"}\nOwner's vision: ${o.vision || "(not given)"}\n${verified ? `Owner's answers:\n${verified}\n` : ""}${o.prev ? `Previous summary: ${o.prev}\n` : ""}\n${ctx}`,
    },
  ]);
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) throw new Error("Model returned no JSON");
  const j = JSON.parse(m[0]);
  const analysis: Analysis = {
    summary: String(j.summary ?? ""), stack: arr(j.stack), inferred_vision: String(j.inferred_vision ?? ""), verify: arr(j.verify),
    feedback: { strengths: arr(j.feedback?.strengths), gaps: arr(j.feedback?.gaps), next: arr(j.feedback?.next) },
  };
  return { analysis, provider };
}
