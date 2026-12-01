/**
 * storageService — unified data layer.
 * Persists everything in AsyncStorage so the app works 100% offline,
 * and mirrors writes to Supabase when EXPO_PUBLIC_SUPABASE_URL and
 * EXPO_PUBLIC_SUPABASE_ANON_KEY are configured. Reads prefer local
 * state for instant loads; Supabase is a background sync target.
 */

import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import * as FileSystem from 'expo-file-system';
import {
  AppData,
  ExpertArticle,
  NpcChapter,
  Profile,
  Quest,
  RewardRule,
} from '../types/database';

const STORAGE_KEY = 'mainquest_app_data_v1';
const DEMO_PROFILE_ID = '00000000-0000-0000-0000-000000000001';

const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL || '';
const SUPABASE_ANON_KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || '';

function initSupabase(): SupabaseClient | null {
  if (SUPABASE_URL && SUPABASE_ANON_KEY) {
    try {
      return createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
    } catch {
      return null;
    }
  }
  return null;
}

const supabase = initSupabase();

export function isSupabaseConfigured(): boolean {
  return supabase !== null;
}

function uid(): string {
  return `${Date.now().toString(16)}-${Math.random().toString(16).slice(2, 10)}`;
}

function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}

function defaultProfile(): Profile {
  return {
    id: DEMO_PROFILE_ID,
    child_name: 'Little Bro',
    parent_pin: '1234',
    coins: 60,
    unlocked_playtime_mins: 30,
    streak_days: 5,
    daily_game_limit_mins: 60,
    active_theme: 'pixel_dark',
    created_at: new Date().toISOString(),
  };
}

function defaultArticles(): ExpertArticle[] {
  return [
    {
      id: 'article-1',
      title: 'Gaming Disorder Recognized by the World Health Organization',
      category: 'Clinical Research',
      summary:
        'In 2019 the WHO officially added "gaming disorder" to the ICD-11: impaired control over gaming, rising priority over daily activities, and continued play despite harm. Only a small minority of players are affected; structured family routines and clear screen-time boundaries are first-line prevention.',
      source_org: 'World Health Organization (WHO)',
      read_time_mins: 6,
    },
    {
      id: 'article-2',
      title: 'Reward Systems Beat Pure Restriction for Healthier Screen Habits',
      category: 'Behavioral Science',
      summary:
        'Research on parental mediation shows that tying game time to completed responsibilities produces better self-regulation than outright bans. Earned playtime turns gaming from a point of conflict into a motivational reward.',
      source_org: 'Journal of Children and Media',
      read_time_mins: 5,
    },
    {
      id: 'article-3',
      title: 'Practical Family Guide: Signs of Problematic Gaming and What To Do',
      category: 'Parent Guide',
      summary:
        'Warning signs: dropping grades, sleep loss, irritability when not gaming, hiding sessions. Set agreed daily limits, keep devices out of bedrooms at night, offer offline alternatives, and use structured reward contracts. Seek professional help when play displaces school, sleep, and friendships for months.',
      source_org: 'Common Sense Media',
      read_time_mins: 7,
    },
  ];
}

function defaultData(): AppData {
  return {
    profile: defaultProfile(),
    quests: [],
    chapters: [],
    rewards: [
      {
        id: uid(),
        profile_id: DEMO_PROFILE_ID,
        title: '30 Extra Minutes of Weekend Gaming',
        cost_coins: 40,
        reward_type: 'playtime',
        playtime_mins: 30,
        is_active: true,
        created_at: new Date().toISOString(),
      },
      {
        id: uid(),
        profile_id: DEMO_PROFILE_ID,
        title: 'Movie Night with the Family',
        cost_coins: 80,
        reward_type: 'real_world',
        playtime_mins: null,
        is_active: true,
        created_at: new Date().toISOString(),
      },
      {
        id: uid(),
        profile_id: DEMO_PROFILE_ID,
        title: 'Choose Friday Dinner Menu',
        cost_coins: 25,
        reward_type: 'real_world',
        playtime_mins: null,
        is_active: true,
        created_at: new Date().toISOString(),
      },
    ],
    articles: defaultArticles(),
  };
}

/** Fire-and-forget Supabase mirror; never blocks or throws. */
async function mirrorToSupabase(data: AppData): Promise<void> {
  if (!supabase) return;
  try {
    await supabase.from('profiles').upsert(data.profile);
    if (data.quests.length) {
      await supabase.from('quests').upsert(data.quests);
    }
    if (data.chapters.length) {
      await supabase.from('npc_chapters').upsert(data.chapters);
    }
    if (data.rewards.length) {
      await supabase.from('reward_rules').upsert(data.rewards);
    }
    await supabase.from('expert_articles').upsert(data.articles);
  } catch {
    // Offline or misconfigured Supabase — local storage remains source of truth.
  }
}

async function persist(data: AppData): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  mirrorToSupabase(data);
}

let cache: AppData | null = null;

/** Load app data: AsyncStorage first, Supabase seed as fallback, defaults last. */
export async function loadAppData(): Promise<AppData> {
  if (cache) return cache;
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (raw) {
      cache = JSON.parse(raw) as AppData;
      return cache;
    }
  } catch {
    // corrupted storage — rebuild below
  }
  if (supabase) {
    try {
      const [{ data: profile }, { data: quests }, { data: chapters }, { data: rewards }, { data: articles }] =
        await Promise.all([
          supabase.from('profiles').select('*').eq('id', DEMO_PROFILE_ID).maybeSingle(),
          supabase.from('quests').select('*').eq('profile_id', DEMO_PROFILE_ID),
          supabase.from('npc_chapters').select('*').eq('profile_id', DEMO_PROFILE_ID),
          supabase.from('reward_rules').select('*').eq('profile_id', DEMO_PROFILE_ID),
          supabase.from('expert_articles').select('*'),
        ]);
      if (profile) {
        cache = {
          profile: profile as Profile,
          quests: (quests ?? []) as Quest[],
          chapters: (chapters ?? []) as NpcChapter[],
          rewards: (rewards ?? []) as RewardRule[],
          articles: (articles?.length ? articles : defaultArticles()) as ExpertArticle[],
        };
        await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(cache));
        return cache;
      }
    } catch {
      // fall through to defaults
    }
  }
  cache = defaultData();
  await persist(cache);
  return cache;
}

// ---------------------------------------------------------------------------
// Profile
// ---------------------------------------------------------------------------

export async function updateProfile(patch: Partial<Profile>): Promise<Profile> {
  const data = await loadAppData();
  data.profile = { ...data.profile, ...patch };
  await persist(data);
  return data.profile;
}

export async function awardCoinsAndMinutes(coins: number, minutes: number): Promise<Profile> {
  const data = await loadAppData();
  data.profile.coins += coins;
  data.profile.unlocked_playtime_mins += minutes;
  await persist(data);
  return data.profile;
}

export async function spendCoins(coins: number): Promise<Profile> {
  const data = await loadAppData();
  data.profile.coins = Math.max(0, data.profile.coins - coins);
  await persist(data);
  return data.profile;
}

// ---------------------------------------------------------------------------
// Quests
// ---------------------------------------------------------------------------

export async function addQuests(quests: Omit<Quest, 'id' | 'profile_id' | 'status' | 'proof_image_url' | 'ai_feedback' | 'created_at'>[]): Promise<Quest[]> {
  const data = await loadAppData();
  const created: Quest[] = quests.map((q) => ({
    ...q,
    id: uid(),
    profile_id: data.profile.id,
    status: 'pending',
    proof_image_url: null,
    ai_feedback: null,
    created_at: new Date().toISOString(),
  }));
  data.quests = [...created, ...data.quests];
  await persist(data);
  return created;
}

export async function updateQuest(questId: string, patch: Partial<Quest>): Promise<void> {
  const data = await loadAppData();
  data.quests = data.quests.map((q) => (q.id === questId ? { ...q, ...patch } : q));
  await persist(data);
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

export async function getRewardRules(): Promise<RewardRule[]> {
  const data = await loadAppData();
  return data.rewards.filter((r) => r.is_active);
}

// ---------------------------------------------------------------------------
// Playtime logs (local-first)
// ---------------------------------------------------------------------------

export async function logPlaytime(
  appPackage: string,
  appName: string,
  minutesUsed: number,
  isOvertime: boolean,
): Promise<void> {
  if (!supabase) return;
  const data = await loadAppData();
  try {
    await supabase.from('playtime_logs').insert({
      profile_id: data.profile.id,
      app_package: appPackage,
      app_name: appName,
      minutes_used: minutesUsed,
      is_overtime: isOvertime,
      logged_date: todayISO(),
    });
  } catch {
    // non-blocking
  }
}

// ---------------------------------------------------------------------------
// Homework proof uploads
// ---------------------------------------------------------------------------

/**
 * Upload a homework proof photo to Supabase Storage (homework-proofs bucket).
 * Returns the public URL when Supabase is configured and the upload succeeds;
 * otherwise returns the local URI so the flow never blocks.
 */
export async function uploadHomeworkProof(localUri: string, questId: string): Promise<string> {
  if (supabase) {
    try {
      const response = await fetch(localUri);
      const blob = await response.blob();
      const ext = localUri.split('.').pop()?.toLowerCase() || 'jpg';
      const path = `${DEMO_PROFILE_ID}/${questId}-${Date.now()}.${ext}`;
      const { error } = await supabase.storage
        .from('homework-proofs')
        .upload(path, blob, { contentType: `image/${ext}`, upsert: true });
      if (!error) {
        const { data } = supabase.storage.from('homework-proofs').getPublicUrl(path);
        if (data?.publicUrl) {
          return data.publicUrl;
        }
      }
    } catch {
      // fall through to local URI
    }
  }
  return localUri;
}

/** Reset all local state back to demo defaults (useful for testing). */
export async function resetLocalData(): Promise<AppData> {
  cache = defaultData();
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(cache));
  return cache;
}
