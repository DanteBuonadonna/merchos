import { notFound } from "next/navigation";
import { proposalUrl } from "@/lib/links";
import Link from "next/link";
import { revalidatePath } from "next/cache";
import { requireAgency } from "@/lib/session";
import { admin } from "@/lib/supabase/admin";
import { env } from "@/lib/env";
import { money, pricingOf, tierPrices } from "@/lib/core/quote";
import { lookByKey } from "@/lib/catalog";
import { redoArtwork } from "@/lib/core/reset";
import { acceptCandidate, type ArtKind } from "@/lib/core/art";
import ArtEditor from "@/components/ArtEditor";
import RebuildButton from "@/components/RebuildButton";
import { channelsFor, shortMessage, phoneScript } from "@/lib/core/contact";
import { town } from "@/lib/ui";
import EmailEditor from "@/components/EmailEditor";
import SubmitButton from "@/components/SubmitButton";
import ContactPanel from "@/components/ContactPanel";
import StageDot from "@/components/StageDot";
import { markContacted } from "@/app/dashboard/actions";

const ART_LABEL: Record<string, string> = { mark_light: "Chest mark", feature_light: "Feature graphic" };

export default async function Prospect({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { agency } = await requireAgency();
  const db = admin();
  const { data: p } = await db.from("prospects").select("*, business:businesses(*)").eq("id", id).eq("agency_id", agency.id).single();
  if (!p) notFound();
  const [{ data: designs }, { data: prop }, { data: msg }, { data: art }, { data: requests }] = await Promise.all([
    db.from("designs").select("*, template:product_templates(label, price_overrides)").eq("prospect_id", id).order("created_at"),
    db.from("proposals").select("*").eq("prospect_id", id).maybeSingle(),
    db.from("outreach_messages").select("*").eq("prospect_id", id).order("created_at", { ascending: false }).limit(1).maybeSingle(),
    db.from("assets").select("kind, storage_path").eq("prospect_id", id).in("kind", ["mark_light", "feature_light"]),
    db.from("change_requests").select("id, notes, name, files, created_at").eq("prospect_id", id).eq("status", "open").order("created_at"),
  ]);
  const artUrl = (path: string) => `${env.supabaseUrl}/storage/v1/object/public/assets/${path}`;
  const warnings: Record<string, string> = p.brand?.art_warnings ?? {};
  const b = p.business;
  const brand = p.brand ?? {};
  const link = prop ? proposalUrl(agency, prop.token) : "";
  const channels = channelsFor(b);
  const base = { business: b.name, dm: brand?.dm, shortName: brand?.short_name, link, sender: agency.sender_name, studio: agency.name };
  const messages = Object.fromEntries(channels.map((c) => [c.key, c.key === "phone" ? phoneScript(base) : shortMessage({ ...base, channel: c.key })]));
  const pricing = pricingOf(agency);
  const shown = (designs ?? []).filter((d) => d.status !== "qa_failed");
  const held = (designs ?? []).filter((d) => d.status === "qa_failed");

  async function designAnyway() {
    "use server";
    await admin().from("prospects").update({ stage: "enriched", skip_reason: null, qualified: null, brand: { ...(p.brand ?? {}), force_design: true } }).eq("id", id).eq("agency_id", agency.id);
    revalidatePath(`/dashboard/prospects/${id}`);
  }
  async function redo() {
    "use server";
    await redoArtwork(agency.id, [id]);
    revalidatePath(`/dashboard/prospects/${id}`);
  }
  async function applyVersion(kind: string) {
    "use server";
    const { agency } = await requireAgency();
    const { data: cur } = await admin().from("prospects").select("*").eq("id", id).eq("agency_id", agency.id).single();
    if (cur) await acceptCandidate(agency, cur, kind as ArtKind);
    revalidatePath(`/dashboard/prospects/${id}`);
  }
  async function discardVersion(kind: string) {
    "use server";
    const { agency } = await requireAgency();
    const { data: cur } = await admin().from("prospects").select("brand").eq("id", id).eq("agency_id", agency.id).single();
    if (!cur) return;
    const brand = { ...(cur.brand ?? {}) };
    if (brand.candidates) delete brand.candidates[kind];
    await admin().from("prospects").update({ brand }).eq("id", id);
    revalidatePath(`/dashboard/prospects/${id}`);
  }
  async function closeRequest(requestId: string, status: "done" | "dismissed") {
    "use server";
    const { agency } = await requireAgency();
    await admin().from("change_requests").update({ status }).eq("id", requestId).eq("agency_id", agency.id);
    revalidatePath("/dashboard", "layout");
  }
  async function toggleFeatured() {
    "use server";
    const { agency } = await requireAgency();
    await admin().from("prospects").update({ featured: !p.featured }).eq("id", id).eq("agency_id", agency.id);
    revalidatePath(`/dashboard/prospects/${id}`);
  }
  async function doNotContact() {
    "use server";
    await admin().from("businesses").update({ do_not_contact: true }).eq("id", b.id).eq("agency_id", agency.id);
    await admin().from("prospects").update({ stage: "lost" }).eq("id", id).eq("agency_id", agency.id);
    revalidatePath(`/dashboard/prospects/${id}`);
  }
  return (
    <div className="grid gap-8">
      <header className="grid gap-3">
        <Link href={`/dashboard/campaigns/${p.campaign_id}`} className="text-sm text-ink-2 hover:text-ink">Back to campaign</Link>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="grid gap-2">
            <h1 className="h-page">{b.name}</h1>
            <p className="hint">{town(b.address)} · {b.rating ?? "–"} on Google from {b.review_count ?? 0} reviews{b.website && <> · <a href={b.website} target="_blank" className="underline-offset-2 hover:underline">website</a></>}</p>
          </div>
          <StageDot stage={p.stage} error={p.error} />
        </div>
        {brand.vibe && <p className="max-w-3xl text-[15px] leading-relaxed text-ink-2">{brand.vibe}. Customers: {brand.audience}</p>}
        {p.error && <p className="text-sm text-bad">Last error: {p.error}</p>}
        {p.skip_reason && (
          <div className="panel flex flex-wrap items-center justify-between gap-3 border-l-4 border-l-warn p-4 text-sm">
            <span>Skipped: {p.skip_reason}</span>
            {p.skip_reason.startsWith("No way to reach") && (
              <form action={designAnyway}><SubmitButton className="btn-ghost btn-sm" pending="Queuing" done="Queued. Run the campaign batch">Design anyway, I&apos;ll visit in person</SubmitButton></form>
            )}
          </div>
        )}
      </header>

      <div className="grid items-start gap-8 lg:grid-cols-[1fr_340px]">
        <div className="grid gap-10">
          {!!art?.length && (
            <section className="grid gap-4">
              <div className="flex items-center justify-between gap-3">
                <h2 className="h-section">Artwork</h2>
                <form action={redo}><SubmitButton className="btn-ghost btn-sm" pending="Clearing" done="Cleared. Run the campaign batch">Redo artwork</SubmitButton></form>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                {["mark_light", "feature_light"].map((k) => {
                  const a = art.find((x) => x.kind === k);
                  if (!a) return null;
                  return (
                    <figure key={k} className="grid gap-2">
                      <a href={artUrl(a.storage_path)} target="_blank" className="proof block rounded-sm border border-line">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={artUrl(a.storage_path)} alt={`${ART_LABEL[k]} for ${b.name}`} className="aspect-square w-full object-contain" />
                      </a>
                      <figcaption className="flex justify-between text-sm"><span className="font-medium">{ART_LABEL[k]}</span><span className="text-ink-3">Print-ready PNG</span></figcaption>
                      {warnings[k] && <p className="text-xs text-warn">Proofreader flagged: {warnings[k]}</p>}
                    </figure>
                  );
                })}
              </div>
            </section>
          )}

          {!!designs?.length && (
            <section className="grid gap-4">
              <h2 className="h-section">Products <span className="font-normal text-ink-3">{shown.length} shown to the customer{held.length ? `, ${held.length} held back` : ""}</span></h2>
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {[...shown, ...held].map((d) => (
                  <figure key={d.id} className={`panel overflow-hidden ${d.status === "qa_failed" ? "opacity-60" : ""}`}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {d.mockup_urls[0] && <img src={d.mockup_urls[0]} alt={`${d.template.label} mockup`} className="aspect-square w-full bg-white object-cover" />}
                    <figcaption className="grid gap-1 border-t border-line p-3">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-sm font-semibold">{d.template.label}</span>
                        <span className="figure text-sm">{tierPrices(Number(d.unit_cost), pricing, d.template.price_overrides).map((t) => money(t.price)).join(" / ")}</span>
                      </div>
                      <div className="flex justify-between text-xs text-ink-3"><span>{lookByKey(d.look)?.label ?? ""}</span><span>cost {money(Number(d.unit_cost))}</span></div>
                      {d.status === "qa_failed" && <p className="text-xs text-bad">Held back by the automatic check: {d.qa_note}</p>}
                    </figcaption>
                  </figure>
                ))}
              </div>
              {((brand.design_notes ?? []) as string[]).map((n) => <p key={n} className="text-xs text-warn">{n}</p>)}
            </section>
          )}

          {!!art?.length && (
            <section id="changes" className="grid gap-4">
              <div className="grid gap-1">
                <h2 className="h-section">Changes {!!requests?.length && <span className="font-normal text-warn">{requests.length} from the business</span>}</h2>
                <p className="hint">Describe a change and attach their logo or examples. You&apos;ll see the new version next to the current one before anything changes.</p>
              </div>
              {p.stage === "art_ready" && !p.error && <RebuildButton prospectId={id} />}
              <ArtEditor
                prospectId={id}
                arts={(["mark_light", "feature_light"] as const).map((k) => {
                  const cur = art.find((a) => a.kind === k);
                  const cand = brand.candidates?.[k];
                  return { kind: k, label: ART_LABEL[k], current: cur ? artUrl(cur.storage_path) : undefined, candidate: cand ? { url: artUrl(cand.print), instructions: cand.instructions } : undefined };
                })}
                requests={(requests ?? []).map((r) => ({ ...r, files: (r.files as string[]).map((path) => ({ path, url: artUrl(path) })) }))}
                applyVersion={applyVersion}
                discardVersion={discardVersion}
                closeRequest={closeRequest}
              />
            </section>
          )}

          {msg && <section id="email" className="grid gap-4"><h2 className="h-section">Email</h2><EmailEditor message={msg} defaultTo={b.email ?? ""} /></section>}
        </div>

        <aside className="grid gap-4 lg:sticky lg:top-8">
          <section className="panel grid gap-4 p-4">
            <h2 className="h-section">Reach them</h2>
            {link ? (
              <ContactPanel prospectId={id} channels={channels} messages={messages} contactedVia={p.contacted_via} markContacted={markContacted.bind(null, id)} />
            ) : (
              <p className="hint">Messages appear once the products are made.</p>
            )}
          </section>

          {prop && (
            <section className="panel grid gap-3 p-4">
              <h2 className="h-section">Proposal page</h2>
              <a href={link} target="_blank" className="truncate text-sm text-cyan-deep underline-offset-2 hover:underline">{link.replace(/^https?:\/\//, "")}</a>
              <p className="text-xs text-ink-3">{prop.view_count ? `Opened ${prop.view_count} ${prop.view_count === 1 ? "time" : "times"}` : "Not opened yet"}</p>
            </section>
          )}

          {!!shown.length && (
            <section className="panel grid gap-3 p-4">
              <h2 className="h-section">Download</h2>
              <div className="grid grid-cols-2 gap-2">
                <a href={`/api/prospects/${id}/download?format=pdf`} className="btn-ghost btn-sm">Lookbook PDF</a>
                <a href={`/api/prospects/${id}/download?format=zip`} className="btn-ghost btn-sm">All PNGs</a>
              </div>
              <p className="text-xs text-ink-3">The PDF is good to print and bring in person, or attach to a DM.</p>
            </section>
          )}

          {!!shown.length && (
            <form action={toggleFeatured} className="panel grid gap-2 p-4">
              <label className="flex items-center justify-between gap-3 text-sm font-semibold">
                Show on my studio page
                <button className={`h-6 w-11 rounded-full p-0.5 transition-colors ${p.featured ? "bg-cyan" : "bg-line"}`} aria-pressed={p.featured} aria-label="Show on my studio page">
                  <span className={`block size-5 rounded-full bg-white transition-transform ${p.featured ? "translate-x-5" : ""}`} />
                </button>
              </label>
              <p className="text-xs text-ink-3">Only with their OK: it shows their name and logo publicly.</p>
            </form>
          )}

          {!b.do_not_contact ? (
            <form action={doNotContact} className="px-1"><button className="text-xs font-medium text-ink-3 hover:text-bad">Mark as do not contact</button></form>
          ) : <p className="px-1 text-xs text-bad">On the do-not-contact list</p>}
        </aside>
      </div>
    </div>
  );
}
