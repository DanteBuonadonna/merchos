import Link from "next/link";
import { proposalUrl } from "@/lib/links";
import { requireAgency } from "@/lib/session";
import { admin } from "@/lib/supabase/admin";
import { env } from "@/lib/env";
import { channelsFor, shortMessage, phoneScript } from "@/lib/core/contact";
import { town } from "@/lib/ui";
import ContactPanel from "@/components/ContactPanel";
import { markContacted } from "@/app/dashboard/actions";

/** One queue for every business that's ready: copy the message, open the channel, mark it done. */
export default async function Outreach() {
  const { agency } = await requireAgency();
  const db = admin();
  const { data: ready } = await db
    .from("prospects")
    .select("id, brand, contacted_via, business:businesses(name, address, email, contact_url, instagram, facebook, phone), proposal:proposals(token, view_count)")
    .eq("agency_id", agency.id).eq("stage", "drafted").order("created_at", { ascending: true }).limit(100);
  const ids = (ready ?? []).map((p) => p.id);
  const { data: designs } = ids.length
    ? await db.from("designs").select("prospect_id, mockup_urls").in("prospect_id", ids).neq("status", "qa_failed").order("created_at")
    : { data: [] };
  const thumb = (id: string) => designs?.find((d) => d.prospect_id === id && d.mockup_urls?.[0])?.mockup_urls[0];
  const { data: recent } = await db
    .from("prospects").select("id, contacted_via, contacted_at, stage, business:businesses(name)")
    .eq("agency_id", agency.id).not("contacted_at", "is", null).order("contacted_at", { ascending: false }).limit(10);

  return (
    <div className="grid gap-8">
      <header className="grid gap-2">
        <h1 className="h-page">Outreach</h1>
        <p className="hint max-w-2xl">Everything that&apos;s designed and waiting for a first message. Contact forms and DMs can&apos;t take attachments, so every message carries the link to their proposal page, which shows the mockups.</p>
      </header>

      {ready?.length ? (
        <div className="grid gap-4">
          {ready.map((p) => {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const b = p.business as any;
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const prop = (Array.isArray(p.proposal) ? p.proposal[0] : p.proposal) as any;
            const link = prop ? proposalUrl(agency, prop.token) : "";
            const channels = channelsFor(b);
            const base = { business: b.name, dm: p.brand?.dm, shortName: p.brand?.short_name, link, sender: agency.sender_name, studio: agency.name };
            const messages = Object.fromEntries(channels.map((c) => [c.key, c.key === "phone" ? phoneScript(base) : shortMessage({ ...base, channel: c.key })]));
            const img = thumb(p.id);
            return (
              <article key={p.id} className="panel grid gap-5 p-4 md:grid-cols-[120px_220px_1fr]">
                <Link href={`/dashboard/prospects/${p.id}`} className="block overflow-hidden rounded-md border border-line bg-white">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {img ? <img src={img} alt={`Mockup for ${b.name}`} className="aspect-square w-full object-cover" /> : <div className="aspect-square" />}
                </Link>
                <div className="grid content-start gap-1">
                  <Link href={`/dashboard/prospects/${p.id}`} className="font-semibold hover:text-cyan-deep">{b.name}</Link>
                  <span className="text-xs text-ink-3">{town(b.address)}</span>
                  <span className="mt-2 text-xs text-ink-3">{prop?.view_count ? `Proposal opened ${prop.view_count}×` : "Proposal not opened yet"}</span>
                  <div className="mt-2 flex gap-3 text-xs">
                    <a href={`/api/prospects/${p.id}/download?format=pdf`} className="font-medium text-cyan-deep hover:underline">Lookbook PDF</a>
                    <a href={`/api/prospects/${p.id}/download?format=zip`} className="font-medium text-cyan-deep hover:underline">PNGs</a>
                  </div>
                </div>
                <ContactPanel compact prospectId={p.id} channels={channels} messages={messages} contactedVia={p.contacted_via} markContacted={markContacted.bind(null, p.id)} />
              </article>
            );
          })}
        </div>
      ) : (
        <div className="panel grid justify-items-start gap-3 p-8">
          <h2 className="h-section">Nothing waiting</h2>
          <p className="hint">Businesses appear here when their products and messages are ready. Run a campaign batch to fill the queue.</p>
          <Link href="/dashboard/campaigns" className="btn-ghost btn-sm">Go to campaigns</Link>
        </div>
      )}

      {!!recent?.length && (
        <section className="grid gap-3">
          <h2 className="h-section">Recently contacted</h2>
          <div className="panel overflow-x-auto">
            <table className="table-run">
              <tbody>
                {recent.map((r) => (
                  <tr key={r.id}>
                    {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                    <td><Link href={`/dashboard/prospects/${r.id}`} className="font-medium hover:text-cyan-deep">{(r.business as any).name}</Link></td>
                    <td className="text-ink-2">{r.contacted_via}</td>
                    <td className="text-right text-ink-3">{new Date(r.contacted_at!).toLocaleDateString("en-US", { month: "short", day: "numeric" })}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
