/**
 * StoryNavigator — stack flow for the STORY tab:
 * ChooseMap → SubjectRoadmap → ChapterBuilding → BossBattle.
 * `onNavVisibilityChange` lets App.tsx hide the bottom pixel navigation while
 * the child is inside a map (per Sketch 2), and restore it on Choose Map.
 */

import React, { useState } from 'react';
import { ChooseMapScreen } from '../../screens/story/ChooseMapScreen';
import { SubjectRoadmapScreen } from '../../screens/story/SubjectRoadmapScreen';
import { ChapterBuildingScreen } from '../../screens/story/ChapterBuildingScreen';
import { BossBattleScreen } from '../../screens/story/BossBattleScreen';
import { StoryChapter, SubjectMap } from '../../types/story';
import { AvatarVariant } from './WalkableSpriteAvatar';
import { AvatarConfig } from '../../constants/avatarSkins';

type StoryRoute =
  | { screen: 'choose' }
  | { screen: 'roadmap'; map: SubjectMap }
  | { screen: 'building'; map: SubjectMap; chapter: StoryChapter }
  | { screen: 'boss'; map: SubjectMap; chapter: StoryChapter };

export function StoryNavigator({
  onNavVisibilityChange,
  avatarVariant = 'male',
  avatarConfig,
}: {
  onNavVisibilityChange: (visible: boolean) => void;
  /** Selected avatar gender from Settings (`'female' | 'male'`). */
  avatarVariant?: AvatarVariant;
  /** Unified avatar config (gender + equipped outfit) from Settings. */
  avatarConfig?: AvatarConfig;
}) {
  const [route, setRoute] = useState<StoryRoute>({ screen: 'choose' });
  /** Version bump to remount the roadmap screen (fresh chapter data). */
  const [roadmapKey, setRoadmapKey] = useState(0);

  const goto = (next: StoryRoute) => {
    onNavVisibilityChange(next.screen === 'choose');
    setRoute(next);
  };

  switch (route.screen) {
    case 'choose':
      return (
        <ChooseMapScreen
          onOpenMap={(map) => {
            setRoadmapKey((k) => k + 1);
            goto({ screen: 'roadmap', map });
          }}
        />
      );
    case 'roadmap':
      return (
        <SubjectRoadmapScreen
          key={roadmapKey}
          map={route.map}
          avatarVariant={avatarVariant}
          avatarConfig={avatarConfig}
          onBack={() => goto({ screen: 'choose' })}
          onEnterChapter={(chapter) => goto({ screen: 'building', map: route.map, chapter })}
        />
      );
    case 'building':
      return (
        <ChapterBuildingScreen
          mapId={route.map.id}
          chapter={route.chapter}
          avatarVariant={avatarVariant}
          avatarConfig={avatarConfig}
          onBack={() => goto({ screen: 'roadmap', map: route.map })}
          onOpenBoss={() => goto({ screen: 'boss', map: route.map, chapter: route.chapter })}
        />
      );
    case 'boss':
      return (
        <BossBattleScreen
          mapId={route.map.id}
          chapter={route.chapter}
          avatarVariant={avatarVariant}
          avatarConfig={avatarConfig}
          onQuit={() => goto({ screen: 'building', map: route.map, chapter: route.chapter })}
          onHome={() => goto({ screen: 'choose' })}
        />
      );
  }
}
