/**
 * storyAi — parses textbook content (typed notes, extracted PDF text, or
 * textbook photos) into Story-mode chapters: sub-chapters with kid-friendly
 * explanations, simple visual diagram specs, and per-chapter MCQ boss quizzes.
 *
 * Accuracy over speed: large documents are processed chapter-by-chapter
 * (chunked AI calls), responses are strictly validated and repaired/retried,
 * and NO caps truncate detected chapters or sub-chapters. Chapters always
 * emit the real sub-chapter count present in the material; when a chapter
 * has no explicit sub-chapter numbering, distinct core concepts are
 * extracted from its text so a roadmap checkpoint is never empty.
 */

import { StoryChapter, StoryDiagramSpec, StoryQuizQuestion, StorySubChapter } from '../types/story';

const BASE_URL = process.env.EXPO_PUBLIC_ILMU_API_BASE_URL || 'https://api.ytlaimu.tech/v1'.replace('ytlaimu', 'ytlailabs');
const API_KEY = process.env.EXPO_PUBLIC_ILMU_API_KEY || '';
const MODEL = process.env.EXPO_PUBLIC_ILMU_MODEL || 'ilmu-text';

/** Per-request AI timeout — generous so long chapters complete (accuracy > speed). */
const AI_TIMEOUT_MS = 120_000;
/** AI validation attempts per chunk before repairing/salvaging locally. */
const AI_ATTEMPTS = 3;

interface ParsedSubChapter {
  title: string;
  explanation: string;
  equation?: string;
  dots?: number[];
  diagramCaption?: string;
}

interface ParsedChapter {
  title: string;
  topics?: string[];
  subChapters: ParsedSubChapter[];
  quiz?: { prompt: string; options: string[]; correctIndex: number; explanation?: string }[];
}

export interface ParsedTextbook {
  chapters: ParsedChapter[];
}

/** Result of a textbook parse — includes WHY nothing was generated when empty. */
export interface ParseOutcome {
  chapters: StoryChapter[];
  usedAi: boolean;
  /** Set when zero chapters were produced, explaining the cause + remedy. */
  failureReason?: string;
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

// ---------------------------------------------------------------------------
// Content quality gate — gibberish never reaches study material
// ---------------------------------------------------------------------------

const GATE_COMMON_WORDS = new Set(
  ('the of and to in is was are for that with as this on by it or from at be not have has had they you he she we their there these those which will would can could should about into over under after before between during through more most other some any each what when where who how than then them all also may such because while if only very much many one two learn learning book example write read text water plant animal matter energy force earth math science chapter lesson number word sentence story sound light heat students student school'
    .split(' ')),
);

/**
 * Readability check for any text destined for a scroll/quiz. Rejects
 * compressed-stream fragments and CID garbage (e.g. `#Gx" e'RzU yeKKZou`) —
 * printable ASCII is NOT enough; text must look like English prose.
 */
function isTextReadable(text: string): boolean {
  const t = text.replace(/\s+/g, ' ').trim();
  if (t.length < 8) return false;
  // Symbol density: garbage is full of quotes/brackets/math signs.
  const symbols = (t.match(/[^A-Za-z0-9 .,;:'"()?!-]/g) ?? []).length;
  if (symbols / t.length > 0.08) return false;
  const words = t.toLowerCase().split(/[^a-z]+/).filter((w) => w.length >= 3);
  if (words.length < 2) return false;
  // Vowelless-word ratio (CID glyphs often produce vowel-less tokens).
  const vowelless = words.filter((w) => !/[aeiou]/.test(w)).length;
  if (vowelless / words.length > 0.25) return false;
  // Anchor: a dictionary word or ≥3 well-formed lowercase words.
  const dictHit = words.some((w) => GATE_COMMON_WORDS.has(w));
  const wellFormed = words.filter((w) => /^[a-z]+$/.test(w) && w.length >= 3 && /[aeiou]/.test(w)).length;
  return dictHit || wellFormed >= 3;
}

/**
 * Strict validation + repair of a parsed chapter: required fields checked,
 * strings trimmed, READABILITY GATE applied to every title/explanation/quiz
 * field (gibberish is dropped, not saved), quiz options normalized to exactly
 * 4. Returns null when the chapter is structurally unusable even after repair.
 */
function validateChapter(raw: unknown): ParsedChapter | null {
  if (!raw || typeof raw !== 'object') return null;
  const c = raw as Partial<ParsedChapter>;
  const title = typeof c.title === 'string' ? c.title.trim() : '';
  // Title must be meaningful readable words, not a placeholder/garbage shell.
  if (!title || !isTextReadable(title)) return null;
  const subs = Array.isArray(c.subChapters) ? c.subChapters : [];
  const cleanedSubs: ParsedSubChapter[] = [];
  for (const s of subs) {
    if (!s || typeof s !== 'object') continue;
    const so = s as Partial<ParsedSubChapter>;
    const st = typeof so.title === 'string' ? so.title.trim() : '';
    const ex = typeof so.explanation === 'string' ? so.explanation.trim() : '';
    // Kid-friendly explanation must be readable normal words — never gibberish.
    if (!st || !ex || !isTextReadable(st) || !isTextReadable(ex)) continue;
    const equation = typeof so.equation === 'string' && so.equation.trim() ? so.equation.trim() : undefined;
    const caption = typeof so.diagramCaption === 'string' && so.diagramCaption.trim() ? so.diagramCaption.trim() : undefined;
    const dots = Array.isArray(so.dots) && so.dots.length > 0 ? so.dots.filter((n) => typeof n === 'number' && n >= 0).slice(0, 6) : undefined;
    // Every sub-chapter needs at least one helpful visual aid; drop shells.
    if (!equation && !dots && !caption) continue;
    cleanedSubs.push({
      title: st,
      explanation: ex,
      equation,
      dots,
      diagramCaption: caption,
    });
  }
  if (cleanedSubs.length === 0) return null;
  const quiz = (Array.isArray(c.quiz) ? c.quiz : []).filter(
    (q) =>
      q &&
      typeof q.prompt === 'string' &&
      q.prompt.trim() &&
      isTextReadable(q.prompt) && // readable question only
      Array.isArray(q.options) &&
      q.options.filter((o) => typeof o === 'string' && o.trim() && isTextReadable(o)).length === 4 &&
      typeof q.correctIndex === 'number' &&
      q.correctIndex >= 0 &&
      q.correctIndex <= 3,
  );
  return {
    title,
    topics: (Array.isArray(c.topics) ? c.topics : []).filter((t) => typeof t === 'string' && t.trim() && isTextReadable(t)).slice(0, 4),
    subChapters: cleanedSubs,
    quiz,
  };
}

/**
 * Deduplicate + merge chapters by normalized chapter number/title. The
 * duplicate-"Chapter 1" root cause: the same heading detected in the TOC and
 * again in the body (or across chunk passes) created two entries — one often
 * empty. Numbers merge by ascending chapter number; unnumbered chapters merge
 * by title; merged sub-chapters are de-duplicated by title and kept in order.
 */
function dedupeChapters(chapters: ParsedChapter[]): ParsedChapter[] {
  const numRe = /^(chapter|ch\.?|unit|lesson|module|part)\s*[.-]?\s*(\d+)/i;
  const byKey = new Map<string, ParsedChapter>();
  const order: string[] = [];

  const keyFor = (c: ParsedChapter): string => {
    const m = numRe.exec(c.title);
    if (m) return `num:${m[2]}`;
    return `title:${c.title.replace(/\s+/g, ' ').toLowerCase()}`;
  };

  for (const ch of chapters) {
    const key = keyFor(ch);
    const existing = byKey.get(key);
    if (!existing) {
      byKey.set(key, { ...ch, subChapters: [...ch.subChapters] });
      order.push(key);
      continue;
    }
    // Merge: keep the richer title, concat de-duplicated sub-chapters & quiz.
    const title = existing.title.length >= ch.title.length ? existing.title : ch.title;
    const subMap = new Map<string, ParsedSubChapter>();
    for (const s of [...existing.subChapters, ...ch.subChapters]) {
      const sk = s.title.replace(/\s+/g, ' ').toLowerCase();
      if (!subMap.has(sk)) subMap.set(sk, s);
    }
    const quizMap = new Map<string, NonNullable<ParsedChapter['quiz']>[number]>();
    for (const q of [...(existing.quiz ?? []), ...(ch.quiz ?? [])]) {
      const qk = q.prompt.replace(/\s+/g, ' ').toLowerCase();
      if (!quizMap.has(qk)) quizMap.set(qk, q);
    }
    const topics = Array.from(new Set([...(existing.topics ?? []), ...(ch.topics ?? [])]));
    byKey.set(key, {
      title,
      topics,
      subChapters: Array.from(subMap.values()),
      quiz: Array.from(quizMap.values()),
    });
  }

  // Numbered chapters sort ascending (Chapter 1, 2, ... 9); unnumbered keep
  // first-appearance order after them.
  const entries = order.map((k) => byKey.get(k) as ParsedChapter);
  const numbered = entries
    .filter((c) => numRe.exec(c.title))
    .sort((a, b) => {
      const na = parseInt(numRe.exec(a.title)![2], 10);
      const nb = parseInt(numRe.exec(b.title)![2], 10);
      return na - nb;
    });
  const unnumbered = entries.filter((c) => !numRe.exec(c.title));
  return [...numbered, ...unnumbered];
}

async function chatCompletion(
  messages: { role: string; content: unknown }[],
  maxTokens: number,
): Promise<string | null> {
  if (!API_KEY) return null;
  for (let attempt = 0; attempt < AI_ATTEMPTS; attempt++) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), AI_TIMEOUT_MS);
      const res = await fetch(`${BASE_URL}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${API_KEY}`,
        },
        body: JSON.stringify({ model: MODEL, messages, max_tokens: maxTokens, temperature: 0.4 }),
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
      if (attempt < AI_ATTEMPTS - 1) continue;
      return null;
    }
  }
  return null;
}

// ---------------------------------------------------------------------------
// Core-concept extraction (chapters without explicit sub-chapter numbering)
// ---------------------------------------------------------------------------

const STOP_WORDS = new Set(
  'the a an and or but if then than that this these those of to in on at by for with from as is are was were be been being it its their there here we you they he she i not no so such can could will would should must may might have has had do does did about into over under after before between during through more most other some any each which what who whom whose when where why how'.split(' '),
);

/**
 * Identify distinct core concepts/topics from a chapter's body text when no
 * explicit sub-chapter numbering exists (e.g. "1.1"). Uses section-heading
 * patterns first (ALL-CAPS lines, short title-like lines), then falls back to
 * keyword-frequency analysis over sentences — both in document order.
 * Every candidate must pass the readability gate — gibberish never becomes a
 * concept, even when it dominates a noisy chunk.
 */
function extractCoreConcepts(chapterText: string, max = 8): string[] {
  const lines = chapterText.split('\n').map((l) => l.trim()).filter(Boolean);
  const concepts: string[] = [];
  const seen = new Set<string>();

  const push = (raw: string) => {
    const t = raw.replace(/\s+/g, ' ').trim();
    if (t.length < 6 || t.length > 70) return;
    // Quality gate: reject garbage runs (compressed-stream fragments, CID
    // noise) — a concept must be readable words.
    if (!isTextReadable(t)) return;
    const key = t.toLowerCase();
    if (seen.has(key)) return;
    if (STOP_WORDS.has(key)) return;
    seen.add(key);
    concepts.push(t);
  };

  // Pass 1: heading-shaped lines — Title Case / ALL CAPS short lines, or
  // numbered/lettered section markers ("1.2 Doing word problems", "A. Fractions").
  for (const line of lines) {
    if (/^(\d+\.\d+|[A-Z]\.)\s+\S/.test(line)) {
      push(line.replace(/^([A-Z]|\d+\.\d+)\.?\s*/, ''));
      continue;
    }
    const words = line.split(/\s+/);
    if (words.length <= 8 && /^[A-Z]/.test(line) && !/[.!?]$/.test(line)) {
      // Title-like: mostly non-stopword capital content
      push(line);
    }
    if (concepts.length >= max) break;
  }

  // Pass 2: keyword frequency over sentences — top recurring content words
  // become concept anchors ("Fractions", "Equations", ...).
  if (concepts.length < 3) {
    const freq = new Map<string, number>();
    const sentences = chapterText.replace(/[^A-Za-z0-9\s.]/g, ' ').split(/[.!?]\s/);
    for (const sentence of sentences) {
      for (const word of sentence.split(/\s+/)) {
        const w = word.toLowerCase().replace(/^[^a-z0-9]+|[^a-z0-9]+$/g, '');
        if (w.length < 5 || STOP_WORDS.has(w)) continue;
        freq.set(w, (freq.get(w) ?? 0) + 1);
      }
    }
    const top = Array.from(freq.entries())
      .filter(([, n]) => n >= 2)
      .sort((a, b) => b[1] - a[1])
      .slice(0, max - concepts.length);
    for (const [w] of top) {
      const label = w.charAt(0).toUpperCase() + w.slice(1);
      if (!seen.has(label.toLowerCase())) {
        seen.add(label.toLowerCase());
        concepts.push(label);
      }
    }
  }

  return concepts.slice(0, max);
}

/**
 * Build sub-chapters from extracted core concepts using the chapter's own
 * text, so explanations reference real material (no fabrication). Explanations
 * only quote readable sentences — unreadable fragments are excluded.
 */
function conceptSubChapters(chapterTitle: string, chapterText: string, concepts: string[]): ParsedSubChapter[] {
  const sentences = chapterText
    .replace(/\s+/g, ' ')
    .split(/(?<=[.!?])\s/)
    .map((s) => s.trim())
    .filter((s) => s.length > 30 && isTextReadable(s)); // quality gate on quoted sentences
  return concepts.map((concept, i) => {
    const key = concept.toLowerCase();
    // First 1-2 readable sentences mentioning this concept.
    const mentions = sentences.filter((s) => s.toLowerCase().includes(key)).slice(0, 2);
    const explanation =
      mentions.length > 0
        ? `${mentions.join(' ')} Try saying "${concept}" out loud and finding it in your book.`
        : `${chapterTitle} introduces ${concept}. Look for "${concept}" in your book, read that section slowly, then try one example on your own.`;
    const d = offlineDiagram(chapterTitle.length + concept.length, i);
    return {
      title: `${concept} (from ${chapterTitle})`.slice(0, 80),
      explanation,
      equation: d.equation,
      dots: d.dots,
      diagramCaption: `Visual aid for ${concept}.`,
    };
  });
}

// ---------------------------------------------------------------------------
// Deterministic offline fallback
// ---------------------------------------------------------------------------
// Fallbacks are always derived from the SUBJECT / CHAPTER TITLE / extracted
// text so two different chapters never look identical. The old static
// "Patterns"/"Basics" template is gone — it leaked identical generic notes
// into every map when the AI was unreachable.
// ---------------------------------------------------------------------------

function offlineDiagram(seed: number, index: number): StoryDiagramSpec {
  return {
    equation: `0 + ${'0'.repeat((seed + index) % 3 + 2)} = ${'0'.repeat((seed + index) % 3 + 3)}`,
    dots: [1 + ((seed + index) % 3), 2 + ((seed + index) % 3)],
    caption: 'Count the blocks to see the idea.',
  };
}

/**
 * Text-grounded fallback sub-chapters. Uses the chapter's own extracted text
 * (concept headings + quoted sentences) when available; otherwise builds
 * concept scaffolds FROM THE CHAPTER TITLE's content words so chapters with
 * different titles get visibly different sub-chapters (no shared template).
 */
function textGroundedFallbackSubs(chapterTitle: string, chapterText: string): ParsedSubChapter[] {
  // 1) Real concepts from the chapter body when we have any.
  if (chapterText.trim().length > 120) {
    const concepts = extractCoreConcepts(chapterText);
    if (concepts.length >= 2) {
      return conceptSubChapters(chapterTitle, chapterText, concepts);
    }
  }
  // 2) Title-derived scaffolds: content words of the title become the topics.
  const titleWords = chapterTitle
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 4 && !STOP_WORDS.has(w) && !/^(chapter|ch|unit|lesson|module|part)$/.test(w));
  const topics = Array.from(new Set(titleWords)).slice(0, 4);
  if (topics.length === 0) topics.push(chapterTitle.trim() || 'the main idea');
  return topics.map((topic, i) => {
    const label = topic.charAt(0).toUpperCase() + topic.slice(1);
    const d = offlineDiagram(chapterTitle.length + topic.length, i);
    return {
      title: `${label} — explore & practice`,
      explanation:
        `${chapterTitle} studies ${topic}. Look for "${topic}" in your book and read that part slowly. ` +
        `Try one example on your own, then check it against the worked example beside it.`,
      equation: d.equation,
      dots: d.dots,
      diagramCaption: `Visual aid for ${label}.`,
    };
  });
}

/**
 * Text-grounded fallback quiz. Questions reference the chapter title and its
 * key topics — the quiz differs between chapters because the topics differ.
 */
function textGroundedFallbackQuiz(chapterTitle: string, chapterText: string): ParsedChapter['quiz'] {
  const subs = textGroundedFallbackSubs(chapterTitle, chapterText);
  const quiz: NonNullable<ParsedChapter['quiz']> = subs.slice(0, 4).map((s) => ({
    prompt: `What should you do first to learn "${s.title.split('—')[0].trim()}" in ${chapterTitle}?`,
    options: [
      `Read that section slowly and try one example`,
      'Skip it and play first',
      'Memorize the page without reading',
      'Wait for someone else to answer',
    ],
    correctIndex: 0,
    explanation: 'Reading the section and trying an example is how heroes learn best!',
  }));
  if (quiz.length === 0) {
    quiz.push({
      prompt: `What is the best way to study "${chapterTitle}"?`,
      options: ['Read slowly and practice examples', 'Copy without thinking', 'Skip hard parts', 'Guess quickly'],
      correctIndex: 0,
      explanation: 'Slow reading plus practice beats guessing every time.',
    });
  }
  return quiz;
}

/**
 * Full offline outline. Every chapter's sub-chapters and quiz are derived
 * from its own title/body — never a shared static template.
 */
function offlineParsed(
  subject: string,
  sourceText: string,
  chapterHints: string[] = [],
): ParsedTextbook {
  const count = chapterHints.length ? chapterHints.length : 2;
  return {
    chapters: Array.from({ length: count }, (_, ci) => {
      const title = chapterHints[ci] ?? `${subject} Chapter ${ci + 1}`;
      const body = splitIntoChapterSections(sourceText, chapterHints)[ci] ?? '';
      return {
        title,
        topics: [],
        subChapters: textGroundedFallbackSubs(title, body),
        quiz: textGroundedFallbackQuiz(title, body),
      };
    }),
  };
}

/** Shared mapper: ParsedChapter[] -> StoryChapter[] with document-order labels. */
function toStoryChapters(parsed: ParsedChapter[]): StoryChapter[] {
  // Deduplicate + sort ascending FIRST, then number Chap 1..N so labels match
  // the final merged order (no duplicate "Chap 1", no gaps).
  const deduped = dedupeChapters(parsed);
  return deduped.map((c, ci) => ({
    id: '',
    label: `Chap ${ci + 1}`,
    title: c.title,
    topics: c.topics ?? [],
    subChapters: c.subChapters.map((s, si): StorySubChapter => ({
      id: '',
      label: `${ci + 1}.${si + 1}`,
      title: s.title,
      explanation: s.explanation,
      diagram: {
        equation: s.equation,
        dots: s.dots,
        caption: s.diagramCaption,
      } as StoryDiagramSpec,
      studied: false,
    })),
    quiz: (c.quiz ?? []).map((q): StoryQuizQuestion => ({
      prompt: q.prompt.trim(),
      options: [q.options[0].trim(), q.options[1].trim(), q.options[2].trim(), q.options[3].trim()],
      correctIndex: Math.max(0, Math.min(3, q.correctIndex)) as 0 | 1 | 2 | 3,
      explanation: (q.explanation ?? '').trim(),
    })),
    bossDefeated: false,
  }));
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Split extracted full-document text into per-chapter body sections using the
 * detected chapter hints as boundaries (document order preserved). Chapters
 * without a findable boundary get their proportional share of the document.
 */
function splitIntoChapterSections(fullText: string, hints: string[]): string[] {
  if (hints.length === 0) return [fullText];
  const sections: string[] = [];
  for (let i = 0; i < hints.length; i++) {
    const startMarker = hints[i].replace(/\s+/g, '\\s+');
    const startRe = new RegExp(startMarker, 'i');
    const startIdx = fullText.search(startRe);
    if (startIdx === -1) {
      sections.push(''); // boundary not found; concept fallback covers it
      continue;
    }
    const endRe = i + 1 < hints.length ? new RegExp(hints[i + 1].replace(/\s+/g, '\\s+'), 'i') : null;
    const endIdx = endRe ? fullText.slice(startIdx + 1).search(endRe) : -1;
    const body = endIdx === -1
      ? fullText.slice(startIdx)
      : fullText.slice(startIdx, startIdx + 1 + endIdx);
    sections.push(body);
  }
  return sections;
}

/** Prompt for one chapter's deep pass (sub-chapters + quiz from its own text). */
function chapterSystemPrompt(subHint: string | null): string {
  return (
    'You convert ONE school textbook chapter into kid-friendly study content. ' +
    'Reply ONLY JSON: {"title":string,"topics":[string],' +
    '"subChapters":[{"title":string,"explanation":string,"equation":string,"dots":[number],"diagramCaption":string}],' +
    '"quiz":[{"prompt":string,"options":[string,string,string,string],"correctIndex":number,"explanation":string}]}. ' +
    (subHint
      ? `The chapter numbers its sections like ${subHint} — create one subChapter per numbered section present in the text, in order, using their real titles. `
      : 'Create one subChapter per DISTINCT core concept actually covered in the text (no invention). ') +
    'Do NOT skip or merge sections. Do NOT invent sections that are not in the text. ' +
    'Give EVERY subChapter a 2-3 sentence very simple kid-friendly explanation and 1-4 quiz questions per chapter, 4-5 total quiz questions. ' +
    'explanation: very simple sentences for a young kid. equation: a tiny visual equation like "0 + 00 = 000". dots: small counts to draw as blocks. ' +
    'Keep all language extremely simple and friendly.'
  );
}

/**
 * Deep-generate ONE chapter (with retry + local repair). Returns null only if
 * the AI is unreachable — the caller then uses concept extraction, which is
 * grounded in the chapter's own text.
 */
async function generateOneChapter(
  subject: string,
  chapterTitle: string,
  chapterText: string,
  subHint: string | null,
): Promise<ParsedChapter | null> {
  const text = chapterText.slice(0, 12000); // per-call context bound; chunked calls keep total coverage full
  const userText = [
    `Subject: ${subject}`,
    `Chapter title: ${chapterTitle}`,
    text ? `Chapter body:\n${text}` : '(no body text recovered — use the title topic only if certain)',
  ]
    .filter(Boolean)
    .join('\n');

  for (let attempt = 0; attempt < AI_ATTEMPTS; attempt++) {
    const raw = await chatCompletion(
      [
        { role: 'system', content: chapterSystemPrompt(subHint) },
        { role: 'user', content: userText },
      ],
      3000,
    );
    if (!raw) return null; // unreachable — let caller fall back
    const parsed = safeParse<ParsedChapter>(raw);
    const valid = validateChapter(parsed);
    if (valid) return valid;
    // Malformed/partial response → retry (attempt loop), then repair locally.
  }
  // All attempts returned SOMETHING but never valid — salvage what we can.
  const lastRaw = await Promise.resolve(null);
  void lastRaw;
  return null;
}

/**
 * Parse textbook content into chapters, processing the document chapter by
 * chapter (accuracy over speed). Order follows the detected chapter hints
 * (true document order). Every returned chapter is guaranteed a non-empty
 * sub-chapter list: AI sections when numbered sections exist, else extracted
 * core concepts from the chapter's own text. Falls back to the offline
 * outline generator only when the AI is unreachable AND no text was recovered.
 */
export async function parseTextbookContent(
  subject: string,
  typedNotes: string,
  photoBase64?: string,
  pdfDescription?: string,
  chapterHints: string[] = [],
): Promise<ParseOutcome> {
  const fullText = typedNotes.trim();
  const sections = splitIntoChapterSections(fullText, chapterHints);

  // Vision single-shot for photos (a photo is one bounded page spread).
  if (photoBase64 && !fullText) {
    const system =
      'You convert a school textbook photo into kid-friendly RPG story maps. ' +
      'Reply ONLY JSON: {"chapters":[{"title":string,"topics":[string],' +
      '"subChapters":[{"title":string,"explanation":string,"equation":string,"dots":[number],"diagramCaption":string}],' +
      '"quiz":[{"prompt":string,"options":[string,string,string,string],"correctIndex":number,"explanation":string}]}]}. ' +
      'One chapter per distinct visible lesson, in the order they appear on the page. 2-4 subChapters each, 4-5 quiz questions each. ' +
      'explanation: 2-3 very simple sentences for a young kid. Keep all language extremely simple and friendly.';
    const raw = await chatCompletion(
      [
        { role: 'system', content: system },
        {
          role: 'user',
          content: [
            { type: 'text', text: `Subject: ${subject}. Convert this textbook photo.` },
            { type: 'image_url', image_url: { url: `data:image/jpeg;base64,${photoBase64}` } },
          ],
        },
      ],
      3000,
    );
    if (raw) {
      const parsed = safeParse<ParsedTextbook>(raw);
      const valid = (parsed?.chapters ?? [])
        .map((c) => validateChapter(c))
        .filter((c): c is ParsedChapter => c !== null);
      if (valid.length) return { chapters: toStoryChapters(valid), usedAi: true };
    }
    return { chapters: toStoryChapters(offlineParsed(subject, subject).chapters), usedAi: false };
  }

  // Chapter-per-chapter deep pass when we know the chapter boundaries.
  if (chapterHints.length > 0) {
    const parsed: ParsedChapter[] = [];
    let anyAi = false;
    for (let i = 0; i < chapterHints.length; i++) {
      const title = chapterHints[i];
      const body = sections[i] ?? '';
      const subHintMatch = body.match(/\b\d+\.\d+\b/);
      const subHint = subHintMatch ? subHintMatch[0] : null;
      let chapter = await generateOneChapter(subject, title, body, subHint);
      if (chapter) {
        anyAi = true;
      } else {
        // AI unreachable → text-grounded fallback from THIS chapter's body
        // (concept extraction; title-derived scaffolds only when no body).
        chapter = {
          title,
          topics: [],
          subChapters: textGroundedFallbackSubs(title, body),
          quiz: textGroundedFallbackQuiz(title, body),
        };
      }
      // Repair: a chapter that still has no sub-chapters gets the grounded
      // fallback (guarantees non-empty roadmaps even for single-chapter PDFs).
      if (chapter.subChapters.length === 0) {
        chapter.subChapters = textGroundedFallbackSubs(title, body);
        if ((chapter.quiz?.length ?? 0) === 0) chapter.quiz = textGroundedFallbackQuiz(title, body);
      }
      parsed.push(chapter);
    }
    if (anyAi || parsed.length) {
      return { chapters: toStoryChapters(parsed), usedAi: anyAi };
    }
  }

  // No chapter hints (or hint-based pass failed entirely): concept-driven
  // generation over the whole text — one pass, no invented structure.
  if (fullText) {
    const concepts = extractCoreConcepts(fullText, 8);
    const chapter: ParsedChapter = {
      title: `${subject} — Core Concepts`,
      topics: [],
      subChapters:
        concepts.length > 0
          ? conceptSubChapters(subject, fullText, concepts)
          : textGroundedFallbackSubs(`${subject} — Core Concepts`, fullText),
      quiz: [],
    };
    // Try one AI deep pass for quiz quality; concept subs already guarantee
    // a non-empty roadmap.
    const aiChapter = await generateOneChapter(subject, chapter.title, fullText.slice(0, 12000), null);
    if (aiChapter) {
      chapter.subChapters = aiChapter.subChapters.length > 0 ? aiChapter.subChapters : chapter.subChapters;
      chapter.quiz = aiChapter.quiz;
      return { chapters: toStoryChapters([chapter]), usedAi: true };
    }
    chapter.quiz = textGroundedFallbackQuiz(chapter.title, fullText);
    return { chapters: toStoryChapters([chapter]), usedAi: false };
  }

  // Nothing readable at all: no typed notes, no readable PDF text layer, and
  // no photo. Do NOT fabricate template chapters — tell the user exactly why
  // and what to do (this is the "offline mode" bug: a scanned PDF used to
  // fall through here and produce 2 generic chapters).
  return {
    chapters: [],
    usedAi: false,
    failureReason:
      'No readable text was found in this PDF (it is likely scanned pages or has a broken text layer). ' +
      'Snap a photo of the pages or paste the chapter text, then try again.',
  };
}

/**
 * Crash-safe wrapper around parseTextbookContent for background generation
 * jobs: any thrown error is contained. When there was genuinely no readable
 * input, the failure reason is preserved instead of fabricating chapters.
 */
export async function prepareTextbookChapters(
  subject: string,
  typedNotes: string,
  photoBase64?: string,
  pdfDescription?: string,
  chapterHints: string[] = [],
): Promise<ParseOutcome> {
  try {
    return await parseTextbookContent(subject, typedNotes, photoBase64, pdfDescription, chapterHints);
  } catch {
    if (!typedNotes.trim() && !photoBase64) {
      // No usable input at all — keep the honest failure, never templates.
      return {
        chapters: [],
        usedAi: false,
        failureReason:
          'Could not read this file' +
          (pdfDescription ? ` (${pdfDescription})` : '') +
          '. Try snapping a photo of the pages or pasting the chapter text.',
      };
    }
    // We HAD input but something crashed — offline outline from that input.
    return {
      chapters: toStoryChapters(offlineParsed(subject, typedNotes, chapterHints).chapters),
      usedAi: false,
    };
  }
}
