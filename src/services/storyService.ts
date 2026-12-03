/**
 * storyService — local-first persistence for Story mode maps.
 * Kept separate from the main AppData storage key so the story feature can
 * evolve without touching the quest/profile schema. AsyncStorage only (no
 * Supabase mirroring yet) — fully offline-capable.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { StoryChapter, StoryData, StoryQuizQuestion, SubjectMap } from '../types/story';

const STORY_KEY = 'mainquest_story_data_v1';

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

/** Repair legacy data: empty ids, duplicate "Chap 1"s, and empty chapters. */
function sanitizeStoryData(data: StoryData): StoryData {
  data.maps = data.maps.map((m) => ({
    ...m,
    id: m.id || uid(),
    // Dedupe duplicate chapters (TOC+body double detection) and re-label in
    // ascending order so old saved maps heal on load.
    chapters: dedupeStoredChapters(m.chapters).map((c, i) => ({
      ...c,
      id: c.id || uid(),
      label: `Chap ${i + 1}`,
      subChapters: c.subChapters.map((s) => ({ ...s, id: s.id || uid() })),
    })).filter((c) => c.subChapters.length > 0 || (c.quiz?.length ?? 0) > 0),
  }));
  return data;
}

export async function loadStoryData(): Promise<StoryData> {
  try {
    const raw = await AsyncStorage.getItem(STORY_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as StoryData;
      if (Array.isArray(parsed.maps)) return sanitizeStoryData(parsed);
    }
  } catch {
    // corrupted — fall through to defaults
  }
  const seeded = defaultStoryData();
  await AsyncStorage.setItem(STORY_KEY, JSON.stringify(seeded));
  return seeded;
}

async function saveStoryData(data: StoryData): Promise<void> {
  await AsyncStorage.setItem(STORY_KEY, JSON.stringify(data));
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

/**
 * Merge + dedupe chapters by normalized chapter number / title, in ascending
 * order. Duplicate "Chap 1" entries (TOC + body detection, repeated uploads)
 * fold into ONE entry whose sub-chapters are concatenated and de-duplicated
 * by title; chapters with no valid sub-chapters are rejected entirely (after
 * the overview repair below, this can only happen for truly empty shells).
 */
function dedupeStoredChapters<T extends { title: string; label?: string; subChapters: { title: string }[]; quiz?: unknown[] }>(
  chapters: T[],
): T[] {
  const numRe = /^(chapter|ch\.?|unit|lesson|module|part)\s*[.-]?\s*(\d+)|^chap\s*(\d+)/i;
  const byKey = new Map<string, T>();
  for (const ch of chapters) {
    const m = numRe.exec(ch.title) ?? (ch.label ? /^chap\s*(\d+)/i.exec(ch.label) : null);
    const key = m
      ? `num:${m[2] ?? m[3]}`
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
  // Ascending chapter-number order, unnumbered after, in first-seen order.
  const list = Array.from(byKey.values());
  return list.sort((a, b) => {
    const ma = numRe.exec(a.title) ?? (a.label ? /^chap\s*(\d+)/i.exec(a.label) : null);
    const mb = numRe.exec(b.title) ?? (b.label ? /^chap\s*(\d+)/i.exec(b.label) : null);
    const na = ma ? parseInt(ma[2] ?? ma[3]!, 10) : Number.MAX_SAFE_INTEGER;
    const nb = mb ? parseInt(mb[2] ?? mb[3]!, 10) : Number.MAX_SAFE_INTEGER;
    return na - nb;
  });
}

/** Append chapters (parsed from an upload) to an existing subject map. */
export async function appendChapters(
  mapId: string,
  chapters: Omit<StoryChapter, 'id' | 'bossDefeated'>[],
): Promise<void> {
  await mutateMaps(mapId, (map) => {
    // Reject empty shells up front: a chapter with no sub-chapters AND no
    // quiz never reaches storage (fixes the circled empty "Chap 1").
    const valid = chapters.filter((c) => c.subChapters.length > 0 || (c.quiz && c.quiz.length > 0));
    const start = map.chapters.length;
    const incoming = valid.map((c, i) => ({
      ...c,
      id: uid(),
      label: c.label || `Chap ${start + i + 1}`,
      // Parsed chapters arrive with placeholder empty ids — assign real
      // unique ids to every nested sub-chapter (used as React keys).
      subChapters: (c.subChapters.length > 0
        ? c.subChapters
        : [
            {
              label: `${start + i + 1}.1`,
              title: `${c.title} — Overview`,
              explanation: `This chapter covers ${c.title}. Read it slowly and try the examples in your book.`,
              diagram: { caption: 'Overview of the chapter.' },
              studied: false,
            },
          ]
      ).map((s) => ({ ...s, id: uid() })),
      bossDefeated: false,
    }));
    // Merge with existing chapters too: a repeated upload of the same PDF
    // updates/merges instead of piling up duplicate "Chap 1" checkpoints.
    map.chapters = dedupeStoredChapters([...map.chapters, ...incoming]).map((c, i) => ({
      ...c,
      label: `Chap ${i + 1}`,
    }));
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
  await mutateMaps(mapId, (map) => {
    const chapter = map.chapters.find((c) => c.id === chapterId);
    if (chapter) chapter.bossDefeated = true;
    return map;
  });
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
