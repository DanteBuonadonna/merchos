-- Overnight (half-price) artwork batch for a campaign.
alter table public.campaigns add column if not exists art_batch jsonb;

-- Change requests: from the business (on its proposal page) or from the studio.
create table if not exists public.change_requests (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies on delete cascade,
  prospect_id uuid not null references public.prospects on delete cascade,
  source text not null default 'customer', -- customer | studio
  name text,
  notes text not null,
  files text[] not null default '{}',     -- storage paths of uploads
  status text not null default 'open',    -- open | done | dismissed
  created_at timestamptz default now()
);
alter table public.change_requests enable row level security;
create policy change_requests_read on public.change_requests for select using (agency_id in (select public.my_agencies()));
create index if not exists change_requests_prospect on public.change_requests (prospect_id);
