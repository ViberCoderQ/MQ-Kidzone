-- Which kids are allowed to buy a store item -- empty array means everyone (same convention as
-- chores.kid_ids, see supabase-schema.sql). Lets a grown-up restrict an item (e.g. "Sleepover at
-- Grandma's") to just the kid it was actually arranged for, so a sibling can't request it instead.
alter table store_items
  add column if not exists kid_ids uuid[] not null default '{}';

notify pgrst, 'reload schema';
