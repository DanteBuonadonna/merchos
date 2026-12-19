-- MerchOS initial schema. Every table except agencies carries agency_id and is
-- protected by row-level security, so the same schema serves many agencies later.

create extension if not exists pgcrypto;

create table agencies (
  id uuid primary key default gen_random_uuid(),
  name text not null default 'My Merch Agency',
  logo_url text,
  brand_color text default '#2747d6',
  sender_name text,
  sender_email text,
  email_signature text,
  postal_address text,              -- required in every commercial email (CAN-SPAM)
  default_margin numeric not null default 0.45,
  shipping_per_unit numeric not null default 1.50,
  min_order_qty int not null default 24,
  printify_shop_id text,
  created_at timestamptz default now()
);

create table agency_members (
  agency_id uuid references agencies on delete cascade,
  user_id uuid references auth.users on delete cascade,
  role text not null default 'owner',
  primary key (agency_id, user_id)
);

-- Encrypted per-agency credentials (Printify token, Gmail refresh token). Never readable from the browser.
create table agency_secrets (
  agency_id uuid references agencies on delete cascade,
  kind text not null,               -- 'printify_token' | 'google_refresh_token'
  ciphertext text not null,
  updated_at timestamptz default now(),
  primary key (agency_id, kind)
);

-- Printify blanks this agency sells: blueprint + provider + colors + logo placement.
create table product_templates (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references agencies on delete cascade,
  label text not null,              -- 'Embroidered hoodie'
  blueprint_id int not null,
  print_provider_id int not null,
  variant_ids int[] not null,       -- every color/size variant offered
  position text not null default 'front',
  x numeric not null default 0.70,  -- 0..1 inside the print area; 0.70/0.28 ~ left chest
  y numeric not null default 0.28,
  scale numeric not null default 0.22,
  dark_garment boolean not null default true,
  active boolean not null default true,
  created_at timestamptz default now()
);

create table campaigns (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references agencies on delete cascade,
  name text not null,
  industry text not null,
  location text not null,
  target_count int not null default 25,
  min_rating numeric not null default 4.3,
  min_reviews int not null default 150,
  max_reviews int not null default 3000,
  template_ids uuid[] not null default '{}',
  margin numeric,
  status text not null default 'draft',  -- draft | discovering | ready | done
  spend_cap_usd numeric not null default 25,
  created_at timestamptz default now()
);

create table businesses (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references agencies on delete cascade,
  google_place_id text not null,
  name text not null,
  website text,
  address text,
  phone text,
  rating numeric,
  review_count int,
  types text[],
  email text,
  email_source text,
  instagram text,
  logo_url text,
  site_text text,
  do_not_contact boolean not null default false,
  created_at timestamptz default now(),
  unique (agency_id, google_place_id)
);

create table prospects (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references agencies on delete cascade,
  campaign_id uuid not null references campaigns on delete cascade,
  business_id uuid not null references businesses on delete cascade,
  stage text not null default 'found',  -- found|enriched|analyzed|designed|drafted|sent|replied|accepted|paid|lost|skipped
  qualified boolean,
  skip_reason text,
  brand jsonb,                          -- AI brand analysis
  error text,
  created_at timestamptz default now(),
  unique (campaign_id, business_id)
);

create table assets (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references agencies on delete cascade,
  prospect_id uuid references prospects on delete cascade,
  kind text not null,               -- logo | wordmark | artwork
  storage_path text not null,
  printify_image_id text,
  width int, height int,
  created_at timestamptz default now()
);

-- One concept = one Printify product made for one prospect from one template.
create table designs (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references agencies on delete cascade,
  prospect_id uuid not null references prospects on delete cascade,
  template_id uuid not null references product_templates,
  asset_id uuid references assets,
  printify_product_id text,
  mockup_urls text[] not null default '{}',
  variants jsonb not null default '[]', -- [{id,title,cost_cents,color,size}]
  unit_cost numeric,
  unit_price numeric,
  status text not null default 'concept',  -- concept | approved_by_agency | approved_by_customer
  uses_their_logo boolean not null default true,
  created_at timestamptz default now()
);

create table proposals (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references agencies on delete cascade,
  prospect_id uuid not null unique references prospects on delete cascade,
  token text not null unique,
  qty_tiers jsonb not null default '[]',
  view_count int not null default 0,
  last_viewed_at timestamptz,
  status text not null default 'open',     -- open | accepted | paid
  created_at timestamptz default now()
);

create table outreach_messages (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references agencies on delete cascade,
  prospect_id uuid not null references prospects on delete cascade,
  to_email text,
  subject text not null,
  body text not null,
  status text not null default 'draft',    -- draft | approved | sent | failed
  gmail_message_id text,
  sent_at timestamptz,
  created_at timestamptz default now()
);

create table orders (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references agencies on delete cascade,
  proposal_id uuid not null references proposals on delete cascade,
  items jsonb not null,                    -- [{design_id, variant_id, qty, unit_price}]
  ship_to jsonb not null,
  subtotal numeric not null,
  signer_name text not null,
  signer_email text not null,
  signed_at timestamptz not null default now(),
  signer_ip text,
  terms_version text not null,
  logo_authorized boolean not null,
  stripe_invoice_id text unique,
  invoice_url text,
  status text not null default 'invoiced', -- invoiced | paid | submitted | shipped | issue
  printify_order_id text unique,
  created_at timestamptz default now()
);

create table usage_events (
  id bigserial primary key,
  agency_id uuid not null references agencies on delete cascade,
  prospect_id uuid,
  provider text not null,
  operation text not null,
  units numeric not null default 1,
  cost_usd numeric not null default 0,
  created_at timestamptz default now()
);

-- Row-level security: a signed-in user sees only rows of agencies they belong to.
create or replace function public.my_agencies() returns setof uuid language sql stable security definer set search_path = public as
$$ select agency_id from agency_members where user_id = auth.uid() $$;

do $$ declare t text; begin
  foreach t in array array['product_templates','campaigns','businesses','prospects','assets','designs','proposals','outreach_messages','orders','usage_events'] loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy member_all on %I for all using (agency_id in (select my_agencies())) with check (agency_id in (select my_agencies()))', t);
  end loop;
end $$;
alter table agencies enable row level security;
create policy member_read on agencies for all using (id in (select my_agencies())) with check (id in (select my_agencies()));
alter table agency_members enable row level security;
create policy self_read on agency_members for select using (user_id = auth.uid());
alter table agency_secrets enable row level security; -- no policies: service role only

insert into storage.buckets (id, name, public) values ('assets', 'assets', true) on conflict do nothing;
