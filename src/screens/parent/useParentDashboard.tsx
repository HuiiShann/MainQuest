import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Linking, ScrollViewInstance } from 'react-native';
import { usePixelStyles } from '../../components/PixelCard';
import { AppTheme } from '../../theme/pixelDarkTheme';
import { useAppTheme } from '../../theme/ThemeContext';
import { useNotice } from '../../components/PixelNoticeModal';
import { AvatarGender } from '../../constants/avatarSkins';
import { getLevel, totalXpFromQuests } from '../../services/questRules';
import { ExpertArticle, Quest, Redemption, RewardRequest, RewardRule } from '../../types/database';
import {
  activeRewardRules,
  addRewardRuleForChild,
  deactivateRewardRuleForChild,
  getChildData,
  getOrCreateAccountId,
  fetchGameUsageFromCloud,
  fetchTopGamesForRange,
  getPairedChildrenForParent,
  loadAppData,
  loadRememberedUser,
  profileIdForEmail,
  resolvePrimaryChildId,
  reviewRewardRequestForChild,
  subscribeAppData,
  subscribeCloudQuests,
  syncFromSupabase,
  syncIsolatedChildFromSupabase,
  updateProfile,
  updateRewardRuleForChild,
} from '../../services/storageService';
import { AnalyticsSummary, buildLocalAnalytics, fetchParentAnalytics, withRealGameUsage } from '../../services/analyticsService';
import { isDemoActive } from '../../services/demoMode';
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

/**
 * Demo only: today's sample game apps stretched to cover the whole 7d / 30d range,
 * so "Top games" changes with the toggle exactly like a real account does.
 */
function demoRangeLogs<T extends { app_name: string; minutes_used: number }>(
  todayLogs: T[],
  days: { playtime_mins: number }[] | undefined,
  range: number,
): T[] {
  const todayTotal = todayLogs.reduce((s, l) => s + l.minutes_used, 0);
  const rangeTotal = (days ?? []).slice(-range).reduce((s, d) => s + (d.playtime_mins ?? 0), 0);
  if (todayTotal <= 0 || rangeTotal <= 0) return todayLogs;
  return todayLogs
    .map((l) => ({ ...l, minutes_used: Math.round((l.minutes_used / todayTotal) * rangeTotal) }))
    .sort((a, b) => b.minutes_used - a.minutes_used);
}

/** All Parent Mode state + actions, shared by the per-tab sections. */
/** Whole minutes since an ISO timestamp; null when there is none. */
function minutesSince(iso?: string): number | null {
  if (!iso) return null;
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t)) return null;
  return Math.max(0, Math.round((Date.now() - t) / 60000));
}

export function useParentDashboard({
  dailyLimitMins,
  childName = 'Little Bro',
  activeSection = 'dashboard',
  onLogOut,
  onParentPinChange,
  currentParentPin,
  selectedChildId = null,
  isChildPaired = false,
}: {
  dailyLimitMins: number;
  childName?: string;
  activeSection?: ParentSection;
  onLogOut?: () => void;
  onParentPinChange?: (pin: string) => void;
  /** The PIN that unlocks Guardian mode right now (what the PIN gate checks). */
  currentParentPin?: string;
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
  /** Top games summed over the selected 7d / 30d range (falls back to today). */
  const [rangeGameLogs, setRangeGameLogs] = useState<{ app_name: string; minutes_used: number }[]>([]);
  /** Real builds only: Usage Access not yet granted -> show the setup banner. */
  const [needsUsagePermission, setNeedsUsagePermission] = useState(false);
  /** Web / iOS / Expo Go show mock usage — label it so parents don't take it as real. */
  const isSampleUsage = isDemoActive();
  /**
   * Cloud-sourced usage (child on another phone): minutes since that phone last
   * reported, so a silent / switched-off tracker is visible. null age = no report today.
   */
  const [usageFromCloud, setUsageFromCloud] = useState(false);
  const [reportAgeMins, setReportAgeMins] = useState<number | null>(null);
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
  /** Monotonic sequence guard so stale async loads from Child A never overwrite Child B. */
  const refreshSeqRef = useRef(0);
  /** Whether the currently displayed `selectedChildId` is the single primary AppData child. */
  const isSelectedPrimaryRef = useRef(true);

  const refresh = useCallback(async () => {
    const seq = ++refreshSeqRef.current;
    // Pull live state from Supabase in read-only cloud mode so Parent Mode
    // reflects Child Mode creates/updates/deletes immediately and NEVER
    // revives or re-uploads quests that Child deleted.
    const data = await syncFromSupabase({ readOnlyCloud: true });
    if (seq !== refreshSeqRef.current) return;
    setArticles(data.articles);

    // Resolve the selected child's paired link and the SINGLE primary child owner.
    const parentId = await getOrCreateAccountId('parent');
    const paired = await getPairedChildrenForParent(parentId);
    if (seq !== refreshSeqRef.current) return;
    const pairedLink = paired.find((c) => c.childId === selectedChildId) ?? null;
    const primaryChildId = resolvePrimaryChildId(paired, data.profile);
    const isPrimary = !selectedChildId || selectedChildId === primaryChildId;
    isSelectedPrimaryRef.current = isPrimary;

    // Non-primary paired child: strictly read ONLY their own Gmail-linked cloud
    // profile / isolated record. Never share or wipe the primary child!
    if (!isPrimary && selectedChildId) {
      const child = await syncIsolatedChildFromSupabase(
        selectedChildId,
        pairedLink?.nickname,
        pairedLink?.email,
      );
      if (seq !== refreshSeqRef.current) return;
      setActiveDailyLimitMins(child.dailyLimitMins ?? 60);
      setQuests(child.quests);
      setSelectedQuest((prev) => (prev ? child.quests.find((q) => q.id === prev.id) ?? null : null));
      setRewards(activeRewardRules(child.rewards));
      setRewardRequests(child.rewardRequests);
      setRedemptions(child.redemptions);
      setCoins(child.stats.coins);
      setProfileChildName(pairedLink?.nickname ?? child.nickname ?? childName);
      setChildStreak(child.stats.streakDays);
      setChildXpBonus(child.stats.xpBonus);
      setChildAvatarGender(child.avatarGender ?? 'boy');
      setChildEquippedOutfit(child.equippedOutfit ?? 'default');
      // Non-primary children have no device-local game monitor — zeros, not guesses
      // (the sample demo shows illustrative minutes scaled to each child's limit).
      const childLimit = child.dailyLimitMins ?? 60;
      if (isDemoActive()) {
        setGameMinutes(await getTodayGameMinutes(childLimit));
        const demoLogs = await getTodayGameLogs(childLimit);
        setGameLogs(demoLogs);
        setRangeGameLogs(demoLogs);
      } else {
        // Real child on another phone: read the usage that phone uploaded today.
        const cloudUsage = await fetchGameUsageFromCloud(
          pairedLink?.email ? profileIdForEmail(pairedLink.email) : selectedChildId,
        );
        if (seq !== refreshSeqRef.current) return;
        setGameMinutes(cloudUsage?.totalMinutes ?? 0);
        setGameLogs(cloudUsage?.logs ?? []);
        const ranged = await fetchTopGamesForRange(
          pairedLink?.email ? profileIdForEmail(pairedLink.email) : selectedChildId,
          analyticsRange,
        );
        if (seq !== refreshSeqRef.current) return;
        setRangeGameLogs(ranged.length > 0 ? ranged : cloudUsage?.logs ?? []);
        setUsageFromCloud(true);
        setReportAgeMins(minutesSince(cloudUsage?.updatedAt));
      }
      if (isDemoActive()) setUsageFromCloud(false);
      setNeedsUsagePermission(false);
      const childCloudId = pairedLink?.email ? profileIdForEmail(pairedLink.email) : selectedChildId;
      const childSummary = await withRealGameUsage(
        buildLocalAnalytics(child.quests, child.redemptions, analyticsRange),
        childCloudId ?? selectedChildId,
        analyticsRange,
      );
      if (seq !== refreshSeqRef.current) return;
      if (isDemoActive()) {
        setRangeGameLogs(demoRangeLogs(await getTodayGameLogs(childLimit), childSummary?.days, analyticsRange));
      }
      setAnalytics(childSummary);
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
    if (pairedLink?.nickname) setProfileChildName(pairedLink.nickname);
    else if (data.profile.child_name) setProfileChildName(data.profile.child_name);
    setChildStreak(data.profile.streak_days ?? 0);
    setChildAvatarGender(data.profile.avatar_gender ?? 'boy');
    setChildEquippedOutfit(data.profile.equipped_outfit ?? 'default');
    setChildXpBonus(data.profile.xp_bonus ?? 0);
    // Game time source: sample numbers only in the demo; a paired child's own phone
    // upload; this phone's real tracker when nothing is paired (single-device use).
    // Never the web / iOS / Expo Go mock numbers for a real account.
    const primaryLink = pairedLink ?? paired.find((c) => c.childId === primaryChildId) ?? null;
    let todayMins = 0;
    let todayLogs: Awaited<ReturnType<typeof getTodayGameLogs>> = [];
    let cloudAge: number | null = null;
    let fromCloud = false;
    let rangeLogs: { app_name: string; minutes_used: number }[] = [];
    if (isDemoActive()) {
      todayMins = await getTodayGameMinutes(primaryLimit);
      todayLogs = await getTodayGameLogs(primaryLimit);
    } else if (primaryLink) {
      const cloudUsage = await fetchGameUsageFromCloud(
        primaryLink.email ? profileIdForEmail(primaryLink.email) : data.profile.id,
      );
      todayMins = cloudUsage?.totalMinutes ?? 0;
      todayLogs = (cloudUsage?.logs ?? []) as typeof todayLogs;
      cloudAge = minutesSince(cloudUsage?.updatedAt);
      fromCloud = true;
      rangeLogs = await fetchTopGamesForRange(
        primaryLink.email ? profileIdForEmail(primaryLink.email) : data.profile.id,
        analyticsRange,
      );
    } else if (isNativeMonitorAvailable()) {
      todayMins = await getTodayGameMinutes(primaryLimit);
      todayLogs = await getTodayGameLogs(primaryLimit);
    }
    // No cloud (offline / demo) or the RPC failed: summarise from the local quest list.
    const summary = await withRealGameUsage(
      (await fetchParentAnalytics(data.profile.id, analyticsRange)) ??
        buildLocalAnalytics(data.quests, data.redemptions ?? [], analyticsRange),
      primaryLink?.email ? profileIdForEmail(primaryLink.email) : data.profile.id,
      analyticsRange,
    );
    const needsPerm = isNativeMonitorAvailable() && !(await hasUsagePermission());
    if (seq !== refreshSeqRef.current) return;
    setGameMinutes(todayMins);
    setGameLogs(todayLogs);
    setRangeGameLogs(
      isDemoActive()
        ? demoRangeLogs(todayLogs, summary?.days, analyticsRange)
        : rangeLogs.length > 0
          ? rangeLogs
          : todayLogs,
    );
    setUsageFromCloud(fromCloud);
    setReportAgeMins(cloudAge);
    setAnalytics(summary);
    setNeedsUsagePermission(needsPerm);
  }, [analyticsRange, childName, dailyLimitMins, selectedChildId]);

  // Clear any open quest modal synchronously when switching between children so
  // Child A's detail modal can never linger on top of Child B's screen.
  const [lastSelectedChildId, setLastSelectedChildId] = useState(selectedChildId);
  if (lastSelectedChildId !== selectedChildId) {
    setLastSelectedChildId(selectedChildId);
    setSelectedQuest(null);
  }

  // Keep Parent view in live sync: initial pull, local AppData updates,
  // Supabase Realtime push on the `quests` table, AppState resume, and a
  // lightweight 5-second background poll as fallback if Realtime isn't enabled.
  useEffect(() => {
    void Promise.resolve().then(refresh);

    let unsubCloud = () => {};
    let active = true;
    void loadAppData().then(async (data) => {
      if (!active) return;
      const parentId = await getOrCreateAccountId('parent');
      const paired = await getPairedChildrenForParent(parentId);
      if (!active) return;
      const pairedLink = paired.find((c) => c.childId === selectedChildId) ?? null;
      const primaryChildId = resolvePrimaryChildId(paired, data.profile);
      const isPrimary = !selectedChildId || selectedChildId === primaryChildId;
      const cloudTargetId = pairedLink?.email
        ? profileIdForEmail(pairedLink.email)
        : isPrimary
          ? data.profile.id
          : selectedChildId;
      if (cloudTargetId) {
        unsubCloud = subscribeCloudQuests(cloudTargetId, () => {
          void refresh();
        });
      }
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
        const parentId = await getOrCreateAccountId('parent');
        const paired = await getPairedChildrenForParent(parentId);
        if (!active) return;
        const primaryChildId = resolvePrimaryChildId(paired, data.profile);
        const isPrimary = !selectedChildId || selectedChildId === primaryChildId;
        if (isPrimary) {
          setQuests(data.quests);
          setSelectedQuest((prev) => (prev ? data.quests.find((q) => q.id === prev.id) ?? null : null));
          setCoins(data.profile.coins);
          setRewards(activeRewardRules(data.rewards));
          setRewardRequests(data.rewardRequests ?? []);
          setRedemptions(data.redemptions ?? []);
        } else if (selectedChildId) {
          const child = await getChildData(selectedChildId);
          if (!active) return;
          setQuests(child.quests);
          setSelectedQuest((prev) => (prev ? child.quests.find((q) => q.id === prev.id) ?? null : null));
          setCoins(child.stats.coins);
          setRewards(activeRewardRules(child.rewards));
          setRewardRequests(child.rewardRequests);
          setRedemptions(child.redemptions);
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
  }, [refresh, selectedChildId]);

  // Tab switch should land at the top, not inherit the old scroll offset.
  useEffect(() => {
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [activeSection]);

  useEffect(() => {
    // Re-query when the user toggles 7-day / 30-day.
    let cancelled = false;
    loadAppData().then(async (data) => {
      const parentId = await getOrCreateAccountId('parent');
      const paired = await getPairedChildrenForParent(parentId);
      if (cancelled) return;
      const primaryChildId = resolvePrimaryChildId(paired, data.profile);
      const isPrimary = !selectedChildId || selectedChildId === primaryChildId;
      const link = paired.find((c) => c.childId === (selectedChildId ?? primaryChildId)) ?? null;
      if (!isPrimary && selectedChildId) {
        const child = await getChildData(selectedChildId);
        const childSummary = await withRealGameUsage(
          buildLocalAnalytics(child.quests, child.redemptions, analyticsRange),
          link?.email ? profileIdForEmail(link.email) : selectedChildId,
          analyticsRange,
        );
        if (!cancelled) setAnalytics(childSummary);
        return;
      }
      const summary = await withRealGameUsage(
        (await fetchParentAnalytics(data.profile.id, analyticsRange)) ??
          buildLocalAnalytics(data.quests, data.redemptions ?? [], analyticsRange),
        link?.email ? profileIdForEmail(link.email) : data.profile.id,
        analyticsRange,
      );
      if (!cancelled) setAnalytics(summary);
    });
    return () => {
      cancelled = true;
    };
  }, [analyticsRange, selectedChildId]);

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
    await addRewardRuleForChild(selectedChildId, isSelectedPrimaryRef.current, {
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
    const updated = await reviewRewardRequestForChild(
      selectedChildId,
      isSelectedPrimaryRef.current,
      requestId,
      decision,
      overrideCoins,
    );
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
    await deactivateRewardRuleForChild(selectedChildId, isSelectedPrimaryRef.current, ruleId);
    await refresh();
  };

  const editRuleCoins = async (ruleId: string, title: string, costCoins: number) => {
    await updateRewardRuleForChild(selectedChildId, isSelectedPrimaryRef.current, ruleId, { cost_coins: costCoins });
    await refresh();
    notice('RULE UPDATED', `"${title}" is now ${costCoins} coins.`, 'success');
  };

  const saveParentPin = async (): Promise<boolean> => {
    const data = await loadAppData();
    // Check against the PIN that actually unlocks Guardian mode; the local
    // profile copy can be stale or empty (other device, other account).
    const entered = currentPinInput.trim();
    const remembered = await loadRememberedUser();
    const rememberedPin = remembered?.role === 'parent' ? remembered.parentPin : undefined;
    const validPins = [currentParentPin, rememberedPin, data.profile.parent_pin].filter((p): p is string => Boolean(p));
    if (!validPins.includes(entered)) {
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
    notice('PIN UPDATED', 'Your 4-digit Guardian PIN has been updated.', 'success');
    return true;
  };

  const childLevel = getLevel(totalXpFromQuests(quests, childXpBonus)).level;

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
    rangeGameLogs,
    needsUsagePermission,
    setNeedsUsagePermission,
    isSampleUsage,
    usageFromCloud,
    reportAgeMins,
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
