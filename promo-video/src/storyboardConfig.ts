import type { CameraMotionPreset } from './components/CinematicCameraStage';
import type { JumpCutSpec } from './components/DeviceFrame';
import type { FloatingCalloutSpec } from './components/FloatingPopoutBadges';
import type {
  CaptionSpec,
  NotificationBannerSpec,
  SfxCueSpec,
  SideMaterialSpec,
} from './components/SingleFeatureScene';

export const VIDEO_FPS = 30;
export const VIDEO_WIDTH = 1920;
export const VIDEO_HEIGHT = 1080;
// Zero transitions (clean direct cuts between scenes)
export const TRANSITION_FRAMES = 0;

export type SceneLayout =
  | 'intro'
  | 'welcome-pairing'
  | 'dual-theme'
  | 'sequential-signin'
  | 'single-left'
  | 'single-right'
  | 'monitor-pip'
  | 'dual-gamelock'
  | 'dual-rewards'
  | 'real-user-proof'
  | 'outro';

export interface StoryboardScene {
  id: string;
  layout: SceneLayout;
  durationSec: number;
  cameraMotion: CameraMotionPreset;
  backgroundWord: string;
  eyebrow: string;
  headline: string;
  subline: string;
  accentColor: string;
  glowColor: string;
  clipSrc?: string;
  blueClipSrc?: string;
  pinkClipSrc?: string;
  pairedChildrenClipSrc?: string;
  leftClipSrc?: string;
  rightClipSrc?: string;
  pipClipSrc?: string;
  proof1Src?: string;
  proof2Src?: string;
  playbackRate?: number;
  jumpCut?: JumpCutSpec;
  highlights?: string[];
  floatingBadges?: FloatingCalloutSpec[];
  sideMaterials?: SideMaterialSpec[];
  notificationBanner?: NotificationBannerSpec;
  sfxCues?: SfxCueSpec[];
  captions?: CaptionSpec[];
}

/**
 * Rock-Steady Clean Edition — Exact 00:02:00.00 (3600 frames @ 30fps):
 * Sum of durations = 128.0s (3840 frames) - 15 transitions * 16 frames (240 frames) = 3600 frames!
 *
 * - Zero shaky camera motion, zero cursor-chasing zoom, zero 3D wobble (tap spotlight ring only).
 * - Intro uses Static Dual-PNG Logo; Outro uses Dual Animated Video Logos (NO "ANDROID & IOS").
 * - Rewards & Pairing & Theme dual-phone scenes stay rock-steady side-by-side (Rewards dims idle phone).
 * - Victories scrolls all the way to bottom; Research scrolls to bottom -> back to top -> Read source.
 */
export const STORYBOARD_SCENES: StoryboardScene[] = [
  {
    id: '00-intro',
    layout: 'intro',
    durationSec: 4.0,
    cameraMotion: 'zoom-pop-out',
    backgroundWord: 'MAINQUEST',
    eyebrow: 'INTRODUCING MAINQUEST',
    headline: 'STUDY · PLAY · BALANCE',
    subline: 'An AI-powered anti-gaming-addiction companion for students and guardians.',
    accentColor: '#38BDF8',
    glowColor: 'rgba(56, 189, 248, 0.30)',
  },
  // === ACT 1: Launch, Role Sign-In, QR Family Pairing & 3 Paired Children ===
  {
    id: '01a-launch',
    layout: 'single-right',
    durationSec: 4.8,
    cameraMotion: 'zoom-pop-out',
    backgroundWord: 'LAUNCH',
    eyebrow: 'GETTING STARTED · INSTANT LAUNCH',
    headline: 'One App. Built for Kids & Parents.',
    subline: 'Open MainQuest and step straight into a dual-role study-and-play ecosystem.',
    accentColor: '#38BDF8',
    glowColor: 'rgba(56, 189, 248, 0.30)',
    clipSrc: 'assets/clips/01a-app-launch-login.mp4',
    playbackRate: 1.22,
    highlights: ['Child Hero Mode', 'Guardian Command Center'],
    floatingBadges: [
      { icon: 'monster', label: 'Student Mode', sublabel: 'Quests & Rewards', accentColor: '#38BDF8', x: -185, y: -220, delaySec: 0.8 },
      { icon: 'shield', label: 'Guardian Mode', sublabel: 'PIN Protected', accentColor: '#A78BFA', x: -185, y: 185, delaySec: 2.0 },
    ],
  },
  {
    id: '02c-signin',
    layout: 'sequential-signin',
    durationSec: 6.8,
    cameraMotion: 'zoom-pop-out',
    backgroundWord: 'ACCESS',
    eyebrow: 'ROLE ACCESS · CHILD & GUARDIAN SIGN-IN',
    headline: 'Tailored Sign-In for Every Role.',
    subline: 'Students jump straight into quests first, followed by Guardian 4-digit PIN security.',
    accentColor: '#38BDF8',
    glowColor: 'rgba(56, 189, 248, 0.28)',
    leftClipSrc: 'assets/clips/02c-signin-child.mp4',
    rightClipSrc: 'assets/clips/02d-signin-parent.mp4',
    playbackRate: 2.55,
    highlights: ['1. Child Hero Sign-In', '2. Guardian 4-Digit PIN'],
    floatingBadges: [
      { icon: 'monster', label: 'New Hero Created', sublabel: 'Child Mode', accentColor: '#38BDF8', x: 185, y: 180, delaySec: 0.8 },
      { icon: 'shield', label: 'PIN Verified ✓', sublabel: 'Guardian Gate', accentColor: '#A78BFA', x: -185, y: 180, delaySec: 4.1 },
    ],
  },
  {
    id: '01b-pairing-family',
    layout: 'welcome-pairing',
    durationSec: 9.0,
    cameraMotion: 'dual-phone-orbit',
    backgroundWord: 'FAMILY',
    eyebrow: 'FAMILY PAIRING · QR LINK & MULTI-CHILD',
    headline: 'Pair in Seconds. Manage Every Child.',
    subline: 'Scan a Guardian QR code to link devices instantly and manage all 3 paired children in Settings.',
    accentColor: '#38BDF8',
    glowColor: 'rgba(56, 189, 248, 0.30)',
    leftClipSrc: 'assets/clips/01b-pair-parent.mp4',
    rightClipSrc: 'assets/clips/01c-pair-child.mp4',
    pairedChildrenClipSrc: 'assets/clips/01d-parent-paired-children.mp4',
    playbackRate: 1.13,
  },
  // === ACT 2: Core AI & Learning Value Loops ===
  {
    id: '04-ai-forge',
    layout: 'single-right',
    durationSec: 10.8,
    cameraMotion: 'macro-pan-down',
    backgroundWord: 'AI FORGE',
    eyebrow: 'CORE LOOP · AI QUEST FORGE & PROOF',
    headline: 'Snap Homework. Verify. Earn.',
    subline: 'Snap your homework list, tap Next Step, upload math proof, and unlock +Coins & +Game Time.',
    accentColor: '#38BDF8',
    glowColor: 'rgba(56, 189, 248, 0.30)',
    clipSrc: 'assets/clips/04-ai-homework-nextstep.mp4',
    playbackRate: 1.18,
    highlights: ['Snap List → New Quest', 'Next Step → Quest Detail', 'AI Proof → +Coins & Time'],
    sideMaterials: [
      {
        src: 'assets/materials/snaplist.jpg',
        label: 'Homework List Photo',
        sublabel: 'AI scans your homework list directly into structured quests.',
        startSec: 0.2,
        endSec: 3.3,
        accentColor: '#38BDF8',
        naturalSize: { w: 1080, h: 540 },
        crop: { x: 40, y: 110, w: 540, h: 250 },
      },
      {
        src: 'assets/materials/maths_homework_proof.jpg',
        label: 'Math Proof Photo',
        sublabel: 'Uploaded from gallery — AI verifies completion & unlocks rewards.',
        startSec: 5.8,
        endSec: 10.0,
        accentColor: '#34D399',
      },
    ],
    floatingBadges: [
      { icon: 'camera', label: 'AI Quest Forge', sublabel: 'Snaplist Scanned', accentColor: '#38BDF8', x: -185, y: -230, delaySec: 0.9 },
      { icon: 'coin', label: '+Coins & Time', sublabel: 'Proof Verified ✓', accentColor: '#34D399', x: -185, y: 220, delaySec: 8.2 },
    ],
    sfxCues: [
      { src: 'sfx/pop.wav', startSec: 0.9, volume: 0.8 },
      { src: 'sfx/coin.wav', startSec: 8.2, volume: 0.9 },
    ],
  },
  {
    id: '05a-ai-chatbot',
    layout: 'single-left',
    durationSec: 6.0,
    cameraMotion: 'zoom-pop-out',
    backgroundWord: 'AI MENTOR',
    eyebrow: 'AI HOMEWORK MENTOR · INSTANT TUTOR',
    headline: 'Stuck on Homework? Ask Your AI Mentor.',
    subline: 'Tap the Homework Mentor anytime for patient, step-by-step hints powered by ILMU AI.',
    accentColor: '#A78BFA',
    glowColor: 'rgba(167, 139, 250, 0.32)',
    clipSrc: 'assets/clips/05a-ai-chatbot-mentor.mp4',
    playbackRate: 1.06,
    highlights: ['1-Tap Wizard Mentor', 'Step-by-Step Hints', 'Safe Student AI'],
    floatingBadges: [
      { icon: 'question', label: '2x + 5 = 15', sublabel: 'Asked Homework Mentor', accentColor: '#38BDF8', x: 185, y: -210, delaySec: 1.0 },
      { icon: 'scroll', label: 'Guided Solution', sublabel: 'Step-by-Step Reply', accentColor: '#A78BFA', x: 185, y: 205, delaySec: 3.4 },
    ],
  },
  {
    id: '05-focus-shield',
    layout: 'single-left',
    durationSec: 8.5,
    cameraMotion: 'macro-pan-down',
    backgroundWord: 'FOCUS',
    eyebrow: 'CORE LOOP · FOCUS SHIELD POMODORO',
    headline: 'Deep Focus. Instant Rewards.',
    subline: 'Bind a quest with Rain ambience, start the 60s Focus Shield, jump to final second & receive a completion alert.',
    accentColor: '#34D399',
    glowColor: 'rgba(52, 211, 153, 0.28)',
    clipSrc: 'assets/clips/05-focus-shield-gametime.mp4',
    playbackRate: 1.36,
    jumpCut: {
      cutAtSceneSec: 4.8,
      jumpToVideoSec: 10.7,
    },
    highlights: ['Custom Focus Timer', 'Bind Quest + Rain Ambience', 'Shield Complete & Push Alert'],
    notificationBanner: {
      src: 'notification.jpeg',
      startSec: 5.8,
      audioSrc: 'notification.wav',
    },
    floatingBadges: [
      { icon: 'shield', label: 'Focus Shield ON', sublabel: 'Rain Ambience', accentColor: '#34D399', x: 185, y: -220, delaySec: 1.2 },
      { icon: 'timer', label: 'Shield Complete!', sublabel: '+5 Gold Coins', accentColor: '#FBBF24', x: 185, y: 195, delaySec: 5.5 },
    ],
  },
  {
    id: '06-story-boss',
    layout: 'single-right',
    durationSec: 12.6,
    cameraMotion: 'tilt-glide-left',
    backgroundWord: 'QUEST MAP',
    eyebrow: 'CORE LOOP · INTERACTIVE STORY BOARD',
    headline: 'Textbooks Become Boss Battles.',
    subline: 'Upload a Science PDF, read Chapter 1 scrolls, walk to the Boss Gate, clear the quiz, and claim Earned rewards.',
    accentColor: '#A78BFA',
    glowColor: 'rgba(167, 139, 250, 0.30)',
    clipSrc: 'assets/clips/06-story-game-boss.mp4',
    playbackRate: 1.55,
    highlights: ['Textbook PDF Upload', 'Chapter Notes → Back to Map', '2-Question Boss Victory'],
    floatingBadges: [
      { icon: 'scroll', label: 'Chapter 1 Notes', sublabel: 'Scrolls & Map', accentColor: '#A78BFA', x: -185, y: -230, delaySec: 1.5 },
      { icon: 'sword', label: 'Boss Earned!', sublabel: 'Coins + Playtime', accentColor: '#34D399', x: -185, y: 225, delaySec: 9.2 },
    ],
    sfxCues: [
      { src: 'sfx/coin.wav', startSec: 9.2, volume: 0.9 },
    ],
  },
  {
    id: '07-quest-log',
    layout: 'single-left',
    durationSec: 5.8,
    cameraMotion: 'scroll-follow',
    backgroundWord: 'VICTORIES',
    eyebrow: 'CORE LOOP · VICTORY LOG',
    headline: 'Every Victory, Logged & Proven.',
    subline: 'A complete unbroken record of verified homework proofs, earned coins, and cleared Boss stages.',
    accentColor: '#FBBF24',
    glowColor: 'rgba(251, 191, 36, 0.28)',
    clipSrc: 'assets/clips/07-child-quest-log.mp4',
    playbackRate: 0.94,
    highlights: ['32 Quests Verified', 'Failed Quests Record', 'Boss Stages Cleared'],
    floatingBadges: [
      { icon: 'coin', label: '32 Quests Verified', sublabel: 'Proof Saved', accentColor: '#FBBF24', x: 185, y: -225, delaySec: 0.6 },
      { icon: 'scroll', label: 'Failed Quests Record', sublabel: 'Full History', accentColor: '#FB7185', x: 185, y: 0, delaySec: 1.8 },
      { icon: 'sword', label: 'Boss Stages Cleared', sublabel: 'Full Timeline', accentColor: '#34D399', x: 185, y: 225, delaySec: 3.1 },
    ],
  },
  // === ACT 3: Guardian Controls, Two-Way Rewards & Research ===
  {
    id: '08-gamelock-playtime',
    layout: 'dual-gamelock',
    durationSec: 11.6,
    cameraMotion: 'dual-phone-orbit',
    backgroundWord: 'GAME LOCK',
    eyebrow: 'GUARDIAN COMMAND · GAME LOCK & AUTO-SYNC',
    headline: 'Check-In Lock. Live Usage Sync.',
    subline: 'Set Check-In & Check-Out play hours, auto-lock games outside the window, and sync 7d/30d game usage directly to Guardian Dashboard.',
    accentColor: '#FB7185',
    glowColor: 'rgba(251, 113, 133, 0.28)',
    clipSrc: 'assets/clips/08a-parent-lock-sync-summary.mp4',
    playbackRate: 1.26,
    highlights: [
      '1. Check-In & Check-Out Lock',
      '2. Auto Game Detection',
      '3. Live Sync & 7d/30d Summary',
    ],
  },
  {
    id: '09-two-way-rewards',
    layout: 'dual-rewards',
    durationSec: 11.6,
    cameraMotion: 'dual-phone-orbit',
    backgroundWord: 'REWARDS',
    eyebrow: 'CORE LOOP · TWO-WAY REWARD SYNC',
    headline: 'Rewards Built Together.',
    subline: 'Live two-way sync between Guardian Command Center and Child Reward Store.',
    accentColor: '#34D399',
    glowColor: 'rgba(52, 211, 153, 0.28)',
    leftClipSrc: 'assets/clips/09a-rewards-parent.mp4',
    rightClipSrc: 'assets/clips/09b-rewards-child.mp4',
    playbackRate: 1.24,
    highlights: [
      '1. Parents Set Reward',
      '2. Child Claims Reward',
      '3. Child Requests Own Reward',
    ],
  },
  {
    id: '10-research-guides',
    layout: 'single-right',
    durationSec: 7.0,
    cameraMotion: 'tilt-glide-right',
    backgroundWord: 'RESEARCH',
    eyebrow: 'RESEARCH GUIDES',
    headline: 'Backed by Real Research.',
    subline: 'Browse peer-reviewed child-habit studies from top to bottom and jump straight into live cited sources.',
    accentColor: '#A78BFA',
    glowColor: 'rgba(167, 139, 250, 0.26)',
    clipSrc: 'assets/clips/10-parent-guides-source.mp4',
    playbackRate: 1.11,
    highlights: ['Peer-Reviewed Studies', 'Direct Live Source Links'],
    floatingBadges: [
      { icon: 'scroll', label: 'Peer-Reviewed', sublabel: 'Clinical Studies', accentColor: '#A78BFA', x: -185, y: -195, delaySec: 0.8 },
      { icon: 'question', label: 'Direct Source Link', sublabel: 'Verified URL', accentColor: '#38BDF8', x: -185, y: 205, delaySec: 4.0 },
    ],
  },
  {
    id: '11-security-pin',
    layout: 'single-left',
    durationSec: 3.8,
    cameraMotion: 'zoom-pop-out',
    backgroundWord: 'SECURITY',
    eyebrow: 'GUARDIAN SECURITY',
    headline: 'Protected by Your Guardian PIN.',
    subline: 'Update your 4-digit parental security PIN in seconds.',
    accentColor: '#38BDF8',
    glowColor: 'rgba(56, 189, 248, 0.26)',
    clipSrc: 'assets/clips/11-parent-change-pin.mp4',
    playbackRate: 1.12,
    highlights: ['4-Digit Guardian Lock'],
    floatingBadges: [
      { icon: 'shield', label: 'PIN Updated ✓', sublabel: 'Guardian Protected', accentColor: '#34D399', x: 185, y: 175, delaySec: 1.1 },
    ],
    sfxCues: [
      { src: 'sfx/pop.wav', startSec: 1.1, volume: 0.8 },
    ],
  },
  // === ACT 4: Personalization Finale (Avatar Outfit -> Blue/Pink Theme -> Dual Animated Logo Outro) ===
  {
    id: '03-avatar-outfit',
    layout: 'single-right',
    durationSec: 4.5,
    cameraMotion: 'zoom-pop-out',
    backgroundWord: 'HEROES',
    eyebrow: 'AVATAR OUTFIT SHOP · PIXEL SKINS',
    headline: 'Pick Your Hero. Gear Up.',
    subline: 'From School Uniform to Sky Pirate Captain and Celestial Champion — unlock Boy & Girl pixel outfits.',
    accentColor: '#FBBF24',
    glowColor: 'rgba(251, 191, 36, 0.28)',
    clipSrc: 'assets/clips/03-avatar-rapid-dressup.mp4',
    playbackRate: 2.75,
    highlights: ['Boy → Girl Seamless Handoff', 'Sky Pirate → Celestial Champion'],
    floatingBadges: [
      { icon: 'coin', label: 'Pixel Coin Shop', sublabel: 'Boy & Girl Outfits', accentColor: '#FBBF24', x: -185, y: -225, delaySec: 0.4 },
      { icon: 'sword', label: 'Celestial Champion', sublabel: 'Legendary Tier', accentColor: '#A78BFA', x: -185, y: 205, delaySec: 2.4 },
    ],
  },
  {
    id: '02-theme-color',
    layout: 'dual-theme',
    durationSec: 4.0,
    cameraMotion: 'dual-phone-orbit',
    backgroundWord: 'THEMES',
    eyebrow: 'PERSONALIZATION · FULL-APP THEMES',
    headline: 'Two Worlds. One Quest.',
    subline: 'Switch between Deep Blue & Pixel Pink seamlessly across every Child and Guardian screen.',
    accentColor: '#A78BFA',
    glowColor: 'rgba(167, 139, 250, 0.28)',
    blueClipSrc: 'assets/clips/02a-theme-blue.mp4',
    pinkClipSrc: 'assets/clips/02b-theme-pink.mp4',
    playbackRate: 3.6,
  },
  {
    id: '11b-real-user-proof',
    layout: 'real-user-proof',
    durationSec: 4.0,
    cameraMotion: 'zoom-pop-out',
    backgroundWord: 'REAL PROOF',
    eyebrow: 'REAL USER PROOF',
    headline: 'Tested by Real Families.',
    subline: 'Full Real User Proof videos & raw evidence are available on our Google Drive.',
    accentColor: '#38BDF8',
    glowColor: 'rgba(56, 189, 248, 0.30)',
    proof1Src: 'assets/materials/proof_1.mp4',
    proof2Src: 'assets/materials/proof_2.mp4',
  },
  {
    id: '12-outro',
    layout: 'outro',
    durationSec: 5.2,
    cameraMotion: 'zoom-pop-out',
    backgroundWord: 'BALANCE',
    eyebrow: 'MAINQUEST',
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

export const STATIC_STORYBOARD_SCENES: StoryboardScene[] = STORYBOARD_SCENES.map((scene) => {
  if (scene.layout === 'outro') {
    return {
      ...scene,
      durationSec: 4.4,
      headline: 'DISCIPLINE TODAY, FREEDOM TOMORROW.',
      subline: 'Study · Play · Balance — built for students and guardians.',
    };
  }
  return scene;
});

export const STATIC_TOTAL_DURATION_FRAMES =
  STATIC_STORYBOARD_SCENES.reduce((sum, s) => sum + framesForSec(s.durationSec), 0) -
  (STATIC_STORYBOARD_SCENES.length - 1) * TRANSITION_FRAMES;
