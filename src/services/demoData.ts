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

const FEEDBACK = [
  'Neat working and the answers are correct. Great focus!',
  'Clear and complete. Nice effort on this one.',
  'Good job, the photo shows all the work. Keep it up!',
  'Well done. Only a tiny slip, but the method is right.',
];

/**
 * 14 days of verified quests, following the pattern of the team's existing
 * `supabase/seed_demo_history.sql` (2-4 quests a day, lighter weekends, same
 * title styles and coin/minute ranges). Titles are made unique so the demo
 * never shows duplicate quests.
 */
function buildVerifiedHistory(): Quest[] {
  const out: Quest[] = [];
  const counts = [0, 0, 0, 0];
  for (let offset = 13; offset >= 0; offset--) {
    const day = daysAgo(offset, 16);
    const count = 2 + ((13 - offset) % 3);
    const isoDow = day.getDay() === 0 ? 7 : day.getDay();
    const verified =
      isoDow >= 6 ? Math.max(1, count - 2) : count - ((13 - offset) % 4 === 0 && count > 1 ? 1 : 0);
    for (let i = 1; i <= verified; i++) {
      const kind = (offset + i) % 4;
      counts[kind] += 1;
      const n = counts[kind];
      const title = [
        `Math worksheet page ${10 + n}`,
        `English essay draft (part ${n})`,
        `Science vocab list ${n}`,
        `Reading log chapter ${n}`,
      ][kind];
      out.push({
        id: did('a', out.length + 1),
        profile_id: DEMO_HERO_ID,
        title,
        subject: ['Math', 'English', 'Science', 'General'][kind],
        xp_coins: 10 + ((offset * 3 + i * 7) % 4) * 5,
        reward_mins: 5 + ((offset * 5 + i * 3) % 4) * 5,
        status: 'verified',
        proof_image_url: PROOF,
        ai_feedback: FEEDBACK[(offset + i) % FEEDBACK.length],
        due_date: isoDay(day),
        created_at: day.toISOString(),
      });
    }
  }
  return out;
}

function buildQuests(): Quest[] {
  const quests: Quest[] = buildVerifiedHistory();

  const today = isoDay(new Date());
  // "Today's work, today": every quest is due the day it was made (no future dates).
  const twoDaysAgo = isoDay(daysAgo(2));
  const pending: (Partial<Quest> & Pick<Quest, "title" | "subject" | "xp_coins" | "reward_mins">)[] = [
    // Titles and rewards below come from the app's original sample quests / AI-forged quests.
    { title: 'Math exercises page 30 odd numbers', subject: 'Math', xp_coins: 10, reward_mins: 5, due_date: today },
    { title: 'One More Magic', subject: 'Math', xp_coins: 10, reward_mins: 5, due_date: today },
    { title: 'AI Quiz Prep — Conquer Quiz 1', subject: 'General', xp_coins: 15, reward_mins: 10, due_date: today },
    // Overdue catch-up quest (half coins, no game minutes) so the rule is visible.
    { title: 'Counting Beyond the Wall', subject: 'Math', xp_coins: 12, reward_mins: 5, due_date: twoDaysAgo },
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
    title: 'Science vocab list 11',
    subject: 'Science',
    xp_coins: 20,
    reward_mins: 5,
    status: 'rejected',
    proof_image_url: PROOF,
    ai_feedback:
      'The photo is blurry and the last rows are cut off. Please retake it in good light with the whole page in view.',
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
    mk(4, 'Ice cream', 20, 'real_world', null),
    mk(5, 'Ultra man', 100, 'real_world', null),
  ];
}

function buildRewardRequests(): RewardRequest[] {
  return [
    {
      id: did('e', 1),
      profile_id: DEMO_HERO_ID,
      title: 'Ice cream',
      cost_coins: 20,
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
      coins: 5000,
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

/**
 * Sample gaming minutes for the Summary charts, following the team's existing
 * `seed_demo_history.sql`: 40-75 min a day, with three overtime days
 * (2, 6 and 11 days ago) that burst 25 min past the usual amount.
 */
export function demoPlaytimeFor(daysBack: number): { mins: number; overtime: boolean } {
  const overtime = daysBack === 2 || daysBack === 6 || daysBack === 11;
  const base = 40 + ((daysBack * 11 + 7) % 36);
  return { mins: overtime ? base + 25 : base, overtime };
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
    label: 'Chap 1',
    title: 'Plants and Photosynthesis',
    topics: ['Parts of a plant', 'How plants make food'],
    subChapters: [
      sub(
        3,
        '1.1',
        'Parts of a plant',
        'Most plants have roots, a stem, leaves and flowers. Roots hold the plant in the soil and take in water. The stem carries water up to the leaves and holds the plant up. Leaves make food for the plant, and flowers help make seeds.',
        ['Roots: anchor and absorb water', 'Stem: support and transport', 'Leaves: make food', 'Flowers: make seeds'],
        'When you water a plant, the roots absorb the water and the stem carries it up to the leaves.',
        'Roots → Stem → Leaves → Flower',
        true,
      ),
      sub(
        4,
        '1.2',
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


  const decimals: StoryChapter = {
    id: did('1', 4),
    label: 'Chap 2',
    title: 'Decimals',
    topics: ['Tenths and hundredths', 'Comparing decimals'],
    subChapters: [
      sub(
        6,
        '2.1',
        'What are decimals?',
        'A decimal is another way to write a fraction whose bottom number is 10, 100 or 1000. The dot is called the decimal point. The first digit after it shows tenths and the second shows hundredths. So 0.5 means 5 tenths, which is the same as 1/2.',
        ['Decimal point separates whole numbers from parts', '1st digit after the point = tenths', '2nd digit after the point = hundredths'],
        '0.75 is 7 tenths and 5 hundredths, the same as 75/100 or 3/4.',
        '0.5 = 5/10 = 1/2',
        true,
      ),
      sub(
        7,
        '2.2',
        'Comparing decimals',
        'To compare decimals, line up the decimal points and compare digit by digit from the left. Write extra zeros if it helps: 0.5 becomes 0.50. The number with the larger first different digit is bigger, so 0.5 is larger than 0.45 because 50 hundredths is more than 45 hundredths.',
        ['Line up the decimal points', 'Compare from the left', 'Add zeros to make lengths equal'],
        'Compare 0.8 and 0.75: write 0.80 and 0.75. 80 is more than 75, so 0.8 is larger.',
        '0.80 > 0.75',
        true,
      ),
    ],
    quiz: [
      q('What does the 3 mean in 0.3?', ['3 ones', '3 tenths', '3 hundredths', '30'], 1, 'The first digit after the decimal point is the tenths place.'),
      q('Which decimal equals 1/2?', ['0.2', '0.12', '0.5', '5.0'], 2, '1/2 = 5/10 = 0.5.'),
      q('Which is the largest?', ['0.4', '0.35', '0.09', '0.3'], 0, '0.4 = 0.40, which is more than 0.35, 0.09 and 0.30.'),
      q('0.25 is the same as…', ['1/4', '1/5', '2/5', '25/10'], 0, '25/100 simplifies to 1/4.'),
      q('Which shows tenths?', ['0.07', '0.7', '7.0', '0.007'], 1, '0.7 is 7 tenths.'),
    ],
    bossDefeated: true,
    bossDefeatedAt: daysAgo(1, 18).toISOString(),
  };

  const area: StoryChapter = {
    id: did('1', 5),
    label: 'Chap 3',
    title: 'Perimeter and Area',
    topics: ['Distance around a shape', 'Space inside a shape'],
    subChapters: [
      sub(
        8,
        '3.1',
        'Perimeter',
        'Perimeter is the total distance around the outside of a shape. Walk along every side and add the lengths together. For a rectangle with length 6 cm and width 4 cm, the perimeter is 6 + 4 + 6 + 4 = 20 cm.',
        ['Perimeter = add all the sides', 'Measured in cm, m or other lengths', 'Rectangle: 2 × (length + width)'],
        'A garden 8 m long and 3 m wide needs 2 × (8 + 3) = 22 m of fence.',
        'Perimeter = 2 × (length + width)',
        false,
      ),
      sub(
        9,
        '3.2',
        'Area',
        'Area is how much flat space is inside a shape. For a rectangle, multiply the length by the width. Area is measured in square units such as cm². A 6 cm by 4 cm rectangle has an area of 24 cm².',
        ['Area = length × width (rectangle)', 'Measured in square units (cm²)', 'Perimeter and area are different ideas'],
        'A mat 5 m long and 2 m wide covers 5 × 2 = 10 m² of floor.',
        'Area = length × width',
        false,
      ),
    ],
    quiz: [
      q('What is the perimeter of a rectangle 5 cm by 3 cm?', ['8 cm', '15 cm', '16 cm', '30 cm'], 2, '2 × (5 + 3) = 16 cm.'),
      q('What is the area of a rectangle 5 cm by 3 cm?', ['8 cm²', '15 cm²', '16 cm²', '30 cm²'], 1, '5 × 3 = 15 cm².'),
      q('Area is measured in…', ['cm', 'cm²', 'kg', 'minutes'], 1, 'Area uses square units.'),
      q('A square has sides of 4 cm. Its perimeter is…', ['8 cm', '12 cm', '16 cm', '20 cm'], 2, '4 × 4 sides = 16 cm.'),
    ],
    bossDefeated: false,
  };

  const waterCycle: StoryChapter = {
    id: did('1', 6),
    label: 'Chap 2',
    title: 'The Water Cycle',
    topics: ['Evaporation', 'Condensation and rain'],
    subChapters: [
      sub(
        10,
        '2.1',
        'Evaporation and condensation',
        'The sun warms water in seas, rivers and puddles and turns it into invisible water vapour. This is evaporation. High in the sky the vapour cools and turns back into tiny drops of water that gather as clouds. This is condensation.',
        ['Evaporation: liquid water becomes vapour', 'Condensation: vapour becomes liquid drops', 'Heat from the sun drives the cycle'],
        'Wet clothes dry on a sunny day because the water evaporates into the air.',
        'Heat → Vapour → Cool → Clouds',
        false,
      ),
      sub(
        11,
        '2.2',
        'Precipitation',
        'When cloud droplets become heavy they fall as rain, snow, sleet or hail. This is precipitation. The water runs into rivers and the sea, or soaks into the ground, and then the cycle starts again.',
        ['Precipitation: rain, snow, sleet, hail', 'Water collects in rivers, seas and ground', 'The cycle keeps repeating'],
        'Rain that falls on a hill flows into a stream, then a river, then back to the sea.',
        'Cloud → Rain → River → Sea',
        false,
      ),
    ],
    quiz: [
      q('What turns water into vapour?', ['Cold wind', 'Heat from the sun', 'Soil', 'Moonlight'], 1, 'The sun supplies the heat for evaporation.'),
      q('Clouds form by…', ['Evaporation', 'Condensation', 'Melting', 'Freezing only'], 1, 'Vapour cools and condenses into tiny droplets.'),
      q('Which is NOT precipitation?', ['Rain', 'Snow', 'Hail', 'Fog on a mirror'], 3, 'Precipitation falls from clouds.'),
      q('Where does rain water usually end up?', ['Only in clouds', 'Rivers and seas', 'The Moon', 'Nowhere'], 1, 'It collects in rivers, seas and the ground.'),
      q('The water cycle…', ['Happens once', 'Repeats continuously', 'Only in summer', 'Needs no sun'], 1, 'It is a continuous cycle.'),
    ],
    bossDefeated: false,
  };

  const punctuation: StoryChapter = {
    id: did('1', 7),
    label: 'Chap 2',
    title: 'Punctuation Power',
    topics: ['Full stops and capitals', 'Commas and question marks'],
    subChapters: [
      sub(
        12,
        '2.1',
        'Capital letters and full stops',
        'Every sentence starts with a capital letter and ends with a full stop, question mark or exclamation mark. Names of people and places also begin with a capital letter. Without them, writing is hard to read.',
        ['Start every sentence with a capital', 'Names and places use capitals', 'End with . ? or !'],
        '"mia lives in penang" should be "Mia lives in Penang."',
        'Capital + words + end mark',
        false,
      ),
      sub(
        13,
        '2.2',
        'Commas in lists',
        'A comma separates items in a list so each one is clear. Put a comma after each item except the last two, which are joined by "and". For example: "I packed apples, bananas and grapes."',
        ['Commas separate list items', 'Use "and" before the last item', 'Commas also pause after openers like "First,"'],
        '"We bought pens, paper, glue and scissors."',
        'item, item and item',
        false,
      ),
    ],
    quiz: [
      q('Which sentence is correct?', ['we went to school', 'We went to school.', 'we went to School', 'We went to school'], 1, 'It has a capital letter and a full stop.'),
      q('Which end mark fits "Where are you going"?', ['.', '!', '?', ','], 2, 'It is a question.'),
      q('Which list is punctuated correctly?', ['red green and blue', 'red, green and blue', 'red green, and, blue', 'red, green, and blue,'], 1, 'Commas separate items and "and" joins the last two.'),
      q('Which word needs a capital letter?', ['river', 'school', 'Kuala Lumpur', 'happy'], 2, 'Names of places begin with a capital letter.'),
    ],
    bossDefeated: false,
  };

  const pinyin: StoryChapter = {
    id: did('1', 8),
    label: 'Chap 1',
    title: 'Pinyin and Tones',
    topics: ['Initials and finals', 'Four tones'],
    subChapters: [
      sub(
        14,
        '1.1',
        'Initials and finals',
        'Every Chinese syllable in pinyin has an initial (the starting sound, like b, p, m) and usually a final (the ending sound, like a, o, i). Put them together to read a word: m + a makes "ma". Learning the initials and finals helps you read any new character.',
        ['Initial = starting consonant sound', 'Final = vowel ending sound', 'Initial + final = syllable'],
        'b + a = ba, m + i = mi.',
        'Initial + Final = Syllable',
        false,
      ),
      sub(
        15,
        '1.2',
        'The four tones',
        'Mandarin has four tones that change the meaning of a word. The first tone is high and flat, the second rises, the third dips and rises, and the fourth falls sharply. The syllable "ma" can mean mother, hemp, horse or scold depending on the tone.',
        ['1st tone: high and flat', '2nd tone: rising', '3rd tone: falling then rising', '4th tone: sharp fall'],
        'mā (mother), má (hemp), mǎ (horse), mà (scold).',
        'mā má mǎ mà',
        false,
      ),
    ],
    quiz: [
      q('In "ma", the "m" is the…', ['Final', 'Initial', 'Tone', 'Character'], 1, 'The starting sound is the initial.'),
      q('Which tone rises?', ['1st', '2nd', '3rd', '4th'], 1, 'The second tone goes up.'),
      q('Which tone falls sharply?', ['1st', '2nd', '3rd', '4th'], 3, 'The fourth tone drops quickly.'),
      q('Tones in Mandarin…', ['Never change meaning', 'Change the meaning', 'Are only for songs', 'Do not exist'], 1, 'The same syllable can mean different words.'),
    ],
    bossDefeated: false,
  };

  const maps: SubjectMap[] = [
    { id: did('2', 4), subject: 'Chinese', chapters: [pinyin], createdAt: daysAgo(4).toISOString() },
    { id: did('2', 1), subject: 'Math', chapters: [fractions, decimals, area], createdAt: daysAgo(12).toISOString() },
    { id: did('2', 3), subject: 'English', chapters: [writing, punctuation], createdAt: daysAgo(5).toISOString() },
    { id: did('2', 2), subject: 'Science', chapters: [plants, waterCycle], createdAt: daysAgo(8).toISOString() },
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
      {
        id: did('3', 2),
        mapId: maps[1].id,
        chapterId: decimals.id,
        subject: 'Math',
        chapterLabel: decimals.label,
        chapterTitle: decimals.title,
        rewardCoins: 40,
        rewardMins: 20,
        clearedAt: decimals.bossDefeatedAt ?? daysAgo(1).toISOString(),
      },
    ],
  };
}
