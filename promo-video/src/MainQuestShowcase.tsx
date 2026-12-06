import React from 'react';
import { AbsoluteFill, Audio, interpolate, staticFile } from 'remotion';
import { springTiming, TransitionSeries } from '@remotion/transitions';
import { fade } from '@remotion/transitions/fade';
import { slide } from '@remotion/transitions/slide';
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
import { DualPhoneSyncScene } from './components/DualPhoneSyncScene';
import { DualThemeSplitScene } from './components/DualThemeSplitScene';
import { MonitorPipScene } from './components/MonitorPipScene';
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
  return (
    <AbsoluteFill style={{ backgroundColor: '#090A0F' }}>
      {/* Upbeat Apple Keynote BGM with smooth intro fade-in & ending fade-out */}
      <Audio
        src={staticFile('bgm.mp3')}
        volume={(f) =>
          interpolate(
            f,
            [0, 36, totalFrames - 90, totalFrames],
            [0.0, 0.78, 0.78, 0.0],
            { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' },
          )
        }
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
                logoMode={logoMode}
              />
            );
          } else if (scene.layout === 'welcome-pairing') {
            content = (
              <WelcomePairingScene
                launchClipSrc={scene.launchClipSrc ?? 'assets/clips/01a-app-launch-login.mp4'}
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
                highlights={scene.highlights}
                floatingBadges={scene.floatingBadges}
                sideMaterials={scene.sideMaterials}
                notificationBanner={scene.notificationBanner}
              />
            );
          }

          // Momentum whip-slides paired with CinematicCameraStage's complementary tilt-out / tilt-in
          const transitionPresentation =
            index === 0 || index === scenes.length - 2
              ? fade()
              : index % 2 === 0
                ? slide({ direction: 'from-right' })
                : slide({ direction: 'from-left' });

          return (
            <React.Fragment key={scene.id}>
              <TransitionSeries.Sequence durationInFrames={durationInFrames}>
                {content}
              </TransitionSeries.Sequence>
              {index < scenes.length - 1 ? (
                <TransitionSeries.Transition
                  presentation={transitionPresentation}
                  timing={springTiming({
                    config: { damping: 18, stiffness: 180, mass: 0.7 },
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
