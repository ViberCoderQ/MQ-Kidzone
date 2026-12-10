-- Reward Shop: an optional "where did you see this?" link on a store item (Setup > Reward Shop
-- tab), so a grown-up fulfilling a request doesn't have to go searching for the product again.
-- Also copied onto store_requests at request time, the same way name/picture/price already are
-- (js/rewards-data.js's requestPurchase()) -- so the link a parent needs is still there in the
-- Deliveries queue even if the item gets edited or deleted after a kid asks for it.
alter table store_items
  add column if not exists product_url text;
alter table store_requests
  add column if not exists product_url text;

notify pgrst, 'reload schema';
