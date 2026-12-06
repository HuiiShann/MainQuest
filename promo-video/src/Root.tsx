import React from 'react';
import { Composition } from 'remotion';
import { MainQuestShowcase, TOTAL_DURATION_FRAMES } from './MainQuestShowcase';

export const RemotionRoot: React.FC = () => {
  return (
    <Composition
      id="MainQuestShowcase"
      component={MainQuestShowcase}
      durationInFrames={TOTAL_DURATION_FRAMES}
      fps={60}
      width={1920}
      height={1080}
    />
  );
};
