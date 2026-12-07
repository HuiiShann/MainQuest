/**
 * Pure quest rules shared by Child Mode screens: title cleanup, reward caps,
 * duplicate detection and level/XP math. No React, no storage — easy to test.
 */

/** Reward limits for one quest (AI output and edits are clamped to these). */
export const QUEST_REWARD_LIMITS = {
  coins: { min: 1, max: 50 },
  minutes: { min: 1, max: 30 },
} as const;

export const QUEST_TITLE_MAX = 60;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, Math.round(value)));

export function clampCoins(value: number): number {
  return clamp(Number.isFinite(value) ? value : QUEST_REWARD_LIMITS.coins.min, QUEST_REWARD_LIMITS.coins.min, QUEST_REWARD_LIMITS.coins.max);
}

export function clampMinutes(value: number): number {
  return clamp(Number.isFinite(value) ? value : QUEST_REWARD_LIMITS.minutes.min, QUEST_REWARD_LIMITS.minutes.min, QUEST_REWARD_LIMITS.minutes.max);
}

/**
 * Strip generator noise from a quest title: leading "[QUEST 1]", "Quest 2:",
 * "1." / "2)" numbering, bullets and emoji; collapse whitespace; cap length.
 */
export function cleanQuestTitle(raw: string): string {
  let title = raw
    .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, '')
    .replace(/^\s*[[(]\s*quest\s*#?\s*\d+\s*[\])]\s*[:\-–—]?\s*/i, '')
    .replace(/^\s*quest\s*#?\s*\d+\s*[:\-–—.)]\s*/i, '')
    .replace(/^\s*\d+\s*[.)\-:]\s+/, '')
    .replace(/^\s*[-•*·]\s+/, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (title.length > QUEST_TITLE_MAX) {
    title = `${title.slice(0, QUEST_TITLE_MAX - 1).trimEnd()}…`;
  }
  return title;
}

/** Comparison key for duplicate detection: lowercase, no punctuation, single spaces. */
export function questTitleKey(title: string): string {
  return cleanQuestTitle(title)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Drop items whose title matches an existing open quest or an earlier item in
 * the same batch. Returns the kept items and how many were skipped.
 */
export function dedupeByTitle<T extends { title: string }>(
  items: T[],
  existingTitles: string[],
): { kept: T[]; skipped: number } {
  const seen = new Set(existingTitles.map(questTitleKey));
  const kept: T[] = [];
  for (const item of items) {
    const key = questTitleKey(item.title);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    kept.push(item);
  }
  return { kept, skipped: items.length - kept.length };
}

/**
 * "Finish today's homework today": a quest is due at 23:59 on its due date,
 * or — when it has none (older quests) — at 23:59 on the day it was added.
 * The child can't push the date back, so there's no way to dodge overdue.
 */
export function isOverdue(dueDate: string | null, createdAt?: string | null, now: Date = new Date()): boolean {
  let due: Date;
  if (dueDate) {
    due = new Date(dueDate.length === 10 ? `${dueDate}T23:59:59` : dueDate);
  } else if (createdAt) {
    const created = new Date(createdAt);
    if (Number.isNaN(created.getTime())) return false;
    due = new Date(created.getFullYear(), created.getMonth(), created.getDate(), 23, 59, 59);
  } else {
    return false;
  }
  return !Number.isNaN(due.getTime()) && due.getTime() < now.getTime();
}

/**
 * Effective reward on verification: on-time quests earn 100% coins + game mins;
 * overdue catch-up quests earn 50% coins (min 1) and 0 extra game minutes.
 */
export function effectiveQuestRewards(
  quest: { xp_coins: number; reward_mins: number; due_date: string | null; created_at?: string | null; status?: string },
  now: Date = new Date(),
): { coins: number; mins: number; isOverdue: boolean } {
  const overdue = quest.status !== 'verified' && isOverdue(quest.due_date, quest.created_at, now);
  if (!overdue) {
    return { coins: quest.xp_coins, mins: quest.reward_mins, isOverdue: false };
  }
  return {
    coins: Math.max(1, Math.round(quest.xp_coins * 0.5)),
    mins: 0,
    isOverdue: true,
  };
}

/** Work order: rejected first (needs a redo), then overdue, then oldest first. */
export function compareQuestPriority(
  a: { status: string; due_date: string | null; created_at: string },
  b: { status: string; due_date: string | null; created_at: string },
): number {
  const rank = (q: { status: string; due_date: string | null; created_at: string }) =>
    q.status === 'rejected' ? 0 : isOverdue(q.due_date, q.created_at) ? 1 : 2;
  return rank(a) - rank(b) || a.created_at.localeCompare(b.created_at);
}

// ---------------- Level / XP ----------------

const LEVEL_TITLES = ['Sprout', 'Apprentice', 'Adventurer', 'Knight', 'Champion', 'Hero', 'Legend'] as const;

/** XP needed to go from `level` to `level + 1` (level 1 → 2 needs 100). */
export function xpToNextLevel(level: number): number {
  return 100 * level;
}

export interface LevelInfo {
  level: number;
  title: string;
  /** XP earned inside the current level. */
  xpIntoLevel: number;
  /** XP the current level needs in total before the next one. */
  xpForNextLevel: number;
  totalXp: number;
}

/** Single source of truth for the level shown anywhere in the app. */
export function getLevel(totalXp: number): LevelInfo {
  const xp = Math.max(0, Math.floor(totalXp));
  let level = 1;
  let remaining = xp;
  while (remaining >= xpToNextLevel(level)) {
    remaining -= xpToNextLevel(level);
    level += 1;
  }
  const title = LEVEL_TITLES[Math.min(level - 1, LEVEL_TITLES.length - 1)];
  return { level, title, xpIntoLevel: remaining, xpForNextLevel: xpToNextLevel(level), totalXp: xp };
}

/** Total XP = coins earned from verified quests (rewards double as XP) + check-in bonus XP. */
export function totalXpFromQuests(quests: { status: string; xp_coins: number }[], xpBonus = 0): number {
  const questXp = quests.reduce((sum, q) => (q.status === 'verified' ? sum + Math.max(0, q.xp_coins) : sum), 0);
  return questXp + Math.max(0, Math.floor(xpBonus));
}

/** XP awarded per daily check-in. */
export const CHECKIN_XP = 1;
/** Coins awarded each time the hero levels up (any level, any source). */
export const LEVEL_UP_COIN_REWARD = 50;

// ---------------- Game time ----------------

/**
 * Minutes the child can actually play today: the earned bank, capped by what
 * is left of the parent's daily limit. `usedTodayMins` is real tracked usage
 * (0 when no tracking is available).
 */
export function gameMinutesAvailableToday(bankMins: number, dailyLimitMins: number, usedTodayMins: number): number {
  const leftToday = Math.max(0, dailyLimitMins - Math.max(0, usedTodayMins));
  return Math.max(0, Math.min(Math.floor(bankMins), leftToday));
}
