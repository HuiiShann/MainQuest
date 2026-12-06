import React from 'react';
import { Composition } from 'remotion';
import {
  MainQuestShowcase,
  MainQuestShowcaseStaticLogo,
  STATIC_TOTAL_DURATION_FRAMES,
  TOTAL_DURATION_FRAMES,
} from './MainQuestShowcase';
import { VIDEO_FPS, VIDEO_HEIGHT, VIDEO_WIDTH } from './storyboardConfig';

export const RemotionRoot: React.FC = () => {
  return (
    <>
      {/* Dual-Video-Logo Edition (02:04.3 @ 30fps) */}
      <Composition
        id="MainQuestShowcase"
        component={MainQuestShowcase}
        durationInFrames={TOTAL_DURATION_FRAMES}
        fps={VIDEO_FPS}
        width={VIDEO_WIDTH}
        height={VIDEO_HEIGHT}
      />
      {/* Static Dual-PNG Logo 2-Minute Edition (02:00.0 @ 30fps) */}
      <Composition
        id="MainQuestShowcaseStaticLogo"
        component={MainQuestShowcaseStaticLogo}
        durationInFrames={STATIC_TOTAL_DURATION_FRAMES}
        fps={VIDEO_FPS}
        width={VIDEO_WIDTH}
        height={VIDEO_HEIGHT}
      />
    </>
  );
};
