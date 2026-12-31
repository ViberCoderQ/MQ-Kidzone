-- Kid Zone | Run in Supabase SQL Editor after the original Kid Zone schema.
-- Adds storage only. This does not upload device data or enable automatic sync.
-- Each family uses one parent account. Child IDs come from public.kids.
begin;

-- These two fields are already sent by the admin forms. Keep existing values.
alter table public.chores add column if not exists kid_days jsonb not null default '{}'::jsonb;
alter table public.store_items add column if not exists kid_ids uuid[] not null default '{}';

-- Store one Gallery entry per row. Keep original text IDs (for example a-...).
-- artwork = {dataUrl, drawing or replay, mode, templateId, createdAt, updatedAt, ...}
-- drawing_state = {choices, draft} including choices.bookDrafts
-- fridge = array of {id, x, y, size, angle, mag} referencing this child's art
-- learning_history = array of recent results (the app keeps 200)
-- Use record_key = 'current' for the three singletons.
create table if not exists public.kid_saves (
  kid_id uuid not null references public.kids(id) on delete cascade,
  kind text not null check (kind in ('artwork','drawing_state','fridge','learning_history')),
  record_key text not null default 'current',
  payload jsonb not null,
  revision bigint not null default 1,
  updated_at timestamptz not null default now(),
  primary key (kid_id, kind, record_key),
  check (case when kind = 'artwork' then length(btrim(record_key)) > 0
              else record_key = 'current' end),
  check (jsonb_typeof(payload) = case when kind in ('fridge','learning_history')
                                    then 'array' else 'object' end)
);

-- Optional shared preferences. Store only the relevant setting's JSON value.
-- Never upload an entire backup, localStorage, login session, PIN or device ID.
create table if not exists public.family_preferences (
  family_id uuid not null references public.families(id) on delete cascade,
  preference text not null check (preference in (
    'home_layout','home_banner','chores_layout','shop_layout','shop_clerk',
    'tictactoe_difficulty','tictactoe_theme','connect4_difficulty'
  )),
  payload jsonb not null,
  revision bigint not null default 1,
  updated_at timestamptz not null default now(),
  primary key (family_id, preference)
);

alter table public.kid_saves enable row level security;
alter table public.family_preferences enable row level security;
revoke all on public.kid_saves, public.family_preferences from public, anon, authenticated;
grant select, insert, update, delete on public.kid_saves, public.family_preferences to authenticated;

-- Derive the family from the actual child, never from the JSON sent by the app.
drop policy if exists kid_saves_owner on public.kid_saves;
create policy kid_saves_owner on public.kid_saves for all to authenticated
  using (exists (
    select 1 from public.kids k join public.families f on f.id = k.family_id
    where k.id = kid_saves.kid_id and f.owner_id = (select auth.uid())
  ))
  with check (exists (
    select 1 from public.kids k join public.families f on f.id = k.family_id
    where k.id = kid_saves.kid_id and f.owner_id = (select auth.uid())
  ));
drop policy if exists family_preferences_owner on public.family_preferences;
create policy family_preferences_owner on public.family_preferences for all to authenticated
  using (family_id in (select id from public.families where owner_id = (select auth.uid())))
  with check (family_id in (select id from public.families where owner_id = (select auth.uid())));

-- Clients should update with an expected revision and check that one row changed.
create or replace function public.kid_zone_stamp_save()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  new.updated_at := now();
  if tg_op = 'INSERT' then
    new.revision := 1;
  else
    new.revision := old.revision + 1;
  end if;
  return new;
end;
$$;
revoke execute on function public.kid_zone_stamp_save() from public, anon, authenticated;
drop trigger if exists stamp_kid_save on public.kid_saves;
create trigger stamp_kid_save before insert or update on public.kid_saves
  for each row execute function public.kid_zone_stamp_save();
drop trigger if exists stamp_family_preference on public.family_preferences;
create trigger stamp_family_preference before insert or update on public.family_preferences
  for each row execute function public.kid_zone_stamp_save();

notify pgrst, 'reload schema';
commit;
