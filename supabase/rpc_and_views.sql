-- ============================================================================
-- MainQuest — RPCs & analytics (idempotent, safe to re-run)
--
-- Run AFTER supabase/policies.sql in the Supabase SQL Editor.
-- All functions run with SECURITY DEFINER so the anon-key client can call
-- them even though the underlying tables have RLS enabled.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- sync_playtime_usage(p_profile_id, p_app_package, p_duration_mins)
--
-- Atomic playtime accounting: inserts/accumulates a playtime_logs row for
-- today, deducts the profile's unlocked_game_mins balance, flags overtime
-- when the balance hits zero, and returns the resulting state so the client
-- can trigger its lock overlay.
-- ----------------------------------------------------------------------------

create or replace function sync_playtime_usage(
  p_profile_id uuid,
  p_app_package text,
  p_duration_mins integer,
  p_app_name text default null
)
returns table (remaining_game_mins integer, is_overtime boolean, should_lock boolean)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_remaining integer;
  v_overtime boolean;
  v_row_id uuid;
  v_name text := coalesce(p_app_name, p_app_package);
begin
  -- Deduct from the profile's unlocked balance (never below zero).
  update profiles
     set unlocked_playtime_mins = greatest(0, unlocked_playtime_mins - greatest(0, p_duration_mins))
   where id = p_profile_id
  returning unlocked_playtime_mins into v_remaining;

  if not found then
    raise exception 'profile % not found', p_profile_id;
  end if;

  v_overtime := (v_remaining <= 0);

  -- Accumulate into today's log row for this app, or create it.
  -- (Column references are alias-qualified because the output-parameter
  -- name is_overtime would otherwise be ambiguous in PL/pgSQL.)
  update playtime_logs pl
     set minutes_used = pl.minutes_used + greatest(0, p_duration_mins),
         is_overtime = (pl.is_overtime or v_overtime)
   where pl.profile_id = p_profile_id
     and pl.app_package = p_app_package
     and pl.logged_date = current_date
  returning pl.id into v_row_id;

  if v_row_id is null then
    insert into playtime_logs (profile_id, app_package, app_name, minutes_used, is_overtime, logged_date)
    values (p_profile_id, p_app_package, v_name, greatest(0, p_duration_mins), v_overtime, current_date);
  end if;

  return query select v_remaining, v_overtime, v_overtime;
end;
$$;

-- ----------------------------------------------------------------------------
-- verify_parent_pin(p_profile_id, p_pin)
-- Safe PIN check: constant-ish comparison, returns a boolean, never the PIN.
-- ----------------------------------------------------------------------------

create or replace function verify_parent_pin(
  p_profile_id uuid,
  p_pin text
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ok boolean;
begin
  select (parent_pin = p_pin) into v_ok from profiles where id = p_profile_id;
  return coalesce(v_ok, false);
end;
$$;

-- ----------------------------------------------------------------------------
-- upsert_reward_rule(...) — reward rule update flow persisted in Supabase.
-- Creates a new rule, or updates cost/minutes/active when p_rule_id matches.
-- ----------------------------------------------------------------------------

create or replace function upsert_reward_rule(
  p_profile_id uuid,
  p_title text,
  p_cost_coins integer,
  p_reward_type text default 'playtime',
  p_playtime_mins integer default null,
  p_is_active boolean default true,
  p_rule_id uuid default null
)
returns reward_rules
language plpgsql
security definer
set search_path = public
as $$
declare
  v_rule reward_rules;
begin
  if p_rule_id is not null then
    update reward_rules
       set title = p_title,
           cost_coins = p_cost_coins,
           reward_type = p_reward_type,
           playtime_mins = p_playtime_mins,
           is_active = p_is_active
     where id = p_rule_id and profile_id = p_profile_id
     returning * into v_rule;
    if v_rule.id is null then
      raise exception 'reward rule % not found for profile %', p_rule_id, p_profile_id;
    end if;
    return v_rule;
  end if;

  insert into reward_rules (profile_id, title, cost_coins, reward_type, playtime_mins, is_active)
  values (p_profile_id, p_title, p_cost_coins, p_reward_type, p_playtime_mins, p_is_active)
  returning * into v_rule;
  return v_rule;
end;
$$;

-- ----------------------------------------------------------------------------
-- Analytics: daily quest completion + playtime per profile.
-- View kept as a plain (non-materialized) view so it is always current.
-- ----------------------------------------------------------------------------

create or replace view parent_analytics_daily as
select
  q.profile_id,
  q.created_at::date as day,
  count(*) filter (where q.status = 'verified') as quests_verified,
  count(*) filter (where q.status = 'rejected') as quests_rejected,
  count(*) as quests_total
from quests q
group by q.profile_id, q.created_at::date;

-- ----------------------------------------------------------------------------
-- get_parent_analytics(p_profile_id, p_days)
--
-- 7-day (weekly) / 30-day (monthly) summary for the Parent Dashboard.
-- Returns one row per day: quest completion counts/rate, playtime minutes,
-- and overtime alert count. Days with no activity are zero-filled up to
-- today so chart axes stay stable.
-- ----------------------------------------------------------------------------

create or replace function get_parent_analytics(
  p_profile_id uuid,
  p_days integer default 7
)
returns table (
  day date,
  quests_total integer,
  quests_verified integer,
  completion_rate numeric,
  playtime_mins integer,
  overtime_alerts integer
)
language sql
security definer
set search_path = public
as $$
  with days as (
    select generate_series(
      current_date - (greatest(1, least(p_days, 90)) - 1),
      current_date,
      interval '1 day'
    )::date as day
  ),
  quest_stats as (
    select
      created_at::date as day,
      count(*) as quests_total,
      count(*) filter (where status = 'verified') as quests_verified
    from quests
    where profile_id = p_profile_id
      and created_at::date >= current_date - (greatest(1, least(p_days, 90)) - 1)
    group by created_at::date
  ),
  playtime_stats as (
    select
      logged_date as day,
      sum(minutes_used) as playtime_mins,
      count(*) filter (where is_overtime) as overtime_alerts
    from playtime_logs
    where profile_id = p_profile_id
      and logged_date >= current_date - (greatest(1, least(p_days, 90)) - 1)
    group by logged_date
  )
  select
    d.day,
    coalesce(qs.quests_total, 0),
    coalesce(qs.quests_verified, 0),
    case when coalesce(qs.quests_total, 0) = 0 then 0
         else round(qs.quests_verified::numeric / qs.quests_total, 4) end,
    coalesce(ps.playtime_mins, 0),
    coalesce(ps.overtime_alerts, 0)
  from days d
  left join quest_stats qs on qs.day = d.day
  left join playtime_stats ps on ps.day = d.day
  order by d.day;
$$;

grant execute on function sync_playtime_usage(uuid, text, integer, text) to anon, authenticated;
grant execute on function verify_parent_pin(uuid, text) to anon, authenticated;
grant execute on function upsert_reward_rule(uuid, text, integer, text, integer, boolean, uuid) to anon, authenticated;
grant execute on function get_parent_analytics(uuid, integer) to anon, authenticated;
