import React from 'react';
import { Text, View } from 'react-native';
import { PixelIcon, PixelIconName } from './PixelIcon';
import { useAppTheme } from '../theme/ThemeContext';
import { makeType } from '../theme/hudTheme';

/** One look for every "nothing here yet" message: a small icon and one line. */
export function EmptyState({ icon, text }: { icon: PixelIconName; text: string }) {
  const theme = useAppTheme();
  const type = makeType(theme);
  return (
    <View style={{ alignItems: 'center', gap: 6, paddingVertical: theme.spacing.md }}>
      <PixelIcon name={icon} size={22} style={{ opacity: 0.8 }} />
      <Text style={[type.muted, { textAlign: 'center' }]}>{text}</Text>
    </View>
  );
}
