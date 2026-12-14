-- The parent PIN's hash (never the PIN itself), synced through Supabase on the family's own row
-- so every iPad signed in to the same family shares one PIN -- change it on one iPad and it
-- takes effect on all of them, instead of each device keeping its own separate local copy
-- (js/parent-pin.js). Same privacy guarantee as before: only a SHA-256 hash is ever stored,
-- never the PIN in the clear.
alter table families
  add column if not exists parent_pin_hash text;

notify pgrst, 'reload schema';
