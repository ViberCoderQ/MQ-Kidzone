-- Snapshot of the store item's category at the moment it was requested, same reasoning as the
-- name/picture/price columns this table already snapshots: a category-level purchase limit (see
-- supabase-category-limits.sql, js/rewards-data.js's categoryWithinLimit()) needs to know what
-- category a past request belonged to even if the item's own category is changed or the item is
-- deleted later.
alter table store_requests
  add column if not exists category text;

notify pgrst, 'reload schema';
