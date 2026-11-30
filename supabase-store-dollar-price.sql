-- Store items are now priced by their real-world cost (in cents) rather than a flat coin number --
-- the coin price a kid actually sees is worked out live from that dollar price and whichever kid's
-- weekly allowance rate applies (see supabase-weekly-allowance.sql and js/coins.js's
-- coinsForDollarPrice()). The old `price` (coins) column is no longer read by the app at all, so
-- every existing item needs this filled in (Setup > Reward Shop > open the item) before it shows a
-- coin price or shows up in a kid's store again -- deliberately no fallback to the old number.
alter table store_items
  add column if not exists dollar_price_cents int;

notify pgrst, 'reload schema';
