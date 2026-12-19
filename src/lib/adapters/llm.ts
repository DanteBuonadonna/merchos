import { env } from "@/lib/env";

type Schema = { type: "object"; properties: Record<string, unknown>; required: string[] };
export type Content = string | ({ type: "text"; text: string } | { type: "image"; source: { type: "base64"; media_type: string; data: string } })[];

/**
 * One call to a small Claude model that must answer through a tool, so the reply is always
 * structured data matching `schema` instead of free text. `user` may include images.
 */
export async function llmJson<T>(system: string, user: Content, schema: Schema, maxTokens = 1500): Promise<T> {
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
      tools: [{ name: "answer", description: "Return the answer.", input_schema: schema }],
      tool_choice: { type: "tool", name: "answer" },
      messages: [{ role: "user", content: user }],
    }),
  });
  if (!res.ok) throw new Error(`AI call failed: ${res.status} ${(await res.text()).slice(0, 300)}`);
  const json = await res.json();
  const block = (json.content ?? []).find((c: { type: string }) => c.type === "tool_use");
  if (!block) throw new Error(`AI gave no structured answer (stop: ${json.stop_reason})`);
  return block.input as T;
}

export const imageBlock = (png: Buffer, mime = "image/png") =>
  ({ type: "image" as const, source: { type: "base64" as const, media_type: mime, data: png.toString("base64") } });
