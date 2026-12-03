/**
 * storyAi — parses textbook content (typed notes, or textbook photos/PDF names)
 * into Story-mode chapters: sub-chapters with kid-friendly explanations,
 * simple visual diagram specs, and per-chapter MCQ boss quizzes.
 * Uses the same OpenAI-compatible ILMU endpoint as ilmuAi; falls back to a
 * structured deterministic generator when offline so testing never blocks.
 */

import { StoryChapter, StoryDiagramSpec, StoryQuizQuestion, StorySubChapter } from '../types/story';

const BASE_URL = process.env.EXPO_PUBLIC_ILMU_API_BASE_URL || 'https://api.ytlailabs.tech/v1';
const API_KEY = process.env.EXPO_PUBLIC_ILMU_API_KEY || '';
const MODEL = process.env.EXPO_PUBLIC_ILMU_MODEL || 'ilmu-text';

interface ParsedChapter {
  title: string;
  topics: string[];
  subChapters: {
    title: string;
    explanation: string;
    equation?: string;
    dots?: number[];
    diagramCaption?: string;
  }[];
  quiz: { prompt: string; options: string[]; correctIndex: number; explanation: string }[];
}

export interface ParsedTextbook {
  chapters: ParsedChapter[];
}

function safeParse<T>(raw: string): T | null {
  try {
    let text = raw.trim().replace(/```[a-zA-Z]*\s*/g, '').replace(/```/g, '');
    const first = text.indexOf('{');
    const last = text.lastIndexOf('}');
    if (first !== -1 && last > first) text = text.slice(first, last + 1);
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}

async function chatCompletion(messages: { role: string; content: string }[], maxTokens: number): Promise<string | null> {
  if (!API_KEY) return null;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 60000);
      const res = await fetch(`${BASE_URL}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${API_KEY}`,
        },
        body: JSON.stringify({ model: MODEL, messages, max_tokens: maxTokens, temperature: 0.6 }),
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (!res.ok) {
        if (res.status >= 400 && res.status < 500) return null;
        throw new Error(`HTTP ${res.status}`);
      }
      const json = (await res.json()) as { choices?: { message?: { content?: string } }[] };
      return json.choices?.[0]?.message?.content ?? null;
    } catch {
      if (attempt === 0) continue;
      return null;
    }
  }
  return null;
}

// ---------------------------------------------------------------------------
// Deterministic offline fallback
// ---------------------------------------------------------------------------

const OFFLINE_CONCEPTS = [
  { word: 'Basics', explanation: 'Start small: learn the symbols and what each one means. Say the name out loud, then point to it in your book.' },
  { word: 'Patterns', explanation: 'Look for things that repeat. When you spot the pattern, the next step is easy to guess.' },
  { word: 'Practice', explanation: 'Try two examples on your own. Making a mistake is fine — it shows what to fix.' },
  { word: 'Challenge', explanation: 'Now mix everything you learned. Hard problems are just small steps stuck together.' },
];

function offlineDiagram(seed: number, index: number): StoryDiagramSpec {
  return {
    equation: `0 + ${'0'.repeat((seed + index) % 3 + 2)} = ${'0'.repeat((seed + index) % 3 + 3)}`,
    dots: [1 + ((seed + index) % 3), 2 + ((seed + index) % 3)],
    caption: 'Count the blocks to see the idea.',
  };
}

function offlineParsed(
  subject: string,
  sourceText: string,
  chapterHints: string[] = [],
): ParsedTextbook {
  const seed = (sourceText || subject).length;
  const topics = ['Reading', 'Vocabulary', 'Practice', 'Challenge'];
  // NotebookLM-style: one generated chapter per detected chapter heading
  // (clamped 1..5); with no hints, fall back to two starter chapters.
  const count = chapterHints.length ? Math.max(1, Math.min(5, chapterHints.length)) : 2;
  return {
    chapters: Array.from({ length: count }, (_, ci) => ({
      title: chapterHints[ci] ?? `${subject} Chapter ${ci + 1}`,
      topics: topics.map((t) => `${t} ${ci + 1}`),
      subChapters: OFFLINE_CONCEPTS.map((c, i) => {
        const d = offlineDiagram(seed, ci * 4 + i);
        return {
          title: `${c.word} ${ci + 1}.${i + 1}`,
          explanation: c.explanation,
          equation: d.equation,
          dots: d.dots,
          diagramCaption: d.caption,
        };
      }),
      quiz: OFFLINE_CONCEPTS.map((c, i) => ({
        prompt: `Which sentence best describes "${c.word}"?`,
        options: [
          c.explanation.slice(0, 60),
          'It means memorizing without thinking',
          'It has nothing to do with practice',
          'It only works for older students',
        ],
        correctIndex: 0,
        explanation: c.explanation,
      })) as StoryQuizQuestion[],
    })),
  };
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Parse textbook content into chapters. `sources` describes what was uploaded:
 * typed text, photo base64 (vision models), and/or a PDF file name + size as
 * context. Falls back to the structured offline generator on any failure.
 */
export async function parseTextbookContent(
  subject: string,
  typedNotes: string,
  photoBase64?: string,
  pdfName?: string,
  chapterHints: string[] = [],
): Promise<{ chapters: StoryChapter[]; usedAi: boolean }> {
  const system =
    'You convert school textbook content into kid-friendly RPG story maps, like a study-guide notebook. ' +
    'Reply ONLY JSON: {"chapters":[{"title":string,"topics":[string],' +
    '"subChapters":[{"title":string,"explanation":string,"equation":string,"dots":[number],"diagramCaption":string}],' +
    '"quiz":[{"prompt":string,"options":[string,string,string,string],"correctIndex":number,"explanation":string}]}]}. ' +
    (chapterHints.length
      ? `The textbook contains ${chapterHints.length} chapters; generate EXACTLY ${chapterHints.length} chapters, keeping their detected titles: ${chapterHints.slice(0, 8).join('; ')}. `
      : 'Make 1-3 chapters. ') +
    'Give each chapter 2-4 subChapters and 4-5 quiz questions. ' +
    'explanation: 2-3 very simple sentences for a young kid. equation: a tiny visual equation like "0 + 00 = 000". dots: small counts to draw as blocks. ' +
    'Keep all language extremely simple and friendly.';
  const userText = [
    typedNotes ? `Typed notes:\n${typedNotes}` : null,
    photoBase64 ? '(A textbook photo is attached — read it.)' : null,
    pdfName ? `Uploaded PDF: ${pdfName}` : null,
    `Subject: ${subject}`,
  ]
    .filter(Boolean)
    .join('\n');

  const raw = await chatCompletion(
    [
      { role: 'system', content: system },
      {
        role: 'user',
        content: photoBase64
          ? [
              { type: 'text', text: userText },
              { type: 'image_url', image_url: { url: `data:image/jpeg;base64,${photoBase64}` } },
            ]
          : userText,
      },
    ] as never,
    2200,
  );

  if (raw) {
    const parsed = safeParse<ParsedTextbook>(raw);
    if (parsed?.chapters?.length) {
      const chapters: StoryChapter[] = parsed.chapters.slice(0, 5).map((c, ci) => ({
        id: '',
        label: `Chap ${ci + 1}`,
        title: c.title?.trim() || `${subject} Chapter ${ci + 1}`,
        topics: (c.topics ?? []).slice(0, 3).map((t) => String(t)),
        subChapters: (c.subChapters ?? []).slice(0, 5).map((s, si) => ({
          id: '',
          label: `${ci + 1}.${si + 1}`,
          title: s.title?.trim() || `Lesson ${si + 1}`,
          explanation: s.explanation?.trim() || 'Read this page slowly and try the example.',
          diagram: {
            equation: s.equation,
            dots: Array.isArray(s.dots) ? s.dots.slice(0, 4) : undefined,
            caption: s.diagramCaption,
          } as StoryDiagramSpec,
          studied: false,
        })),
        quiz: (c.quiz ?? []).slice(0, 6).map((q): StoryQuizQuestion => ({
          prompt: q.prompt,
          options: q.options?.length === 4 ? [q.options[0], q.options[1], q.options[2], q.options[3]] : ['A', 'B', 'C', 'D'],
          correctIndex: Math.max(0, Math.min(3, q.correctIndex ?? 0)) as 0 | 1 | 2 | 3,
          explanation: q.explanation ?? '',
        })),
        bossDefeated: false,
      }));
      const usable = chapters.filter((c) => c.subChapters.length > 0 && c.quiz.length > 0);
      if (usable.length) {
        return { chapters: usable, usedAi: true };
      }
    }
  }

  const fallback = offlineParsed(subject, typedNotes || pdfName || '', chapterHints);
  const chapters: StoryChapter[] = fallback.chapters.map((c, ci) => ({
    id: '',
    label: `Chap ${ci + 1}`,
    title: c.title,
    topics: c.topics,
    subChapters: c.subChapters.map((s, si): StorySubChapter => ({
      id: '',
      label: `${ci + 1}.${si + 1}`,
      title: s.title,
      explanation: s.explanation,
      diagram: offlineDiagram((typedNotes || subject).length, ci * 4 + si),
      studied: false,
    })),
    quiz: c.quiz.map((q): StoryQuizQuestion => ({
      prompt: q.prompt,
      options: [q.options[0], q.options[1], q.options[2], q.options[3]],
      correctIndex: Math.max(0, Math.min(3, q.correctIndex)) as 0 | 1 | 2 | 3,
      explanation: q.explanation,
    })),
    bossDefeated: false,
  }));
  return { chapters, usedAi: false };
}

/**
 * Crash-safe wrapper around parseTextbookContent for background generation
 * jobs: any thrown error (file read, JSON, network) is contained and mapped
 * to the structured offline outline so the flow never rejects.
 */
export async function prepareTextbookChapters(
  subject: string,
  typedNotes: string,
  photoBase64?: string,
  pdfDescription?: string,
  chapterHints: string[] = [],
): Promise<{ chapters: StoryChapter[]; usedAi: boolean }> {
  try {
    return await parseTextbookContent(subject, typedNotes, photoBase64, pdfDescription, chapterHints);
  } catch {
    const fallback = offlineParsed(subject, typedNotes || pdfDescription || subject, chapterHints);
    const chapters: StoryChapter[] = fallback.chapters.map((c, ci) => ({
      id: '',
      label: `Chap ${ci + 1}`,
      title: c.title,
      topics: c.topics,
      subChapters: c.subChapters.map((s, si): StorySubChapter => ({
        id: '',
        label: `${ci + 1}.${si + 1}`,
        title: s.title,
        explanation: s.explanation,
        diagram: offlineDiagram((typedNotes || subject).length, ci * 4 + si),
        studied: false,
      })),
      quiz: c.quiz.map((q): StoryQuizQuestion => ({
        prompt: q.prompt,
        options: [q.options[0], q.options[1], q.options[2], q.options[3]],
        correctIndex: Math.max(0, Math.min(3, q.correctIndex)) as 0 | 1 | 2 | 3,
        explanation: q.explanation,
      })),
      bossDefeated: false,
    }));
    return { chapters, usedAi: false };
  }
}
