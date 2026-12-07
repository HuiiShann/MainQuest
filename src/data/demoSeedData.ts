/**
 * Rich, cohesive sample dataset for `EXPO_PUBLIC_APP_VARIANT="demo"`.
 * Seeds >= 3 realistic records for every feature, module, and status so
 * reviewers can explore every screen and button immediately offline.
 */
import {
  AppData,
  ExpertArticle,
  NpcChapter,
  Profile,
  Quest,
  Redemption,
  RewardRequest,
  RewardRule,
} from '../types/database';
import type { DailyAnalytics } from '../services/analyticsService';

export const DEMO_SANDBOX_PROFILE_ID = '00000000-0000-4000-8000-000000000001';
export const DEMO_SANDBOX_PARENT_ID = '00000000-0000-4000-8000-000000000099';
export const DEMO_CHILD_MEI_ID = '00000000-0000-4000-8000-000000000002';
export const DEMO_CHILD_AMIR_ID = '00000000-0000-4000-8000-000000000003';

function daysAgoIso(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString();
}

function daysOffsetDate(daysOffset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  return d.toISOString().slice(0, 10);
}

const SAMPLE_PROOF_DATA_URI =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAYAAACNMs+9AAAAFUlEQVR42mNk+M9Qz0AEYBxVSF+FAAhKDveksOjmAAAAAElFTkSuQmCC';

export function buildDemoProfile(): Profile {
  return {
    id: DEMO_SANDBOX_PROFILE_ID,
    child_name: 'tan',
    parent_pin: '1234',
    coins: 5000,
    unlocked_playtime_mins: 45,
    streak_days: 5,
    daily_game_limit_mins: 60,
    active_theme: 'pixel_dark',
    xp_bonus: 120,
    avatar_gender: 'boy',
    equipped_outfit: 'hero',
    unlocked_outfits: ['default', 'hero', 'ninja'],
    created_at: daysAgoIso(14),
  };
}

export function buildDemoQuests(): Quest[] {
  const pid = DEMO_SANDBOX_PROFILE_ID;
  return [
    // 3 Active / Pending on-time quests
    {
      id: 'demo-quest-pending-1',
      profile_id: pid,
      title: 'Solve 10 Algebra Linear Equations (Ch. 4)',
      subject: 'Math',
      xp_coins: 25,
      reward_mins: 15,
      status: 'pending',
      proof_image_url: null,
      ai_feedback: null,
      due_date: daysOffsetDate(1),
      created_at: daysAgoIso(0),
      subtasks: [
        { id: 'st-1', title: 'Complete Q1–Q5 on page 42', completed: true },
        { id: 'st-2', title: 'Check step-by-step signs for Q6–Q10', completed: false },
      ],
    },
    {
      id: 'demo-quest-pending-2',
      profile_id: pid,
      title: 'Draw & Label Plant Cell Organelles',
      subject: 'Science',
      xp_coins: 20,
      reward_mins: 15,
      status: 'pending',
      proof_image_url: null,
      ai_feedback: null,
      due_date: daysOffsetDate(2),
      created_at: daysAgoIso(0),
    },
    {
      id: 'demo-quest-pending-3',
      profile_id: pid,
      title: 'Write 150-Word Argumentative Paragraph',
      subject: 'English',
      xp_coins: 20,
      reward_mins: 10,
      status: 'pending',
      proof_image_url: null,
      ai_feedback: null,
      due_date: daysOffsetDate(1),
      created_at: daysAgoIso(0),
    },
    // 3 Overdue quests
    {
      id: 'demo-quest-overdue-1',
      profile_id: pid,
      title: 'Fraction Word Problems Worksheet #3',
      subject: 'Math',
      xp_coins: 20,
      reward_mins: 10,
      status: 'pending',
      proof_image_url: null,
      ai_feedback: null,
      due_date: daysOffsetDate(-2),
      created_at: daysAgoIso(3),
    },
    {
      id: 'demo-quest-overdue-2',
      profile_id: pid,
      title: 'Summarize Photosynthesis Light Reactions',
      subject: 'Science',
      xp_coins: 15,
      reward_mins: 10,
      status: 'pending',
      proof_image_url: null,
      ai_feedback: null,
      due_date: daysOffsetDate(-3),
      created_at: daysAgoIso(4),
    },
    {
      id: 'demo-quest-overdue-3',
      profile_id: pid,
      title: 'Practice 12 Irregular Past Tense Verbs',
      subject: 'English',
      xp_coins: 15,
      reward_mins: 10,
      status: 'pending',
      proof_image_url: null,
      ai_feedback: null,
      due_date: daysOffsetDate(-1),
      created_at: daysAgoIso(2),
    },
    // 4 Verified / Completed quests (with proof + AI feedback)
    {
      id: 'demo-quest-verified-1',
      profile_id: pid,
      title: 'Pythagorean Theorem Practice Set A',
      subject: 'Math',
      xp_coins: 25,
      reward_mins: 15,
      status: 'verified',
      proof_image_url: SAMPLE_PROOF_DATA_URI,
      ai_feedback: 'Great work! All 8 right-triangle calculations and units are clearly shown.',
      due_date: daysOffsetDate(0),
      created_at: daysAgoIso(0),
    },
    {
      id: 'demo-quest-verified-2',
      profile_id: pid,
      title: 'Read & Annotate Chapter 2: Ecosystems',
      subject: 'Science',
      xp_coins: 20,
      reward_mins: 15,
      status: 'verified',
      proof_image_url: SAMPLE_PROOF_DATA_URI,
      ai_feedback: 'Nice food-web diagram and clear producer/consumer labels!',
      due_date: daysOffsetDate(-1),
      created_at: daysAgoIso(1),
    },
    {
      id: 'demo-quest-verified-3',
      profile_id: pid,
      title: 'Essay Draft: Renewable Energy at School',
      subject: 'English',
      xp_coins: 25,
      reward_mins: 15,
      status: 'verified',
      proof_image_url: SAMPLE_PROOF_DATA_URI,
      ai_feedback: 'Strong topic sentences and clear supporting examples.',
      due_date: daysOffsetDate(-2),
      created_at: daysAgoIso(2),
    },
    {
      id: 'demo-quest-verified-4',
      profile_id: pid,
      title: 'Organize Study Desk & Timetable',
      subject: 'General',
      xp_coins: 15,
      reward_mins: 10,
      status: 'verified',
      proof_image_url: SAMPLE_PROOF_DATA_URI,
      ai_feedback: 'Clean desk and weekly schedule verified!',
      due_date: daysOffsetDate(-3),
      created_at: daysAgoIso(3),
    },
    // 3 Rejected / Failed quests (so Adventure Log FAILED QUESTS + Parent filters work immediately)
    {
      id: 'demo-quest-rejected-1',
      profile_id: pid,
      title: 'Quadratic Factoring Drill (1–6)',
      subject: 'Math',
      xp_coins: 20,
      reward_mins: 10,
      status: 'rejected',
      proof_image_url: SAMPLE_PROOF_DATA_URI,
      ai_feedback: 'Questions 4 and 5 are still blank. Finish all 6 problems and snap a clearer photo.',
      due_date: daysOffsetDate(0),
      created_at: daysAgoIso(1),
    },
    {
      id: 'demo-quest-rejected-2',
      profile_id: pid,
      title: 'Vocabulary Flashcards Set 5',
      subject: 'English',
      xp_coins: 15,
      reward_mins: 10,
      status: 'rejected',
      proof_image_url: SAMPLE_PROOF_DATA_URI,
      ai_feedback: 'Photo was too blurry to read the definitions. Retake in brighter light.',
      due_date: daysOffsetDate(0),
      created_at: daysAgoIso(1),
    },
    {
      id: 'demo-quest-rejected-3',
      profile_id: pid,
      title: 'Lab Safety Checklist Worksheet',
      subject: 'Science',
      xp_coins: 15,
      reward_mins: 10,
      status: 'rejected',
      proof_image_url: SAMPLE_PROOF_DATA_URI,
      ai_feedback: 'Only the top half of the page is visible. Please capture the full worksheet.',
      due_date: daysOffsetDate(-1),
      created_at: daysAgoIso(2),
    },
  ];
}

export function buildDemoChapters(): NpcChapter[] {
  const pid = DEMO_SANDBOX_PROFILE_ID;
  return [
    {
      id: 'demo-npc-1',
      profile_id: pid,
      subject: 'Math',
      chapter_title: 'Linear Equations Citadel',
      npc_name: 'Professor Ratio',
      npc_intro: 'Balance both sides of the equation to unlock the citadel gate!',
      questions: [
        {
          prompt: 'If 2x + 4 = 12, what is x?',
          options: ['2', '4', '6', '8'],
          correct_index: 1,
          explanation: 'Subtract 4 to get 2x = 8, then divide by 2: x = 4.',
        },
        {
          prompt: 'Solve: 5y - 5 = 20',
          options: ['3', '4', '5', '6'],
          correct_index: 2,
          explanation: 'Add 5 to get 5y = 25, so y = 5.',
        },
      ],
      cleared: true,
      reward_coins: 30,
      created_at: daysAgoIso(3),
    },
    {
      id: 'demo-npc-2',
      profile_id: pid,
      subject: 'English',
      chapter_title: 'Grammar Guardian Tower',
      npc_name: 'Archivist Quill',
      npc_intro: 'Choose precise verbs to repair the ancient library.',
      questions: [
        {
          prompt: 'Which sentence uses the correct past tense?',
          options: [
            'She goed to the library.',
            'She went to the library.',
            'She gone to the library.',
            'She going to the library.',
          ],
          correct_index: 1,
          explanation: '"Went" is the irregular simple past form of "go".',
        },
      ],
      cleared: true,
      reward_coins: 25,
      created_at: daysAgoIso(2),
    },
    {
      id: 'demo-npc-3',
      profile_id: pid,
      subject: 'Math',
      chapter_title: 'Geometry Bastion',
      npc_name: 'Knight Polygon',
      npc_intro: 'Master triangle angles to earn your crest!',
      questions: [
        {
          prompt: 'What is the sum of interior angles in any triangle?',
          options: ['90°', '180°', '270°', '360°'],
          correct_index: 1,
          explanation: 'Every triangle’s three interior angles add up to 180°.',
        },
      ],
      cleared: false,
      reward_coins: 35,
      created_at: daysAgoIso(1),
    },
  ];
}

export function buildDemoRewards(): RewardRule[] {
  const pid = DEMO_SANDBOX_PROFILE_ID;
  return [
    {
      id: 'demo-reward-1',
      profile_id: pid,
      title: '30 Extra Minutes of Weekend Gaming',
      cost_coins: 40,
      reward_type: 'playtime',
      playtime_mins: 30,
      is_active: true,
      created_at: daysAgoIso(10),
    },
    {
      id: 'demo-reward-2',
      profile_id: pid,
      title: 'Ice Cream & Boba Treat',
      cost_coins: 60,
      reward_type: 'real_world',
      playtime_mins: null,
      is_active: true,
      created_at: daysAgoIso(8),
    },
    {
      id: 'demo-reward-3',
      profile_id: pid,
      title: 'Movie Night with the Family',
      cost_coins: 80,
      reward_type: 'real_world',
      playtime_mins: null,
      is_active: true,
      created_at: daysAgoIso(7),
    },
    {
      id: 'demo-reward-4',
      profile_id: pid,
      title: 'Choose Friday Dinner Menu',
      cost_coins: 25,
      reward_type: 'real_world',
      playtime_mins: null,
      is_active: true,
      created_at: daysAgoIso(5),
    },
  ];
}

export function buildDemoRewardRequests(): RewardRequest[] {
  const pid = DEMO_SANDBOX_PROFILE_ID;
  return [
    {
      id: 'demo-req-1',
      profile_id: pid,
      title: '30m Extra Co-op Switch Time',
      cost_coins: 45,
      reward_type: 'playtime',
      playtime_mins: 30,
      status: 'pending',
      created_at: daysAgoIso(0),
      reviewed_at: null,
    },
    {
      id: 'demo-req-2',
      profile_id: pid,
      title: 'Weekend Badminton Session',
      cost_coins: 55,
      reward_type: 'real_world',
      playtime_mins: null,
      status: 'pending',
      created_at: daysAgoIso(1),
      reviewed_at: null,
    },
    {
      id: 'demo-req-3',
      profile_id: pid,
      title: 'Ice Cream & Boba Treat',
      cost_coins: 60,
      reward_type: 'real_world',
      playtime_mins: null,
      status: 'approved',
      created_at: daysAgoIso(4),
      reviewed_at: daysAgoIso(3),
    },
    {
      id: 'demo-req-4',
      profile_id: pid,
      title: 'Midnight Gaming Pass',
      cost_coins: 30,
      reward_type: 'playtime',
      playtime_mins: 60,
      status: 'rejected',
      created_at: daysAgoIso(5),
      reviewed_at: daysAgoIso(4),
    },
  ];
}

export function buildDemoRedemptions(): Redemption[] {
  const pid = DEMO_SANDBOX_PROFILE_ID;
  return [
    {
      id: 'demo-redemp-1',
      profile_id: pid,
      reward_id: 'demo-reward-1',
      title: '30 Extra Minutes of Weekend Gaming',
      reward_type: 'playtime',
      cost_coins: 40,
      playtime_mins: 30,
      created_at: daysAgoIso(1),
    },
    {
      id: 'demo-redemp-2',
      profile_id: pid,
      reward_id: 'demo-reward-4',
      title: 'Choose Friday Dinner Menu',
      reward_type: 'real_world',
      cost_coins: 25,
      playtime_mins: null,
      created_at: daysAgoIso(3),
    },
    {
      id: 'demo-redemp-3',
      profile_id: pid,
      title: 'Ice Cream & Boba Treat',
      reward_id: 'demo-reward-2',
      reward_type: 'real_world',
      cost_coins: 60,
      playtime_mins: null,
      created_at: daysAgoIso(6),
    },
  ];
}

export function buildDemoAppData(articles: ExpertArticle[]): AppData {
  return {
    profile: buildDemoProfile(),
    quests: buildDemoQuests(),
    chapters: buildDemoChapters(),
    rewards: buildDemoRewards(),
    articles,
    redemptions: buildDemoRedemptions(),
    rewardRequests: buildDemoRewardRequests(),
  };
}

export function buildDemoAnalyticsDays(days: 7 | 30, dailyLimitMins: number): DailyAnalytics[] {
  const playtimePattern = [35, 72, 48, 65, 40, 80, 42, 30, 55, 68, 45, 50, 38, 62];
  const out: DailyAnalytics[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const mins = playtimePattern[i % playtimePattern.length];
    const total = 3;
    const verified = i % 3 === 0 ? 2 : 3;
    out.push({
      day: daysOffsetDate(-i),
      quests_total: total,
      quests_verified: verified,
      completion_rate: verified / total,
      playtime_mins: mins,
      overtime_alerts: mins > dailyLimitMins ? 1 : 0,
    });
  }
  return out;
}

export function buildDemoExtraChildRecords() {
  return [
    {
      link: {
        childId: DEMO_CHILD_MEI_ID,
        nickname: 'mei_ling',
        level: 2,
        coins: 190,
        streakDays: 7,
        pairedAt: daysAgoIso(9),
      },
      record: {
        childId: DEMO_CHILD_MEI_ID,
        nickname: 'mei_ling',
        updatedAt: daysAgoIso(0),
        dailyLimitMins: 45,
        avatarGender: 'girl' as const,
        equippedOutfit: 'wizard',
        stats: { level: 2, coins: 190, streakDays: 7, xpBonus: 80 },
        quests: [
          {
            id: 'mei-q1',
            profile_id: DEMO_CHILD_MEI_ID,
            title: 'Fractions & Decimals Practice',
            subject: 'Math',
            xp_coins: 25,
            reward_mins: 15,
            status: 'verified' as const,
            proof_image_url: SAMPLE_PROOF_DATA_URI,
            ai_feedback: 'Clean work! All decimals converted accurately.',
            due_date: daysOffsetDate(0),
            created_at: daysAgoIso(0),
          },
          {
            id: 'mei-q2',
            profile_id: DEMO_CHILD_MEI_ID,
            title: 'Water Cycle Diagram & Notes',
            subject: 'Science',
            xp_coins: 20,
            reward_mins: 15,
            status: 'pending' as const,
            proof_image_url: null,
            ai_feedback: null,
            due_date: daysOffsetDate(1),
            created_at: daysAgoIso(0),
          },
          {
            id: 'mei-q3',
            profile_id: DEMO_CHILD_MEI_ID,
            title: 'Book Report: Chapter 3 Summary',
            subject: 'English',
            xp_coins: 20,
            reward_mins: 10,
            status: 'pending' as const,
            proof_image_url: null,
            ai_feedback: null,
            due_date: daysOffsetDate(-1),
            created_at: daysAgoIso(2),
          },
        ],
        rewards: [
          {
            id: 'mei-r1',
            profile_id: DEMO_CHILD_MEI_ID,
            title: '20m Tablet Drawing Time',
            cost_coins: 30,
            reward_type: 'playtime' as const,
            playtime_mins: 20,
            is_active: true,
            created_at: daysAgoIso(4),
          },
          {
            id: 'mei-r2',
            profile_id: DEMO_CHILD_MEI_ID,
            title: 'New Pastel Marker Set',
            cost_coins: 90,
            reward_type: 'real_world' as const,
            playtime_mins: null,
            is_active: true,
            created_at: daysAgoIso(3),
          },
          {
            id: 'mei-r3',
            profile_id: DEMO_CHILD_MEI_ID,
            title: 'Weekend Park Picnic',
            cost_coins: 70,
            reward_type: 'real_world' as const,
            playtime_mins: null,
            is_active: true,
            created_at: daysAgoIso(2),
          },
        ],
        rewardRequests: [
          {
            id: 'mei-req-1',
            profile_id: DEMO_CHILD_MEI_ID,
            title: 'Sticker Pack Reward',
            cost_coins: 35,
            reward_type: 'real_world' as const,
            playtime_mins: null,
            status: 'pending' as const,
            created_at: daysAgoIso(0),
            reviewed_at: null,
          },
        ],
        redemptions: [
          {
            id: 'mei-red-1',
            profile_id: DEMO_CHILD_MEI_ID,
            reward_id: 'mei-r1',
            title: '20m Tablet Drawing Time',
            reward_type: 'playtime' as const,
            cost_coins: 30,
            playtime_mins: 20,
            created_at: daysAgoIso(1),
          },
        ],
      },
    },
    {
      link: {
        childId: DEMO_CHILD_AMIR_ID,
        nickname: 'amir_99',
        level: 2,
        coins: 95,
        streakDays: 3,
        pairedAt: daysAgoIso(6),
      },
      record: {
        childId: DEMO_CHILD_AMIR_ID,
        nickname: 'amir_99',
        updatedAt: daysAgoIso(0),
        dailyLimitMins: 30,
        avatarGender: 'boy' as const,
        equippedOutfit: 'knight',
        stats: { level: 2, coins: 95, streakDays: 3, xpBonus: 80 },
        quests: [
          {
            id: 'amir-q1',
            profile_id: DEMO_CHILD_AMIR_ID,
            title: 'Times Tables 6–9 Speed Sheet',
            subject: 'Math',
            xp_coins: 20,
            reward_mins: 15,
            status: 'verified' as const,
            proof_image_url: SAMPLE_PROOF_DATA_URI,
            ai_feedback: 'All 20 multiplication problems solved accurately!',
            due_date: daysOffsetDate(0),
            created_at: daysAgoIso(0),
          },
          {
            id: 'amir-q2',
            profile_id: DEMO_CHILD_AMIR_ID,
            title: 'Magnetism Experiment Observation',
            subject: 'Science',
            xp_coins: 20,
            reward_mins: 10,
            status: 'pending' as const,
            proof_image_url: null,
            ai_feedback: null,
            due_date: daysOffsetDate(1),
            created_at: daysAgoIso(0),
          },
          {
            id: 'amir-q3',
            profile_id: DEMO_CHILD_AMIR_ID,
            title: 'Spelling List Week 4',
            subject: 'English',
            xp_coins: 15,
            reward_mins: 10,
            status: 'rejected' as const,
            proof_image_url: SAMPLE_PROOF_DATA_URI,
            ai_feedback: 'Missing words 8–10 on the sheet.',
            due_date: daysOffsetDate(0),
            created_at: daysAgoIso(1),
          },
        ],
        rewards: [
          {
            id: 'amir-r1',
            profile_id: DEMO_CHILD_AMIR_ID,
            title: '30m Soccer Outside',
            cost_coins: 35,
            reward_type: 'real_world' as const,
            playtime_mins: null,
            is_active: true,
            created_at: daysAgoIso(5),
          },
          {
            id: 'amir-r2',
            profile_id: DEMO_CHILD_AMIR_ID,
            title: '25m Racing Game Time',
            cost_coins: 40,
            reward_type: 'playtime' as const,
            playtime_mins: 25,
            is_active: true,
            created_at: daysAgoIso(4),
          },
          {
            id: 'amir-r3',
            profile_id: DEMO_CHILD_AMIR_ID,
            title: 'Comic Book Pick',
            cost_coins: 55,
            reward_type: 'real_world' as const,
            playtime_mins: null,
            is_active: true,
            created_at: daysAgoIso(2),
          },
        ],
        rewardRequests: [],
        redemptions: [
          {
            id: 'amir-red-1',
            profile_id: DEMO_CHILD_AMIR_ID,
            reward_id: 'amir-r1',
            title: '30m Soccer Outside',
            reward_type: 'real_world' as const,
            cost_coins: 35,
            playtime_mins: null,
            created_at: daysAgoIso(2),
          },
        ],
      },
    },
  ];
}
