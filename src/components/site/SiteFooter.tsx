import Link from "next/link";
import Logo from "@/components/Logo";
import { env } from "@/lib/env";

export default function SiteFooter() {
  return (
    <footer className="border-t border-line bg-white">
      <div className="mx-auto grid max-w-6xl gap-10 px-5 py-14 sm:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div className="grid content-start gap-3">
          <Logo />
          <p className="max-w-xs text-sm text-ink-2">The merch agency in a box: find local businesses, design their merch, send the deal.</p>
        </div>
        <div className="grid content-start gap-2 text-sm">
          <span className="font-semibold">Product</span>
          <Link href="/#how" className="text-ink-2 hover:text-ink">How it works</Link>
          <Link href="/#features" className="text-ink-2 hover:text-ink">Features</Link>
          <Link href="/pricing" className="text-ink-2 hover:text-ink">Pricing</Link>
        </div>
        <div className="grid content-start gap-2 text-sm">
          <span className="font-semibold">Account</span>
          <Link href="/login?start=1" className="text-ink-2 hover:text-ink">Start free</Link>
          <Link href="/login" className="text-ink-2 hover:text-ink">Sign in</Link>
          <a href={`mailto:${env.supportEmail}`} className="text-ink-2 hover:text-ink">Contact support</a>
        </div>
        <div className="grid content-start gap-2 text-sm">
          <span className="font-semibold">Legal</span>
          <Link href="/terms" className="text-ink-2 hover:text-ink">Terms of service</Link>
          <Link href="/privacy" className="text-ink-2 hover:text-ink">Privacy policy</Link>
          <Link href="/refunds" className="text-ink-2 hover:text-ink">Refund policy</Link>
        </div>
      </div>
      <div className="border-t border-line">
        <p className="mx-auto max-w-6xl px-5 py-5 text-xs text-ink-3">© {new Date().getFullYear()} MerchOS. Printing and shipping by Printify. Payments by Stripe.</p>
      </div>
    </footer>
  );
}
