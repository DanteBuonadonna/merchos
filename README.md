# MerchOS

Find local businesses that are doing well, put their logo on real Printify products, write a personal email, and send a proposal page where they pick sizes, sign the order agreement and get a Stripe invoice. Paid orders go to Printify.

Founder version: only the Google accounts in `OWNER_EMAILS` can sign in. The database already separates data by agency, so other users can be added later without a rewrite.

## How it works

1. **Campaign**: type of business + area + "doing well" filters (rating, review count).
2. **Find businesses**: Google Places search. Skips closed places, chains, no website, low ratings, and anything on your do-not-contact list.
3. **Read their site**: email, Instagram and logo candidates from the homepage and contact page.
4. **Brand analysis**: a small Claude model checks fit and writes a one-line hook.
5. **Designs**: the real logo is cleaned up (trimmed, white background removed, recolored for dark garments when it's one color) and placed on each of your Printify products. No usable logo means a clean text logo of their name. Printify renders the mockups and returns the blank cost.
6. **Quote and email**: price per piece from cost, shipping and your margin, with quantity discounts. Claude drafts the email; you edit and approve every one.
7. **Proposal page** (`/p/<token>`): mockups, pricing, a size picker, shipping, the order agreement and logo authorization, then a Stripe invoice.
8. **Paid**: the Stripe webhook marks the order paid and, if enabled, creates the Printify order and sends it to production.

Nothing reaches the real world until you switch it on: `SEND_EMAIL`, `CREATE_INVOICES` and `PLACE_ORDERS` are all `false` by default.

## Setup (about 30 minutes)

1. **Supabase**: create a project. In the SQL editor, run `supabase/migrations/0001_init.sql`. Copy the URL, anon key and service-role key.
2. **Google Cloud**: in one project,
   - enable **Places API (New)** and create an API key → `GOOGLE_PLACES_API_KEY`;
   - enable **Gmail API**, set up the OAuth consent screen (add the `gmail.send` scope and yourself as a test user), and create an OAuth client (Web). Add `https://<your-supabase-project>.supabase.co/auth/v1/callback` as a redirect URI → `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`.
3. **Supabase auth**: Authentication → Providers → Google, paste the same client ID and secret. Under URL configuration, add `https://<your-app>/auth/callback`.
4. **Anthropic**: create an API key → `ANTHROPIC_API_KEY`.
5. **Stripe**: use a test key first → `STRIPE_SECRET_KEY`. Add a webhook to `https://<your-app>/api/stripe/webhook` for `invoice.paid` → `STRIPE_WEBHOOK_SECRET`.
6. **Encryption key**: `openssl rand -base64 32` → `ENCRYPTION_KEY`.
7. **Vercel**: import the repo, paste everything from `.env.example`, deploy.
8. In the app: **Settings** → add your agency details and postal address, paste your Printify API token, pick the shop, and add 2 or 3 products (e.g. an embroidered hoodie, a dad hat, a heavyweight tee).

## Going live

Test the whole path with your own business email first. Then turn on `SEND_EMAIL`, use a live Stripe key with `CREATE_INVOICES`, and turn on `PLACE_ORDERS` once one test order has gone through.

## Notes

- **Cost**: about $0.05 to $0.25 per designed prospect. Every paid call is logged in `usage_events`, and each campaign has a spending cap.
- **Email**: CAN-SPAM requires your postal address and an opt-out in every message; both are added automatically. Keep volume low from a personal Gmail.
- **Agreement**: `src/lib/terms.ts` is a starting template. Have a lawyer review it.
- **Concept products** are created unpublished in your Printify shop, titled "(concept)".
- **Long runs**: each prospect step is its own request, so it stays inside Vercel's time limit. A background queue (Inngest) is the next upgrade for campaigns of 100+.
