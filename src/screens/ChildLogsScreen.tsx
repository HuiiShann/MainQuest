import React, { useCallback, useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { usePixelStyles, PixelButton,
  PixelCard,
  PixelSlot,
  captionText,
  hudLabelText,
  hudTitleText,
} from '../components/PixelCard';
import { PixelCoin } from '../components/PixelCoin';
import { PixelDarkTheme } from '../theme/pixelDarkTheme';
  PixelIcon,
  PixelSlot } from '../components/PixelCard';
import { useAppTheme } from '../theme/ThemeContext';
import { NpcChapter, Quest } from '../types/database';
import { loadAppData } from '../services/storageService';


function formatDate(iso: string): string {
  if (!iso) return '—';
  return iso.slice(0, 10);
}

export function ChildLogsScreen({ onGoToQuests }: { onGoToQuests: () => void }) {
  const theme = useAppTheme();
  const { hudTitleText, hudLabelText, captionText } = usePixelStyles();
  const [quests, setQuests] = useState<Quest[]>([]);
  const [chapters, setChapters] = useState<NpcChapter[]>([]);

  const refresh = useCallback(async () => {
    const data = await loadAppData();
    setQuests(data.quests);
    setChapters(data.chapters);
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const verified = quests.filter((q) => q.status === 'verified');
  const rejected = quests.filter((q) => q.status === 'rejected');
  const cleared = chapters.filter((c) => c.cleared);
  const totalCoinsEarned =
    verified.reduce((sum, q) => sum + q.xp_coins, 0) + cleared.reduce((sum, c) => sum + c.reward_coins, 0);

  return (
    <ScrollView style={{ flex: 1, backgroundColor: theme.colors.canvas }} contentContainerStyle={{ padding: theme.spacing.md }}>
      <PixelCard title="📜 ADVENTURE LOG" badge={`${verified.length} QUESTS DONE`} badgeColor={theme.colors.emerald}>
        <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', marginBottom: theme.spacing.sm }}>
          <Text style={[captionText, { color: theme.colors.textSecondary, marginRight: 5 }]}>Total earned all-time:</Text>
          <PixelCoin size={13} style={{ marginRight: 4 }} />
          <Text style={[captionText, { color: theme.colors.gold }]}>
            {totalCoinsEarned} coins · {cleared.length} NPC stages cleared
      <PixelCard icon="old_script" title="ADVENTURE LOG" badge={`${verified.length} QUESTS DONE`} badgeColor={theme.colors.emerald}>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: theme.spacing.sm }}>
          <PixelIcon name="coins" size={12} style={{ marginRight: 4 }} />
          <Text style={[captionText, { color: theme.colors.textSecondary }]}>
            Total earned all-time: {totalCoinsEarned} coins · {cleared.length} NPC stages cleared
          </Text>
        </View>
        {verified.length === 0 ? (
          <PixelSlot>
            <Text style={captionText}>No completed quests yet — your legend starts on the Dashboard!</Text>
            <PixelButton icon="check" label="GO TO QUESTS" onPress={onGoToQuests} color={theme.colors.enchanted} style={{ marginTop: theme.spacing.xs, marginBottom: 0 }} />
          </PixelSlot>
        ) : (
          verified.map((q) => (
            <PixelSlot key={q.id}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
                  <PixelIcon name="check" size={14} style={{ marginRight: theme.spacing.xs }} />
                  <Text style={[hudTitleText, { flex: 1, fontSize: theme.typography.body }]} numberOfLines={1}>
                    {q.title}
                  </Text>
                </View>
                <Text style={[hudLabelText, { color: theme.colors.textMuted, marginLeft: theme.spacing.sm }]}>
                  {formatDate(q.created_at)}
                </Text>
              </View>
              <Text style={[captionText, { color: theme.colors.gold }]}>+{q.xp_coins} coins · +{q.reward_mins} mins</Text>
              {q.ai_feedback ? (
                <Text style={[captionText, { color: theme.colors.textSecondary }]} numberOfLines={2}>
                  {q.ai_feedback}
                </Text>
              ) : null}
            </PixelSlot>
          ))
        )}
      </PixelCard>

      {rejected.length > 0 ? (
        <PixelCard icon="cross" title="FAILED QUESTS" badge={`${rejected.length}`} badgeColor={theme.colors.redstone}>
          {rejected.map((q) => (
            <PixelSlot key={q.id}>
              <Text style={[{ fontSize: theme.typography.body }]} numberOfLines={1}>
                {q.title}
              </Text>
              {q.ai_feedback ? (
                <Text style={[captionText, { color: theme.colors.textSecondary }]} numberOfLines={2}>
                  {q.ai_feedback}
                </Text>
              ) : null}
            </PixelSlot>
          ))}
        </PixelCard>
      ) : null}

      {cleared.length > 0 ? (
        <PixelCard icon="pixel_monster" title="CLEARED NPC STAGES" badge={`${cleared.length} CLEARED`} badgeColor={theme.colors.gold}>
          {cleared.map((c) => (
            <PixelSlot key={c.id}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
                  <PixelIcon name="pixel_monster" size={14} style={{ marginRight: theme.spacing.xs }} />
                  <Text style={[hudTitleText, { flex: 1, fontSize: theme.typography.body }]} numberOfLines={1}>
                    {c.chapter_title}
                  </Text>
                </View>
                <Text style={[hudLabelText, { color: theme.colors.textMuted, marginLeft: theme.spacing.sm }]}>
                  {formatDate(c.created_at)}
                </Text>
              </View>
              <Text style={[captionText, { color: theme.colors.gold }]}>
                Boss {c.npc_name} defeated · +{c.reward_coins} coins
              </Text>
            </PixelSlot>
          ))}
        </PixelCard>
      ) : null}
    </ScrollView>
  );
}
