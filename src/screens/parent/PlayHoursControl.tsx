import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { HudButton } from '../../components/hud';
import { PixelSlot, usePixelStyles } from '../../components/PixelCard';
import { useAppTheme } from '../../theme/ThemeContext';
import {
  DEFAULT_PLAY_POLICY,
  PlayPolicy,
  formatMinuteOfDay,
  loadPlayPolicy,
  savePlayPolicy,
} from '../../services/playPolicy';

const STEP = 30;

interface Props {
  /** Cloud/profile id of the child these rules apply to. */
  profileId: string;
  childNickname?: string;
  onSaved?: (policy: PlayPolicy) => void;
}

/**
 * Guardian setting: when the child's phone allows games. The child's on-device
 * guard locks game apps outside the window, before check-in (if required) and
 * once the earned game time is used up.
 */
export function PlayHoursControl({ profileId, childNickname, onSaved }: Props) {
  const theme = useAppTheme();
  const { hudLabelText, hudValueText, captionText } = usePixelStyles();
  const [saved, setSaved] = useState<PlayPolicy>(DEFAULT_PLAY_POLICY);
  const [draft, setDraft] = useState<PlayPolicy>(DEFAULT_PLAY_POLICY);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    void loadPlayPolicy(profileId).then((p) => {
      if (!active) return;
      setSaved(p);
      setDraft(p);
    });
    return () => {
      active = false;
    };
  }, [profileId]);

  const changed = JSON.stringify(saved) !== JSON.stringify(draft);
  const shift = (key: 'startMin' | 'endMin', delta: number) =>
    setDraft((d) => ({ ...d, [key]: (d[key] + delta + 1440) % 1440 }));

  const handleSave = async () => {
    if (saving || !changed) return;
    setSaving(true);
    try {
      const next = await savePlayPolicy(profileId, draft);
      setSaved(next);
      setDraft(next);
      onSaved?.(next);
    } finally {
      setSaving(false);
    }
  };

  const toggleRow = (label: string, caption: string, value: boolean, onToggle: () => void) => (
    <View style={{ marginTop: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ flex: 1 }}>
          <Text style={hudLabelText}>{label}</Text>
          <Text style={[captionText, { marginTop: 2 }]}>{caption}</Text>
        </View>
        <View style={{ width: 84 }}>
          <HudButton label={value ? 'ON' : 'OFF'} variant={value ? 'verify' : 'secondary'} onPress={onToggle} disabled={saving} />
        </View>
      </View>
    </View>
  );

  const timeRow = (label: string, key: 'startMin' | 'endMin') => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 8 }}>
      <Text style={[hudLabelText, { width: 52 }]}>{label}</Text>
      <View style={{ width: 52 }}>
        <HudButton label="−" variant="secondary" onPress={() => shift(key, -STEP)} disabled={saving} />
      </View>
      <Text style={[hudValueText, { color: theme.goldText, flex: 1, textAlign: 'center' }]}>
        {formatMinuteOfDay(draft[key])}
      </Text>
      <View style={{ width: 52 }}>
        <HudButton label="+" variant="secondary" onPress={() => shift(key, STEP)} disabled={saving} />
      </View>
    </View>
  );

  return (
    <PixelSlot>
      <Text style={hudLabelText}>
        {childNickname ? `GAME LOCK · ${childNickname.toUpperCase()}` : 'GAME LOCK'}
      </Text>
      <Text style={[captionText, { marginTop: 4 }]}>
        Locks game apps on your child&apos;s Android phone when the earned time is used up, outside the play hours, or
        before check-in. Needs the latest Android app.
      </Text>

      {toggleRow('GAME LOCK', 'Block game apps when not allowed', draft.lockEnabled, () =>
        setDraft((d) => ({ ...d, lockEnabled: !d.lockEnabled })),
      )}

      {draft.lockEnabled ? (
        <>
          {toggleRow('PLAY HOURS', 'Games only open inside this window (night = check-out)', draft.windowEnabled, () =>
            setDraft((d) => ({ ...d, windowEnabled: !d.windowEnabled })),
          )}
          {draft.windowEnabled ? (
            <>
              {timeRow('FROM', 'startMin')}
              {timeRow('UNTIL', 'endMin')}
            </>
          ) : null}
          {toggleRow('CHECK-IN FIRST', 'Games stay locked until the daily check-in is done', draft.requireCheckIn, () =>
            setDraft((d) => ({ ...d, requireCheckIn: !d.requireCheckIn })),
          )}
        </>
      ) : null}

      <View style={{ marginTop: 12 }}>
        <HudButton
          label={saving ? 'Saving…' : 'Save'}
          variant="verify"
          onPress={() => void handleSave()}
          disabled={saving || !changed}
        />
      </View>
    </PixelSlot>
  );
}
