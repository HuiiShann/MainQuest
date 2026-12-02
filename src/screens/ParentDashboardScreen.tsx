import React, { useCallback, useEffect, useState } from 'react';
import { Alert, RefreshControl, ScrollView, Text, TextInput, View } from 'react-native';
import { PixelBarChart } from '../components/PixelBarChart';
import { usePixelStyles, PixelButton,
  PixelCard,
  PixelIcon,
  PixelProgressBar,
  PixelSlot } from '../components/PixelCard';
import { AppTheme } from '../theme/pixelDarkTheme';
import { useAppTheme } from '../theme/ThemeContext';
import { ExpertArticle, Quest, RewardRule } from '../types/database';
import { addRewardRule, loadAppData, syncFromSupabase } from '../services/storageService';
import { AnalyticsSummary, fetchParentAnalytics } from '../services/analyticsService';
import { getTodayGameLogs, getTodayGameMinutes } from '../native/androidMonitor';


type AnalyticsRange = 7 | 30;
export type ParentSection = 'dashboard' | 'summary' | 'reward' | 'guides' | 'settings';

export function ParentDashboardScreen({
  dailyLimitMins,
  childName = 'Little Bro',
  activeSection = 'dashboard',
  onLogOut,
}: {
  dailyLimitMins: number;
  childName?: string;
  activeSection?: ParentSection;
  onLogOut?: () => void;
}) {
  const theme = useAppTheme();
  const { hudTitleText, hudLabelText, hudValueText, bodyText, captionText } = usePixelStyles();
  const [quests, setQuests] = useState<Quest[]>([]);
  const [articles, setArticles] = useState<ExpertArticle[]>([]);
  const [rewards, setRewards] = useState<RewardRule[]>([]);
  const [coins, setCoins] = useState(0);
  const [gameMinutes, setGameMinutes] = useState(0);
  const [gameLogs, setGameLogs] = useState<{ app_name: string; minutes_used: number }[]>([]);
  const [ruleTitle, setRuleTitle] = useState('');
  const [ruleCost, setRuleCost] = useState('');
  const [ruleMins, setRuleMins] = useState('');
  const [analyticsRange, setAnalyticsRange] = useState<AnalyticsRange>(7);
  const [analytics, setAnalytics] = useState<AnalyticsSummary | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const refresh = useCallback(async () => {
    // Pull live state from Supabase first (no-op when offline) so Parent Mode
    // reflects Child Mode changes from this or another device.
    const data = await syncFromSupabase();
    setQuests(data.quests);
    setArticles(data.articles);
    setRewards(data.rewards.filter((r) => r.is_active));
    setCoins(data.profile.coins);
    setGameMinutes(await getTodayGameMinutes(dailyLimitMins));
    setGameLogs(await getTodayGameLogs(dailyLimitMins));
    setAnalytics(await fetchParentAnalytics(data.profile.id, 7));
  }, [dailyLimitMins]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  useEffect(() => {
    // Re-query when the user toggles 7-day / 30-day.
    let cancelled = false;
    loadAppData().then(async (data) => {
      const summary = await fetchParentAnalytics(data.profile.id, analyticsRange);
      if (!cancelled) setAnalytics(summary);
    });
    return () => {
      cancelled = true;
    };
  }, [analyticsRange]);

  const pullToRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await refresh();
    } finally {
      setRefreshing(false);
    }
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
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.colors.canvas }}
      contentContainerStyle={{ padding: theme.spacing.md }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={pullToRefresh} tintColor={theme.colors.diamond} />}
    >
      {/* Today's monitor */}
      {activeSection === 'dashboard' ? (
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
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <PixelIcon name="controller" size={14} style={{ marginRight: theme.spacing.xs }} />
                <Text style={bodyText}>{log.app_name}</Text>
              </View>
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
                {q.title}
              </Text>
            ))
          )}
        </PixelSlot>
      </PixelCard>
      ) : null}

      {/* Weekly & monthly summary */}
      {activeSection === 'summary' ? (
      <PixelCard title="WEEKLY & MONTHLY SUMMARY" badge="ANALYTICS" badgeColor={theme.colors.diamond}>
        <View style={{ flexDirection: 'row', marginBottom: theme.spacing.sm }}>
          <View style={{ flex: 1, marginRight: theme.spacing.sm }}>
            <PixelButton
              label="7-DAY VIEW"
              onPress={() => setAnalyticsRange(7)}
              color={analyticsRange === 7 ? theme.colors.diamond : theme.colors.slotSurface}
              textStyle={{ color: analyticsRange === 7 ? theme.colors.onAccent : theme.colors.textSecondary }}
              style={{ marginBottom: 0 }}
            />
          </View>
          <View style={{ flex: 1 }}>
            <PixelButton
              label="30-DAY VIEW"
              onPress={() => setAnalyticsRange(30)}
              color={analyticsRange === 30 ? theme.colors.diamond : theme.colors.slotSurface}
              textStyle={{ color: analyticsRange === 30 ? theme.colors.onAccent : theme.colors.textSecondary }}
              style={{ marginBottom: 0 }}
            />
          </View>
        </View>
        <PixelSlot>
          <Text style={hudLabelText}>HOMEWORK COMPLETION RATE</Text>
          <Text style={[hudValueText, { color: theme.colors.emerald }]}>
            {Math.round((analytics ? analytics.completion_rate : homeworkRate) * 100)}%
          </Text>
          <PixelProgressBar
            value={analytics ? analytics.quests_verified : verified.length}
            max={Math.max(analytics ? analytics.quests_total : quests.length, 1)}
            color={theme.colors.emerald}
          />
        </PixelSlot>
        {analytics ? (
          <>
            <PixelSlot>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <View>
                  <Text style={hudLabelText}>QUESTS (LAST {analyticsRange} DAYS)</Text>
                  <Text style={[hudValueText, { color: theme.colors.emerald }]}>
                    {analytics.quests_verified}/{analytics.quests_total} VERIFIED
                  </Text>
                </View>
                <View>
                  <Text style={hudLabelText}>OVERTIME ALERTS</Text>
                  <Text style={[hudValueText, { color: analytics.total_overtime_alerts > 0 ? theme.colors.redstone : theme.colors.emerald }]}>
                    {analytics.total_overtime_alerts}
                  </Text>
                </View>
              </View>
            </PixelSlot>
            <PixelSlot>
              <Text style={hudLabelText}>TOTAL GAMING ({analyticsRange} DAYS)</Text>
              <Text style={[hudValueText, { color: theme.colors.diamond }]}>{analytics.total_playtime_mins} min</Text>
              <Text style={captionText}>Avg {analytics.avg_daily_playtime_mins} min/day · limit {dailyLimitMins} min/day</Text>
              <PixelProgressBar
                value={Math.min(analytics.avg_daily_playtime_mins, dailyLimitMins)}
                max={dailyLimitMins}
                color={analytics.avg_daily_playtime_mins > dailyLimitMins ? theme.colors.redstone : theme.colors.diamond}
              />
            </PixelSlot>
            <PixelSlot>
              <Text style={hudLabelText}>DAILY PLAYTIME (LAST {Math.min(analyticsRange, 14)} DAYS)</Text>
              <PixelBarChart
                items={analytics.days.slice(-Math.min(analyticsRange, 14)).map((d) => ({
                  label: d.day.slice(5),
                  value: d.playtime_mins,
                  valueLabel: `${d.playtime_mins}m`,
                  alert: d.overtime_alerts > 0,
                }))}
              />
              <Text style={[captionText, { marginTop: theme.spacing.xs }]}>
                Red bars = overtime days · limit {dailyLimitMins} min/day
              </Text>
            </PixelSlot>
            <PixelSlot>
              <Text style={hudLabelText}>DAILY DETAIL</Text>
              {analytics.days.slice(-Math.min(analyticsRange, 14)).map((d) => (
                <View key={d.day} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Text style={captionText}>
                    {d.overtime_alerts > 0 ? '! ' : ''}
                    {d.day.slice(5)}
                  </Text>
                  <Text style={[captionText, { color: d.overtime_alerts > 0 ? theme.colors.redstone : theme.colors.textSecondary }]}>
                    {d.playtime_mins}m · {d.quests_verified}/{d.quests_total} quests
                  </Text>
                </View>
              ))}
            </PixelSlot>
          </>
        ) : (
          <Text style={captionText}>
            Cloud analytics unavailable (offline or not configured) — showing all-time local stats.
          </Text>
        )}
        <PixelSlot>
          <Text style={hudLabelText}>SCREEN-TIME DISCIPLINE SCORE</Text>
          <Text style={[hudValueText, { color: theme.colors.diamond }]}>{Math.round(disciplineScore * 100)}/100</Text>
          <PixelProgressBar value={disciplineScore * 100} max={100} color={theme.colors.diamond} />
        </PixelSlot>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <PixelIcon name="coins" size={12} style={{ marginRight: 4 }} />
          <Text style={captionText}>Current coin balance: {coins}</Text>
        </View>
      </PixelCard>
      ) : null}

      {/* Custom reward rules */}
      {activeSection === 'reward' ? (
      <PixelCard icon="present" title="CUSTOM REWARD RULES" badge={`${rewards.length} ACTIVE`} badgeColor={theme.colors.gold}>
        {rewards.map((rule) => (
          <PixelSlot key={rule.id}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
                <PixelIcon name={rule.reward_type === 'playtime' ? 'timer' : 'present'} size={14} style={{ marginRight: theme.spacing.xs }} />
                <Text style={[bodyText, { flex: 1, color: theme.colors.textPrimary }]} numberOfLines={2}>
                  {rule.title}
                </Text>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', marginLeft: theme.spacing.sm }}>
                <PixelIcon name="coins" size={12} style={{ marginRight: 4 }} />
                <Text style={[hudValueText, { fontSize: 14 }]}>{rule.cost_coins}</Text>
              </View>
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
          style={[bodyText, slotInputStyle(theme)]}
        />
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <View style={{ flex: 1, marginRight: theme.spacing.sm }}>
            <TextInput
              value={ruleCost}
              onChangeText={setRuleCost}
              placeholder="Cost coins"
              placeholderTextColor={theme.colors.textMuted}
              keyboardType="number-pad"
              style={[bodyText, slotInputStyle(theme)]}
            />
          </View>
          <View style={{ flex: 1 }}>
            <TextInput
              value={ruleMins}
              onChangeText={setRuleMins}
              placeholder="Playtime mins (optional)"
              placeholderTextColor={theme.colors.textMuted}
              keyboardType="number-pad"
              style={[bodyText, slotInputStyle(theme)]}
            />
          </View>
        </View>
        <PixelButton label="➕ ADD REWARD RULE" onPress={addRule} color={theme.colors.gold} />
      </PixelCard>
      ) : null}

      {/* Expert research */}
      {activeSection === 'guides' ? (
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
      ) : null}

      {/* Settings */}
      {activeSection === 'settings' ? (
      <PixelCard title="PARENT SETTINGS" badge="APP" badgeColor={theme.colors.enchanted}>
        <PixelSlot>
          <Text style={hudLabelText}>MANAGED CHILD PROFILE</Text>
          <Text style={bodyText}>{childName}</Text>
          <Text style={[captionText, { color: theme.colors.textMuted }]}>
            Child devices link to this account automatically on the same Supabase project.
          </Text>
        </PixelSlot>
        <PixelSlot>
          <Text style={hudLabelText}>DAILY GAME LIMIT</Text>
          <Text style={[hudValueText, { color: theme.colors.gold }]}>{dailyLimitMins} min</Text>
          <Text style={[captionText, { color: theme.colors.textMuted }]}>
            Change the limit from the profile settings (coming with multi-child support).
          </Text>
        </PixelSlot>
        {onLogOut ? (
          <PixelButton label="🚪 LOG OUT" onPress={onLogOut} color={theme.colors.redstone} style={{ marginBottom: 0 }} />
        ) : null}
      </PixelCard>
      ) : null}
    </ScrollView>
  );
}

const slotInputStyle = (theme: AppTheme) => ({
  backgroundColor: theme.colors.slotSurface,
  borderWidth: 2,
  borderTopColor: theme.colors.slotShadowBorder,
  borderLeftColor: theme.colors.slotShadowBorder,
  borderBottomColor: theme.colors.slotHighlightBorder,
  borderRightColor: theme.colors.slotHighlightBorder,
  color: theme.colors.textPrimary,
  padding: theme.spacing.sm,
  marginBottom: theme.spacing.sm,
});
