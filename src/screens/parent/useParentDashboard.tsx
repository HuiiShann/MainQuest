import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Linking, ScrollViewInstance } from 'react-native';
import { usePixelStyles } from '../../components/PixelCard';
import { AppTheme } from '../../theme/pixelDarkTheme';
import { useAppTheme } from '../../theme/ThemeContext';
import { useNotice } from '../../components/PixelNoticeModal';
import { AvatarGender } from '../../constants/avatarSkins';
import { getLevel, totalXpFromQuests } from '../../services/questRules';
import { ExpertArticle, Quest, Redemption, RewardRequest, RewardRule } from '../../types/database';
import { activeRewardRules, addRewardRule, deactivateRewardRule, getOrCreateAccountId, getPairedChildrenForParent, getChildData, loadAppData, reviewRewardRequest, saveChildData, subscribeAppData, subscribeCloudQuests, syncFromSupabase, updateProfile, updateRewardRule } from '../../services/storageService';
import { AnalyticsSummary, buildLocalAnalytics, fetchParentAnalytics } from '../../services/analyticsService';
import { getTodayGameLogs, getTodayGameMinutes, hasUsagePermission, isNativeMonitorAvailable } from '../../native/androidMonitor';

export type AnalyticsRange = 7 | 30;
export type ParentQuestFilter = 'all' | 'proof' | 'overdue';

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
  onParentPinChange,
  selectedChildId = null,
  isChildPaired = false,
}: {
  dailyLimitMins: number;
  childName?: string;
  activeSection?: ParentSection;
  onLogOut?: () => void;
  onParentPinChange?: (pin: string) => void;
  /** Active child in the header switcher; null = no child selected yet. */
  selectedChildId?: string | null;
  /** False until the parent pairs their first child (gates empty states). */
  isChildPaired?: boolean;
}) {
  const theme = useAppTheme();
  const { notice, noticeElement } = useNotice();
  const { hudTitleText, hudLabelText, hudValueText, bodyText, captionText } = usePixelStyles();
  const [articles, setArticles] = useState<ExpertArticle[]>([]);
  const [rewards, setRewards] = useState<RewardRule[]>([]);
  const [rewardRequests, setRewardRequests] = useState<RewardRequest[]>([]);
  const [redemptions, setRedemptions] = useState<Redemption[]>([]);
  const [coins, setCoins] = useState(0);
  const [activeDailyLimitMins, setActiveDailyLimitMins] = useState(dailyLimitMins);
  const [profileChildName, setProfileChildName] = useState(childName);
  const [childStreak, setChildStreak] = useState(0);
  const [childAvatarGender, setChildAvatarGender] = useState<AvatarGender>('boy');
  const [childEquippedOutfit, setChildEquippedOutfit] = useState('default');
  const [childXpBonus, setChildXpBonus] = useState(0);
  const [currentPinInput, setCurrentPinInput] = useState('');
  const [pinInput, setPinInput] = useState('');
  const [questFilter, setQuestFilter] = useState<ParentQuestFilter>('all');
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
  /** Y offset of the Dash quest board, measured by MonitorSection — used to
      scroll straight to the quests when jumping from Summary's "View quests". */
  const questBoardYRef = useRef(0);

  /** Scroll the Parent Dash to the quest board (no-op when not on Dash). */
  const scrollToQuests = useCallback(() => {
    if (activeSection !== 'dashboard' || !scrollRef.current) return;
    scrollRef.current.scrollTo({ y: questBoardYRef.current, animated: true });
  }, [activeSection]);
  const [selectedQuest, setSelectedQuest] = useState<Quest | null>(null);
  const [proofLoadError, setProofLoadError] = useState(false);
  const [selectedArticle, setSelectedArticle] = useState<ExpertArticle | null>(null);
  const [quests, setQuests] = useState<Quest[]>([]);

  const refresh = useCallback(async () => {
    // Pull live state from Supabase in read-only cloud mode so Parent Mode
    // reflects Child Mode creates/updates/deletes immediately and NEVER
    // revives or re-uploads quests that Child deleted.
    const data = await syncFromSupabase({ readOnlyCloud: true });
    setArticles(data.articles);

    // Resolve the selected child's paired link — the nickname shown in the UI
    // always comes from the pairing record / profile, never the raw childId.
    const parentId = await getOrCreateAccountId('parent');
    const paired = await getPairedChildrenForParent(parentId);
    const pairedLink = paired.find((c) => c.childId === selectedChildId) ?? null;

    // A QR-paired child whose nickname matches this device's child profile (or
    // the only paired child synced via the shared profile) is the SAME child —
    // read the live cloud-synced snapshot so Dash/Sum tally 100% with Child.
    const isLocalMirror =
      selectedChildId !== null &&
      selectedChildId !== data.profile.id &&
      (paired.length <= 1 ||
        pairedLink?.nickname.toLowerCase() === (data.profile.child_name ?? '').toLowerCase() ||
        pairedLink?.nickname.toLowerCase() === childName.toLowerCase());

    if (isLocalMirror) {
      // Read the live snapshot so Dash/Sum tally 100% with the child's data.
      const primaryLimit = data.profile.daily_game_limit_mins ?? dailyLimitMins;
      setActiveDailyLimitMins(primaryLimit);
      setQuests(data.quests);
      setSelectedQuest((prev) => (prev ? data.quests.find((q) => q.id === prev.id) ?? null : null));
      setRewards(activeRewardRules(data.rewards));
      setRewardRequests(data.rewardRequests ?? []);
      setRedemptions(data.redemptions ?? []);
      setCoins(data.profile.coins);
      setProfileChildName(pairedLink?.nickname ?? data.profile.child_name ?? childName);
      setChildStreak(data.profile.streak_days ?? 0);
      setChildAvatarGender(data.profile.avatar_gender ?? 'boy');
      setChildEquippedOutfit(data.profile.equipped_outfit ?? 'default');
      setChildXpBonus(data.profile.xp_bonus ?? 0);
      setGameMinutes(await getTodayGameMinutes(primaryLimit));
      setGameLogs(await getTodayGameLogs(primaryLimit));
      setAnalytics(await fetchParentAnalytics(data.profile.id, 7));
      setNeedsUsagePermission(isNativeMonitorAvailable() && !(await hasUsagePermission()));
      return;
    }

    // Per-child data: the primary child mirrors the live AppData snapshot;
    // other paired children read their own isolated record.
    if (selectedChildId && selectedChildId !== data.profile.id) {
      const child = await getChildData(selectedChildId);
      setActiveDailyLimitMins(child.dailyLimitMins ?? 60);
      setQuests(child.quests);
      setSelectedQuest((prev) => (prev ? child.quests.find((q) => q.id === prev.id) ?? null : null));
      setRewards(activeRewardRules(child.rewards));
      setRewardRequests(child.rewardRequests);
      setRedemptions(child.redemptions);
      setCoins(child.stats.coins);
      setProfileChildName(child.nickname ?? pairedLink?.nickname ?? childName);
      setChildStreak(child.stats.streakDays);
      setChildXpBonus(child.stats.xpBonus);
      setChildAvatarGender(child.avatarGender ?? 'boy');
      setChildEquippedOutfit(child.equippedOutfit ?? 'default');
      // Non-primary children have no device-local game monitor — zeros, not guesses.
      setGameMinutes(0);
      setGameLogs([]);
      setNeedsUsagePermission(false);
      setAnalytics(buildLocalAnalytics(child.quests, child.redemptions, analyticsRange));
      return;
    }

    const primaryLimit = data.profile.daily_game_limit_mins ?? dailyLimitMins;
    setActiveDailyLimitMins(primaryLimit);
    setQuests(data.quests);
    setSelectedQuest((prev) => (prev ? data.quests.find((q) => q.id === prev.id) ?? null : null));
    setRewards(activeRewardRules(data.rewards));
    setRewardRequests(data.rewardRequests ?? []);
    setRedemptions(data.redemptions ?? []);
    setCoins(data.profile.coins);
    if (data.profile.child_name) setProfileChildName(pairedLink?.nickname ?? data.profile.child_name);
    else if (pairedLink) setProfileChildName(pairedLink.nickname);
    setChildStreak(data.profile.streak_days ?? 0);
    setChildAvatarGender(data.profile.avatar_gender ?? 'boy');
    setChildEquippedOutfit(data.profile.equipped_outfit ?? 'default');
    setChildXpBonus(data.profile.xp_bonus ?? 0);
    setGameMinutes(await getTodayGameMinutes(primaryLimit));
    setGameLogs(await getTodayGameLogs(primaryLimit));
    setAnalytics(await fetchParentAnalytics(data.profile.id, 7));
    // Real Android builds: flag missing Usage Access so the monitor card can
    // prompt for it (mock platforms always report granted).
    setNeedsUsagePermission(isNativeMonitorAvailable() && !(await hasUsagePermission()));
  }, [analyticsRange, childName, dailyLimitMins, selectedChildId]);

  // Keep Parent view in live sync: initial pull, local AppData updates,
  // Supabase Realtime push on the `quests` table, AppState resume, and a
  // lightweight 5-second background poll as fallback if Realtime isn't enabled.
  useEffect(() => {
    void Promise.resolve().then(refresh);

    let unsubCloud = () => {};
    let active = true;
    void loadAppData().then((data) => {
      if (!active) return;
      unsubCloud = subscribeCloudQuests(data.profile.id, () => {
        void refresh();
      });
    });

    const appSub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refresh();
    });

    const pollTimer = setInterval(() => {
      void refresh();
    }, 5000);

    const unsubApp = subscribeAppData(() => {
      void loadAppData().then(async (data) => {
        if (!active) return;
        if (!selectedChildId || selectedChildId === data.profile.id) {
          setQuests(data.quests);
          setSelectedQuest((prev) => (prev ? data.quests.find((q) => q.id === prev.id) ?? null : null));
          setCoins(data.profile.coins);
          return;
        }
        const parentId = await getOrCreateAccountId('parent');
        const paired = await getPairedChildrenForParent(parentId);
        const link = paired.find((c) => c.childId === selectedChildId) ?? null;
        const mirror =
          paired.length <= 1 ||
          link?.nickname.toLowerCase() === (data.profile.child_name ?? '').toLowerCase() ||
          link?.nickname.toLowerCase() === childName.toLowerCase();
        if (mirror) {
          setQuests(data.quests);
          setSelectedQuest((prev) => (prev ? data.quests.find((q) => q.id === prev.id) ?? null : null));
          setCoins(data.profile.coins);
        } else {
          const child = await getChildData(selectedChildId);
          setQuests(child.quests);
          setSelectedQuest((prev) => (prev ? child.quests.find((q) => q.id === prev.id) ?? null : null));
        }
      });
    });

    return () => {
      active = false;
      unsubCloud();
      unsubApp();
      appSub.remove();
      clearInterval(pollTimer);
    };
  }, [refresh, selectedChildId, childName]);

  // Tab switch should land at the top, not inherit the old scroll offset.
  useEffect(() => {
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [activeSection]);

  useEffect(() => {
    // Re-query when the user toggles 7-day / 30-day.
    let cancelled = false;
    loadAppData().then(async (data) => {
      if (selectedChildId && selectedChildId !== data.profile.id) {
        // Local-mirror children (QR-paired but same child as this device's
        // profile) read the real cloud analytics; others use their record.
        const parentId = await getOrCreateAccountId('parent');
        const paired = await getPairedChildrenForParent(parentId);
        const link = paired.find((c) => c.childId === selectedChildId) ?? null;
        const mirror =
          link?.nickname.toLowerCase() === (data.profile.child_name ?? '').toLowerCase() ||
          link?.nickname.toLowerCase() === childName.toLowerCase();
        if (mirror) {
          const summary = await fetchParentAnalytics(data.profile.id, analyticsRange);
          if (!cancelled) setAnalytics(summary);
          return;
        }
        const child = await getChildData(selectedChildId);
        if (!cancelled) setAnalytics(buildLocalAnalytics(child.quests, child.redemptions, analyticsRange));
        return;
      }
      const summary = await fetchParentAnalytics(data.profile.id, analyticsRange);
      if (!cancelled) setAnalytics(summary);
    });
    return () => {
      cancelled = true;
    };
  }, [analyticsRange, childName, selectedChildId]);

  const pullToRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await refresh();
    } finally {
      setRefreshing(false);
    }
  }, [refresh]);

  const overtime = gameMinutes > activeDailyLimitMins;
  // Usage bar spans max(used, limit); the gold notch marks where the limit falls.
  const limitNotchPct = Math.min(100, (activeDailyLimitMins / Math.max(gameMinutes, activeDailyLimitMins, 1)) * 100);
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
            (Math.max(0, analytics.avg_daily_playtime_mins - activeDailyLimitMins) / Math.max(activeDailyLimitMins, 1)) * 0.5,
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

  const handleRewardRequest = async (requestId: string, decision: 'approved' | 'rejected', overrideCoins?: number) => {
    const updated = await reviewRewardRequest(requestId, decision, overrideCoins);
    if (!updated) return;
    await refresh();
    if (decision === 'approved') {
      notice('REQUEST APPROVED', `"${updated.title}" (${updated.cost_coins} coins) is now in the Reward Store.`, 'success');
    } else {
      notice('REQUEST REJECTED', `"${updated.title}" was declined.`, 'info');
    }
  };

  const removeRule = async (ruleId: string, _title?: string) => {
    setRewards((prev) => prev.filter((r) => r.id !== ruleId));
    await deactivateRewardRule(ruleId);
    await refresh();
  };

  const editRuleCoins = async (ruleId: string, title: string, costCoins: number) => {
    await updateRewardRule(ruleId, { cost_coins: costCoins });
    await refresh();
    notice('RULE UPDATED', `"${title}" is now ${costCoins} coins.`, 'success');
  };

  const saveParentPin = async (): Promise<boolean> => {
    const data = await loadAppData();
    if (currentPinInput.trim() !== data.profile.parent_pin) {
      notice('WRONG CURRENT PIN', 'Current PIN is incorrect. Please try again.', 'error');
      return false;
    }
    const clean = pinInput.trim();
    if (!/^\d{4}$/.test(clean)) {
      notice('INVALID NEW PIN', 'Enter a new 4-digit PIN (e.g. 1234).', 'error');
      return false;
    }
    await updateProfile({ parent_pin: clean });
    onParentPinChange?.(clean);
    setCurrentPinInput('');
    setPinInput('');
    notice('PIN UPDATED', 'Your 4-digit Parent PIN has been updated.', 'success');
    return true;
  };

  const childLevel = getLevel(totalXpFromQuests(quests, childXpBonus)).level;

  // Keep the paired child's isolated record in step with the live state shown
  // on screen (merge, so nickname/avatar fields seeded at pairing survive).
  useEffect(() => {
    if (!selectedChildId || !isChildPaired) return;
    let cancelled = false;
    void loadAppData().then(async (data) => {
      if (cancelled || selectedChildId === data.profile.id) return;
      const existing = await getChildData(selectedChildId);
      if (cancelled) return;
      void saveChildData({
        ...existing,
        childId: selectedChildId,
        updatedAt: new Date().toISOString(),
        stats: { level: childLevel, coins, streakDays: childStreak, xpBonus: childXpBonus },
        quests,
        rewards,
        rewardRequests,
        redemptions,
      });
    });
    return () => {
      cancelled = true;
    };
  }, [childLevel, childStreak, childXpBonus, coins, isChildPaired, quests, redemptions, rewardRequests, rewards, selectedChildId]);

  return {
    dailyLimitMins: activeDailyLimitMins,
    setActiveDailyLimitMins,
    childName: profileChildName,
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
    selectedChildId,
    isChildPaired,
    quests,
    setQuests,
    articles,
    setArticles,
    rewards,
    setRewards,
    rewardRequests,
    redemptions,
    setRedemptions,
    coins,
    setCoins,
    childStreak,
    childAvatarGender,
    childEquippedOutfit,
    childLevel,
    currentPinInput,
    setCurrentPinInput,
    pinInput,
    setPinInput,
    saveParentPin,
    questFilter,
    setQuestFilter,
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
    questBoardYRef,
    scrollToQuests,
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
    editRuleCoins,
    removeRule,
    handleRewardRequest,
  };
}

export type ParentDashboardCtx = ReturnType<typeof useParentDashboard>;

export type ParentSection = 'dashboard' | 'summary' | 'reward' | 'guides' | 'settings';
