/**
 * storageService — unified data layer.
 * Persists everything in AsyncStorage so the app works 100% offline,
 * and mirrors writes to Supabase when EXPO_PUBLIC_SUPABASE_URL and
 * EXPO_PUBLIC_SUPABASE_ANON_KEY are configured. Reads prefer local
 * state for instant loads; Supabase is a background sync target.
 */

import 'react-native-url-polyfill/auto';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { File } from 'expo-file-system';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { createClient, Session, SupabaseClient } from '@supabase/supabase-js';
import {
  AppData,
  ExpertArticle,
  NpcChapter,
  Profile,
  Quest,
  Redemption,
  RewardRequest,
  RewardRule,
  RewardType,
  UserRole,
} from '../types/database';
import { EXPERT_ARTICLES } from '../data/expertResearch';
import {
  DEFAULT_SKIN_ID,
  DEFAULT_UNLOCKED_SKINS,
  findSkin,
  sanitizeEquippedSkin,
  sanitizeUnlockedSkins,
} from '../constants/avatarSkins';
import { DEMO_HERO_ID, DEMO_PARENT_ID, DEMO_HERO_NAME, DEMO_PARENT_NAME, demoScopedKey, isDemoActive, setDemoActive, setProfileScope } from './demoMode';
import { buildDemoAppData as buildLegacyDemoAppData } from './demoData';
import { CHECKIN_XP, LEVEL_UP_COIN_REWARD, cleanQuestTitle, getLevel, totalXpFromQuests } from './questRules';
import { APP_VARIANT, IS_DEMO_MODE, scopedKey } from '../config/appVariant';
import {
  buildDemoAppData,
  buildDemoExtraChildRecords,
} from '../data/demoSeedData';

/** Older/AI-generated quests may carry "[QUEST 1]"-style noise: strip it once at the data layer so every screen agrees. */
function withCleanTitles(quests: Quest[] | undefined): Quest[] {
  return (quests ?? []).map((q) => {
    const title = cleanQuestTitle(q.title);
    return title && title !== q.title ? { ...q, title } : q;
  });
}

WebBrowser.maybeCompleteAuthSession();

const STORAGE_KEY = scopedKey('mainquest_app_data_v1');
const ACTIVE_CHILD_PROFILE_ID_KEY = scopedKey('mainquest_active_child_profile_id_v1');
const LAST_REMEMBERED_USER_KEY = scopedKey('mainquest_last_remembered_user_v1');
const PENDING_OAUTH_ROLE_KEY = scopedKey('mainquest_pending_oauth_role_v1');
export const DEMO_PROFILE_ID = '00000000-0000-0000-0000-000000000001';

/** Active child profile UUID on this device (Gmail-derived when signed in with Gmail, else DEMO_PROFILE_ID). */
let activeProfileId: string | null = null;

function storageKeyForProfile(profileId: string): string {
  return profileId === DEMO_PROFILE_ID ? STORAGE_KEY : `${STORAGE_KEY}:${profileId}`;
}

/**
 * Deterministic RFC-4122 UUID derived from a child's normalized Gmail address.
 * Same Gmail on ANY device (iOS, Android, Web) produces the exact same UUID;
 * two different Gmails always produce two completely different UUIDs.
 */
export function profileIdForEmail(email: string): string {
  const norm = email.trim().toLowerCase();
  const h = (seed: number): number => {
    let x = seed >>> 0;
    for (let i = 0; i < norm.length; i++) {
      x ^= norm.charCodeAt(i);
      x = Math.imul(x, 16777619) >>> 0;
    }
    x ^= x >>> 16;
    x = Math.imul(x, 0x85ebca6b) >>> 0;
    x ^= x >>> 13;
    return x >>> 0;
  };
  const p1 = h(0x811c9dc5).toString(16).padStart(8, '0');
  const p2 = h(0x9e3779b9).toString(16).padStart(8, '0');
  const p3 = h(0x243f6a88).toString(16).padStart(8, '0');
  const p4 = h(0xb7e15162).toString(16).padStart(8, '0');
  // Set version 5 nibble & RFC-4122 variant bits (8..b).
  const seg3 = `5${p2.slice(5, 8)}`;
  const variantNibble = ((parseInt(p3[0], 16) & 0x3) | 0x8).toString(16);
  const seg4 = `${variantNibble}${p3.slice(1, 4)}`;
  return `${p1}-${p2.slice(0, 4)}-${seg3}-${seg4}-${p3.slice(4, 8)}${p4}`;
}

/** Deterministic Parent/Guardian account ID derived from their Gmail across all devices. */
export function parentIdForEmail(email: string): string {
  return `parent-${profileIdForEmail(`parent:${email.trim().toLowerCase()}`)}`;
}

const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL || '';
const SUPABASE_ANON_KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || '';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Isolates Supabase's own `sb-*-auth-token` session between `demo` and `clean` in Expo Go. */
const scopedAuthStorage = {
  getItem: (key: string) => AsyncStorage.getItem(scopedKey(key)),
  setItem: (key: string, value: string) => AsyncStorage.setItem(scopedKey(key), value),
  removeItem: (key: string) => AsyncStorage.removeItem(scopedKey(key)),
};

function initSupabase(): SupabaseClient | null {
  if (SUPABASE_URL && SUPABASE_ANON_KEY) {
    try {
      return createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
        auth: {
          storage: scopedAuthStorage,
          autoRefreshToken: true,
          persistSession: true,
          detectSessionInUrl: Platform.OS === 'web',
        },
      });
    } catch (err) {
      console.warn(`[supabase:init] client creation failed: ${describeError(err)}`);
      return null;
    }
  }
  return null;
}

const realSupabase = initSupabase();
/** Switched to null while the sample demo runs so nothing is ever sent to the cloud. */
let supabase: SupabaseClient | null = realSupabase;

export function isSupabaseConfigured(): boolean {
  return supabase !== null;
}

/** Shared client for sibling services (analytics etc.). Null when offline mode. */
export function getSupabaseClient(): SupabaseClient | null {
  return supabase;
}

function describeError(error: unknown): string {
  if (error && typeof error === 'object' && 'message' in error && typeof (error as { message?: unknown }).message === 'string') {
    const e = error as { message: string; code?: string; details?: string; hint?: string };
    return [e.code, e.message, e.details, e.hint].filter(Boolean).join(' | ');
  }
  return String(error);
}

/**
 * Surface Supabase failures instead of swallowing them. supabase-js v2 does
 * NOT throw on 4xx/RLS denials — it returns { error } — so every call site
 * must check `.error` and route it here.
 */
export function logSupabaseError(scope: string, error: unknown): void {
  console.warn(`[supabase:${scope}] ${describeError(error)}`);
}

/** UUID v4 (Math.random-based; collision risk is negligible for this app). */
function uid(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}

/** Local calendar day (YYYY-MM-DD) — game usage resets at the phone's local midnight. */
export function localDayISO(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function defaultProfile(): Profile {
  return {
    id: IS_DEMO_MODE ? DEMO_PROFILE_ID : uid(),
    child_name: IS_DEMO_MODE ? 'tan' : 'Hero',
    parent_pin: IS_DEMO_MODE ? '1234' : '',
    coins: IS_DEMO_MODE ? 5000 : 0,
    unlocked_playtime_mins: IS_DEMO_MODE ? 45 : 0,
    streak_days: IS_DEMO_MODE ? 5 : 0,
    daily_game_limit_mins: 60,
    active_theme: 'pixel_dark',
    xp_bonus: IS_DEMO_MODE ? 120 : 0,
    avatar_gender: 'boy',
    equipped_outfit: DEFAULT_SKIN_ID,
    unlocked_outfits: DEFAULT_UNLOCKED_SKINS.slice(),
    created_at: new Date().toISOString(),
  };
}

/**
 * Avatar-skin fields are newer than most persisted snapshots (local and
 * cloud) — backfill defaults so code downstream can rely on them without
 * null checks, without breaking pre-migration data.
 */
function normalizeProfileAvatarFields(profile: Profile): Profile {
  const unlocked = sanitizeUnlockedSkins(profile.unlocked_outfits);
  return {
    ...profile,
    // Older snapshots predate the check-in XP bonus — default to 0.
    xp_bonus: Number.isFinite(profile.xp_bonus) ? Math.max(0, Math.floor(profile.xp_bonus)) : 0,
    avatar_gender: profile.avatar_gender === 'girl' ? 'girl' : 'boy',
    unlocked_outfits: unlocked,
    equipped_outfit: sanitizeEquippedSkin(profile.equipped_outfit, unlocked),
  };
}

function defaultArticles(): ExpertArticle[] {
  return EXPERT_ARTICLES.map((a) => ({ ...a }));
}

function mergeCuratedArticles(existing: ExpertArticle[]): ExpertArticle[] {
  const curatedById = new Map(EXPERT_ARTICLES.map((a) => [a.id, a]));
  const merged = EXPERT_ARTICLES.map((a) => ({ ...a }));
  for (const item of existing) {
    if (!curatedById.has(item.id)) {
      merged.push(item);
    }
  }
  return merged;
}

function defaultData(): AppData {
  if (IS_DEMO_MODE) {
    return buildDemoAppData(defaultArticles());
  }
  return {
    profile: defaultProfile(),
    quests: [],
    chapters: [],
    rewards: [],
    articles: defaultArticles(),
    redemptions: [],
    rewardRequests: [],
  };
}

/** Strip local-only Quest fields (`pending_proofs`, `verified_at`) before upserting to Supabase. */
function toCloudQuestRow(q: Quest): Omit<Quest, 'pending_proofs' | 'verified_at'> {
  const { pending_proofs: _p, verified_at: _v, ...row } = q;
  return { ...row, subtasks: q.subtasks ?? [] };
}

function toLegacyCloudQuestRow(q: Quest): Omit<Quest, 'subtasks' | 'pending_proofs' | 'verified_at'> {
  const { subtasks: _s, pending_proofs: _p, verified_at: _v, ...row } = q;
  return row;
}

function toLegacyProfileRow(p: Profile): Omit<Profile, 'full_name' | 'email' | 'age'> {
  const { full_name: _fn, email: _em, age: _ag, ...row } = p;
  return row;
}

/**
 * Fire-and-forget Supabase mirror; never blocks or throws. Short-circuited in
 * `demo` mode so reviewer actions stay inside the isolated local sandbox.
 */
async function mirrorToSupabase(data: AppData): Promise<void> {
  if (!supabase || IS_DEMO_MODE) return;
  try {
    const computedLevel = getLevel(totalXpFromQuests(data.quests, data.profile.xp_bonus)).level;
    const { error: profileError } = await supabase
      .from('profiles')
      .upsert({ ...data.profile, level: computedLevel });
    if (profileError) {
      // Fallback if migration_complete_sync.sql (`profiles.level/full_name/email/age`) hasn't been run yet.
      const { error: legacyProfileError } = await supabase
        .from('profiles')
        .upsert(toLegacyProfileRow(data.profile));
      if (legacyProfileError) logSupabaseError('mirror:profiles', legacyProfileError);
    }

    if (data.quests.length) {
      const { error } = await supabase.from('quests').upsert(data.quests.map(toCloudQuestRow));
      if (error) {
        const { error: legacyQuestError } = await supabase
          .from('quests')
          .upsert(data.quests.map(toLegacyCloudQuestRow));
        if (legacyQuestError) {
          logSupabaseError('mirror:quests', legacyQuestError);
        } else {
          await clearUnsyncedQuestIds(data.quests.map((q) => q.id));
        }
      } else {
        await clearUnsyncedQuestIds(data.quests.map((q) => q.id));
      }
    }
    if (data.chapters.length) {
      const { error } = await supabase.from('npc_chapters').upsert(data.chapters);
      if (error) logSupabaseError('mirror:npc_chapters', error);
    }
    if (data.rewards.length) {
      const { error } = await supabase.from('reward_rules').upsert(data.rewards);
      if (error) logSupabaseError('mirror:reward_rules', error);
    }
    if ((data.redemptions ?? []).length) {
      const { error } = await supabase.from('redemptions').upsert(data.redemptions);
      if (error) logSupabaseError('mirror:redemptions', error);
    }
    if ((data.rewardRequests ?? []).length) {
      const { error } = await supabase.from('reward_requests').upsert(data.rewardRequests ?? []);
      if (error) logSupabaseError('mirror:reward_requests', error);
    }
    const { error: articlesError } = await supabase.from('expert_articles').upsert(data.articles);
    if (articlesError) logSupabaseError('mirror:expert_articles', articlesError);
  } catch (err) {
    // Offline or misconfigured Supabase — local storage remains source of truth.
    logSupabaseError('mirror', err);
  }
}

// ---------------------------------------------------------------------------
// Change notifications — lets always-visible UI (the header resource bar)
// update when any screen changes coins, minutes or streak.
// ---------------------------------------------------------------------------

const appDataListeners = new Set<() => void>();

/** Run `listener` after every local data write or cloud sync. Returns an unsubscribe function. */
export function subscribeAppData(listener: () => void): () => void {
  appDataListeners.add(listener);
  return () => {
    appDataListeners.delete(listener);
  };
}

function notifyAppDataChanged(): void {
  for (const listener of appDataListeners) {
    try {
      listener();
    } catch (err) {
      console.warn('[storage] listener failed', err);
    }
  }
}

/** Write local storage only — no cloud mirror. */
async function persistLocal(data: AppData): Promise<void> {
  cache = data;
  await AsyncStorage.setItem(storageKeyForProfile(data.profile.id), JSON.stringify(data));
  notifyAppDataChanged();
}

/** Write local storage and mirror the full state to Supabase (fire-and-forget). */
async function persist(data: AppData): Promise<void> {
  await persistLocal(data);
  mirrorToSupabase(data);
}

let cache: AppData | null = null;

/**
 * Coin / profile mutations are read-modify-write on one shared snapshot, so two
 * quick taps (double-tap redeem, check-in while a quest verifies) could both read
 * the same balance and lose an update. Chain them so each sees the previous result.
 */
let writeChain: Promise<unknown> = Promise.resolve();
function serializeWrites<T>(task: () => Promise<T>): Promise<T> {
  const run = writeChain.then(task, task);
  writeChain = run.catch(() => undefined);
  return run;
}

/** True when the string is a valid UUID (safe to upsert into Supabase pk columns). */
function isUuid(value: string): boolean {
  return UUID_RE.test(value);
}

const DELETED_QUEST_IDS_KEY = scopedKey('mainquest_deleted_quest_ids_v1');
const UNSYNCED_QUEST_IDS_KEY = scopedKey('mainquest_unsynced_quest_ids_v1');

async function loadDeletedQuestIds(): Promise<Set<string>> {
  try {
    const raw = await AsyncStorage.getItem(DELETED_QUEST_IDS_KEY);
    if (!raw) return new Set();
    const list = JSON.parse(raw) as unknown;
    return new Set(Array.isArray(list) ? list.filter((x): x is string => typeof x === 'string') : []);
  } catch {
    return new Set();
  }
}

async function markQuestDeletedLocally(questId: string): Promise<void> {
  try {
    const set = await loadDeletedQuestIds();
    set.add(questId);
    await AsyncStorage.setItem(DELETED_QUEST_IDS_KEY, JSON.stringify(Array.from(set)));
  } catch {
    // storage unavailable
  }
}

async function loadUnsyncedQuestIds(): Promise<Set<string>> {
  try {
    const raw = await AsyncStorage.getItem(UNSYNCED_QUEST_IDS_KEY);
    if (!raw) return new Set();
    const list = JSON.parse(raw) as unknown;
    return new Set(Array.isArray(list) ? list.filter((x): x is string => typeof x === 'string') : []);
  } catch {
    return new Set();
  }
}

async function markQuestsUnsynced(questIds: string[]): Promise<void> {
  if (questIds.length === 0) return;
  try {
    const set = await loadUnsyncedQuestIds();
    for (const id of questIds) set.add(id);
    await AsyncStorage.setItem(UNSYNCED_QUEST_IDS_KEY, JSON.stringify(Array.from(set)));
  } catch {
    // storage unavailable
  }
}

async function clearUnsyncedQuestIds(questIds: string[]): Promise<void> {
  if (questIds.length === 0) return;
  try {
    const set = await loadUnsyncedQuestIds();
    let changed = false;
    for (const id of questIds) {
      if (set.delete(id)) changed = true;
    }
    if (changed) {
      await AsyncStorage.setItem(UNSYNCED_QUEST_IDS_KEY, JSON.stringify(Array.from(set)));
    }
  } catch {
    // storage unavailable
  }
}

/**
 * Authoritative Child → Supabase quest reconciliation.
 * Prunes any stale/previously-deleted cloud quest rows that no longer exist on
 * the Child's device AND upserts the Child's exact current quest list so Parent
 * devices immediately converge to the same count and statuses (including older
 * quests deleted before this fix).
 */
export async function reconcileChildQuestsToSupabase(): Promise<void> {
  if (!supabase) return;
  try {
    const data = await loadAppData();
    const deletedIds = await loadDeletedQuestIds();
    // Never wipe cloud quests from an unseeded device with zero local history.
    if (data.quests.length === 0 && deletedIds.size === 0) return;

    const { data: cloudRows, error: fetchError } = await supabase
      .from('quests')
      .select('id')
      .eq('profile_id', data.profile.id);
    if (fetchError) {
      logSupabaseError('reconcile:select', fetchError);
      return;
    }

    const localIds = new Set(data.quests.map((q) => q.id));
    const staleCloudIds = ((cloudRows ?? []) as { id: string }[])
      .map((r) => r.id)
      .filter((id) => isUuid(id) && !localIds.has(id));

    if (staleCloudIds.length > 0) {
      const { error: delError } = await supabase.from('quests').delete().in('id', staleCloudIds);
      if (delError) logSupabaseError('reconcile:delete', delError);
    }

    if (data.quests.length > 0) {
      const { error: profileErr } = await supabase.from('profiles').upsert(data.profile);
      if (profileErr) {
        const { error: legacyProfileErr } = await supabase
          .from('profiles')
          .upsert(toLegacyProfileRow(data.profile));
        if (legacyProfileErr) logSupabaseError('reconcile:profile', legacyProfileErr);
      }
      const { error: upsertError } = await supabase
        .from('quests')
        .upsert(data.quests.map(toCloudQuestRow));
      if (upsertError) {
        const { error: legacyErr } = await supabase
          .from('quests')
          .upsert(data.quests.map(toLegacyCloudQuestRow));
        if (legacyErr) logSupabaseError('reconcile:upsert', legacyErr);
        else await clearUnsyncedQuestIds(data.quests.map((q) => q.id));
      } else {
        await clearUnsyncedQuestIds(data.quests.map((q) => q.id));
      }
    }
  } catch (err) {
    logSupabaseError('reconcile', err);
  }
}

/**
 * Subscribe to real-time Supabase changes on the `quests` table for `profileId`.
 * Returns an unsubscribe function (safe no-op when Supabase is not configured).
 */
export function subscribeCloudQuests(profileId: string, onChange: () => void): () => void {
  if (!supabase || !profileId) return () => {};
  const client = supabase;
  const channel = client
    .channel(`quests-live-${profileId}-${Math.random().toString(36).slice(2, 7)}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'quests', filter: `profile_id=eq.${profileId}` },
      () => {
        onChange();
      },
    )
    .subscribe();
  return () => {
    void client.removeChannel(channel);
  };
}

/**
 * Pull fresh state from Supabase into the local cache. Returns the updated
 * AppData, or the existing cache when offline / cloud is empty / the call
 * fails (errors are logged, never thrown). Used by pull-to-refresh and Parent
 * Mode so Child-Mode creates, updates, and deletes show up immediately.
 *
 * Pass `{ readOnlyCloud: true }` from Parent Mode so cloud is strictly
 * authoritative and Parent NEVER revives or re-uploads quests that Child deleted.
 */
export async function syncFromSupabase(options?: { readOnlyCloud?: boolean }): Promise<AppData> {
  const data = await loadAppData();
  if (!supabase || IS_DEMO_MODE) return data;
  const readOnlyCloud = Boolean(options?.readOnlyCloud);
  try {
    const [
      { data: profile, error: profileError },
      { data: quests, error: questsError },
      { data: chapters, error: chaptersError },
      { data: rewards, error: rewardsError },
      { data: articles, error: articlesError },
      { data: redemptions },
      { data: rewardRequests },
    ] = await Promise.all([
      supabase.from('profiles').select('*').eq('id', data.profile.id).maybeSingle(),
      supabase.from('quests').select('*').eq('profile_id', data.profile.id),
      supabase.from('npc_chapters').select('*').eq('profile_id', data.profile.id),
      supabase.from('reward_rules').select('*').eq('profile_id', data.profile.id),
      supabase.from('expert_articles').select('*'),
      supabase.from('redemptions').select('*').eq('profile_id', data.profile.id),
      supabase.from('reward_requests').select('*').eq('profile_id', data.profile.id),
    ]);
    if (profileError) logSupabaseError('sync:profiles', profileError);
    if (questsError) logSupabaseError('sync:quests', questsError);
    if (chaptersError) logSupabaseError('sync:npc_chapters', chaptersError);
    if (rewardsError) logSupabaseError('sync:reward_rules', rewardsError);
    if (articlesError) logSupabaseError('sync:expert_articles', articlesError);

    if (profile) {
      const deletedIds = readOnlyCloud ? new Set<string>() : await loadDeletedQuestIds();
      const unsyncedIds = readOnlyCloud ? new Set<string>() : await loadUnsyncedQuestIds();

      // If this device previously deleted quests that are still lingering in cloud,
      // remove those zombie rows from Supabase now.
      const rawCloudQuests = (quests ?? []) as Quest[];
      if (!readOnlyCloud && deletedIds.size > 0) {
        const zombieIds = rawCloudQuests.map((q) => q.id).filter((id) => deletedIds.has(id));
        if (zombieIds.length > 0) {
          void supabase.from('quests').delete().in('id', zombieIds);
        }
      }

      const localQuestById = new Map(data.quests.map((q) => [q.id, q]));
      const cloudQuests = rawCloudQuests
        .filter((cq) => !deletedIds.has(cq.id))
        .map((cq) => {
          const local = localQuestById.get(cq.id);
          return {
            ...cq,
            verified_at: cq.verified_at ?? local?.verified_at,
            // Never let an empty cloud `[]` wipe non-empty local checkpoint subtasks.
            subtasks:
              Array.isArray(cq.subtasks) && cq.subtasks.length > 0
                ? cq.subtasks
                : local?.subtasks,
            pending_proofs: cq.pending_proofs ?? local?.pending_proofs,
          };
        });
      const cloudQuestIds = new Set(cloudQuests.map((q) => q.id));
      // Only keep local quests that were genuinely created offline and NOT yet
      // synced to cloud — NEVER revive quests that were deleted on another device!
      const localOnlyQuests = readOnlyCloud
        ? []
        : data.quests.filter(
            (q) => isUuid(q.id) && !cloudQuestIds.has(q.id) && unsyncedIds.has(q.id) && !deletedIds.has(q.id),
          );

      const cloudChapters = (chapters ?? []) as NpcChapter[];
      const cloudChapterIds = new Set(cloudChapters.map((c) => c.id));
      const localOnlyChapters = readOnlyCloud
        ? []
        : data.chapters.filter((c) => isUuid(c.id) && !cloudChapterIds.has(c.id));

      const cloudRewards = (rewards ?? []) as RewardRule[];
      const cloudRewardIds = new Set(cloudRewards.map((r) => r.id));
      const localOnlyRewards = readOnlyCloud
        ? []
        : data.rewards.filter((r) => isUuid(r.id) && !cloudRewardIds.has(r.id));

      const cloudRedemptions = (redemptions ?? []) as Redemption[];
      const cloudRedemptionIds = new Set(cloudRedemptions.map((r) => r.id));
      const localOnlyRedemptions = readOnlyCloud
        ? []
        : (data.redemptions ?? []).filter(
            (r) => r.profile_id === data.profile.id && !cloudRedemptionIds.has(r.id),
          );

      const cloudRequests = (rewardRequests ?? []) as RewardRequest[];
      const cloudRequestIds = new Set(cloudRequests.map((r) => r.id));
      const localOnlyRequests = readOnlyCloud
        ? []
        : (data.rewardRequests ?? []).filter(
            (r) => r.profile_id === data.profile.id && !cloudRequestIds.has(r.id),
          );

      cache = {
        profile: normalizeProfileAvatarFields(profile as Profile),
        quests: [...localOnlyQuests, ...cloudQuests],
        chapters: [...localOnlyChapters, ...cloudChapters],
        rewards: [...localOnlyRewards, ...cloudRewards],
        articles: mergeCuratedArticles((articles ?? data.articles) as ExpertArticle[]),
        redemptions: [...localOnlyRedemptions, ...cloudRedemptions],
        rewardRequests: [...localOnlyRequests, ...cloudRequests],
      };
      await AsyncStorage.setItem(storageKeyForProfile(cache.profile.id), JSON.stringify(cache));
      notifyAppDataChanged();
      // Only push genuinely unsynced local rows up to cloud (never push from read-only Parent sync).
      if (!readOnlyCloud && (localOnlyQuests.length > 0 || localOnlyChapters.length > 0 || localOnlyRewards.length > 0)) {
        void mirrorToSupabase(cache);
      }
    }
  } catch (err) {
    logSupabaseError('sync', err);
  }
  return cache ?? data;
}

/**
 * Switch the active child `AppData` on this device to the profile tied to
 * `email` (Gmail). Every distinct Gmail gets its own deterministic Supabase
 * `profiles.id` UUID and its own isolated local storage slot — so a second
 * child signing up with her own Gmail NEVER shares or wipes Child 1's data!
 */
/**
 * Activate the child profile belonging to `email` (Gmail).
 * Cloud-first: when Supabase is configured, ALWAYS pulls this Gmail's exact
 * profile, quests, rewards, reward requests, and redemptions straight from
 * Supabase so switching devices (iOS/Android/Web) or switching Gmails on the
 * same phone never leaks stale local data or overwrites saved nicknames.
 */
export async function activateChildProfileByEmail(
  email: string,
  nickname?: string,
  options?: { fullName?: string; age?: number; overwriteNickname?: boolean },
): Promise<AppData> {
  const norm = email.trim().toLowerCase();
  if (!norm) return loadAppData();

  const targetId = profileIdForEmail(norm);
  activeProfileId = targetId;
  setProfileScope(targetId);
  await AsyncStorage.setItem(ACTIVE_CHILD_PROFILE_ID_KEY, targetId);

  // Clear in-memory cache when switching profiles so Child A's state never leaks into Child B.
  if (cache && cache.profile.id !== targetId) {
    cache = null;
  }

  // 1) Cloud-first: always pull authoritative data for this Gmail from Supabase first.
  if (supabase && !IS_DEMO_MODE) {
    try {
      const [
        { data: profile, error: pErr },
        { data: quests, error: qErr },
        { data: chapters, error: cErr },
        { data: rewards, error: rErr },
        { data: articles, error: aErr },
        { data: redemptions },
        { data: rewardRequests },
      ] = await Promise.all([
        supabase.from('profiles').select('*').eq('id', targetId).maybeSingle(),
        supabase.from('quests').select('*').eq('profile_id', targetId),
        supabase.from('npc_chapters').select('*').eq('profile_id', targetId),
        supabase.from('reward_rules').select('*').eq('profile_id', targetId),
        supabase.from('expert_articles').select('*'),
        supabase.from('redemptions').select('*').eq('profile_id', targetId),
        supabase.from('reward_requests').select('*').eq('profile_id', targetId),
      ]);
      if (pErr) logSupabaseError('activateEmail:profile', pErr);
      if (qErr) logSupabaseError('activateEmail:quests', qErr);
      if (cErr) logSupabaseError('activateEmail:chapters', cErr);
      if (rErr) logSupabaseError('activateEmail:rewards', rErr);
      if (aErr) logSupabaseError('activateEmail:articles', aErr);

      if (profile) {
        const p = normalizeProfileAvatarFields(profile as Profile);
        const shouldUpdateNick = Boolean(options?.overwriteNickname && nickname?.trim() && nickname.trim() !== p.child_name);
        const resolvedProfile: Profile = {
          ...p,
          child_name: shouldUpdateNick ? nickname!.trim() : p.child_name,
          full_name: options?.fullName?.trim() || p.full_name || null,
          email: p.email || norm,
          age: options?.age ?? p.age ?? null,
        };

        // Preserve any offline-queued proof photos (`pending_proofs`), local checkpoints,
        // or offline-created unsynced quests belonging to THIS SAME Gmail profile so
        // reopening the app when Wi-Fi returns still auto-verifies queued offline proofs!
        let localSameProfileQuests: Quest[] = [];
        try {
          const rawLocal = await AsyncStorage.getItem(storageKeyForProfile(targetId));
          if (rawLocal) {
            const parsedLocal = JSON.parse(rawLocal) as Partial<AppData>;
            if (Array.isArray(parsedLocal.quests)) {
              localSameProfileQuests = parsedLocal.quests.filter((q) => q.profile_id === targetId);
            }
          }
        } catch {
          // ignore unreadable local snapshot
        }
        const unsyncedIds = await loadUnsyncedQuestIds();
        const deletedIds = await loadDeletedQuestIds();
        const localById = new Map(localSameProfileQuests.map((q) => [q.id, q]));
        const mergedCloudQuests = withCleanTitles((quests ?? []) as Quest[])
          .filter((cq) => !deletedIds.has(cq.id))
          .map((cq) => {
            const local = localById.get(cq.id);
            return {
              ...cq,
              verified_at: cq.verified_at ?? local?.verified_at,
              subtasks:
                Array.isArray(cq.subtasks) && cq.subtasks.length > 0
                  ? cq.subtasks
                  : local?.subtasks,
              pending_proofs: cq.pending_proofs ?? local?.pending_proofs,
            };
          });
        const cloudQuestIds = new Set(mergedCloudQuests.map((q) => q.id));
        const localUnsyncedQuests = localSameProfileQuests.filter(
          (q) => isUuid(q.id) && !cloudQuestIds.has(q.id) && unsyncedIds.has(q.id) && !deletedIds.has(q.id),
        );

        cache = {
          profile: resolvedProfile,
          quests: [...localUnsyncedQuests, ...mergedCloudQuests],
          chapters: (chapters ?? []) as NpcChapter[],
          rewards: (rewards ?? []) as RewardRule[],
          articles: mergeCuratedArticles((articles?.length ? articles : defaultArticles()) as ExpertArticle[]),
          redemptions: (redemptions ?? []) as Redemption[],
          rewardRequests: (rewardRequests ?? []) as RewardRequest[],
        };
        // Keep an offline snapshot for the currently signed-in Gmail (wiped on logout)
        // so reopening the app without Wi-Fi still shows all quests & Story notes.
        await persistLocal(cache);
        if (
          shouldUpdateNick ||
          localUnsyncedQuests.length > 0 ||
          (options?.fullName && !p.full_name) ||
          (options?.age && !p.age) ||
          !p.email
        ) {
          void mirrorToSupabase(cache);
        }
        return cache;
      }

      // Only create a brand-new profile when Supabase actually answered (no network error).
      // When offline (pErr is set), fall through to the active user's offline snapshot below.
      if (!pErr) {
        const freshName = nickname?.trim() || norm.split('@')[0] || 'Hero';
        const freshProfile: Profile = {
          ...defaultProfile(),
          id: targetId,
          child_name: freshName,
          full_name: options?.fullName?.trim() || null,
          email: norm,
          age: options?.age ?? null,
          coins: 0,
          unlocked_playtime_mins: 0,
          streak_days: 0,
          xp_bonus: 0,
          created_at: new Date().toISOString(),
        };
        const freshData: AppData = {
          ...defaultData(),
          profile: freshProfile,
          quests: [],
          chapters: [],
          rewards: defaultData().rewards.map((r) => ({ ...r, id: uid(), profile_id: targetId })),
          redemptions: [],
          rewardRequests: [],
        };
        cache = freshData;
        await persistLocal(freshData);
        await mirrorToSupabase(freshData);
        return freshData;
      }
    } catch (err) {
      logSupabaseError('activateEmail', err);
    }
  }

  // 2) Offline fallback only (when Supabase is unreachable): check profile-scoped local cache.
  try {
    const raw = await AsyncStorage.getItem(storageKeyForProfile(targetId));
    if (raw) {
      const parsed = JSON.parse(raw) as AppData;
      cache = {
        ...parsed,
        profile: normalizeProfileAvatarFields({
          ...parsed.profile,
          id: targetId,
          child_name: options?.overwriteNickname && nickname?.trim() ? nickname.trim() : parsed.profile.child_name,
        }),
        articles: mergeCuratedArticles(parsed.articles ?? []),
        redemptions: parsed.redemptions ?? [],
        rewardRequests: parsed.rewardRequests ?? [],
      };
      notifyAppDataChanged();
      return cache;
    }
  } catch {
    // fall through to clean offline profile
  }

  const freshName = nickname?.trim() || norm.split('@')[0] || 'Hero';
  const freshProfile: Profile = {
    ...defaultProfile(),
    id: targetId,
    child_name: freshName,
    full_name: options?.fullName?.trim() || null,
    email: norm,
    age: options?.age ?? null,
    coins: 0,
    unlocked_playtime_mins: 0,
    streak_days: 0,
    xp_bonus: 0,
    created_at: new Date().toISOString(),
  };
  const freshData: AppData = {
    ...defaultData(),
    profile: freshProfile,
    quests: [],
    chapters: [],
    rewards: defaultData().rewards.map((r) => ({ ...r, id: uid(), profile_id: targetId })),
    redemptions: [],
    rewardRequests: [],
  };
  cache = freshData;
  await persistLocal(freshData);
  return freshData;
}

/**
 * Wipe in-memory cache and local per-account storage on logout / account switch
 * so signing into another Gmail on the same phone starts 100% clean from Supabase
 * with zero leftover data from the previous Gmail account.
 */
export async function clearLocalUserDataOnLogout(): Promise<void> {
  cache = null;
  activeProfileId = null;
  setProfileScope(null);
  try {
    const allKeys = await AsyncStorage.getAllKeys();
    const toRemove = allKeys.filter(
      (k) =>
        k === ACTIVE_CHILD_PROFILE_ID_KEY ||
        k === STORAGE_KEY ||
        k.startsWith(`${STORAGE_KEY}:`) ||
        k === ACCOUNTS_REGISTRY_KEY ||
        k === ACCOUNT_IDS_KEY ||
        k === CHILD_DATA_KEY ||
        k === QR_LINKS_KEY ||
        k === DELETED_QUEST_IDS_KEY ||
        k === UNSYNCED_QUEST_IDS_KEY ||
        k.includes('mainquest_story_data_v1') ||
        k.includes('mainquest_story_updated_at_v1') ||
        k.includes('mainquest_daily_checkins_v1'),
    );
    if (toRemove.length > 0) {
      await AsyncStorage.multiRemove(toRemove);
    }
  } catch {
    // storage unavailable
  }
  notifyAppDataChanged();
}

/** Load app data: active Gmail profile's AsyncStorage first, Supabase seed as fallback, defaults last. */
export async function loadAppData(): Promise<AppData> {
  if (cache) return cache;
  if (!activeProfileId) {
    try {
      const savedId = await AsyncStorage.getItem(ACTIVE_CHILD_PROFILE_ID_KEY);
      activeProfileId = savedId && isUuid(savedId) ? savedId : DEMO_PROFILE_ID;
    } catch {
      activeProfileId = DEMO_PROFILE_ID;
    }
    setProfileScope(activeProfileId === DEMO_PROFILE_ID ? null : activeProfileId);
  }
  const targetId = activeProfileId;
  const key = storageKeyForProfile(targetId);
  try {
    const raw = await AsyncStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw) as AppData;
      cache = {
        ...parsed,
        profile: normalizeProfileAvatarFields(parsed.profile),
        quests: withCleanTitles(parsed.quests),
        articles: mergeCuratedArticles(parsed.articles ?? []),
        // Older snapshots predate the redemptions feature — default to [].
        redemptions: parsed.redemptions ?? [],
        rewardRequests: parsed.rewardRequests ?? [],
      };
      return cache;
    }
  } catch {
    // corrupted storage — rebuild below
  }
  cache = {
    ...defaultData(),
    profile: { ...defaultProfile(), id: targetId },
    rewards: defaultData().rewards.map((r) => ({ ...r, id: uid(), profile_id: targetId })),
  };
  await persist(cache);
  return cache;
}

// ---------------------------------------------------------------------------
// Profile
// ---------------------------------------------------------------------------

export async function updateProfile(patch: Partial<Profile>): Promise<Profile> {
  return serializeWrites(async () => {
  const data = await loadAppData();
  data.profile = { ...data.profile, ...patch };
  await persist(data);
  return data.profile;
  });
}

export async function awardCoinsAndMinutes(coins: number, minutes: number): Promise<Profile> {
  return serializeWrites(async () => {
  const data = await loadAppData();
  data.profile.coins += coins;
  data.profile.unlocked_playtime_mins += minutes;
  await persist(data);
  return data.profile;
  });
}

export async function spendCoins(coins: number): Promise<Profile> {
  return serializeWrites(async () => {
  const data = await loadAppData();
  data.profile.coins = Math.max(0, data.profile.coins - coins);
  await persist(data);
  return data.profile;
  });
}

// ---------------------------------------------------------------------------
// Daily check-in XP & level-up rewards
// ---------------------------------------------------------------------------

/**
 * Awards the daily check-in XP bonus and pays out the 50-coin reward for
 * every level gained by that bonus (single check, single write). Returns
 * the level before/after plus the coins granted so the caller can show a
 * retro level-up celebration.
 */
export async function awardCheckInXp(): Promise<{
  profile: Profile;
  levelsGained: number;
  coinsAwarded: number;
}> {
  return serializeWrites(async () => {
    const data = await loadAppData();
    const before = getLevel(totalXpFromQuests(data.quests, data.profile.xp_bonus));
    const after = getLevel(totalXpFromQuests(data.quests, data.profile.xp_bonus + CHECKIN_XP));
    const levelsGained = Math.max(0, after.level - before.level);
    const coinsAwarded = levelsGained * LEVEL_UP_COIN_REWARD;
    data.profile.xp_bonus += CHECKIN_XP;
    if (coinsAwarded > 0) data.profile.coins += coinsAwarded;
    await persist(data);
    return { profile: data.profile, levelsGained, coinsAwarded };
  });
}

// ---------------------------------------------------------------------------
// Avatar skins (see src/constants/avatarSkins.ts for the catalog)
// ---------------------------------------------------------------------------

/** Switch hero gender — equipped skin stays valid (skins are per-gender files). */
export async function setAvatarGender(gender: 'boy' | 'girl'): Promise<Profile> {
  return serializeWrites(async () => {
  const data = await loadAppData();
  data.profile.avatar_gender = gender === 'girl' ? 'girl' : 'boy';
  await persist(data);
  return data.profile;
  });
}

/**
 * Equip an already-unlocked skin (free — no coins deducted). Unknown or
 * still-locked ids are rejected with an error message instead of throwing.
 */
export async function equipAvatarSkin(skinId: string): Promise<{ ok: true; profile: Profile } | { ok: false; error: string }> {
  return serializeWrites(async () => {
  const skin = findSkin(skinId);
  if (!skin) return { ok: false, error: 'Unknown outfit.' };
  const data = await loadAppData();
  if (!data.profile.unlocked_outfits.includes(skin.id)) {
    return { ok: false, error: 'This outfit is still locked — unlock it first!' };
  }
  data.profile.equipped_outfit = skin.id;
  await persist(data);
  return { ok: true, profile: data.profile };
  });
}

/**
 * Unlock a coin-locked skin and equip it immediately. Insufficient coins
 * return an error message (the caller shows the coin requirement); success
 * deducts the price once — re-unlocks are free no-ops.
 */
export async function unlockAvatarSkin(skinId: string): Promise<{ ok: true; profile: Profile } | { ok: false; error: string }> {
  return serializeWrites(async () => {
  const skin = findSkin(skinId);
  if (!skin) return { ok: false, error: 'Unknown outfit.' };
  const data = await loadAppData();
  if (data.profile.unlocked_outfits.includes(skin.id)) {
    // Already owned — just equip.
    data.profile.equipped_outfit = skin.id;
    await persist(data);
    return { ok: true, profile: data.profile };
  }
  if (skin.price <= 0) {
    data.profile.unlocked_outfits = [...data.profile.unlocked_outfits, skin.id];
    data.profile.equipped_outfit = skin.id;
    await persist(data);
    return { ok: true, profile: data.profile };
  }
  if (data.profile.coins < skin.price) {
    const missing = skin.price - data.profile.coins;
    return { ok: false, error: `Need ${missing} more coins! Complete quests to earn coins.` };
  }
  data.profile.coins -= skin.price;
  data.profile.unlocked_outfits = [...data.profile.unlocked_outfits, skin.id];
  data.profile.equipped_outfit = skin.id;
  await persist(data);
  return { ok: true, profile: data.profile };
  });
}

/**
 * Redeem a reward: spends the coins, grants playtime minutes when the rule
 * is a playtime reward, and records the redemption so parents can see what
 * was claimed. Returns an error message instead of throwing when the coins
 * are insufficient.
 */
export async function redeemReward(rule: RewardRule): Promise<{ ok: true; profile: Profile } | { ok: false; error: string }> {
  return serializeWrites(async () => {
  const data = await loadAppData();
  if (data.profile.coins < rule.cost_coins) {
    return { ok: false, error: `You need ${rule.cost_coins - data.profile.coins} more coins. Defeat more quests first!` };
  }
  data.profile.coins -= rule.cost_coins;
  if (rule.reward_type === 'playtime' && rule.playtime_mins && rule.playtime_mins > 0) {
    data.profile.unlocked_playtime_mins += rule.playtime_mins;
  }
  const redemption: Redemption = {
    id: uid(),
    profile_id: data.profile.id,
    reward_id: rule.id,
    title: rule.title,
    reward_type: rule.reward_type,
    cost_coins: rule.cost_coins,
    playtime_mins: rule.reward_type === 'playtime' ? rule.playtime_mins : null,
    created_at: new Date().toISOString(),
  };
  data.redemptions = [redemption, ...(data.redemptions ?? [])];
  await persist(data);
  return { ok: true, profile: data.profile };
  });
}

// ---------------------------------------------------------------------------
// Quests
// ---------------------------------------------------------------------------

export async function addQuests(quests: Omit<Quest, 'id' | 'profile_id' | 'status' | 'proof_image_url' | 'ai_feedback' | 'created_at'>[]): Promise<Quest[]> {
  const data = await loadAppData();
  const created: Quest[] = quests.map((q) => ({
    ...q,
    // Clamp rewards to the same range the AI prompt promises (10–25 coins,
    // 5–20 minutes) so a hallucinating model can't mint huge rewards.
    xp_coins: Math.min(25, Math.max(10, Math.round(q.xp_coins))),
    reward_mins: Math.min(20, Math.max(5, Math.round(q.reward_mins))),
    id: uid(),
    profile_id: data.profile.id,
    status: 'pending',
    proof_image_url: null,
    ai_feedback: null,
    created_at: new Date().toISOString(),
  }));
  data.quests = [...created, ...data.quests];
  await markQuestsUnsynced(created.map((q) => q.id));
  await persistLocal(data);
  if (supabase && !IS_DEMO_MODE) {
    try {
      const { error } = await supabase.from('quests').upsert(created.map(toCloudQuestRow));
      if (error) {
        const { error: legacyErr } = await supabase
          .from('quests')
          .upsert(created.map(toLegacyCloudQuestRow));
        if (legacyErr) logSupabaseError('quest:insert', legacyErr);
        else await clearUnsyncedQuestIds(created.map((q) => q.id));
      } else {
        await clearUnsyncedQuestIds(created.map((q) => q.id));
      }
    } catch (err) {
      logSupabaseError('quest:insert', err);
    }
  }
  return created;
}

export async function updateQuest(questId: string, patch: Partial<Quest>): Promise<void> {
  const data = await loadAppData();
  let updatedRow: Quest | null = null;
  data.quests = data.quests.map((q) => {
    if (q.id !== questId) return q;
    const verifiedAt =
      patch.status === 'verified'
        ? patch.verified_at ?? q.verified_at ?? new Date().toISOString()
        : patch.verified_at !== undefined
          ? patch.verified_at
          : q.verified_at;
    updatedRow = {
      ...q,
      ...patch,
      ...(verifiedAt !== undefined ? { verified_at: verifiedAt } : {}),
    };
    return updatedRow;
  });
  await markQuestsUnsynced([questId]);
  await persistLocal(data);
  if (supabase && !IS_DEMO_MODE && updatedRow && isUuid(questId)) {
    try {
      const { error } = await supabase.from('quests').upsert(toCloudQuestRow(updatedRow));
      if (error) {
        const { error: legacyErr } = await supabase
          .from('quests')
          .upsert(toLegacyCloudQuestRow(updatedRow));
        if (legacyErr) logSupabaseError('quest:update', legacyErr);
        else await clearUnsyncedQuestIds([questId]);
      } else {
        await clearUnsyncedQuestIds([questId]);
      }
    } catch (err) {
      logSupabaseError('quest:update', err);
    }
  }
}

/** Remove a quest entirely (mirrors the delete to Supabase & per-child snapshots). */
export async function deleteQuest(questId: string): Promise<void> {
  const data = await loadAppData();
  data.quests = data.quests.filter((q) => q.id !== questId);
  await clearUnsyncedQuestIds([questId]);
  await markQuestDeletedLocally(questId);
  await persistLocal(data);

  // Also strip the deleted quest from any cached per-child snapshot records.
  try {
    const map = await loadChildDataMap();
    let changed = false;
    for (const key of Object.keys(map)) {
      const nextQuests = map[key].quests.filter((q) => q.id !== questId);
      if (nextQuests.length !== map[key].quests.length) {
        map[key] = { ...map[key], quests: nextQuests, updatedAt: new Date().toISOString() };
        changed = true;
      }
    }
    if (changed) await saveChildDataMap(map);
  } catch {
    // non-fatal
  }

  if (supabase && !IS_DEMO_MODE && isUuid(questId)) {
    try {
      const { error } = await supabase.from('quests').delete().eq('id', questId);
      if (error) logSupabaseError('quest:delete', error);
    } catch (err) {
      logSupabaseError('quest:delete', err);
    }
  }
}

/**
 * Remove all legacy `verified` quests that have no proof photo (`proof_image_url`
 * is null or blank) from local storage, per-child snapshots, AND Supabase.
 * Keeps Story maps, coins, and all verified quests with proof photos intact.
 */
export async function deleteVerifiedQuestsWithoutProof(): Promise<number> {
  const data = await loadAppData();
  const toRemove = data.quests.filter(
    (q) => q.status === 'verified' && (!q.proof_image_url || !q.proof_image_url.trim()),
  );
  if (toRemove.length === 0) return 0;

  const removeIds = new Set(toRemove.map((q) => q.id));
  const removeIdList = Array.from(removeIds);
  data.quests = data.quests.filter((q) => !removeIds.has(q.id));

  await clearUnsyncedQuestIds(removeIdList);
  for (const id of removeIdList) {
    await markQuestDeletedLocally(id);
  }
  await persistLocal(data);

  // Strip removed quests from cached per-child snapshot records as well.
  try {
    const map = await loadChildDataMap();
    let changed = false;
    for (const key of Object.keys(map)) {
      const nextQuests = map[key].quests.filter((q) => !removeIds.has(q.id));
      if (nextQuests.length !== map[key].quests.length) {
        map[key] = { ...map[key], quests: nextQuests, updatedAt: new Date().toISOString() };
        changed = true;
      }
    }
    if (changed) await saveChildDataMap(map);
  } catch {
    // non-fatal
  }

  if (supabase) {
    try {
      const uuidList = removeIdList.filter((id) => isUuid(id));
      if (uuidList.length > 0) {
        const { error } = await supabase.from('quests').delete().in('id', uuidList);
        if (error) logSupabaseError('quest:bulkDeleteNoProof', error);
      }
      // Also clean any lingering photo-less verified rows for this profile in cloud.
      const { error: nullErr } = await supabase
        .from('quests')
        .delete()
        .eq('profile_id', data.profile.id)
        .eq('status', 'verified')
        .is('proof_image_url', null);
      if (nullErr) logSupabaseError('quest:bulkDeleteCloudNull', nullErr);
    } catch (err) {
      logSupabaseError('quest:bulkDeleteNoProof', err);
    }
  }

  return toRemove.length;
}

export async function getQuests(): Promise<Quest[]> {
  const data = await loadAppData();
  return data.quests;
}

// ---------------------------------------------------------------------------
// NPC Chapters
// ---------------------------------------------------------------------------

export async function addChapter(chapter: Omit<NpcChapter, 'id' | 'profile_id' | 'cleared' | 'created_at'>): Promise<NpcChapter> {
  const data = await loadAppData();
  const created: NpcChapter = {
    ...chapter,
    id: uid(),
    profile_id: data.profile.id,
    cleared: false,
    created_at: new Date().toISOString(),
  };
  data.chapters = [created, ...data.chapters];
  await persist(data);
  return created;
}

export async function markChapterCleared(chapterId: string, coins: number): Promise<void> {
  const data = await loadAppData();
  data.chapters = data.chapters.map((c) => (c.id === chapterId ? { ...c, cleared: true } : c));
  data.profile.coins += coins;
  await persist(data);
}

// ---------------------------------------------------------------------------
// Reward Rules
// ---------------------------------------------------------------------------

export async function addRewardRule(rule: Omit<RewardRule, 'id' | 'profile_id' | 'created_at'>): Promise<RewardRule> {
  const data = await loadAppData();
  const created: RewardRule = {
    ...rule,
    id: uid(),
    profile_id: data.profile.id,
    created_at: new Date().toISOString(),
  };
  data.rewards = [created, ...data.rewards];
  await persist(data);
  return created;
}

/**
 * Active reward rules, with exact duplicates (same title, cost, type and
 * bonus minutes) collapsed to one. Seeding locally and in the cloud can leave the
 * same default rule twice under different ids.
 */
export function activeRewardRules(rules: RewardRule[]): RewardRule[] {
  const seen = new Set<string>();
  return rules.filter((r) => {
    if (!r.is_active) return false;
    const key = `${r.title.trim().toLowerCase()}|${r.cost_coins}|${r.reward_type}|${r.playtime_mins ?? 0}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export async function getRewardRules(): Promise<RewardRule[]> {
  const data = await loadAppData();
  return activeRewardRules(data.rewards);
}

/** Update fields (e.g. coin cost) on an existing reward rule. */
export async function updateRewardRule(
  ruleId: string,
  patch: { cost_coins?: number; title?: string },
): Promise<void> {
  const data = await loadAppData();
  data.rewards = data.rewards.map((r) => (r.id === ruleId ? { ...r, ...patch } : r));
  await persistLocal(data);
  if (supabase && !IS_DEMO_MODE) {
    const { error } = await supabase.from('reward_rules').update(patch).eq('id', ruleId);
    if (error) logSupabaseError('update:reward_rules', error);
  }
}

/** Deactivate (soft-delete) a custom reward rule so it no longer appears in the store. */
export async function deactivateRewardRule(ruleId: string): Promise<void> {
  const data = await loadAppData();
  data.rewards = data.rewards.map((r) => (r.id === ruleId ? { ...r, is_active: false } : r));
  await persistLocal(data);
  if (supabase && !IS_DEMO_MODE) {
    const { error } = await supabase.from('reward_rules').update({ is_active: false }).eq('id', ruleId);
    if (error) logSupabaseError('deactivate:reward_rules', error);
  }
}

/** Child submits a custom reward request for parent approval. */
export async function submitRewardRequest(input: {
  title: string;
  cost_coins: number;
  reward_type: RewardType;
  playtime_mins: number | null;
}): Promise<RewardRequest> {
  const data = await loadAppData();
  const created: RewardRequest = {
    id: uid(),
    profile_id: data.profile.id,
    title: input.title,
    cost_coins: input.cost_coins,
    reward_type: input.reward_type,
    playtime_mins: input.reward_type === 'playtime' ? input.playtime_mins : null,
    status: 'pending',
    created_at: new Date().toISOString(),
    reviewed_at: null,
  };
  data.rewardRequests = [created, ...(data.rewardRequests ?? [])];
  await persistLocal(data);
  if (supabase && !IS_DEMO_MODE) {
    try {
      const { error } = await supabase.from('reward_requests').upsert(created);
      if (error) logSupabaseError('reward_requests:insert', error);
    } catch (err) {
      logSupabaseError('reward_requests:insert', err);
    }
  }
  return created;
}

/** Parent approves or rejects a child's custom reward request; approved items become active RewardRules. */
export async function reviewRewardRequest(
  requestId: string,
  decision: 'approved' | 'rejected',
  overrideCoins?: number,
): Promise<RewardRequest | null> {
  const data = await loadAppData();
  const existing = (data.rewardRequests ?? []).find((r) => r.id === requestId);
  if (!existing) return null;

  const finalCoins =
    typeof overrideCoins === 'number' && !Number.isNaN(overrideCoins) && overrideCoins > 0
      ? Math.round(overrideCoins)
      : existing.cost_coins;

  const updated: RewardRequest = {
    ...existing,
    cost_coins: finalCoins,
    status: decision,
    reviewed_at: new Date().toISOString(),
  };
  data.rewardRequests = (data.rewardRequests ?? []).map((r) => (r.id === requestId ? updated : r));

  let createdRule: RewardRule | null = null;
  if (decision === 'approved') {
    createdRule = {
      id: uid(),
      profile_id: data.profile.id,
      title: existing.title,
      cost_coins: finalCoins,
      reward_type: existing.reward_type,
      playtime_mins: existing.reward_type === 'playtime' ? existing.playtime_mins : null,
      is_active: true,
      created_at: new Date().toISOString(),
    };
    data.rewards = [createdRule, ...data.rewards];
  }
  await persistLocal(data);
  if (supabase && !IS_DEMO_MODE) {
    try {
      const { error: reqErr } = await supabase.from('reward_requests').upsert(updated);
      if (reqErr) logSupabaseError('reward_requests:update', reqErr);
      if (createdRule) {
        const { error: ruleErr } = await supabase.from('reward_rules').upsert(createdRule);
        if (ruleErr) logSupabaseError('reward_rules:insert', ruleErr);
      }
    } catch (err) {
      logSupabaseError('reward_requests:review', err);
    }
  }
  return updated;
}

// ---------------------------------------------------------------------------
// Playtime logs (local-first, RPC-backed)
// ---------------------------------------------------------------------------

export interface PlaytimeUsageResult {
  remaining_game_mins: number;
  is_overtime: boolean;
  should_lock: boolean;
}

/**
 * Report spent game minutes through the sync_playtime_usage RPC: inserts into
 * playtime_logs, deducts unlocked_playtime_mins on the profile, and flags
 * overtime in one atomic call. Mirrors the deduction locally so the cache
 * stays consistent. Returns null when offline (caller keeps local behavior).
 */
export async function syncPlaytimeToBackend(
  appPackage: string,
  appName: string,
  durationMins: number,
): Promise<PlaytimeUsageResult | null> {
  if (durationMins <= 0) return null;
  const data = await loadAppData();

  if (!supabase || IS_DEMO_MODE) {
    // Offline / demo mode: the local deduction is authoritative.
    const prevRemaining = data.profile.unlocked_playtime_mins;
    const localRemaining = Math.max(0, prevRemaining - Math.round(durationMins));
    const localOvertime = localRemaining <= 0;
    data.profile.unlocked_playtime_mins = localRemaining;
    await persistLocal(data);
    return { remaining_game_mins: localRemaining, is_overtime: localOvertime, should_lock: localOvertime };
  }

  // Cloud mode: RPC FIRST. The server deducts atomically; we then adopt its
  // returned balance locally WITHOUT triggering mirrorToSupabase — mirroring
  // here would upsert the already-deducted profile and the RPC would have
  // deducted it again server-side (double deduction).
  try {
    const { data: result, error } = await supabase.rpc('sync_playtime_usage', {
      p_profile_id: data.profile.id,
      p_app_package: appPackage,
      p_app_name: appName,
      p_duration_mins: Math.round(durationMins),
    });
    if (error) {
      logSupabaseError('playtime', error);
      // RPC failed — fall back to a local-only deduction so the session
      // still counts offline. Server will reconcile on the next sync.
      const prevRemaining = data.profile.unlocked_playtime_mins;
      const localRemaining = Math.max(0, prevRemaining - Math.round(durationMins));
      data.profile.unlocked_playtime_mins = localRemaining;
      await persistLocal(data);
      return null;
    }
    const rpcResult = Array.isArray(result) ? result[0] : result;
    if (rpcResult && typeof rpcResult.remaining_game_mins === 'number') {
      // Adopt the server's authoritative balance — local write only.
      data.profile.unlocked_playtime_mins = rpcResult.remaining_game_mins;
      await persistLocal(data);
      return {
        remaining_game_mins: rpcResult.remaining_game_mins,
        is_overtime: Boolean(rpcResult.is_overtime),
        should_lock: Boolean(rpcResult.should_lock),
      };
    }
    return null;
  } catch (err) {
    logSupabaseError('playtime', err);
    // Network-level failure — same local-only fallback.
    const prevRemaining = data.profile.unlocked_playtime_mins;
    const localRemaining = Math.max(0, prevRemaining - Math.round(durationMins));
    data.profile.unlocked_playtime_mins = localRemaining;
    await persistLocal(data);
    return null;
  }
}

export interface CloudGameUsage {
  totalMinutes: number;
  logs: { app_package: string; app_name: string; minutes_used: number; is_overtime: boolean }[];
  /** ISO time the child's phone last reported (cloud reads only). */
  updatedAt?: string;
}

/**
 * Child phone: publish today's real (native) game usage so a guardian on another
 * phone can read it. Best-effort; silently skipped offline / in demo.
 */
export async function uploadGameUsageToCloud(usage: CloudGameUsage): Promise<void> {
  if (!supabase || IS_DEMO_MODE) return;
  try {
    const data = await loadAppData();
    if (!isUuid(data.profile.id)) return;
    const { error } = await supabase.from('game_usage_daily').upsert({
      profile_id: data.profile.id,
      usage_date: localDayISO(),
      total_minutes: Math.max(0, Math.round(usage.totalMinutes)),
      logs: usage.logs,
      updated_at: new Date().toISOString(),
    });
    if (error) logSupabaseError('gameUsage:upsert', error);
  } catch (err) {
    logSupabaseError('gameUsage:upsert', err);
  }
}

/** Guardian phone: read a child's uploaded game usage for today (null = nothing uploaded). */
export async function fetchGameUsageFromCloud(profileId: string): Promise<CloudGameUsage | null> {
  if (!supabase || IS_DEMO_MODE || !isUuid(profileId)) return null;
  try {
    const { data: row, error } = await supabase
      .from('game_usage_daily')
      .select('total_minutes, logs, updated_at')
      .eq('profile_id', profileId)
      .eq('usage_date', localDayISO())
      .maybeSingle();
    if (error || !row) return null;
    const r = row as { total_minutes: number; logs: CloudGameUsage['logs'] | null; updated_at?: string | null };
    return {
      totalMinutes: r.total_minutes ?? 0,
      logs: Array.isArray(r.logs) ? r.logs : [],
      updatedAt: r.updated_at ?? undefined,
    };
  } catch {
    return null;
  }
}

/**
 * Guardian summary "Top games": each game's minutes summed over the last
 * `days` days of uploads (follows the 7d / 30d toggle), most played first.
 * Empty when offline, in the demo, or nothing was uploaded.
 */
export async function fetchTopGamesForRange(
  profileId: string,
  days: number,
): Promise<{ app_name: string; minutes_used: number }[]> {
  if (!supabase || IS_DEMO_MODE || !isUuid(profileId)) return [];
  try {
    const since = new Date();
    since.setDate(since.getDate() - Math.max(1, days) + 1);
    const sinceISO = `${since.getFullYear()}-${String(since.getMonth() + 1).padStart(2, '0')}-${String(since.getDate()).padStart(2, '0')}`;
    const { data, error } = await supabase
      .from('game_usage_daily')
      .select('logs')
      .eq('profile_id', profileId)
      .gte('usage_date', sinceISO);
    if (error || !Array.isArray(data)) return [];
    const totals = new Map<string, { app_name: string; minutes_used: number }>();
    for (const row of data as { logs: CloudGameUsage['logs'] | null }[]) {
      for (const log of Array.isArray(row.logs) ? row.logs : []) {
        const key = log.app_package || log.app_name;
        const prev = totals.get(key);
        totals.set(key, {
          app_name: prev?.app_name ?? log.app_name,
          minutes_used: (prev?.minutes_used ?? 0) + Math.max(0, Number(log.minutes_used) || 0),
        });
      }
    }
    return Array.from(totals.values())
      .filter((g) => g.minutes_used > 0)
      .sort((a, b) => b.minutes_used - a.minutes_used);
  } catch {
    return [];
  }
}

/**
 * Real tracked game minutes per local day for the last `days` days (one row per
 * day uploaded by the child's phone). Empty when offline, in the demo, or unpaired.
 */
export async function fetchGameUsageHistory(
  profileId: string,
  days: number,
): Promise<{ day: string; minutes: number }[]> {
  if (!supabase || IS_DEMO_MODE || !isUuid(profileId)) return [];
  try {
    const since = new Date();
    since.setDate(since.getDate() - Math.max(1, days));
    const sinceISO = `${since.getFullYear()}-${String(since.getMonth() + 1).padStart(2, '0')}-${String(since.getDate()).padStart(2, '0')}`;
    const { data, error } = await supabase
      .from('game_usage_daily')
      .select('usage_date, total_minutes')
      .eq('profile_id', profileId)
      .gte('usage_date', sinceISO);
    if (error || !Array.isArray(data)) return [];
    return (data as { usage_date: string; total_minutes: number | null }[]).map((r) => ({
      day: String(r.usage_date).slice(0, 10),
      minutes: Math.max(0, Number(r.total_minutes ?? 0)),
    }));
  } catch {
    return [];
  }
}

/** Merge two id-keyed lists; cloud copies win (a guardian's decision lands here), local-only rows stay. */
function mergeById<T extends { id: string }>(cloud: T[], local: T[]): T[] {
  const ids = new Set(cloud.map((c) => c.id));
  return [...local.filter((l) => !ids.has(l.id)), ...cloud];
}

/**
 * Child phone: pull only reward rules, reward requests and redemptions from the
 * cloud, so a guardian's approvals / new rewards show up without reopening the
 * app. Leaves profile, quests and chapters alone (cheap and race-safe).
 */
export async function pullRewardsFromCloud(): Promise<number | null> {
  if (!supabase || IS_DEMO_MODE) return null;
  try {
    const data = await loadAppData();
    if (!isUuid(data.profile.id)) return null;
    const id = data.profile.id;
    const [{ data: rewards }, { data: requests }, { data: redemptions }, { data: limitRow }] = await Promise.all([
      supabase.from('reward_rules').select('*').eq('profile_id', id),
      supabase.from('reward_requests').select('*').eq('profile_id', id),
      supabase.from('redemptions').select('*').eq('profile_id', id),
      supabase.from('profiles').select('daily_game_limit_mins').eq('id', id).maybeSingle(),
    ]);
    const cloudLimit = Number((limitRow as { daily_game_limit_mins?: number } | null)?.daily_game_limit_mins);
    const limitChanged = Number.isFinite(cloudLimit) && cloudLimit > 0 && cloudLimit !== data.profile.daily_game_limit_mins;
    const next: AppData = {
      ...data,
      profile: limitChanged ? { ...data.profile, daily_game_limit_mins: cloudLimit } : data.profile,
      rewards: mergeById((rewards ?? []) as RewardRule[], data.rewards),
      rewardRequests: mergeById((requests ?? []) as RewardRequest[], data.rewardRequests ?? []),
      redemptions: mergeById((redemptions ?? []) as Redemption[], data.redemptions ?? []),
    };
    const same =
      JSON.stringify([next.rewards, next.rewardRequests, next.redemptions]) ===
      JSON.stringify([data.rewards, data.rewardRequests ?? [], data.redemptions ?? []]);
    if (!same || limitChanged) await persistLocal(next);
    return limitChanged ? cloudLimit : null;
  } catch (err) {
    logSupabaseError('pull:rewards', err);
    return null;
  }
}

/** Legacy direct insert kept for compatibility; prefers the RPC when present. */
export async function logPlaytime(
  appPackage: string,
  appName: string,
  minutesUsed: number,
  isOvertime: boolean,
): Promise<void> {
  if (!supabase) return;
  const data = await loadAppData();
  try {
    const { error } = await supabase.from('playtime_logs').insert({
      profile_id: data.profile.id,
      app_package: appPackage,
      app_name: appName,
      minutes_used: minutesUsed,
      is_overtime: isOvertime,
      logged_date: todayISO(),
    });
    if (error) logSupabaseError('playtime:insert', error);
  } catch (err) {
    logSupabaseError('playtime:insert', err);
  }
}

// ---------------------------------------------------------------------------
// Auth & Remembered User
// ---------------------------------------------------------------------------

export interface RememberedUser {
  id?: string;
  name: string;
  email: string;
  role: UserRole;
  provider: 'google' | 'local';
  childNickname?: string;
  age?: number;
  phoneNumber?: string;
  numChildren?: number;
  parentPin?: string;
  profileComplete?: boolean;
  updatedAt: string;
}

const USED_CHILD_NICKNAMES_KEY = scopedKey('mainquest_used_child_nicknames_v1');

interface RegisteredHero {
  name: string;
  age: number;
}

async function loadNicknameRegistry(): Promise<Record<string, RegisteredHero>> {
  try {
    const raw = await AsyncStorage.getItem(USED_CHILD_NICKNAMES_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (Array.isArray(parsed)) {
      const migrated: Record<string, RegisteredHero> = {};
      for (const item of parsed) {
        if (typeof item === 'string' && item.trim()) {
          migrated[item.trim().toLowerCase()] = { name: '', age: -1 };
        }
      }
      return migrated;
    }
    if (parsed && typeof parsed === 'object') {
      return parsed as Record<string, RegisteredHero>;
    }
  } catch {
    // corrupted storage
  }
  return {};
}

/**
 * Check whether a child nickname is available, belongs to this same hero
 * (matching name + age), or is already claimed by someone else.
 */
export async function checkChildNickname(
  nickname: string,
  name: string,
  age: number,
): Promise<'available' | 'match' | 'taken'> {
  const cleanNick = nickname.trim().toLowerCase();
  if (!cleanNick) return 'available';
  const registry = await loadNicknameRegistry();
  const entry = registry[cleanNick];
  if (!entry) return 'available';
  // Legacy entries migrated from the old string[] format had no name/age bound;
  // let the user claim/bind them cleanly instead of deadlocking both modes.
  if (!entry.name || entry.age < 0) return 'match';
  if (entry.name.trim().toLowerCase() === name.trim().toLowerCase() && entry.age === age) {
    return 'match';
  }
  return 'taken';
}

/** Reserve a child nickname bound to the hero's name and age. */
export async function registerChildNickname(nickname: string, name: string, age: number): Promise<void> {
  const cleanNick = nickname.trim().toLowerCase();
  if (!cleanNick) return;
  try {
    const registry = await loadNicknameRegistry();
    registry[cleanNick] = { name: name.trim(), age };
    await AsyncStorage.setItem(USED_CHILD_NICKNAMES_KEY, JSON.stringify(registry));
  } catch {
    // storage unavailable
  }
}

/** Rename the current child's nickname. */
export async function renameChildNickname(
  _oldNickname: string,
  newNickname: string,
): Promise<{ ok: true; nickname: string } | { ok: false; error: string }> {
  const cleanNew = newNickname.trim();
  if (!cleanNew) {
    return { ok: false, error: 'Enter a nickname.' };
  }
  const remembered = await loadRememberedUser();
  if (remembered && remembered.role === 'child') {
    await saveRememberedUser({ ...remembered, childNickname: cleanNew });
  }
  await updateProfile({ child_name: cleanNew });
  // The guardian's PAIRED CHILDREN list reads the nickname stored on the
  // pairing row, so update it there too (otherwise the old name stays).
  const data = await loadAppData();
  const ids = new Set<string>([data.profile.id]);
  if (remembered?.role === 'child' && remembered.email) ids.add(profileIdForEmail(remembered.email));
  for (const id of ids) await renamePairingSide({ childId: id, childNickname: cleanNew });
  return { ok: true, nickname: cleanNew };
}

/**
 * Keep the names stored on pairing links in step after a rename, locally and
 * in the cloud, so the other phone shows the new name (it reads the link).
 */
export async function renamePairingSide(
  input: { childId: string; childNickname: string } | { parentId: string; parentName: string },
): Promise<void> {
  const store = await loadQrLinksStore();
  if ('childId' in input) {
    for (const key of Object.keys(store.childrenByParent)) {
      store.childrenByParent[key] = store.childrenByParent[key].map((c) =>
        c.childId === input.childId ? { ...c, nickname: input.childNickname } : c,
      );
    }
  } else {
    for (const key of Object.keys(store.parentsByChild)) {
      store.parentsByChild[key] = store.parentsByChild[key].map((p) =>
        p.parentId === input.parentId ? { ...p, name: input.parentName } : p,
      );
    }
  }
  await AsyncStorage.setItem(demoScopedKey(QR_LINKS_KEY), JSON.stringify(store));
  if (!supabase || IS_DEMO_MODE || isDemoActive()) return;
  try {
    const { error } =
      'childId' in input
        ? await supabase.from('parent_child_links').update({ child_nickname: input.childNickname }).eq('child_id', input.childId)
        : await supabase.from('parent_child_links').update({ parent_name: input.parentName }).eq('parent_id', input.parentId);
    if (error) logSupabaseError('pairing:rename', error);
  } catch (err) {
    logSupabaseError('pairing:rename', err);
  }
}

// ---------------------------------------------------------------------------
// Gmail OTP & Account Registry
// ---------------------------------------------------------------------------

const ACCOUNTS_REGISTRY_KEY = scopedKey('mainquest_accounts_v1');
const ACCOUNT_IDS_KEY = scopedKey('mainquest_account_ids_v1');
const QR_LINKS_KEY = scopedKey('mainquest_qr_links_v1');

/**
 * Turn Supabase Auth errors into plain words for kids and parents. The email
 * one-time code is always called a "code" ("PIN" means the Guardian PIN only).
 */
function friendlyAuthError(message: string, step: 'send' | 'verify'): string {
  const m = (message || '').toLowerCase();
  if (/expired|invalid|token/.test(m) && step === 'verify') {
    return 'This code is wrong or has expired. Check the newest email, or tap Resend code to get a new one.';
  }
  if (/rate|too many|security purposes|seconds/.test(m)) {
    return 'Too many tries. Please wait a minute, then try again.';
  }
  if (/network|fetch|failed to fetch|timeout/.test(m)) {
    return 'No internet connection. Check your Wi-Fi or data and try again.';
  }
  if (/email/.test(m) && /invalid/.test(m)) {
    return 'That email address does not look right. Please check it.';
  }
  return step === 'send'
    ? 'Could not send the code right now. Please try again.'
    : 'Could not check the code right now. Please try again.';
}

/** Send a one-time code to the user's Gmail via Supabase Auth. */
export async function sendGmailOtp(email: string): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!supabase) {
    return { ok: false, error: 'Supabase is not configured. Check your .env file.' };
  }
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail) {
    return { ok: false, error: 'Enter a valid Gmail address.' };
  }
  const { error } = await supabase.auth.signInWithOtp({
    email: cleanEmail,
    options: { shouldCreateUser: true },
  });
  if (error) {
    logSupabaseError('auth:sendOtp', error);
    return { ok: false, error: friendlyAuthError(error.message, 'send') };
  }
  return { ok: true };
}

/** Verify the one-time code sent to the user's Gmail via Supabase Auth. */
export async function verifyGmailOtp(
  email: string,
  token: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!supabase) {
    return { ok: false, error: 'Supabase is not configured.' };
  }
  const cleanEmail = email.trim().toLowerCase();
  const cleanToken = token.trim();
  if (!cleanToken) {
    return { ok: false, error: 'Enter the code from your Gmail.' };
  }
  const { error } = await supabase.auth.verifyOtp({
    email: cleanEmail,
    token: cleanToken,
    type: 'email',
  });
  if (error) {
    logSupabaseError('auth:verifyOtp', error);
    return { ok: false, error: friendlyAuthError(error.message, 'verify') };
  }
  return { ok: true };
}

export async function saveAccountRecord(user: RememberedUser): Promise<RememberedUser> {
  const emailKey = user.email.trim().toLowerCase();
  const id =
    user.id ??
    (emailKey
      ? user.role === 'parent'
        ? parentIdForEmail(emailKey)
        : profileIdForEmail(emailKey)
      : await getOrCreateAccountId(user.role));
  const normalized: RememberedUser = { ...user, id, email: emailKey || user.email };
  if (normalized.role === 'parent' && supabase && !IS_DEMO_MODE) {
    try {
      const { error } = await supabase.from('parents').upsert({
        id,
        name: normalized.name,
        email: normalized.email || null,
        provider: normalized.provider ?? 'local',
        parent_pin: normalized.parentPin ?? null,
        updated_at: normalized.updatedAt ?? new Date().toISOString(),
      });
      if (error) logSupabaseError('parents:upsert', error);
    } catch (err) {
      logSupabaseError('parents:upsert', err);
    }
  }
  return normalized;
}

/**
 * Cloud-first account lookup by Gmail so logging in via "Existing User" on ANY
 * device (iOS, Android, Web) recovers the exact saved name, nickname, age, and
 * PIN stored in Supabase without prompting for onboarding again.
 */
export async function findAccountByEmail(email: string, role: UserRole): Promise<RememberedUser | null> {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail) return null;

  if (supabase && !IS_DEMO_MODE) {
    try {
      if (role === 'child') {
        const targetId = profileIdForEmail(cleanEmail);
        const { data: row, error } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', targetId)
          .maybeSingle();
        if (error) logSupabaseError('findAccount:child', error);
        if (row) {
          const p = normalizeProfileAvatarFields(row as Profile);
          return {
            id: p.id,
            role: 'child',
            email: cleanEmail,
            name: (p.full_name && p.full_name.trim()) || p.child_name || cleanEmail.split('@')[0] || 'Hero',
            childNickname: p.child_name || cleanEmail.split('@')[0] || 'Hero',
            age: typeof p.age === 'number' ? p.age : undefined,
            parentPin: p.parent_pin || undefined,
            provider: 'local',
            profileComplete: true,
            updatedAt: p.created_at || new Date().toISOString(),
          };
        }
      } else {
        const deterministicId = parentIdForEmail(cleanEmail);
        const { data: byEmail, error: emailErr } = await supabase
          .from('parents')
          .select('*')
          .ilike('email', cleanEmail)
          .order('updated_at', { ascending: false })
          .limit(1)
          .maybeSingle();
        if (emailErr) logSupabaseError('findAccount:parentByEmail', emailErr);
        const parentRow =
          byEmail ??
          (
            await supabase
              .from('parents')
              .select('*')
              .eq('id', deterministicId)
              .maybeSingle()
          ).data;
        if (parentRow) {
          const r = parentRow as {
            id: string;
            name: string;
            email?: string | null;
            provider?: 'google' | 'local';
            parent_pin?: string | null;
            updated_at?: string;
          };
          return {
            id: r.id,
            role: 'parent',
            email: cleanEmail,
            name: r.name || cleanEmail.split('@')[0] || 'Guardian',
            provider: r.provider === 'google' ? 'google' : 'local',
            parentPin: r.parent_pin || undefined,
            profileComplete: true,
            updatedAt: r.updated_at || new Date().toISOString(),
          };
        }
      }
    } catch (err) {
      logSupabaseError('findAccount', err);
    }
  }

  return null;
}

// ---------------------------------------------------------------------------
// Per-child data partitioning (Parent Mode multi-child support)
// ---------------------------------------------------------------------------
//
// The local AppData snapshot belongs to the primary child (the account on
// this device). Every additional paired child gets an isolated record in a
// separate registry keyed by childId. The primary child's record mirrors the
// live AppData so switching to it keeps everything the child mode already
// shows. This is a local-first partition — testers/demo can exercise the
// multi-child dashboard without cloud rows per child.

const CHILD_DATA_KEY = scopedKey('mainquest_child_data_v1');

export interface ChildProfileStats {
  level: number;
  coins: number;
  streakDays: number;
  xpBonus: number;
}

export interface ChildDataRecord {
  childId: string;
  /** Data last synced for this child — falls back to today. */
  updatedAt: string;
  dailyLimitMins?: number;
  /** Nickname shown for this child (never the raw childId). */
  nickname?: string;
  /** Avatar look — synced from the profile snapshot at pairing time. */
  avatarGender?: 'boy' | 'girl';
  equippedOutfit?: string;
  stats: ChildProfileStats;
  quests: Quest[];
  rewards: RewardRule[];
  rewardRequests: RewardRequest[];
  redemptions: Redemption[];
}

async function loadChildDataMap(): Promise<Record<string, ChildDataRecord>> {
  try {
    const raw = await AsyncStorage.getItem(demoScopedKey(CHILD_DATA_KEY));
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<ChildDataRecord>[];
      const out: Record<string, ChildDataRecord> = {};
      for (const item of Array.isArray(parsed) ? parsed : []) {
        if (item && typeof item.childId === 'string' && item.childId.trim() && Array.isArray(item.quests)) {
          out[item.childId] = {
            childId: item.childId,
            updatedAt: typeof item.updatedAt === 'string' ? item.updatedAt : new Date().toISOString(),
            dailyLimitMins: typeof item.dailyLimitMins === 'number' ? item.dailyLimitMins : 60,
            nickname: typeof item.nickname === 'string' && item.nickname.trim() ? item.nickname : undefined,
            avatarGender: item.avatarGender === 'girl' ? 'girl' : 'boy',
            equippedOutfit: typeof item.equippedOutfit === 'string' && item.equippedOutfit ? item.equippedOutfit : 'default',
            stats: {
              level: Math.max(1, Math.floor(item.stats?.level ?? 1)),
              coins: Math.max(0, Math.floor(item.stats?.coins ?? 0)),
              streakDays: Math.max(0, Math.floor(item.stats?.streakDays ?? 0)),
              xpBonus: Math.max(0, Math.floor(item.stats?.xpBonus ?? 0)),
            },
            quests: item.quests,
            rewards: item.rewards ?? [],
            rewardRequests: item.rewardRequests ?? [],
            redemptions: item.redemptions ?? [],
          };
        }
      }
      return out;
    }
  } catch {
    // corrupted registry — rebuild below
  }
  return {};
}

async function saveChildDataMap(map: Record<string, ChildDataRecord>): Promise<void> {
  try {
    await AsyncStorage.setItem(demoScopedKey(CHILD_DATA_KEY), JSON.stringify(Object.values(map)));
  } catch {
    // storage unavailable — per-child dashboard just won't persist
  }
}

/**
 * Determine the SINGLE paired child (at most one!) that maps to this device's
 * active local `AppData` profile (`profile.id`). Never matches two children at once.
 */
export function resolvePrimaryChildId(paired: PairedChildLink[], profile: Profile): string | null {
  if (paired.length === 0) return profile.id;
  const direct = paired.find((c) => c.childId === profile.id);
  if (direct) return direct.childId;
  // Also match if a paired child's stored Gmail hashes to `profile.id`.
  const byEmail = paired.find((c) => c.email && profileIdForEmail(c.email) === profile.id);
  if (byEmail) return byEmail.childId;
  return null;
}

function emptyChildRecord(childId: string, nickname?: string): ChildDataRecord {
  return {
    childId,
    updatedAt: new Date().toISOString(),
    dailyLimitMins: 60,
    nickname,
    avatarGender: 'boy',
    equippedOutfit: DEFAULT_SKIN_ID,
    stats: { level: 1, coins: 0, streakDays: 0, xpBonus: 0 },
    quests: [],
    rewards: [],
    rewardRequests: [],
    redemptions: [],
  };
}

/**
 * Read one child's isolated data without ever wiping another child's saved data.
 * If `childId` matches this device's active `profile.id`, reads live `AppData`;
 * otherwise reads that child's own isolated `ChildDataRecord`.
 */
export async function getChildData(childId: string): Promise<ChildDataRecord> {
  const data = await loadAppData();
  if (childId === data.profile.id) {
    return {
      childId,
      updatedAt: new Date().toISOString(),
      dailyLimitMins: data.profile.daily_game_limit_mins,
      nickname: data.profile.child_name,
      avatarGender: data.profile.avatar_gender ?? 'boy',
      equippedOutfit: data.profile.equipped_outfit ?? 'default',
      stats: {
        level: getLevel(totalXpFromQuests(data.quests, data.profile.xp_bonus)).level,
        coins: data.profile.coins,
        streakDays: data.profile.streak_days,
        xpBonus: data.profile.xp_bonus,
      },
      quests: data.quests,
      rewards: data.rewards,
      rewardRequests: data.rewardRequests ?? [],
      redemptions: data.redemptions ?? [],
    };
  }
  const map = await loadChildDataMap();
  return map[childId] ?? emptyChildRecord(childId);
}

/**
 * Fetch ANY paired child's live cloud profile, quests, and reward rules from
 * Supabase by their Gmail-derived `childId` (or `profileIdForEmail(email)`).
 * Falls back cleanly to their isolated local record when offline or not yet in cloud.
 */
export async function syncIsolatedChildFromSupabase(
  childId: string,
  nickname?: string,
  email?: string,
): Promise<ChildDataRecord> {
  const cloudId = email?.trim() ? profileIdForEmail(email) : childId;
  const local = await getChildData(childId);
  if (!supabase || !isUuid(cloudId)) return local;
  try {
    const [
      { data: profile, error: pErr },
      { data: quests, error: qErr },
      { data: rewards, error: rErr },
      { data: rewardRequests },
      { data: redemptions },
    ] = await Promise.all([
      supabase.from('profiles').select('*').eq('id', cloudId).maybeSingle(),
      supabase.from('quests').select('*').eq('profile_id', cloudId),
      supabase.from('reward_rules').select('*').eq('profile_id', cloudId),
      supabase.from('reward_requests').select('*').eq('profile_id', cloudId),
      supabase.from('redemptions').select('*').eq('profile_id', cloudId),
    ]);
    if (pErr) logSupabaseError('childSync:profile', pErr);
    if (qErr) logSupabaseError('childSync:quests', qErr);
    if (rErr) logSupabaseError('childSync:rewards', rErr);
    if (profile) {
      const p = normalizeProfileAvatarFields(profile as Profile);
      const localQuestById = new Map(local.quests.map((q) => [q.id, q]));
      const cloudQuests = ((quests ?? []) as Quest[]).map((cq) => ({
        ...cq,
        verified_at: cq.verified_at ?? localQuestById.get(cq.id)?.verified_at,
      }));
      const cloudRewards = (rewards ?? []) as RewardRule[];
      const cloudRequests = (rewardRequests ?? []) as RewardRequest[];
      const cloudRedemptions = (redemptions ?? []) as Redemption[];
      const synced: ChildDataRecord = {
        ...local,
        childId,
        nickname: p.child_name || nickname || local.nickname,
        dailyLimitMins: p.daily_game_limit_mins ?? local.dailyLimitMins,
        avatarGender: p.avatar_gender ?? local.avatarGender,
        equippedOutfit: p.equipped_outfit ?? local.equippedOutfit,
        stats: {
          level: getLevel(totalXpFromQuests(cloudQuests, p.xp_bonus)).level,
          coins: p.coins,
          streakDays: p.streak_days,
          xpBonus: p.xp_bonus,
        },
        quests: cloudQuests,
        rewards: cloudRewards,
        rewardRequests: cloudRequests,
        redemptions: cloudRedemptions,
        updatedAt: new Date().toISOString(),
      };
      await saveChildData(synced);
      return synced;
    }
  } catch (err) {
    logSupabaseError('childSync', err);
  }
  return local;
}

/**
 * Initialize an isolated record for a newly paired child (pulling their real
 * cloud data from Supabase if their Gmail profile exists, else starting clean
 * at 0 — NEVER copying or wiping Child 1's data).
 */
export async function initIsolatedChildData(
  childId: string,
  nickname: string,
  email?: string,
): Promise<ChildDataRecord> {
  const existing = await syncIsolatedChildFromSupabase(childId, nickname, email);
  const next: ChildDataRecord = {
    ...existing,
    childId,
    nickname: nickname || existing.nickname,
  };
  await saveChildData(next);
  return next;
}

/**
 * Guardian phone: push a reward change for a paired child to Supabase so the
 * child's own phone picks it up. Best-effort; local record stays authoritative offline.
 */
async function writeChildRewardToCloud(
  childId: string,
  table: 'reward_rules' | 'reward_requests',
  row: RewardRule | RewardRequest,
): Promise<void> {
  if (!supabase || IS_DEMO_MODE || !isUuid(childId)) return;
  try {
    const { error } = await supabase.from(table).upsert({ ...row, profile_id: childId });
    if (error) logSupabaseError(`child:${table}`, error);
  } catch (err) {
    logSupabaseError(`child:${table}`, err);
  }
}

/** Per-child reward rule creation (routes primary child to AppData, others to their isolated record). */
export async function addRewardRuleForChild(
  childId: string | null,
  isPrimary: boolean,
  rule: Omit<RewardRule, 'id' | 'profile_id' | 'created_at'>,
): Promise<RewardRule> {
  if (isPrimary || !childId) {
    return addRewardRule(rule);
  }
  const child = await getChildData(childId);
  const created: RewardRule = {
    ...rule,
    id: uid(),
    profile_id: childId,
    created_at: new Date().toISOString(),
  };
  await saveChildData({ ...child, rewards: [created, ...child.rewards] });
  await writeChildRewardToCloud(childId, 'reward_rules', created);
  return created;
}

/** Per-child reward rule edit (routes primary child to AppData, others to their isolated record). */
export async function updateRewardRuleForChild(
  childId: string | null,
  isPrimary: boolean,
  ruleId: string,
  patch: { cost_coins?: number; title?: string },
): Promise<void> {
  if (isPrimary || !childId) {
    await updateRewardRule(ruleId, patch);
    return;
  }
  const child = await getChildData(childId);
  const updatedRules = child.rewards.map((r) => (r.id === ruleId ? { ...r, ...patch } : r));
  await saveChildData({ ...child, rewards: updatedRules });
  const updatedRule = updatedRules.find((r) => r.id === ruleId);
  if (updatedRule) await writeChildRewardToCloud(childId, 'reward_rules', updatedRule);
}

/** Per-child reward rule deactivation (routes primary child to AppData, others to their isolated record). */
export async function deactivateRewardRuleForChild(
  childId: string | null,
  isPrimary: boolean,
  ruleId: string,
): Promise<void> {
  if (isPrimary || !childId) {
    await deactivateRewardRule(ruleId);
    return;
  }
  const child = await getChildData(childId);
  const updatedRules = child.rewards.map((r) => (r.id === ruleId ? { ...r, is_active: false } : r));
  await saveChildData({ ...child, rewards: updatedRules });
  const updatedRule = updatedRules.find((r) => r.id === ruleId);
  if (updatedRule) await writeChildRewardToCloud(childId, 'reward_rules', updatedRule);
}

/** Per-child reward request review (routes primary child to AppData, others to their isolated record). */
export async function reviewRewardRequestForChild(
  childId: string | null,
  isPrimary: boolean,
  requestId: string,
  decision: 'approved' | 'rejected',
  overrideCoins?: number,
): Promise<RewardRequest | null> {
  if (isPrimary || !childId) {
    return reviewRewardRequest(requestId, decision, overrideCoins);
  }
  const child = await getChildData(childId);
  const existing = child.rewardRequests.find((r) => r.id === requestId);
  if (!existing) return null;
  const finalCoins =
    typeof overrideCoins === 'number' && !Number.isNaN(overrideCoins) && overrideCoins > 0
      ? Math.round(overrideCoins)
      : existing.cost_coins;
  const updated: RewardRequest = {
    ...existing,
    cost_coins: finalCoins,
    status: decision,
    reviewed_at: new Date().toISOString(),
  };
  const nextRequests = child.rewardRequests.map((r) => (r.id === requestId ? updated : r));
  const createdRule: RewardRule | null =
    decision === 'approved'
      ? {
          id: uid(),
          profile_id: childId,
          title: existing.title,
          cost_coins: finalCoins,
          reward_type: existing.reward_type,
          playtime_mins: existing.reward_type === 'playtime' ? existing.playtime_mins : null,
          is_active: true,
          created_at: new Date().toISOString(),
        }
      : null;
  const nextRewards = createdRule ? [createdRule, ...child.rewards] : child.rewards;
  await saveChildData({ ...child, rewardRequests: nextRequests, rewards: nextRewards });
  await writeChildRewardToCloud(childId, 'reward_requests', updated);
  if (createdRule) await writeChildRewardToCloud(childId, 'reward_rules', createdRule);
  return updated;
}

/**
 * Seed (or refresh) a paired child's isolated record from the live AppData
 * snapshot on this device. Called when QR pairing succeeds — the QR account
 * id differs from profile.id, but the child's real quests/coins/streak live
 * in this snapshot, so the parent dashboard starts with actual numbers
 * instead of empty ones.
 */
export async function seedChildDataFromAppData(childId: string, nickname: string): Promise<void> {
  const data = await loadAppData();
  if (childId === data.profile.id) return; // primary child = live AppData, nothing to seed
  const existing = await getChildData(childId);
  await saveChildData({
    ...existing,
    childId,
    nickname,
    avatarGender: data.profile.avatar_gender ?? 'boy',
    equippedOutfit: data.profile.equipped_outfit ?? 'default',
    dailyLimitMins: existing.dailyLimitMins ?? data.profile.daily_game_limit_mins,
    stats: {
      level: getLevel(totalXpFromQuests(data.quests, data.profile.xp_bonus)).level,
      coins: data.profile.coins,
      streakDays: data.profile.streak_days,
      xpBonus: data.profile.xp_bonus,
    },
    quests: data.quests,
    rewards: data.rewards,
    rewardRequests: data.rewardRequests ?? [],
    redemptions: data.redemptions ?? [],
  });
}

/** Overwrite one child's isolated record (non-primary children only). */
export async function saveChildData(record: ChildDataRecord): Promise<void> {
  const data = await loadAppData();
  if (record.childId === data.profile.id) return; // primary child = live AppData
  const map = await loadChildDataMap();
  map[record.childId] = { ...record, updatedAt: new Date().toISOString() };
  await saveChildDataMap(map);
}

/** Drop one child's isolated record (used when unpairing). */
export async function clearChildData(childId: string): Promise<void> {
  const map = await loadChildDataMap();
  if (!(childId in map)) return;
  delete map[childId];
  await saveChildDataMap(map);
}

/** Update max daily game limit for a specific child (primary or paired). */
/** 'synced' = the child's cloud profile now has the cap; 'local-only' = saved here only. */
export type LimitSyncResult = 'synced' | 'local-only';

/**
 * True when this paired child is the one whose data lives in this device's
 * AppData profile. Same rule as `resolvePrimaryChildId`: the QR pairing id can
 * differ from `profile.id`, so the child's Gmail is matched too.
 */
function isPrimaryChildLink(childId: string, email: string | undefined, profile: Profile): boolean {
  if (childId === profile.id) return true;
  return Boolean(email?.trim() && profileIdForEmail(email) === profile.id);
}

/**
 * A paired child's daily game limit, read from the same place the parent
 * dashboard reads it (primary child = AppData profile, others = their record).
 */
export async function getChildDailyLimit(childId: string, email?: string): Promise<number> {
  const data = await loadAppData();
  if (isPrimaryChildLink(childId, email, data.profile)) {
    return data.profile.daily_game_limit_mins ?? 60;
  }
  const record = await getChildData(childId);
  return record.dailyLimitMins ?? 60;
}

export async function updateChildDailyLimit(childId: string, mins: number, email?: string): Promise<LimitSyncResult> {
  const data = await loadAppData();
  if (isPrimaryChildLink(childId, email, data.profile)) {
    await updateProfile({ daily_game_limit_mins: mins });
  }
  if (childId !== data.profile.id) {
    const existing = await getChildData(childId);
    await saveChildData({ ...existing, dailyLimitMins: mins });
  }
  // Write the cap straight to the child's cloud profile so it survives the next
  // refresh and the child's phone can pull it.
  if (!supabase || IS_DEMO_MODE || isDemoActive()) return 'synced';
  const cloudId = email?.trim() ? profileIdForEmail(email) : childId;
  if (!isUuid(cloudId)) return 'local-only';
  try {
    const { data: rows, error } = await supabase
      .from('profiles')
      .update({ daily_game_limit_mins: mins })
      .eq('id', cloudId)
      .select('id');
    if (error) {
      logSupabaseError('limit:update', error);
      return 'local-only';
    }
    // No row updated: the child has never signed in on their own phone.
    return (rows ?? []).length > 0 ? 'synced' : 'local-only';
  } catch (err) {
    logSupabaseError('limit:update', err);
    return 'local-only';
  }
}

// ---------------------------------------------------------------------------
// QR Code Pairing (Child <-> Parent, supporting multiple children per parent)
// ---------------------------------------------------------------------------

export interface MainQuestQrPayload {
  app: 'mainquest';
  role: UserRole;
  id: string;
  nicknameOrName: string;
  /** Child's Gmail address — links their cloud profile deterministically across devices. */
  email?: string;
}

export interface PairedChildLink {
  childId: string;
  nickname: string;
  email?: string;
  level: number;
  coins: number;
  streakDays: number;
  pairedAt: string;
}

export interface PairedParentLink {
  parentId: string;
  name: string;
  pairedAt: string;
}

interface QrLinksStore {
  childrenByParent: Record<string, PairedChildLink[]>;
  parentsByChild: Record<string, PairedParentLink[]>;
}

export async function getOrCreateAccountId(role: UserRole): Promise<string> {
  if (isDemoActive()) return role === 'parent' ? DEMO_PARENT_ID : DEMO_HERO_ID;
  // Prefer deterministic Gmail-derived ID so the same Gmail shares one account ID across iOS, Android, and Web.
  const remembered = await loadRememberedUser();
  if (remembered && remembered.role === role) {
    if (remembered.id) return remembered.id;
    const email = remembered.email?.trim().toLowerCase();
    if (email) {
      return role === 'parent' ? parentIdForEmail(email) : profileIdForEmail(email);
    }
  }
  try {
    const raw = await AsyncStorage.getItem(ACCOUNT_IDS_KEY);
    const map = raw ? ((JSON.parse(raw) as Record<string, string>) ?? {}) : {};
    if (map[role]) return map[role];
    const nextId = uid();
    map[role] = nextId;
    await AsyncStorage.setItem(ACCOUNT_IDS_KEY, JSON.stringify(map));
    return nextId;
  } catch {
    return uid();
  }
}

export function parseMainQuestQr(raw: string): MainQuestQrPayload | null {
  try {
    const parsed = JSON.parse(raw) as Partial<MainQuestQrPayload>;
    if (
      parsed &&
      parsed.app === 'mainquest' &&
      (parsed.role === 'child' || parsed.role === 'parent') &&
      typeof parsed.id === 'string' &&
      parsed.id.trim() &&
      typeof parsed.nicknameOrName === 'string' &&
      parsed.nicknameOrName.trim()
    ) {
      return {
        app: 'mainquest',
        role: parsed.role,
        id: parsed.id.trim(),
        nicknameOrName: parsed.nicknameOrName.trim(),
        email: typeof parsed.email === 'string' && parsed.email.trim() ? parsed.email.trim().toLowerCase() : undefined,
      };
    }
  } catch {
    // non-MainQuest QR payload
  }
  return null;
}

async function loadQrLinksStore(): Promise<QrLinksStore> {
  try {
    const raw = await AsyncStorage.getItem(demoScopedKey(QR_LINKS_KEY));
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<QrLinksStore>;
      return {
        childrenByParent: parsed.childrenByParent ?? {},
        parentsByChild: parsed.parentsByChild ?? {},
      };
    }
  } catch {
    // ignore
  }
  return { childrenByParent: {}, parentsByChild: {} };
}

export async function pairChildAndParent(input: {
  parentId: string;
  parentName: string;
  childId: string;
  childNickname: string;
  childEmail?: string;
  childLevel?: number;
  childCoins?: number;
  childStreak?: number;
}): Promise<void> {
  const store = await loadQrLinksStore();
  const now = new Date().toISOString();

  const existingChildren = store.childrenByParent[input.parentId] ?? [];
  const normEmail = input.childEmail?.trim().toLowerCase() || undefined;
  const nextChild: PairedChildLink = {
    childId: input.childId,
    nickname: input.childNickname,
    email: normEmail,
    level: input.childLevel ?? 1,
    coins: input.childCoins ?? 0,
    streakDays: input.childStreak ?? 0,
    pairedAt: now,
  };
  store.childrenByParent[input.parentId] = [
    nextChild,
    ...existingChildren.filter(
      (c) =>
        c.childId !== input.childId &&
        (!normEmail || !c.email || c.email.toLowerCase() !== normEmail),
    ),
  ];

  const existingParents = store.parentsByChild[input.childId] ?? [];
  const nextParent: PairedParentLink = {
    parentId: input.parentId,
    name: input.parentName,
    pairedAt: now,
  };
  store.parentsByChild[input.childId] = [
    nextParent,
    ...existingParents.filter((p) => p.parentId !== input.parentId),
  ];

  await AsyncStorage.setItem(demoScopedKey(QR_LINKS_KEY), JSON.stringify(store));
  if (supabase && !IS_DEMO_MODE) {
    try {
      const { error } = await supabase.from('parent_child_links').upsert({
        parent_id: input.parentId,
        child_id: input.childId,
        parent_name: input.parentName,
        child_nickname: input.childNickname,
        child_level: input.childLevel ?? 1,
        child_coins: input.childCoins ?? 0,
        child_streak_days: input.childStreak ?? 0,
        paired_at: now,
      });
      if (error) logSupabaseError('pairing:upsert', error);
    } catch (err) {
      logSupabaseError('pairing:upsert', err);
    }
  }
}

export async function getPairedChildrenForParent(parentId: string): Promise<PairedChildLink[]> {
  const store = await loadQrLinksStore();
  let children = store.childrenByParent[parentId] ?? [];
  if (!IS_DEMO_MODE && supabase) {
    try {
      const { data: rows, error } = await supabase
        .from('parent_child_links')
        .select('*')
        .eq('parent_id', parentId);
      if (!error && rows && rows.length > 0) {
        const localById = new Map(children.map((c) => [c.childId, c]));
        for (const r of rows as {
          child_id: string;
          child_nickname: string;
          child_level: number;
          child_coins: number;
          child_streak_days: number;
          paired_at: string;
        }[]) {
          localById.set(r.child_id, {
            childId: r.child_id,
            nickname: r.child_nickname,
            // The cloud row has no email column: keep the Gmail we paired with,
            // which is how the primary child is recognised (daily limit, data).
            email: localById.get(r.child_id)?.email,
            level: r.child_level ?? 1,
            coins: r.child_coins ?? 0,
            streakDays: r.child_streak_days ?? 0,
            pairedAt: r.paired_at,
          });
        }
        children = Array.from(localById.values());
        store.childrenByParent[parentId] = children;
        await AsyncStorage.setItem(demoScopedKey(QR_LINKS_KEY), JSON.stringify(store));
      }
    } catch (err) {
      logSupabaseError('pairing:fetch_children', err);
    }
  }
  if (children.length > 0) return children;
  if (!IS_DEMO_MODE) return [];

  // Demo mode: pre-seed 3 paired children (tan linked to primary AppData,
  // plus mei_ling and amir_99 with their own isolated records).
  const tanRemoved = await AsyncStorage.getItem(DEFAULT_CHILD_UNPAIRED_KEY);
  if (tanRemoved === 'true') return [];
  const defaultChild = await buildDefaultChildLink(parentId);
  const extras = buildDemoExtraChildRecords();
  const seededLinks = [defaultChild, ...extras.map((e) => e.link)];
  store.childrenByParent[parentId] = seededLinks;
  await AsyncStorage.setItem(demoScopedKey(QR_LINKS_KEY), JSON.stringify(store));
  for (const extra of extras) {
    await saveChildData(extra.record);
  }
  return seededLinks;
}

/** AsyncStorage flag: parent explicitly unpaired "tan" — do not re-seed it. */
const DEFAULT_CHILD_UNPAIRED_KEY = scopedKey('mainquest_has_unpaired_default_v1');

/** Nickname of the beta default child, connected to the existing profile. */
export const DEFAULT_CHILD_NICKNAME = 'tan';

async function buildDefaultChildLink(parentId: string): Promise<PairedChildLink> {
  const data = await loadAppData();
  const level = getLevel(totalXpFromQuests(data.quests, data.profile.xp_bonus)).level;
  return {
    childId: data.profile.id,
    nickname: DEFAULT_CHILD_NICKNAME,
    level,
    coins: data.profile.coins,
    streakDays: data.profile.streak_days,
    pairedAt: new Date().toISOString(),
  };
}

/**
 * Remove a paired child from a parent's list (and the parent from the child's
 * side), plus the child's isolated per-child data. Returns false when the
 * child was not paired with this parent.
 */
export async function unpairChildFromParent(parentId: string, childId: string): Promise<boolean> {
  const store = await loadQrLinksStore();
  const children = store.childrenByParent[parentId] ?? [];
  const target = children.find((c) => c.childId === childId);
  if (!target) return false;

  store.childrenByParent[parentId] = children.filter((c) => c.childId !== childId);
  const parents = store.parentsByChild[childId] ?? [];
  store.parentsByChild[childId] = parents.filter((p) => p.parentId !== parentId);

  await AsyncStorage.setItem(demoScopedKey(QR_LINKS_KEY), JSON.stringify(store));
  await clearChildData(childId);
  if (supabase && !IS_DEMO_MODE) {
    try {
      const { error } = await supabase
        .from('parent_child_links')
        .delete()
        .eq('parent_id', parentId)
        .eq('child_id', childId);
      if (error) logSupabaseError('pairing:delete', error);
    } catch (err) {
      logSupabaseError('pairing:delete', err);
    }
  }
  if (target.nickname.toLowerCase() === DEFAULT_CHILD_NICKNAME) {
    try {
      await AsyncStorage.setItem(DEFAULT_CHILD_UNPAIRED_KEY, 'true');
    } catch {
      // storage unavailable — flag simply won't persist this session
    }
  }
  return true;
}

export async function getPairedParentsForChild(childId: string): Promise<PairedParentLink[]> {
  const store = await loadQrLinksStore();
  let parents = store.parentsByChild[childId] ?? [];
  // Demo accounts share fixed ids across every phone, so their cloud rows are
  // not trustworthy as the full list: keep the local demo pairing instead.
  if (!IS_DEMO_MODE && !isDemoActive() && supabase) {
    try {
      const { data: rows, error } = await supabase
        .from('parent_child_links')
        .select('*')
        .eq('child_id', childId);
      if (!error && rows) {
        // The cloud is the source of truth: when a guardian unpairs on their
        // phone the row is deleted, so the parent must disappear here too
        // (merging into the local list kept them forever).
        parents = (rows as { parent_id: string; parent_name: string; paired_at: string }[]).map((r) => ({
          parentId: r.parent_id,
          name: r.parent_name,
          pairedAt: r.paired_at,
        }));
        store.parentsByChild[childId] = parents;
        await AsyncStorage.setItem(demoScopedKey(QR_LINKS_KEY), JSON.stringify(store));
      }
    } catch (err) {
      logSupabaseError('pairing:fetch_parents', err);
    }
  }
  return parents;
}

export type GoogleSignInResult =
  | { ok: true; user: RememberedUser; redirecting?: false }
  | { ok: true; redirecting: true }
  | { ok: false; reason: string };

export async function loadRememberedUser(): Promise<RememberedUser | null> {
  // The sample demo must never read (or change) the real signed-in account:
  // renaming the guardian or changing the PIN in the demo would otherwise
  // overwrite the real login saved on this phone.
  if (isDemoActive()) return null;
  try {
    const raw = await AsyncStorage.getItem(LAST_REMEMBERED_USER_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<RememberedUser>;
    if (
      typeof parsed.name === 'string' &&
      parsed.name.trim() &&
      typeof parsed.email === 'string' &&
      (parsed.role === 'child' || parsed.role === 'parent')
    ) {
      return {
        id: typeof parsed.id === 'string' ? parsed.id : undefined,
        name: parsed.name,
        email: parsed.email,
        role: parsed.role,
        provider: parsed.provider === 'google' ? 'google' : 'local',
        childNickname: typeof parsed.childNickname === 'string' ? parsed.childNickname : undefined,
        age: typeof parsed.age === 'number' ? parsed.age : undefined,
        phoneNumber: typeof parsed.phoneNumber === 'string' ? parsed.phoneNumber : undefined,
        numChildren: typeof parsed.numChildren === 'number' ? parsed.numChildren : undefined,
        parentPin: typeof parsed.parentPin === 'string' ? parsed.parentPin : undefined,
        profileComplete: typeof parsed.profileComplete === 'boolean' ? parsed.profileComplete : undefined,
        updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
      };
    }
  } catch {
    // corrupted record — treat as none
  }
  return null;
}

export async function saveRememberedUser(user: RememberedUser): Promise<void> {
  if (isDemoActive()) return;
  try {
    await AsyncStorage.setItem(LAST_REMEMBERED_USER_KEY, JSON.stringify(user));
  } catch {
    // storage unavailable
  }
}

export async function clearRememberedUser(): Promise<void> {
  if (isDemoActive()) return;
  try {
    await AsyncStorage.removeItem(LAST_REMEMBERED_USER_KEY);
  } catch {
    // ignore
  }
}

export async function consumePendingOAuthRole(): Promise<UserRole | null> {
  try {
    const raw = await AsyncStorage.getItem(PENDING_OAUTH_ROLE_KEY);
    if (raw) {
      await AsyncStorage.removeItem(PENDING_OAUTH_ROLE_KEY);
      if (raw === 'child' || raw === 'parent') return raw;
    }
  } catch {
    // ignore
  }
  return null;
}

function extractIdentityFromSession(session: Session): { name: string; email: string } {
  const email = session.user.email ?? '';
  const meta = session.user.user_metadata as Record<string, unknown> | undefined;
  const rawName =
    (typeof meta?.full_name === 'string' && meta.full_name) ||
    (typeof meta?.name === 'string' && meta.name) ||
    (email ? email.split('@')[0] : 'Hero');
  return { name: rawName.trim() || 'Hero', email };
}

function parseAuthParams(callbackUrl: string): Record<string, string> {
  const out: Record<string, string> = {};
  const [, queryAndHash = ''] = callbackUrl.split('?');
  const [queryPart, hashFromQuery] = queryAndHash.split('#');
  const hashPart = hashFromQuery ?? callbackUrl.split('#')[1] ?? '';
  for (const segment of [queryPart, hashPart]) {
    if (!segment) continue;
    for (const pair of segment.split('&')) {
      const eq = pair.indexOf('=');
      if (eq <= 0) continue;
      const key = decodeURIComponent(pair.slice(0, eq));
      const val = decodeURIComponent(pair.slice(eq + 1));
      out[key] = val;
    }
  }
  return out;
}

/**
 * Check if Supabase holds an active OAuth session (e.g. after Web redirect
 * or app relaunch) and return the normalized RememberedUser record.
 */
export async function getActiveGoogleUser(fallbackRole: UserRole): Promise<RememberedUser | null> {
  if (!supabase) return null;
  try {
    const { data, error } = await supabase.auth.getSession();
    if (error) {
      logSupabaseError('auth:getSession', error);
      return null;
    }
    const session = data.session;
    if (!session) return null;
    const { name, email } = extractIdentityFromSession(session);
    const existing = await loadRememberedUser();
    const role = existing?.role ?? fallbackRole;
    return {
      name,
      email,
      role,
      provider: 'google',
      updatedAt: new Date().toISOString(),
    };
  } catch (err) {
    logSupabaseError('auth:getSession', err);
    return null;
  }
}

/**
 * Sign in with Google Gmail via Supabase OAuth (`expo-web-browser` +
 * `expo-linking` on mobile, browser redirect on web). Persists the session
 * and `last_remembered_user` in AsyncStorage and mirrors profile name.
 */
export async function signInWithGoogleOAuth(role: UserRole): Promise<GoogleSignInResult> {
  if (!supabase) {
    return {
      ok: false,
      reason: 'Supabase is not configured. Add EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY or use manual sign-in below.',
    };
  }
  try {
    if (Platform.OS === 'web') {
      await AsyncStorage.setItem(PENDING_OAUTH_ROLE_KEY, role);
      const redirectTo =
        typeof window !== 'undefined' ? window.location.origin : Linking.createURL('auth/callback');
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo },
      });
      if (error) {
        logSupabaseError('auth:googleWeb', error);
        return { ok: false, reason: error.message };
      }
      return { ok: true, redirecting: true };
    }

    const redirectTo = Linking.createURL('auth/callback');
    console.log('[auth:google] redirectTo =', redirectTo);
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo,
        skipBrowserRedirect: true,
      },
    });
    if (error || !data?.url) {
      if (error) logSupabaseError('auth:googleInit', error);
      return { ok: false, reason: error?.message ?? 'Could not start Google sign-in.' };
    }

    const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
    if (result.type !== 'success' || !result.url) {
      return {
        ok: false,
        reason: result.type === 'cancel' || result.type === 'dismiss'
          ? 'Google sign-in was canceled.'
          : 'Google sign-in did not complete.',
      };
    }

    const params = parseAuthParams(result.url);
    if (params.error_description || params.error) {
      return { ok: false, reason: params.error_description || params.error };
    }

    let session: Session | null = null;
    if (params.code) {
      const { data: exchanged, error: exchangeError } = await supabase.auth.exchangeCodeForSession(params.code);
      if (exchangeError) {
        logSupabaseError('auth:exchangeCode', exchangeError);
        return { ok: false, reason: exchangeError.message };
      }
      session = exchanged.session;
    } else if (params.access_token && params.refresh_token) {
      const { data: setRes, error: setError } = await supabase.auth.setSession({
        access_token: params.access_token,
        refresh_token: params.refresh_token,
      });
      if (setError) {
        logSupabaseError('auth:setSession', setError);
        return { ok: false, reason: setError.message };
      }
      session = setRes.session;
    } else {
      const { data: current } = await supabase.auth.getSession();
      session = current.session;
    }

    if (!session) {
      return { ok: false, reason: 'No session returned from Google sign-in.' };
    }

    const { name, email } = extractIdentityFromSession(session);
    const remembered: RememberedUser = {
      name,
      email,
      role,
      provider: 'google',
      updatedAt: new Date().toISOString(),
    };
    await saveRememberedUser(remembered);
    if (role === 'child') {
      await updateProfile({ child_name: name });
    }
    return { ok: true, user: remembered };
  } catch (err) {
    logSupabaseError('auth:googleOAuth', err);
    return { ok: false, reason: describeError(err) };
  }
}

/**
 * Sign out of the active Supabase Auth session while preserving
 * `last_remembered_user` for the "Hi, [Name]" quick confirmation screen.
 */
export async function signOutSupabaseSession(): Promise<void> {
  if (!supabase) return;
  try {
    const { error } = await supabase.auth.signOut();
    if (error) logSupabaseError('auth:signOut', error);
  } catch (err) {
    logSupabaseError('auth:signOut', err);
  }
}

// ---------------------------------------------------------------------------
// Homework proof uploads
// ---------------------------------------------------------------------------

const BASE64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/heic': 'heic',
  'image/heif': 'heif',
};

const EXT_TO_MIME: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  heic: 'image/heic',
  heif: 'image/heif',
};

/** Decode a base64 (or data-URI) string into an ArrayBuffer for binary upload. */
function base64ToArrayBuffer(input: string): ArrayBuffer {
  const clean = input
    .replace(/^data:[^;]+;base64,/, '')
    .replace(/[\r\n\s]/g, '')
    .replace(/-/g, '+')
    .replace(/_/g, '/');
  const padding = clean.endsWith('==') ? 2 : clean.endsWith('=') ? 1 : 0;
  const byteLength = Math.max(0, Math.floor((clean.length * 3) / 4) - padding);
  const bytes = new Uint8Array(byteLength);

  let p = 0;
  for (let i = 0; i < clean.length; i += 4) {
    const c1 = BASE64_CHARS.indexOf(clean[i]);
    const c2 = BASE64_CHARS.indexOf(clean[i + 1]);
    const c3 = BASE64_CHARS.indexOf(clean[i + 2]);
    const c4 = BASE64_CHARS.indexOf(clean[i + 3]);

    if (p < byteLength) bytes[p++] = (c1 << 2) | (c2 >> 4);
    if (p < byteLength && c3 >= 0) bytes[p++] = ((c2 & 15) << 4) | (c3 >> 2);
    if (p < byteLength && c4 >= 0) bytes[p++] = ((c3 & 3) << 6) | c4;
  }
  return bytes.buffer;
}

function resolveImageMetadata(localUri: string, mimeType?: string): { ext: string; contentType: string } {
  const normalizedMime = mimeType?.toLowerCase().trim();
  if (normalizedMime && MIME_TO_EXT[normalizedMime]) {
    const ext = MIME_TO_EXT[normalizedMime];
    return {
      ext,
      contentType: normalizedMime === 'image/jpg' ? 'image/jpeg' : normalizedMime,
    };
  }
  const cleanUri = localUri.split('?')[0].split('#')[0];
  const rawExt = cleanUri.split('.').pop()?.toLowerCase() ?? '';
  const ext = EXT_TO_MIME[rawExt] ? rawExt : 'jpg';
  return {
    ext,
    contentType: EXT_TO_MIME[ext] ?? 'image/jpeg',
  };
}

/**
 * Upload a homework proof photo to Supabase Storage (homework-proofs bucket)
 * and persist the resulting public URL to the quests row in the cloud (when
 * the quest has a UUID id). Prefers an ArrayBuffer decoded from base64 (or
 * read via expo-file-system) instead of fetch().blob(), because React Native's
 * Blob implementation often uploads 0-byte files to Supabase Storage.
 * Returns the public URL when Supabase is configured and the upload succeeds;
 * otherwise the local URI so the flow never blocks. Errors are logged, never thrown.
 */
export async function uploadHomeworkProof(
  localUri: string,
  questId: string,
  base64?: string,
  mimeType?: string,
): Promise<string> {
  if (supabase && !IS_DEMO_MODE) {
    try {
      const fileBody: ArrayBuffer = base64
        ? base64ToArrayBuffer(base64)
        : Platform.OS !== 'web'
          ? await new File(localUri).arrayBuffer()
          : await (await fetch(localUri)).arrayBuffer();
      const { ext, contentType } = resolveImageMetadata(localUri, mimeType);
      const currentData = await loadAppData();
      const path = `${currentData.profile.id}/${questId}-${Date.now()}.${ext}`;
      const { error } = await supabase.storage
        .from('homework-proofs')
        .upload(path, fileBody, { contentType, upsert: true });
      if (error) {
        logSupabaseError('storage:upload', error);
      } else {
        const { data } = supabase.storage.from('homework-proofs').getPublicUrl(path);
        if (data?.publicUrl) {
          // Persist the proof URL to the cloud quest row (UUID ids only —
          // local-only pseudo ids could never have been mirrored).
          if (isUuid(questId)) {
            const { error: updateError } = await supabase
              .from('quests')
              .update({ proof_image_url: data.publicUrl })
              .eq('id', questId);
            if (updateError) logSupabaseError('quest:proof_url', updateError);
          }
          return data.publicUrl;
        }
      }
    } catch (err) {
      logSupabaseError('storage:upload', err);
    }
  }
  return localUri;
}

/**
 * Real game play (Android usage tracking) spends the child's earned game time.
 * Minutes played since the last settle are taken off the saved bank, so the
 * "YOU CAN PLAY TODAY" countdown actually goes down while they play.
 */
export async function settleRealPlayAgainstBank(usedTodayMins: number, sessionActive = false): Promise<void> {
  if (isDemoActive() || IS_DEMO_MODE || !(usedTodayMins >= 0)) return;
  const key = scopedKey('mainquest_play_settled_v1');
  try {
    const today = localDayISO();
    const raw = await AsyncStorage.getItem(key);
    const prev = raw ? (JSON.parse(raw) as { day: string; mins: number }) : null;
    const settled = prev && prev.day === today ? prev.mins : 0;
    const delta = Math.floor(usedTodayMins) - settled;
    if (delta <= 0) return;
    await AsyncStorage.setItem(key, JSON.stringify({ day: today, mins: Math.floor(usedTodayMins) }));
    // An in-app "Use game time" session already deducts its own minutes when it ends;
    // mark these minutes as settled without taking them off the bank a second time.
    if (sessionActive) return;
    const data = await loadAppData();
    const bank = data.profile.unlocked_playtime_mins ?? 0;
    if (bank <= 0) return;
    await updateProfile({ unlocked_playtime_mins: Math.max(0, bank - delta) });
  } catch (err) {
    logSupabaseError('play:settle', err);
  }
}

/**
 * Upload every proof photo of a quest. Several photos are stored in the single
 * `proof_image_url` column joined by newlines (see `splitProofUrls`), so the
 * guardian can open all of them without a schema change.
 */
export async function uploadHomeworkProofs(
  photos: { uri: string; base64?: string }[],
  questId: string,
): Promise<string> {
  const urls: string[] = [];
  for (const ph of photos) {
    urls.push(await uploadHomeworkProof(ph.uri, questId, ph.base64));
  }
  const joined = urls.join('\n');
  if (urls.length > 1 && supabase && !IS_DEMO_MODE && isUuid(questId) && urls.every((u) => /^https?:/i.test(u))) {
    const { error } = await supabase.from('quests').update({ proof_image_url: joined }).eq('id', questId);
    if (error) logSupabaseError('quest:proof_urls', error);
  }
  return joined;
}

/** Reset all local state back to demo defaults (useful for testing). */
export async function resetLocalData(): Promise<AppData> {
  cache = defaultData();
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(cache));
  return cache;
}

// ---------------------------------------------------------------------------
// Demo mode ("Try Demo") — sample data in an isolated, offline sandbox
// ---------------------------------------------------------------------------

/**
 * Switch to the sample demo: cloud off, a separate hero profile slot, and a
 * pre-paired demo parent. Real accounts are untouched; call `exitDemoSession`
 * to go back. Story and check-in data are seeded by `demoSession.ts`.
 */
export async function startDemoSession(): Promise<AppData> {
  setDemoActive(true);
  supabase = null;
  activeProfileId = DEMO_HERO_ID;
  cache = null;
  const data = buildLegacyDemoAppData(defaultArticles());
  await AsyncStorage.setItem(storageKeyForProfile(DEMO_HERO_ID), JSON.stringify(data));
  const now = new Date().toISOString();
  const extras = buildDemoExtraChildRecords();
  const store: QrLinksStore = {
    childrenByParent: {
      [DEMO_PARENT_ID]: [
        {
          childId: DEMO_HERO_ID,
          nickname: DEMO_HERO_NAME,
          level: getLevel(totalXpFromQuests(data.quests, data.profile.xp_bonus)).level,
          coins: data.profile.coins,
          streakDays: data.profile.streak_days,
          pairedAt: now,
        },
        ...extras.map((e) => e.link),
      ],
    },
    parentsByChild: {
      [DEMO_HERO_ID]: [{ parentId: DEMO_PARENT_ID, name: DEMO_PARENT_NAME, pairedAt: now }],
    },
  };
  await AsyncStorage.setItem(demoScopedKey(QR_LINKS_KEY), JSON.stringify(store));
  await AsyncStorage.setItem(demoScopedKey(CHILD_DATA_KEY), JSON.stringify(extras.map((e) => e.record)));
  cache = data;
  notifyAppDataChanged();
  return data;
}

/** Leave the demo and restore the real (possibly cloud-connected) session state. */
export async function exitDemoSession(): Promise<void> {
  setDemoActive(false);
  supabase = realSupabase;
  activeProfileId = null;
  cache = null;
  notifyAppDataChanged();
}

/**
 * Wipe all demo-scoped AsyncStorage keys and re-hydrate fresh sample data
 * without logging out or touching real Supabase cloud data.
 */
export async function resetDemoData(): Promise<AppData> {
  const prefix = `${APP_VARIANT}_`;
  try {
    const keys = await AsyncStorage.getAllKeys();
    const scopedKeys = keys.filter((k) => k.startsWith(prefix));
    if (scopedKeys.length > 0) {
      await AsyncStorage.multiRemove(scopedKeys);
    }
  } catch {
    await AsyncStorage.removeItem(STORAGE_KEY).catch(() => {});
  }
  cache = null;
  const fresh = await loadAppData();
  const parentId = await getOrCreateAccountId('parent');
  await getPairedChildrenForParent(parentId);
  notifyAppDataChanged();
  return fresh;
}

/** Sync a daily check-in date to Supabase `daily_checkins` (no-op in demo/offline mode). */
export async function syncDailyCheckInToCloud(dateStr: string, xpAwarded = 15): Promise<void> {
  if (!supabase || IS_DEMO_MODE) return;
  try {
    const data = await loadAppData();
    const { error } = await supabase.from('daily_checkins').upsert({
      profile_id: data.profile.id,
      checkin_date: dateStr,
      xp_awarded: xpAwarded,
    });
    if (error) logSupabaseError('checkin:upsert', error);
  } catch (err) {
    logSupabaseError('checkin:upsert', err);
  }
}

/** Fetch check-in dates for the active profile from Supabase `daily_checkins`. */
export async function fetchDailyCheckInsFromCloud(): Promise<string[]> {
  if (!supabase || IS_DEMO_MODE) return [];
  try {
    const data = await loadAppData();
    const { data: rows, error } = await supabase
      .from('daily_checkins')
      .select('checkin_date')
      .eq('profile_id', data.profile.id);
    if (error || !rows) return [];
    return (rows as { checkin_date: string }[]).map((r) => r.checkin_date);
  } catch {
    return [];
  }
}
