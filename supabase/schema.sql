-- mainQuest-app Supabase schema
-- Youth anti-gaming-addiction MVP: profiles, quests, NPC chapters,
-- playtime logs, reward rules, expert articles.

create extension if not exists "uuid-ossp";

-- ============ profiles ============
create table if not exists profiles (
  id uuid primary key default uuid_generate_v4(),
  child_name text not null default 'Little Bro',
  parent_pin text not null default '1234',
  coins integer not null default 0,
  unlocked_playtime_mins integer not null default 0,
  streak_days integer not null default 0,
  daily_game_limit_mins integer not null default 60,
  active_theme text not null default 'pixel_dark',
  avatar_gender text not null default 'boy' check (avatar_gender in ('boy', 'girl')),
  equipped_outfit text not null default 'default',
  unlocked_outfits text[] not null default array['default'],
  xp_bonus integer not null default 0,
  created_at timestamptz not null default now()
);

-- ============ quests ============
create table if not exists quests (
  id uuid primary key default uuid_generate_v4(),
  profile_id uuid not null references profiles(id) on delete cascade,
  title text not null,
  subject text not null default 'General',
  xp_coins integer not null default 10,
  reward_mins integer not null default 5,
  status text not null default 'pending'
    check (status in ('pending', 'verified', 'rejected')),
  proof_image_url text,
  ai_feedback text,
  due_date date,
  created_at timestamptz not null default now()
);

-- ============ npc_chapters ============
create table if not exists npc_chapters (
  id uuid primary key default uuid_generate_v4(),
  profile_id uuid not null references profiles(id) on delete cascade,
  subject text not null check (subject in ('Math', 'English')),
  chapter_title text not null,
  npc_name text not null,
  npc_intro text not null,
  questions jsonb not null default '[]'::jsonb,
  cleared boolean not null default false,
  reward_coins integer not null default 20,
  created_at timestamptz not null default now()
);

-- ============ playtime_logs ============
create table if not exists playtime_logs (
  id uuid primary key default uuid_generate_v4(),
  profile_id uuid not null references profiles(id) on delete cascade,
  app_package text not null,
  app_name text not null,
  minutes_used integer not null default 0,
  is_overtime boolean not null default false,
  logged_date date not null default current_date,
  created_at timestamptz not null default now()
);

-- ============ reward_rules ============
create table if not exists reward_rules (
  id uuid primary key default uuid_generate_v4(),
  profile_id uuid not null references profiles(id) on delete cascade,
  title text not null,
  cost_coins integer not null default 20,
  reward_type text not null default 'playtime'
    check (reward_type in ('playtime', 'real_world')),
  playtime_mins integer,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- ============ expert_articles ============
create table if not exists expert_articles (
  id uuid primary key default uuid_generate_v4(),
  title text not null,
  category text not null default 'Research',
  summary text not null,
  source_org text not null,
  read_time_mins integer not null default 5
);

-- ============================================================
-- SEED DATA
-- ============================================================

insert into profiles (id, child_name, parent_pin, coins, unlocked_playtime_mins, streak_days, daily_game_limit_mins)
values ('00000000-0000-0000-0000-000000000001', 'Little Bro', '1234', 60, 30, 5, 60)
on conflict (id) do nothing;

insert into reward_rules (profile_id, title, cost_coins, reward_type, playtime_mins)
values
  ('00000000-0000-0000-0000-000000000001', '30 Extra Minutes of Weekend Gaming', 40, 'playtime', 30),
  ('00000000-0000-0000-0000-000000000001', 'Movie Night with the Family', 80, 'real_world', null),
  ('00000000-0000-0000-0000-000000000001', 'Choose Friday Dinner Menu', 25, 'real_world', null)
on conflict do nothing;

insert into expert_articles (title, category, summary, source_org, read_time_mins)
values
  (
    'Gaming Disorder Recognized by the World Health Organization',
    'Clinical Research',
    'In 2019 the WHO officially added "gaming disorder" to the International Classification of Diseases (ICD-11). It is defined by impaired control over gaming, increasing priority given to gaming over daily activities, and continuation despite negative consequences for at least 12 months. The framework emphasizes that only a small minority of players are affected, and structured family routines plus clear screen-time boundaries are first-line prevention.',
    'World Health Organization (WHO)',
    6
  ),
  (
    'Reward Systems Beat Pure Restriction for Healthier Screen Habits',
    'Behavioral Science',
    'Studies on parental mediation show that "active mediation" — co-playing, discussing content, and tying game time to completed responsibilities — produces better self-regulation in children than outright bans. Earned playtime converts gaming from a point of conflict into a motivational reward, reducing covert overuse and family arguments.',
    'Journal of Children and Media',
    5
  ),
  (
    'Practical Family Guide: Signs of Problematic Gaming and What To Do',
    'Parent Guide',
    'Warning signs include dropping grades, sleep loss, irritability when not gaming, and hiding play sessions. Recommended responses: set consistent daily limits agreed with the child, keep devices out of bedrooms at night, offer compelling offline alternatives (sports, clubs), and use structured reward contracts. Professional help is advised when gaming consistently displaces school, sleep, and friendships for months.',
    'Common Sense Media',
    7
  )
on conflict do nothing;
