-- Result of the automatic mockup check: why a design was held back, if it was.
alter table public.designs add column if not exists qa_note text;
