-- Per-category "once a week" purchase limits (Setup > Reward Shop tab), separate from each store
-- item's own once-a-day/once-a-week limit (item_limit on store_items). jsonb keyed by the fixed
-- Reward Shop category name (js/setup.js's CATEGORY_OPTIONS), e.g.
-- {"Sweets": {"limit": "week", "windowType": "rolling", "weekStartDay": 0}} -- a category with no
-- key means no limit, same "nothing set yet" treatment store_pill_categories already gets. Syncs
-- the same way that column does.
alter table families
  add column if not exists category_limits jsonb not null default '{}'::jsonb;

notify pgrst, 'reload schema';
