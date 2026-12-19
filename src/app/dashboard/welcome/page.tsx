import Link from "next/link";
import { redirect } from "next/navigation";
import { requireAgency } from "@/lib/session";
import { admin } from "@/lib/supabase/admin";
import { readSecret } from "@/lib/crypto";

async function finish(form: FormData) {
  "use server";
  const { agency } = await requireAgency();
  await admin().from("agencies").update({ onboarded: true }).eq("id", agency.id);
  redirect(String(form.get("next") ?? "/dashboard"));
}

/** First-login setup: the few things MerchOS needs, in order, then a tour of every page. */
export default async function Welcome({ searchParams }: { searchParams: Promise<{ toured?: string }> }) {
  const { toured } = await searchParams;
  const { agency } = await requireAgency();
  const db = admin();
  const [token, google, { count: products }] = await Promise.all([
    readSecret(agency.id, "printify_token"),
    readSecret(agency.id, "google_refresh_token"),
    db.from("product_templates").select("id", { count: "exact", head: true }).eq("agency_id", agency.id).eq("active", true),
  ]);

  const steps = [
    { title: "Your studio", body: "Your studio name, your name as the sender, and a business mailing address. Sales email must include one by law.", done: !!(agency.sender_name && agency.postal_address), href: "/dashboard/settings#studio", cta: "Add details" },
    { title: "Connect Printify", body: "Printify makes and ships every order. Paste an API token from your Printify account and pick your shop.", done: !!(token && agency.printify_shop_id), href: "/dashboard/settings#printify", cta: "Connect" },
    { title: "Choose your products", body: "The blanks you offer, such as a heavyweight tee, a hoodie and a hat. Recommended ones are at the top of the search.", done: (products ?? 0) > 0, href: "/dashboard/settings#products", cta: "Add products" },
    { title: "Set your prices", body: "Your minimum order and price breaks. Use margins, or type the exact price for each product at each quantity.", done: !!agency.pricing_set, href: "/dashboard/settings#pricing", cta: "Set prices" },
    { title: "Get paid", body: "Connect your Stripe account so businesses pay your invoices straight into it.", done: !!agency.stripe_charges_enabled, href: "/dashboard/settings#payments", cta: "Connect Stripe", optional: true },
    { title: "Add your logo", body: "It goes on proposal pages, lookbooks and emails. You can also publish a one-page studio site.", done: !!agency.logo_path, href: "/dashboard/settings#brand", cta: "Upload logo", optional: true },
    { title: "Send from your Gmail", body: "Optional. Lets MerchOS send emails you approve from your own inbox. Without it you copy and send them yourself.", done: !!google, href: "/dashboard/settings#studio", cta: "Check", optional: true },
    { title: "Take the tour", body: "Two minutes. Opens each page with a short explanation of what happens there.", done: !!toured, href: "/dashboard?tour=1", cta: "Start the tour" },
  ];
  const required = steps.filter((s) => !s.optional);
  const ready = required.every((s) => s.done);
  const doneCount = steps.filter((s) => s.done).length;

  return (
    <div className="grid max-w-3xl gap-8">
      <header className="grid gap-2">
        <h1 className="h-page">Set up MerchOS</h1>
        <p className="hint">{doneCount} of {steps.length} done. About ten minutes, then you&apos;re ready to run your first campaign.</p>
        <div className="h-1.5 overflow-hidden rounded-full bg-steel-2"><div className="h-full bg-cyan" style={{ width: `${(doneCount / steps.length) * 100}%` }} /></div>
      </header>

      <ol className="panel divide-y divide-line">
        {steps.map((s, i) => (
          <li key={s.title} className="grid grid-cols-[32px_1fr] gap-4 p-5 sm:grid-cols-[32px_1fr_auto] sm:items-center">
            <span className={`figure grid size-8 place-items-center rounded-full text-sm ${s.done ? "bg-ok text-white" : "border border-line text-ink-2"}`} aria-label={s.done ? "Done" : `Step ${i + 1}`}>
              {s.done ? <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden><path d="M2 7.5l3 3 7-7" fill="none" stroke="currentColor" strokeWidth="2" /></svg> : i + 1}
            </span>
            <div className="grid gap-1">
              <h2 className="font-semibold">{s.title}{s.optional && <span className="font-normal text-ink-3"> (optional)</span>}</h2>
              <p className="text-sm text-ink-2">{s.body}</p>
            </div>
            <Link href={s.href} className={`${s.done ? "btn-ghost" : "btn-ink"} btn-sm col-start-2 justify-self-start sm:col-start-auto`}>{s.done ? "Review" : s.cta}</Link>
          </li>
        ))}
      </ol>

      <form action={finish} className="flex flex-wrap items-center gap-3">
        <input type="hidden" name="next" value={ready ? "/dashboard/campaigns/new" : "/dashboard"} />
        <button className={ready ? "btn-primary" : "btn-ghost"}>{ready ? "Start my first campaign" : "Skip for now"}</button>
        {!ready && <span className="text-sm text-ink-3">You can come back to this from the sidebar.</span>}
      </form>
    </div>
  );
}
