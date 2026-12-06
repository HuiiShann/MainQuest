import type { CameraMotionPreset } from './components/CinematicCameraStage';
import type { FloatingCalloutSpec } from './components/FloatingPopoutBadges';
import type { NotificationBannerSpec, SideMaterialSpec } from './components/SingleFeatureScene';

export const VIDEO_FPS = 30;
export const VIDEO_WIDTH = 1920;
export const VIDEO_HEIGHT = 1080;
export const TRANSITION_FRAMES = 12;

export type SceneLayout =
  | 'intro'
  | 'welcome-pairing'
  | 'dual-theme'
  | 'sequential-signin'
  | 'single-left'
  | 'single-right'
  | 'monitor-pip'
  | 'dual-rewards'
  | 'outro';

export interface StoryboardScene {
  id: string;
  layout: SceneLayout;
  durationSec: number;
  /** Apple Keynote camera motion preset driving CinematicCameraStage */
  cameraMotion: CameraMotionPreset;
  /** Oversized monumental typography drifting behind the 3D phone (zIndex: 1) */
  backgroundWord: string;
  eyebrow: string;
  headline: string;
  subline: string;
  accentColor: string;
  glowColor: string;
  clipSrc?: string;
  blueClipSrc?: string;
  pinkClipSrc?: string;
  launchClipSrc?: string;
  pairedChildrenClipSrc?: string;
  leftClipSrc?: string;
  rightClipSrc?: string;
  pipClipSrc?: string;
  playbackRate?: number;
  highlights?: string[];
  /** 3D pop-out glassmorphic callouts & 16x16 animated pixel icons outside phone bezel */
  floatingBadges?: FloatingCalloutSpec[];
  /** Real uploaded homework / proof material cards shown beside phone */
  sideMaterials?: SideMaterialSpec[];
  /** Real OS push notification banner drop-in */
  notificationBanner?: NotificationBannerSpec;
}

/**
 * Exact 2:00 (120.0s / 3600 frames @ 30fps) Apple Keynote Storyboard:
 * Sum of durations = 125.2s (3756 frames) - 13 transitions * 12 frames (156 frames) = 3600 frames!
 */
export const STORYBOARD_SCENES: StoryboardScene[] = [
  {
    id: '00-intro',
    layout: 'intro',
    durationSec: 5.5,
    cameraMotion: 'zoom-pop-out',
    backgroundWord: 'MAINQUEST',
    eyebrow: 'INTRODUCING MAINQUEST',
    headline: 'MAIN QUEST — STUDY · PLAY · BALANCE',
    subline: 'An AI-powered anti-gaming-addiction companion for students and guardians.',
    accentColor: '#38BDF8',
    glowColor: 'rgba(56, 189, 248, 0.30)',
  },
  // === ACT 1: Launch, Pairing (+ Paired 3 Children), Themes, Sequential Sign-In & Avatar Dress-Up ===
  {
    id: '01-welcome-pairing',
    layout: 'welcome-pairing',
    durationSec: 11.6,
    cameraMotion: 'dual-phone-orbit',
    backgroundWord: 'PAIRING',
    eyebrow: 'LAUNCH & FAMILY PAIRING',
    headline: 'Start Together. Pair in Seconds.',
    subline: 'Launch MainQuest, scan a QR code to pair devices, and manage all 3 paired children in Settings.',
    accentColor: '#38BDF8',
    glowColor: 'rgba(56, 189, 248, 0.30)',
    launchClipSrc: 'assets/clips/01a-app-launch-login.mp4',
    leftClipSrc: 'assets/clips/01b-pair-parent.mp4',
    rightClipSrc: 'assets/clips/01c-pair-child.mp4',
    pairedChildrenClipSrc: 'assets/clips/01d-parent-paired-children.mp4',
    floatingBadges: [
      { icon: 'shield', label: 'Guardian Synced', sublabel: '1-Tap QR Link', accentColor: '#34D399', x: -330, y: -250, delaySec: 2.0 },
      { icon: 'monster', label: 'Hero Ready', sublabel: 'Instant Profile', accentColor: '#38BDF8', x: 340, y: 245, delaySec: 3.1 },
    ],
  },
  {
    id: '02-theme-split',
    layout: 'dual-theme',
    durationSec: 7.6,
    cameraMotion: 'dual-phone-orbit',
    backgroundWord: 'THEMES',
    eyebrow: 'PERSONALIZATION · FULL-APP THEMES',
    headline: 'Two Worlds. One Quest.',
    subline: 'Deep Blue & Pixel Pink seamlessly across every Child and Guardian screen.',
    accentColor: '#A78BFA',
    glowColor: 'rgba(167, 139, 250, 0.28)',
    blueClipSrc: 'assets/clips/02a-theme-blue.mp4',
    pinkClipSrc: 'assets/clips/02b-theme-pink.mp4',
    playbackRate: 1.9,
    floatingBadges: [
      { icon: 'photo', label: 'Deep Blue HUD', sublabel: 'Child + Guardian', accentColor: '#38BDF8', x: -495, y: -210, delaySec: 1.3 },
      { icon: 'present', label: 'Pixel Pink HUD', sublabel: 'Child + Guardian', accentColor: '#F472B6', x: 495, y: 220, delaySec: 2.5 },
    ],
  },
  {
    id: '02c-dual-signin',
    layout: 'sequential-signin',
    durationSec: 8.2,
    cameraMotion: 'zoom-pop-out',
    backgroundWord: 'ACCESS',
    eyebrow: 'ROLE ACCESS · CHILD & GUARDIAN SIGN-IN',
    headline: 'Tailored Sign-In for Every Role.',
    subline: 'Students jump straight into quests first, followed by Guardian 4-digit PIN security.',
    accentColor: '#38BDF8',
    glowColor: 'rgba(56, 189, 248, 0.28)',
    leftClipSrc: 'assets/clips/02c-signin-child.mp4',
    rightClipSrc: 'assets/clips/02d-signin-parent.mp4',
    highlights: ['1. Child Hero Sign-In', '2. Guardian 4-Digit PIN'],
    floatingBadges: [
      { icon: 'monster', label: 'New Hero Created', sublabel: 'Child Mode', accentColor: '#38BDF8', x: 225, y: 190, delaySec: 1.0 },
      { icon: 'shield', label: 'PIN Verified ✓', sublabel: 'Guardian Gate', accentColor: '#A78BFA', x: -225, y: 195, delaySec: 5.1 },
    ],
  },
  {
    id: '03-avatar-rapid-dressup',
    layout: 'single-left',
    durationSec: 8.4,
    cameraMotion: 'zoom-pop-out',
    backgroundWord: 'HEROES',
    eyebrow: 'AVATAR OUTFIT SHOP · PIXEL SKINS',
    headline: 'Pick Your Hero. Gear Up.',
    subline: 'From School Uniform to Celestial Champion — earn coins to unlock Boy & Girl outfits.',
    accentColor: '#FBBF24',
    glowColor: 'rgba(251, 191, 36, 0.28)',
    clipSrc: 'assets/clips/03-avatar-rapid-dressup.mp4',
    playbackRate: 1.05,
    highlights: ['All 9 Boy Outfits', 'Girl Legendary Lineup'],
    floatingBadges: [
      { icon: 'coin', label: '9 Pixel Outfits', sublabel: 'Coin Shop', accentColor: '#FBBF24', x: -210, y: -260, delaySec: 0.9 },
      { icon: 'sword', label: 'Celestial Champion', sublabel: 'Legendary Tier', accentColor: '#A78BFA', x: 220, y: 210, delaySec: 4.8 },
    ],
  },
  // === ACT 2: Core Child & Parent Value Loops ===
  {
    id: '04-ai-homework-nextstep',
    layout: 'single-right',
    durationSec: 13.6,
    cameraMotion: 'macro-pan-down',
    backgroundWord: 'AI FORGE',
    eyebrow: 'CORE LOOP · AI QUEST FORGE & PROOF',
    headline: 'Snap Homework. Verify. Earn.',
    subline: 'Snap your list, see the new quest added, tap Next Step, upload math proof, and unlock +Coins & +Time.',
    accentColor: '#38BDF8',
    glowColor: 'rgba(56, 189, 248, 0.30)',
    clipSrc: 'assets/clips/04-ai-homework-nextstep.mp4',
    playbackRate: 1.08,
    highlights: ['Snap List → New Quest', 'Next Step → Quest Detail', 'AI Proof → +Coins & Time'],
    sideMaterials: [
      {
        src: 'assets/materials/snaplist.jpg',
        label: 'Homework List Photo',
        sublabel: 'AI scans handwritten & printed homework lists into structured quests.',
        startSec: 0.2,
        endSec: 4.0,
        accentColor: '#38BDF8',
      },
      {
        src: 'assets/materials/maths_homework_proof.jpg',
        label: 'Math Proof Photo',
        sublabel: 'Uploaded from gallery — AI checks completion and unlocks +Coins & +Time.',
        startSec: 6.8,
        endSec: 12.6,
        accentColor: '#34D399',
      },
    ],
    floatingBadges: [
      { icon: 'camera', label: 'AI Quest Forge', sublabel: 'Snaplist Scanned', accentColor: '#38BDF8', x: -235, y: -250, delaySec: 1.2 },
      { icon: 'coin', label: '+Coins Earned', sublabel: 'Proof Verified ✓', accentColor: '#FBBF24', x: 215, y: 190, delaySec: 9.8 },
      { icon: 'controller', label: '+Game Time', sublabel: 'Unlocked', accentColor: '#34D399', x: -215, y: 295, delaySec: 10.6 },
    ],
  },
  {
    id: '05-focus-shield-gametime',
    layout: 'single-left',
    durationSec: 10.8,
    cameraMotion: 'macro-pan-down',
    backgroundWord: 'FOCUS',
    eyebrow: 'CORE LOOP · FOCUS SHIELD POMODORO',
    headline: 'Deep Focus. Instant Rewards.',
    subline: 'Set custom focus cycles, bind a quest with Rain ambience, finish strong, and get a completion alert.',
    accentColor: '#34D399',
    glowColor: 'rgba(52, 211, 153, 0.28)',
    clipSrc: 'assets/clips/05-focus-shield-gametime.mp4',
    playbackRate: 1.06,
    highlights: ['Custom Focus Timer', 'Bind Quest + Rain Ambience', 'Shield Complete & Push Alert'],
    notificationBanner: {
      src: 'notification.jpeg',
      startSec: 7.4,
    },
    floatingBadges: [
      { icon: 'shield', label: 'Focus Shield ON', sublabel: 'Rain Ambience', accentColor: '#34D399', x: 225, y: -240, delaySec: 1.4 },
      { icon: 'timer', label: 'Shield Complete!', sublabel: '+5 Gold Coins', accentColor: '#FBBF24', x: -220, y: 180, delaySec: 6.2 },
    ],
  },
  {
    id: '06-story-game-boss',
    layout: 'single-right',
    durationSec: 13.4,
    cameraMotion: 'tilt-glide-left',
    backgroundWord: 'QUEST MAP',
    eyebrow: 'CORE LOOP · INTERACTIVE STORY BOARD',
    headline: 'Textbooks Become Boss Battles.',
    subline: 'Upload a Science textbook PDF, walk your hero through Chapter 1 scrolls, and defeat the Boss quiz.',
    accentColor: '#A78BFA',
    glowColor: 'rgba(167, 139, 250, 0.30)',
    clipSrc: 'assets/clips/06-story-game-boss.mp4',
    playbackRate: 1.74,
    highlights: ['Textbook PDF Upload', 'Walkable Chapter 1 Map', 'Boss Battle Quiz Victory'],
    floatingBadges: [
      { icon: 'scroll', label: 'Science PDF Forged', sublabel: 'Chapters Mapped', accentColor: '#A78BFA', x: -230, y: -255, delaySec: 1.2 },
      { icon: 'map', label: 'Chapter 1 Explored', sublabel: 'Walkable Avatar', accentColor: '#38BDF8', x: 225, y: -35, delaySec: 4.5 },
      { icon: 'sword', label: 'Boss Defeated!', sublabel: 'Coins + Playtime', accentColor: '#34D399', x: -215, y: 250, delaySec: 9.8 },
    ],
  },
  {
    id: '07-child-quest-log',
    layout: 'single-left',
    durationSec: 6.2,
    cameraMotion: 'scroll-follow',
    backgroundWord: 'VICTORIES',
    eyebrow: 'CORE LOOP · VICTORY LOG',
    headline: 'Every Victory, Logged & Proven.',
    subline: 'A complete continuous record of verified homework proofs, earned coins, and cleared Boss stages.',
    accentColor: '#FBBF24',
    glowColor: 'rgba(251, 191, 36, 0.28)',
    clipSrc: 'assets/clips/07-child-quest-log.mp4',
    highlights: ['Verified Proof History', 'Cleared Quests & Boss Stages'],
    floatingBadges: [
      { icon: 'coin', label: '32 Quests Verified', sublabel: 'Proof Saved', accentColor: '#FBBF24', x: 225, y: -210, delaySec: 0.9 },
      { icon: 'scroll', label: 'Boss Stages Cleared', sublabel: 'Full Timeline', accentColor: '#34D399', x: -215, y: 220, delaySec: 2.6 },
    ],
  },
  {
    id: '08-parent-monitor-summary',
    layout: 'monitor-pip',
    durationSec: 15.2,
    cameraMotion: 'macro-pan-down',
    backgroundWord: 'GAME LOCK',
    eyebrow: 'GUARDIAN COMMAND · GAME LOCK & LIVE SYNC',
    headline: 'Set Play Hours. Sync Live.',
    subline: 'Save Play-Hour locks, sync Child game time live, review 7d/30d Daily Logs, then launch earned Playtime.',
    accentColor: '#FB7185',
    glowColor: 'rgba(251, 113, 133, 0.28)',
    clipSrc: 'assets/clips/08a-parent-lock-sync-summary.mp4',
    pipClipSrc: 'assets/clips/08b-child-tap-sync.mp4',
    highlights: ['Play Hours & Check-In Lock', 'Live Child → Parent Sync', '7d/30d Logs → Play Game Time'],
    floatingBadges: [
      { icon: 'shield', label: 'Play Hours Locked', sublabel: '16:30 – 21:00', accentColor: '#FB7185', x: -225, y: -265, delaySec: 1.0 },
      { icon: 'controller', label: '52m Synced Live', sublabel: 'Real-Time Usage', accentColor: '#38BDF8', x: 215, y: 120, delaySec: 5.8 },
      { icon: 'abacus', label: '7d & 30d Daily Log', sublabel: 'Habit Analytics', accentColor: '#34D399', x: -210, y: 280, delaySec: 8.6 },
    ],
  },
  {
    id: '09-two-way-rewards',
    layout: 'dual-rewards',
    durationSec: 12.2,
    cameraMotion: 'dual-phone-orbit',
    backgroundWord: 'REWARDS',
    eyebrow: 'CORE LOOP · TWO-WAY REWARD SYNC',
    headline: 'Rewards Built Together.',
    subline: 'Step-by-step live sync between Guardian Command Center and Child Reward Store.',
    accentColor: '#34D399',
    glowColor: 'rgba(52, 211, 153, 0.28)',
    leftClipSrc: 'assets/clips/09a-rewards-parent.mp4',
    rightClipSrc: 'assets/clips/09b-rewards-child.mp4',
    playbackRate: 1.15,
    highlights: [
      '1. Parent Adds → Child Sees',
      '2. Child Redeems → Parent Sees',
      '3. Child Requests → Parent Approves',
    ],
    floatingBadges: [
      { icon: 'present', label: 'New Reward Added!', sublabel: 'Synced to Child', accentColor: '#34D399', x: -465, y: -195, delaySec: 2.0 },
      { icon: 'coin', label: 'Redeemed & Approved ✓', sublabel: 'Live 2-Way Sync', accentColor: '#FBBF24', x: 465, y: 205, delaySec: 8.6 },
    ],
  },
  // === ACT 3: Secondary Utilities & Outro ===
  {
    id: '10-parent-guides-source',
    layout: 'single-right',
    durationSec: 6.0,
    cameraMotion: 'tilt-glide-right',
    backgroundWord: 'RESEARCH',
    eyebrow: 'RESEARCH GUIDES',
    headline: 'Backed by Real Research.',
    subline: 'Explore peer-reviewed child-habit studies and jump straight into live cited web sources.',
    accentColor: '#A78BFA',
    glowColor: 'rgba(167, 139, 250, 0.26)',
    clipSrc: 'assets/clips/10-parent-guides-source.mp4',
    highlights: ['Peer-Reviewed Studies', 'Direct Live Source Links'],
    floatingBadges: [
      { icon: 'scroll', label: 'Peer-Reviewed', sublabel: 'Clinical Studies', accentColor: '#A78BFA', x: -225, y: -215, delaySec: 1.0 },
      { icon: 'question', label: 'Direct Source Link', sublabel: 'Verified URL', accentColor: '#38BDF8', x: 215, y: 225, delaySec: 3.2 },
    ],
  },
  {
    id: '11-parent-change-pin',
    layout: 'single-left',
    durationSec: 4.0,
    cameraMotion: 'zoom-pop-out',
    backgroundWord: 'SECURITY',
    eyebrow: 'GUARDIAN SECURITY',
    headline: 'Protected by Your Guardian PIN.',
    subline: 'Update your 4-digit parental security PIN in seconds.',
    accentColor: '#38BDF8',
    glowColor: 'rgba(56, 189, 248, 0.26)',
    clipSrc: 'assets/clips/11-parent-change-pin.mp4',
    highlights: ['4-Digit Guardian Lock'],
    floatingBadges: [
      { icon: 'shield', label: 'PIN Updated ✓', sublabel: 'Guardian Protected', accentColor: '#34D399', x: 220, y: 180, delaySec: 1.5 },
    ],
  },
  {
    id: '12-outro',
    layout: 'outro',
    durationSec: 6.8,
    cameraMotion: 'zoom-pop-out',
    backgroundWord: 'BALANCE',
    eyebrow: 'MAINQUEST · ANDROID & IOS',
    headline: 'MAIN QUEST — STUDY • PLAY • BALANCE',
    subline: 'Discipline today, freedom tomorrow.',
    accentColor: '#F472B6',
    glowColor: 'rgba(244, 114, 182, 0.30)',
  },
];

export function framesForSec(sec: number): number {
  return Math.round(sec * VIDEO_FPS);
}

export const TOTAL_DURATION_FRAMES =
  STORYBOARD_SCENES.reduce((sum, s) => sum + framesForSec(s.durationSec), 0) -
  (STORYBOARD_SCENES.length - 1) * TRANSITION_FRAMES;

/** Exact 2:00 (3600 frames @ 30fps) Static Dual-PNG Logo Edition */
export const STATIC_STORYBOARD_SCENES: StoryboardScene[] = STORYBOARD_SCENES.map((scene) => {
  if (scene.layout === 'intro') {
    return {
      ...scene,
      durationSec: 4.0,
      headline: 'STUDY · PLAY · BALANCE',
    };
  }
  if (scene.layout === 'outro') {
    return {
      ...scene,
      durationSec: 4.0,
      headline: 'DISCIPLINE TODAY, FREEDOM TOMORROW.',
      subline: 'Study · Play · Balance — built for students and guardians.',
    };
  }
  return scene;
});

export const STATIC_TOTAL_DURATION_FRAMES =
  STATIC_STORYBOARD_SCENES.reduce((sum, s) => sum + framesForSec(s.durationSec), 0) -
  (STATIC_STORYBOARD_SCENES.length - 1) * TRANSITION_FRAMES;
