import { admin } from "@/lib/supabase/admin";
import { env } from "@/lib/env";
import { DRAFT_MODELS } from "@/lib/adapters/gemini";
import { logUsage, PRICES } from "@/lib/usage";
import { artRequest, ART_KINDS, type ArtKind } from "@/lib/core/art";
import type { Agency } from "@/lib/session";

/*
  Overnight mode: all of a campaign's artwork goes to Google's Batch API as one job, at half price.
  Results usually arrive within the hour (always within 24 hours). They're saved as "pending" art;
  the normal run then proofreads and uses them instead of drawing again.
*/

const API = "https://generativelanguage.googleapis.com";
const headers = () => ({ "x-goog-api-key": env.geminiKey! });

export type ArtBatch = { name: string; model: string; submitted_at: string; count: number; state: string; collected?: boolean; error?: string };

async function uploadJsonl(body: string) {
  const bytes = Buffer.from(body);
  const start = await fetch(`${API}/upload/v1beta/files`, {
    method: "POST",
    headers: {
      ...headers(), "Content-Type": "application/json",
      "X-Goog-Upload-Protocol": "resumable", "X-Goog-Upload-Command": "start",
      "X-Goog-Upload-Header-Content-Length": String(bytes.length), "X-Goog-Upload-Header-Content-Type": "application/jsonl",
    },
    body: JSON.stringify({ file: { display_name: `merchos-${Date.now()}` } }),
  });
  const url = start.headers.get("x-goog-upload-url");
  if (!start.ok || !url) throw new Error(`Batch upload failed to start: ${start.status} ${(await start.text()).slice(0, 200)}`);
  const up = await fetch(url, {
    method: "POST",
    headers: { "Content-Length": String(bytes.length), "X-Goog-Upload-Offset": "0", "X-Goog-Upload-Command": "upload, finalize" },
    body: bytes,
  });
  const j = await up.json();
  if (!up.ok || !j.file?.name) throw new Error(`Batch upload failed: ${up.status} ${JSON.stringify(j).slice(0, 200)}`);
  return j.file.name as string;
}

/** Sends every missing artwork in a campaign (businesses already prepared) to Google as one batch. */
export async function submitOvernight(agency: Agency, campaignId: string) {
  if (!env.geminiKey) throw new Error("GEMINI_API_KEY is not set");
  const db = admin();
  const { data: c } = await db.from("campaigns").select("id, art_batch").eq("id", campaignId).eq("agency_id", agency.id).single();
  if (!c) throw new Error("Campaign not found");
  const prev = c.art_batch as ArtBatch | null;
  if (prev && !prev.collected && !["JOB_STATE_FAILED", "JOB_STATE_CANCELLED", "JOB_STATE_EXPIRED"].includes(prev.state)) {
    throw new Error("An overnight batch for this campaign is still running");
  }
  const { data: ps } = await db.from("prospects").select("*, business:businesses(*)").eq("campaign_id", campaignId).eq("stage", "analyzed");
  const { data: assets } = await db.from("assets").select("prospect_id, kind").in("prospect_id", (ps ?? []).map((p) => p.id));

  const lines: string[] = [];
  for (const p of ps ?? []) {
    if (!p.brand?.art_briefs) continue;
    for (const kind of ART_KINDS) {
      if (assets?.some((a) => a.prospect_id === p.id && a.kind === kind) || p.brand?.pending?.[kind]) continue;
      const req = await artRequest(agency, p, kind);
      lines.push(JSON.stringify({
        key: `${p.id}|${kind}`,
        request: {
          contents: [{ parts: [...req.refs.map((r) => ({ inlineData: { mimeType: r.mime, data: r.data.toString("base64") } })), { text: req.prompt }] }],
          generationConfig: { responseModalities: ["IMAGE"], imageConfig: { aspectRatio: "1:1" } },
        },
      }));
    }
  }
  if (!lines.length) throw new Error("Nothing to draw: every business here already has its artwork");

  const fileName = await uploadJsonl(lines.join("\n"));
  let lastErr = "";
  for (const model of [...new Set(DRAFT_MODELS)]) {
    const r = await fetch(`${API}/v1beta/models/${model}:batchGenerateContent`, {
      method: "POST",
      headers: { ...headers(), "Content-Type": "application/json" },
      body: JSON.stringify({ batch: { display_name: `merchos-${campaignId}`, input_config: { file_name: fileName } } }),
    });
    if (r.status === 404) { lastErr = `model ${model} not found`; continue; }
    const j = await r.json();
    if (!r.ok || !j.name) throw new Error(`Batch could not start: ${r.status} ${JSON.stringify(j).slice(0, 300)}`);
    const batch: ArtBatch = { name: j.name, model, submitted_at: new Date().toISOString(), count: lines.length, state: "JOB_STATE_PENDING" };
    await db.from("campaigns").update({ art_batch: batch }).eq("id", campaignId);
    return batch;
  }
  throw new Error(`No image model available for batches: ${lastErr}`);
}

/** Checks the batch; once it's finished, saves every image as pending art for its business. */
export async function collectOvernight(agency: Agency, campaignId: string) {
  const db = admin();
  const { data: c } = await db.from("campaigns").select("art_batch").eq("id", campaignId).eq("agency_id", agency.id).single();
  const batch = c?.art_batch as ArtBatch | null;
  if (!batch) return null;
  if (batch.collected) return batch;

  const r = await fetch(`${API}/v1beta/${batch.name}`, { headers: headers() });
  const j = await r.json();
  if (!r.ok) throw new Error(`Batch status failed: ${r.status} ${JSON.stringify(j).slice(0, 200)}`);
  const state: string = j.metadata?.state ?? j.state ?? "JOB_STATE_PENDING";
  if (state !== "JOB_STATE_SUCCEEDED") {
    const next = { ...batch, state, error: j.error?.message };
    await db.from("campaigns").update({ art_batch: next }).eq("id", campaignId);
    return next;
  }

  const file: string | undefined = j.response?.responsesFile ?? j.dest?.fileName ?? j.metadata?.output?.responsesFile;
  if (!file) throw new Error("Batch finished but returned no results file");
  const res = await fetch(`${API}/download/v1beta/${file}:download?alt=media`, { headers: headers() });
  if (!res.ok || !res.body) throw new Error(`Batch results download failed: ${res.status}`);

  // Results can be large (an image per line), so read them line by line.
  const pending = new Map<string, Record<string, string>>();
  let saved = 0;
  const handle = async (line: string) => {
    if (!line.trim()) return;
    const row = JSON.parse(line);
    const [prospectId, kind] = String(row.key ?? "").split("|") as [string, ArtKind];
    type Part = { inlineData?: { data: string }; inline_data?: { data: string } };
    const parts: Part[] = row.response?.candidates?.[0]?.content?.parts ?? [];
    const data = parts.find((p) => p.inlineData?.data || p.inline_data?.data);
    const b64 = data?.inlineData?.data ?? data?.inline_data?.data;
    if (!prospectId || !b64) return; // that business falls back to drawing live
    const path = `${agency.id}/${prospectId}/pending-${kind}-${Date.now()}.png`;
    await db.storage.from("assets").upload(path, Buffer.from(b64, "base64"), { contentType: "image/png", upsert: true });
    pending.set(prospectId, { ...(pending.get(prospectId) ?? {}), [kind]: path });
    await logUsage(agency.id, "google", "image_batch", PRICES.image_batch, prospectId);
    saved++;
  };
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let i: number;
    while ((i = buf.indexOf("\n")) >= 0) { await handle(buf.slice(0, i)); buf = buf.slice(i + 1); }
  }
  await handle(buf);

  for (const [prospectId, kinds] of pending) {
    const { data: p } = await db.from("prospects").select("brand").eq("id", prospectId).eq("agency_id", agency.id).single();
    if (p) await db.from("prospects").update({ brand: { ...(p.brand ?? {}), pending: { ...(p.brand?.pending ?? {}), ...kinds } } }).eq("id", prospectId);
  }
  const next = { ...batch, state, collected: true, count: saved };
  await db.from("campaigns").update({ art_batch: next }).eq("id", campaignId);
  return next;
}
