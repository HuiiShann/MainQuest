import React, { useCallback, useEffect, useState } from 'react';
import { Alert, ScrollView, Text, TextInput, View } from 'react-native';
import {
  PixelButton,
  PixelCard,
  PixelProgressBar,
  PixelSlot,
  bodyText,
  captionText,
  hudLabelText,
  hudTitleText,
  hudValueText,
} from '../components/PixelCard';
import { PixelDarkTheme } from '../theme/pixelDarkTheme';
import { ExpertArticle, Quest, RewardRule } from '../types/database';
import { addRewardRule, loadAppData } from '../services/storageService';
import { getTodayGameLogs, getTodayGameMinutes } from '../native/androidMonitor';

const theme = PixelDarkTheme;

export function ParentDashboardScreen({ dailyLimitMins }: { dailyLimitMins: number }) {
  const [quests, setQuests] = useState<Quest[]>([]);
  const [articles, setArticles] = useState<ExpertArticle[]>([]);
  const [rewards, setRewards] = useState<RewardRule[]>([]);
  const [coins, setCoins] = useState(0);
  const [gameMinutes, setGameMinutes] = useState(0);
  const [gameLogs, setGameLogs] = useState<{ app_name: string; minutes_used: number }[]>([]);
  const [ruleTitle, setRuleTitle] = useState('');
  const [ruleCost, setRuleCost] = useState('');
  const [ruleMins, setRuleMins] = useState('');

  const refresh = useCallback(async () => {
    const data = await loadAppData();
    setQuests(data.quests);
    setArticles(data.articles);
    setRewards(data.rewards.filter((r) => r.is_active));
    setCoins(data.profile.coins);
    setGameMinutes(await getTodayGameMinutes(dailyLimitMins));
    setGameLogs(await getTodayGameLogs(dailyLimitMins));
  }, [dailyLimitMins]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const overtime = gameMinutes > dailyLimitMins;
  const verified = quests.filter((q) => q.status === 'verified');
  const pending = quests.filter((q) => q.status === 'pending');
  const homeworkRate = quests.length ? verified.length / quests.length : 0;
  const disciplineScore = Math.max(0, Math.min(1, 1 - Math.max(0, gameMinutes - dailyLimitMins) / Math.max(dailyLimitMins, 1)));

  const addRule = async () => {
    const cost = parseInt(ruleCost, 10);
    if (!ruleTitle.trim() || Number.isNaN(cost) || cost <= 0) {
      Alert.alert('INVALID RULE', 'Enter a reward title and a positive coin cost.');
      return;
    }
    const mins = parseInt(ruleMins, 10);
    await addRewardRule({
      title: ruleTitle.trim(),
      cost_coins: cost,
      reward_type: Number.isNaN(mins) || mins <= 0 ? 'real_world' : 'playtime',
      playtime_mins: Number.isNaN(mins) || mins <= 0 ? null : mins,
      is_active: true,
    });
    setRuleTitle('');
    setRuleCost('');
    setRuleMins('');
    await refresh();
    Alert.alert('RULE ADDED', 'New custom reward rule is now active.');
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: theme.colors.canvas }} contentContainerStyle={{ padding: theme.spacing.md }}>
      {/* Today's monitor */}
      <PixelCard title="TODAY'S MONITOR" badge={overtime ? 'OVERTIME ALERT 🚨' : 'WITHIN LIMITS'} badgeColor={overtime ? theme.colors.redstone : theme.colors.emerald}>
        <PixelSlot>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <View>
              <Text style={hudLabelText}>TRACKED GAMING TODAY</Text>
              <Text style={[hudValueText, { color: overtime ? theme.colors.redstone : theme.colors.diamond }]}>{gameMinutes} min</Text>
            </View>
            <View>
              <Text style={hudLabelText}>EARNED ALLOWANCE</Text>
              <Text style={[hudValueText, { color: theme.colors.gold }]}>{dailyLimitMins} min</Text>
            </View>
          </View>
          <PixelProgressBar value={Math.min(gameMinutes, dailyLimitMins)} max={dailyLimitMins} color={overtime ? theme.colors.redstone : theme.colors.diamond} />
          <PixelProgressBar value={Math.max(0, gameMinutes - dailyLimitMins)} max={dailyLimitMins} color={theme.colors.redstone} />
          <Text style={captionText}>Second bar shows overtime beyond the daily limit.</Text>
        </PixelSlot>
        {gameLogs.map((log) => (
          <PixelSlot key={log.app_name}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={bodyText}>🎮 {log.app_name}</Text>
              <Text style={[bodyText, { color: theme.colors.gold }]}>{log.minutes_used}m</Text>
            </View>
          </PixelSlot>
        ))}
        <PixelSlot>
          <Text style={hudLabelText}>UNFINISHED HOMEWORK ({pending.length})</Text>
          {pending.length === 0 ? (
            <Text style={captionText}>All quests handled. Great day!</Text>
          ) : (
            pending.slice(0, 5).map((q) => (
              <Text key={q.id} style={[captionText, { color: theme.colors.gold }]}>
                ⬜ {q.title}
              </Text>
            ))
          )}
        </PixelSlot>
      </PixelCard>

      {/* Weekly & monthly summary */}
      <PixelCard title="WEEKLY & MONTHLY SUMMARY" badge="ANALYTICS" badgeColor={theme.colors.diamond}>
        <PixelSlot>
          <Text style={hudLabelText}>HOMEWORK COMPLETION RATE</Text>
          <Text style={[hudValueText, { color: theme.colors.emerald }]}>{Math.round(homeworkRate * 100)}%</Text>
          <PixelProgressBar value={verified.length} max={Math.max(quests.length, 1)} color={theme.colors.emerald} />
        </PixelSlot>
        <PixelSlot>
          <Text style={hudLabelText}>SCREEN-TIME DISCIPLINE SCORE</Text>
          <Text style={[hudValueText, { color: theme.colors.diamond }]}>{Math.round(disciplineScore * 100)}/100</Text>
          <PixelProgressBar value={disciplineScore * 100} max={100} color={theme.colors.diamond} />
        </PixelSlot>
        <Text style={captionText}>Current coin balance: 💰 {coins}</Text>
      </PixelCard>

      {/* Custom reward rules */}
      <PixelCard title="CUSTOM REWARD RULES" badge={`${rewards.length} ACTIVE`} badgeColor={theme.colors.gold}>
        {rewards.map((rule) => (
          <PixelSlot key={rule.id}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={[bodyText, { flex: 1, color: theme.colors.textPrimary }]} numberOfLines={2}>
                {rule.reward_type === 'playtime' ? '⏱ ' : '🎁 '}
                {rule.title}
              </Text>
              <Text style={[hudValueText, { fontSize: 14, marginLeft: theme.spacing.sm }]}>{rule.cost_coins} 💰</Text>
            </View>
            {rule.reward_type === 'playtime' && rule.playtime_mins ? (
              <Text style={captionText}>Unlocks +{rule.playtime_mins} game minutes</Text>
            ) : (
              <Text style={captionText}>Real-world reward</Text>
            )}
          </PixelSlot>
        ))}
        <Text style={[hudLabelText, { marginTop: theme.spacing.sm }]}>+ ADD NEW RULE</Text>
        <TextInput
          value={ruleTitle}
          onChangeText={setRuleTitle}
          placeholder="Reward title (e.g. Ice cream trip)"
          placeholderTextColor={theme.colors.textMuted}
          style={[bodyText, slotInputStyle]}
        />
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <View style={{ flex: 1, marginRight: theme.spacing.sm }}>
            <TextInput
              value={ruleCost}
              onChangeText={setRuleCost}
              placeholder="Cost coins"
              placeholderTextColor={theme.colors.textMuted}
              keyboardType="number-pad"
              style={[bodyText, slotInputStyle]}
            />
          </View>
          <View style={{ flex: 1 }}>
            <TextInput
              value={ruleMins}
              onChangeText={setRuleMins}
              placeholder="Playtime mins (optional)"
              placeholderTextColor={theme.colors.textMuted}
              keyboardType="number-pad"
              style={[bodyText, slotInputStyle]}
            />
          </View>
        </View>
        <PixelButton label="➕ ADD REWARD RULE" onPress={addRule} color={theme.colors.gold} />
      </PixelCard>

      {/* Expert research */}
      <PixelCard title="EXPERT RESEARCH & GUIDES" badge="CURATED" badgeColor={theme.colors.enchanted}>
        {articles.map((article) => (
          <PixelSlot key={article.id}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 2 }}>
              <View style={{ backgroundColor: theme.colors.enchantedDeep, paddingHorizontal: theme.spacing.xs }}>
                <Text style={[hudLabelText, { color: theme.colors.enchanted }]}>{article.category}</Text>
              </View>
              <Text style={captionText}>{article.read_time_mins} min read</Text>
            </View>
            <Text style={[hudTitleText, { fontSize: theme.typography.body, lineHeight: 17, marginBottom: 2 }]}>{article.title}</Text>
            <Text style={[captionText, { color: theme.colors.textSecondary, marginBottom: 2 }]}>{article.summary}</Text>
            <Text style={captionText}>— {article.source_org}</Text>
          </PixelSlot>
        ))}
      </PixelCard>
    </ScrollView>
  );
}

const slotInputStyle = {
  backgroundColor: theme.colors.slotSurface,
  borderWidth: 2,
  borderTopColor: theme.colors.slotShadowBorder,
  borderLeftColor: theme.colors.slotShadowBorder,
  borderBottomColor: theme.colors.slotHighlightBorder,
  borderRightColor: theme.colors.slotHighlightBorder,
  color: theme.colors.textPrimary,
  padding: theme.spacing.sm,
  marginBottom: theme.spacing.sm,
} as const;
