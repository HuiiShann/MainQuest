import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Image,
  Linking,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { PixelBarChart } from '../components/PixelBarChart';
import {
  PixelButton,
  PixelCard,
  PixelIcon,
  PixelProgressBar,
  PixelSlot,
  usePixelStyles,
} from '../components/PixelCard';
import { PixelCoin } from '../components/PixelCoin';
import { AppTheme } from '../theme/pixelDarkTheme';
import { useAppTheme } from '../theme/ThemeContext';
import { ExpertArticle, Quest, RewardRule } from '../types/database';
import { RESEARCH_DETAILS } from '../data/expertResearch';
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
  const [selectedQuest, setSelectedQuest] = useState<Quest | null>(null);
  const [proofLoadError, setProofLoadError] = useState(false);
  const [selectedArticle, setSelectedArticle] = useState<ExpertArticle | null>(null);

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
    void Promise.resolve().then(refresh);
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
  const homeworkRate = quests.length ? verified.length / quests.length : 0;
  const disciplineScore = Math.max(0, Math.min(1, 1 - Math.max(0, gameMinutes - dailyLimitMins) / Math.max(dailyLimitMins, 1)));

  const openQuestDetail = (quest: Quest) => {
    setProofLoadError(false);
    setSelectedQuest(quest);
  };

  const openArticleUrl = async (url: string) => {
    try {
      const supported = await Linking.canOpenURL(url);
      if (supported) {
        await Linking.openURL(url);
      } else {
        Alert.alert('CANNOT OPEN LINK', url);
      }
    } catch {
      Alert.alert('CANNOT OPEN LINK', 'Unable to open this reference link right now.');
    }
  };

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
      style={{ flex: 1, backgroundColor: theme.canvas }}
      contentContainerStyle={{ padding: theme.spacing.md }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={pullToRefresh} tintColor={theme.diamond} />}
    >
      {/* Today's monitor */}
      {activeSection === 'dashboard' ? (
      <PixelCard title="TODAY'S MONITOR" badge={overtime ? 'OVERTIME ALERT 🚨' : 'WITHIN LIMITS'} badgeColor={overtime ? theme.redstone : theme.emerald}>
        <PixelSlot>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <View>
              <Text style={hudLabelText}>TRACKED GAMING TODAY</Text>
              <Text style={[hudValueText, { color: overtime ? theme.redstone : theme.diamond }]}>{gameMinutes} min</Text>
            </View>
            <View>
              <Text style={hudLabelText}>EARNED ALLOWANCE</Text>
              <Text style={[hudValueText, { color: theme.gold }]}>{dailyLimitMins} min</Text>
            </View>
          </View>
          <PixelProgressBar value={Math.min(gameMinutes, dailyLimitMins)} max={dailyLimitMins} color={overtime ? theme.redstone : theme.diamond} />
          <PixelProgressBar value={Math.max(0, gameMinutes - dailyLimitMins)} max={dailyLimitMins} color={theme.redstone} />
          <Text style={captionText}>Second bar shows overtime beyond the daily limit.</Text>
        </PixelSlot>
        {gameLogs.map((log) => (
          <PixelSlot key={log.app_name}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <PixelIcon name="controller" size={14} style={{ marginRight: theme.spacing.xs }} />
                <Text style={bodyText}>{log.app_name}</Text>
              </View>
              <Text style={[bodyText, { color: theme.gold }]}>{log.minutes_used}m</Text>
            </View>
          </PixelSlot>
        ))}
        <PixelSlot>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: theme.spacing.xs }}>
            <Text style={hudLabelText}>DAILY QUESTS ({verified.length}/{quests.length} VERIFIED)</Text>
            <Text style={[hudLabelText, { color: theme.diamond }]}>TAP TO VIEW PROOF</Text>
          </View>
          {quests.length === 0 ? (
            <Text style={captionText}>No quests logged today yet.</Text>
          ) : (
            quests.slice(0, 12).map((q) => {
              const statusIcon = q.status === 'verified' ? '✅' : q.status === 'rejected' ? '❌' : '⬜';
              const hasProof = Boolean(q.proof_image_url);
              return (
                <Pressable
                  key={q.id}
                  onPress={() => openQuestDetail(q)}
                  style={({ pressed }) => ({
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    backgroundColor: pressed ? theme.cardSurface : theme.canvas,
                    borderWidth: 1,
                    borderColor: hasProof ? theme.diamondDeep : theme.outline,
                    paddingHorizontal: theme.spacing.sm,
                    paddingVertical: theme.spacing.xs,
                    marginTop: theme.spacing.xs,
                    ...(Platform.OS === 'web' ? ({ cursor: 'pointer' } as object) : null),
                  })}
                >
                  <View style={{ flex: 1, marginRight: theme.spacing.sm }}>
                    <Text
                      style={[
                        captionText,
                        { color: q.status === 'verified' ? theme.emerald : q.status === 'rejected' ? theme.redstone : theme.gold },
                      ]}
                      numberOfLines={2}
                    >
                      {statusIcon} {q.title}
                    </Text>
                    <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 3 }}>
                      <Text style={[hudLabelText, { color: theme.textMuted, marginRight: 5 }]}>
                        {q.subject} ·
                      </Text>
                      <PixelCoin size={11} style={{ marginRight: 3 }} />
                      <Text style={[hudLabelText, { color: theme.textMuted }]}>
                        {q.xp_coins} · ⏱ +{q.reward_mins}m
                      </Text>
                    </View>
                  </View>
                  <View
                    style={{
                      backgroundColor: hasProof ? theme.diamondDeep : theme.slotSurface,
                      borderWidth: 1,
                      borderColor: hasProof ? theme.diamond : theme.outline,
                      paddingHorizontal: theme.spacing.xs,
                      paddingVertical: 2,
                    }}
                  >
                    <Text style={[hudLabelText, { color: hasProof ? theme.diamond : theme.textMuted }]}>
                      {hasProof ? '📸 PROOF ▸' : 'NO PHOTO ▸'}
                    </Text>
                  </View>
                </Pressable>
              );
            })
          )}
        </PixelSlot>
      </PixelCard>
      ) : null}

      {/* Weekly & monthly summary */}
      {activeSection === 'summary' ? (
      <PixelCard title="WEEKLY & MONTHLY SUMMARY" badge="ANALYTICS" badgeColor={theme.diamond}>
        <View style={{ flexDirection: 'row', marginBottom: theme.spacing.sm }}>
          <View style={{ flex: 1, marginRight: theme.spacing.sm }}>
            <PixelButton
              label="7-DAY VIEW"
              onPress={() => setAnalyticsRange(7)}
              color={analyticsRange === 7 ? theme.diamond : theme.slotSurface}
              textStyle={{ color: analyticsRange === 7 ? theme.onAccent : theme.textSecondary }}
              style={{ marginBottom: 0 }}
            />
          </View>
          <View style={{ flex: 1 }}>
            <PixelButton
              label="30-DAY VIEW"
              onPress={() => setAnalyticsRange(30)}
              color={analyticsRange === 30 ? theme.diamond : theme.slotSurface}
              textStyle={{ color: analyticsRange === 30 ? theme.onAccent : theme.textSecondary }}
              style={{ marginBottom: 0 }}
            />
          </View>
        </View>
        <PixelSlot>
          <Text style={hudLabelText}>HOMEWORK COMPLETION RATE</Text>
          <Text style={[hudValueText, { color: theme.emerald }]}>
            {Math.round((analytics ? analytics.completion_rate : homeworkRate) * 100)}%
          </Text>
          <PixelProgressBar
            value={analytics ? analytics.quests_verified : verified.length}
            max={Math.max(analytics ? analytics.quests_total : quests.length, 1)}
            color={theme.emerald}
          />
        </PixelSlot>
        {analytics ? (
          <>
            <PixelSlot>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <View>
                  <Text style={hudLabelText}>QUESTS (LAST {analyticsRange} DAYS)</Text>
                  <Text style={[hudValueText, { color: theme.emerald }]}>
                    {analytics.quests_verified}/{analytics.quests_total} VERIFIED
                  </Text>
                </View>
                <View>
                  <Text style={hudLabelText}>OVERTIME ALERTS</Text>
                  <Text style={[hudValueText, { color: analytics.total_overtime_alerts > 0 ? theme.redstone : theme.emerald }]}>
                    {analytics.total_overtime_alerts}
                  </Text>
                </View>
              </View>
            </PixelSlot>
            <PixelSlot>
              <Text style={hudLabelText}>TOTAL GAMING ({analyticsRange} DAYS)</Text>
              <Text style={[hudValueText, { color: theme.diamond }]}>{analytics.total_playtime_mins} min</Text>
              <Text style={captionText}>Avg {analytics.avg_daily_playtime_mins} min/day · limit {dailyLimitMins} min/day</Text>
              <PixelProgressBar
                value={Math.min(analytics.avg_daily_playtime_mins, dailyLimitMins)}
                max={dailyLimitMins}
                color={analytics.avg_daily_playtime_mins > dailyLimitMins ? theme.redstone : theme.diamond}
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
                  <Text style={[captionText, { color: d.overtime_alerts > 0 ? theme.redstone : theme.textSecondary }]}>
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
          <Text style={[hudValueText, { color: theme.diamond }]}>{Math.round(disciplineScore * 100)}/100</Text>
          <PixelProgressBar value={disciplineScore * 100} max={100} color={theme.diamond} />
        </PixelSlot>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Text style={[captionText, { marginRight: 5 }]}>Current coin balance:</Text>
          <PixelCoin size={14} style={{ marginRight: 4 }} />
          <Text style={[captionText, { color: theme.gold }]}>{coins}</Text>
        </View>
      </PixelCard>
      ) : null}

      {/* Custom reward rules */}
      {activeSection === 'reward' ? (
      <PixelCard icon="present" title="CUSTOM REWARD RULES" badge={`${rewards.length} ACTIVE`} badgeColor={theme.gold}>
        {rewards.map((rule) => (
          <PixelSlot key={rule.id}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={[bodyText, { flex: 1, color: theme.textPrimary }]} numberOfLines={2}>
                {rule.reward_type === 'playtime' ? '⏱ ' : '🎁 '}
                {rule.title}
              </Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', marginLeft: theme.spacing.sm }}>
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
        <Text style={[hudLabelText, { marginTop: theme.spacing.sm }]}>+ ADD NEW RULE</Text>
        <TextInput
          value={ruleTitle}
          onChangeText={setRuleTitle}
          placeholder="Reward title (e.g. Ice cream trip)"
          placeholderTextColor={theme.textMuted}
          style={[bodyText, slotInputStyle(theme)]}
        />
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <View style={{ flex: 1, marginRight: theme.spacing.sm }}>
            <TextInput
              value={ruleCost}
              onChangeText={setRuleCost}
              placeholder="Cost coins"
              placeholderTextColor={theme.textMuted}
              keyboardType="number-pad"
              style={[bodyText, slotInputStyle(theme)]}
            />
          </View>
          <View style={{ flex: 1 }}>
            <TextInput
              value={ruleMins}
              onChangeText={setRuleMins}
              placeholder="Playtime mins (optional)"
              placeholderTextColor={theme.textMuted}
              keyboardType="number-pad"
              style={[bodyText, slotInputStyle(theme)]}
            />
          </View>
        </View>
        <PixelButton label="➕ ADD REWARD RULE" onPress={addRule} color={theme.gold} />
      </PixelCard>
      ) : null}

      {/* Expert research */}
      {activeSection === 'guides' ? (
      <PixelCard title="EXPERT RESEARCH & GUIDES" badge={`${articles.length} STUDIES`} badgeColor={theme.enchanted}>
        <Text style={[captionText, { color: theme.textMuted, marginBottom: theme.spacing.sm }]}>
          Peer-reviewed studies and clinical guidance. Tap any card to read the full findings and parent action steps.
        </Text>
        {articles.map((article) => (
          <Pressable
            key={article.id}
            onPress={() => setSelectedArticle(article)}
            style={({ pressed }) => ({
              opacity: pressed ? 0.85 : 1,
              ...(Platform.OS === 'web' ? ({ cursor: 'pointer' } as object) : null),
            })}
          >
            <PixelSlot>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 }}>
                <View style={{ backgroundColor: theme.enchantedDeep, paddingHorizontal: theme.spacing.xs }}>
                  <Text style={[hudLabelText, { color: theme.enchanted }]}>{article.category}</Text>
                </View>
                <Text style={captionText}>{article.read_time_mins} min read</Text>
              </View>
              <Text style={[hudTitleText, { fontSize: theme.typography.body, lineHeight: 19, marginBottom: 4 }]}>{article.title}</Text>
              <Text style={[captionText, { color: theme.textSecondary, marginBottom: 4 }]} numberOfLines={3}>
                {article.summary}
              </Text>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={[captionText, { flex: 1, color: theme.textMuted }]} numberOfLines={1}>
                  — {article.source_org}
                </Text>
                <Text style={[hudLabelText, { color: theme.diamond, marginLeft: theme.spacing.sm }]}>
                  📖 READ DETAIL ▸
                </Text>
              </View>
            </PixelSlot>
          </Pressable>
        ))}
      </PixelCard>
      ) : null}

      {/* Settings */}
      {activeSection === 'settings' ? (
      <PixelCard title="PARENT SETTINGS" badge="APP" badgeColor={theme.enchanted}>
        <PixelSlot>
          <Text style={hudLabelText}>MANAGED CHILD PROFILE</Text>
          <Text style={bodyText}>{childName}</Text>
          <Text style={[captionText, { color: theme.textMuted }]}>
            Child devices link to this account automatically on the same Supabase project.
          </Text>
        </PixelSlot>
        <PixelSlot>
          <Text style={hudLabelText}>DAILY GAME LIMIT</Text>
          <Text style={[hudValueText, { color: theme.gold }]}>{dailyLimitMins} min</Text>
          <Text style={[captionText, { color: theme.textMuted }]}>
            Change the limit from the profile settings (coming with multi-child support).
          </Text>
        </PixelSlot>
        {onLogOut ? (
          <PixelButton label="🚪 LOG OUT" onPress={onLogOut} color={theme.redstone} style={{ marginBottom: 0 }} />
        ) : null}
      </PixelCard>
      ) : null}

      {/* Quest proof photo detail modal */}
      <Modal
        visible={selectedQuest !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedQuest(null)}
      >
        <View style={{ flex: 1, backgroundColor: theme.overlayScrim, justifyContent: 'center', padding: theme.spacing.md }}>
          {selectedQuest ? (
            <PixelCard
              title="📸 HOMEWORK PROOF"
              badge={selectedQuest.status.toUpperCase()}
              badgeColor={
                selectedQuest.status === 'verified'
                  ? theme.emerald
                  : selectedQuest.status === 'rejected'
                    ? theme.redstone
                    : theme.gold
              }
              style={{ marginBottom: 0, maxHeight: '88%' }}
            >
              <ScrollView>
                <PixelSlot>
                  <Text style={[hudTitleText, { fontSize: theme.typography.body }]}>{selectedQuest.title}</Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 4 }}>
                    <Text style={[captionText, { color: theme.textSecondary, marginRight: 5 }]}>
                      {selectedQuest.subject} ·
                    </Text>
                    <PixelCoin size={13} style={{ marginRight: 4 }} />
                    <Text style={[captionText, { color: theme.textSecondary }]}>
                      {selectedQuest.xp_coins} coins · ⏱ +{selectedQuest.reward_mins} mins
                    </Text>
                  </View>
                </PixelSlot>

                <PixelSlot>
                  <Text style={[hudLabelText, { marginBottom: theme.spacing.xs }]}>CHILD SNAPSHOT</Text>
                  {selectedQuest.proof_image_url && !proofLoadError ? (
                    <Image
                      source={{ uri: selectedQuest.proof_image_url }}
                      resizeMode="contain"
                      onError={() => setProofLoadError(true)}
                      style={{
                        width: '100%',
                        height: 260,
                        backgroundColor: theme.canvas,
                        borderWidth: 2,
                        borderColor: theme.outline,
                      }}
                    />
                  ) : (
                    <View
                      style={{
                        height: 140,
                        backgroundColor: theme.canvas,
                        borderWidth: 2,
                        borderColor: theme.outline,
                        justifyContent: 'center',
                        alignItems: 'center',
                        padding: theme.spacing.md,
                      }}
                    >
                      <Text style={[captionText, { textAlign: 'center', color: theme.textMuted }]}>
                        {proofLoadError
                          ? 'Photo could not load on this device (saved locally on the child device or offline).'
                          : 'No homework photo snapped for this quest yet.'}
                      </Text>
                    </View>
                  )}
                </PixelSlot>

                {selectedQuest.ai_feedback ? (
                  <PixelSlot>
                    <Text style={[hudLabelText, { color: theme.enchanted, marginBottom: 2 }]}>AI VERIFICATION NOTE</Text>
                    <Text style={captionText}>{selectedQuest.ai_feedback}</Text>
                  </PixelSlot>
                ) : null}
              </ScrollView>

              <PixelButton
                label="✕ CLOSE"
                onPress={() => setSelectedQuest(null)}
                color={theme.slotSurface}
                textStyle={{ color: theme.textPrimary }}
                style={{ marginTop: theme.spacing.sm, marginBottom: 0 }}
              />
            </PixelCard>
          ) : null}
        </View>
      </Modal>

      {/* Research article detail modal */}
      <Modal
        visible={selectedArticle !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedArticle(null)}
      >
        <View style={{ flex: 1, backgroundColor: theme.overlayScrim, justifyContent: 'center', padding: theme.spacing.md }}>
          {selectedArticle ? (() => {
            const detail = RESEARCH_DETAILS[selectedArticle.id];
            return (
              <PixelCard
                title={selectedArticle.category.toUpperCase()}
                badge={`${selectedArticle.read_time_mins} MIN READ`}
                badgeColor={theme.enchanted}
                style={{ marginBottom: 0, maxHeight: '88%' }}
              >
                <ScrollView>
                  <PixelSlot>
                    <Text style={[hudTitleText, { fontSize: 16, lineHeight: 22, color: theme.gold }]}>
                      {selectedArticle.title}
                    </Text>
                    <Text style={[captionText, { color: theme.diamond, marginTop: theme.spacing.xs }]}>
                      {detail?.citation ?? selectedArticle.source_org}
                    </Text>
                  </PixelSlot>

                  <PixelSlot>
                    <Text style={[hudLabelText, { color: theme.textSecondary, marginBottom: 4 }]}>OVERVIEW</Text>
                    <Text style={[bodyText, { lineHeight: 20 }]}>{selectedArticle.summary}</Text>
                  </PixelSlot>

                  {detail?.keyFindings?.length ? (
                    <PixelSlot>
                      <Text style={[hudLabelText, { color: theme.emerald, marginBottom: 4 }]}>KEY RESEARCH FINDINGS</Text>
                      {detail.keyFindings.map((finding, idx) => (
                        <Text key={idx} style={[captionText, { color: theme.textPrimary, lineHeight: 18, marginBottom: 4 }]}>
                          • {finding}
                        </Text>
                      ))}
                    </PixelSlot>
                  ) : null}

                  {detail?.parentTakeaways?.length ? (
                    <PixelSlot>
                      <Text style={[hudLabelText, { color: theme.gold, marginBottom: 4 }]}>WHAT PARENTS CAN DO</Text>
                      {detail.parentTakeaways.map((tip, idx) => (
                        <Text key={idx} style={[captionText, { color: theme.textSecondary, lineHeight: 18, marginBottom: 4 }]}>
                          ✓ {tip}
                        </Text>
                      ))}
                    </PixelSlot>
                  ) : null}
                </ScrollView>

                <View style={{ flexDirection: 'row', marginTop: theme.spacing.sm }}>
                  {detail?.sourceUrl ? (
                    <View style={{ flex: 1, marginRight: theme.spacing.sm }}>
                      <PixelButton
                        label="🔗 SOURCE"
                        onPress={() => void openArticleUrl(detail.sourceUrl)}
                        color={theme.diamond}
                        style={{ marginBottom: 0 }}
                      />
                    </View>
                  ) : null}
                  <View style={{ flex: 1 }}>
                    <PixelButton
                      label="✕ CLOSE"
                      onPress={() => setSelectedArticle(null)}
                      color={theme.slotSurface}
                      textStyle={{ color: theme.textPrimary }}
                      style={{ marginBottom: 0 }}
                    />
                  </View>
                </View>
              </PixelCard>
            );
          })() : null}
        </View>
      </Modal>
    </ScrollView>
  );
}

const slotInputStyle = (theme: AppTheme) => ({
  backgroundColor: theme.slot,
  borderWidth: 2,
  borderColor: theme.border,
  borderRadius: 8,
  color: theme.textPrimary,
  padding: 10,
  marginBottom: 12,
});
