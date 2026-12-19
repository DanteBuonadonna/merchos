-- Volume pricing: margin per quantity break, plus a minimum profit per piece.
alter table public.agencies add column if not exists price_tiers jsonb not null default '[{"qty":24,"margin":0.3},{"qty":50,"margin":0.25},{"qty":100,"margin":0.2}]';
alter table public.agencies add column if not exists min_profit numeric not null default 3;
