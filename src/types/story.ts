/**
 * Story mode types — the Textbook Roadmap feature ("STORY" tab).
 * A SubjectMap holds chapters; each chapter holds sub-chapters with kid
 * explanations, a visual diagram spec, and a boss MCQ quiz per chapter.
 */

export type StorySubject = 'Chinese' | 'Math' | 'English' | 'Science' | string;

export interface StoryDiagramSpec {
  /** Key formula, rule, or visual summary banner (e.g. "Speed = Distance ÷ Time"). */
  equation?: string;
  /** Optional counting-block counts — ONLY used for early-math counting/arithmetic topics. */
  dots?: number[];
  /** Short visual study tip or caption. */
  caption?: string;
}

export interface StorySubChapter {
  id: string;
  /** Label like "2.1". */
  label: string;
  title: string;
  /** Clear, thorough student-friendly explanation (4–6 sentences) teaching the concept. */
  explanation: string;
  /** 3–5 concrete bullet-point key takeaways, rules, steps, or definitions from the section. */
  keyPoints?: string[];
  /** Concrete worked example or real-world example from the chapter. */
  example?: string;
  /** Visual aid rendered on the scroll reader. */
  diagram: StoryDiagramSpec;
  /** True once the child has opened the scroll reader for this sub-chapter. */
  studied: boolean;
}

export interface StoryQuizQuestion {
  prompt: string;
  options: [string, string, string, string];
  correctIndex: 0 | 1 | 2 | 3;
  /** Shown in the mistake recap after the battle. */
  explanation: string;
}

export interface StoryChapter {
  id: string;
  /** Signpost label like "Chap 1". */
  label: string;
  title: string;
  /** Topic plaques shown inside the building (e.g. "Calculus 1"). */
  topics: string[];
  subChapters: StorySubChapter[];
  /** Boss quiz — 5+ questions recommended; HP is split across them. */
  quiz: StoryQuizQuestion[];
  /** True when the boss has been defeated. */
  bossDefeated: boolean;
  /** ISO timestamp when this chapter's boss was defeated. */
  bossDefeatedAt?: string;
}

export interface ClearedBossRecord {
  id: string;
  mapId: string;
  chapterId: string;
  subject: string;
  chapterLabel: string;
  chapterTitle: string;
  rewardCoins: number;
  rewardMins: number;
  clearedAt: string;
}

export interface SubjectMap {
  id: string;
  subject: StorySubject;
  /** Display label e.g. "Math Roadmap". */
  chapters: StoryChapter[];
  createdAt: string;
}

export interface StoryData {
  maps: SubjectMap[];
  /** Persisted history of cleared story chapter boss quizzes (for the Log tab). */
  clearedBosses?: ClearedBossRecord[];
}

/** Background generation job shown as a "downloading app" card on Choose Map. */
export interface GenerationJob {
  id: string;
  subject: string;
  /** Appending to an existing map vs creating a new one. */
  targetMapId: string | null;
  status: 'processing' | 'done' | 'error';
  /** 0..100 fake-but-smooth progress for the downloading-app overlay. */
  progress: number;
  statusText: string;
  /** Chapter count produced when done (for the unlock toast). */
  chapterCount?: number;
  errorMessage?: string;
  /** Labels of uploaded photos that contained no detectable text (e.g. ["Photo 2"]). */
  noTextPhotos?: string[];
  /** True when an uploaded PDF contained no detectable readable text. */
  noTextPdf?: boolean;
}

/** Rewards granted when a boss is defeated. */
export const BOSS_REWARD_COINS = 20;
export const BOSS_REWARD_MINS = 10;
