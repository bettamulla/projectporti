// Auto-chain: tries each provider in order, falls through on any failure.
// Both speak the OpenAI chat format, so adding a provider = one line.

type Provider = { name: string; base: string; key?: string; model: string };

const CHAIN: Provider[] = [
  {
    name: "nvidia",
    base: "https://integrate.api.nvidia.com/v1",
    key: process.env.NVIDIA_API_KEY,
    model: process.env.NVIDIA_MODEL ?? "nvidia/nemotron-3.5-lightning-30b-a3b",
  },
  {
    name: "gemini",
    base: "https://generativelanguage.googleapis.com/v1beta/openai",
    key: process.env.GEMINI_API_KEY,
    model: process.env.GEMINI_MODEL ?? "gemini-3.5-flash-lite",
  },
  {
    name: "groq",
    base: "https://api.groq.com/openai/v1",
    key: process.env.GROQ_API_KEY,
    model: process.env.GROQ_MODEL ?? "openai/gpt-oss-120b",
  },
  {
    name: "openrouter",
    base: "https://openrouter.ai/api/v1",
    key: process.env.OPENROUTER_API_KEY,
    model: process.env.OPENROUTER_MODEL ?? "openrouter/free",
  },
];

export type Msg = { role: "system" | "user" | "assistant"; content: string };

// Keep the whole chain inside the route's 60s platform limit.
const TOTAL_BUDGET_MS = 45_000;
const PER_PROVIDER_MS = 20_000;

export async function chat(messages: Msg[]): Promise<{ text: string; provider: string }> {
  const errors: string[] = [];
  const deadline = Date.now() + TOTAL_BUDGET_MS;
  for (const p of CHAIN) {
    if (!p.key) { errors.push(`${p.name}: no key`); continue; }
    const remaining = deadline - Date.now();
    if (remaining < 2_000) { errors.push(`${p.name}: skipped, time budget exhausted`); continue; }
    const timeout = Math.min(PER_PROVIDER_MS, remaining);
    try {
      const res = await fetch(`${p.base}/chat/completions`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${p.key}` },
        body: JSON.stringify({ model: p.model, messages, temperature: 0.3, max_tokens: 1500 }),
        signal: AbortSignal.timeout(timeout),
      });
      if (!res.ok) throw new Error(`${res.status} ${await res.text()}`);
      const data = await res.json();
      const text = data?.choices?.[0]?.message?.content;
      if (!text) throw new Error("empty response");
      return { text, provider: p.name };
    } catch (e: any) {
      errors.push(`${p.name}: ${e.message?.slice(0, 200)}`);
    }
  }
  throw new Error(`All providers failed → ${errors.join(" | ")}`);
}
