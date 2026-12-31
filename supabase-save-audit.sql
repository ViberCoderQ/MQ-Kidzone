-- Read-only. Run in the Supabase SQL Editor before and after installing changes.
-- Checks presence only, not column types, policy correctness or actual saved data.
-- No family records or credentials are returned. Review any flagged migration before running it.
with required(tbl, source_file, fields) as (
  values
    ('families', 'supabase-family-fridge.sql', 'fridge_settings'),
    ('family_fridge', 'supabase-family-fridge.sql', 'kid_id artwork_id preview magnet pinned_at placement'),
    ('families', 'supabase-category-limits.sql', 'category_limits'),
    ('chores', 'supabase-chore-kid-days.sql', 'kid_days'),
    ('kids', 'supabase-dashboard-color.sql', 'dashboard_color'),
    ('kids', 'supabase-dashboard-visible.sql', 'dashboard_visible'),
    ('game_sessions', 'supabase-games.sql', 'id family_id game_type challenger_id opponent_id status state turn_kid_id winner_kid_id created_at updated_at'),
    ('game_sessions', 'supabase-games.sql', 'phase p1_deck p2_deck p1_card p2_card p1_revealed p2_revealed pot round_winner_id'),
    ('game_sessions', 'supabase-games.sql', 'board turn last_move result'),
    ('kids', 'supabase-guitar-progress.sql', 'guitar_data'),
    ('families', 'supabase-home-photo.sql', 'home_photo_size_pct'),
    ('families', 'supabase-home-photo.sql', 'home_photo_url'),
    ('kids', 'supabase-kid-photo.sql', 'photo_url'),
    ('kid_saves', 'supabase-kid-saves.sql', 'kid_id kind record_key payload revision updated_at'),
    ('family_preferences', 'supabase-kid-saves.sql', 'family_id preference payload revision updated_at'),
    ('chores', 'supabase-kid-saves.sql', 'kid_days'),
    ('store_items', 'supabase-kid-saves.sql', 'kid_ids'),
    ('families', 'supabase-parent-pin.sql', 'parent_pin_hash'),
    ('families', 'supabase-schema.sql', 'id owner_id name coin_rules created_at'),
    ('kids', 'supabase-schema.sql', 'id family_id name avatar_color spelling_helper auto_read level_math level_reading savings_goal created_at'),
    ('chores', 'supabase-schema.sql', 'id family_id name picture coins kid_ids days created_at'),
    ('store_items', 'supabase-schema.sql', 'id family_id name picture price item_limit created_at'),
    ('chore_log', 'supabase-schema.sql', 'id family_id kid_id chore_id day status name picture coins paid done_at decided_at'),
    ('store_requests', 'supabase-schema.sql', 'id family_id kid_id item_id name picture price status requested_at decided_at'),
    ('coin_ledger', 'supabase-schema.sql', 'id family_id kid_id amount source label emoji created_at'),
    ('store_items', 'supabase-store-dollar-price.sql', 'dollar_price_cents'),
    ('store_items', 'supabase-store-item-category.sql', 'category'),
    ('store_items', 'supabase-store-item-kids.sql', 'kid_ids'),
    ('store_items', 'supabase-store-item-url.sql', 'product_url'),
    ('store_requests', 'supabase-store-item-url.sql', 'product_url'),
    ('families', 'supabase-store-pill-categories.sql', 'store_pill_categories'),
    ('store_requests', 'supabase-store-request-category.sql', 'category'),
    ('game_sessions', 'supabase-war-adventure.sql', 'pot_history'),
    ('game_sessions', 'supabase-war-round-start.sql', 'war_round_start'),
    ('kids', 'supabase-weekly-allowance.sql', 'weekly_allowance_cents')
), checks as (
  select r.tbl, r.source_file, field
  from required r cross join lateral unnest(string_to_array(r.fields,' ')) as x(field)
), results as (
  select tbl as feature, source_file,
    coalesce('Missing columns: ' || string_agg(field, ', ' order by field)
      filter (where c.column_name is null),'OK') as result
  from checks left join information_schema.columns c
    on c.table_schema='public' and c.table_name=tbl and c.column_name=field
  group by tbl, source_file
  union all
  select distinct tbl || ' access', 'Review table policies',
    case when t.tablename is null then 'Missing table'
         when not t.rowsecurity then 'Row security disabled'
         when not exists (select 1 from pg_policies p where p.schemaname='public' and p.tablename=tbl)
           then 'No row policies'
         else 'OK' end
  from required left join pg_tables t on t.schemaname='public' and t.tablename=tbl
  union all
  select 'Picture storage','supabase-storage.sql',
    case when exists (select 1 from storage.buckets where id='pictures')
      then 'OK' else 'Missing pictures bucket' end
  union all
  select 'Reward purchase limits','supabase-once-limits.sql',
    case when exists (select 1 from pg_constraint c
      where c.conrelid=to_regclass('public.store_items') and c.contype='c'
      and pg_get_constraintdef(c.oid) like '%onceKid%'
      and pg_get_constraintdef(c.oid) like '%onceFamily%')
      then 'OK' else 'Check once-per-child and once-per-family limits' end
)
select * from results order by (result='OK'), feature, source_file;
