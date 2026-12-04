import React from 'react';
import { Text, TextInput, View } from 'react-native';
import { PixelCoin } from '../../components/PixelCoin';
import { PixelButton, PixelCard, PixelIcon, PixelSlot } from '../../components/PixelCard';
import { ParentDashboardCtx, slotInputStyle } from './useParentDashboard';

export function RewardsSection({ ctx }: { ctx: ParentDashboardCtx }) {
  const { theme, hudLabelText, hudValueText, bodyText, captionText, rewards, redemptions, ruleTitle, setRuleTitle, ruleCost, setRuleCost, ruleMins, setRuleMins, addRule } = ctx;
  return (
    <>
        <PixelCard icon="present" title="CUSTOM REWARD RULES" badge={`${rewards.length} ACTIVE`} badgeColor={theme.gold}>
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
              {rule.reward_type === 'playtime' && rule.playtime_mins ? (
                <Text style={captionText}>Unlocks +{rule.playtime_mins} game minutes</Text>
              ) : (
                <Text style={captionText}>Real-world reward</Text>
              )}
            </PixelSlot>
          ))}
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              marginTop: theme.spacing.sm,
              marginBottom: theme.spacing.xs,
            }}
          >
            <PixelIcon name="present" size={14} style={{ marginRight: theme.spacing.xs }} />
            <Text style={hudLabelText}>ADD NEW RULE</Text>
          </View>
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
          <PixelButton icon="present" label="ADD REWARD RULE" onPress={addRule} color={theme.gold} />
        </PixelCard>
        <PixelCard icon="coins" title="RECENT REDEMPTIONS" badge={`${redemptions.length} TOTAL`} badgeColor={theme.enchanted}>
          {redemptions.length === 0 ? (
            <Text style={captionText}>No rewards redeemed yet.</Text>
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
    </>
  );
}
