-- Stripe Connect: each studio is paid into its own Stripe account.
alter table public.agencies add column if not exists stripe_account_id text;
alter table public.agencies add column if not exists stripe_charges_enabled boolean not null default false;
-- Branding.
alter table public.agencies add column if not exists logo_path text;
-- Custom domain and studio page.
alter table public.agencies add column if not exists slug text unique;
alter table public.agencies add column if not exists custom_domain text unique;
alter table public.agencies add column if not exists domain_verified boolean not null default false;
alter table public.agencies add column if not exists site_enabled boolean not null default false;
alter table public.agencies add column if not exists site_tagline text;
-- Work the studio chose to show on its public page (only with the business's OK).
alter table public.prospects add column if not exists featured boolean not null default false;
-- Shipping tracking and reorders.
alter table public.orders add column if not exists tracking jsonb not null default '[]';
alter table public.orders add column if not exists status_checked_at timestamptz;
alter table public.orders add column if not exists reorder_of uuid references public.orders on delete set null;
