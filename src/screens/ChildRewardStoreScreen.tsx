import React, { useCallback, useEffect, useState } from 'react';
import { Alert, ScrollView, Text, View } from 'react-native';
import { usePixelStyles, PixelButton,
  PixelCard,
  PixelSlot,
  bodyText,
  captionText,
  hudLabelText,
  hudTitleText,
  hudValueText,
} from '../components/PixelCard';
import { PixelCoin } from '../components/PixelCoin';
import { PixelDarkTheme } from '../theme/pixelDarkTheme';
  PixelIcon,
  PixelSlot } from '../components/PixelCard';
import { useAppTheme } from '../theme/ThemeContext';
import { RewardRule } from '../types/database';
import { loadAppData, spendCoins } from '../services/storageService';


export function ChildRewardStoreScreen() {
  const theme = useAppTheme();
  const { hudTitleText, hudValueText, captionText } = usePixelStyles();
  const [coins, setCoins] = useState(0);
  const [rewards, setRewards] = useState<RewardRule[]>([]);

  const refresh = useCallback(async () => {
    const data = await loadAppData();
    setCoins(data.profile.coins);
    setRewards(data.rewards.filter((r) => r.is_active));
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const redeem = async (rule: RewardRule) => {
    if (coins < rule.cost_coins) {
      Alert.alert('NOT ENOUGH COINS', `You need ${rule.cost_coins - coins} more coins. Defeat more quests first!`);
      return;
    }
    Alert.alert(
      'REDEEM REWARD?',
      `Spend ${rule.cost_coins} coins on "${rule.title}"?`,
      [
        { text: 'CANCEL', style: 'cancel' },
        {
          text: 'REDEEM',
          onPress: async () => {
            await spendCoins(rule.cost_coins);
            await refresh();
            Alert.alert('🎉 REWARD REDEEMED!', `"${rule.title}" is yours! Show this to your parents to claim it.`);
          },
        },
      ],
    );
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: theme.colors.canvas }} contentContainerStyle={{ padding: theme.spacing.md }}>
      <PixelCard title="COIN PURSE" badge={`${coins} COINS`} badgeColor={theme.colors.gold}>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: theme.spacing.xs }}>
          <PixelCoin size={24} style={{ marginRight: theme.spacing.sm }} />
          <Text style={[hudValueText, { color: theme.colors.gold }]}>{coins} COINS</Text>
        </View>
      <PixelCard icon="coins" title="COIN PURSE" badge={`${coins} COINS`} badgeColor={theme.colors.gold}>
        <Text style={[captionText, { color: theme.colors.textSecondary }]}>
          Earn coins by completing homework quests and clearing NPC stages, then trade them for rewards here.
        </Text>
      </PixelCard>

      <PixelCard icon="present" title="REWARD STORE" badge={`${rewards.length} ITEMS`} badgeColor={theme.colors.emerald}>
        {rewards.length === 0 ? (
          <Text style={captionText}>No rewards stocked yet — ask your parents to add some!</Text>
        ) : (
          rewards.map((rule) => {
            const affordable = coins >= rule.cost_coins;
            return (
              <PixelSlot key={rule.id}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={[hudTitleText, { flex: 1, fontSize: theme.typography.body }]}>
                    {rule.reward_type === 'playtime' ? '⏱ ' : '🎁 '}
                    {rule.title}
                  </Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center', marginLeft: theme.spacing.sm }}>
                    <Text style={[hudValueText, { color: theme.colors.gold, marginRight: 5 }]}>
                      {rule.cost_coins}
                    </Text>
                    <PixelCoin size={16} />
                  <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
                    <PixelIcon name={rule.reward_type === 'playtime' ? 'timer' : 'present'} size={14} style={{ marginRight: theme.spacing.xs }} />
                    <Text style={[hudTitleText, { flex: 1, fontSize: theme.typography.body }]} numberOfLines={2}>
                      {rule.title}
                    </Text>
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', marginLeft: theme.spacing.sm }}>
                    <PixelIcon name="coins" size={12} style={{ marginRight: 4 }} />
                    <Text style={[hudValueText, { color: theme.colors.gold }]}>
                      {rule.cost_coins}
                    </Text>
                  </View>
                </View>
                <Text style={[captionText, { marginTop: 2, color: theme.colors.textSecondary }]}>
                  {rule.reward_type === 'playtime' && rule.playtime_mins
                    ? `Unlocks +${rule.playtime_mins} game minutes`
                    : 'Real-world reward from parents'}
                </Text>
                <PixelButton
                  label={affordable ? 'REDEEM' : `NEED ${rule.cost_coins - coins} MORE`}
                  onPress={() => redeem(rule)}
                  color={affordable ? theme.colors.gold : theme.colors.slotSurface}
                  textStyle={{ color: affordable ? theme.colors.onAccent : theme.colors.textMuted }}
                  disabled={!affordable}
                  style={{ marginTop: theme.spacing.xs, marginBottom: 0 }}
                />
              </PixelSlot>
            );
          })
        )}
      </PixelCard>
    </ScrollView>
  );
}
