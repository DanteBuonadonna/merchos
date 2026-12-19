import type { Metadata } from "next";
import LegalPage from "@/components/site/LegalPage";
import { env } from "@/lib/env";

export const metadata: Metadata = { title: "Terms of service · MerchOS" };

export default function Terms() {
  return (
    <LegalPage title="Terms of service" updated="December 19, 2026">
      <p>These terms cover your use of MerchOS, software that helps merchandise studios find local businesses, design merchandise concepts, send proposals and collect orders. By creating an account you agree to them.</p>
      <h2>Your account</h2>
      <p>You need a Google account to sign in. You are responsible for activity on your account and for keeping your connected services (Printify, Stripe, Gmail) secure.</p>
      <h2>Plans, credits and fees</h2>
      <ul>
        <li>Plans are billed monthly in advance and include a set number of credits. One credit covers one business that MerchOS fully designs. Businesses that are skipped do not use a credit.</li>
        <li>New accounts receive a one-time free trial of credits. Unused monthly credits do not carry over unless your plan says otherwise.</li>
        <li>For orders your customers pay through MerchOS, MerchOS keeps a platform fee of 2% of the order amount. Stripe&apos;s and Printify&apos;s own fees are separate and charged by them.</li>
      </ul>
      <h2>Your customers and your business</h2>
      <p>You are the seller to the businesses you contact. You set your prices, you are responsible for your agreements with your customers, for customer service, and for any taxes on your sales. Production and shipping are performed by Printify under your Printify account.</p>
      <h2>Outreach rules</h2>
      <ul>
        <li>Follow the law where you and your recipients are, including the CAN-SPAM Act: include your postal address and honor opt-out requests. MerchOS adds both to emails it sends for you.</li>
        <li>Don&apos;t use MerchOS to send spam, to harass anyone, or to contact people who asked you to stop.</li>
      </ul>
      <h2>Logos and trademarks</h2>
      <p>Concepts made with a business&apos;s name or logo are pitches to that business only. Don&apos;t sell or publish them to anyone else. Before an order is produced, the business confirms it owns or may use the branding shown.</p>
      <h2>Artwork</h2>
      <p>Artwork is generated with AI tools and may need review. You are responsible for checking designs before they are sent or produced.</p>
      <h2>Availability and changes</h2>
      <p>We work to keep MerchOS available but don&apos;t guarantee it will be uninterrupted. We may change features or these terms; if a change is significant we&apos;ll tell you by email first.</p>
      <h2>Ending your account</h2>
      <p>You can cancel any time; your plan runs to the end of the period you paid for. We may suspend accounts that break these terms.</p>
      <h2>Liability</h2>
      <p>MerchOS is provided as is. To the extent the law allows, our total liability to you is limited to the amount you paid us in the 3 months before the claim.</p>
      <h2>Contact</h2>
      <p>Questions: <a href={`mailto:${env.supportEmail}`}>{env.supportEmail}</a>.</p>
    </LegalPage>
  );
}
