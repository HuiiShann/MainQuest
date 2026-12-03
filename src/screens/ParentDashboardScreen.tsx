import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Alert,
  Image,
  Linking,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  ScrollViewInstance,
  Text,
  TextInput,
  View,
} from "react-native";
import { PixelBarChart } from "../components/PixelBarChart";
import { PixelCoin } from "../components/PixelCoin";
import {
  PixelButton,
  PixelCard,
  PixelIcon,
  PixelProgressBar,
  PixelSlot,
  usePixelStyles,
} from "../components/PixelCard";
import { AppTheme } from "../theme/pixelDarkTheme";
import { useAppTheme } from "../theme/ThemeContext";
import {
  ExpertArticle,
  Quest,
  Redemption,
  RewardRule,
} from "../types/database";
import { RESEARCH_DETAILS } from "../data/expertResearch";
import {
  addRewardRule,
  loadAppData,
  syncFromSupabase,
} from "../services/storageService";
import {
  AnalyticsSummary,
  fetchParentAnalytics,
} from "../services/analyticsService";
import {
  getTodayGameLogs,
  getTodayGameMinutes,
} from "../native/androidMonitor";

type AnalyticsRange = 7 | 30;
export type ParentSection =
  "dashboard" | "summary" | "reward" | "guides" | "settings";

export function ParentDashboardScreen({
  dailyLimitMins,
  childName = "Little Bro",
  activeSection = "dashboard",
  onLogOut,
}: {
  dailyLimitMins: number;
  childName?: string;
  activeSection?: ParentSection;
  onLogOut?: () => void;
}) {
  const theme = useAppTheme();
  const { hudTitleText, hudLabelText, hudValueText, bodyText, captionText } =
    usePixelStyles();
  const [quests, setQuests] = useState<Quest[]>([]);
  const [articles, setArticles] = useState<ExpertArticle[]>([]);
  const [rewards, setRewards] = useState<RewardRule[]>([]);
  const [redemptions, setRedemptions] = useState<Redemption[]>([]);
  const [coins, setCoins] = useState(0);
  const [gameMinutes, setGameMinutes] = useState(0);
  const [gameLogs, setGameLogs] = useState<
    { app_name: string; minutes_used: number }[]
  >([]);
  const [ruleTitle, setRuleTitle] = useState("");
  const [ruleCost, setRuleCost] = useState("");
  const [ruleMins, setRuleMins] = useState("");
  const [analyticsRange, setAnalyticsRange] = useState<AnalyticsRange>(7);
  const [analytics, setAnalytics] = useState<AnalyticsSummary | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  /** Dashboard quest list: first 8, expandable. */
  const [showAllQuests, setShowAllQuests] = useState(false);
  const scrollRef = useRef<ScrollViewInstance | null>(null);
  const [selectedQuest, setSelectedQuest] = useState<Quest | null>(null);
  const [proofLoadError, setProofLoadError] = useState(false);
  const [selectedArticle, setSelectedArticle] = useState<ExpertArticle | null>(
    null,
  );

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
      const summary = await fetchParentAnalytics(
        data.profile.id,
        analyticsRange,
      );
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
  const verified = quests.filter((q) => q.status === "verified");
  const homeworkRate = quests.length ? verified.length / quests.length : 0;
  // Discipline from the SELECTED RANGE's analytics, not today's local tally:
  // penalty for share of overtime days and for exceeding the daily average.
  const disciplineScore: number | null = analytics
    ? Math.max(
        0,
        Math.min(
          1,
          1 -
            (analytics.days.filter((d) => d.overtime_alerts > 0).length /
              Math.max(analytics.days.length, 1)) *
              0.5 -
            (Math.max(0, analytics.avg_daily_playtime_mins - dailyLimitMins) /
              Math.max(dailyLimitMins, 1)) *
              0.5,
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
        Alert.alert("CANNOT OPEN LINK", url);
      }
    } catch {
      Alert.alert(
        "CANNOT OPEN LINK",
        "Unable to open this reference link right now.",
      );
    }
  };

  const addRule = async () => {
    const cost = parseInt(ruleCost, 10);
    if (!ruleTitle.trim() || Number.isNaN(cost) || cost <= 0) {
      Alert.alert(
        "INVALID RULE",
        "Enter a reward title and a positive coin cost.",
      );
      return;
    }
    const mins = parseInt(ruleMins, 10);
    await addRewardRule({
      title: ruleTitle.trim(),
      cost_coins: cost,
      reward_type: Number.isNaN(mins) || mins <= 0 ? "real_world" : "playtime",
      playtime_mins: Number.isNaN(mins) || mins <= 0 ? null : mins,
      is_active: true,
    });
    setRuleTitle("");
    setRuleCost("");
    setRuleMins("");
    await refresh();
    Alert.alert("RULE ADDED", "New custom reward rule is now active.");
  };

  return (
    <ScrollView
      ref={(r: ScrollViewInstance | null) => {
        scrollRef.current = r;
      }}
      style={{ flex: 1, backgroundColor: theme.colors.canvas }}
      contentContainerStyle={{ padding: theme.spacing.md }}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={pullToRefresh}
          tintColor={theme.colors.diamond}
        />
      }
    >
      {/* Today's monitor */}
      {activeSection === "dashboard" ? (
        <PixelCard
          title="TODAY'S MONITOR"
          badge={overtime ? "OVERTIME ALERT" : "WITHIN LIMITS"}
          badgeColor={overtime ? theme.colors.redstone : theme.colors.emerald}
        >
          <PixelSlot>
            <View
              style={{ flexDirection: "row", justifyContent: "space-between" }}
            >
              <View>
                <Text style={hudLabelText}>TRACKED GAMING TODAY</Text>
                <Text
                  style={[
                    hudValueText,
                    {
                      color: overtime
                        ? theme.colors.redstone
                        : theme.colors.diamond,
                    },
                  ]}
                >
                  {gameMinutes} min
                </Text>
              </View>
              <View>
                <Text style={hudLabelText}>EARNED ALLOWANCE</Text>
                <Text style={[hudValueText, { color: theme.colors.gold }]}>
                  {dailyLimitMins} min
                </Text>
              </View>
            </View>
            {/* Single usage bar: used part fills diamond, remaining shows as the
              empty slot; overtime extends redstone past a gold limit notch. */}
            <View
              style={{ position: "relative", marginVertical: theme.spacing.xs }}
            >
              <View
                style={{
                  flexDirection: "row",
                  height: 12,
                  borderWidth: 1,
                  borderColor: theme.colors.outline,
                }}
              >
                {!overtime ? (
                  <>
                    <View
                      style={{
                        flex: Math.max(gameMinutes, 1),
                        backgroundColor: theme.colors.diamond,
                      }}
                    />
                    <View
                      style={{
                        flex: Math.max(dailyLimitMins - gameMinutes, 1),
                        backgroundColor: theme.colors.slotSurface,
                      }}
                    />
                  </>
                ) : (
                  <>
                    <View
                      style={{
                        flex: dailyLimitMins,
                        backgroundColor: theme.colors.diamond,
                      }}
                    />
                    <View
                      style={{
                        flex: Math.max(gameMinutes - dailyLimitMins, 1),
                        backgroundColor: theme.colors.redstone,
                      }}
                    />
                  </>
                )}
              </View>
              {/* Limit notch: pulled back 2px at the far end so it can't spill
                over the border when usage is under the limit (100%). */}
              <View
                style={{
                  position: "absolute",
                  top: -3,
                  bottom: -3,
                  left: overtime
                    ? `${(dailyLimitMins / Math.max(gameMinutes, dailyLimitMins)) * 100}%`
                    : `${Math.max(0, (dailyLimitMins / Math.max(gameMinutes, 1)) * 100 - 0.5)}%`,
                  width: 2,
                  backgroundColor: theme.colors.gold,
                }}
              />
            </View>
            <Text style={captionText}>
              {gameMinutes} / {dailyLimitMins} min
            </Text>
          </PixelSlot>
          {gameLogs.length > 0 ? (
            <PixelSlot>
              <Text style={[hudLabelText, { marginBottom: theme.spacing.xs }]}>
                GAME APPS TODAY
              </Text>
              {gameLogs.map((log, idx) => (
                <View
                  key={log.app_name}
                  style={{
                    flexDirection: "row",
                    justifyContent: "space-between",
                    alignItems: "center",
                    paddingVertical: theme.spacing.xs,
                    borderTopWidth: idx > 0 ? 1 : 0,
                    borderTopColor: theme.colors.outline,
                  }}
                >
                  <View style={{ flexDirection: "row", alignItems: "center" }}>
                    <PixelIcon
                      name="controller"
                      size={14}
                      style={{ marginRight: theme.spacing.xs }}
                    />
                    <Text style={bodyText}>{log.app_name}</Text>
                  </View>
                  <Text style={[bodyText, { color: theme.colors.gold }]}>
                    {log.minutes_used}m
                  </Text>
                </View>
              ))}
            </PixelSlot>
          ) : null}
          <PixelSlot>
            <View
              style={{
                flexDirection: "row",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: theme.spacing.xs,
              }}
            >
              <Text style={hudLabelText}>QUESTS</Text>
              <View style={{ flexDirection: "row", alignItems: "center" }}>
                <Text style={[hudLabelText, { color: theme.colors.emerald }]}>
                  {verified.length}/{quests.length}
                </Text>
                <PixelIcon name="check" size={12} style={{ marginLeft: 4 }} />
              </View>
            </View>
            {quests.length === 0 ? (
              <Text style={captionText}>No quests logged today yet.</Text>
            ) : (
              [...quests]
                .sort((a, b) => {
                  // Photo-bearing unreviewed first, then pending, then the rest.
                  // Sorting happens for both collapsed and expanded views so
                  // SHOW ALL never reorders the list.
                  const rank = (x: Quest) =>
                    x.proof_image_url && x.status !== "verified"
                      ? 0
                      : x.status === "pending"
                        ? 1
                        : 2;
                  return rank(a) - rank(b);
                })
                .slice(0, showAllQuests ? quests.length : 8)
                .map((q) => {
                  const statusIcon =
                    q.status === "verified"
                      ? "check"
                      : q.status === "rejected"
                        ? "cross"
                        : "question_mark";
                  const hasProof = Boolean(q.proof_image_url);
                  return (
                    <Pressable
                      key={q.id}
                      onPress={() => openQuestDetail(q)}
                      style={({ pressed }) => ({
                        flexDirection: "row",
                        justifyContent: "space-between",
                        alignItems: "center",
                        backgroundColor: pressed
                          ? theme.colors.cardSurface
                          : theme.colors.canvas,
                        borderWidth: 1,
                        borderColor: hasProof
                          ? theme.colors.diamondDeep
                          : theme.colors.outline,
                        paddingHorizontal: theme.spacing.sm,
                        paddingVertical: theme.spacing.xs,
                        marginTop: theme.spacing.xs,
                        ...(Platform.OS === "web"
                          ? ({ cursor: "pointer" } as object)
                          : null),
                      })}
                    >
                      <View style={{ flex: 1, marginRight: theme.spacing.sm }}>
                        <View
                          style={{ flexDirection: "row", alignItems: "center" }}
                        >
                          <PixelIcon
                            name={statusIcon}
                            size={12}
                            style={{ marginRight: theme.spacing.xs }}
                          />
                          <Text
                            style={[
                              captionText,
                              {
                                flex: 1,
                                color:
                                  q.status === "verified"
                                    ? theme.colors.emerald
                                    : q.status === "rejected"
                                      ? theme.colors.redstone
                                      : theme.colors.gold,
                              },
                            ]}
                            numberOfLines={2}
                          >
                            {q.title}
                          </Text>
                        </View>
                        <View
                          style={{
                            flexDirection: "row",
                            alignItems: "center",
                            marginTop: 3,
                          }}
                        >
                          <Text
                            style={[
                              hudLabelText,
                              { color: theme.colors.textMuted, marginRight: 5 },
                            ]}
                          >
                            {q.subject} ·
                          </Text>
                          <PixelCoin size={11} style={{ marginRight: 3 }} />
                          <Text
                            style={[
                              hudLabelText,
                              { color: theme.colors.textMuted },
                            ]}
                          >
                            {q.xp_coins} · +{q.reward_mins}m
                          </Text>
                        </View>
                      </View>
                      {hasProof ? (
                        <View
                          style={{
                            flexDirection: "row",
                            alignItems: "center",
                            backgroundColor: theme.colors.diamondTint,
                            borderWidth: 1,
                            borderColor: theme.colors.diamond,
                            paddingHorizontal: theme.spacing.xs,
                            paddingVertical: 2,
                          }}
                        >
                          <PixelIcon
                            name="photo"
                            size={11}
                            style={{ marginRight: 4 }}
                          />
                          <Text
                            style={[
                              hudLabelText,
                              { color: theme.colors.diamond },
                            ]}
                          >
                            VIEW
                          </Text>
                        </View>
                      ) : null}
                    </Pressable>
                  );
                })
            )}
            {quests.length > 8 ? (
              <PixelButton
                label={
                  showAllQuests ? "SHOW LESS" : `SHOW ALL (${quests.length})`
                }
                onPress={() => setShowAllQuests((v) => !v)}
                color={theme.colors.slotSurface}
                textStyle={{ color: theme.colors.textPrimary }}
                style={{ marginTop: theme.spacing.xs, marginBottom: 0 }}
              />
            ) : null}
            <Text
              style={[
                captionText,
                { color: theme.colors.textMuted, marginTop: theme.spacing.xs },
              ]}
            >
              Tap a quest to view its proof and AI feedback.
            </Text>
          </PixelSlot>
        </PixelCard>
      ) : null}

      {/* Weekly & monthly summary */}
      {activeSection === "summary" ? (
        <PixelCard
          title="WEEKLY & MONTHLY SUMMARY"
          badge="ANALYTICS"
          badgeColor={theme.colors.diamond}
        >
          {/* Segmented range control: two joined segments in one outline */}
          <View
            style={{
              flexDirection: "row",
              borderWidth: 2,
              borderColor: theme.colors.outline,
              marginBottom: theme.spacing.sm,
            }}
          >
            {([7, 30] as const).map((range, i) => {
              const active = analyticsRange === range;
              return (
                <Pressable
                  key={range}
                  onPress={() => setAnalyticsRange(range)}
                  accessibilityRole="tab"
                  accessibilityLabel={
                    range === 7 ? "7-day view" : "30-day view"
                  }
                  accessibilityState={{ selected: active }}
                  style={{
                    flex: 1,
                    paddingVertical: theme.spacing.sm,
                    alignItems: "center",
                    backgroundColor: active
                      ? theme.colors.diamond
                      : theme.colors.slotSurface,
                    borderLeftWidth: i > 0 ? 2 : 0,
                    borderLeftColor: theme.colors.outline,
                  }}
                >
                  <Text
                    style={{
                      fontFamily: theme.typography.mono,
                      fontSize: theme.typography.body,
                      fontWeight: "700",
                      color: active
                        ? theme.colors.onAccent
                        : theme.colors.textSecondary,
                    }}
                  >
                    {range === 7 ? "7-DAY VIEW" : "30-DAY VIEW"}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <PixelSlot>
            <Text style={hudLabelText}>HOMEWORK COMPLETION RATE</Text>
            <Text style={[hudValueText, { color: theme.colors.emerald }]}>
              {Math.round(
                (analytics ? analytics.completion_rate : homeworkRate) * 100,
              )}
              %
            </Text>
            <PixelProgressBar
              value={analytics ? analytics.quests_verified : verified.length}
              max={Math.max(
                analytics ? analytics.quests_total : quests.length,
                1,
              )}
              color={theme.colors.emerald}
            />
          </PixelSlot>
          {analytics ? (
            <>
              <PixelSlot>
                <View
                  style={{
                    flexDirection: "row",
                    justifyContent: "space-between",
                  }}
                >
                  <View>
                    <Text style={hudLabelText}>
                      QUESTS (LAST {analyticsRange} DAYS)
                    </Text>
                    <Text
                      style={[hudValueText, { color: theme.colors.emerald }]}
                    >
                      {analytics.quests_verified}/{analytics.quests_total}{" "}
                      VERIFIED
                    </Text>
                  </View>
                  <View>
                    <Text style={hudLabelText}>OVERTIME ALERTS</Text>
                    <Text
                      style={[
                        hudValueText,
                        {
                          color:
                            analytics.total_overtime_alerts > 0
                              ? theme.colors.redstone
                              : theme.colors.emerald,
                        },
                      ]}
                    >
                      {analytics.total_overtime_alerts}
                    </Text>
                  </View>
                </View>
              </PixelSlot>
              <PixelSlot>
                <Text style={hudLabelText}>
                  TOTAL GAMING ({analyticsRange} DAYS)
                </Text>
                <Text style={[hudValueText, { color: theme.colors.diamond }]}>
                  {analytics.total_playtime_mins} min
                </Text>
                <Text style={captionText}>
                  Avg {analytics.avg_daily_playtime_mins} min/day · limit{" "}
                  {dailyLimitMins} min/day
                </Text>
                <PixelProgressBar
                  value={Math.min(
                    analytics.avg_daily_playtime_mins,
                    dailyLimitMins,
                  )}
                  max={dailyLimitMins}
                  color={
                    analytics.avg_daily_playtime_mins > dailyLimitMins
                      ? theme.colors.redstone
                      : theme.colors.diamond
                  }
                />
              </PixelSlot>
              <PixelSlot>
                <Text style={hudLabelText}>
                  DAILY PLAYTIME (LAST {Math.min(analyticsRange, 14)} DAYS)
                </Text>
                <PixelBarChart
                  items={analytics.days
                    .slice(-Math.min(analyticsRange, 14))
                    .map((d) => ({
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
                {analytics.days
                  .slice(-Math.min(analyticsRange, 14))
                  .map((d) => {
                    const isOver = d.overtime_alerts > 0;
                    return (
                      <View
                        key={d.day}
                        style={{
                          flexDirection: "row",
                          alignItems: "center",
                          justifyContent: "space-between",
                          backgroundColor: isOver
                            ? theme.colors.redstoneTint
                            : undefined,
                          paddingHorizontal: isOver ? theme.spacing.xs : 0,
                          paddingVertical: isOver ? 3 : 2,
                          marginTop: 2,
                        }}
                      >
                        <View
                          style={{ flexDirection: "row", alignItems: "center" }}
                        >
                          {isOver ? (
                            <PixelIcon
                              name="cross"
                              size={11}
                              style={{ marginRight: theme.spacing.xs }}
                            />
                          ) : null}
                          <Text style={captionText}>{d.day.slice(5)}</Text>
                        </View>
                        <Text
                          style={[
                            captionText,
                            {
                              color: isOver
                                ? theme.colors.textPrimary
                                : theme.colors.textSecondary,
                            },
                          ]}
                        >
                          {d.playtime_mins}m · {d.quests_verified}/
                          {d.quests_total} quests
                        </Text>
                      </View>
                    );
                  })}
              </PixelSlot>
            </>
          ) : (
            <Text style={captionText}>
              Cloud analytics unavailable (offline or not configured) — showing
              all-time local stats.
            </Text>
          )}
          <PixelSlot>
            <Text style={hudLabelText}>SCREEN-TIME DISCIPLINE SCORE</Text>
            {disciplineScore === null ? (
              <Text style={[captionText, { color: theme.colors.textMuted }]}>
                — (needs cloud data)
              </Text>
            ) : (
              <>
                <Text style={[hudValueText, { color: theme.colors.diamond }]}>
                  {Math.round(disciplineScore * 100)}/100
                </Text>
                <PixelProgressBar
                  value={disciplineScore * 100}
                  max={100}
                  color={theme.colors.diamond}
                />
              </>
            )}
          </PixelSlot>
          <View style={{ flexDirection: "row", alignItems: "center" }}>
            <Text style={[captionText, { marginRight: 5 }]}>
              Current coin balance:
            </Text>
            <PixelCoin size={16} style={{ marginRight: 4 }} />
            <Text style={[captionText, { color: theme.colors.gold }]}>
              {coins}
            </Text>
          </View>
        </PixelCard>
      ) : null}

      {/* Custom reward rules */}
      {activeSection === "reward" ? (
        <PixelCard
          icon="present"
          title="CUSTOM REWARD RULES"
          badge={`${rewards.length} ACTIVE`}
          badgeColor={theme.colors.gold}
        >
          {rewards.map((rule) => (
            <PixelSlot key={rule.id}>
              <View
                style={{
                  flexDirection: "row",
                  justifyContent: "space-between",
                  alignItems: "center",
                }}
              >
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    flex: 1,
                  }}
                >
                  <PixelIcon
                    name={rule.reward_type === "playtime" ? "timer" : "present"}
                    size={14}
                    style={{ marginRight: theme.spacing.xs }}
                  />
                  <Text
                    style={[
                      bodyText,
                      { flex: 1, color: theme.colors.textPrimary },
                    ]}
                    numberOfLines={2}
                  >
                    {rule.title}
                  </Text>
                </View>
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    marginLeft: theme.spacing.sm,
                  }}
                >
                  <Text
                    style={[hudValueText, { fontSize: 14, marginRight: 4 }]}
                  >
                    {rule.cost_coins}
                  </Text>
                  <PixelCoin size={14} />
                </View>
              </View>
              {rule.reward_type === "playtime" && rule.playtime_mins ? (
                <Text style={captionText}>
                  Unlocks +{rule.playtime_mins} game minutes
                </Text>
              ) : (
                <Text style={captionText}>Real-world reward</Text>
              )}
            </PixelSlot>
          ))}
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              marginTop: theme.spacing.sm,
              marginBottom: theme.spacing.xs,
            }}
          >
            <PixelIcon
              name="present"
              size={14}
              style={{ marginRight: theme.spacing.xs }}
            />
            <Text style={hudLabelText}>ADD NEW RULE</Text>
          </View>
          <Text
            style={[
              captionText,
              { color: theme.colors.textMuted, marginBottom: theme.spacing.xs },
            ]}
          >
            REWARD NAME
          </Text>
          <TextInput
            value={ruleTitle}
            onChangeText={setRuleTitle}
            placeholder="Ice cream trip"
            placeholderTextColor={theme.colors.textMuted}
            style={[bodyText, slotInputStyle(theme)]}
          />
          <Text
            style={[
              captionText,
              {
                color: theme.colors.textMuted,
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
            placeholderTextColor={theme.colors.textMuted}
            keyboardType="number-pad"
            style={[bodyText, slotInputStyle(theme)]}
          />
          <Text
            style={[
              captionText,
              {
                color: theme.colors.textMuted,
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
            placeholderTextColor={theme.colors.textMuted}
            keyboardType="number-pad"
            style={[bodyText, slotInputStyle(theme)]}
          />
          <PixelButton
            icon="present"
            label="ADD REWARD RULE"
            onPress={addRule}
            color={theme.colors.gold}
          />
        </PixelCard>
      ) : null}

      {/* Recent reward redemptions — what the child actually claimed */}
      {activeSection === "reward" ? (
        <PixelCard
          icon="coins"
          title="RECENT REDEMPTIONS"
          badge={`${redemptions.length} TOTAL`}
          badgeColor={theme.colors.enchanted}
        >
          {redemptions.length === 0 ? (
            <Text style={captionText}>No rewards redeemed yet.</Text>
          ) : (
            redemptions.slice(0, 10).map((r) => (
              <PixelSlot key={r.id}>
                <View
                  style={{
                    flexDirection: "row",
                    justifyContent: "space-between",
                    alignItems: "center",
                  }}
                >
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      flex: 1,
                    }}
                  >
                    <PixelIcon
                      name={r.reward_type === "playtime" ? "timer" : "present"}
                      size={14}
                      style={{ marginRight: theme.spacing.xs }}
                    />
                    <Text
                      style={[
                        bodyText,
                        { flex: 1, color: theme.colors.textPrimary },
                      ]}
                      numberOfLines={2}
                    >
                      {r.title}
                    </Text>
                  </View>
                  <Text
                    style={[
                      hudLabelText,
                      {
                        color: theme.colors.textMuted,
                        marginLeft: theme.spacing.sm,
                      },
                    ]}
                  >
                    {r.created_at.slice(0, 10)}
                  </Text>
                </View>
                <Text
                  style={[
                    captionText,
                    { color: theme.colors.gold, marginTop: 2 },
                  ]}
                >
                  -{r.cost_coins} coins
                  {r.reward_type === "playtime" && r.playtime_mins
                    ? ` · +${r.playtime_mins} game mins`
                    : ""}
                </Text>
              </PixelSlot>
            ))
          )}
        </PixelCard>
      ) : null}

      {/* Expert research */}
      {activeSection === "guides" ? (
        <PixelCard
          title="EXPERT RESEARCH & GUIDES"
          badge={`${articles.length} STUDIES`}
          badgeColor={theme.colors.enchanted}
        >
          <Text
            style={[
              captionText,
              { color: theme.colors.textMuted, marginBottom: theme.spacing.sm },
            ]}
          >
            Peer-reviewed studies and clinical guidance. Tap any card to read
            the full findings and parent action steps.
          </Text>
          {articles.map((article) => (
            <Pressable
              key={article.id}
              onPress={() => setSelectedArticle(article)}
              style={({ pressed }) => ({
                opacity: pressed ? 0.85 : 1,
                ...(Platform.OS === "web"
                  ? ({ cursor: "pointer" } as object)
                  : null),
              })}
            >
              <PixelSlot>
                <View
                  style={{
                    flexDirection: "row",
                    justifyContent: "space-between",
                    marginBottom: 4,
                  }}
                >
                  <View
                    style={{
                      backgroundColor: theme.colors.enchantedTint,
                      paddingHorizontal: theme.spacing.xs,
                    }}
                  >
                    <Text
                      style={[hudLabelText, { color: theme.colors.enchanted }]}
                    >
                      {article.category}
                    </Text>
                  </View>
                  <Text style={captionText}>
                    {article.read_time_mins} min read
                  </Text>
                </View>
                <Text
                  style={[
                    hudTitleText,
                    {
                      fontSize: theme.typography.body,
                      lineHeight: 19,
                      marginBottom: 4,
                    },
                  ]}
                >
                  {article.title}
                </Text>
                <Text
                  style={[
                    captionText,
                    { color: theme.colors.textSecondary, marginBottom: 4 },
                  ]}
                  numberOfLines={3}
                >
                  {article.summary}
                </Text>
                <View
                  style={{
                    flexDirection: "row",
                    justifyContent: "space-between",
                    alignItems: "center",
                  }}
                >
                  <Text
                    style={[
                      captionText,
                      { flex: 1, color: theme.colors.textMuted },
                    ]}
                    numberOfLines={1}
                  >
                    — {article.source_org}
                  </Text>
                  <Text
                    style={[
                      hudLabelText,
                      {
                        color: theme.colors.diamond,
                        marginLeft: theme.spacing.sm,
                      },
                    ]}
                  >
                    READ DETAIL ▸
                  </Text>
                </View>
              </PixelSlot>
            </Pressable>
          ))}
        </PixelCard>
      ) : null}

      {/* Settings */}
      {activeSection === "settings" ? (
        <PixelCard
          title="PARENT SETTINGS"
          badge="APP"
          badgeColor={theme.colors.enchanted}
        >
          <PixelSlot>
            <Text style={hudLabelText}>MANAGED CHILD PROFILE</Text>
            <Text style={bodyText}>{childName}</Text>
          </PixelSlot>
          <PixelSlot>
            <Text style={hudLabelText}>DAILY GAME LIMIT</Text>
            <Text style={[hudValueText, { color: theme.colors.gold }]}>
              {dailyLimitMins} min
            </Text>
          </PixelSlot>
          {onLogOut ? (
            <PixelButton
              label="LOG OUT"
              onPress={onLogOut}
              color={theme.colors.redstone}
              style={{ marginBottom: 0 }}
            />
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
        <View
          style={{
            flex: 1,
            backgroundColor: theme.colors.overlayScrim,
            justifyContent: "center",
            padding: theme.spacing.md,
          }}
        >
          {selectedQuest ? (
            <PixelCard
              title="HOMEWORK PROOF"
              badge={selectedQuest.status.toUpperCase()}
              badgeColor={
                selectedQuest.status === "verified"
                  ? theme.colors.emerald
                  : selectedQuest.status === "rejected"
                    ? theme.colors.redstone
                    : theme.colors.gold
              }
              style={{ marginBottom: 0, maxHeight: "88%" }}
            >
              <ScrollView>
                <PixelSlot>
                  <Text
                    style={[hudTitleText, { fontSize: theme.typography.body }]}
                  >
                    {selectedQuest.title}
                  </Text>
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      marginTop: 4,
                    }}
                  >
                    <Text
                      style={[
                        captionText,
                        { color: theme.colors.textSecondary, marginRight: 5 },
                      ]}
                    >
                      {selectedQuest.subject} ·
                    </Text>
                    <PixelCoin size={13} style={{ marginRight: 4 }} />
                    <Text
                      style={[
                        captionText,
                        { color: theme.colors.textSecondary },
                      ]}
                    >
                      {selectedQuest.xp_coins} coins · +
                      {selectedQuest.reward_mins} mins
                    </Text>
                  </View>
                </PixelSlot>

                <PixelSlot>
                  <Text
                    style={[hudLabelText, { marginBottom: theme.spacing.xs }]}
                  >
                    CHILD SNAPSHOT
                  </Text>
                  {selectedQuest.proof_image_url && !proofLoadError ? (
                    <Image
                      source={{ uri: selectedQuest.proof_image_url }}
                      resizeMode="contain"
                      onError={() => setProofLoadError(true)}
                      style={{
                        width: "100%",
                        height: 260,
                        backgroundColor: theme.colors.canvas,
                        borderWidth: 2,
                        borderColor: theme.colors.outline,
                      }}
                    />
                  ) : (
                    <View
                      style={{
                        height: 140,
                        backgroundColor: theme.colors.canvas,
                        borderWidth: 2,
                        borderColor: theme.colors.outline,
                        justifyContent: "center",
                        alignItems: "center",
                        padding: theme.spacing.md,
                      }}
                    >
                      <Text
                        style={[
                          captionText,
                          {
                            textAlign: "center",
                            color: theme.colors.textMuted,
                          },
                        ]}
                      >
                        {proofLoadError
                          ? "Photo could not load on this device (saved locally on the child device or offline)."
                          : "No homework photo snapped for this quest yet."}
                      </Text>
                    </View>
                  )}
                </PixelSlot>

                {selectedQuest.ai_feedback ? (
                  <PixelSlot>
                    <Text
                      style={[
                        hudLabelText,
                        { color: theme.colors.enchanted, marginBottom: 2 },
                      ]}
                    >
                      AI VERIFICATION NOTE
                    </Text>
                    <Text style={captionText}>{selectedQuest.ai_feedback}</Text>
                  </PixelSlot>
                ) : null}
              </ScrollView>

              <PixelButton
                label="✕ CLOSE"
                onPress={() => setSelectedQuest(null)}
                color={theme.colors.slotSurface}
                textStyle={{ color: theme.colors.textPrimary }}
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
        <View
          style={{
            flex: 1,
            backgroundColor: theme.colors.overlayScrim,
            justifyContent: "center",
            padding: theme.spacing.md,
          }}
        >
          {selectedArticle
            ? (() => {
                const detail = RESEARCH_DETAILS[selectedArticle.id];
                return (
                  <PixelCard
                    title={selectedArticle.category.toUpperCase()}
                    badge={`${selectedArticle.read_time_mins} MIN READ`}
                    badgeColor={theme.colors.enchanted}
                    style={{ marginBottom: 0, maxHeight: "88%" }}
                  >
                    <ScrollView>
                      <PixelSlot>
                        <Text
                          style={[
                            hudTitleText,
                            {
                              fontSize: 16,
                              lineHeight: 22,
                              color: theme.colors.gold,
                            },
                          ]}
                        >
                          {selectedArticle.title}
                        </Text>
                        <Text
                          style={[
                            captionText,
                            {
                              color: theme.colors.diamond,
                              marginTop: theme.spacing.xs,
                            },
                          ]}
                        >
                          {detail?.citation ?? selectedArticle.source_org}
                        </Text>
                      </PixelSlot>

                      <PixelSlot>
                        <Text
                          style={[
                            hudLabelText,
                            {
                              color: theme.colors.textSecondary,
                              marginBottom: 4,
                            },
                          ]}
                        >
                          OVERVIEW
                        </Text>
                        <Text style={[bodyText, { lineHeight: 20 }]}>
                          {selectedArticle.summary}
                        </Text>
                      </PixelSlot>

                      {detail?.keyFindings?.length ? (
                        <PixelSlot>
                          <Text
                            style={[
                              hudLabelText,
                              { color: theme.colors.emerald, marginBottom: 4 },
                            ]}
                          >
                            KEY RESEARCH FINDINGS
                          </Text>
                          {detail.keyFindings.map((finding, idx) => (
                            <Text
                              key={idx}
                              style={[
                                captionText,
                                {
                                  color: theme.colors.textPrimary,
                                  lineHeight: 18,
                                  marginBottom: 4,
                                },
                              ]}
                            >
                              • {finding}
                            </Text>
                          ))}
                        </PixelSlot>
                      ) : null}

                      {detail?.parentTakeaways?.length ? (
                        <PixelSlot>
                          <Text
                            style={[
                              hudLabelText,
                              { color: theme.colors.gold, marginBottom: 4 },
                            ]}
                          >
                            WHAT PARENTS CAN DO
                          </Text>
                          {detail.parentTakeaways.map((tip, idx) => (
                            <View
                              key={idx}
                              style={{
                                flexDirection: "row",
                                alignItems: "flex-start",
                                marginBottom: 4,
                              }}
                            >
                              <PixelIcon
                                name="check"
                                size={11}
                                style={{
                                  marginRight: theme.spacing.xs,
                                  marginTop: 3,
                                }}
                              />
                              <Text
                                style={[
                                  captionText,
                                  {
                                    flex: 1,
                                    color: theme.colors.textSecondary,
                                    lineHeight: 18,
                                  },
                                ]}
                              >
                                {tip}
                              </Text>
                            </View>
                          ))}
                        </PixelSlot>
                      ) : null}
                    </ScrollView>

                    <View
                      style={{
                        flexDirection: "row",
                        marginTop: theme.spacing.sm,
                      }}
                    >
                      {detail?.sourceUrl ? (
                        <View
                          style={{ flex: 1, marginRight: theme.spacing.sm }}
                        >
                          <PixelButton
                            label="🔗 SOURCE"
                            onPress={() =>
                              void openArticleUrl(detail.sourceUrl)
                            }
                            color={theme.colors.diamond}
                            style={{ marginBottom: 0 }}
                          />
                        </View>
                      ) : null}
                      <View style={{ flex: 1 }}>
                        <PixelButton
                          label="✕ CLOSE"
                          onPress={() => setSelectedArticle(null)}
                          color={theme.colors.slotSurface}
                          textStyle={{ color: theme.colors.textPrimary }}
                          style={{ marginBottom: 0 }}
                        />
                      </View>
                    </View>
                  </PixelCard>
                );
              })()
            : null}
        </View>
      </Modal>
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
