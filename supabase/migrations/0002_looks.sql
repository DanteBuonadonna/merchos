-- Placement "looks" per product, and light/dark logo picked per garment color.
alter table product_templates add column if not exists looks text[] not null default '{left_chest}';
alter table product_templates alter column dark_garment drop not null;
alter table designs add column if not exists look text;
