/**
 * ilmuAi — OpenAI-compatible REST client for the ILMU API.
 * All chat completions go through EXPO_PUBLIC_ILMU_API_BASE_URL with a
 * Bearer token; responses are fence-stripped before JSON.parse so
 * markdown-formatted replies never crash the app. Quest generation and
 * NPC stages have local fallbacks; photo verification does not (it reports
 * 'unavailable' instead of guessing).
 */

import { Platform } from 'react-native';
import * as ImageManipulator from 'expo-image-manipulator';
import { clampCoins, clampMinutes, cleanQuestTitle } from './questRules';

// Direct API base. On web, the ILMU gateway sends no CORS headers, so a
// same-origin Metro dev-server proxy is used instead (see metro.config.js):
// browser fetches /v1/* from localhost and Metro forwards to the real host.
const API_ORIGIN = process.env.EXPO_PUBLIC_ILMU_API_BASE_URL || 'https://api.ilmu.ai/v1';
const BASE_URL = Platform.OS === 'web' ? '/v1' : API_ORIGIN;
const API_KEY = process.env.EXPO_PUBLIC_ILMU_API_KEY || '';
const MODEL = process.env.EXPO_PUBLIC_ILMU_MODEL || 'ilmu-glm-5.3';

/**
 * How a verification result was produced. Only 'ai' (the model actually looked
 * at the photos) may change a quest's status or grant rewards; 'unavailable'
 * means nothing was checked and the child should retry later.
 */
export type VerificationSource = 'ai' | 'unavailable';

export interface VerificationOutcome {
  result: VerificationResult;
  source: VerificationSource;
}

export interface GeneratedQuest {
  title: string;
  subject: string;
  xp_coins: number;
  reward_mins: number;
}

export interface VerificationResult {
  verified: boolean;
  feedback: string;
}

export interface GeneratedNpcStage {
  chapter_title: string;
  npc_name: string;
  npc_intro: string;
  questions: {
    prompt: string;
    options: string[];
    correct_index: number;
    explanation: string;
  }[];
}

interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string | { type: string; text?: string; image_url?: { url: string } }[];
}

/** Remove ``` fences / leading "json" tags and any prose around the payload. */
function stripCodeFences(raw: string): string {
  let text = raw.trim();
  text = text.replace(/```[a-zA-Z]*\s*/g, '').replace(/```/g, '');
  const firstBrace = text.indexOf('{');
  const lastBrace = text.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    text = text.slice(firstBrace, lastBrace + 1);
  }
  return text.trim();
}

function safeParse<T>(raw: string): T | null {
  try {
    return JSON.parse(stripCodeFences(raw)) as T;
  } catch {
    return null;
  }
}

async function chatCompletion(messages: ChatMessage[], maxTokens = 1200, timeoutMs = 45000): Promise<string | null> {
  if (!API_KEY) {
    return null;
  }
  // One retry so a transient timeout/slow response doesn't instantly drop to
  // the offline fallback. Only genuine repeated failure returns null.
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      const res = await fetch(`${BASE_URL}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${API_KEY}`,
        },
        body: JSON.stringify({
          model: MODEL,
          messages,
          max_tokens: maxTokens,
          temperature: 0.7,
        }),
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (!res.ok) {
        // 4xx (bad key/model) won't fix itself on retry — bail out.
        if (res.status >= 400 && res.status < 500) {
          return null;
        }
        throw new Error(`HTTP ${res.status}`);
      }
      const json = (await res.json()) as {
        choices?: { message?: { content?: string } }[];
      };
      return json.choices?.[0]?.message?.content ?? null;
    } catch {
      if (attempt === 0) continue; // retry once on network/timeout/5xx
      return null;
    }
  }
  return null;
}

/**
 * Resize + compress a proof photo before upload/verification: max ~1200px on
 * the long edge at JPEG quality 0.65, so multi-page homework sends fast.
 * Returns the original base64 when manipulation fails (never blocks).
 */
export async function compressProofPhoto(base64: string): Promise<string> {
  try {
    const source = `data:image/jpeg;base64,${base64}`;
    const rendered = await ImageManipulator.ImageManipulator.manipulate(source)
      .resize({ width: 1200 })
      .renderAsync();
    const result = await rendered.saveAsync({
      compress: 0.65,
      format: ImageManipulator.SaveFormat.JPEG,
      base64: true,
    });
    return result.base64 ?? base64;
  } catch {
    return base64;
  }
}

// ---------------------------------------------------------------------------
// Deterministic local fallbacks
// ---------------------------------------------------------------------------

function hashString(text: string): number {
  let hash = 0;
  for (let i = 0; i < text.length; i++) {
    hash = (hash * 31 + text.charCodeAt(i)) >>> 0;
  }
  return hash;
}

const FALLBACK_SUBJECTS = ['Math', 'English', 'Science', 'General'];

/**
 * Keyword-driven subject classifier. Homework mentioning math/equations/
 * numbers is always Math, then English, Science, and General as fallbacks.
 * Used to normalize both AI-generated and offline fallback quest labels.
 */
export function normalizeSubject(subject: string, title: string): GeneratedQuest['subject'] {
  // A subject named in the title wins over the AI's label ("English summary of
  // chapter 3" tagged Math by the model is still English).
  const titleLower = title.toLowerCase();
  if (/\b(english|bahasa inggeris)\b/.test(titleLower)) return 'English';
  if (/\b(science|sains|biology|chemistry|physics)\b/.test(titleLower)) return 'Science';
  if (/\b(math|maths|mathematics|matematik)\b/.test(titleLower)) return 'Math';
  const haystack = `${title} ${subject}`.toLowerCase();
  if (/\b(math|maths|mathematics|algebra|equation|equations|geometry|geometric|fraction|fractions|decimal|decimals|multiplication|multiply|division|divide|subtraction|subtract|addition|add\b|arithmetic|calculus|trigonometry|number|numbers|calculate|calculation|counting|integer|integers|percentage|percentages|ratio|word problem|word problems|times table|times tables|long division)\b/.test(haystack)) {
    return 'Math';
  }
  if (/\b(english|essay|essays|vocabulary|vocab|spelling|grammar|writing|read|reading|comprehension|poem|poetry|story|stories|paragraph|sentence|sentences|idiom|idioms|synonym|synonyms|literature)\b/.test(haystack)) {
    return 'English';
  }
  if (/\b(science|biology|chemistry|physics|experiment|experiments|ecosystem|ecosystems|photosynthesis|cell|cells|atom|atoms|magnet|magnets|solar|planet|planets|food chain|energy|force|forces)\b/.test(haystack)) {
    return 'Science';
  }
  // Bare "General" stays General; anything else unclassified is General too.
  if (subject.trim().toLowerCase() === 'general') return 'General';
  // Equations like "3x + 2 = 8" or standalone digits strongly imply Math.
  if (/\d+\s*[+\-x×÷*/=]\s*\d+/.test(title)) return 'Math';
  return 'General';
}

function localBreakdown(homeworkText: string): GeneratedQuest[] {
  const seed = hashString(homeworkText || 'homework');
  const lines = homeworkText
    .split(/[\n.;,]+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 4);
  const quests: GeneratedQuest[] = [];
  const count = 3 + (seed % 3); // 3–5 quests
  for (let i = 0; i < count; i++) {
    const line = lines[i % Math.max(lines.length, 1)];
    const baseTitle = line
      ? line.slice(0, 60)
      : `Practice Set ${i + 1}`;
    const subject = FALLBACK_SUBJECTS[(seed + i) % FALLBACK_SUBJECTS.length];
    const title = `[QUEST ${i + 1}] ${baseTitle}`;
    quests.push({
      title,
      subject: normalizeSubject(subject, title),
      xp_coins: 10 + ((seed + i * 7) % 4) * 5, // 10–25 coins
      reward_mins: 5 + ((seed + i * 3) % 4) * 5, // 5–20 mins
    });
  }
  return quests;
}


function localNpcStage(subject: 'Math' | 'English', chapterNotes: string): GeneratedNpcStage {
  const seed = hashString(chapterNotes || subject);
  const note = (chapterNotes || `core ${subject} concepts`).slice(0, 40);
  const topicA = subject === 'Math' ? 'fractions' : 'past tense verbs';
  const topicB = subject === 'Math' ? 'word problems' : 'reading comprehension';
  const qPool = [
    {
      prompt: `Which statement best matches the chapter topic "${note}"?`,
      options: [
        `It builds toward mastering ${topicA}`,
        `It is only about memorizing dates`,
        `It has no real-world use`,
        `It skips ${topicB} entirely`,
      ],
      correct_index: 0,
      explanation: `The chapter notes focus on ${topicA}, the core skill of this stage.`,
    },
    {
      prompt: subject === 'Math'
        ? 'What is 3/4 of 40?'
        : 'Choose the correct past tense: "She ___ to the library yesterday."',
      options: subject === 'Math'
        ? ['25', '30', '34', '36']
        : ['go', 'goes', 'went', 'gone'],
      correct_index: subject === 'Math' ? 1 : 2,
      explanation: subject === 'Math'
        ? '40 ÷ 4 = 10, and 10 × 3 = 30.'
        : '"Went" is the simple past tense of "go".',
    },
    {
      prompt:
        subject === 'Math'
          ? 'Which strategy works best for tricky word problems?'
          : 'Which habit improves reading comprehension the most?',
      options:
        subject === 'Math'
          ? ['Guess quickly', 'List the knowns and unknowns first', 'Copy a friend', 'Skip the question']
          : ['Skim only the pictures', 'Summarize each paragraph as you read', 'Read as fast as possible', 'Avoid hard words'],
      correct_index: 1,
      explanation: 'Breaking the task into steps is the reliable champion strategy.',
    },
    {
      prompt: `Boss battle finisher: how should you practice "${note}" to truly master it?`,
      options: [
        'Watch videos without doing exercises',
        'Do a few problems daily and review mistakes',
        'Cram everything the night before',
        'Wait for someone else to solve it',
      ],
      correct_index: 1,
      explanation: 'Daily practice with mistake review is how heroes level up for real.',
    },
  ];
  const offset = seed % qPool.length;
  const questions = [0, 1, 2, 3].map((i) => qPool[(i + offset) % qPool.length]);
  return {
    chapter_title: `${subject}: ${note}`,
    npc_name: subject === 'Math' ? 'Elder Calculon' : 'Scribe Wordweaver',
    npc_intro:
      subject === 'Math'
        ? `Greetings, traveler! I am Elder Calculon, keeper of the ${topicA} vault. Answer my trials to pass this stage!`
        : `Well met! I am Scribe Wordweaver. My enchanted tome tests your ${topicB}. Answer well, brave one!`,
    questions,
  };
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/** Break homework text (or a photo, if base64Image is provided) into 3–5 RPG quests. */
export async function breakdownHomework(
  homeworkText: string,
  base64Image?: string,
): Promise<GeneratedQuest[]> {
  const system =
    'You are a quest generator for a kids homework RPG. Convert homework into 3 to 5 short RPG quests. ' +
    'Reply ONLY with JSON: {"quests":[{"title":string,"subject":string,"xp_coins":number,"reward_mins":number}]}. ' +
    'xp_coins between 10 and 25, reward_mins between 5 and 20.';
  const userContent: ChatMessage['content'] = [];
  if (homeworkText) {
    userContent.push({ type: 'text', text: `Homework to convert:\n${homeworkText}` });
  }
  if (base64Image) {
    userContent.push({
      type: 'image_url',
      image_url: { url: `data:image/jpeg;base64,${base64Image}` },
    });
  }
  if (userContent.length === 0) {
    userContent.push({ type: 'text', text: 'Homework to convert: (none provided, invent practice quests)' });
  }

  const raw = await chatCompletion(
    [
      { role: 'system', content: system },
      { role: 'user', content: userContent },
    ],
    900,
  );
  if (raw) {
    const parsed = safeParse<{ quests: GeneratedQuest[] }>(raw);
    if (parsed?.quests?.length) {
      return parsed.quests.slice(0, 5).map((q) => {
        const title = cleanQuestTitle(String(q.title ?? ''));
        return {
          title,
          subject: normalizeSubject(q.subject ?? 'General', title),
          xp_coins: clampCoins(Number(q.xp_coins)),
          reward_mins: clampMinutes(Number(q.reward_mins)),
        };
      });
    }
  }
  return localBreakdown(homeworkText);
}

/**
 * Verify homework proof photo(s). Uses vision if the model supports it, falls
 * back gracefully. Accepts 1+ staged photos sent together in one request.
 * The check is practical: genuine handwritten/completed schoolwork must be
 * visible (not blank paper, walls/ceilings, or random screens), but showing
 * fewer pages than a long quest description mentions is NOT penalized.
 * Photos are compressed first so multi-page submissions send quickly.
 * Returns the verdict plus HOW it was produced (`source`), so the UI can
 * distinguish a live AI check from a text-only or offline fallback.
 */
export async function verifyHomeworkPhoto(
  questTitle: string,
  base64Images: string[],
): Promise<VerificationOutcome> {
  const compressed = await Promise.all(
    base64Images.filter(Boolean).map((b64) => compressProofPhoto(b64)),
  );
  const images = compressed;
  const system =
    'Verify student homework photos. Reply ONLY JSON: {"verified":boolean,"feedback":string}. ' +
    'One short kid-friendly sentence. Pass if real handwritten/completed schoolwork is visible in any photo. ' +
    'Reject blank paper, walls, or unrelated screens. Partial pages are fine.';
  const dataUrls = images.map((b64) => `data:image/jpeg;base64,${b64}`);

  // Attempt vision-capable completion first (all staged photos in one message).
  const raw = await chatCompletion(
    [
      { role: 'system', content: system },
      {
        role: 'user',
        content: [
          {
            type: 'text',
            text: `Quest: "${questTitle}". ${images.length} proof photo(s). Completed?`,
          },
          ...dataUrls.map((url) => ({ type: 'image_url', image_url: { url } })),
        ],
      },
    ],
    300,
  );
  if (raw) {
    const parsed = safeParse<VerificationResult>(raw);
    if (parsed && typeof parsed.verified === 'boolean') {
      return { result: parsed, source: 'ai' };
    }
  }
  // The model was unreachable or could not read the photos. Never grade
  // without looking: report "not checked" so no reward is granted.
  return {
    result: {
      verified: false,
      feedback: "Couldn't check your photos right now. Keep them and try again when you're online.",
    },
    source: 'unavailable',
  };
}

/** Generate a 4-question NPC boss stage from chapter notes (optionally a textbook photo). */
export async function generateNpcStage(
  subject: 'Math' | 'English',
  chapterNotes: string,
  base64Image?: string,
): Promise<GeneratedNpcStage> {
  const system =
    'You generate RPG boss stages for kids from textbook chapter notes. ' +
    'Reply ONLY with JSON: {"chapter_title":string,"npc_name":string,"npc_intro":string,' +
    '"questions":[{"prompt":string,"options":[string,string,string,string],"correct_index":number,"explanation":string}]}. ' +
    'Exactly 4 multiple-choice questions, each with 4 options. npc_name should be a fantasy character. Keep language kid-friendly.';
  const userContent: ChatMessage['content'] = [
    { type: 'text', text: `Subject: ${subject}\nChapter notes:\n${chapterNotes || '(none — read the textbook photo)'}` },
  ];
  if (base64Image) {
    userContent.push({
      type: 'image_url',
      image_url: { url: `data:image/jpeg;base64,${base64Image}` },
    });
  }
  const raw = await chatCompletion(
    [
      { role: 'system', content: system },
      { role: 'user', content: userContent },
    ],
    1400,
  );
  if (raw) {
    const parsed = safeParse<GeneratedNpcStage>(raw);
    if (
      parsed &&
      parsed.questions?.length &&
      parsed.chapter_title &&
      parsed.npc_name &&
      parsed.npc_intro
    ) {
      return {
        ...parsed,
        questions: parsed.questions
          .filter((q) => q.options?.length === 4)
          .slice(0, 4)
          .map((q) => ({
            prompt: q.prompt,
            options: q.options,
            correct_index: Math.max(0, Math.min(3, q.correct_index)),
            explanation: q.explanation ?? '',
          })),
      };
    }
  }
  return localNpcStage(subject, chapterNotes);
}

/** True when an ILMU API key is configured. */
export function isIlmuConfigured(): boolean {
  return API_KEY.length > 0;
}

/**
 * Homework help chatbot: the child asks a question about their homework and
 * gets a short, friendly, step-by-step hint (not the full answer). Falls back
 * to a deterministic encouraging reply offline.
 */
export async function askHomeworkQuestion(question: string, subjectHint?: string): Promise<string> {
  const system =
    'You are a friendly study companion for a school kid stuck on homework. ' +
    'Give a SHORT answer (3-6 sentences max): guide them with a hint or the first step ' +
    'instead of doing the whole exercise, unless they ask for a definition. ' +
    'Be warm, use simple English, and end with one encouraging sentence.';
  const raw = await chatCompletion(
    [
      { role: 'system', content: system },
      {
        role: 'user',
        content: subjectHint
          ? `Subject: ${subjectHint}\nQuestion: ${question}`
          : `Question: ${question}`,
      },
    ],
    500,
  );
  if (raw && raw.trim()) {
    return raw.trim();
  }
  return "I'm offline right now, but here's my trick: re-read the question, underline the numbers or key words, and solve just the FIRST step. You've got this, hero!";
}
