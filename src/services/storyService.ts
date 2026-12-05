/**
 * storyService — local-first persistence + Gmail-linked Supabase cloud sync for
 * Story mode maps. Writes persist immediately to AsyncStorage (100% offline
 * capable) and mirror to the `story_maps` table keyed by the child's Gmail
 * `profile_id` so maps, chapters, study notes, and cleared bosses follow the
 * child to any new phone.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { IS_DEMO_MODE, scopedKey } from '../config/appVariant';
import {
  BOSS_REWARD_COINS,
  BOSS_REWARD_MINS,
  ClearedBossRecord,
  StoryChapter,
  StoryData,
  StoryQuizQuestion,
  SubjectMap,
} from '../types/story';
import { cleanNoteText } from '../utils/cleanNoteText';
import { getProfileScope, isDemoActive, profileScopedKey } from './demoMode';
import { getSupabaseClient, loadAppData, logSupabaseError } from './storageService';

export const STORY_KEY = scopedKey('mainquest_story_data_v1');
const STORY_UPDATED_AT_KEY = scopedKey('mainquest_story_updated_at_v1');
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const storyListeners = new Set<() => void>();
const cloudSyncInFlight = new Set<string>();

/** Subscribe to Story data changes (e.g. when a chapter boss is defeated). */
export function subscribeStoryData(listener: () => void): () => void {
  storyListeners.add(listener);
  return () => storyListeners.delete(listener);
}

function uid(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

const DEFAULT_SUBJECTS = ['Chinese', 'Math', 'English', 'Science'];

function emptyChapter(title: string, index: number): StoryChapter {
  return {
    id: uid(),
    label: `Chap ${index + 1}`,
    title,
    topics: [],
    subChapters: [],
    quiz: [],
    bossDefeated: false,
  };
}

/** Seed: the four default subject maps from the sketch, each with one empty chapter. */
function defaultStoryData(): StoryData {
  return {
    maps: DEFAULT_SUBJECTS.map((subject) => ({
      id: uid(),
      subject,
      chapters: [emptyChapter(`${subject} Basics`, 0)],
      createdAt: new Date().toISOString(),
    })),
  };
}

/** Extract explicit textbook chapter number from a title (e.g. "Chapter 6: Periodic Table" -> 6). */
function chapterNumberFromTitle(title: string): number | null {
  const m = /^(?:chapter|ch\.?|chap\.?|unit|lesson|module|part|bab)\s*[.-]?\s*(\d+)\b/i.exec(title.trim());
  if (!m) return null;
  const n = parseInt(m[1], 10);
  return Number.isNaN(n) ? null : n;
}

/** Extract explicit section number from a sub-chapter title (e.g. "6.1 Classification" -> "6.1"). */
function subSectionNumberFromTitle(title: string): string | null {
  const m = /^(\d+\.\d+(?:\.\d+)?)\b/.exec(title.trim());
  return m ? m[1] : null;
}

/** Extract numeric index from a saved `Chap N` label. */
function labelNumber(label?: string): number | null {
  if (!label) return null;
  const m = /(\d+)/.exec(label);
  if (!m) return null;
  const n = parseInt(m[1], 10);
  return Number.isNaN(n) ? null : n;
}

/** Strip a leading "Chapter N:" prefix when re-numbering a colliding uploaded chapter. */
function stripChapterPrefix(title: string): string {
  const stripped = title
    .trim()
    .replace(/^(?:chapter|chap\.?|ch\.?|unit|lesson|module|part|bab)\s*[.-]?\s*\d+\s*[:.\-–—]?\s*/i, '')
    .trim();
  return stripped || title.trim();
}

/** Strip a leading "N.M" section prefix when re-numbering sub-chapters under a new chapter number. */
function stripSubSectionPrefix(title: string): string {
  const stripped = title
    .trim()
    .replace(/^\d+\.\d+(?:\.\d+)?\s*[:.\-–—]?\s*/, '')
    .trim();
  return stripped || title.trim();
}

/**
 * Repair legacy data: empty ids, empty shells, and missing labels.
 * IMPORTANT: Never merge already-saved chapters together on load — each saved
 * chapter (including ones added via "Add Chapter") must remain isolated.
 */
function sanitizeStoryData(data: StoryData): StoryData {
  data.maps = data.maps.map((m) => {
    const nonEmpty = m.chapters.filter((c) => c.subChapters.length > 0 || (c.quiz?.length ?? 0) > 0);
    return {
      ...m,
      id: m.id || uid(),
      chapters: nonEmpty.map((c, i) => {
        const chapNum = labelNumber(c.label) ?? chapterNumberFromTitle(c.title) ?? i + 1;
        const label = c.label?.trim() ? c.label : `Chap ${chapNum}`;
        return {
          ...c,
          id: c.id || uid(),
          label,
          title: cleanNoteText(c.title),
          topics: (c.topics ?? []).map((t) => cleanNoteText(t)).filter(Boolean),
          subChapters: c.subChapters.map((s, si) => ({
            ...s,
            id: s.id || uid(),
            label: s.label?.trim() ? s.label : (subSectionNumberFromTitle(s.title) ?? `${chapNum}.${si + 1}`),
            title: cleanNoteText(s.title),
            explanation: cleanNoteText(s.explanation),
            keyPoints: s.keyPoints ? s.keyPoints.map((kp) => cleanNoteText(kp)).filter(Boolean) : undefined,
            example: s.example ? cleanNoteText(s.example) : undefined,
            diagram: {
              ...s.diagram,
              equation: s.diagram?.equation ? cleanNoteText(s.diagram.equation) : undefined,
              caption: s.diagram?.caption ? cleanNoteText(s.diagram.caption) : '',
            },
          })),
          quiz: (c.quiz ?? []).map((q) => ({
            ...q,
            prompt: cleanNoteText(q.prompt),
            options: [
              cleanNoteText(q.options[0] ?? ''),
              cleanNoteText(q.options[1] ?? ''),
              cleanNoteText(q.options[2] ?? ''),
              cleanNoteText(q.options[3] ?? ''),
            ] as [string, string, string, string],
            explanation: cleanNoteText(q.explanation),
          })),
        };
      }),
    };
  });
  return data;
}

async function resolveCloudProfileId(): Promise<string | null> {
  if (IS_DEMO_MODE || isDemoActive()) return null;
  const scoped = getProfileScope();
  if (scoped && UUID_RE.test(scoped)) return scoped;
  try {
    const appData = await loadAppData();
    const id = appData.profile.id;
    return id && UUID_RE.test(id) ? id : null;
  } catch {
    return null;
  }
}

function hasUploadedStoryContent(data: StoryData): boolean {
  return (data.maps ?? []).some(
    (m) => (m.chapters ?? []).some((c) => c.subChapters.length > 0 || (c.quiz?.length ?? 0) > 0),
  ) || (data.clearedBosses?.length ?? 0) > 0;
}

async function mirrorStoryToSupabase(data: StoryData, updatedAt: string): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase || IS_DEMO_MODE || isDemoActive()) return;
  const profileId = await resolveCloudProfileId();
  if (!profileId) return;
  try {
    const { error } = await supabase
      .from('story_maps')
      .upsert({ profile_id: profileId, data, updated_at: updatedAt }, { onConflict: 'profile_id' });
    if (error) logSupabaseError('story:upsert', error);
  } catch (err) {
    logSupabaseError('story:upsert', err);
  }
}

async function fetchStoryRowFromSupabase(profileId: string): Promise<{ data: StoryData; updatedAt: string } | null> {
  const supabase = getSupabaseClient();
  if (!supabase || IS_DEMO_MODE || isDemoActive()) return null;
  try {
    const { data: row, error } = await supabase
      .from('story_maps')
      .select('data, updated_at')
      .eq('profile_id', profileId)
      .maybeSingle();
    if (error) {
      logSupabaseError('story:fetch', error);
      return null;
    }
    const cloudData = row?.data as StoryData | undefined;
    if (cloudData && Array.isArray(cloudData.maps)) {
      return {
        data: sanitizeStoryData(cloudData),
        updatedAt: typeof row?.updated_at === 'string' ? row.updated_at : new Date().toISOString(),
      };
    }
  } catch (err) {
    logSupabaseError('story:fetch', err);
  }
  return null;
}

/**
 * Pull this Gmail profile's Story Board maps from Supabase and update local
 * cache if the cloud snapshot is newer (or if local has no uploaded chapters yet).
 */
export async function syncStoryFromSupabase(): Promise<StoryData | null> {
  const profileId = await resolveCloudProfileId();
  if (!profileId) return null;
  if (cloudSyncInFlight.has(profileId)) return null;
  cloudSyncInFlight.add(profileId);
  try {
    const cloud = await fetchStoryRowFromSupabase(profileId);
    const localKey = profileScopedKey(STORY_KEY);
    const localTsKey = profileScopedKey(STORY_UPDATED_AT_KEY);
    const [rawLocal, localUpdatedAt] = await Promise.all([
      AsyncStorage.getItem(localKey),
      AsyncStorage.getItem(localTsKey),
    ]);
    const localData = rawLocal ? sanitizeStoryData(JSON.parse(rawLocal) as StoryData) : null;

    if (!cloud) {
      // No cloud row yet: push any existing local Story content up to Supabase.
      if (localData && hasUploadedStoryContent(localData)) {
        const ts = localUpdatedAt || new Date().toISOString();
        void mirrorStoryToSupabase(localData, ts);
      }
      return localData;
    }

    const localHasContent = localData ? hasUploadedStoryContent(localData) : false;
    const cloudHasContent = hasUploadedStoryContent(cloud.data);
    const cloudIsNewer = !localUpdatedAt || cloud.updatedAt > localUpdatedAt;

    if (!localData || (cloudHasContent && (!localHasContent || cloudIsNewer)) || (!localHasContent && cloudIsNewer)) {
      await AsyncStorage.setItem(localKey, JSON.stringify(cloud.data));
      await AsyncStorage.setItem(localTsKey, cloud.updatedAt);
      storyListeners.forEach((fn) => fn());
      return cloud.data;
    }

    // Local is newer with real content — mirror local up to cloud.
    if (localHasContent && localUpdatedAt && localUpdatedAt > cloud.updatedAt) {
      void mirrorStoryToSupabase(localData, localUpdatedAt);
    }
    return localData;
  } catch {
    return null;
  } finally {
    cloudSyncInFlight.delete(profileId);
  }
}

export async function loadStoryData(): Promise<StoryData> {
  const localKey = profileScopedKey(STORY_KEY);
  try {
    const raw = await AsyncStorage.getItem(localKey);
    if (raw) {
      const parsed = JSON.parse(raw) as StoryData;
      if (Array.isArray(parsed.maps)) {
        // Background cloud sync so maps created on another phone appear automatically.
        void syncStoryFromSupabase();
        return sanitizeStoryData(parsed);
      }
    }
  } catch {
    // corrupted — fall through to cloud/defaults
  }

  // First time opening Story on this device for this Gmail: pull from Supabase first.
  const profileId = await resolveCloudProfileId();
  if (profileId) {
    const cloud = await fetchStoryRowFromSupabase(profileId);
    if (cloud) {
      await AsyncStorage.setItem(localKey, JSON.stringify(cloud.data));
      await AsyncStorage.setItem(profileScopedKey(STORY_UPDATED_AT_KEY), cloud.updatedAt);
      return cloud.data;
    }
  }

  const seeded = defaultStoryData();
  await AsyncStorage.setItem(localKey, JSON.stringify(seeded));
  return seeded;
}

async function saveStoryData(data: StoryData): Promise<void> {
  const updatedAt = new Date().toISOString();
  await AsyncStorage.setItem(profileScopedKey(STORY_KEY), JSON.stringify(data));
  await AsyncStorage.setItem(profileScopedKey(STORY_UPDATED_AT_KEY), updatedAt);
  storyListeners.forEach((fn) => fn());
  void mirrorStoryToSupabase(data, updatedAt);
}

async function mutateMaps(
  mapId: string,
  fn: (map: SubjectMap) => SubjectMap,
): Promise<void> {
  const data = await loadStoryData();
  data.maps = data.maps.map((m) => (m.id === mapId ? fn(structuredClone(m)) : m));
  await saveStoryData(data);
}

export async function createSubjectMap(subject: string): Promise<SubjectMap> {
  const data = await loadStoryData();
  const map: SubjectMap = {
    id: uid(),
    subject,
    chapters: [emptyChapter(`${subject} Basics`, 0)],
    createdAt: new Date().toISOString(),
  };
  data.maps = [...data.maps, map];
  await saveStoryData(data);
  return map;
}

export async function deleteSubjectMap(mapId: string): Promise<void> {
  const data = await loadStoryData();
  data.maps = data.maps.filter((m) => m.id !== mapId);
  await saveStoryData(data);
}

export async function renameSubjectMap(mapId: string, newSubject: string): Promise<void> {
  const trimmed = newSubject.trim().slice(0, 24);
  if (!trimmed) return;
  const data = await loadStoryData();
  const target = data.maps.find((m) => m.id === mapId);
  if (target) {
    target.subject = trimmed;
    await saveStoryData(data);
  }
}

/**
 * Merge + dedupe chapters ONLY by explicit chapter number in their title
 * (or exact normalized title when unnumbered) — never by synthetic `Chap N`
 * labels, which previously caused distinct chapters to merge together!
 */
function dedupeStoredChapters<T extends { title: string; label?: string; subChapters: { title: string }[]; quiz?: unknown[] }>(
  chapters: T[],
): T[] {
  const byKey = new Map<string, T>();
  for (const ch of chapters) {
    const explicitNum = chapterNumberFromTitle(ch.title);
    const key =
      explicitNum !== null
        ? `num:${explicitNum}`
        : `title:${ch.title.replace(/\s+/g, ' ').toLowerCase()}`;
    const existing = byKey.get(key);
    if (!existing) {
      byKey.set(key, { ...ch, subChapters: [...ch.subChapters] });
      continue;
    }
    const subMap = new Map<string, T['subChapters'][number]>();
    for (const s of [...existing.subChapters, ...ch.subChapters]) {
      const sk = s.title.replace(/\s+/g, ' ').toLowerCase();
      if (!subMap.has(sk)) subMap.set(sk, s);
    }
    existing.subChapters = Array.from(subMap.values());
    const richer = ch.title.length > existing.title.length ? ch : existing;
    existing.title = richer.title;
    if (richer !== existing && richer.quiz) existing.quiz = richer.quiz;
  }
  const list = Array.from(byKey.values());
  return list.sort((a, b) => {
    const na = chapterNumberFromTitle(a.title) ?? Number.MAX_SAFE_INTEGER;
    const nb = chapterNumberFromTitle(b.title) ?? Number.MAX_SAFE_INTEGER;
    return na - nb;
  });
}

/**
 * Append chapters (parsed from an upload) to an existing subject map.
 * Existing chapters are strictly preserved untouched — newly uploaded notes are
 * NEVER merged into or mixed with old chapters.
 */
export async function appendChapters(
  mapId: string,
  chapters: Omit<StoryChapter, 'id' | 'bossDefeated'>[],
): Promise<void> {
  await mutateMaps(mapId, (map) => {
    // Reject empty shells up front (including default empty starter chapter).
    const existingValid = map.chapters.filter((c) => c.subChapters.length > 0 || (c.quiz?.length ?? 0) > 0);
    const valid = chapters.filter((c) => c.subChapters.length > 0 || (c.quiz && c.quiz.length > 0));
    if (valid.length === 0) return map;

    // Deduplicate ONLY within the newly uploaded batch (e.g. TOC + body in one PDF),
    // never across existing chapters.
    const dedupedIncoming = dedupeStoredChapters(valid);

    const usedChapNums = new Set<number>();
    let maxExistingNum = existingValid.length;
    existingValid.forEach((c, idx) => {
      const n = labelNumber(c.label) ?? chapterNumberFromTitle(c.title) ?? idx + 1;
      usedChapNums.add(n);
      if (n > maxExistingNum) maxExistingNum = n;
    });

    const incoming: StoryChapter[] = dedupedIncoming.map((c, i) => {
      const explicitNum = chapterNumberFromTitle(c.title);
      let chapNum: number;
      let renumbered = false;

      if (existingValid.length === 0) {
        // Brand-new map: preserve real textbook chapter numbers when present.
        chapNum = explicitNum ?? i + 1;
        while (usedChapNums.has(chapNum)) {
          chapNum += 1;
          renumbered = true;
        }
      } else if (explicitNum !== null && !usedChapNums.has(explicitNum)) {
        // Adding to existing map with a non-colliding textbook chapter number.
        chapNum = explicitNum;
      } else {
        // Adding to existing map with no number or a colliding chapter number:
        // assign a strictly new chapter number so it stays completely separate.
        maxExistingNum += 1;
        chapNum = maxExistingNum;
        renumbered = true;
      }

      usedChapNums.add(chapNum);
      if (chapNum > maxExistingNum) maxExistingNum = chapNum;

      const cleanTitle = renumbered ? stripChapterPrefix(c.title) : c.title;
      const rawSubs =
        c.subChapters.length > 0
          ? c.subChapters
          : [
              {
                label: `${chapNum}.1`,
                title: `${cleanTitle} — Overview`,
                explanation: `This chapter covers ${cleanTitle}. Read it slowly and try the examples in your book.`,
                diagram: { caption: 'Overview of the chapter.' },
                studied: false,
              },
            ];

      return {
        ...c,
        title: cleanTitle,
        id: uid(),
        label: `Chap ${chapNum}`,
        subChapters: rawSubs.map((s, si) => {
          const cleanSubTitle = renumbered ? stripSubSectionPrefix(s.title) : s.title;
          const explicitSubLabel = renumbered ? null : subSectionNumberFromTitle(cleanSubTitle);
          const aiSubLabel = s.label?.trim();
          const matchingAiSubLabel =
            !renumbered && aiSubLabel && aiSubLabel.startsWith(`${chapNum}.`) ? aiSubLabel : null;
          return {
            ...s,
            title: cleanSubTitle,
            id: uid(),
            label: explicitSubLabel ?? matchingAiSubLabel ?? `${chapNum}.${si + 1}`,
          };
        }),
        bossDefeated: false,
      };
    });

    // Pure append: old chapters stay untouched and new chapters only appear as newly created chapters.
    map.chapters = [...existingValid, ...incoming];
    return map;
  });
}

/** Mark one sub-chapter studied (called when the scroll reader is viewed). */
export async function markSubChapterStudied(mapId: string, chapterId: string, subId: string): Promise<void> {
  await mutateMaps(mapId, (map) => {
    const chapter = map.chapters.find((c) => c.id === chapterId);
    const sub = chapter?.subChapters.find((s) => s.id === subId);
    if (sub) sub.studied = true;
    return map;
  });
}

export async function markBossDefeated(mapId: string, chapterId: string): Promise<void> {
  const data = await loadStoryData();
  const now = new Date().toISOString();
  let clearedEntry: ClearedBossRecord | null = null;

  data.maps = data.maps.map((m) => {
    if (m.id !== mapId) return m;
    const copy = structuredClone(m);
    const chapter = copy.chapters.find((c) => c.id === chapterId);
    if (chapter) {
      chapter.bossDefeated = true;
      chapter.bossDefeatedAt = now;
      clearedEntry = {
        id: `boss-${chapter.id}`,
        mapId: copy.id,
        chapterId: chapter.id,
        subject: copy.subject,
        chapterLabel: chapter.label,
        chapterTitle: cleanNoteText(chapter.title),
        rewardCoins: BOSS_REWARD_COINS,
        rewardMins: BOSS_REWARD_MINS,
        clearedAt: now,
      };
    }
    return copy;
  });

  if (clearedEntry) {
    const entry: ClearedBossRecord = clearedEntry;
    const existing = Array.isArray(data.clearedBosses) ? data.clearedBosses : [];
    const filtered = existing.filter((r) => r.chapterId !== entry.chapterId);
    data.clearedBosses = [entry, ...filtered];
  }

  await saveStoryData(data);
}

/**
 * Return every cleared story chapter boss quiz — combining both persisted
 * `clearedBosses` history and any older chapters already marked `bossDefeated`
 * inside `data.maps`, deduplicated by `chapterId` and sorted newest first.
 */
export function getClearedStoryStages(data: StoryData): ClearedBossRecord[] {
  const byChapterId = new Map<string, ClearedBossRecord>();

  for (const rec of data.clearedBosses ?? []) {
    if (!rec?.chapterId) continue;
    byChapterId.set(rec.chapterId, {
      ...rec,
      chapterTitle: cleanNoteText(rec.chapterTitle),
    });
  }

  for (const map of data.maps ?? []) {
    for (const ch of map.chapters ?? []) {
      if (!ch.bossDefeated) continue;
      const existing = byChapterId.get(ch.id);
      if (existing) {
        byChapterId.set(ch.id, {
          ...existing,
          subject: map.subject,
          chapterLabel: ch.label,
          chapterTitle: cleanNoteText(ch.title),
          clearedAt: ch.bossDefeatedAt ?? existing.clearedAt,
        });
      } else {
        byChapterId.set(ch.id, {
          id: `boss-${ch.id}`,
          mapId: map.id,
          chapterId: ch.id,
          subject: map.subject,
          chapterLabel: ch.label,
          chapterTitle: cleanNoteText(ch.title),
          rewardCoins: BOSS_REWARD_COINS,
          rewardMins: BOSS_REWARD_MINS,
          clearedAt: ch.bossDefeatedAt ?? map.createdAt ?? '',
        });
      }
    }
  }

  return Array.from(byChapterId.values()).sort((a, b) => (a.clearedAt < b.clearedAt ? 1 : -1));
}

/** True when every sub-chapter in the chapter has been studied. */
export function allSubChaptersStudied(chapter: StoryChapter): boolean {
  return chapter.subChapters.length > 0 && chapter.subChapters.every((s) => s.studied);
}

/** Shuffle quiz questions (Fisher–Yates) for Replay. */
export function shuffleQuiz(quiz: StoryQuizQuestion[]): StoryQuizQuestion[] {
  const copy = [...quiz];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
