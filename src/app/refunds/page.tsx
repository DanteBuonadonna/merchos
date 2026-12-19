import type { Metadata } from "next";
import LegalPage from "@/components/site/LegalPage";
import { env } from "@/lib/env";

export const metadata: Metadata = { title: "Refund policy · MerchOS" };

export default function Refunds() {
  return (
    <LegalPage title="Refund policy" updated="December 19, 2026">
      <h2>MerchOS subscriptions</h2>
      <ul>
        <li>You can cancel any time from your account; you won&apos;t be charged again and your plan runs to the end of the paid period.</li>
        <li>If you&apos;re charged for a month and haven&apos;t used any of that month&apos;s credits, email us within 7 days and we&apos;ll refund it in full.</li>
        <li>Credits that were used are not refundable, because the AI work behind them has already been paid for.</li>
        <li>If something on our side failed (for example artwork wasn&apos;t produced), we&apos;ll return the credit.</li>
      </ul>
      <h2>Merchandise orders</h2>
      <p>Merchandise is sold by the studio that sent the proposal, not by MerchOS. Custom items can&apos;t be cancelled or returned once in production. Items that arrive damaged or with a printing defect are reprinted or refunded when reported to the studio within 14 days of delivery with photos.</p>
      <h2>Contact</h2>
      <p><a href={`mailto:${env.supportEmail}`}>{env.supportEmail}</a></p>
    </LegalPage>
  );
}
