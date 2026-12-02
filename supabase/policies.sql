-- ============================================================================
-- MainQuest — RLS & Storage policies (idempotent, safe to re-run)
--
-- HACKATHON DEMO MODE: the app runs on the anon key with no auth users, so
-- every policy below grants the `anon` role full access. Before any real
-- production release, replace these with user-scoped policies keyed on
-- auth.uid() -> profiles.id.
--
-- Run AFTER supabase/schema.sql in the Supabase SQL Editor.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Row Level Security on all 6 tables
-- ----------------------------------------------------------------------------

alter table profiles        enable row level security;
alter table quests          enable row level security;
alter table npc_chapters    enable row level security;
alter table playtime_logs   enable row level security;
alter table reward_rules    enable row level security;
alter table expert_articles enable row level security;

-- Helper macro applied per table: drop-then-create so re-running is safe.
-- (Supabase has no "create policy if not exists".)

-- profiles
drop policy if exists "profiles_anon_select" on profiles;
drop policy if exists "profiles_anon_insert" on profiles;
drop policy if exists "profiles_anon_update" on profiles;
drop policy if exists "profiles_anon_delete" on profiles;
create policy "profiles_anon_select" on profiles   for select to anon, authenticated using (true);
create policy "profiles_anon_insert" on profiles   for insert to anon, authenticated with check (true);
create policy "profiles_anon_update" on profiles   for update to anon, authenticated using (true) with check (true);
create policy "profiles_anon_delete" on profiles   for delete to anon, authenticated using (true);

-- quests
drop policy if exists "quests_anon_select" on quests;
drop policy if exists "quests_anon_insert" on quests;
drop policy if exists "quests_anon_update" on quests;
drop policy if exists "quests_anon_delete" on quests;
create policy "quests_anon_select" on quests        for select to anon, authenticated using (true);
create policy "quests_anon_insert" on quests        for insert to anon, authenticated with check (true);
create policy "quests_anon_update" on quests        for update to anon, authenticated using (true) with check (true);
create policy "quests_anon_delete" on quests        for delete to anon, authenticated using (true);

-- npc_chapters
drop policy if exists "npc_chapters_anon_select" on npc_chapters;
drop policy if exists "npc_chapters_anon_insert" on npc_chapters;
drop policy if exists "npc_chapters_anon_update" on npc_chapters;
drop policy if exists "npc_chapters_anon_delete" on npc_chapters;
create policy "npc_chapters_anon_select" on npc_chapters for select to anon, authenticated using (true);
create policy "npc_chapters_anon_insert" on npc_chapters for insert to anon, authenticated with check (true);
create policy "npc_chapters_anon_update" on npc_chapters for update to anon, authenticated using (true) with check (true);
create policy "npc_chapters_anon_delete" on npc_chapters for delete to anon, authenticated using (true);

-- playtime_logs
drop policy if exists "playtime_logs_anon_select" on playtime_logs;
drop policy if exists "playtime_logs_anon_insert" on playtime_logs;
drop policy if exists "playtime_logs_anon_update" on playtime_logs;
drop policy if exists "playtime_logs_anon_delete" on playtime_logs;
create policy "playtime_logs_anon_select" on playtime_logs  for select to anon, authenticated using (true);
create policy "playtime_logs_anon_insert" on playtime_logs  for insert to anon, authenticated with check (true);
create policy "playtime_logs_anon_update" on playtime_logs  for update to anon, authenticated using (true) with check (true);
create policy "playtime_logs_anon_delete" on playtime_logs  for delete to anon, authenticated using (true);

-- reward_rules
drop policy if exists "reward_rules_anon_select" on reward_rules;
drop policy if exists "reward_rules_anon_insert" on reward_rules;
drop policy if exists "reward_rules_anon_update" on reward_rules;
drop policy if exists "reward_rules_anon_delete" on reward_rules;
create policy "reward_rules_anon_select" on reward_rules   for select to anon, authenticated using (true);
create policy "reward_rules_anon_insert" on reward_rules   for insert to anon, authenticated with check (true);
create policy "reward_rules_anon_update" on reward_rules   for update to anon, authenticated using (true) with check (true);
create policy "reward_rules_anon_delete" on reward_rules   for delete to anon, authenticated using (true);

-- expert_articles
drop policy if exists "expert_articles_anon_select" on expert_articles;
drop policy if exists "expert_articles_anon_insert" on expert_articles;
drop policy if exists "expert_articles_anon_update" on expert_articles;
drop policy if exists "expert_articles_anon_delete" on expert_articles;
create policy "expert_articles_anon_select" on expert_articles for select to anon, authenticated using (true);
create policy "expert_articles_anon_insert" on expert_articles for insert to anon, authenticated with check (true);
create policy "expert_articles_anon_update" on expert_articles for update to anon, authenticated using (true) with check (true);
create policy "expert_articles_anon_delete" on expert_articles for delete to anon, authenticated using (true);

-- ----------------------------------------------------------------------------
-- 2. Storage: homework-proofs bucket (public read + anon upload)
--    Polices live on storage.objects filtered by bucket_id.
--    Note: the anon/authenticated roles need explicit table privileges on
--    storage.objects for the policies to be usable; SQL editor runs as the
--    postgres owner, which is allowed to grant these.
-- ----------------------------------------------------------------------------

insert into storage.buckets (id, name, public)
values ('homework-proofs', 'homework-proofs', true)
on conflict (id) do update set public = true;

grant select, insert, update, delete on table storage.objects to anon, authenticated;
grant select, insert, update, delete on table storage.buckets to anon, authenticated;

drop policy if exists "homework_proofs_public_read" on storage.objects;
drop policy if exists "homework_proofs_anon_insert" on storage.objects;
drop policy if exists "homework_proofs_anon_update" on storage.objects;
create policy "homework_proofs_public_read"  on storage.objects for select to anon, authenticated using (bucket_id = 'homework-proofs');
create policy "homework_proofs_anon_insert"  on storage.objects for insert to anon, authenticated with check (bucket_id = 'homework-proofs');
create policy "homework_proofs_anon_update"  on storage.objects for update to anon, authenticated using (bucket_id = 'homework-proofs') with check (bucket_id = 'homework-proofs');
