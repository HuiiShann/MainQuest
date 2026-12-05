export type UserRole = 'child' | 'parent';

export type QuestStatus = 'pending' | 'verified' | 'rejected';

export interface Profile {
  id: string;
  child_name: string;
  /** Optional full name synced to Supabase profiles (nickname lives in child_name). */
  full_name?: string | null;
  /** Normalized Gmail address linked to this profile. */
  email?: string | null;
  /** Child's age synced to Supabase profiles. */
  age?: number | null;
  parent_pin: string;
  coins: number;
  unlocked_playtime_mins: number;
  streak_days: number;
  daily_game_limit_mins: number;
  active_theme: string;
  /** Bonus XP from daily check-ins (added on top of verified-quest XP). */
  xp_bonus: number;
  /** Hero gender: 'boy' | 'girl' (legacy rows default to 'boy'). */
  avatar_gender: 'boy' | 'girl';
  /** Currently equipped avatar skin id (see avatarSkins.ts catalog). */
  equipped_outfit: string;
  /** Skin ids unlocked with coins; 'default' is always present. */
  unlocked_outfits: string[];
  created_at: string;
}

export interface QuestSubtask {
  id: string;
  title: string;
  completed: boolean;
}

export interface PendingProofPhoto {
  base64: string;
  uri: string;
}

export interface Quest {
  id: string;
  profile_id: string;
  title: string;
  subject: string;
  xp_coins: number;
  reward_mins: number;
  status: QuestStatus;
  proof_image_url: string | null;
  ai_feedback: string | null;
  due_date: string | null;
  created_at: string;
  /** Timestamp when the homework quest was verified as done (local + derived from proof URL across devices). */
  verified_at?: string | null;
  /** Optional AI-generated checkpoint subtasks under this main quest (only when online). */
  subtasks?: QuestSubtask[];
  /** Proof photos saved while offline, queued for automatic AI verification when Wi-Fi returns. */
  pending_proofs?: PendingProofPhoto[];
}

export interface NpcQuestion {
  prompt: string;
  options: string[];
  correct_index: number;
  explanation: string;
}

export type NpcSubject = 'Math' | 'English';

export interface NpcChapter {
  id: string;
  profile_id: string;
  subject: NpcSubject;
  chapter_title: string;
  npc_name: string;
  npc_intro: string;
  questions: NpcQuestion[];
  cleared: boolean;
  reward_coins: number;
  created_at: string;
}

export interface PlaytimeLog {
  id: string;
  profile_id: string;
  app_package: string;
  app_name: string;
  minutes_used: number;
  is_overtime: boolean;
  logged_date: string;
  created_at: string;
}

export type RewardType = 'playtime' | 'real_world';

export type RewardRequestStatus = 'pending' | 'approved' | 'rejected';

export interface RewardRule {
  id: string;
  profile_id: string;
  title: string;
  cost_coins: number;
  reward_type: RewardType;
  playtime_mins: number | null;
  is_active: boolean;
  created_at: string;
}

export interface RewardRequest {
  id: string;
  profile_id: string;
  title: string;
  cost_coins: number;
  reward_type: RewardType;
  playtime_mins: number | null;
  status: RewardRequestStatus;
  created_at: string;
  reviewed_at: string | null;
}

export interface ExpertArticle {
  id: string;
  title: string;
  category: string;
  summary: string;
  source_org: string;
  read_time_mins: number;
}

export interface Redemption {
  id: string;
  profile_id: string;
  reward_id: string;
  title: string;
  reward_type: RewardType;
  cost_coins: number;
  playtime_mins: number | null;
  created_at: string;
}

export interface AppData {
  profile: Profile;
  quests: Quest[];
  chapters: NpcChapter[];
  rewards: RewardRule[];
  articles: ExpertArticle[];
  redemptions: Redemption[];
  rewardRequests?: RewardRequest[];
}
