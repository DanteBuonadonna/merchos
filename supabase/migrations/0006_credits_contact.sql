-- Credits: 1 credit = 1 fully designed business. Balance = sum(delta).
create table if not exists public.credit_ledger (
  id bigserial primary key,
  agency_id uuid not null references public.agencies on delete cascade,
  prospect_id uuid references public.prospects on delete set null,
  delta integer not null,
  reason text not null, -- design | redo | grant | purchase | refund
  created_at timestamptz default now()
);
alter table public.credit_ledger enable row level security;
create policy credit_ledger_read on public.credit_ledger for select using (agency_id in (select public.my_agencies()));
create index if not exists credit_ledger_agency on public.credit_ledger (agency_id);

alter table public.agencies add column if not exists credits_unlimited boolean not null default false;
alter table public.agencies add column if not exists plan text not null default 'founder';

-- How each business was contacted when it wasn't by email (contact form, DM, phone, in person).
alter table public.prospects add column if not exists contacted_via text;
alter table public.prospects add column if not exists contacted_at timestamptz;
