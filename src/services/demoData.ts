/**
 * Sample data for the "Try Demo" mode (judges / new testers).
 *
 * Everything is generated relative to today so the demo always looks "live":
 * a 14-day history, a running streak, a few quests waiting for review and a
 * small story map. It is written only to demo-scoped storage (see demoMode.ts)
 * and never touches a real account.
 */

import type { AppData, Quest, RewardRequest, RewardRule } from '../types/database';
import type { StoryChapter, StoryData, StoryQuizQuestion, StorySubChapter, SubjectMap } from '../types/story';
import { DEFAULT_SKIN_ID, DEFAULT_UNLOCKED_SKINS } from '../constants/avatarSkins';
import { DEMO_HERO_ID, DEMO_HERO_NAME } from './demoMode';

const PROOF = 'demo://sample-proof';

function isoDay(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function daysAgo(n: number, hour = 17): Date {
  const d = new Date();
  d.setDate(d.getDate() - n);
  d.setHours(hour, 15, 0, 0);
  return d;
}

/** Deterministic id so reseeding the demo yields identical rows. */
function did(kind: string, n: number): string {
  return `00000000-0000-4000-8000-${kind}${String(n).padStart(12 - kind.length, '0')}`;
}

type VerifiedSeed = [daysAgo: number, subject: string, title: string, coins: number, mins: number, feedback: string];

const VERIFIED: VerifiedSeed[] = [
  [13, 'Math', 'Times tables 6 to 9 practice', 30, 15, 'Neat working and all answers correct. Great focus!'],
  [12, 'English', 'Read two pages and write a summary', 30, 15, 'Clear summary in your own words. Nice vocabulary.'],
  [11, 'Science', 'Label the parts of a plant', 30, 15, 'All parts labelled correctly. Lovely diagram.'],
  [10, 'Math', 'Fractions worksheet A', 35, 20, 'Fractions simplified correctly. Check question 7 next time.'],
  [9, 'General', 'Tidy desk and pack school bag', 20, 10, 'Desk looks organised. Good habit!'],
  [8, 'English', 'Spelling list week 3', 30, 15, 'Only one spelling slip. Well done.'],
  [7, 'Science', 'Water cycle mini poster', 40, 20, 'Creative poster that shows every stage clearly.'],
  [6, 'Math', 'Word problems set 2', 35, 20, 'Good method. Units written correctly.'],
  [5, 'English', 'Write five sentences with new words', 30, 15, 'Sentences are grammatical and make sense.'],
  [5, 'General', '15 minutes of reading before bed', 20, 10, 'Consistent reading routine. Keep it up!'],
  [4, 'Math', 'Geometry shapes review', 35, 20, 'Shapes and angles identified correctly.'],
  [4, 'Science', 'Magnet experiment write-up', 40, 20, 'Clear observations and a sensible conclusion.'],
  [3, 'English', 'Comprehension passage: The Lost Kite', 35, 20, 'Answers use evidence from the text. Excellent.'],
  [3, 'General', 'Help prepare dinner and wash up', 20, 10, 'Thanks for helping the family!'],
  [2, 'Math', 'Long division practice', 40, 20, 'Steps are neat and answers are correct.'],
  [2, 'Science', 'Observe and sketch the Moon phases', 30, 15, 'Accurate sketches with dates noted.'],
  [1, 'English', 'Handwriting page 12', 25, 10, 'Tidy, even handwriting.'],
  [1, 'Math', 'Mental maths speed round', 30, 15, 'Quick and accurate. Great improvement!'],
];

function buildQuests(): Quest[] {
  const quests: Quest[] = VERIFIED.map(([ago, subject, title, coins, mins, feedback], i) => {
    const created = daysAgo(ago, 16);
    return {
      id: did('a', i + 1),
      profile_id: DEMO_HERO_ID,
      title,
      subject,
      xp_coins: coins,
      reward_mins: mins,
      status: 'verified',
      proof_image_url: PROOF,
      ai_feedback: feedback,
      due_date: isoDay(created),
      created_at: created.toISOString(),
    };
  });

  const today = isoDay(new Date());
  const tomorrow = isoDay(daysAgo(-1));
  const yesterday = isoDay(daysAgo(1));
  const pending: (Partial<Quest> & Pick<Quest, "title" | "subject" | "xp_coins" | "reward_mins">)[] = [
    { title: 'Science chapter 3 revision notes', subject: 'Science', xp_coins: 40, reward_mins: 20, due_date: tomorrow },
    { title: 'Math homework: decimals page 24', subject: 'Math', xp_coins: 35, reward_mins: 20, due_date: today },
    { title: 'Write a short story about a dragon', subject: 'English', xp_coins: 45, reward_mins: 25, due_date: tomorrow },
    // Overdue catch-up quest (half coins, no game minutes) so the rule is visible.
    { title: 'Water the garden plants', subject: 'General', xp_coins: 20, reward_mins: 10, due_date: yesterday },
  ];
  pending.forEach((p, i) => {
    quests.push({
      id: did('b', i + 1),
      profile_id: DEMO_HERO_ID,
      title: p.title,
      subject: p.subject,
      xp_coins: p.xp_coins,
      reward_mins: p.reward_mins,
      status: 'pending',
      proof_image_url: null,
      ai_feedback: null,
      due_date: p.due_date ?? null,
      created_at: daysAgo(i === 3 ? 2 : 0, 8).toISOString(),
    });
  });

  // One rejected quest so the "redo" flow and AI feedback are visible.
  quests.push({
    id: did('c', 1),
    profile_id: DEMO_HERO_ID,
    title: 'Copy out the 5 times table neatly',
    subject: 'Math',
    xp_coins: 25,
    reward_mins: 10,
    status: 'rejected',
    proof_image_url: PROOF,
    ai_feedback:
      'The photo is blurry and the last two rows are cut off. Please retake it in good light with the whole page in view.',
    due_date: isoDay(daysAgo(0)),
    created_at: daysAgo(1, 15).toISOString(),
  });

  return quests;
}

function buildRewards(): RewardRule[] {
  const created = daysAgo(14).toISOString();
  const mk = (n: number, title: string, cost: number, type: RewardRule['reward_type'], mins: number | null): RewardRule => ({
    id: did('d', n),
    profile_id: DEMO_HERO_ID,
    title,
    cost_coins: cost,
    reward_type: type,
    playtime_mins: mins,
    is_active: true,
    created_at: created,
  });
  return [
    mk(1, '30 Extra Minutes of Weekend Gaming', 40, 'playtime', 30),
    mk(2, 'Movie Night with the Family', 80, 'real_world', null),
    mk(3, 'Choose Friday Dinner Menu', 25, 'real_world', null),
    mk(4, 'Ice Cream Trip', 60, 'real_world', null),
  ];
}

function buildRewardRequests(): RewardRequest[] {
  return [
    {
      id: did('e', 1),
      profile_id: DEMO_HERO_ID,
      title: 'Ice Cream Trip',
      cost_coins: 60,
      reward_type: 'real_world',
      playtime_mins: null,
      status: 'pending',
      created_at: daysAgo(0, 9).toISOString(),
      reviewed_at: null,
    },
  ];
}

export function buildDemoAppData(articles: AppData['articles']): AppData {
  const quests = buildQuests();
  return {
    profile: {
      id: DEMO_HERO_ID,
      child_name: DEMO_HERO_NAME,
      parent_pin: '1234',
      coins: 120,
      unlocked_playtime_mins: 45,
      streak_days: 6,
      daily_game_limit_mins: 60,
      active_theme: 'pixel_dark',
      xp_bonus: 6,
      avatar_gender: 'boy',
      equipped_outfit: DEFAULT_SKIN_ID,
      unlocked_outfits: DEFAULT_UNLOCKED_SKINS.slice(),
      created_at: daysAgo(14).toISOString(),
    },
    quests,
    chapters: [],
    rewards: buildRewards(),
    articles,
    redemptions: [],
    rewardRequests: buildRewardRequests(),
  };
}

/** Check-in history for the current month: the last 6 days, 'd5' chest not yet claimed. */
export function buildDemoCheckIns(): Record<string, { days: string[]; claimed: string[] }> {
  const out: Record<string, { days: string[]; claimed: string[] }> = {};
  for (let n = 0; n < 6; n++) {
    const d = daysAgo(n);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    (out[key] ??= { days: [], claimed: [] }).days.push(isoDay(d));
  }
  return out;
}

// ---------------------------------------------------------------------------
// Story map
// ---------------------------------------------------------------------------

function sub(
  n: number,
  label: string,
  title: string,
  explanation: string,
  keyPoints: string[],
  example: string,
  equation: string,
  studied: boolean,
): StorySubChapter {
  return {
    id: did('f', n),
    label,
    title,
    explanation,
    keyPoints,
    example,
    diagram: { equation, caption: title },
    studied,
  };
}

function q(
  prompt: string,
  options: [string, string, string, string],
  correctIndex: 0 | 1 | 2 | 3,
  explanation: string,
): StoryQuizQuestion {
  return { prompt, options, correctIndex, explanation };
}

export function buildDemoStoryData(): StoryData {
  const fractions: StoryChapter = {
    id: did('1', 1),
    label: 'Chap 1',
    title: 'Fractions',
    topics: ['Parts of a whole', 'Equivalent fractions'],
    subChapters: [
      sub(
        1,
        '1.1',
        'What is a fraction?',
        'A fraction describes a part of a whole. The bottom number (denominator) tells you how many equal pieces the whole is cut into. The top number (numerator) tells you how many of those pieces you are talking about. If a pizza is cut into 8 equal slices and you eat 3, you ate 3/8 of the pizza.',
        ['Denominator = total equal parts', 'Numerator = parts you have', 'Parts must be equal in size'],
        'A chocolate bar has 4 equal squares. Eating 1 square means you ate 1/4 of the bar.',
        'Fraction = parts you have / total equal parts',
        true,
      ),
      sub(
        2,
        '1.2',
        'Equivalent fractions',
        'Different fractions can show the same amount. To make an equivalent fraction, multiply or divide the top and the bottom by the same number. Because you do the same thing to both, the value does not change. For example, 1/2 and 2/4 are the same amount of pizza.',
        ['Multiply top and bottom by the same number', 'Divide top and bottom by the same number', 'The value stays the same'],
        '1/2 = 2/4 = 4/8, because each time both numbers are multiplied by 2.',
        '1/2 = 2/4 = 4/8',
        false,
      ),
    ],
    quiz: [
      q('In 3/5, what does the 5 tell us?', ['Parts we have', 'Total equal parts', 'The answer', 'The size of each part'], 1, 'The denominator (bottom number) is the total number of equal parts.'),
      q('Which fraction equals 1/2?', ['2/3', '3/5', '4/8', '1/3'], 2, '4/8 simplifies to 1/2 because both numbers divide by 4.'),
      q('A cake is cut into 6 equal slices and you eat 2. What fraction did you eat?', ['2/6', '6/2', '2/4', '4/6'], 0, 'You ate 2 of 6 equal slices, so 2/6.'),
      q('Which is the same as 3/4?', ['6/8', '3/8', '4/3', '6/4'], 0, 'Multiply top and bottom by 2: 3/4 = 6/8.'),
      q('Pieces in a fraction must be…', ['Different sizes', 'Equal in size', 'Red', 'Odd numbers'], 1, 'A fraction only makes sense when the whole is split into equal parts.'),
    ],
    bossDefeated: true,
    bossDefeatedAt: daysAgo(3, 18).toISOString(),
  };

  const plants: StoryChapter = {
    id: did('1', 2),
    label: 'Chap 2',
    title: 'Plants and Photosynthesis',
    topics: ['Parts of a plant', 'How plants make food'],
    subChapters: [
      sub(
        3,
        '2.1',
        'Parts of a plant',
        'Most plants have roots, a stem, leaves and flowers. Roots hold the plant in the soil and take in water. The stem carries water up to the leaves and holds the plant up. Leaves make food for the plant, and flowers help make seeds.',
        ['Roots: anchor and absorb water', 'Stem: support and transport', 'Leaves: make food', 'Flowers: make seeds'],
        'When you water a plant, the roots absorb the water and the stem carries it up to the leaves.',
        'Roots → Stem → Leaves → Flower',
        true,
      ),
      sub(
        4,
        '2.2',
        'Photosynthesis',
        'Photosynthesis is how plants make their own food. Leaves take in sunlight and carbon dioxide from the air, and roots take in water. Using the energy from sunlight, the plant turns these into sugar for food and releases oxygen that we breathe.',
        ['Needs sunlight, water and carbon dioxide', 'Makes sugar (food) and oxygen', 'Happens mostly in the leaves'],
        'A plant kept in a dark cupboard becomes weak because it cannot photosynthesise without light.',
        'Sunlight + Water + CO₂ → Sugar + Oxygen',
        false,
      ),
    ],
    quiz: [
      q('Which part of a plant absorbs water from the soil?', ['Leaves', 'Flowers', 'Roots', 'Fruit'], 2, 'Roots absorb water and minerals from the soil.'),
      q('What gas do plants release during photosynthesis?', ['Carbon dioxide', 'Oxygen', 'Nitrogen', 'Smoke'], 1, 'Plants release oxygen as a by-product of photosynthesis.'),
      q('Where does most photosynthesis happen?', ['Roots', 'Stem', 'Leaves', 'Seeds'], 2, 'Leaves contain the green material that captures sunlight.'),
      q('What does a plant need for photosynthesis?', ['Sunlight, water, CO₂', 'Only soil', 'Only wind', 'Sugar and oxygen'], 0, 'Sunlight, water and carbon dioxide are the ingredients.'),
      q('What is the job of the stem?', ['Make seeds', 'Support and carry water', 'Absorb sunlight only', 'Make flowers bloom'], 1, 'The stem holds the plant up and transports water to the leaves.'),
    ],
    bossDefeated: false,
  };

  const writing: StoryChapter = {
    id: did('1', 3),
    label: 'Chap 1',
    title: 'Writing Better Sentences',
    topics: ['Nouns and verbs', 'Joining sentences'],
    subChapters: [
      sub(
        5,
        '1.1',
        'Nouns and verbs',
        'Every sentence needs a noun and a verb. A noun names a person, place or thing. A verb tells what the noun does. In the sentence "The dog runs", dog is the noun and runs is the verb.',
        ['Noun = person, place or thing', 'Verb = action or state', 'A sentence needs both'],
        '"Mia reads a book." Mia and book are nouns; reads is the verb.',
        'Noun + Verb = a sentence',
        false,
      ),
    ],
    quiz: [
      q('Which word is a verb in "The cat jumps"?', ['The', 'cat', 'jumps', 'None'], 2, 'Jumps is the action.'),
      q('Which word is a noun?', ['quickly', 'banana', 'run', 'bright'], 1, 'A banana is a thing, so it is a noun.'),
      q('A complete sentence needs…', ['Only a noun', 'A noun and a verb', 'Only adjectives', 'A question mark'], 1, 'A noun and a verb make a complete idea.'),
    ],
    bossDefeated: false,
  };

  const maps: SubjectMap[] = [
    { id: did('2', 1), subject: 'Math', chapters: [fractions], createdAt: daysAgo(12).toISOString() },
    { id: did('2', 2), subject: 'Science', chapters: [plants], createdAt: daysAgo(8).toISOString() },
    { id: did('2', 3), subject: 'English', chapters: [writing], createdAt: daysAgo(5).toISOString() },
  ];

  return {
    maps,
    clearedBosses: [
      {
        id: did('3', 1),
        mapId: maps[0].id,
        chapterId: fractions.id,
        subject: 'Math',
        chapterLabel: fractions.label,
        chapterTitle: fractions.title,
        rewardCoins: 40,
        rewardMins: 20,
        clearedAt: fractions.bossDefeatedAt ?? daysAgo(3).toISOString(),
      },
    ],
  };
}
