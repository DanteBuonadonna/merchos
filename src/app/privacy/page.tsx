import type { Metadata } from "next";
import LegalPage from "@/components/site/LegalPage";
import { env } from "@/lib/env";

export const metadata: Metadata = { title: "Privacy policy · MerchOS" };

export default function Privacy() {
  return (
    <LegalPage title="Privacy policy" updated="December 19, 2026">
      <p>This policy explains what MerchOS collects, why, and what you can do about it.</p>
      <h2>What we collect</h2>
      <ul>
        <li><b>Your account:</b> your name and email from Google sign-in, your studio details, and settings you enter.</li>
        <li><b>Connections:</b> your Printify API token and Google sending permission, stored encrypted. Stripe account details stay with Stripe; we store only your Stripe account ID.</li>
        <li><b>Business information:</b> publicly available details about the businesses you search for (name, address, rating, website, public contact details and logo) from Google and their websites.</li>
        <li><b>Your customers:</b> when a business orders, the name, email, phone and shipping address they enter, and their signature on the agreement.</li>
        <li><b>Usage:</b> what the app does for you and what it costs, so we can show your credits and keep the service running.</li>
      </ul>
      <h2>How we use it</h2>
      <p>To run the service: finding businesses, designing artwork, making product mockups, sending the messages you approve, processing orders and payments, and supporting you. We don&apos;t sell personal information.</p>
      <h2>Who we share it with</h2>
      <p>Only the providers that run the service: Google (search and sign-in), Anthropic and Google (AI), Printify (production and shipping), Stripe (payments), Supabase (database and file storage) and Vercel (hosting). Each handles data under its own terms.</p>
      <h2>Email from Gmail</h2>
      <p>If you connect Gmail, MerchOS uses permission only to send emails you approve, from your account. It does not read your inbox.</p>
      <h2>Keeping and deleting data</h2>
      <p>We keep your data while your account is open. Ask us to delete your account and we&apos;ll remove your data within 30 days, except records we must keep by law (such as payment records).</p>
      <h2>Opting out</h2>
      <p>Businesses contacted through MerchOS can reply to opt out, and the studio that contacted them must stop. You can also email us to have a business&apos;s details removed.</p>
      <h2>Contact</h2>
      <p><a href={`mailto:${env.supportEmail}`}>{env.supportEmail}</a></p>
    </LegalPage>
  );
}
