// Central place for configuration. Side effects that touch the real world are OFF
// unless their flag is set to "true" in the environment.
const flag = (name: string) => process.env[name] === "true";

export const env = {
  appUrl: process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000",
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
  supabaseAnonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "",
  supabaseServiceKey: process.env.SUPABASE_SERVICE_ROLE_KEY ?? "",
  googlePlacesKey: process.env.GOOGLE_PLACES_API_KEY ?? "",
  googleClientId: process.env.GOOGLE_CLIENT_ID ?? "",
  googleClientSecret: process.env.GOOGLE_CLIENT_SECRET ?? "",
  anthropicKey: process.env.ANTHROPIC_API_KEY ?? "",
  llmModel: process.env.LLM_MODEL ?? "claude-haiku-5-5",
  geminiKey: process.env.GEMINI_API_KEY ?? "",
  imageModel: process.env.IMAGE_MODEL ?? "gemini-nano-banana-3",
  imageDraftModel: process.env.IMAGE_DRAFT_MODEL ?? "gemini-nano-banana-2.1",
  stripeSecret: process.env.STRIPE_SECRET_KEY ?? "",
  stripeWebhookSecret: process.env.STRIPE_WEBHOOK_SECRET ?? "",
  // Webhook secret for events from studios' connected Stripe accounts (a separate endpoint setting in Stripe).
  stripeConnectWebhookSecret: process.env.STRIPE_CONNECT_WEBHOOK_SECRET ?? "",
  // Share of each customer payment the platform keeps, e.g. 0.03. 0 while on credits only.
  platformFee: Number(process.env.PLATFORM_FEE_PERCENT ?? 0) / 100,
  // For custom domains: a Vercel token with access to this project.
  vercelToken: process.env.VERCEL_TOKEN ?? "",
  vercelProjectId: process.env.VERCEL_PROJECT_ID ?? "",
  vercelTeamId: process.env.VERCEL_TEAM_ID ?? "",
  encryptionKey: process.env.ENCRYPTION_KEY ?? "",
  // Public sign-ups: off until launch. While off, only OWNER_EMAILS get in and everyone else can request access.
  allowSignups: process.env.ALLOW_SIGNUPS === "true",
  supportEmail: process.env.SUPPORT_EMAIL ?? "regularssupply.co@gmail.com",
  ownerEmails: (process.env.OWNER_EMAILS ?? "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean),
};

export const flags = {
  /** Really send emails through Gmail. Off = drafts only. */
  sendEmail: flag("SEND_EMAIL"),
  /** Create real Stripe invoices (use a test-mode key until you're ready). */
  createInvoices: flag("CREATE_INVOICES"),
  /** Submit paid orders to Printify for production. */
  placeOrders: flag("PLACE_ORDERS"),
};

export const TERMS_VERSION = "2026-12-v1";
