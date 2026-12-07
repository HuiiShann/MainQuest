import React, { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, Text, TextInput, View } from 'react-native';
import { HudButton } from '../../components/hud';
import { readableInk } from '../../theme/hudTheme';
import { PixelCoin } from '../../components/PixelCoin';
import { PixelButton, PixelCard, PixelIcon, PixelSlot } from '../../components/PixelCard';
import { RewardRule } from '../../types/database';
import { ParentDashboardCtx, slotInputStyle } from './useParentDashboard';
import { EmptyState } from '../../components/EmptyState';

export function RewardsSection({ ctx }: { ctx: ParentDashboardCtx }) {
  const { theme, hudTitleText, hudLabelText, hudValueText, bodyText, captionText, rewards, rewardRequests, redemptions, ruleTitle, setRuleTitle, ruleCost, setRuleCost, ruleMins, setRuleMins, addRule, editRuleCoins, removeRule, handleRewardRequest, notice } = ctx;
  const [coinDrafts, setCoinDrafts] = useState<Record<string, string>>({});
  const [managingRule, setManagingRule] = useState<RewardRule | null>(null);
  const [manageCoins, setManageCoins] = useState('');
  const [confirmingRemove, setConfirmingRemove] = useState(false);
  const pendingCount = rewardRequests.filter((r) => r.status === 'pending').length;
  const orderedRequests = [...rewardRequests].sort((a, b) => {
    if (a.status === 'pending' && b.status !== 'pending') return -1;
    if (a.status !== 'pending' && b.status === 'pending') return 1;
    return b.created_at.localeCompare(a.created_at);
  });
  return (
    <>
        <PixelCard
          icon="present"
          title="REWARD REQUESTS FROM CHILD"
          badge={`${pendingCount} PENDING`}
          badgeColor={pendingCount > 0 ? theme.gold : theme.textMuted}
        >
          <Text style={[captionText, { color: theme.textMuted, marginBottom: theme.spacing.sm }]}>
            Your child suggested these rewards. Approve one to add it to the Reward Shop below.
          </Text>
          {orderedRequests.length === 0 ? (
            <EmptyState icon="present" text="No reward requests from your child yet." />
          ) : (
            orderedRequests.slice(0, 10).map((req) => {
              const statusColor =
                req.status === 'approved'
                  ? theme.success
                  : req.status === 'rejected'
                    ? theme.danger
                    : theme.gold;
              return (
                <PixelSlot key={req.id}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
                      <PixelIcon
                        name={req.reward_type === 'playtime' ? 'timer' : 'present'}
                        size={14}
                        style={{ marginRight: theme.spacing.xs }}
                      />
                      <Text style={[bodyText, { flex: 1, color: theme.textPrimary }]} numberOfLines={2}>
                        {req.title}
                      </Text>
                    </View>
                    <View style={{ flexDirection: 'row', alignItems: 'center', marginLeft: theme.spacing.sm }}>
                      <Text style={[hudValueText, { fontSize: 14, marginRight: 4 }]}>{req.cost_coins}</Text>
                      <PixelCoin size={14} />
                    </View>
                  </View>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 }}>
                    <Text style={captionText}>
                      {req.reward_type === 'playtime' && req.playtime_mins
                        ? `Unlocks +${req.playtime_mins} game minutes`
                        : 'Real-world reward'}
                    </Text>
                    <View style={{ backgroundColor: statusColor, paddingHorizontal: 6, paddingVertical: 2 }}>
                      <Text style={[hudLabelText, { color: readableInk(statusColor), fontSize: 11 }]}>
                        {req.status === 'approved' ? 'ADDED TO SHOP' : req.status.toUpperCase()}
                      </Text>
                    </View>
                  </View>
                  {req.status === 'pending' ? (
                    <View style={{ marginTop: theme.spacing.xs }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: theme.spacing.xs }}>
                        <Text style={[hudLabelText, { color: theme.textMuted, marginRight: theme.spacing.xs }]}>
                          APPROVE AT (COINS):
                        </Text>
                        <TextInput
                          value={coinDrafts[req.id] ?? String(req.cost_coins)}
                          onChangeText={(v) =>
                            setCoinDrafts((prev) => ({ ...prev, [req.id]: v.replace(/\D/g, '') }))
                          }
                          keyboardType="number-pad"
                          style={[
                            bodyText,
                            slotInputStyle(theme),
                            { width: 84, paddingVertical: 4, textAlign: 'center' },
                          ]}
                        />
                      </View>
                      <View style={{ flexDirection: 'row' }}>
                        <HudButton
                          label="Approve"
                          onPress={() => {
                            const raw = coinDrafts[req.id] ?? String(req.cost_coins);
                            const parsed = parseInt(raw, 10);
                            if (Number.isNaN(parsed) || parsed <= 0) {
                              notice('INVALID COINS', 'Enter a positive coin price before approving.', 'error');
                              return;
                            }
                            void handleRewardRequest(req.id, 'approved', parsed);
                          }}
                          variant="verify"
                          style={{ flex: 1, marginRight: theme.spacing.xs }}
                        />
                        <HudButton
                          label="Reject"
                          onPress={() => void handleRewardRequest(req.id, 'rejected')}
                          variant="danger"
                          style={{ flex: 1 }}
                        />
                      </View>
                    </View>
                  ) : null}
                </PixelSlot>
              );
            })
          )}
        </PixelCard>
        <PixelCard icon="present" title="REWARD SHOP" badge={`${rewards.length} ACTIVE`} badgeColor={theme.gold}>
          <Text style={[captionText, { color: theme.textMuted, marginBottom: theme.spacing.sm }]}>
            Your child can buy these with coins as many times as they can afford, until you remove one. Each purchase appears in Recent redemptions.
          </Text>
          {rewards.map((rule) => (
            <PixelSlot key={rule.id}>
              <View
                style={{
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    flex: 1,
                  }}
                >
                  <PixelIcon
                    name={rule.reward_type === 'playtime' ? 'timer' : 'present'}
                    size={14}
                    style={{ marginRight: theme.spacing.xs }}
                  />
                  <Text style={[bodyText, { flex: 1, color: theme.textPrimary }]} numberOfLines={2}>
                    {rule.title}
                  </Text>
                </View>
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    marginLeft: theme.spacing.sm,
                  }}
                >
                  <Text style={[hudValueText, { fontSize: 14, marginRight: 4 }]}>{rule.cost_coins}</Text>
                  <PixelCoin size={14} />
                </View>
              </View>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 }}>
                {rule.reward_type === 'playtime' && rule.playtime_mins ? (
                  <Text style={captionText}>Unlocks +{rule.playtime_mins} game minutes</Text>
                ) : (
                  <Text style={captionText}>Real-world reward</Text>
                )}
                <Pressable
                  onPress={() => {
                    setManagingRule(rule);
                    setManageCoins(String(rule.cost_coins));
                    setConfirmingRemove(false);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`Edit or remove ${rule.title}`}
                  style={{
                    backgroundColor: theme.primary,
                    paddingHorizontal: 8,
                    paddingVertical: 3,
                    borderWidth: 1,
                    borderColor: theme.primaryEdge,
                  }}
                >
                  <Text style={[hudLabelText, { color: readableInk(theme.primary), fontSize: 11 }]}>
                    EDIT / REMOVE
                  </Text>
                </Pressable>
              </View>
            </PixelSlot>
          ))}
        </PixelCard>
        <PixelCard icon="present" title="ADD A REWARD" badge="NEW" badgeColor={theme.gold}>
          <Text style={[captionText, { color: theme.textMuted, marginBottom: theme.spacing.xs }]}>REWARD NAME</Text>
          <TextInput
            value={ruleTitle}
            onChangeText={setRuleTitle}
            placeholder="Ice cream trip"
            placeholderTextColor={theme.textMuted}
            style={[bodyText, slotInputStyle(theme)]}
          />
          <Text
            style={[
              captionText,
              {
                color: theme.textMuted,
                marginTop: theme.spacing.xs,
                marginBottom: theme.spacing.xs,
              },
            ]}
          >
            COST (COINS)
          </Text>
          <TextInput
            value={ruleCost}
            onChangeText={setRuleCost}
            placeholder="40"
            placeholderTextColor={theme.textMuted}
            keyboardType="number-pad"
            style={[bodyText, slotInputStyle(theme)]}
          />
          <Text
            style={[
              captionText,
              {
                color: theme.textMuted,
                marginTop: theme.spacing.xs,
                marginBottom: theme.spacing.xs,
              },
            ]}
          >
            BONUS GAME MINUTES (OPTIONAL)
          </Text>
          <TextInput
            value={ruleMins}
            onChangeText={setRuleMins}
            placeholder="30"
            placeholderTextColor={theme.textMuted}
            keyboardType="number-pad"
            style={[bodyText, slotInputStyle(theme)]}
          />
          <PixelButton icon="present" label="Add to reward shop" onPress={addRule} color={theme.gold} style={{ marginBottom: 0 }} />
        </PixelCard>
        <PixelCard icon="coins" title="RECENT REDEMPTIONS" badge={`${redemptions.length} TOTAL`} badgeColor={theme.enchanted}>
          {redemptions.length === 0 ? (
            <EmptyState icon="coins" text="No rewards redeemed yet." />
          ) : (
            redemptions.slice(0, 10).map((r) => (
              <PixelSlot key={r.id}>
                <View
                  style={{
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                  }}
                >
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      flex: 1,
                    }}
                  >
                    <PixelIcon
                      name={r.reward_type === 'playtime' ? 'timer' : 'present'}
                      size={14}
                      style={{ marginRight: theme.spacing.xs }}
                    />
                    <Text style={[bodyText, { flex: 1, color: theme.textPrimary }]} numberOfLines={2}>
                      {r.title}
                    </Text>
                  </View>
                  <Text
                    style={[
                      hudLabelText,
                      {
                        color: theme.textMuted,
                        marginLeft: theme.spacing.sm,
                      },
                    ]}
                  >
                    {r.created_at.slice(0, 10)}
                  </Text>
                </View>
                <Text style={[captionText, { color: theme.goldText, marginTop: 2 }]}>
                  -{r.cost_coins} coins
                  {r.reward_type === 'playtime' && r.playtime_mins ? ` · +${r.playtime_mins} game mins` : ''}
                </Text>
              </PixelSlot>
            ))
          )}
        </PixelCard>

        {/* Manage rule modal: edit coin cost or confirm removal inside the same Modal */}
        <Modal
          visible={managingRule !== null}
          transparent
          animationType="fade"
          onRequestClose={() => {
            setConfirmingRemove(false);
            setManagingRule(null);
          }}
        >
          <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1, backgroundColor: theme.overlayScrim, justifyContent: 'center', padding: theme.spacing.lg }}>
            <PixelCard title={confirmingRemove ? 'REMOVE REWARD?' : 'MANAGE REWARD RULE'} style={{ marginBottom: 0 }}>
              {managingRule ? (
                confirmingRemove ? (
                  <>
                    <Text style={[bodyText, { color: theme.textPrimary, marginBottom: theme.spacing.md }]}>
                      Remove &quot;{managingRule.title}&quot; from the Reward Store?
                    </Text>
                    <HudButton
                      label="Confirm remove"
                      variant="danger"
                      onPress={() => {
                        const target = managingRule;
                        setConfirmingRemove(false);
                        setManagingRule(null);
                        void removeRule(target.id, target.title);
                      }}
                      style={{ marginBottom: theme.spacing.xs }}
                    />
                    <HudButton
                      label="Cancel"
                      variant="secondary"
                      onPress={() => setConfirmingRemove(false)}
                    />
                  </>
                ) : (
                  <>
                    <Text style={[hudTitleText, { fontSize: theme.typography.body, marginBottom: theme.spacing.xs }]}>
                      {managingRule.title}
                    </Text>
                    <Text style={[hudLabelText, { color: theme.textMuted, marginBottom: 4 }]}>
                      COIN COST
                    </Text>
                    <TextInput
                      value={manageCoins}
                      onChangeText={(v) => setManageCoins(v.replace(/\D/g, ''))}
                      keyboardType="number-pad"
                      style={[bodyText, slotInputStyle(theme), { marginBottom: theme.spacing.sm }]}
                    />
                    <HudButton
                      label="Save coins"
                      variant="verify"
                      onPress={() => {
                        const parsed = parseInt(manageCoins, 10);
                        if (Number.isNaN(parsed) || parsed <= 0) {
                          notice('INVALID COINS', 'Enter a positive coin price.', 'error');
                          return;
                        }
                        const target = managingRule;
                        setConfirmingRemove(false);
                        setManagingRule(null);
                        void editRuleCoins(target.id, target.title, parsed);
                      }}
                      style={{ marginBottom: theme.spacing.xs }}
                    />
                    <HudButton
                      label="Remove rule"
                      variant="danger"
                      onPress={() => setConfirmingRemove(true)}
                      style={{ marginBottom: theme.spacing.xs }}
                    />
                    <HudButton
                      label="Cancel"
                      variant="secondary"
                      onPress={() => {
                        setConfirmingRemove(false);
                        setManagingRule(null);
                      }}
                    />
                  </>
                )
              ) : null}
            </PixelCard>
          </KeyboardAvoidingView>
        </Modal>
    </>
  );
}
