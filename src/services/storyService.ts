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

/** Repair legacy data: any chapter/sub-chapter with an empty id gets a fresh one. */
function sanitizeStoryData(data: StoryData): StoryData {
  data.maps = data.maps.map((m) => ({
    ...m,
    id: m.id || uid(),
    chapters: m.chapters.map((c) => ({
      ...c,
      id: c.id || uid(),
      subChapters: c.subChapters.map((s) => ({ ...s, id: s.id || uid() })),
    })),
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

/** Append chapters (parsed from an upload) to an existing subject map. */
export async function appendChapters(
  mapId: string,
  chapters: Omit<StoryChapter, 'id' | 'bossDefeated'>[],
): Promise<void> {
  await mutateMaps(mapId, (map) => {
    const start = map.chapters.length;
    map.chapters = [
      ...map.chapters,
      ...chapters.map((c, i) => ({
        ...c,
        id: uid(),
        label: c.label || `Chap ${start + i + 1}`,
        // Parsed chapters arrive with placeholder empty ids — assign real
        // unique ids to every nested sub-chapter (used as React keys).
        subChapters: c.subChapters.map((s) => ({ ...s, id: uid() })),
        bossDefeated: false,
      })),
    ];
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
