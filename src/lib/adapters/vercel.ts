import { env } from "@/lib/env";

/** Adds studios' own domains to this app's Vercel project. Vercel issues the SSL certificate itself. */
const API = "https://api.vercel.com";
const q = () => (env.vercelTeamId ? `?teamId=${env.vercelTeamId}` : "");
const headers = () => ({ Authorization: `Bearer ${env.vercelToken}`, "Content-Type": "application/json" });

export const domainsReady = () => !!(env.vercelToken && env.vercelProjectId);

export async function addDomain(name: string) {
  const r = await fetch(`${API}/v10/projects/${env.vercelProjectId}/domains${q()}`, { method: "POST", headers: headers(), body: JSON.stringify({ name }) });
  const j = await r.json();
  if (!r.ok && j.error?.code !== "domain_already_in_use_by_project") throw new Error(j.error?.message ?? `Couldn't add the domain (${r.status})`);
}

export async function removeDomain(name: string) {
  await fetch(`${API}/v9/projects/${env.vercelProjectId}/domains/${name}${q()}`, { method: "DELETE", headers: headers() });
}

/** Whether DNS points here yet, plus any ownership record Vercel asks for. */
export async function domainStatus(name: string) {
  const [d, c] = await Promise.all([
    fetch(`${API}/v9/projects/${env.vercelProjectId}/domains/${name}${q()}`, { headers: headers() }).then((r) => r.json()),
    fetch(`${API}/v6/domains/${name}/config${q()}`, { headers: headers() }).then((r) => r.json()),
  ]);
  const verification = (d.verification ?? []) as { type: string; domain: string; value: string }[];
  return { verified: !!d.verified && !c.misconfigured, needsTxt: verification, misconfigured: !!c.misconfigured };
}

/** The DNS record a studio adds at its domain provider. */
export function dnsRecord(name: string) {
  const apex = name.split(".").length === 2;
  return apex
    ? { type: "A", host: "@", value: "76.76.21.21" }
    : { type: "CNAME", host: name.split(".")[0], value: "cname.vercel-dns.com" };
}
