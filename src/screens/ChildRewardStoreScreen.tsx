import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { HudButton } from '../components/hud';
import {
  PixelCard,
  PixelIcon,
  PixelSlot,
  usePixelStyles,
} from '../components/PixelCard';
import { PixelCoin } from '../components/PixelCoin';
import { PixelConfirmModal } from '../components/PixelConfirmModal';
import { useNotice } from '../components/PixelNoticeModal';
import { useAppTheme } from '../theme/ThemeContext';
import { readableInk } from '../theme/hudTheme';
import { RewardRequest, RewardRule, RewardType } from '../types/database';
import { loadAppData, redeemReward, submitRewardRequest, subscribeAppData } from '../services/storageService';


export function ChildRewardStoreScreen() {
  const theme = useAppTheme();
  const { hudTitleText, hudValueText, hudLabelText, bodyText, captionText } = usePixelStyles();
  const [coins, setCoins] = useState(0);
  const [rewards, setRewards] = useState<RewardRule[]>([]);
  const [requests, setRequests] = useState<RewardRequest[]>([]);

  const [reqTitle, setReqTitle] = useState('');
  const [reqCost, setReqCost] = useState('');
  const [reqType, setReqType] = useState<RewardType>('real_world');
  const [reqMins, setReqMins] = useState('');

  const refresh = useCallback(async () => {
    const data = await loadAppData();
    setCoins(data.profile.coins);
    setRewards(data.rewards.filter((r) => r.is_active));
    setRequests(data.rewardRequests ?? []);
  }, []);

  useEffect(() => {
    void Promise.resolve().then(refresh);
    return subscribeAppData(() => {
      void refresh();
    });
  }, [refresh]);

  // In-app confirm + notices: react-native-web's Alert.alert is a no-op, so
  // redeeming was impossible on web.
  const { notice, noticeElement } = useNotice();
  const [pendingRedeem, setPendingRedeem] = useState<RewardRule | null>(null);

  const redeem = (rule: RewardRule) => {
    if (coins < rule.cost_coins) {
      notice('NOT ENOUGH COINS', `You need ${rule.cost_coins - coins} more coins. Defeat more quests first!`, 'error');
      return;
    }
    setPendingRedeem(rule);
  };

  const confirmRedeem = async () => {
    const rule = pendingRedeem;
    setPendingRedeem(null);
    if (!rule) return;
    const result = await redeemReward(rule);
    if (!result.ok) {
      notice('NOT ENOUGH COINS', result.error, 'error');
      return;
    }
    await refresh();
    const minsNote = rule.reward_type === 'playtime' && rule.playtime_mins ? `\n\n+${rule.playtime_mins} game minutes unlocked!` : '';
    notice('REWARD REDEEMED!', `"${rule.title}" is yours! Show this to your parents to claim it.${minsNote}`, 'success');
  };

  const handleSubmitRequest = async () => {
    const title = reqTitle.trim();
    const cost = parseInt(reqCost, 10);
    const mins = parseInt(reqMins, 10);
    if (!title) {
      notice('MISSING NAME', 'Write what reward you want first!', 'error');
      return;
    }
    if (Number.isNaN(cost) || cost <= 0) {
      notice('INVALID COINS', 'Enter a suggested coin cost greater than 0.', 'error');
      return;
    }
    if (reqType === 'playtime' && (Number.isNaN(mins) || mins <= 0)) {
      notice('INVALID MINUTES', 'Enter how many game minutes you are requesting.', 'error');
      return;
    }
    await submitRewardRequest({
      title,
      cost_coins: cost,
      reward_type: reqType,
      playtime_mins: reqType === 'playtime' ? mins : null,
    });
    setReqTitle('');
    setReqCost('');
    setReqMins('');
    await refresh();
    notice('REQUEST SENT!', `"${title}" was sent to your parents for approval.`, 'success');
  };

  const inputStyle = {
    backgroundColor: theme.canvas,
    borderWidth: 2,
    borderColor: theme.outline,
    color: theme.textPrimary,
    paddingHorizontal: theme.spacing.sm,
    paddingVertical: theme.spacing.xs,
    marginBottom: theme.spacing.xs,
  } as const;

  return (
    <ScrollView style={{ flex: 1, backgroundColor: 'transparent' }} contentContainerStyle={{ padding: theme.spacing.md, paddingBottom: 96 }}>
      <PixelCard icon="coins" title="COIN PURSE" badge={`${coins} COINS`} badgeColor={theme.gold}>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: theme.spacing.xs }}>
          <PixelCoin size={24} style={{ marginRight: theme.spacing.sm }} />
          <Text style={[hudValueText, { color: theme.goldText }]}>{coins} COINS</Text>
        </View>
        <Text style={[captionText, { color: theme.textSecondary }]}>
          Earn coins by completing homework quests and clearing NPC stages, then trade them for rewards here.
        </Text>
      </PixelCard>

      <PixelCard icon="present" title="REWARD STORE" badge={`${rewards.length} ITEMS`} badgeColor={theme.emerald}>
        {rewards.length === 0 ? (
          <Text style={captionText}>No rewards stocked yet — ask your parents to add some!</Text>
        ) : (
          rewards.map((rule) => {
            const affordable = coins >= rule.cost_coins;
            return (
              <PixelSlot key={rule.id}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
                    <PixelIcon name={rule.reward_type === 'playtime' ? 'timer' : 'present'} size={14} style={{ marginRight: theme.spacing.xs }} />
                    <Text style={[hudTitleText, { flex: 1, fontSize: theme.typography.body }]} numberOfLines={2}>
                      {rule.title}
                    </Text>
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', marginLeft: theme.spacing.sm }}>
                    <Text style={[hudValueText, { color: theme.goldText, marginRight: 5 }]}>
                      {rule.cost_coins}
                    </Text>
                    <PixelCoin size={16} />
                  </View>
                </View>
                <Text style={[captionText, { marginTop: 2, color: theme.textSecondary }]}>
                  {rule.reward_type === 'playtime' && rule.playtime_mins
                    ? `Unlocks +${rule.playtime_mins} game minutes`
                    : 'Real-world reward from parents'}
                </Text>
                <HudButton
                  label={affordable ? 'REDEEM' : `NEED ${rule.cost_coins - coins} MORE`}
                  onPress={() => redeem(rule)}
                  variant={affordable ? 'verify' : 'secondary'}
                  disabled={!affordable}
                  style={{ marginTop: theme.spacing.xs }}
                />
              </PixelSlot>
            );
          })
        )}
      </PixelCard>

      <PixelCard
        icon="present"
        title="CUSTOMISE MY REWARD"
        badge={`${requests.filter((r) => r.status === 'pending').length} PENDING`}
        badgeColor={theme.gold}
      >
        <Text style={[captionText, { color: theme.textSecondary, marginBottom: theme.spacing.xs }]}>
          Want a special reward? Customise one and ask your parents to approve it!
        </Text>
        <Text style={[hudLabelText, { color: theme.textMuted, marginBottom: 4 }]}>REWARD NAME</Text>
        <TextInput
          value={reqTitle}
          onChangeText={setReqTitle}
          placeholder="e.g. Pizza night or 30m Roblox"
          placeholderTextColor={theme.textMuted}
          style={[bodyText, inputStyle]}
        />
        <Text style={[hudLabelText, { color: theme.textMuted, marginBottom: 4 }]}>REWARD TYPE</Text>
        <View style={{ flexDirection: 'row', marginBottom: theme.spacing.xs }}>
          {([
            { id: 'real_world', label: 'REAL-WORLD' },
            { id: 'playtime', label: 'GAME TIME' },
          ] as const).map((opt, idx) => {
            const active = reqType === opt.id;
            return (
              <Pressable
                key={opt.id}
                onPress={() => setReqType(opt.id)}
                style={{
                  flex: 1,
                  marginRight: idx === 0 ? theme.spacing.xs : 0,
                  paddingVertical: theme.spacing.xs,
                  alignItems: 'center',
                  backgroundColor: active ? theme.gold : theme.canvas,
                  borderWidth: 2,
                  borderColor: active ? theme.gold : theme.outline,
                }}
              >
                <Text style={[hudLabelText, { color: active ? theme.canvas : theme.textPrimary }]}>
                  {opt.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
        <View style={{ flexDirection: 'row' }}>
          <View style={{ flex: 1, marginRight: reqType === 'playtime' ? theme.spacing.xs : 0 }}>
            <Text style={[hudLabelText, { color: theme.textMuted, marginBottom: 4 }]}>SUGGESTED COINS</Text>
            <TextInput
              value={reqCost}
              onChangeText={setReqCost}
              placeholder="40"
              placeholderTextColor={theme.textMuted}
              keyboardType="number-pad"
              style={[bodyText, inputStyle]}
            />
          </View>
          {reqType === 'playtime' ? (
            <View style={{ flex: 1 }}>
              <Text style={[hudLabelText, { color: theme.textMuted, marginBottom: 4 }]}>GAME MINS</Text>
              <TextInput
                value={reqMins}
                onChangeText={setReqMins}
                placeholder="30"
                placeholderTextColor={theme.textMuted}
                keyboardType="number-pad"
                style={[bodyText, inputStyle]}
              />
            </View>
          ) : null}
        </View>
        <HudButton
          label="REQUEST APPROVAL"
          onPress={() => void handleSubmitRequest()}
          variant="verify"
          style={{ marginTop: theme.spacing.xs }}
        />

        {requests.length > 0 ? (
          <View style={{ marginTop: theme.spacing.md }}>
            <Text style={[hudLabelText, { color: theme.textMuted, marginBottom: theme.spacing.xs }]}>
              MY REQUESTS ({requests.length})
            </Text>
            {requests.slice(0, 8).map((req) => {
              const statusColor =
                req.status === 'approved'
                  ? theme.emerald
                  : req.status === 'rejected'
                    ? theme.danger
                    : theme.gold;
              return (
                <PixelSlot key={req.id}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Text style={[hudTitleText, { flex: 1, fontSize: theme.typography.body }]} numberOfLines={2}>
                      {req.title}
                    </Text>
                    <View
                      style={{
                        backgroundColor: statusColor,
                        paddingHorizontal: 6,
                        paddingVertical: 2,
                        marginLeft: theme.spacing.xs,
                      }}
                    >
                      <Text style={[hudLabelText, { color: readableInk(statusColor), fontSize: 10 }]}>
                        {req.status.toUpperCase()}
                      </Text>
                    </View>
                  </View>
                  <Text style={[captionText, { color: theme.textSecondary, marginTop: 2 }]}>
                    {req.cost_coins} coins
                    {req.reward_type === 'playtime' && req.playtime_mins ? ` · +${req.playtime_mins} game mins` : ' · Real-world reward'}
                  </Text>
                </PixelSlot>
              );
            })}
          </View>
        ) : null}
      </PixelCard>

      <PixelConfirmModal
        visible={pendingRedeem !== null}
        title="REDEEM REWARD?"
        message={pendingRedeem ? `Spend ${pendingRedeem.cost_coins} coins on "${pendingRedeem.title}"?` : ''}
        confirmLabel="REDEEM"
        cancelLabel="CANCEL"
        onConfirm={() => void confirmRedeem()}
        onCancel={() => setPendingRedeem(null)}
      />
      {noticeElement}
    </ScrollView>
  );
}
