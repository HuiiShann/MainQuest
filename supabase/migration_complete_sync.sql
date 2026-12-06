-- ============================================================================
-- MainQuest — Complete Cloud Sync Migration (idempotent, safe to re-run)
--
-- Adds all missing tables & columns so every feature syncs to Supabase:
--   1. profiles.level (synced computed hero level)
--   2. quests.subtasks (AI-generated checkpoint subtasks)
--   3. redemptions (reward redemption history)
--   4. reward_requests (child custom reward requests & parent review status)
--   5. daily_checkins (daily check-in calendar dates)
--   6. parents (parent account metadata)
--   7. parent_child_links (multi-child QR pairing relationships)
--   8. story_maps (Story Board subject maps, chapters, notes & cleared bosses)
--
-- Run AFTER supabase/schema.sql & supabase/policies.sql in Supabase SQL Editor.
-- ============================================================================

-- 1) profiles.level, full_name, email, age (synced hero identity & level)
do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_name = 'profiles' and column_name = 'level'
  ) then
    alter table profiles add column level integer not null default 1;
  end if;
  if not exists (
    select 1 from information_schema.columns
    where table_name = 'profiles' and column_name = 'full_name'
  ) then
    alter table profiles add column full_name text;
  end if;
  if not exists (
    select 1 from information_schema.columns
    where table_name = 'profiles' and column_name = 'email'
  ) then
    alter table profiles add column email text;
  end if;
  if not exists (
    select 1 from information_schema.columns
    where table_name = 'profiles' and column_name = 'age'
  ) then
    alter table profiles add column age integer;
  end if;
end
$$;

-- 2) quests.subtasks
do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_name = 'quests' and column_name = 'subtasks'
  ) then
    alter table quests add column subtasks jsonb not null default '[]'::jsonb;
  end if;
end
$$;

-- 3) redemptions
create table if not exists redemptions (
  id text primary key,
  profile_id uuid not null references profiles(id) on delete cascade,
  reward_id text not null,
  title text not null,
  reward_type text not null default 'playtime'
    check (reward_type in ('playtime', 'real_world')),
  cost_coins integer not null default 0,
  playtime_mins integer,
  created_at timestamptz not null default now()
);

-- 4) reward_requests
create table if not exists reward_requests (
  id text primary key,
  profile_id uuid not null references profiles(id) on delete cascade,
  title text not null,
  cost_coins integer not null default 20,
  reward_type text not null default 'real_world'
    check (reward_type in ('playtime', 'real_world')),
  playtime_mins integer,
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);

-- 5) daily_checkins
create table if not exists daily_checkins (
  profile_id uuid not null references profiles(id) on delete cascade,
  checkin_date date not null,
  xp_awarded integer not null default 15,
  created_at timestamptz not null default now(),
  primary key (profile_id, checkin_date)
);

-- 6) parents
create table if not exists parents (
  id text primary key,
  name text not null,
  email text,
  provider text not null default 'local',
  parent_pin text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 7) parent_child_links
create table if not exists parent_child_links (
  parent_id text not null,
  child_id text not null,
  parent_name text not null default 'Parent',
  child_nickname text not null default 'Hero',
  child_level integer not null default 1,
  child_coins integer not null default 0,
  child_streak_days integer not null default 0,
  paired_at timestamptz not null default now(),
  primary key (parent_id, child_id)
);

-- 8) story_maps (per-child Story Board maps, chapters, study notes & boss progress)
create table if not exists story_maps (
  profile_id uuid primary key references profiles(id) on delete cascade,
  data jsonb not null default '{"maps":[]}'::jsonb,
  updated_at timestamptz not null default now()
);

-- ============================================================================
-- Row Level Security Policies (matching supabase/policies.sql)
-- ============================================================================

alter table redemptions        enable row level security;
alter table reward_requests    enable row level security;
alter table daily_checkins     enable row level security;
alter table parents            enable row level security;
alter table parent_child_links enable row level security;
alter table story_maps         enable row level security;

-- redemptions
drop policy if exists "redemptions_anon_select" on redemptions;
drop policy if exists "redemptions_anon_insert" on redemptions;
drop policy if exists "redemptions_anon_update" on redemptions;
drop policy if exists "redemptions_anon_delete" on redemptions;
create policy "redemptions_anon_select" on redemptions for select to anon, authenticated using (true);
create policy "redemptions_anon_insert" on redemptions for insert to anon, authenticated with check (true);
create policy "redemptions_anon_update" on redemptions for update to anon, authenticated using (true) with check (true);
create policy "redemptions_anon_delete" on redemptions for delete to anon, authenticated using (true);

-- reward_requests
drop policy if exists "reward_requests_anon_select" on reward_requests;
drop policy if exists "reward_requests_anon_insert" on reward_requests;
drop policy if exists "reward_requests_anon_update" on reward_requests;
drop policy if exists "reward_requests_anon_delete" on reward_requests;
create policy "reward_requests_anon_select" on reward_requests for select to anon, authenticated using (true);
create policy "reward_requests_anon_insert" on reward_requests for insert to anon, authenticated with check (true);
create policy "reward_requests_anon_update" on reward_requests for update to anon, authenticated using (true) with check (true);
create policy "reward_requests_anon_delete" on reward_requests for delete to anon, authenticated using (true);

-- daily_checkins
drop policy if exists "daily_checkins_anon_select" on daily_checkins;
drop policy if exists "daily_checkins_anon_insert" on daily_checkins;
drop policy if exists "daily_checkins_anon_update" on daily_checkins;
drop policy if exists "daily_checkins_anon_delete" on daily_checkins;
create policy "daily_checkins_anon_select" on daily_checkins for select to anon, authenticated using (true);
create policy "daily_checkins_anon_insert" on daily_checkins for insert to anon, authenticated with check (true);
create policy "daily_checkins_anon_update" on daily_checkins for update to anon, authenticated using (true) with check (true);
create policy "daily_checkins_anon_delete" on daily_checkins for delete to anon, authenticated using (true);

-- parents
drop policy if exists "parents_anon_select" on parents;
drop policy if exists "parents_anon_insert" on parents;
drop policy if exists "parents_anon_update" on parents;
drop policy if exists "parents_anon_delete" on parents;
create policy "parents_anon_select" on parents for select to anon, authenticated using (true);
create policy "parents_anon_insert" on parents for insert to anon, authenticated with check (true);
create policy "parents_anon_update" on parents for update to anon, authenticated using (true) with check (true);
create policy "parents_anon_delete" on parents for delete to anon, authenticated using (true);

-- parent_child_links
drop policy if exists "parent_child_links_anon_select" on parent_child_links;
drop policy if exists "parent_child_links_anon_insert" on parent_child_links;
drop policy if exists "parent_child_links_anon_update" on parent_child_links;
drop policy if exists "parent_child_links_anon_delete" on parent_child_links;
create policy "parent_child_links_anon_select" on parent_child_links for select to anon, authenticated using (true);
create policy "parent_child_links_anon_insert" on parent_child_links for insert to anon, authenticated with check (true);
create policy "parent_child_links_anon_update" on parent_child_links for update to anon, authenticated using (true) with check (true);
create policy "parent_child_links_anon_delete" on parent_child_links for delete to anon, authenticated using (true);

-- story_maps
drop policy if exists "story_maps_anon_select" on story_maps;
drop policy if exists "story_maps_anon_insert" on story_maps;
drop policy if exists "story_maps_anon_update" on story_maps;
drop policy if exists "story_maps_anon_delete" on story_maps;
create policy "story_maps_anon_select" on story_maps for select to anon, authenticated using (true);
create policy "story_maps_anon_insert" on story_maps for insert to anon, authenticated with check (true);
create policy "story_maps_anon_update" on story_maps for update to anon, authenticated using (true) with check (true);
create policy "story_maps_anon_delete" on story_maps for delete to anon, authenticated using (true);


-- ============================================================================
-- 9) game_usage_daily — the child's phone uploads today's native game usage so a
--    guardian on another phone can see real gaming time per child.
-- ============================================================================
create table if not exists game_usage_daily (
  profile_id uuid not null references profiles(id) on delete cascade,
  usage_date date not null default current_date,
  total_minutes integer not null default 0,
  logs jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (profile_id, usage_date)
);

alter table game_usage_daily enable row level security;

drop policy if exists "game_usage_daily_anon_select" on game_usage_daily;
drop policy if exists "game_usage_daily_anon_insert" on game_usage_daily;
drop policy if exists "game_usage_daily_anon_update" on game_usage_daily;
drop policy if exists "game_usage_daily_anon_delete" on game_usage_daily;
create policy "game_usage_daily_anon_select" on game_usage_daily for select to anon, authenticated using (true);
create policy "game_usage_daily_anon_insert" on game_usage_daily for insert to anon, authenticated with check (true);
create policy "game_usage_daily_anon_update" on game_usage_daily for update to anon, authenticated using (true) with check (true);
create policy "game_usage_daily_anon_delete" on game_usage_daily for delete to anon, authenticated using (true);


-- ============================================================================
-- 10) play_policy — guardian-set rules for when a child may play games
--     (play hours window, check-in requirement, lock on/off). The child's phone
--     pulls it and the on-device game guard enforces it.
-- ============================================================================
create table if not exists play_policy (
  profile_id uuid primary key references profiles(id) on delete cascade,
  lock_enabled boolean not null default true,
  window_enabled boolean not null default false,
  start_min integer not null default 960,   -- minutes after midnight (16:00)
  end_min integer not null default 1260,    -- minutes after midnight (21:00)
  require_checkin boolean not null default false,
  updated_at timestamptz not null default now()
);

alter table play_policy enable row level security;

drop policy if exists "play_policy_anon_select" on play_policy;
drop policy if exists "play_policy_anon_insert" on play_policy;
drop policy if exists "play_policy_anon_update" on play_policy;
drop policy if exists "play_policy_anon_delete" on play_policy;
create policy "play_policy_anon_select" on play_policy for select to anon, authenticated using (true);
create policy "play_policy_anon_insert" on play_policy for insert to anon, authenticated with check (true);
create policy "play_policy_anon_update" on play_policy for update to anon, authenticated using (true) with check (true);
create policy "play_policy_anon_delete" on play_policy for delete to anon, authenticated using (true);
