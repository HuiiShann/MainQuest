import React from 'react';
import { AbsoluteFill, Sequence } from 'remotion';
import { PixelLogoIntro } from './components/PixelLogoIntro';

export const TOTAL_DURATION_FRAMES = 240;

export const MainQuestShowcase: React.FC = () => {
  return (
    <AbsoluteFill style={{ backgroundColor: '#05070D' }}>
      <Sequence from={0} durationInFrames={240}>
        <PixelLogoIntro />
      </Sequence>
    </AbsoluteFill>
  );
};
