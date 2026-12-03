import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Modal, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import {
  PixelButton,
  PixelCard,
  PixelIcon,
  PixelSlot,
  subjectTone,
  usePixelStyles,
} from '../components/PixelCard';
import { Chip, Panel, Slot, HudBar, HudButton } from '../components/hud';
import {
  AnimatedPixelCoin,
  AnimatedPixelFire,
  AnimatedPixelGem,
  AnimatedPixelHourglass,
} from '../components/PixelStatIcons';
import { IconBook, IconFlask, IconScroll } from '../components/pixelIcons';
import { colors, type as typeStyles } from '../theme/hudTheme';
import { StudentAvatar, AvatarVariant } from '../components/StudentAvatar';
import { DailyCheckInModal } from '../components/DailyCheckInModal';
import { useAppTheme } from '../theme/ThemeContext';
import { Quest } from '../types/database';
import { GeneratedQuest, breakdownHomework, normalizeSubject, verifyHomeworkPhoto } from '../services/ilmuAi';
import {
  addQuests,
  awardCoinsAndMinutes,
  deleteQuest,
  loadAppData,
  syncPlaytimeToBackend,
  updateQuest,
  uploadHomeworkProof,
} from '../services/storageService';
import {
  getTodayGameMinutes,
  setFocusDoNotDisturb,
  triggerOvertimeLockOverlay,
} from '../native/androidMonitor';

const FOCUS_SECONDS = 25 * 60;

const SUBJECT_ORDER = ['Math', 'English', 'Science', 'General'] as const;

function formatClock(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60).toString().padStart(2, '0');
  const s = Math.floor(totalSeconds % 60).toString().padStart(2, '0');
  return `${m}:${s}`;
}

export const ChildQuestScreen = function ChildQuestScreen(
  {
    childName,
    dailyLimitMins,
    view = 'full',
    avatarVariant = 'male',
    onNavigateToTimer,
    onNavigateToReward,
  }: {
    childName: string;
    dailyLimitMins: number;
    /** 'full' = dashboard (quests + forge); 'timer' = shield controls only. */
    view?: 'full' | 'timer';
    /** Hero avatar shown in the dashboard HUD (owned by App). */
    avatarVariant?: AvatarVariant;
    /** GAME TIME stat tap → jump to the TIMER tab. */
    onNavigateToTimer?: () => void;
    /** Coin button tap → jump to the REWARD store. */
    onNavigateToReward?: () => void;
  }
) {
  const theme = useAppTheme();
  const { hudLabelText, hudValueText, bodyText, captionText } = usePixelStyles();
  const [coins, setCoins] = useState(0);
  const [unlockedSeconds, setUnlockedSeconds] = useState(0);
  const [streakDays, setStreakDays] = useState(0);
  const [quests, setQuests] = useState<Quest[]>([]);

  const [homeworkInput, setHomeworkInput] = useState('');
  const [homeworkPhotoBase64, setHomeworkPhotoBase64] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  /** Staged proof photos (base64 + local uri for upload), keyed by quest id. */
  const [stagedProofs, setStagedProofs] = useState<Record<string, { base64: string; uri: string }[]>>({});
  const [verifyingQuestId, setVerifyingQuestId] = useState<string | null>(null);
  /** 0–100 fake-but-smooth progress shown while a verification request runs. */
  const [verifyProgress, setVerifyProgress] = useState(0);
  const [snappingQuestId, setSnappingQuestId] = useState<string | null>(null);
  const [pickingQuestId, setPickingQuestId] = useState<string | null>(null);
  const [collapsedFolders, setCollapsedFolders] = useState<Record<string, boolean>>({});

  const toggleFolder = (subject: string) => {
    setCollapsedFolders((prev) => ({ ...prev, [subject]: !prev[subject] }));
  };

  // ---------------- Quest edit / delete state ----------------
  const [editingQuestId, setEditingQuestId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editSubject, setEditSubject] = useState('General');
  const [editCoins, setEditCoins] = useState('10');
  const [editMins, setEditMins] = useState('5');

  const [focusVisible, setFocusVisible] = useState(false);
  const [focusSeconds, setFocusSeconds] = useState(FOCUS_SECONDS);
  const [gameTimerVisible, setGameTimerVisible] = useState(false);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  /** Dashboard ScrollView ref — QUESTS DONE taps scroll to the quest log. */
  const scrollViewRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  /** Measured y-offset of the TODAY'S QUEST LOG card (set via onLayout). */
  const questLogYRef = useRef(0);
  const [checkInModalVisible, setCheckInModalVisible] = useState(false);
  /** Days in the current calendar month (streak stat denominator). */
  const daysInMonth = new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0).getDate();

  const refresh = useCallback(async () => {
    const data = await loadAppData();
    setCoins(data.profile.coins);
    setStreakDays(data.profile.streak_days);
    setQuests(data.quests);
    setUnlockedSeconds(Math.round(data.profile.unlocked_playtime_mins * 60));
    // Prime today's usage so the overtime flag fetch stays warm for this screen.
    await getTodayGameMinutes(dailyLimitMins);
  }, [dailyLimitMins]);

  useEffect(() => {
    void Promise.resolve().then(refresh);
  }, [refresh]);

  const stopTimers = () => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  };

  useEffect(() => stopTimers, []);

  // ---------------- Verification progress ticker ----------------
  // Creeps toward 90% while the AI request runs, then verifyProof sets 100%
  // in its finally block. Uses 250ms ticks with decreasing increments so the
  // bar feels smooth without promising real progress.
  useEffect(() => {
    if (!verifyingQuestId) return;
    // Creeps toward 90% while the AI request runs; verifyProof seeds 5% at
    // submit time and sets 100% in its finally block.
    const ticker = setInterval(() => {
      setVerifyProgress((prev) => (prev < 90 ? prev + Math.max(1, Math.round((90 - prev) / 12)) : prev));
    }, 250);
    return () => clearInterval(ticker);
  }, [verifyingQuestId]);

  // ---------------- Focus lock ----------------
  const startFocusLock = () => {
    setFocusSeconds(FOCUS_SECONDS);
    setFocusVisible(true);
    setFocusDoNotDisturb(true);
  };

  useEffect(() => {
    if (!focusVisible) return;
    intervalRef.current = setInterval(() => {
      setFocusSeconds((prev) => {
        if (prev <= 1) {
          stopTimers();
          setFocusVisible(false);
          setFocusDoNotDisturb(false);
          Alert.alert('✨ FOCUS COMPLETE', 'Focus lock finished. Great discipline, hero!');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return stopTimers;
  }, [focusVisible]);

  const endFocusEarly = () => {
    stopTimers();
    setFocusVisible(false);
    setFocusDoNotDisturb(false);
  };

  // ---------------- Game time countdown ----------------
  const startGameTime = () => {
    if (unlockedSeconds <= 0) {
      Alert.alert('NO GAME TIME', 'Earn game minutes by completing homework quests first!');
      return;
    }
    setGameTimerVisible(true);
    intervalRef.current = setInterval(() => {
      setUnlockedSeconds((prev) => {
        if (prev <= 1) {
          stopTimers();
          setGameTimerVisible(false);
          void finishGameSession(1);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  };

  const stopGameTime = () => {
    stopTimers();
    setGameTimerVisible(false);
    if (unlockedSeconds > 0) {
      void finishGameSession(1);
    }
  };

  // Floating TIMER button entry point: choose focus lock or game time.
  /**
   * A game session just burned `minutesSpent` of the balance: report it to the
   * backend (playtime_logs + balance deduction + overtime flag via RPC) so
   * Parent Mode and other devices see it, then trigger the lock overlay when
   * the balance is exhausted. No-op backend-wise when offline.
   */
  const finishGameSession = async (minutesSpent: number) => {
    const result = await syncPlaytimeToBackend('com.mainquest.playtime', 'MainQuest Game Time', minutesSpent);
    await refresh();
    if (result?.should_lock) {
      triggerOvertimeLockOverlay(childName);
    }
  };

  // ---------------- Homework quests ----------------
  const generateQuests = async () => {
    if (!homeworkInput.trim() && !homeworkPhotoBase64) {
      Alert.alert('INPUT NEEDED', 'Type the homework list or snap a photo of it first.');
      return;
    }
    setGenerating(true);
    try {
      const generated: GeneratedQuest[] = await breakdownHomework(
        homeworkInput.trim(),
        homeworkPhotoBase64 ?? undefined,
      );
      await addQuests(
        generated.map((g) => ({
          title: g.title,
          subject: g.subject,
          xp_coins: g.xp_coins,
          reward_mins: g.reward_mins,
          due_date: null,
        })),
      );
      setHomeworkInput('');
      setHomeworkPhotoBase64(null);
      await refresh();
      Alert.alert('QUESTS FORGED!', `${generated.length} new homework quests added to your log.`);
    } catch {
      Alert.alert('FORGE FAILED', 'Could not generate quests. Try again.');
    } finally {
      setGenerating(false);
    }
  };

  // ---------------- Snap homework list ----------------
  const snapHomeworkList = async () => {
    try {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      let result = await ImagePicker.launchCameraAsync({
        quality: 0.5,
        base64: true,
        exif: false,
      });
      if (result.canceled && !permission.granted) {
        // No camera permission (e.g. web) — pick from the library instead.
        result = await ImagePicker.launchImageLibraryAsync({ quality: 0.5, base64: true });
      }
      if (result.canceled || !result.assets?.[0]) {
        return;
      }
      const base64 = result.assets[0].base64;
      if (!base64) {
        Alert.alert('SNAP FAILED', 'Could not read image data. Retake the photo.');
        return;
      }
      setHomeworkPhotoBase64(base64);
    } catch {
      Alert.alert('SNAP FAILED', 'Something went wrong. Try snapping again.');
    }
  };

  // ---------------- Proof photo staging ----------------
  // Photos are staged on the quest first; AI verification only runs when the
  // child taps "VERIFY PROOF", so they can attach multiple pages and retake
  // any staged shot before submitting.

  const snapProof = async (quest: Quest) => {
    setSnappingQuestId(quest.id);
    try {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      let result = await ImagePicker.launchCameraAsync({
        quality: 0.5,
        base64: true,
        exif: false,
      });
      if (result.canceled) {
        if (!permission.granted) {
          // No camera permission (e.g. web/simulator) — try library instead.
          result = await ImagePicker.launchImageLibraryAsync({ quality: 0.5, base64: true });
        }
      }
      if (result.canceled || !result.assets?.[0]) {
        return;
      }
      const asset = result.assets[0];
      const base64 = asset.base64;
      if (!base64) {
        Alert.alert('SNAP FAILED', 'Could not read image data. Retake the photo.');
        return;
      }
      // Stage the photo — verification happens only on explicit submit.
      setStagedProofs((prev) => ({
        ...prev,
        [quest.id]: [...(prev[quest.id] ?? []), { base64, uri: asset.uri }],
      }));
    } catch {
      Alert.alert('SNAP FAILED', 'Something went wrong. Try snapping again.');
    } finally {
      setSnappingQuestId(null);
    }
  };

  const pickProofFromLibrary = async (quest: Quest) => {
    setPickingQuestId(quest.id);
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        quality: 0.5,
        base64: true,
        selectionLimit: 0, // allow multi-select where the platform supports it
        exif: false,
      });
      if (result.canceled || !result.assets?.length) {
        return;
      }
      const additions = result.assets
        .filter((a) => a.base64)
        .map((a) => ({ base64: a.base64 as string, uri: a.uri }));
      if (additions.length === 0) {
        Alert.alert('PICK FAILED', 'Could not read image data. Try again.');
        return;
      }
      setStagedProofs((prev) => ({
        ...prev,
        [quest.id]: [...(prev[quest.id] ?? []), ...additions],
      }));
    } catch {
      Alert.alert('PICK FAILED', 'Something went wrong. Try picking again.');
    } finally {
      setPickingQuestId(null);
    }
  };

  const removeStagedProof = (questId: string, index: number) => {
    setStagedProofs((prev) => ({
      ...prev,
      [questId]: (prev[questId] ?? []).filter((_, i) => i !== index),
    }));
  };

  const clearStagedProofs = (questId: string) => {
    setStagedProofs((prev) => ({ ...prev, [questId]: [] }));
  };

  /** Send ALL staged photos for this quest to the AI in one check. */
  const verifyProof = async (quest: Quest) => {
    const staged = stagedProofs[quest.id] ?? [];
    if (staged.length === 0) {
      Alert.alert('NO PROOF YET', 'Snap or pick at least one photo of your work first.');
      return;
    }
    setVerifyingQuestId(quest.id);
    setVerifyProgress(5);
    try {
      const outcome = await verifyHomeworkPhoto(
        quest.title,
        staged.map((p) => p.base64),
      );
      const verdict = outcome.result;
      const sourceNote =
        outcome.source === 'offline-fallback'
          ? '\n\n(Offline check — AI was unreachable, graded locally.)'
          : outcome.source === 'ai-text-fallback'
            ? '\n\n(Verified without vision — the AI model could not see the photos.)'
            : '';
      // Upload the last photo for the cloud proof record (local-first storage).
      const lastPhoto = staged[staged.length - 1];
      const proofUrl = await uploadHomeworkProof(lastPhoto.uri, quest.id, lastPhoto.base64);
      await updateQuest(quest.id, {
        status: verdict.verified ? 'verified' : 'rejected',
        proof_image_url: proofUrl,
        ai_feedback: verdict.feedback,
      });
      if (verdict.verified) {
        await awardCoinsAndMinutes(quest.xp_coins, quest.reward_mins);
        clearStagedProofs(quest.id);
        await refresh();
        Alert.alert(
          'QUEST VERIFIED!',
          `${verdict.feedback}${sourceNote}\n\n+${quest.xp_coins} coins, +${quest.reward_mins} game minutes unlocked!`,
        );
      } else {
        // Keep the staged photos so the child can add/retry without re-snapping.
        await refresh();
        Alert.alert('NOT VERIFIED', `${verdict.feedback}${sourceNote}\n\nYou can add or retake photos and submit again.`);
      }
    } catch {
      Alert.alert('VERIFY FAILED', 'Something went wrong. Try submitting again.');
    } finally {
      setVerifyProgress(100);
      setVerifyingQuestId(null);
    }
  };

  // ---------------- Quest editing & deletion ----------------
  const startEditQuest = (quest: Quest) => {
    setEditingQuestId(quest.id);
    setEditTitle(quest.title);
    setEditSubject(quest.subject);
    setEditCoins(String(quest.xp_coins));
    setEditMins(String(quest.reward_mins));
  };

  const saveEditedQuest = async () => {
    if (!editingQuestId) return;
    const title = editTitle.trim();
    if (!title) {
      Alert.alert('TITLE NEEDED', 'The quest needs a title.');
      return;
    }
    const coins = Math.max(1, Math.round(Number(editCoins) || 0));
    const mins = Math.max(0, Math.round(Number(editMins) || 0));
    await updateQuest(editingQuestId, {
      title,
      subject: normalizeSubject(editSubject, title),
      xp_coins: coins,
      reward_mins: mins,
    });
    setEditingQuestId(null);
    await refresh();
    Alert.alert('QUEST UPDATED', 'Your quest has been reforged.');
  };

  const confirmDeleteQuest = (quest: Quest) => {
    Alert.alert(
      'DELETE QUEST?',
      `"${quest.title.slice(0, 60)}" will be removed permanently.`,
      [
        { text: 'CANCEL', style: 'cancel' },
        {
          text: 'DELETE',
          style: 'destructive',
          onPress: async () => {
            clearStagedProofs(quest.id);
            await deleteQuest(quest.id);
            await refresh();
          },
        },
      ],
    );
  };

  const verifiedCount = quests.filter((q) => q.status === 'verified').length;
  // Dashboard active list: only remaining work. Verified quests move to LOGS.
  const activeQuests = quests.filter((q) => q.status !== 'verified');

  // RPG HUD stats: HUD pixel icon, label, bar color, value, and tap behavior.
  type HudStatKind = 'quests' | 'timer' | 'streak';
  interface HudStat {
    kind: HudStatKind;
    label: string;
    value: string;
    barColor: string;
    value_num: number;
    max: number;
    hudIcon: React.ReactNode;
  }
  const hudStats: HudStat[] = [
    {
      kind: 'quests',
      label: 'Quests Done',
      value: `${verifiedCount}/${quests.length}`,
      barColor: colors.emerald,
      value_num: verifiedCount,
      max: Math.max(quests.length, 1),
      hudIcon: <AnimatedPixelGem size={26} />,
    },
    {
      kind: 'timer',
      label: 'Game Time Left',
      value: `${Math.floor(unlockedSeconds / 60)}m`,
      barColor: colors.indigo,
      value_num: Math.floor(unlockedSeconds / 60),
      max: dailyLimitMins,
      hudIcon: <AnimatedPixelHourglass size={26} />,
    },
    {
      kind: 'streak',
      label: 'Day Streak',
      value: `${streakDays}`,
      barColor: colors.gold,
      value_num: streakDays,
      max: daysInMonth,
      hudIcon: <AnimatedPixelFire size={26} />,
    },
  ];

  // ---- Render helpers shared by the dashboard and timer views ----

  const renderShieldCard = () => (
    <PixelCard title="FOCUS & PLAYTIME SHIELD" badge="SHIELD v2" badgeColor={theme.colors.diamond}>
      <PixelSlot>
        <Text style={hudLabelText}>FOCUS LOCK — DIAMOND MODE</Text>
        <Text style={[captionText, { marginBottom: theme.spacing.sm }]}>
          25-minute deep-focus session with Do-Not-Disturb enabled.
        </Text>
        <PixelButton label={`⏳ FOCUS LOCK (25M)`} onPress={startFocusLock} color={theme.colors.diamond} disabled={focusVisible} />
      </PixelSlot>
      <PixelSlot>
        <Text style={hudLabelText}>GAME TIME BANK</Text>
        <Text style={[hudValueText, { color: theme.colors.diamond }]}>
          {formatClock(unlockedSeconds)} UNLOCKED
        </Text>
        <Text style={[captionText, { marginBottom: theme.spacing.sm }]}>
          Spending counts down in real time. At 00:00 the lock triggers.
        </Text>
        <PixelButton
          label={gameTimerVisible ? `⏸ STOP (${formatClock(unlockedSeconds)})` : `🎮 USE GAME TIME (${formatClock(unlockedSeconds)})`}
          onPress={gameTimerVisible ? stopGameTime : startGameTime}
          color={theme.colors.gold}
        />
      </PixelSlot>
    </PixelCard>
  );

  const renderFocusOverlay = () => (
    <Modal visible={focusVisible} transparent animationType="fade">
      <View style={{ flex: 1, backgroundColor: theme.colors.overlayScrim, justifyContent: 'center', alignItems: 'center' }}>
        <Text style={[hudLabelText, { color: theme.colors.diamond, marginBottom: theme.spacing.md }]}>
          💎 FOCUS LOCK ACTIVE — DND ON
        </Text>
        <Text style={{ fontFamily: theme.typography.mono, fontSize: 56, fontWeight: '700', color: theme.colors.textPrimary }}>
          {formatClock(focusSeconds)}
        </Text>
        <Text style={[captionText, { marginTop: theme.spacing.md, marginBottom: theme.spacing.lg }]}>
          Stay on task, hero. The shield protects your focus.
        </Text>
        <View style={{ width: 200 }}>
          <PixelButton label="ABANDON FOCUS" onPress={endFocusEarly} color={theme.colors.redstone} />
        </View>
      </View>
    </Modal>
  );

  const renderGameTimeOverlay = () => (
    <Modal visible={gameTimerVisible} transparent animationType="fade">
      <View style={{ flex: 1, backgroundColor: theme.colors.overlayScrim, justifyContent: 'center', alignItems: 'center' }}>
        <Text style={[hudLabelText, { color: theme.colors.gold, marginBottom: theme.spacing.md }]}>
          🎮 GAME TIME SPENDING
        </Text>
        <Text style={{ fontFamily: theme.typography.mono, fontSize: 56, fontWeight: '700', color: theme.colors.gold }}>
          {formatClock(unlockedSeconds)}
        </Text>
        <Text style={[captionText, { marginTop: theme.spacing.md, marginBottom: theme.spacing.lg }]}>
          Earned minutes drain in real time. Lock hits at 00:00.
        </Text>
        <View style={{ width: 200 }}>
          <PixelButton label="STOP PLAYING" onPress={stopGameTime} color={theme.colors.emerald} />
        </View>
      </View>
    </Modal>
  );

  if (view === 'timer') {
    return (
      <ScrollView
        style={{ flex: 1, backgroundColor: 'transparent' }}
        contentContainerStyle={{ padding: theme.spacing.md, paddingBottom: 120 }}
      >
        {renderShieldCard()}
        {renderFocusOverlay()}
        {renderGameTimeOverlay()}
      </ScrollView>
    );
  }

  return (
    <ScrollView
      ref={scrollViewRef}
      style={{ flex: 1, backgroundColor: 'transparent' }}
      contentContainerStyle={{
        padding: theme.spacing.md,
        // Extra bottom room so the floating mentor button and bottom nav
        // can never cover the last card's Verify/Edit/Delete buttons.
        paddingBottom: 120,
        gap: 12,
      }}
    >
      {/* Hero Panel — avatar frame + level/XP row (tappable stats below) */}
      <Panel style={{ marginBottom: 0 }}>
        <View style={{ flexDirection: 'row', gap: 14, alignItems: 'center' }}>
          <StudentAvatar variant={avatarVariant} size={108} level={1} showBadge={false} />
          <View style={{ flex: 1, gap: 7 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Text style={typeStyles.level}>Lv 1 · Sprout</Text>
              <Text style={typeStyles.muted}>Rank B</Text>
            </View>
            <HudBar value={Math.min(verifiedCount / Math.max(quests.length, 1), 1)} color={colors.cyan} />
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={typeStyles.muted}>
                XP {verifiedCount * 120} / {Math.max(quests.length, 1) * 120}
              </Text>
              <Pressable onPress={() => onNavigateToReward?.()} accessibilityRole="button" accessibilityLabel={`${coins} coins`}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <AnimatedPixelCoin size={14} />
                  <Text style={typeStyles.coins}>{coins} coins</Text>
                </View>
              </Pressable>
            </View>
          </View>
        </View>
      </Panel>

      {/* 2x2 stat grid — tappable: quests→log, timer→TIMER tab, streak→check-in, coins→store.
          Rendered as two fixed rows of two flex:1 tiles so the grid can never
          collapse to one column on narrow screens (percentage + gap overflow). */}
      {[
        [hudStats[0], hudStats[1]],
        [hudStats[2], null],
      ].map((row, rIdx) => (
        <View key={rIdx} style={{ flexDirection: 'row', gap: 12 }}>
          {row.map((stat) =>
            stat ? (
              <Pressable
                key={stat.kind}
                onPress={() => {
                  // Ref access + navigation live inside the handler, not render.
                  if (stat.kind === 'quests') {
                    scrollViewRef.current?.scrollTo({ y: questLogYRef.current, animated: true });
                  } else if (stat.kind === 'timer') {
                    onNavigateToTimer?.();
                  } else {
                    setCheckInModalVisible(true);
                  }
                }}
                accessibilityRole="button"
                accessibilityLabel={stat.label}
                style={({ pressed }) => ({
                  flex: 1,
                  transform: [{ translateY: pressed ? 2 : 0 }],
                  ...(Platform.OS === 'web' ? ({ cursor: 'pointer' } as object) : null),
                })}
              >
                <Panel style={{ marginBottom: 0 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    <Slot size={44}>{stat.hudIcon}</Slot>
                    <View style={{ flex: 1 }}>
                      <Text style={typeStyles.statNumber}>{stat.value}</Text>
                      <Text style={typeStyles.muted}>{stat.label}</Text>
                    </View>
                  </View>
                  <View style={{ marginTop: 10 }}>
                    <HudBar value={stat.value_num} max={Math.max(stat.max, 1)} color={stat.barColor} />
                  </View>
                </Panel>
              </Pressable>
            ) : (
              /* Coins tile — fourth grid cell, tap jumps to the reward store */
              <Pressable
                key="coins"
                onPress={() => onNavigateToReward?.()}
                accessibilityRole="button"
                accessibilityLabel="Spend coins"
                style={({ pressed }) => ({
                  flex: 1,
                  transform: [{ translateY: pressed ? 2 : 0 }],
                  ...(Platform.OS === 'web' ? ({ cursor: 'pointer' } as object) : null),
                })}
              >
                <Panel style={{ marginBottom: 0 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    <Slot size={44}>
                      <AnimatedPixelCoin size={26} />
                    </Slot>
                    <View style={{ flex: 1 }}>
                      <Text style={typeStyles.statNumber}>{coins}</Text>
                      <Text style={typeStyles.muted}>Coins</Text>
                    </View>
                  </View>
                  <View style={{ marginTop: 10 }}>
                    <HudButton label="Spend Coins" variant="gold" onPress={() => onNavigateToReward?.()} style={{}} />
                  </View>
                </Panel>
              </Pressable>
            ),
          )}
        </View>
      ))}

      {/* Quest Forge — homework input + forge actions */}
      <Panel style={{ marginBottom: 0 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
          <Text style={typeStyles.sectionTitle}>Quest Forge</Text>
          <Text style={typeStyles.muted}>AI Forge</Text>
        </View>
        <TextInput
          value={homeworkInput}
          onChangeText={setHomeworkInput}
          multiline
          placeholder="Paste homework here, e.g. 'Math worksheet pg 12, English essay draft, science vocab 20 words'"
          placeholderTextColor={theme.colors.textMuted}
          style={[
            bodyText,
            {
              backgroundColor: colors.slot,
              borderWidth: 2,
              borderColor: colors.border,
              borderRadius: 8,
              color: theme.colors.textPrimary,
              padding: 10,
              minHeight: 70,
              textAlignVertical: 'top',
              marginBottom: 12,
            },
          ]}
        />
        {homeworkPhotoBase64 ? (
          <View
            style={{
              flexDirection: 'row',
              justifyContent: 'space-between',
              alignItems: 'center',
              backgroundColor: colors.slot,
              borderWidth: 2,
              borderColor: colors.border,
              borderRadius: 8,
              padding: theme.spacing.sm,
              marginBottom: 12,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
              <PixelIcon name="camera" size={14} style={{ marginRight: theme.spacing.xs }} />
              <Text style={[captionText, { flex: 1 }]} numberOfLines={1}>
                Homework photo captured — AI will read it when forging.
              </Text>
            </View>
            <Text
              onPress={() => setHomeworkPhotoBase64(null)}
              style={[hudLabelText, { color: colors.danger, marginLeft: theme.spacing.sm }]}
            >
              REMOVE
            </Text>
          </View>
        ) : null}
        <View style={{ flexDirection: 'row', alignItems: 'stretch', gap: 12 }}>
          <View style={{ flex: 1 }}>
            <HudButton
              label={generating ? 'FORGING…' : 'Add Quest'}
              variant="secondary"
              onPress={snapHomeworkList}
            />
          </View>
          <View style={{ flex: 1 }}>
            <HudButton
              label={generating ? 'FORGING…' : 'Forge Quests'}
              variant="primary"
              onPress={generateQuests}
              disabled={generating}
            />
          </View>
        </View>
      </Panel>

      {/* Quest log — active work only; verified quests live in the LOGS tab */}
      <View onLayout={(e) => (questLogYRef.current = e.nativeEvent.layout.y)}>
        <Panel style={{ marginBottom: 0 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
          <Text style={typeStyles.sectionTitle}>{"Today's Quest Log"}</Text>
          <Text style={typeStyles.muted}>{activeQuests.length} open</Text>
        </View>
        <HudBar value={verifiedCount} max={Math.max(quests.length, 1)} color={colors.emerald} />
        {verifiedCount > 0 ? (
          <Text style={[captionText, { color: theme.colors.textMuted, marginTop: theme.spacing.xs }]}>
            {verifiedCount} verified quest{verifiedCount === 1 ? '' : 's'} moved to the LOGS tab.
          </Text>
        ) : null}
        {activeQuests.length === 0 ? (
          <Text style={[captionText, { marginTop: theme.spacing.sm }]}>
            {quests.length === 0
              ? 'No quests yet — forge some homework quests above!'
              : 'All quests verified — check the LOGS tab for your trophies!'}
          </Text>
        ) : (

          (() => {
            const grouped = new Map<string, Quest[]>();
            for (const q of activeQuests) {
              const subj = normalizeSubject(q.subject, q.title);
              const list = grouped.get(subj);
              if (list) list.push(q);
              else grouped.set(subj, [q]);
            }
            const orderedSubjects = [
              ...SUBJECT_ORDER.filter((s) => grouped.has(s)),
              ...Array.from(grouped.keys()).filter(
                (s) => !(SUBJECT_ORDER as readonly string[]).includes(s),
              ),
            ];
            return orderedSubjects.map((subj) => {
              const subjectQuests = grouped.get(subj) ?? [];
              const collapsed = Boolean(collapsedFolders[subj]);
              const tone = subjectTone(subj);
              return (
                <View key={subj} style={{ marginTop: theme.spacing.sm }}>
                  <Pressable
                    onPress={() => toggleFolder(subj)}
                    accessibilityRole="button"
                    accessibilityLabel={`${subj} folder`}
                    style={{
                      flexDirection: 'row',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      backgroundColor: tone.bg,
                      borderWidth: 1,
                      borderColor: tone.border,
                      borderRadius: 8,
                      paddingHorizontal: theme.spacing.sm,
                      paddingVertical: theme.spacing.xs,
                      marginBottom: collapsed ? 0 : theme.spacing.xs,
                    }}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
                      <Chip label={subj.toUpperCase()} tone={tone} />
                    </View>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <Text style={[typeStyles.muted, { color: tone.fg }]}>
                        {subjectQuests.length} {subjectQuests.length === 1 ? 'quest' : 'quests'}
                      </Text>
                      <Text style={[hudLabelText, { color: tone.fg }]}>
                        {collapsed ? '▸' : '▾'}
                      </Text>
                    </View>
                  </Pressable>

                  {!collapsed
                    ? subjectQuests.map((quest) => {
                        const staged = stagedProofs[quest.id] ?? [];
                        const busy = snappingQuestId !== null || pickingQuestId !== null || verifyingQuestId !== null;
                        const isVerifying = verifyingQuestId === quest.id;
                        const isEditing = editingQuestId === quest.id;
                        if (isEditing) {
                          return (
                            <PixelSlot key={quest.id}>
                              <Text style={[hudLabelText, { color: theme.colors.enchanted }]}>EDIT QUEST</Text>
                              <TextInput
                                value={editTitle}
                                onChangeText={setEditTitle}
                                multiline
                                placeholder="Quest title"
                                placeholderTextColor={theme.colors.textMuted}
                                style={[
                                  bodyText,
                                  {
                                    backgroundColor: colors.slot,
                                    borderWidth: 2,
                                    borderColor: colors.border,
                                    borderRadius: 8,
                                    color: theme.colors.textPrimary,
                                    padding: 10,
                                    marginTop: 8,
                                  },
                                ]}
                              />
                              <TextInput
                                value={editSubject}
                                onChangeText={setEditSubject}
                                placeholder="Subject (Math, English, Science, General)"
                                placeholderTextColor={theme.colors.textMuted}
                                style={[
                                  bodyText,
                                  {
                                    backgroundColor: colors.slot,
                                    borderWidth: 2,
                                    borderColor: colors.border,
                                    borderRadius: 8,
                                    color: theme.colors.textPrimary,
                                    padding: 10,
                                    marginTop: 8,
                                  },
                                ]}
                              />
                              <View style={{ flexDirection: 'row', marginTop: 8, gap: 12 }}>
                                <View style={{ flex: 1 }}>
                                  <TextInput
                                    value={editCoins}
                                    onChangeText={setEditCoins}
                                    keyboardType="number-pad"
                                    placeholder="Coins"
                                    placeholderTextColor={theme.colors.textMuted}
                                    style={[
                                      bodyText,
                                      {
                                        backgroundColor: colors.slot,
                                        borderWidth: 2,
                                        borderColor: colors.border,
                                        borderRadius: 8,
                                        color: theme.colors.textPrimary,
                                        padding: 10,
                                      },
                                    ]}
                                  />
                                </View>
                                <View style={{ flex: 1 }}>
                                  <TextInput
                                    value={editMins}
                                    onChangeText={setEditMins}
                                    keyboardType="number-pad"
                                    placeholder="Game mins"
                                    placeholderTextColor={theme.colors.textMuted}
                                    style={[
                                      bodyText,
                                      {
                                        backgroundColor: colors.slot,
                                        borderWidth: 2,
                                        borderColor: colors.border,
                                        borderRadius: 8,
                                        color: theme.colors.textPrimary,
                                        padding: 10,
                                      },
                                    ]}
                                  />
                                </View>
                              </View>
                              <View style={{ flexDirection: 'row', marginTop: theme.spacing.xs }}>
                                <View style={{ flex: 1, marginRight: theme.spacing.xs }}>
                                  <PixelButton
                                    label="CANCEL"
                                    onPress={() => setEditingQuestId(null)}
                                    color={theme.colors.slotSurface}
                                    textStyle={{ color: theme.colors.textPrimary }}
                                    style={{ marginBottom: 0 }}
                                  />
                                </View>
                                <View style={{ flex: 2 }}>
                                  <PixelButton
                                    label="SAVE QUEST"
                                    onPress={saveEditedQuest}
                                    color={theme.colors.emerald}
                                    style={{ marginBottom: 0 }}
                                  />
                                </View>
                              </View>
                            </PixelSlot>
                          );
                        }
                        return (
                          <PixelSlot key={quest.id}>
                            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                              <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
                                <Slot size={46} style={{ marginRight: 8 }}>
                                  {subj === 'Math' ? <IconBook size={26} /> : subj === 'Science' ? <IconFlask size={26} /> : subj === 'English' ? <IconScroll size={26} /> : <AnimatedPixelGem size={26} />}
                                </Slot>
                                <View style={{ flex: 1 }}>
                                  <Text style={[typeStyles.questTitle, { flex: 1 }]} numberOfLines={2}>
                                    {quest.title}
                                  </Text>
                                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 5 }}>
                                    <Chip label={subj} tone={tone} />
                                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                                      <AnimatedPixelCoin size={14} />
                                      <Text style={typeStyles.coins}>+{quest.xp_coins} coins</Text>
                                    </View>
                                    <Text style={typeStyles.muted}>+{quest.reward_mins}m</Text>
                                  </View>
                                </View>
                              </View>
                              <PixelIcon name={quest.status === 'rejected' ? 'cross' : 'check'} size={14} />
                            </View>
                            {quest.ai_feedback ? <Text style={[captionText, { color: theme.colors.textSecondary, marginTop: 8 }]}>{quest.ai_feedback}</Text> : null}
                            {quest.status === 'rejected' ? (
                              <Text style={[captionText, { color: colors.danger, marginTop: 4 }]}>
                                Add or retake photos, then submit proof again.
                              </Text>
                            ) : null}

                            {/* Pixelated verification progress — shown only while checking */}
                            {isVerifying ? (
                              <View style={{ marginTop: 8 }}>
                                <HudBar value={verifyProgress} max={100} color={colors.cyan} />
                              </View>
                            ) : null}

                            {/* Staged proof photos — removable before submission */}
                            {staged.length > 0 ? (
                              <View style={{ marginTop: 8 }}>
                                <Text style={[hudLabelText, { color: colors.emerald }]}>
                                  {staged.length} photo{staged.length === 1 ? '' : 's'} staged
                                </Text>
                                {staged.map((photo, i) => (
                                  <View
                                    key={`${i}-${photo.uri}`}
                                    style={{
                                      flexDirection: 'row',
                                      justifyContent: 'space-between',
                                      alignItems: 'center',
                                      backgroundColor: colors.slot,
                                      borderWidth: 2,
                                      borderColor: colors.border,
                                      borderRadius: 8,
                                      padding: theme.spacing.xs,
                                      marginTop: theme.spacing.xs,
                                    }}
                                  >
                                    <Text style={[captionText, { flex: 1 }]} numberOfLines={1}>
                                      Photo {i + 1}
                                    </Text>
                                    <Text
                                      onPress={() => removeStagedProof(quest.id, i)}
                                      style={[hudLabelText, { color: colors.danger, marginLeft: theme.spacing.sm }]}
                                    >
                                      REMOVE
                                    </Text>
                                  </View>
                                ))}
                              </View>
                            ) : null}

                            {/* Add/retake photos — available on pending AND rejected quests */}
                            <View style={{ flexDirection: 'row', marginTop: 10, gap: 12 }}>
                              <View style={{ flex: 1 }}>
                                <HudButton
                                  label={snappingQuestId === quest.id ? 'Snapping…' : 'Snap Proof'}
                                  variant="secondary"
                                  onPress={() => snapProof(quest)}
                                  disabled={busy}
                                />
                              </View>
                              <View style={{ flex: 1 }}>
                                <HudButton
                                  label={pickingQuestId === quest.id ? 'Picking…' : 'Pick Photo'}
                                  variant="secondary"
                                  onPress={() => pickProofFromLibrary(quest)}
                                  disabled={busy}
                                />
                              </View>
                            </View>
                            <HudButton
                              label={isVerifying ? 'Verifying…' : 'Verify'}
                              variant="verify"
                              onPress={() => verifyProof(quest)}
                              disabled={busy || staged.length === 0}
                            />

                            {/* Fix typos or remove accidental quests */}
                            <View style={{ flexDirection: 'row', marginTop: 10, gap: 12 }}>
                              <View style={{ flex: 1 }}>
                                <HudButton
                                  label="Edit"
                                  variant="secondary"
                                  onPress={() => startEditQuest(quest)}
                                  disabled={busy}
                                />
                              </View>
                              <View style={{ flex: 1 }}>
                                <HudButton
                                  label="Delete"
                                  variant="secondary"
                                  onPress={() => confirmDeleteQuest(quest)}
                                  disabled={busy}
                                />
                              </View>
                            </View>
                          </PixelSlot>
                        );
                      })
                    : null}
                </View>
              );
            });
          })()
        )}
        </Panel>
      </View>

      {/* Daily check-in calendar + milestone chests (STREAK stat tap) */}
      <DailyCheckInModal
        visible={checkInModalVisible}
        onClose={() => setCheckInModalVisible(false)}
        onChanged={refresh}
      />

      {/* Focus & game-time overlays */}
      {renderFocusOverlay()}
      {renderGameTimeOverlay()}
    </ScrollView>
  );
}
