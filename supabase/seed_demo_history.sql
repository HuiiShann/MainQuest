-- ============================================================================
-- MainQuest — demo history seed (OPTIONAL, idempotent, safe to re-run)
--
-- Inserts 14 days of realistic quests + playtime_logs for the seeded
-- "Little Bro" profile so the weekly/monthly Parent Dashboard charts show
-- rich data immediately, and ensures at least 5 curated expert articles.
--
-- Run AFTER supabase/schema.sql (and optionally policies.sql).
-- Quests dated in the past are only inserted when missing, so live app
-- data is never duplicated.
-- ============================================================================

do $$
declare
  v_profile_id constant uuid := '00000000-0000-0000-0000-000000000001';
  v_day date;
  v_offset integer;
  v_quests integer;
  v_verified integer;
  v_playtime integer;
  v_overtime boolean;
  v_title text;
  v_subject text;
  v_coins integer;
  v_mins integer;
  v_status text;
begin
  -- ------------------------------------------------------------------
  -- 14 days of quests (oldest first). ~3 quests/day, mostly verified.
  -- ------------------------------------------------------------------
  for v_offset in reverse 13..0 loop
    v_day := current_date - v_offset;

    -- Deterministic per-day pattern: 3, 2, 4, 3, 2, 3, 4 ... quests
    v_quests := 2 + ((13 - v_offset) % 3);

    -- Weekends trend slightly worse (kids game more, homework less).
    v_verified := case
      when extract(isodow from v_day) >= 6 then greatest(1, v_quests - 2)
      else v_quests - ((13 - v_offset) % 4 = 0 and v_quests > 1)::int
    end;

    for i in 1..v_quests loop
      v_title := (array[
        'Math worksheet page ' || (10 + v_offset + i),
        'English essay draft (para ' || i || ')',
        'Science vocab list ' || (v_offset + i),
        'Reading log chapter ' || (v_offset + i)
      ])[1 + ((v_offset + i) % 4)];

      v_subject := (array['Math', 'English', 'Science', 'General'])[1 + ((v_offset + i) % 4)];
      v_coins := 10 + ((v_offset * 3 + i * 7) % 4) * 5;
      v_mins := 5 + ((v_offset * 5 + i * 3) % 4) * 5;
      v_status := case when i <= v_verified then 'verified'
                       when i = v_verified + 1 and (v_offset % 5 = 2) then 'rejected'
                       else 'pending' end;

      insert into quests (profile_id, title, subject, xp_coins, reward_mins, status, created_at, due_date)
      values (v_profile_id, v_title, v_subject, v_coins, v_mins, v_status, v_day::timestamptz + interval '16 hour', v_day + 1)
      on conflict do nothing; -- id is generated, so re-runs can only add;
      -- guard below keeps the dataset at one row per (day, title).
    end loop;
  end loop;

  -- De-duplicate re-runs: keep the earliest row per (profile, title, day).
  delete from quests q
   where q.profile_id = v_profile_id
     and q.created_at::date >= current_date - 13
     and exists (
       select 1 from quests q2
        where q2.profile_id = q.profile_id
          and q2.title = q.title
          and q2.created_at::date = q.created_at::date
          and q2.ctid < q.ctid
     );

  -- ------------------------------------------------------------------
  -- 14 days of playtime_logs. ~40-75 min/day, 3 overtime days.
  -- ------------------------------------------------------------------
  for v_offset in reverse 13..0 loop
    v_day := current_date - v_offset;
    v_playtime := 40 + ((v_offset * 11 + 7) % 36); -- 40..75
    v_overtime := (v_offset in (2, 6, 11));         -- 3 overtime days

    if v_overtime then
      v_playtime := v_playtime + 25; -- burst past the limit on overtime days
    end if;

    insert into playtime_logs (profile_id, app_package, app_name, minutes_used, is_overtime, logged_date, created_at)
    values
      (v_profile_id, 'com.supercell.clashofclans', 'Clash of Clans',
       round(v_playtime * 0.6), v_overtime, v_day, v_day::timestamptz + interval '19 hour'),
      (v_profile_id, 'com.mojang.minecraftpe', 'Minecraft',
       v_playtime - round(v_playtime * 0.6), v_overtime, v_day, v_day::timestamptz + interval '20 hour')
    on conflict do nothing;
  end loop;

  -- De-duplicate re-runs: keep the earliest log per (profile, app, day).
  delete from playtime_logs pl
   where pl.profile_id = v_profile_id
     and pl.logged_date >= current_date - 13
     and exists (
       select 1 from playtime_logs pl2
        where pl2.profile_id = pl.profile_id
          and pl2.app_package = pl.app_package
          and pl2.logged_date = pl.logged_date
          and pl2.ctid < pl.ctid
     );

  -- ------------------------------------------------------------------
  -- Ensure at least 5 curated expert articles (3 come from schema.sql).
  -- (expert_articles has no unique constraint, so guard with NOT EXISTS.)
  -- ------------------------------------------------------------------
  insert into expert_articles (title, category, summary, source_org, read_time_mins)
  select * from (values
    (
      'Sleep, Screens, and the School Performance Link',
      'Health Research',
      'Nighttime gaming shifts melatonin release and shortens deep sleep, which directly hits next-day attention and memory consolidation in school-age children. Research recommends a hard "screens off" cutoff at least one hour before bedtime and no gaming devices in bedrooms. Families who moved gaming earlier in the evening reported better morning mood and measurably improved homework focus within two weeks.',
      'National Sleep Foundation',
      5
    ),
    (
      'Why Earned Playtime Motivates Better Than Allowances of Time',
      'Behavioral Science',
      'Self-Determination Theory research shows children internalize self-control when limits feel autonomous, fair, and tied to their own effort. Systems where game minutes are earned through completed responsibilities outperform fixed daily allowances in both compliance and honesty — children are less likely to hide usage when the rules are transparent and the rewards are theirs to win.',
      'American Academy of Pediatrics (AAP)',
      6
    )
  ) as seed(title, category, summary, source_org, read_time_mins)
  where not exists (select 1 from expert_articles ea where ea.title = seed.title);
end;
$$;
