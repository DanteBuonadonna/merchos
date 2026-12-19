-- People asking for access while public sign-ups are closed.
create table if not exists public.access_requests (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  name text,
  note text,
  created_at timestamptz default now()
);
alter table public.access_requests enable row level security; -- server-only (service role)
create unique index if not exists access_requests_email on public.access_requests (lower(email));
