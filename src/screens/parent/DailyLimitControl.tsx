import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { HudButton } from '../../components/hud';
import { PixelSlot, usePixelStyles } from '../../components/PixelCard';
import { useAppTheme } from '../../theme/ThemeContext';
import { updateProfile } from '../../services/storageService';

export const DAILY_LIMIT = { min: 15, max: 240, step: 15 } as const;

interface Props {
  dailyLimitMins: number;
  /** Called after the new limit is saved, so the app can use it right away. */
  onChange?: (mins: number) => void;
}

/**
 * Parent setting: how many game minutes the child may play per day.
 * Earned minutes above the limit stay saved for later days.
 */
export function DailyLimitControl({ dailyLimitMins, onChange }: Props) {
  const theme = useAppTheme();
  const { hudLabelText, hudValueText, captionText } = usePixelStyles();
  const [saving, setSaving] = useState(false);

  const change = async (delta: number) => {
    const next = Math.min(DAILY_LIMIT.max, Math.max(DAILY_LIMIT.min, dailyLimitMins + delta));
    if (next === dailyLimitMins || saving) return;
    setSaving(true);
    try {
      await updateProfile({ daily_game_limit_mins: next });
      onChange?.(next);
    } finally {
      setSaving(false);
    }
  };

  return (
    <PixelSlot>
      <Text style={hudLabelText}>DAILY GAME LIMIT</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 6 }}>
        <View style={{ width: 56 }}>
          <HudButton
            label="−"
            variant="secondary"
            onPress={() => void change(-DAILY_LIMIT.step)}
            disabled={saving || dailyLimitMins <= DAILY_LIMIT.min}
          />
        </View>
        <Text
          style={[hudValueText, { color: theme.goldText, flex: 1, textAlign: 'center' }]}
          accessibilityLiveRegion="polite"
          accessibilityLabel={`Daily game limit ${dailyLimitMins} minutes`}
        >
          {dailyLimitMins} min / day
        </Text>
        <View style={{ width: 56 }}>
          <HudButton
            label="+"
            variant="secondary"
            onPress={() => void change(DAILY_LIMIT.step)}
            disabled={saving || dailyLimitMins >= DAILY_LIMIT.max}
          />
        </View>
      </View>
      <Text style={[captionText, { marginTop: 6 }]}>
        Most your child can play per day ({DAILY_LIMIT.min}–{DAILY_LIMIT.max} min). Earned minutes above this stay saved for
        later days.
      </Text>
    </PixelSlot>
  );
}
