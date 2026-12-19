import { env } from "@/lib/env";

/** One call to a small Claude model; returns the first JSON object in the reply. */
export async function llmJson<T>(system: string, user: string, maxTokens = 900): Promise<T> {
  if (!env.anthropicKey) throw new Error("ANTHROPIC_API_KEY is not set");
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": env.anthropicKey,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: env.llmModel,
      max_tokens: maxTokens,
      system,
      messages: [{ role: "user", content: user }],
    }),
  });
  if (!res.ok) throw new Error(`LLM call failed: ${res.status} ${await res.text()}`);
  const json = await res.json();
  const text: string = (json.content ?? []).map((c: { text?: string }) => c.text ?? "").join("");
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end < start) throw new Error("LLM reply had no JSON");
  return JSON.parse(text.slice(start, end + 1)) as T;
}
