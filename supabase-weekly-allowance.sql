-- Weekly allowance per kid, in cents (e.g. $7.00 -> 700). Used only on the admin side to work out
-- how many cents each coin is worth for that kid (allowance / coins earnable in a week), which in
-- turn converts a store item's real-world price into a coin price. Null until a grown-up sets it
-- in Setup > Coins -- kids never see this number themselves.
alter table kids
  add column if not exists weekly_allowance_cents int;

notify pgrst, 'reload schema';
