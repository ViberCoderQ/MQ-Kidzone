-- Reward Shop: "once per kid, ever" and "once for the whole family, ever" item limits (Setup >
-- Reward Shop tab, js/setup.js's limit dropdown). store_items.item_limit's original check
-- constraint only allowed 'day'/'week' (supabase-schema.sql), which rejects these two newer
-- values outright -- "Could not save: ... violates check constraint
-- store_items_item_limit_check" is exactly that. Widening the same constraint to also permit
-- them; existing 'day'/'week'/null items are unaffected.
alter table store_items drop constraint if exists store_items_item_limit_check;
alter table store_items
  add constraint store_items_item_limit_check check (item_limit in ('day', 'week', 'onceKid', 'onceFamily'));

notify pgrst, 'reload schema';
