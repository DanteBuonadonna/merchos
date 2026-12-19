import { createCipheriv, createDecipheriv, randomBytes } from "crypto";
import { env } from "@/lib/env";
import { admin } from "@/lib/supabase/admin";

function key() {
  const k = Buffer.from(env.encryptionKey, "base64");
  if (k.length !== 32) throw new Error("ENCRYPTION_KEY must be 32 bytes, base64-encoded");
  return k;
}

export function encrypt(plain: string) {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key(), iv);
  const out = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return [iv, c.getAuthTag(), out].map((b) => b.toString("base64")).join(".");
}

export function decrypt(blob: string) {
  const [iv, tag, data] = blob.split(".").map((s) => Buffer.from(s, "base64"));
  const d = createDecipheriv("aes-256-gcm", key(), iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(data), d.final()]).toString("utf8");
}

export async function saveSecret(agencyId: string, kind: string, value: string) {
  const { error } = await admin()
    .from("agency_secrets")
    .upsert({ agency_id: agencyId, kind, ciphertext: encrypt(value), updated_at: new Date().toISOString() });
  if (error) throw error;
}

export async function readSecret(agencyId: string, kind: string): Promise<string | null> {
  const { data } = await admin().from("agency_secrets").select("ciphertext").eq("agency_id", agencyId).eq("kind", kind).maybeSingle();
  return data ? decrypt(data.ciphertext) : null;
}
