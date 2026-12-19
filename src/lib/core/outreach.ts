import { logoUrl } from "@/lib/links";
import { admin } from "@/lib/supabase/admin";
import { readSecret } from "@/lib/crypto";
import { sendGmail } from "@/lib/adapters/gmail";
import { flags } from "@/lib/env";
import type { Agency } from "@/lib/session";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export function renderEmail(agency: Agency, body: string, mockupUrl?: string) {
  const footer = `${agency.name}${agency.postal_address ? ` · ${agency.postal_address}` : ""}\nNot interested? Reply "no thanks" and we won't email again.`;
  const sig = agency.email_signature ?? `${agency.sender_name ?? ""}\n${agency.name}`;
  const text = `${body}\n\n${sig}\n\n${footer}`;
  const htmlBody = esc(body)
    .split(/\n{2,}/)
    .map((para) => `<p style="margin:0 0 14px">${para.replace(/\n/g, "<br>").replace(/(https?:\/\/\S+)/g, '<a href="$1">$1</a>')}</p>`)
    .join("");
  const html = `<div style="font:15px/1.5 Arial,sans-serif;color:#141414;max-width:560px">${htmlBody}${
    mockupUrl ? `<p><img src="${esc(mockupUrl)}" alt="Merch concept" width="320" style="border-radius:8px;max-width:100%"></p>` : ""
  }<p style="margin:14px 0">${esc(sig).replace(/\n/g, "<br>")}</p>${
    logoUrl(agency) ? `<p><img src="${esc(logoUrl(agency)!)}" alt="${esc(agency.name)}" height="36" style="height:36px;width:auto"></p>` : ""
  }<p style="color:#888;font-size:12px">${esc(footer).replace(/\n/g, "<br>")}</p></div>`;
  return { text, html };
}

/** Sends an approved draft. With SEND_EMAIL off, it only marks the draft as approved. */
export async function sendMessage(agency: Agency, messageId: string, edits: { subject: string; body: string; to: string }) {
  const db = admin();
  const { data: m } = await db.from("outreach_messages").select("*").eq("id", messageId).eq("agency_id", agency.id).single();
  if (!m) throw new Error("Message not found");
  if (m.status === "sent") throw new Error("Already sent");
  const { data: biz } = await db.from("prospects").select("business:businesses(do_not_contact)").eq("id", m.prospect_id).single();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  if ((biz as any)?.business?.do_not_contact) throw new Error("This business is on the do-not-contact list");
  if (!agency.postal_address) throw new Error("Add your business postal address in Settings (required in commercial email)");

  await db.from("outreach_messages").update({ subject: edits.subject, body: edits.body, to_email: edits.to, status: "approved" }).eq("id", messageId);
  if (!flags.sendEmail) return { sent: false, reason: "SEND_EMAIL is off: saved as approved, not sent" };

  const refresh = await readSecret(agency.id, "google_refresh_token");
  if (!refresh) throw new Error("Sign out and sign in again with Google to allow sending");
  const { data: d } = await db.from("designs").select("mockup_urls").eq("prospect_id", m.prospect_id).neq("status", "qa_failed").order("created_at").limit(1).maybeSingle();
  const { text, html } = renderEmail(agency, edits.body, d?.mockup_urls?.[0]);
  // Claim the message first so a double click can't send twice.
  const { data: claimed } = await db.from("outreach_messages").update({ status: "sending" }).eq("id", messageId).eq("status", "approved").select("id");
  if (!claimed?.length) throw new Error("Already being sent");
  try {
    const id = await sendGmail(refresh, {
      from: `${agency.sender_name ?? agency.name} <${agency.sender_email}>`,
      to: edits.to, subject: edits.subject, html, text,
    });
    await db.from("outreach_messages").update({ status: "sent", gmail_message_id: id, sent_at: new Date().toISOString() }).eq("id", messageId);
    await db.from("prospects").update({ stage: "sent" }).eq("id", m.prospect_id);
    return { sent: true };
  } catch (e) {
    await db.from("outreach_messages").update({ status: "failed" }).eq("id", messageId);
    throw e;
  }
}
