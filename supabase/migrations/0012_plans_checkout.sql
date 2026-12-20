-- Paid plans: the studio's Stripe customer and subscription, and one-time grants keyed by the Stripe object that paid for them.
alter table public.agencies add column if not exists stripe_customer_id text;
alter table public.agencies add column if not exists stripe_subscription_id text;
alter table public.agencies add column if not exists plan_status text;           -- active | past_due | canceled | ...
alter table public.agencies add column if not exists plan_renews_at timestamptz;
alter table public.agencies add column if not exists plan_cancels boolean not null default false;
alter table public.credit_ledger add column if not exists ref text;
create unique index if not exists credit_ledger_ref on public.credit_ledger (ref) where ref is not null;
