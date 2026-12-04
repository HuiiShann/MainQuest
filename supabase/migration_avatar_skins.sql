-- migration_avatar_skins.sql
-- Idempotent migration: adds the avatar-skin + check-in XP columns to
-- `profiles` if they do not exist yet. Safe to re-run (all statements are
-- guarded).
--
-- Run this ONCE in the Supabase SQL Editor (Dashboard → SQL Editor → paste → Run).
-- The app keeps working offline without it: local AsyncStorage snapshots
-- backfill the same defaults, and the Supabase mirror simply stores the
-- fields once the columns exist.

-- 1) equipped_outfit text default 'default'
do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_name = 'profiles' and column_name = 'equipped_outfit'
  ) then
    alter table profiles add column equipped_outfit text not null default 'default';
  end if;
end
$$;

-- 2) unlocked_outfits text[] default array['default']
do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_name = 'profiles' and column_name = 'unlocked_outfits'
  ) then
    alter table profiles add column unlocked_outfits text[] not null default array['default'];
  end if;
end
$$;

-- 3) avatar_gender text default 'boy' ('boy' | 'girl')
do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_name = 'profiles' and column_name = 'avatar_gender'
  ) then
    alter table profiles add column avatar_gender text not null default 'boy';
  end if;
end
$$;

-- 4) xp_bonus integer default 0 (cumulative daily check-in XP)
do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_name = 'profiles' and column_name = 'xp_bonus'
  ) then
    alter table profiles add column xp_bonus integer not null default 0;
  end if;
end
$$;

-- Backfill NULLs/empties on pre-existing rows (no-op on fresh installs).
update profiles
set unlocked_outfits = array['default']
where unlocked_outfits is null or cardinality(unlocked_outfits) = 0;

update profiles set equipped_outfit = 'default' where equipped_outfit is null;
update profiles set avatar_gender = 'boy' where avatar_gender is null;
update profiles set xp_bonus = 0 where xp_bonus is null;
