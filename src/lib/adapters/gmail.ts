import { env } from "@/lib/env";

async function accessToken(refreshToken: string) {
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: env.googleClientId,
      client_secret: env.googleClientSecret,
      refresh_token: refreshToken,
      grant_type: "refresh_token",
    }),
  });
  if (!res.ok) throw new Error(`Google token refresh failed: ${res.status} ${await res.text()}`);
  return (await res.json()).access_token as string;
}

const b64url = (s: string) => Buffer.from(s).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const encHeader = (s: string) => `=?UTF-8?B?${Buffer.from(s).toString("base64")}?=`;

/** Sends one HTML email from the signed-in Gmail / Google Workspace account. */
export async function sendGmail(refreshToken: string, m: { from: string; to: string; subject: string; html: string; text: string }) {
  const token = await accessToken(refreshToken);
  const boundary = "mos" + Math.random().toString(36).slice(2);
  const mime = [
    `From: ${m.from}`,
    `To: ${m.to}`,
    `Subject: ${encHeader(m.subject)}`,
    "MIME-Version: 1.0",
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
    "",
    `--${boundary}`,
    'Content-Type: text/plain; charset="UTF-8"',
    "",
    m.text,
    `--${boundary}`,
    'Content-Type: text/html; charset="UTF-8"',
    "",
    m.html,
    `--${boundary}--`,
  ].join("\r\n");
  const res = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ raw: b64url(mime) }),
  });
  if (!res.ok) throw new Error(`Gmail send failed: ${res.status} ${await res.text()}`);
  return (await res.json()).id as string;
}
