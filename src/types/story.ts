/**
 * Story mode types — the Textbook Roadmap feature ("STORY" tab).
 * A SubjectMap holds chapters; each chapter holds sub-chapters with kid
 * explanations, a visual diagram spec, and a boss MCQ quiz per chapter.
 */

export type StorySubject = 'Chinese' | 'Math' | 'English' | 'Science' | string;

export interface StoryDiagramSpec {
  /** Simple text equation shown big, e.g. "0 + 00 = 000". */
  equation?: string;
  /** Dot-block illustration counts, e.g. [1, 2, 3]. */
  dots?: number[];
  /** Caption under the visual. */
  caption?: string;
}

export interface StorySubChapter {
  id: string;
  /** Label like "2.1". */
  label: string;
  title: string;
  /** Kid-friendly concept explanation (2–4 short sentences). */
  explanation: string;
  /** Visual aid rendered as pixel blocks on the scroll reader. */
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
}

/** Rewards granted when a boss is defeated. */
export const BOSS_REWARD_COINS = 20;
export const BOSS_REWARD_MINS = 10;
