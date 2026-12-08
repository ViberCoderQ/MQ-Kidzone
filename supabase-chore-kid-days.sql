-- Per-kid day-of-week schedule for a chore (Setup > Chores), for when kids sharing a chore (e.g.
-- roommates splitting "Clean Room") each need a different day. jsonb keyed by kid id -> array of
-- weekday numbers (0=Sun..6=Sat); a kid with no key here (or an empty array) falls back to the
-- chore's existing shared `days` column, so chores saved before this column existed keep working
-- with no migration needed.
alter table chores
  add column if not exists kid_days jsonb not null default '{}'::jsonb;

notify pgrst, 'reload schema';
