-- Run once in Supabase SQL Editor. Independent of the optional kid_saves tables.
-- Only display copies of pinned artwork go here. The family comes from kids.
begin;
create table if not exists public.family_fridge (
  kid_id uuid not null references public.kids(id) on delete cascade,
  artwork_id text not null check (length(artwork_id) between 1 and 200),
  preview text not null check (preview like 'data:image/jpeg;base64,%' and length(preview) <= 2000000),
  magnet smallint not null check (magnet between 0 and 7),
  pinned_at timestamptz not null default now(),
  primary key (kid_id, artwork_id)
);
alter table public.family_fridge enable row level security;
revoke all on public.family_fridge from public, anon, authenticated;
grant select, insert, update, delete on public.family_fridge to authenticated;
drop policy if exists fridge_family on public.family_fridge;
create policy fridge_family on public.family_fridge for all to authenticated
  using (exists (
    select 1 from public.kids k join public.families f on f.id=k.family_id
    where k.id=family_fridge.kid_id and f.owner_id=(select auth.uid())
  ))
  with check (exists (
    select 1 from public.kids k join public.families f on f.id=k.family_id
    where k.id=family_fridge.kid_id and f.owner_id=(select auth.uid())
  ));
-- Also safe to run over the original Family Fridge table.
alter table public.families add column if not exists fridge_settings jsonb
  not null default '{"mode":"auto","limits":{}}'::jsonb;
alter table public.family_fridge add column if not exists placement jsonb;

-- Serialize inserts per child. An UPDATE that exchanges one picture for another
-- keeps the same count even after the parent has lowered the allowance.
create or replace function public.check_family_fridge_limit()
returns trigger language plpgsql security invoker set search_path = '' as $$
declare
  fam uuid;
  prefs jsonb;
  allowance integer;
begin
  if tg_op = 'UPDATE' then
    if new.kid_id <> old.kid_id then raise exception 'Cannot transfer a favorite'; end if;
    return new;
  end if;
  select family_id into strict fam from public.kids where id=new.kid_id for no key update;
  select fridge_settings into strict prefs from public.families where id=fam;
  if prefs->>'mode' = 'unlimited' then return new; end if;
  select greatest(1,24/count(*)::integer) into allowance from public.kids where family_id=fam;
  if prefs->>'mode' = 'custom' then
    allowance := coalesce((prefs->'limits'->>new.kid_id::text)::integer,allowance);
  end if;
  if (select count(*) from public.family_fridge where kid_id=new.kid_id) > allowance then
    raise exception 'FRIDGE_FULL';
  end if;
  return new;
end;
$$;
revoke execute on function public.check_family_fridge_limit() from public, anon, authenticated;
drop trigger if exists family_fridge_limit on public.family_fridge;
create trigger family_fridge_limit after insert or update of kid_id on public.family_fridge
  for each row execute function public.check_family_fridge_limit();

notify pgrst, 'reload schema';
commit;
