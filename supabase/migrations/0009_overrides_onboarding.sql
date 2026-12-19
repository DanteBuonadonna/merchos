-- Fixed prices per product per quantity break, e.g. {"24": 19.99, "100": 15.99}; overrides the margin math.
alter table public.product_templates add column if not exists price_overrides jsonb not null default '{}';
-- Setup guide.
alter table public.agencies add column if not exists onboarded boolean not null default false;
alter table public.agencies add column if not exists pricing_set boolean not null default false;
