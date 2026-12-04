import { chat } from "@/lib/llm";

export const maxDuration = 60;

// POST { name, files: [{path, content}], vision?: string }
// Returns summary + verification questions + feedback.
export async function POST(req: Request) {
  const { name, files, vision } = await req.json();

  const context = (files as { path: string; content: string }[])
    .slice(0, 40)
    .map((f) => `### ${f.path}\n${f.content.slice(0, 4000)}`)
    .join("\n\n");

  const { text, provider } = await chat([
    {
      role: "system",
      content:
        "You analyse codebases for a founder's portfolio. Reply in JSON only: " +
        '{"summary":string,"stack":string[],"inferred_vision":string,' +
        '"verify":string[],"feedback":{"strengths":string[],"gaps":string[],"next":string[]}}. ' +
        "'verify' = up to 4 questions confirming the inferred vision. Be terse.",
    },
    {
      role: "user",
      content: `Project: ${name}\nStated vision: ${vision ?? "(none yet)"}\n\n${context}`,
    },
  ]);

  const clean = text.replace(/```json|```/g, "").trim();
  return Response.json({ provider, result: JSON.parse(clean) });
}
