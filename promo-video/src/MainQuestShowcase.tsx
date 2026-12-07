import React from 'react';
import { AbsoluteFill, Audio, interpolate, staticFile } from 'remotion';
import { springTiming, TransitionSeries } from '@remotion/transitions';
import { fade } from '@remotion/transitions/fade';
import {
  framesForSec,
  STATIC_STORYBOARD_SCENES,
  STATIC_TOTAL_DURATION_FRAMES,
  STORYBOARD_SCENES,
  StoryboardScene,
  TOTAL_DURATION_FRAMES,
  TRANSITION_FRAMES,
} from './storyboardConfig';
import { DualLogoLockup } from './components/DualLogoLockup';
import { DualGameLockSyncScene } from './components/DualGameLockSyncScene';
import { DualPhoneSyncScene } from './components/DualPhoneSyncScene';
import { DualThemeSplitScene } from './components/DualThemeSplitScene';
import { MonitorPipScene } from './components/MonitorPipScene';
import { RealUserProofScene } from './components/RealUserProofScene';
import { SequentialSignInScene } from './components/SequentialSignInScene';
import { SingleFeatureScene } from './components/SingleFeatureScene';
import { WelcomePairingScene } from './components/WelcomePairingScene';

export { STATIC_TOTAL_DURATION_FRAMES, TOTAL_DURATION_FRAMES };

interface ShowcaseProps {
  scenes?: StoryboardScene[];
  totalFrames?: number;
  logoMode?: 'video' | 'static';
}

export const MainQuestShowcase: React.FC<ShowcaseProps> = ({
  scenes = STORYBOARD_SCENES,
  totalFrames = TOTAL_DURATION_FRAMES,
  logoMode = 'video',
}) => {
  // Compute scene start/end frame windows for BGM ducking during Focus Shield notification & Real User Proof audio
  const duckRanges: Array<{ start: number; end: number; level: number }> = [];
  let cursor = 0;
  for (const s of scenes) {
    const dur = framesForSec(s.durationSec);
    if (s.id === '05-focus-shield' && s.notificationBanner?.audioSrc) {
      const notifStart = cursor + framesForSec(s.notificationBanner.startSec);
      duckRanges.push({ start: notifStart - 6, end: notifStart + 72, level: 0.32 });
    }
    if (s.id === '11b-real-user-proof') {
      duckRanges.push({ start: cursor, end: cursor + dur, level: 0.16 });
    }
    cursor += dur - TRANSITION_FRAMES;
  }

  return (
    <AbsoluteFill style={{ backgroundColor: '#090A0F' }}>
      {/* Upbeat Electro Synth-Pop BGM with smooth intro fade-in, audio ducking & ending fade-out */}
      <Audio
        src={staticFile('bgm.mp3')}
        loop
        volume={(f) => {
          const base = interpolate(
            f,
            [0, 36, totalFrames - 90, totalFrames],
            [0.0, 0.78, 0.78, 0.0],
            { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' },
          );
          let multiplier = 1;
          for (const d of duckRanges) {
            if (f >= d.start && f <= d.end) {
              const fadeIn = interpolate(f, [d.start, d.start + 10], [1, d.level / 0.78], {
                extrapolateLeft: 'clamp',
                extrapolateRight: 'clamp',
              });
              const fadeOut = interpolate(f, [d.end - 10, d.end], [d.level / 0.78, 1], {
                extrapolateLeft: 'clamp',
                extrapolateRight: 'clamp',
              });
              multiplier = Math.min(multiplier, Math.max(fadeIn, fadeOut));
            }
          }
          return base * multiplier;
        }}
      />

      <TransitionSeries>
        {scenes.map((scene, index) => {
          const durationInFrames = framesForSec(scene.durationSec);
          let content: React.ReactNode = null;

          if (scene.layout === 'intro' || scene.layout === 'outro') {
            content = (
              <DualLogoLockup
                eyebrow={scene.eyebrow}
                headline={scene.headline}
                subline={scene.subline}
                backgroundWord={scene.backgroundWord}
                variant={scene.layout}
                logoMode={scene.layout === 'intro' ? 'static' : logoMode}
              />
            );
          } else if (scene.layout === 'welcome-pairing') {
            content = (
              <WelcomePairingScene
                parentPairClipSrc={scene.leftClipSrc ?? 'assets/clips/01b-pair-parent.mp4'}
                childPairClipSrc={scene.rightClipSrc ?? 'assets/clips/01c-pair-child.mp4'}
                pairedChildrenClipSrc={
                  scene.pairedChildrenClipSrc ?? 'assets/clips/01d-parent-paired-children.mp4'
                }
                cameraMotion={scene.cameraMotion}
                backgroundWord={scene.backgroundWord}
                eyebrow={scene.eyebrow}
                headline={scene.headline}
                subline={scene.subline}
                playbackRate={scene.playbackRate}
                floatingBadges={scene.floatingBadges}
              />
            );
          } else if (scene.layout === 'dual-theme') {
            content = (
              <DualThemeSplitScene
                blueClipSrc={scene.blueClipSrc ?? 'assets/clips/02a-theme-blue.mp4'}
                pinkClipSrc={scene.pinkClipSrc ?? 'assets/clips/02b-theme-pink.mp4'}
                cameraMotion={scene.cameraMotion}
                backgroundWord={scene.backgroundWord}
                eyebrow={scene.eyebrow}
                headline={scene.headline}
                subline={scene.subline}
                playbackRate={scene.playbackRate ?? 1.9}
                floatingBadges={scene.floatingBadges}
              />
            );
          } else if (scene.layout === 'sequential-signin') {
            content = (
              <SequentialSignInScene
                childClipSrc={scene.leftClipSrc ?? 'assets/clips/02c-signin-child.mp4'}
                parentClipSrc={scene.rightClipSrc ?? 'assets/clips/02d-signin-parent.mp4'}
                cameraMotion={scene.cameraMotion}
                backgroundWord={scene.backgroundWord}
                eyebrow={scene.eyebrow}
                headline={scene.headline}
                subline={scene.subline}
                accentColor={scene.accentColor}
                highlights={scene.highlights}
                floatingBadges={scene.floatingBadges}
              />
            );
          } else if (scene.layout === 'dual-gamelock') {
            content = (
              <DualGameLockSyncScene
                parentClipSrc={scene.clipSrc ?? 'assets/clips/08a-parent-lock-sync-summary.mp4'}
                backgroundWord={scene.backgroundWord}
                eyebrow={scene.eyebrow}
                headline={scene.headline}
                accentColor={scene.accentColor}
                playbackRate={scene.playbackRate}
                stepPills={scene.highlights}
              />
            );
          } else if (scene.layout === 'monitor-pip') {
            content = (
              <MonitorPipScene
                parentClipSrc={scene.clipSrc ?? 'assets/clips/08a-parent-lock-sync-summary.mp4'}
                childPipClipSrc={scene.pipClipSrc ?? 'assets/clips/08b-child-tap-sync.mp4'}
                cameraMotion={scene.cameraMotion}
                backgroundWord={scene.backgroundWord}
                eyebrow={scene.eyebrow}
                headline={scene.headline}
                subline={scene.subline}
                accentColor={scene.accentColor}
                glowColor={scene.glowColor}
                highlights={scene.highlights}
                floatingBadges={scene.floatingBadges}
              />
            );
          } else if (scene.layout === 'dual-rewards') {
            content = (
              <DualPhoneSyncScene
                leftClipSrc={scene.leftClipSrc ?? 'assets/clips/09a-rewards-parent.mp4'}
                rightClipSrc={scene.rightClipSrc ?? 'assets/clips/09b-rewards-child.mp4'}
                cameraMotion={scene.cameraMotion}
                backgroundWord={scene.backgroundWord}
                leftLabel="GUARDIAN REWARDS"
                rightLabel="CHILD REWARD STORE"
                leftColor="#34D399"
                rightColor="#FBBF24"
                eyebrow={scene.eyebrow}
                headline={scene.headline}
                subline={scene.subline}
                accentColor={scene.accentColor}
                centerBadge="⇄ LIVE TWO-WAY SYNC"
                playbackRate={scene.playbackRate}
                stepPills={scene.highlights}
                floatingBadges={scene.floatingBadges}
              />
            );
          } else if (scene.layout === 'real-user-proof') {
            content = (
              <RealUserProofScene
                proof1Src={scene.proof1Src ?? 'assets/materials/proof_1.mp4'}
                proof2Src={scene.proof2Src ?? 'assets/materials/proof_2.mp4'}
                backgroundWord={scene.backgroundWord}
                eyebrow={scene.eyebrow}
                headline={scene.headline}
                subline={scene.subline}
                accentColor={scene.accentColor}
              />
            );
          } else {
            content = (
              <SingleFeatureScene
                clipSrc={scene.clipSrc ?? ''}
                phoneSide={scene.layout === 'single-left' ? 'left' : 'right'}
                cameraMotion={scene.cameraMotion}
                backgroundWord={scene.backgroundWord}
                eyebrow={scene.eyebrow}
                headline={scene.headline}
                subline={scene.subline}
                accentColor={scene.accentColor}
                glowColor={scene.glowColor}
                playbackRate={scene.playbackRate}
                jumpCut={scene.jumpCut}
                highlights={scene.highlights}
                floatingBadges={scene.floatingBadges}
                sideMaterials={scene.sideMaterials}
                notificationBanner={scene.notificationBanner}
                sfxCues={scene.sfxCues}
                captions={scene.captions}
              />
            );
          }

          // Soft cross-dissolve between every scene (no hard whip-slide)
          const transitionPresentation = fade();

          return (
            <React.Fragment key={scene.id}>
              <TransitionSeries.Sequence durationInFrames={durationInFrames}>
                {content}
              </TransitionSeries.Sequence>
              {TRANSITION_FRAMES > 0 && index < scenes.length - 1 ? (
                <TransitionSeries.Transition
                  presentation={transitionPresentation}
                  timing={springTiming({
                    config: { damping: 200 },
                    durationInFrames: TRANSITION_FRAMES,
                  })}
                />
              ) : null}
            </React.Fragment>
          );
        })}
      </TransitionSeries>
    </AbsoluteFill>
  );
};

export const MainQuestShowcaseStaticLogo: React.FC = () => (
  <MainQuestShowcase
    scenes={STATIC_STORYBOARD_SCENES}
    totalFrames={STATIC_TOTAL_DURATION_FRAMES}
    logoMode="static"
  />
);
