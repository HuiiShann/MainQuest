import { useCallback, useEffect, useRef, useState } from 'react';
import { Linking, ScrollViewInstance } from 'react-native';
import { usePixelStyles } from '../../components/PixelCard';
import { AppTheme } from '../../theme/pixelDarkTheme';
import { useAppTheme } from '../../theme/ThemeContext';
import { useNotice } from '../../components/PixelNoticeModal';
import { ExpertArticle, Quest, Redemption, RewardRule } from '../../types/database';
import { addRewardRule, loadAppData, syncFromSupabase } from '../../services/storageService';
import { AnalyticsSummary, fetchParentAnalytics } from '../../services/analyticsService';
import { getTodayGameLogs, getTodayGameMinutes, hasUsagePermission, isNativeMonitorAvailable } from '../../native/androidMonitor';

export type AnalyticsRange = 7 | 30;

export const slotInputStyle = (theme: AppTheme) => ({
  backgroundColor: theme.slot,
  borderWidth: 2,
  borderColor: theme.border,
  borderRadius: 8,
  color: theme.textPrimary,
  padding: 10,
  marginBottom: 12,
});

/** All Parent Mode state + actions, shared by the per-tab sections. */
export function useParentDashboard({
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
  const { notice, noticeElement } = useNotice();
  const { hudTitleText, hudLabelText, hudValueText, bodyText, captionText } = usePixelStyles();
  const [quests, setQuests] = useState<Quest[]>([]);
  const [articles, setArticles] = useState<ExpertArticle[]>([]);
  const [rewards, setRewards] = useState<RewardRule[]>([]);
  const [redemptions, setRedemptions] = useState<Redemption[]>([]);
  const [coins, setCoins] = useState(0);
  const [gameMinutes, setGameMinutes] = useState(0);
  const [gameLogs, setGameLogs] = useState<{ app_name: string; minutes_used: number }[]>([]);
  /** Real builds only: Usage Access not yet granted -> show the setup banner. */
  const [needsUsagePermission, setNeedsUsagePermission] = useState(false);
  /** Web / iOS / Expo Go show mock usage — label it so parents don't take it as real. */
  const isSampleUsage = !isNativeMonitorAvailable();
  const [ruleTitle, setRuleTitle] = useState('');
  const [ruleCost, setRuleCost] = useState('');
  const [ruleMins, setRuleMins] = useState('');
  const [analyticsRange, setAnalyticsRange] = useState<AnalyticsRange>(7);
  const [analytics, setAnalytics] = useState<AnalyticsSummary | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  /** Dashboard quest list: first 8, expandable. */
  const [showAllQuests, setShowAllQuests] = useState(false);
  const scrollRef = useRef<ScrollViewInstance | null>(null);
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
    setRedemptions(data.redemptions ?? []);
    setCoins(data.profile.coins);
    setGameMinutes(await getTodayGameMinutes(dailyLimitMins));
    setGameLogs(await getTodayGameLogs(dailyLimitMins));
    setAnalytics(await fetchParentAnalytics(data.profile.id, 7));
    // Real Android builds: flag missing Usage Access so the monitor card can
    // prompt for it (mock platforms always report granted).
    setNeedsUsagePermission(isNativeMonitorAvailable() && !(await hasUsagePermission()));
  }, [dailyLimitMins]);

  useEffect(() => {
    void Promise.resolve().then(refresh);
  }, [refresh]);

  // Tab switch should land at the top, not inherit the old scroll offset.
  useEffect(() => {
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [activeSection]);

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
  // Usage bar spans max(used, limit); the gold notch marks where the limit falls.
  const limitNotchPct = Math.min(100, (dailyLimitMins / Math.max(gameMinutes, dailyLimitMins, 1)) * 100);
  const verified = quests.filter((q) => q.status === 'verified');
  const homeworkRate = quests.length ? verified.length / quests.length : 0;
  // Discipline from the SELECTED RANGE's analytics, not today's local tally:
  // penalty for share of overtime days and for exceeding the daily average.
  const disciplineScore: number | null = analytics
    ? Math.max(
        0,
        Math.min(
          1,
          1 -
            (analytics.days.filter((d) => d.overtime_alerts > 0).length / Math.max(analytics.days.length, 1)) * 0.5 -
            (Math.max(0, analytics.avg_daily_playtime_mins - dailyLimitMins) / Math.max(dailyLimitMins, 1)) * 0.5,
        ),
      )
    : null;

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
        notice('CANNOT OPEN LINK', url, 'error');
      }
    } catch {
      notice('CANNOT OPEN LINK', 'Unable to open this reference link right now.', 'error');
    }
  };

  const addRule = async () => {
    const cost = parseInt(ruleCost, 10);
    if (!ruleTitle.trim() || Number.isNaN(cost) || cost <= 0) {
      notice('INVALID RULE', 'Enter a reward title and a positive coin cost.', 'error');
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
    notice('RULE ADDED', 'New custom reward rule is now active.', 'success');
  };

  return {
    dailyLimitMins,
    childName,
    activeSection,
    onLogOut,
    theme,
    notice,
    noticeElement,
    hudTitleText,
    hudLabelText,
    hudValueText,
    bodyText,
    captionText,
    quests,
    setQuests,
    articles,
    setArticles,
    rewards,
    setRewards,
    redemptions,
    setRedemptions,
    coins,
    setCoins,
    gameMinutes,
    setGameMinutes,
    gameLogs,
    setGameLogs,
    needsUsagePermission,
    setNeedsUsagePermission,
    isSampleUsage,
    ruleTitle,
    setRuleTitle,
    ruleCost,
    setRuleCost,
    ruleMins,
    setRuleMins,
    analyticsRange,
    setAnalyticsRange,
    analytics,
    setAnalytics,
    refreshing,
    setRefreshing,
    showAllQuests,
    setShowAllQuests,
    scrollRef,
    selectedQuest,
    setSelectedQuest,
    proofLoadError,
    setProofLoadError,
    selectedArticle,
    setSelectedArticle,
    refresh,
    pullToRefresh,
    overtime,
    limitNotchPct,
    verified,
    homeworkRate,
    disciplineScore,
    openQuestDetail,
    openArticleUrl,
    addRule,
  };
}

export type ParentDashboardCtx = ReturnType<typeof useParentDashboard>;

export type ParentSection = 'dashboard' | 'summary' | 'reward' | 'guides' | 'settings';
