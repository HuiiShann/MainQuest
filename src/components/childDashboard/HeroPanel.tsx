import React from 'react';
import { Text, View } from 'react-native';
import { HudBar, Panel } from '../hud';
import { StudentAvatar } from '../StudentAvatar';
import { AvatarConfig } from '../../constants/avatarSkins';
import { useAppTheme } from '../../theme/ThemeContext';
import { makeType } from '../../theme/hudTheme';
import { LevelInfo } from '../../services/questRules';

/** Avatar + level card at the top of the child dashboard. */
export function HeroPanel({ avatarConfig, levelInfo }: { avatarConfig: AvatarConfig; levelInfo: LevelInfo }) {
  const theme = useAppTheme();
  const typeStyles = makeType(theme);
  return (
    <Panel style={{ marginBottom: 0 }}>
      <View style={{ flexDirection: 'row', gap: 14, alignItems: 'center' }}>
        <StudentAvatar skinId={avatarConfig.skinId} variant={avatarConfig.variant} size={108} level={levelInfo.level} showBadge={false} />
        <View style={{ flex: 1, gap: 7 }}>
          <Text style={typeStyles.level}>
            Lv {levelInfo.level} · {levelInfo.title}
          </Text>
          <HudBar value={levelInfo.xpIntoLevel} max={levelInfo.xpForNextLevel} color={theme.primary} />
          <Text style={typeStyles.muted}>
            XP {levelInfo.xpIntoLevel} / {levelInfo.xpForNextLevel} to Lv {levelInfo.level + 1}
          </Text>
        </View>
      </View>
    </Panel>
  );
}
