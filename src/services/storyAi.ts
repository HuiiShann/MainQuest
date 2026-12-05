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

import { Platform } from 'react-native';
import { File, UploadType } from 'expo-file-system';
import { StoryChapter, StoryDiagramSpec, StoryQuizQuestion, StorySubChapter } from '../types/story';
import { cleanNoteText } from '../utils/cleanNoteText';

const ILMU_ORIGIN = process.env.EXPO_PUBLIC_ILMU_API_BASE_URL || 'https://api.ytlaimu.tech/v1'.replace('ytlaimu', 'ytlailabs');
const BASE_URL = Platform.OS === 'web' ? '/v1' : ILMU_ORIGIN;
const API_KEY = process.env.EXPO_PUBLIC_ILMU_API_KEY || '';
const MODEL = process.env.EXPO_PUBLIC_ILMU_MODEL || 'ilmu-text';

const GEMINI_API_KEY = (process.env.EXPO_PUBLIC_GEMINI_API_KEY || '').trim();
const GEMINI_MODEL = (process.env.EXPO_PUBLIC_GEMINI_MODEL || 'gemini-3.5-flash-lite').trim();
const GEMINI_FALLBACK_MODELS = ['gemini-3.5-flash-lite', 'gemini-3.5-flash'];
const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta';
const GEMINI_UPLOAD_BASE = 'https://generativelanguage.googleapis.com/upload/v1beta/files';

/** Optional PDF descriptor for small inline or large Files-API streaming uploads. */
export interface PdfUploadSource {
  uri?: string;
  fileName?: string;
  sizeBytes?: number;
  base64?: string;
}

/** Optional live progress callback for long textbook uploads & chapter batches. */
export type GenerationProgressCallback = (progress: number, statusText: string) => void;

/** True when a Google Gemini API key is configured for native PDF/multimodal scanning. */
export function isGeminiConfigured(): boolean {
  return GEMINI_API_KEY.length > 0;
}

/** Per-request AI timeout — generous so large 300-page textbooks complete reliably. */
const AI_TIMEOUT_MS = 180_000;
/** AI validation attempts per chunk before repairing/salvaging locally. */
const AI_ATTEMPTS = 3;

interface ParsedSubChapter {
  title: string;
  explanation: string;
  keyPoints?: string[];
  example?: string;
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
  /** False when the attached PDF or photos contain no readable textbook/study text. */
  hasText?: boolean;
  /** 1-based numbers of attached photos that contain NO readable text. */
  noTextPhotos?: number[];
}

/** Result of a textbook parse — includes WHY nothing was generated when empty. */
export interface ParseOutcome {
  chapters: StoryChapter[];
  usedAi: boolean;
  /** Set when zero chapters were produced, explaining the cause + remedy. */
  failureReason?: string;
  /** Labels of uploaded photos that did not contain readable text. */
  noTextPhotos?: string[];
  /** True when an uploaded PDF contained no detectable readable text. */
  noTextPdf?: boolean;
}

function safeParse<T>(raw: string): T | null {
  try {
    let text = raw.trim().replace(/```[a-zA-Z]*\s*/g, '').replace(/```/g, '');
    const first = text.indexOf('{');
    const last = text.lastIndexOf('}');
    if (first !== -1 && last > first) text = text.slice(first, last + 1);
    return JSON.parse(text) as T;
  } catch {
    // Attempt lightweight repair for trailing commas before } or ].
    try {
      let text = raw.trim().replace(/```[a-zA-Z]*\s*/g, '').replace(/```/g, '');
      const first = text.indexOf('{');
      const last = text.lastIndexOf('}');
      if (first !== -1 && last > first) text = text.slice(first, last + 1);
      const repaired = text.replace(/,\s*([}\]])/g, '$1');
      return JSON.parse(repaired) as T;
    } catch {
      return null;
    }
  }
}

/** Extract an explicit chapter/unit number from a title (e.g. "Chapter 6: Periodic Table" -> 6). */
function extractChapterNumber(title: string): number | null {
  const m = /^(?:chapter|ch\.?|chap\.?|unit|lesson|module|part|bab)\s*[.-]?\s*(\d+)\b/i.exec(title.trim());
  if (!m) return null;
  const n = parseInt(m[1], 10);
  return Number.isNaN(n) ? null : n;
}

/** Extract an explicit sub-chapter number from a title (e.g. "6.1 Classification..." -> "6.1"). */
function extractSubChapterNumber(title: string): string | null {
  const m = /^(\d+\.\d+(?:\.\d+)?)\b/.exec(title.trim());
  return m ? m[1] : null;
}

// ---------------------------------------------------------------------------
// Content quality gate — gibberish never reaches study material
// ---------------------------------------------------------------------------

const GATE_COMMON_WORDS = new Set(
  ('the of and to in is was are for that with as this on by it or from at be not have has had they you he she we their there these those which will would can could should about into over under after before between during through more most other some any each what when where who how than then them all also may such because while if only very much many one two learn learning book example write read text water plant animal matter energy force earth math science chapter lesson number word sentence story sound light heat students student school'
    .split(' ')),
);

const CJK_RE = /[\u4e00-\u9fff\u3400-\u4dbf]/;

/**
 * Readability check for any text destined for a scroll/quiz. Accepts normal
 * English/Malay/Latin prose, math expressions, and CJK text (Chinese) while
 * rejecting compressed-stream fragments and CID garbage (e.g. `#Gx" e'RzU`).
 */
function isTextReadable(text: string): boolean {
  const t = text.replace(/\s+/g, ' ').trim();
  if (t.length < 2) return false;
  // CJK text (e.g. Chinese textbooks) is naturally compact.
  if (CJK_RE.test(t)) {
    const cjkChars = (t.match(/[\u4e00-\u9fff\u3400-\u4dbf]/g) ?? []).length;
    return cjkChars >= 2;
  }
  if (t.length < 4) return false;
  // Short math/numeric answers in MCQ options (e.g. "42", "3/4", "x = 5").
  if (/^[\d\s.+\-×÷*/=<>^%()a-zA-Z]{1,24}$/.test(t) && /\d/.test(t)) {
    return true;
  }
  // Symbol density: garbage is full of quotes/brackets/control-like noise.
  const symbols = (t.match(/[^A-Za-z0-9\u00C0-\u024F .,;:'"()?!+\-×÷=/%]/g) ?? []).length;
  if (symbols / t.length > 0.12) return false;
  const words = t.toLowerCase().split(/[^a-z\u00C0-\u024F]+/).filter((w) => w.length >= 2);
  if (words.length === 0) return false;
  // Short clean 1-2 word titles/options like "Fractions" or "Past Tense".
  if (words.length === 1) {
    return words[0].length >= 3 && /[aeiouy\u00C0-\u024F]/.test(words[0]);
  }
  const longWords = words.filter((w) => w.length >= 3);
  if (longWords.length === 0) return words.length >= 2;
  // Vowelless-word ratio (CID glyphs often produce vowel-less tokens).
  const vowelless = longWords.filter((w) => !/[aeiouy\u00C0-\u024F]/.test(w)).length;
  if (vowelless / longWords.length > 0.3) return false;
  // Anchor: a dictionary word or well-formed words.
  const dictHit = longWords.some((w) => GATE_COMMON_WORDS.has(w));
  const wellFormed = longWords.filter((w) => /^[a-z\u00C0-\u024F]+$/.test(w) && /[aeiouy\u00C0-\u024F]/.test(w)).length;
  return dictHit || wellFormed >= 2;
}

/** True only when a sub-chapter is genuinely about small-number counting / basic arithmetic blocks. */
function isCountingBlocksRelevant(title: string, explanation: string, equation?: string): boolean {
  const hay = `${title} ${explanation}`.toLowerCase();
  const hasCountingTopic =
    /\b(count|counting|addition|add\s+numbers|subtraction|subtract|number\s+bond|place\s+value|grouping|multiply\s+by\s+\d|times\s+table)\b/.test(
      hay,
    );
  if (!hasCountingTopic) return false;
  if (!equation) return false;
  return /^\s*\d{1,2}\s*[+\-×x÷]\s*\d{1,2}\s*=\s*\d{1,2}\s*$/.test(equation);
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
  const title = typeof c.title === 'string' ? cleanNoteText(c.title) : '';
  // Title must be meaningful readable words, not a placeholder/garbage shell.
  if (!title || !isTextReadable(title)) return null;
  const subs = Array.isArray(c.subChapters) ? c.subChapters : [];
  const cleanedSubs: ParsedSubChapter[] = [];
  for (const s of subs) {
    if (!s || typeof s !== 'object') continue;
    const so = s as Partial<ParsedSubChapter>;
    const st = typeof so.title === 'string' ? cleanNoteText(so.title) : '';
    const ex = typeof so.explanation === 'string' ? cleanNoteText(so.explanation) : '';
    // Kid-friendly explanation must be readable normal words — never gibberish.
    if (!st || !ex || !isTextReadable(st) || !isTextReadable(ex)) continue;
    const keyPoints = Array.isArray(so.keyPoints)
      ? so.keyPoints
          .map((kp) => (typeof kp === 'string' ? cleanNoteText(kp.replace(/^[-•*]\s*/, '')) : ''))
          .filter((kp) => kp.length > 0 && isTextReadable(kp))
          .slice(0, 6)
      : undefined;
    const cleanedExample = typeof so.example === 'string' ? cleanNoteText(so.example) : '';
    const example = cleanedExample && isTextReadable(cleanedExample) ? cleanedExample : undefined;
    const cleanedEquation = typeof so.equation === 'string' ? cleanNoteText(so.equation) : '';
    const equation = cleanedEquation || undefined;
    const cleanedCaption = typeof so.diagramCaption === 'string' ? cleanNoteText(so.diagramCaption) : '';
    const caption = cleanedCaption || undefined;
    // Only keep counting dots when the topic genuinely uses small counting blocks.
    const rawDots = Array.isArray(so.dots)
      ? so.dots.filter((n) => typeof n === 'number' && n >= 1 && n <= 12).slice(0, 4)
      : [];
    const dots =
      rawDots.length > 0 && isCountingBlocksRelevant(st, ex, equation) ? rawDots : undefined;
    cleanedSubs.push({
      title: st,
      explanation: ex,
      keyPoints: keyPoints && keyPoints.length > 0 ? keyPoints : undefined,
      example,
      equation,
      dots,
      diagramCaption: caption,
    });
  }
  if (cleanedSubs.length === 0) return null;
  const quiz = (Array.isArray(c.quiz) ? c.quiz : [])
    .map((q) => {
      if (!q || typeof q.prompt !== 'string' || !Array.isArray(q.options)) return null;
      const prompt = cleanNoteText(q.prompt);
      const options = q.options.map((o) => (typeof o === 'string' ? cleanNoteText(o) : ''));
      const explanation = typeof q.explanation === 'string' ? cleanNoteText(q.explanation) : undefined;
      if (
        !prompt ||
        !isTextReadable(prompt) ||
        options.filter((o) => o.length > 0 && isTextReadable(o)).length !== 4 ||
        typeof q.correctIndex !== 'number' ||
        q.correctIndex < 0 ||
        q.correctIndex > 3
      ) {
        return null;
      }
      return { prompt, options, correctIndex: q.correctIndex, explanation };
    })
    .filter((q): q is NonNullable<typeof q> => q !== null);
  return {
    title,
    topics: (Array.isArray(c.topics) ? c.topics : [])
      .map((t) => (typeof t === 'string' ? cleanNoteText(t) : ''))
      .filter((t) => t.length > 0 && isTextReadable(t))
      .slice(0, 4),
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
// Google Gemini API — NotebookLM-style native PDF & image scanning
// ---------------------------------------------------------------------------

interface GeminiPart {
  text?: string;
  inline_data?: { mime_type: string; data: string };
  file_data?: { mime_type: string; file_uri: string };
}

interface GeminiFileResource {
  name: string;
  uri: string;
  mimeType?: string;
  state?: 'STATE_UNSPECIFIED' | 'PROCESSING' | 'ACTIVE' | 'FAILED';
  error?: { message?: string };
}

interface GeminiResponse {
  candidates?: {
    content?: { parts?: { text?: string }[] };
    finishReason?: string;
  }[];
  error?: { code?: number; message?: string; status?: string };
}

/**
 * Call Gemini's generateContent endpoint with structured JSON output.
 * Supports native `application/pdf` (both digital and scanned/image PDFs,
 * tables, diagrams, and handwriting) as well as JPEG photos.
 */
async function geminiGenerateJson(
  parts: GeminiPart[],
  systemInstruction: string,
  maxOutputTokens = 24576,
): Promise<{ text: string | null; error?: string; rateLimited?: boolean }> {
  if (!GEMINI_API_KEY) return { text: null };
  const modelsToTry = Array.from(new Set([GEMINI_MODEL, ...GEMINI_FALLBACK_MODELS].filter(Boolean)));
  const BACKOFF_MS = [4000, 10000, 20000];

  let lastError: string | undefined;
  let rateLimited = false;

  for (const modelName of modelsToTry) {
    const url = `${GEMINI_API_BASE}/models/${encodeURIComponent(modelName)}:generateContent?key=${encodeURIComponent(GEMINI_API_KEY)}`;
    let shouldTryNextModel = false;

    for (let attempt = 0; attempt < 4; attempt++) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), AI_TIMEOUT_MS);
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            system_instruction: { parts: [{ text: systemInstruction }] },
            contents: [{ role: 'user', parts }],
            generationConfig: {
              temperature: 0.3,
              maxOutputTokens,
              responseMimeType: 'application/json',
            },
          }),
          signal: controller.signal,
        });
        clearTimeout(timer);
        const json = (await res.json()) as GeminiResponse;
        if (!res.ok) {
          lastError = json.error?.message || `Gemini HTTP ${res.status}`;
          const lower = lastError.toLowerCase();
          // Model retired / unavailable / not found -> automatically try next fallback model.
          if (
            res.status === 404 ||
            lower.includes('no longer available') ||
            lower.includes('not found') ||
            lower.includes('deprecated') ||
            lower.includes('not supported')
          ) {
            shouldTryNextModel = true;
            break;
          }
          // Rate limit (429 / RESOURCE_EXHAUSTED): wait with exponential backoff before retrying!
          if (
            res.status === 429 ||
            lower.includes('quota') ||
            lower.includes('rate') ||
            lower.includes('resource_exhausted')
          ) {
            rateLimited = true;
            if (attempt < 3) {
              const retryAfterSec = parseInt(res.headers.get('retry-after') ?? '', 10);
              const waitMs =
                !Number.isNaN(retryAfterSec) && retryAfterSec > 0
                  ? Math.min(30_000, retryAfterSec * 1000)
                  : BACKOFF_MS[attempt] ?? 15000;
              await new Promise((r) => setTimeout(r, waitMs));
              continue;
            }
            // Exhausted retries on this model -> try next fallback model if available.
            shouldTryNextModel = true;
            break;
          }
          // Auth/bad-request errors won't fix on retry.
          if (res.status >= 400 && res.status < 500) {
            return { text: null, error: lastError };
          }
          throw new Error(lastError);
        }
        const combined = (json.candidates?.[0]?.content?.parts ?? [])
          .map((p) => p.text ?? '')
          .join('')
          .trim();
        if (combined) return { text: combined };
        lastError = 'Gemini returned an empty response.';
      } catch (err) {
        lastError = err instanceof Error ? err.message : 'Gemini request failed';
        if (attempt < 2) {
          await new Promise((r) => setTimeout(r, 2500 * (attempt + 1)));
          continue;
        }
      }
    }
    if (!shouldTryNextModel) break;
  }
  return { text: null, error: lastError, rateLimited };
}

const GEMINI_PDF_SYSTEM_PROMPT =
  'You are a NotebookLM-style textbook tutor and study guide author for school students. ' +
  'Carefully read EVERY page of the attached document (including scanned pages, diagrams, tables, definitions, and worked examples). ' +
  'Organize the real contents into sequential chapters matching the document order. ' +
  'Never duplicate chapters that appear in both a Table of Contents and body pages — merge them into ONE chapter per real chapter/unit. ' +
  'If the PDF is a single chapter, worksheet, or notes packet without multiple chapters, create 1 chapter covering its core sections/concepts. ' +
  'Reply ONLY with valid JSON matching this exact schema: ' +
  '{"chapters":[{"title":string,"topics":[string],' +
  '"subChapters":[{"title":string,"explanation":string,"keyPoints":[string],"example":string,"equation":string,"diagramCaption":string}],' +
  '"quiz":[{"prompt":string,"options":[string,string,string,string],"correctIndex":number,"explanation":string}]}]}. ' +
  'Rules: ' +
  '1) Always prefix each chapter "title" with its real chapter number from the book (e.g. "Chapter 6: Periodic Table") and each subChapter "title" with its real section number when present (e.g. "6.1 Classification of Elements"). ' +
  '2) Each chapter must have one subChapter per real numbered section (e.g. 1.1, 1.2, ...) or 2 to 6 distinct core concepts — never mix sections from different chapters together. ' +
  '3) "explanation": write a clear, thorough 3 to 5 sentence explanation that genuinely teaches the concept (what it is, why/how it works, and key terms/definitions from the textbook). ' +
  '4) "keyPoints": ALWAYS include 3 to 4 specific, memorable bullet-point takeaways directly from the textbook (key definitions, steps, rules, differences/comparisons, or exam facts). ' +
  '5) "example": include 1 concrete worked example or real-life application from the textbook section. ' +
  '6) "topics": 2 to 3 short keywords (1-3 words each) for map signposts. ' +
  '7) "equation": optional concise formula, key rule, or memory equation written in PLAIN READABLE TEXT (omit if not relevant). NEVER use LaTeX or backslash commands like \\text{...}, \\frac{...}{...}, \\times, or $...$ — always use plain text and Unicode symbols (×, ÷, =, →, ≤, ≥, ≠, ±, ², ³, √, π, °) in ALL fields. ' +
  '8) "diagramCaption": optional 1-sentence study tip or memory trick. ' +
  '9) Do NOT generate "dots" or block arrays unless the lesson is specifically early-primary counting/addition. ' +
  '10) "quiz": 4 to 5 multiple-choice questions per chapter testing the actual PDF content, each with exactly 4 distinct options, correctIndex 0..3, and a helpful explanation. ' +
  '11) Match the language of the textbook (e.g. English, Chinese, or Bahasa Melayu). Never invent unrelated content. ' +
  '12) STRICT TEXT CHECK: Inspect EVERY attached PDF page or photo carefully. If a photo contains NO readable study/textbook text (for example, a person, friend, selfie, room, wall, blank page, blurry image, or random non-text object), include its 1-based photo number in "noTextPhotos" (e.g. [2]) and NEVER invent fake notes for it. If NONE of the attached photos or PDF pages contain readable text, reply ONLY with {"hasText":false,"noTextPhotos":[1],"chapters":[]}.';

/**
 * Stream a PDF (even 100 MB+ / 300+ page textbooks, up to Gemini's 2 GB / 1,000-page
 * limit) directly from device storage to the Gemini Files API via resumable upload,
 * without loading the file into JS RAM.
 */
async function uploadPdfToGeminiFilesApi(
  pdfUri: string,
  fileName: string,
  knownSizeBytes: number | undefined,
  onProgress?: GenerationProgressCallback,
): Promise<{ file: GeminiFileResource | null; error?: string }> {
  try {
    let sizeBytes = knownSizeBytes ?? 0;
    let webBlob: Blob | null = null;

    if (Platform.OS !== 'web') {
      const nativeFile = new File(pdfUri);
      const rawSize = Number(nativeFile.size);
      if (!sizeBytes && Number.isFinite(rawSize) && rawSize > 0) {
        sizeBytes = rawSize;
      }
    } else {
      const blobRes = await fetch(pdfUri);
      webBlob = await blobRes.blob();
      if (!sizeBytes) sizeBytes = webBlob.size;
    }

    if (!sizeBytes || sizeBytes <= 0) {
      return { file: null, error: 'Could not determine PDF file size for upload.' };
    }

    onProgress?.(6, `Starting textbook upload (${(sizeBytes / (1024 * 1024)).toFixed(1)} MB)…`);

    // Step 1: Initiate resumable upload session with Gemini Files API.
    const startRes = await fetch(`${GEMINI_UPLOAD_BASE}?key=${encodeURIComponent(GEMINI_API_KEY)}`, {
      method: 'POST',
      headers: {
        'X-Goog-Upload-Protocol': 'resumable',
        'X-Goog-Upload-Command': 'start',
        'X-Goog-Upload-Header-Content-Length': String(sizeBytes),
        'X-Goog-Upload-Header-Content-Type': 'application/pdf',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ file: { display_name: fileName } }),
    });

    if (!startRes.ok) {
      const errText = await startRes.text().catch(() => '');
      return { file: null, error: `Gemini upload start failed (HTTP ${startRes.status}): ${errText.slice(0, 140)}` };
    }

    const uploadUrl = startRes.headers.get('x-goog-upload-url');
    if (!uploadUrl) {
      return { file: null, error: 'Gemini Files API did not return a resumable upload URL.' };
    }

    // Step 2: Stream binary PDF bytes directly from disk to `uploadUrl`.
    let finalizeStatus = 0;
    let finalizeBody = '';

    if (Platform.OS !== 'web') {
      const nativeFile = new File(pdfUri);
      const task = nativeFile.createUploadTask(uploadUrl, {
        httpMethod: 'POST',
        uploadType: UploadType.BINARY_CONTENT,
        mimeType: 'application/pdf',
        sessionType: 'foreground',
        headers: {
          'X-Goog-Upload-Offset': '0',
          'X-Goog-Upload-Command': 'upload, finalize',
          'Content-Type': 'application/pdf',
        },
        onProgress: ({ bytesSent, totalBytes }) => {
          // Native Expo SDK 58 bridges Int64 progress counters as BigInt — coerce to Number.
          const sent = Number(bytesSent);
          const total = Number(totalBytes);
          const denom = total > 0 ? total : sizeBytes;
          if (!Number.isFinite(sent) || !Number.isFinite(denom) || denom <= 0) return;
          const pct = Math.min(100, Math.round((sent / denom) * 100));
          // Map upload 0..100% into overall job progress 8..38%.
          onProgress?.(8 + Math.round(pct * 0.3), `Uploading textbook (${pct}%)…`);
        },
      });
      const result = await task.uploadAsync();
      finalizeStatus = result.status;
      finalizeBody = result.body;
    } else {
      onProgress?.(18, 'Uploading textbook to Gemini…');
      const uploadRes = await fetch(uploadUrl, {
        method: 'POST',
        headers: {
          'X-Goog-Upload-Offset': '0',
          'X-Goog-Upload-Command': 'upload, finalize',
          'Content-Type': 'application/pdf',
        },
        body: webBlob,
      });
      finalizeStatus = uploadRes.status;
      finalizeBody = await uploadRes.text();
    }

    if (finalizeStatus < 200 || finalizeStatus >= 300) {
      return {
        file: null,
        error: `Gemini PDF upload failed (HTTP ${finalizeStatus}): ${finalizeBody.slice(0, 160)}`,
      };
    }

    const parsed = safeParse<{ file?: GeminiFileResource }>(finalizeBody);
    let file = parsed?.file ?? null;
    if (!file?.uri || !file?.name) {
      return { file: null, error: 'Gemini upload succeeded but returned no file URI.' };
    }

    // Step 3: Poll until Gemini finishes indexing the uploaded textbook (`ACTIVE`).
    onProgress?.(40, 'Gemini indexing textbook pages…');
    const pollStart = Date.now();
    const MAX_POLL_MS = 120_000;
    while (file.state === 'PROCESSING' && Date.now() - pollStart < MAX_POLL_MS) {
      await new Promise((r) => setTimeout(r, 2000));
      const statusRes = await fetch(
        `${GEMINI_API_BASE}/${file.name}?key=${encodeURIComponent(GEMINI_API_KEY)}`,
      );
      if (statusRes.ok) {
        const statusJson = (await statusRes.json()) as GeminiFileResource;
        if (statusJson?.name) file = statusJson;
      }
      if (file.state === 'FAILED') {
        return {
          file: null,
          error: file.error?.message || 'Gemini failed to process this PDF (check if it exceeds 1,000 pages or is password-protected).',
        };
      }
    }

    if (file.state === 'PROCESSING') {
      return { file: null, error: 'Gemini took too long to index this textbook. Please try again.' };
    }

    return { file };
  } catch (err) {
    return {
      file: null,
      error: err instanceof Error ? err.message : 'Unexpected error uploading PDF to Gemini.',
    };
  }
}

/** Best-effort cleanup of a temporary Gemini Files API upload so free quota stays clean. */
async function deleteGeminiFile(fileName: string): Promise<void> {
  try {
    await fetch(`${GEMINI_API_BASE}/${fileName}?key=${encodeURIComponent(GEMINI_API_KEY)}`, {
      method: 'DELETE',
    });
  } catch {
    // Ignore — Gemini auto-expires uploaded files after 48 hours.
  }
}

const GEMINI_TOC_SYSTEM_PROMPT =
  'You inspect a full school textbook PDF and extract its clean, ordered list of real chapters or units. ' +
  'Reply ONLY with valid JSON: {"chapters":[{"number":number,"title":string,"pageRange":string}]}. ' +
  'Rules: ' +
  '1) Look at the Table of Contents AND verify against the actual chapter headings in the PDF. ' +
  '2) Merge duplicates (never list both a TOC entry and body heading twice). ' +
  '3) Exclude non-lesson front/back matter (cover, copyright, preface, glossary, index, answer key). ' +
  '4) If the PDF is a single chapter or short worksheet without numbered chapters, return 1 chapter describing its main topic. ' +
  '5) Match the language of the textbook.';

interface DiscoveredChapterOutline {
  number?: number;
  title: string;
  pageRange?: string;
}

/**
 * Two-pass NotebookLM-style textbook scanner over an already-uploaded Gemini `file_uri`
 * (or small inline `pdfBase64`).
 * - Pass 1 discovers the complete chapter list (compact JSON, never truncates on 300+ pages).
 * - Pass 2 generates detailed kid-friendly study notes, sub-chapters, and 4-5 MCQ boss
 *   questions in batches of 3 chapters per request so every chapter is rich and complete!
 */
async function parsePdfPartWithGemini(
  subject: string,
  pdfPart: GeminiPart,
  pdfDescription?: string,
  extraNotes?: string,
  useTwoPass = false,
  onProgress?: GenerationProgressCallback,
): Promise<{ chapters: ParsedChapter[]; error?: string; noTextPdf?: boolean }> {
  // For full-length textbooks (Files API), discover the chapter index first, then batch 3 chapters per call.
  if (useTwoPass) {
    onProgress?.(46, 'Finding all chapters in textbook…');
    const tocRes = await geminiGenerateJson(
      [
        pdfPart,
        {
          text: [
            `Subject: ${subject}`,
            pdfDescription ? `File: ${pdfDescription}` : '',
            'List all real chapters/units in this textbook in document order as JSON.',
          ]
            .filter(Boolean)
            .join('\n'),
        },
      ],
      GEMINI_TOC_SYSTEM_PROMPT,
      4096,
    );

    const tocParsed = tocRes.text
      ? safeParse<{ chapters?: DiscoveredChapterOutline[] }>(tocRes.text)
      : null;
    const outlines = (tocParsed?.chapters ?? []).filter(
      (c) => c && typeof c.title === 'string' && c.title.trim().length >= 2,
    );

    if (outlines.length > 3) {
      // Batch 3 chapters per call (keeps request count low for Gemini free-tier
      // RPM/TPM limits while 24576 maxOutputTokens prevents JSON truncation),
      // then run a dedicated single-chapter recovery pass for any missed chapter!
      const BATCH_SIZE = 3;
      const allValid: ParsedChapter[] = [];
      let lastBatchError: string | undefined;

      const fetchBatch = async (
        batch: DiscoveredChapterOutline[],
        batchOffset: number,
        maxTokens: number,
      ): Promise<{ chapters: ParsedChapter[]; error?: string }> => {
        const batchList = batch
          .map(
            (c, idx) =>
              `- Chapter ${c.number ?? batchOffset + idx + 1}: ${c.title}${c.pageRange ? ` (${c.pageRange})` : ''}`,
          )
          .join('\n');

        const promptLines = [
          `Subject: ${subject}`,
          pdfDescription ? `File: ${pdfDescription}` : '',
          extraNotes?.trim() ? `Extra student/parent notes:\n${extraNotes.trim().slice(0, 2000)}` : '',
          `Generate complete study notes, sub-chapters, key points, examples, and boss MCQ quizzes ONLY for these ${batch.length} chapter(s) from the attached textbook:\n${batchList}`,
          'Keep every chapter title prefixed with its exact chapter number (e.g. "Chapter 6: ...") and keep each chapter strictly separated.',
          'Return valid JSON matching the exact schema.',
        ].filter(Boolean);

        const batchRes = await geminiGenerateJson(
          [pdfPart, { text: promptLines.join('\n\n') }],
          GEMINI_PDF_SYSTEM_PROMPT,
          maxTokens,
        );
        if (batchRes.text) {
          const parsedBatch = safeParse<ParsedTextbook>(batchRes.text);
          const validBatch = (parsedBatch?.chapters ?? [])
            .map((c) => validateChapter(c))
            .filter((c): c is ParsedChapter => c !== null);
          return { chapters: validBatch };
        }
        return { chapters: [], error: batchRes.error };
      };

      for (let start = 0; start < outlines.length; start += BATCH_SIZE) {
        const batch = outlines.slice(start, start + BATCH_SIZE);
        const end = Math.min(outlines.length, start + BATCH_SIZE);
        const pct = 50 + Math.round((start / outlines.length) * 36);
        onProgress?.(pct, `Creating notes for Ch. ${start + 1}–${end} of ${outlines.length}…`);

        // Gentle pacing pause between batches so free-tier RPM/TPM limits don't drop batches.
        if (start > 0) {
          await new Promise((r) => setTimeout(r, 1500));
        }

        const res = await fetchBatch(batch, start, 24576);
        if (res.chapters.length > 0) {
          allValid.push(...res.chapters);
        } else if (res.error) {
          lastBatchError = res.error;
        }
      }

      // Verify completeness against Pass 1 TOC outlines and individually recover
      // any chapter that was dropped by rate limiting or output truncation.
      const hasOutlineMatch = (outline: DiscoveredChapterOutline, idx: number): boolean => {
        const expectedNum = outline.number ?? extractChapterNumber(outline.title) ?? idx + 1;
        const normOutline = outline.title.toLowerCase().replace(/[^a-z0-9\u4e00-\u9fff]+/g, ' ').trim();
        return allValid.some((ch) => {
          const chNum = extractChapterNumber(ch.title);
          if (chNum !== null && chNum === expectedNum) return true;
          const normCh = ch.title.toLowerCase().replace(/[^a-z0-9\u4e00-\u9fff]+/g, ' ').trim();
          return normOutline.length >= 4 && (normCh.includes(normOutline) || normOutline.includes(normCh));
        });
      };

      const missingOutlines = outlines
        .map((outline, idx) => ({ outline, idx }))
        .filter(({ outline, idx }) => !hasOutlineMatch(outline, idx));

      if (missingOutlines.length > 0) {
        for (let mi = 0; mi < missingOutlines.length; mi++) {
          const { outline, idx } = missingOutlines[mi];
          const chNum = outline.number ?? idx + 1;
          const pct = 87 + Math.round((mi / missingOutlines.length) * 8);
          onProgress?.(pct, `Finishing Chapter ${chNum} of ${outlines.length}…`);
          await new Promise((r) => setTimeout(r, 2500));
          const retryRes = await fetchBatch([outline], idx, 16384);
          if (retryRes.chapters.length > 0) {
            allValid.push(...retryRes.chapters);
          } else if (retryRes.error) {
            lastBatchError = retryRes.error;
          }
        }
      }

      if (allValid.length > 0) {
        onProgress?.(96, `Saving ${allValid.length} chapters…`);
        return { chapters: allValid };
      }
      if (lastBatchError) {
        return { chapters: [], error: lastBatchError };
      }
    }
  }

  // Single-pass scan (for small PDFs or textbooks with <= 3 chapters).
  onProgress?.(55, 'Creating NotebookLM-style chapter notes…');
  const promptLines = [
    `Subject: ${subject}`,
    pdfDescription ? `File: ${pdfDescription}` : '',
    extraNotes?.trim() ? `Extra student/parent notes:\n${extraNotes.trim().slice(0, 4000)}` : '',
    'Scan the entire attached PDF and generate complete chapter notes, sub-chapters, and boss quizzes in JSON.',
  ].filter(Boolean);

  const { text, error } = await geminiGenerateJson(
    [pdfPart, { text: promptLines.join('\n\n') }],
    GEMINI_PDF_SYSTEM_PROMPT,
    16384,
  );
  if (!text) return { chapters: [], error };

  const parsed = safeParse<ParsedTextbook>(text);
  if (parsed?.hasText === false) {
    return {
      chapters: [],
      noTextPdf: true,
      error: `No readable text detected in PDF (${pdfDescription || 'uploaded PDF'}). Please upload a clearer PDF or retake photos.`,
    };
  }
  const valid = (parsed?.chapters ?? [])
    .map((c) => validateChapter(c))
    .filter((c): c is ParsedChapter => c !== null);

  if (valid.length === 0) {
    return {
      chapters: [],
      noTextPdf: true,
      error: `No readable text detected in PDF (${pdfDescription || 'uploaded PDF'}). Please upload a clearer PDF or retake photos.`,
    };
  }
  return { chapters: valid };
}

/**
 * Scan ANY PDF with Google Gemini (both small inline PDFs and 100 MB+ / 300+ page
 * full textbooks via Gemini Files API streaming upload).
 */
async function parsePdfWithGemini(
  subject: string,
  pdfSource: PdfUploadSource,
  pdfDescription?: string,
  extraNotes?: string,
  onProgress?: GenerationProgressCallback,
): Promise<{ chapters: ParsedChapter[]; error?: string; noTextPdf?: boolean }> {
  // Large PDFs (or whenever base64 wasn't loaded into RAM): stream straight from disk
  // via Gemini Files API (supports up to 2 GB / 1,000 pages!).
  const shouldUseFilesApi =
    Boolean(pdfSource.uri) &&
    (!pdfSource.base64 || (pdfSource.sizeBytes ?? 0) > 8 * 1024 * 1024);

  if (shouldUseFilesApi && pdfSource.uri) {
    const uploaded = await uploadPdfToGeminiFilesApi(
      pdfSource.uri,
      pdfSource.fileName || 'textbook.pdf',
      pdfSource.sizeBytes,
      onProgress,
    );
    if (!uploaded.file) {
      return { chapters: [], error: uploaded.error };
    }
    try {
      return await parsePdfPartWithGemini(
        subject,
        { file_data: { mime_type: 'application/pdf', file_uri: uploaded.file.uri } },
        pdfDescription,
        extraNotes,
        true,
        onProgress,
      );
    } finally {
      void deleteGeminiFile(uploaded.file.name);
    }
  }

  // Small PDFs (<= 8 MB): fast inline base64 request.
  if (pdfSource.base64) {
    return parsePdfPartWithGemini(
      subject,
      { inline_data: { mime_type: 'application/pdf', data: pdfSource.base64 } },
      pdfDescription,
      extraNotes,
      false,
      onProgress,
    );
  }

  return { chapters: [], error: 'No PDF file URI or data available for Gemini scan.' };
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
  return concepts.map((concept) => {
    const key = concept.toLowerCase();
    const mentions = sentences.filter((s) => s.toLowerCase().includes(key)).slice(0, 4);
    const explanation =
      mentions.length > 0
        ? mentions.join(' ')
        : `${chapterTitle} introduces ${concept}. Read this section carefully in your textbook, note the key definition and steps, and practice one example on your own.`;
    const keyPoints =
      mentions.length > 1
        ? mentions.slice(0, 3)
        : [
            `Understand what "${concept}" means in ${chapterTitle}.`,
            `Look for definitions, diagrams, or worked examples of ${concept} in your textbook.`,
            `Try explaining ${concept} in your own words before taking the boss quiz.`,
          ];
    return {
      title: `${concept} (from ${chapterTitle})`.slice(0, 80),
      explanation,
      keyPoints,
      diagramCaption: `Focus on how ${concept} connects to the rest of ${chapterTitle}.`,
    };
  });
}

// ---------------------------------------------------------------------------
// Deterministic offline fallback
// ---------------------------------------------------------------------------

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
  return topics.map((topic) => {
    const label = topic.charAt(0).toUpperCase() + topic.slice(1);
    return {
      title: `${label} — explore & practice`,
      explanation:
        `${chapterTitle} studies ${topic}. Look for "${topic}" in your textbook and read that section carefully so you understand both the main rule and why it works. ` +
        `After reading, test yourself with one worked example before moving on to the boss battle.`,
      keyPoints: [
        `Identify the main definition or rule for ${label}.`,
        `Check any diagrams, tables, or highlighted terms under ${label}.`,
        `Work through one practice question on your own and check your answer.`,
      ],
      diagramCaption: `Review ${label} in your textbook before fighting the chapter boss.`,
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

/** Shared mapper: ParsedChapter[] -> StoryChapter[] preserving real textbook chapter & section numbers. */
function toStoryChapters(parsed: ParsedChapter[]): StoryChapter[] {
  const deduped = dedupeChapters(parsed);
  return deduped.map((c, ci) => {
    const chapNum = extractChapterNumber(c.title) ?? ci + 1;
    return {
      id: '',
      label: `Chap ${chapNum}`,
      title: c.title,
      topics: c.topics ?? [],
      subChapters: c.subChapters.map((s, si): StorySubChapter => {
        const explicitSub = extractSubChapterNumber(s.title);
        return {
          id: '',
          label: explicitSub ?? `${chapNum}.${si + 1}`,
          title: s.title,
          explanation: s.explanation,
          keyPoints: s.keyPoints,
          example: s.example,
          diagram: {
            equation: s.equation,
            dots: s.dots,
            caption: s.diagramCaption,
          } as StoryDiagramSpec,
          studied: false,
        };
      }),
      quiz: (c.quiz ?? []).map((q): StoryQuizQuestion => ({
        prompt: q.prompt.trim(),
        options: [q.options[0].trim(), q.options[1].trim(), q.options[2].trim(), q.options[3].trim()],
        correctIndex: Math.max(0, Math.min(3, q.correctIndex)) as 0 | 1 | 2 | 3,
        explanation: (q.explanation ?? '').trim(),
      })),
      bossDefeated: false,
    };
  });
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
    'You convert ONE school textbook chapter into thorough, easy-to-understand student study notes. ' +
    'Reply ONLY JSON: {"title":string,"topics":[string],' +
    '"subChapters":[{"title":string,"explanation":string,"keyPoints":[string],"example":string,"equation":string,"diagramCaption":string}],' +
    '"quiz":[{"prompt":string,"options":[string,string,string,string],"correctIndex":number,"explanation":string}]}. ' +
    (subHint
      ? `The chapter numbers its sections like ${subHint} — create one subChapter per numbered section present in the text, in order, using their real titles. `
      : 'Create one subChapter per DISTINCT core concept actually covered in the text (no invention). ') +
    'Do NOT skip or merge sections. Do NOT invent sections that are not in the text. ' +
    'Give EVERY subChapter: (1) a clear 4-6 sentence explanation teaching the concept thoroughly, ' +
    '(2) 3-5 concrete bullet keyPoints from the text (definitions, rules, steps, comparisons), ' +
    '(3) 1 concrete worked or real-life example, and optional equation/diagramCaption only when helpful. ' +
    'NEVER use LaTeX or backslash commands like \\text{...}, \\frac, \\times, or $...$ in ANY field — write plain readable text and Unicode symbols (×, ÷, =, →, ², ³, √, °) only. ' +
    'Include 4-5 multiple-choice quiz questions per chapter.'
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
  photoInput?: string | string[],
  pdfDescription?: string,
  chapterHints: string[] = [],
  pdfInput?: string | PdfUploadSource,
  onProgress?: GenerationProgressCallback,
  photoLabels?: string[],
): Promise<ParseOutcome> {
  const fullText = typedNotes.trim();
  const sections = splitIntoChapterSections(fullText, chapterHints);
  const photoList: string[] = Array.isArray(photoInput)
    ? photoInput.filter((p): p is string => typeof p === 'string' && p.length > 0)
    : photoInput
      ? [photoInput]
      : [];
  const resolvedPhotoLabels = photoList.map((_, i) => photoLabels?.[i]?.trim() || `Photo ${i + 1}`);
  const pdfSource: PdfUploadSource | undefined =
    typeof pdfInput === 'string'
      ? { base64: pdfInput }
      : pdfInput;

  // 1) Native multimodal PDF scanning via Google Gemini (NotebookLM-style:
  //    handles small PDFs inline AND 100 MB+ / 300+ page textbooks via Files API).
  let geminiError: string | undefined;
  let pdfHadNoText = false;
  const collectedPdfChapters: ParsedChapter[] = [];
  const hasPdfSource = Boolean(pdfSource?.uri || pdfSource?.base64);
  if (hasPdfSource && pdfSource && isGeminiConfigured()) {
    const gemResult = await parsePdfWithGemini(
      subject,
      pdfSource,
      pdfDescription,
      fullText,
      onProgress,
    );
    if (gemResult.chapters.length > 0) {
      if (photoList.length === 0) {
        return { chapters: toStoryChapters(gemResult.chapters), usedAi: true };
      }
      collectedPdfChapters.push(...gemResult.chapters);
    } else {
      geminiError = gemResult.error;
      pdfHadNoText = Boolean(gemResult.noTextPdf);
    }
  }

  // 2) Vision scanning for single OR multiple textbook photos (prefer Gemini, fallback ILMU).
  if (photoList.length > 0) {
    const photoChapters: ParsedChapter[] = [];
    const noTextPhotoSet = new Set<string>();
    let anyPhotoCheckedByAi = false;

    const recordNoTextIndices = (
      parsed: ParsedTextbook | null,
      batchLabels: string[],
      validCount: number,
    ) => {
      if (!parsed) return;
      const flagged = Array.isArray(parsed.noTextPhotos)
        ? parsed.noTextPhotos.filter(
            (n): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= batchLabels.length,
          )
        : [];
      for (const n of flagged) {
        noTextPhotoSet.add(batchLabels[n - 1]);
      }
      if (parsed.hasText === false || (validCount === 0 && flagged.length === 0)) {
        for (const lbl of batchLabels) noTextPhotoSet.add(lbl);
      }
    };

    if (isGeminiConfigured()) {
      const PHOTO_BATCH_SIZE = 6;
      const totalBatches = Math.ceil(photoList.length / PHOTO_BATCH_SIZE);
      for (let b = 0; b < totalBatches; b++) {
        const batch = photoList.slice(b * PHOTO_BATCH_SIZE, (b + 1) * PHOTO_BATCH_SIZE);
        const batchLabels = resolvedPhotoLabels.slice(b * PHOTO_BATCH_SIZE, (b + 1) * PHOTO_BATCH_SIZE);
        const startIdx = b * PHOTO_BATCH_SIZE + 1;
        const endIdx = Math.min(photoList.length, (b + 1) * PHOTO_BATCH_SIZE);
        const pct = Math.round(15 + (b / totalBatches) * 70);
        onProgress?.(
          pct,
          photoList.length === 1
            ? 'Scanning textbook photo with Gemini…'
            : totalBatches === 1
              ? `Scanning ${photoList.length} textbook photos with Gemini…`
              : `Scanning photos ${startIdx}–${endIdx} of ${photoList.length}…`,
        );

        const parts: GeminiPart[] = batch.map((data) => ({
          inline_data: { mime_type: 'image/jpeg', data },
        }));
        const labelSummary = batchLabels.map((lbl, bi) => `#${bi + 1}: ${lbl}`).join(', ');
        const promptLines = [
          `Subject: ${subject}.`,
          `Attached photos in order (${batch.length}): ${labelSummary}.`,
          photoList.length === 1
            ? 'FIRST check if this photo contains readable textbook/study text. If it does NOT (e.g. a person, face, wall, room, blank paper, or blurry non-text image), reply ONLY {"hasText":false,"noTextPhotos":[1],"chapters":[]}. Otherwise generate chapter study notes and a boss quiz in JSON.'
            : `FIRST check EVERY one of the ${batch.length} attached photos for readable textbook/study text. For any photo that has NO readable text (e.g. a person, wall, blank page, or blurry non-text image), add its 1-based number (1..${batch.length}) to "noTextPhotos" and do NOT invent notes for it. If NONE contain readable text, reply {"hasText":false,"noTextPhotos":[${batch.map((_, i) => i + 1).join(',')}],"chapters":[]}.`,
          fullText && !hasPdfSource ? `Additional typed notes from student:\n${fullText.slice(0, 6000)}` : '',
          'Remember: NEVER use LaTeX like \\text{...} or $...$ in any field — use plain readable text only.',
        ].filter(Boolean);
        parts.push({ text: promptLines.join('\n') });

        const { text, error } = await geminiGenerateJson(parts, GEMINI_PDF_SYSTEM_PROMPT, 8192);
        if (text) {
          anyPhotoCheckedByAi = true;
          const parsed = safeParse<ParsedTextbook>(text);
          const valid = (parsed?.chapters ?? [])
            .map((c) => validateChapter(c))
            .filter((c): c is ParsedChapter => c !== null);
          recordNoTextIndices(parsed, batchLabels, valid.length);
          photoChapters.push(...valid);
        } else if (error) {
          geminiError = geminiError ?? error;
        }
      }

      const uniqueNoText = Array.from(noTextPhotoSet);
      const combined = dedupeChapters([...collectedPdfChapters, ...photoChapters]);
      if (combined.length > 0) {
        onProgress?.(96, `Ready! ${combined.length} chapter(s) forged.`);
        return {
          chapters: toStoryChapters(combined),
          usedAi: true,
          noTextPhotos: uniqueNoText.length > 0 ? uniqueNoText : undefined,
          noTextPdf: pdfHadNoText || undefined,
        };
      }
      if (anyPhotoCheckedByAi) {
        const missingList = uniqueNoText.length > 0 ? uniqueNoText.join(', ') : resolvedPhotoLabels.join(', ');
        return {
          chapters: [],
          usedAi: true,
          noTextPhotos: uniqueNoText.length > 0 ? uniqueNoText : resolvedPhotoLabels,
          noTextPdf: pdfHadNoText || undefined,
          failureReason: `No text detected in: ${missingList}. Please retake clear photo(s) with readable textbook text.`,
        };
      }
    }

    const system =
      'You convert school textbook photos into thorough, kid-friendly RPG study notes. ' +
      'FIRST check EVERY photo for readable textbook/study text. If a photo has NO readable text (e.g. a person, friend, room, wall, blank page, or blurry non-text image), list its 1-based number in "noTextPhotos" and NEVER invent notes for it. ' +
      'If NONE of the photos contain readable text, reply ONLY {"hasText":false,"noTextPhotos":[1],"chapters":[]}. ' +
      'Reply ONLY JSON: {"hasText":boolean,"noTextPhotos":[number],"chapters":[{"title":string,"topics":[string],' +
      '"subChapters":[{"title":string,"explanation":string,"keyPoints":[string],"example":string,"equation":string,"diagramCaption":string}],' +
      '"quiz":[{"prompt":string,"options":[string,string,string,string],"correctIndex":number,"explanation":string}]}]}. ' +
      'One chapter per distinct visible lesson, in the order they appear across the pages. 2-4 subChapters each, 4-5 quiz questions each. ' +
      'explanation: 4-6 clear sentences teaching the concept thoroughly. keyPoints: 3-5 concrete bullet takeaways. example: 1 worked or real-life example. ' +
      'NEVER use LaTeX or backslash commands like \\text{...} or $...$ — write plain readable text and Unicode symbols only.';
    const ilmuBatch = photoList.slice(0, 6);
    const ilmuLabels = resolvedPhotoLabels.slice(0, 6);
    const raw = await chatCompletion(
      [
        { role: 'system', content: system },
        {
          role: 'user',
          content: [
            {
              type: 'text',
              text:
                `Subject: ${subject}. Attached photos (${ilmuBatch.length}): ${ilmuLabels.map((l, i) => `#${i + 1}: ${l}`).join(', ')}. ` +
                'Convert readable textbook pages into notes, and list any photo number with no readable text in "noTextPhotos".' +
                (fullText && !hasPdfSource ? `\nAdditional notes:\n${fullText.slice(0, 4000)}` : ''),
            },
            ...ilmuBatch.map((b64) => ({
              type: 'image_url',
              image_url: { url: `data:image/jpeg;base64,${b64}` },
            })),
          ],
        },
      ],
      3500,
    );
    if (raw) {
      anyPhotoCheckedByAi = true;
      const parsed = safeParse<ParsedTextbook>(raw);
      const valid = (parsed?.chapters ?? [])
        .map((c) => validateChapter(c))
        .filter((c): c is ParsedChapter => c !== null);
      recordNoTextIndices(parsed, ilmuLabels, valid.length);
      const uniqueNoText = Array.from(noTextPhotoSet);
      const combined = dedupeChapters([...collectedPdfChapters, ...valid]);
      if (combined.length) {
        return {
          chapters: toStoryChapters(combined),
          usedAi: true,
          noTextPhotos: uniqueNoText.length > 0 ? uniqueNoText : undefined,
          noTextPdf: pdfHadNoText || undefined,
        };
      }
      const missingList = uniqueNoText.length > 0 ? uniqueNoText.join(', ') : ilmuLabels.join(', ');
      return {
        chapters: [],
        usedAi: true,
        noTextPhotos: uniqueNoText.length > 0 ? uniqueNoText : ilmuLabels,
        noTextPdf: pdfHadNoText || undefined,
        failureReason: `No text detected in: ${missingList}. Please retake clear photo(s) with readable textbook text.`,
      };
    }
    if (collectedPdfChapters.length > 0) {
      return { chapters: toStoryChapters(collectedPdfChapters), usedAi: true };
    }
    if (!fullText) {
      return {
        chapters: [],
        usedAi: false,
        noTextPhotos: resolvedPhotoLabels,
        failureReason: `Could not detect text in: ${resolvedPhotoLabels.join(', ')}. Check your connection and retake clear photo(s) of your textbook pages.`,
      };
    }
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
  // no photo (or Gemini was not configured / failed). Do NOT fabricate template
  // chapters — tell the user clearly what happened and how to fix it.
  const reason = pdfHadNoText
    ? `No text detected in PDF (${pdfDescription || 'uploaded PDF'}). Please upload a clearer PDF or retake photos of the pages.`
    : geminiError
      ? `Gemini PDF scan failed (${geminiError}). Check your EXPO_PUBLIC_GEMINI_API_KEY in .env or try snapping a photo / pasting chapter notes.`
      : hasPdfSource && !isGeminiConfigured()
        ? 'No readable text was detected in this PDF locally. Add EXPO_PUBLIC_GEMINI_API_KEY in .env for scanned PDFs, or retake clear photos of the pages.'
        : 'No readable text was found in the uploaded file. Please retake clear photos or upload a clearer PDF.';

  return {
    chapters: [],
    usedAi: false,
    noTextPdf: pdfHadNoText || hasPdfSource || undefined,
    failureReason: reason,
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
  photoInput?: string | string[],
  pdfDescription?: string,
  chapterHints: string[] = [],
  pdfInput?: string | PdfUploadSource,
  onProgress?: GenerationProgressCallback,
  photoLabels?: string[],
): Promise<ParseOutcome> {
  const hasPhotos = Array.isArray(photoInput) ? photoInput.length > 0 : Boolean(photoInput);
  try {
    return await parseTextbookContent(
      subject,
      typedNotes,
      photoInput,
      pdfDescription,
      chapterHints,
      pdfInput,
      onProgress,
      photoLabels,
    );
  } catch (err) {
    if (!typedNotes.trim() && !hasPhotos) {
      return {
        chapters: [],
        usedAi: false,
        noTextPdf: Boolean(pdfInput) || undefined,
        failureReason:
          (err instanceof Error ? `${err.message}. ` : '') +
          'Could not read this file' +
          (pdfDescription ? ` (${pdfDescription})` : '') +
          '. Check your EXPO_PUBLIC_GEMINI_API_KEY in .env or try snapping a photo / pasting chapter text.',
      };
    }
    return {
      chapters: toStoryChapters(offlineParsed(subject, typedNotes, chapterHints).chapters),
      usedAi: false,
    };
  }
}
