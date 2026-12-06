import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { HudButton } from '../../components/hud';
import { PixelSlot, usePixelStyles } from '../../components/PixelCard';
import { useAppTheme } from '../../theme/ThemeContext';
import { LimitSyncResult, updateChildDailyLimit, updateProfile } from '../../services/storageService';

export const DAILY_LIMIT = { min: 15, max: 240, step: 15 } as const;

interface Props {
  dailyLimitMins: number;
  childId?: string | null;
  /** Child's Gmail — locates their cloud profile so the new cap reaches their phone. */
  childEmail?: string;
  childNickname?: string;
  /** Called after the new limit is saved, so the app can use it right away. */
  onChange?: (mins: number, sync?: LimitSyncResult) => void;
}

/**
 * Parent setting: maximum game minutes the child may play per day.
 * Adjusts locally with − / + and persists only when the parent taps Save.
 */
export function DailyLimitControl({ dailyLimitMins, childId, childEmail, childNickname, onChange }: Props) {
  const theme = useAppTheme();
  const { hudLabelText, hudValueText, captionText } = usePixelStyles();
  const [draftMins, setDraftMins] = useState(dailyLimitMins);
  const [lastPropMins, setLastPropMins] = useState(dailyLimitMins);
  const [saving, setSaving] = useState(false);

  if (dailyLimitMins !== lastPropMins) {
    setLastPropMins(dailyLimitMins);
    setDraftMins(dailyLimitMins);
  }

  const adjust = (delta: number) => {
    const next = Math.min(DAILY_LIMIT.max, Math.max(DAILY_LIMIT.min, draftMins + delta));
    setDraftMins(next);
  };

  const handleSave = async () => {
    if (saving || draftMins === dailyLimitMins) return;
    setSaving(true);
    try {
      let sync: LimitSyncResult = 'synced';
      if (childId) {
        sync = await updateChildDailyLimit(childId, draftMins, childEmail);
      } else {
        await updateProfile({ daily_game_limit_mins: draftMins });
      }
      onChange?.(draftMins, sync);
    } finally {
      setSaving(false);
    }
  };

  const hasChanges = draftMins !== dailyLimitMins;

  return (
    <PixelSlot>
      <Text style={hudLabelText}>
        {childNickname ? `MAX DAILY GAME TIME · ${childNickname.toUpperCase()}` : 'MAX DAILY GAME TIME'}
      </Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 6 }}>
        <View style={{ width: 56 }}>
          <HudButton
            label="−"
            variant="secondary"
            onPress={() => adjust(-DAILY_LIMIT.step)}
            disabled={saving || draftMins <= DAILY_LIMIT.min}
          />
        </View>
        <Text
          style={[hudValueText, { color: theme.goldText, flex: 1, textAlign: 'center' }]}
          accessibilityLiveRegion="polite"
          accessibilityLabel={`Maximum daily game time ${draftMins} minutes`}
        >
          {draftMins} min / day
        </Text>
        <View style={{ width: 56 }}>
          <HudButton
            label="+"
            variant="secondary"
            onPress={() => adjust(DAILY_LIMIT.step)}
            disabled={saving || draftMins >= DAILY_LIMIT.max}
          />
        </View>
      </View>
      <Text style={[captionText, { marginTop: 6, marginBottom: 10 }]}>
        Maximum time your child can play per day ({DAILY_LIMIT.min}–{DAILY_LIMIT.max} min). Extra earned minutes stay saved for later days.
      </Text>
      <HudButton
        label={saving ? 'Saving…' : 'Save'}
        variant="verify"
        onPress={() => void handleSave()}
        disabled={saving || !hasChanges}
      />
    </PixelSlot>
  );
}
