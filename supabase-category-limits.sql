-- How often a kid can buy ANYTHING from a given Reward Shop category (Setup > Reward Shop tab),
-- separate from each item's own "once a day/week" limit (store_items.item_limit). jsonb keyed by
-- category name (one of the 11 fixed CATEGORY_OPTIONS in js/setup.js), e.g. {"Sweets": "week"} --
-- buying any one sweet locks out every other sweet for a week, not just that same item again. A
-- category with no key means no cooldown (unchanged behavior). Syncs the same way
-- store_pill_categories already does.
alter table families
  add column if not exists category_limits jsonb not null default '{}'::jsonb;

notify pgrst, 'reload schema';
