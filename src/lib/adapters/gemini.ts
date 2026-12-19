import { env } from "@/lib/env";

// Google Gemini image generation ("Nano Banana"). Docs: ai.google.dev/gemini-api/docs/image-generation
/** Best quality, used for redraws. */
export const BEST_MODELS = [env.imageModel, "gemini-3-pro-image", "gemini-3.1-flash-image"].filter(Boolean);
/** Cheaper and faster, used for first drafts. */
export const DRAFT_MODELS = [env.imageDraftModel, "gemini-3.1-flash-image", ...BEST_MODELS].filter(Boolean);

/** Generates one image from a prompt, optionally guided by reference images (PNG/JPEG buffers). */
export async function generateImage(prompt: string, refs: { data: Buffer; mime: string }[] = [], models: string[] = BEST_MODELS): Promise<Buffer> {
  if (!env.geminiKey) throw new Error("GEMINI_API_KEY is not set");
  let lastErr = "";
  for (const model of [...new Set(models)]) {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": env.geminiKey },
      body: JSON.stringify({
        contents: [{
          parts: [
            ...refs.map((r) => ({ inline_data: { mime_type: r.mime, data: r.data.toString("base64") } })),
            { text: prompt },
          ],
        }],
        generationConfig: { responseModalities: ["IMAGE"], imageConfig: { aspectRatio: "1:1" } },
      }),
    });
    if (res.status === 404) { lastErr = `model ${model} not found`; continue; }
    if (!res.ok) throw new Error(`Image generation failed: ${res.status} ${(await res.text()).slice(0, 300)}`);
    const json = await res.json();
    type Part = { inlineData?: { data: string }; inline_data?: { data: string } };
    const parts: Part[] = json.candidates?.[0]?.content?.parts ?? [];
    const img = parts.find((p) => p.inlineData?.data || p.inline_data?.data);
    const data = img?.inlineData?.data ?? img?.inline_data?.data;
    if (!data) throw new Error(`Image model returned no image (${json.candidates?.[0]?.finishReason ?? "no candidates"})`);
    return Buffer.from(data, "base64");
  }
  throw new Error(`No image model available: ${lastErr}`);
}
