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
import { PixelCoin } from '../components/PixelCoin';
import { PixelConfirmModal } from '../components/PixelConfirmModal';
import { useNotice } from '../components/PixelNoticeModal';
import { PomodoroShieldView } from '../components/PomodoroShieldView';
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
import { AvatarConfig, defaultAvatarConfig } from '../components/avatarItems';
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
  triggerOvertimeLockOverlay,
} from '../native/androidMonitor';

const SUBJECT_ORDER = ['Math', 'English', 'Science', 'General'] as const;

export const ChildQuestScreen = function ChildQuestScreen(
  {
    childName,
    dailyLimitMins,
    view = 'full',
    avatarVariant = 'male',
    avatarConfig,
    onNavigateToTimer,
    onNavigateToReward,
  }: {
    childName: string;
    dailyLimitMins: number;
    /** 'full' = dashboard (quests + forge); 'timer' = shield controls only. */
    view?: 'full' | 'timer';
    /** Hero avatar shown in the dashboard HUD (owned by App). */
    avatarVariant?: AvatarVariant;
    /** Full dress-up config — overrides avatarVariant when provided. */
    avatarConfig?: AvatarConfig;
    /** GAME TIME stat tap → jump to the TIMER tab. */
    onNavigateToTimer?: () => void;
    /** Coin button tap → jump to the REWARD store. */
    onNavigateToReward?: () => void;
  }
) {
  const theme = useAppTheme();
  const { notice, noticeElement } = useNotice();
  const { hudTitleText, hudLabelText, hudValueText, bodyText, captionText } = usePixelStyles();
  const SUBJECT_META: Record<string, { color: string }> = {
    Math: { color: theme.colors.diamond },
    English: { color: theme.colors.emerald },
    Science: { color: theme.colors.enchanted },
    General: { color: theme.colors.gold },
  };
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

  /** The quest whose detail rows are expanded (one at a time). */
  const [expandedQuestId, setExpandedQuestId] = useState<string | null>(null);

  // ---------------- Quest edit / delete state ----------------
  const [editingQuestId, setEditingQuestId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editSubject, setEditSubject] = useState('General');
  const [editCoins, setEditCoins] = useState('10');
  const [editMins, setEditMins] = useState('5');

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

  // ---------------- Verification progress ticker ----------------
  // Creeps toward 90% while the AI request runs, then verifyProof sets 100%
  // in its finally block. Uses 250ms ticks with decreasing increments so the
  // bar feels smooth without promising real progress.
  useEffect(() => {
    if (!verifyingQuestId) return;
    // Seed the progress outside the synchronous effect body.
    void Promise.resolve().then(() => setVerifyProgress(5));
    const ticker = setInterval(() => {
      setVerifyProgress((prev) => (prev < 90 ? prev + Math.max(1, Math.round((90 - prev) / 12)) : prev));
    }, 250);
    return () => clearInterval(ticker);
  }, [verifyingQuestId]);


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
      notice('INPUT NEEDED', 'Type the homework list or snap a photo of it first.', 'error');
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
      notice('QUESTS FORGED!', `${generated.length} new homework quests added to your log.`, 'success');
    } catch {
      notice('FORGE FAILED', 'Could not generate quests. Try again.', 'error');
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
        notice('SNAP FAILED', 'Could not read image data. Retake the photo.', 'error');
        return;
      }
      setHomeworkPhotoBase64(base64);
    } catch {
      notice('SNAP FAILED', 'Something went wrong. Try snapping again.', 'error');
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
        notice('SNAP FAILED', 'Could not read image data. Retake the photo.', 'error');
        return;
      }
      // Stage the photo — verification happens only on explicit submit.
      setStagedProofs((prev) => ({
        ...prev,
        [quest.id]: [...(prev[quest.id] ?? []), { base64, uri: asset.uri }],
      }));
    } catch {
      notice('SNAP FAILED', 'Something went wrong. Try snapping again.', 'error');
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
        notice('PICK FAILED', 'Could not read image data. Try again.', 'error');
        return;
      }
      setStagedProofs((prev) => ({
        ...prev,
        [quest.id]: [...(prev[quest.id] ?? []), ...additions],
      }));
    } catch {
      notice('PICK FAILED', 'Something went wrong. Try picking again.', 'error');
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
      notice('NO PROOF YET', 'Snap or pick at least one photo of your work first.', 'error');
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
        notice(
          'QUEST VERIFIED!',
          `${verdict.feedback}${sourceNote}\n\n+${quest.xp_coins} coins, +${quest.reward_mins} game minutes unlocked!`,
          'success',
        );
      } else {
        // Keep the staged photos so the child can add/retry without re-snapping.
        await refresh();
        notice('NOT VERIFIED', `${verdict.feedback}${sourceNote}\n\nYou can add or retake photos and submit again.`, 'error');
      }
    } catch {
      notice('VERIFY FAILED', 'Something went wrong. Try submitting again.', 'error');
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
  };

  const saveEditedQuest = async () => {
    if (!editingQuestId) return;
    const title = editTitle.trim();
    if (!title) {
      notice('TITLE NEEDED', 'The quest needs a title.', 'error');
      return;
    }
    // Rewards are intentionally NOT editable here — a child must not be able
    // to inflate xp_coins/reward_mins. Only title and subject can be fixed.
    await updateQuest(editingQuestId, {
      title,
      subject: normalizeSubject(editSubject, title),
    });
    setEditingQuestId(null);
    await refresh();
    notice('QUEST UPDATED', 'Your quest has been reforged.', 'success');
  };

  /** Quest pending deletion confirmation (in-app modal — web Alert is a no-op). */
  const [pendingDeleteQuest, setPendingDeleteQuest] = useState<Quest | null>(null);
  const confirmDeleteQuest = (quest: Quest) => {
    setPendingDeleteQuest(quest);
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

  if (view === 'timer') {
    return (
      <ScrollView style={{ flex: 1, backgroundColor: 'transparent' }} contentContainerStyle={{ padding: theme.spacing.md, paddingBottom: 120 }}>
        <PomodoroShieldView
          unlockedSeconds={unlockedSeconds}
          activeQuests={activeQuests}
          onRefreshParent={refresh}
          onFinishGameSession={finishGameSession}
        />
        {noticeElement}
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
          <StudentAvatar config={avatarConfig ?? defaultAvatarConfig(avatarVariant)} size={108} level={1} showBadge={false} />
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
          collapse to one column on narrow screens (percentage + gap overflow).
          All four tiles share the same fixed row height so the grid stays
          perfectly aligned; each tile's bottom row (HudBar, "Check in" or
          "Spend") sits in a same-height tray. */}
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
                <Panel style={{ marginBottom: 0, minHeight: 132 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    <Slot size={44}>{stat.hudIcon}</Slot>
                    <View style={{ flex: 1 }}>
                      <Text style={typeStyles.statNumber}>{stat.value}</Text>
                      <Text style={typeStyles.muted}>{stat.label}</Text>
                    </View>
                  </View>
                  <View style={{ marginTop: 10, minHeight: 48, justifyContent: 'center' }}>
                    {stat.kind === 'streak' ? (
                      /* Check-in trigger aligned with the streak flow */
                      <HudButton
                        label="Check in"
                        variant="gold"
                        onPress={() => setCheckInModalVisible(true)}
                        style={{}}
                      />
                    ) : (
                      <HudBar value={stat.value_num} max={Math.max(stat.max, 1)} color={stat.barColor} />
                    )}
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
                <Panel style={{ marginBottom: 0, minHeight: 132 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    <Slot size={44}>
                      <AnimatedPixelCoin size={26} />
                    </Slot>
                    <View style={{ flex: 1 }}>
                      <Text style={typeStyles.statNumber}>{coins}</Text>
                      <Text style={typeStyles.muted}>Coins</Text>
                    </View>
                  </View>
                  <View style={{ marginTop: 10, minHeight: 48, justifyContent: 'center' }}>
                    <HudButton label="Spend" variant="gold" onPress={() => onNavigateToReward?.()} style={{}} />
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
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <PixelIcon name="sword" size={16} />
            <Text style={typeStyles.sectionTitle}>Quest Forge</Text>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <PixelIcon name="wizard" size={16} />
            <Text style={typeStyles.muted}>AI Forge</Text>
          </View>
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
            <Pressable
              onPress={() => setHomeworkPhotoBase64(null)}
              accessibilityRole="button"
              accessibilityLabel="Remove homework photo"
              hitSlop={8}
              style={{ minHeight: 44, justifyContent: 'center', marginLeft: theme.spacing.sm }}
            >
              <Text style={[hudLabelText, { color: theme.colors.redstone }]}>REMOVE</Text>
            </Pressable>
          </View>
        ) : null}
        <View style={{ flexDirection: 'row', alignItems: 'stretch', gap: 12 }}>
          <View style={{ flex: 1 }}>
            <HudButton
              label={generating ? 'FORGING…' : 'Add Quest'}
              variant="secondary"
              icon={<PixelIcon name="camera" size={16} />}
              onPress={snapHomeworkList}
            />
          </View>
          <View style={{ flex: 1 }}>
            <HudButton
              label={generating ? 'FORGING…' : 'Forge Quests'}
              variant="primary"
              icon={<PixelIcon name="sword" size={16} />}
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
                        // Collapsed card model: only one quest expanded at a
                        // time; the verifying quest always stays expanded so
                        // its progress bar is visible.
                        const isExpanded = isEditing || isVerifying || expandedQuestId === quest.id;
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
                        // Pending work shows an hourglass — a check would read
                        // as "already done".
                        const statusIcon = quest.status === 'rejected' ? 'cross' : quest.status === 'verified' ? 'check' : 'hourglass';
                        return (
                          <PixelSlot key={quest.id}>
                            {/* Tap header row to expand/collapse proof & edit controls */}
                            <Pressable
                              onPress={() => setExpandedQuestId(isExpanded ? null : quest.id)}
                              accessibilityRole="button"
                              accessibilityLabel={`${quest.title}, ${isExpanded ? 'collapse' : 'expand'}`}
                              accessibilityState={{ expanded: isExpanded }}
                              style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}
                            >
                              <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
                                <Slot size={46} style={{ marginRight: 8 }}>
                                  {subj === 'Math' ? <IconBook size={26} /> : subj === 'Science' ? <IconFlask size={26} /> : subj === 'English' ? <IconScroll size={26} /> : <PixelIcon name="sword" size={26} />}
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
                              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                                <PixelIcon name={statusIcon} size={14} />
                                <Text style={[hudLabelText, { color: theme.colors.textMuted }]}>
                                  {isExpanded ? '▾' : '▸'}
                                </Text>
                              </View>
                            </Pressable>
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

                            {/* Staged photo summary when collapsed */}
                            {!isExpanded && staged.length > 0 ? (
                              <Text style={[hudLabelText, { color: colors.emerald, marginTop: 8 }]}>
                                {staged.length} photo{staged.length === 1 ? '' : 's'} staged
                              </Text>
                            ) : null}

                            {isExpanded ? (
                              <>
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
                                          paddingHorizontal: theme.spacing.sm,
                                          paddingVertical: 4,
                                          marginTop: theme.spacing.xs,
                                        }}
                                      >
                                        <Text style={[captionText, { flex: 1 }]} numberOfLines={1}>
                                          Photo {i + 1}
                                        </Text>
                                        <Pressable
                                          onPress={() => removeStagedProof(quest.id, i)}
                                          accessibilityRole="button"
                                          accessibilityLabel={`Remove staged photo ${i + 1} from ${quest.title}`}
                                          hitSlop={8}
                                          style={{ minHeight: 36, justifyContent: 'center', marginLeft: theme.spacing.sm }}
                                        >
                                          <Text style={[hudLabelText, { color: colors.danger }]}>
                                            REMOVE
                                          </Text>
                                        </Pressable>
                                      </View>
                                    ))}
                                  </View>
                                ) : null}

                                {/* Add/retake photos — available on pending AND rejected quests */}
                                <View style={{ flexDirection: 'row', marginTop: 10, gap: 12 }}>
                                  <View style={{ flex: 1 }}>
                                    <HudButton
                                      label={snappingQuestId === quest.id ? 'Opening…' : 'Camera'}
                                      variant="secondary"
                                      icon={<PixelIcon name="camera" size={16} />}
                                      onPress={() => snapProof(quest)}
                                      disabled={busy}
                                    />
                                  </View>
                                  <View style={{ flex: 1 }}>
                                    <HudButton
                                      label={pickingQuestId === quest.id ? 'Picking…' : 'Gallery'}
                                      variant="secondary"
                                      icon={<PixelIcon name="photo" size={16} />}
                                      onPress={() => pickProofFromLibrary(quest)}
                                      disabled={busy}
                                    />
                                  </View>
                                </View>
                                <View style={{ marginTop: 8 }}>
                                  <HudButton
                                    label={isVerifying ? 'Verifying…' : 'Verify'}
                                    variant="verify"
                                    onPress={() => verifyProof(quest)}
                                    disabled={busy || staged.length === 0}
                                  />
                                </View>

                                {/* Low-key secondary actions at the bottom so they don't compete with Verify */}
                                <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 }}>
                                  <Pressable
                                    onPress={busy ? undefined : () => startEditQuest(quest)}
                                    disabled={busy}
                                    accessibilityRole="button"
                                    accessibilityLabel={`Edit quest ${quest.title}`}
                                    accessibilityState={{ disabled: busy }}
                                    hitSlop={8}
                                    style={{ minHeight: 40, minWidth: 44, justifyContent: 'center' }}
                                  >
                                    <Text style={{ fontSize: 18, opacity: busy ? 0.6 : 1 }}>✏</Text>
                                  </Pressable>
                                  <Pressable
                                    onPress={busy ? undefined : () => confirmDeleteQuest(quest)}
                                    disabled={busy}
                                    accessibilityRole="button"
                                    accessibilityLabel={`Delete quest ${quest.title}`}
                                    accessibilityState={{ disabled: busy }}
                                    hitSlop={8}
                                    style={{ minHeight: 40, minWidth: 44, justifyContent: 'center' }}
                                  >
                                    <PixelIcon
                                      name="cross"
                                      size={16}
                                      style={{ tintColor: busy ? theme.colors.textMuted : colors.danger, opacity: busy ? 0.6 : 1 }}
                                    />
                                  </Pressable>
                                </View>
                              </>
                            ) : (
                              /* Collapsed: one primary action — add proof or verify */
                              <View style={{ marginTop: 10 }}>
                                {staged.length > 0 ? (
                                  <HudButton
                                    label={isVerifying ? 'Verifying…' : `Verify (${staged.length})`}
                                    variant="verify"
                                    onPress={() => verifyProof(quest)}
                                    disabled={busy}
                                  />
                                ) : (
                                  <HudButton
                                    label="Add Proof"
                                    variant="secondary"
                                    onPress={() => setExpandedQuestId(quest.id)}
                                    disabled={busy}
                                  />
                                )}
                              </View>
                            )}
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

      {/* Focus & game-time view now lives in PomodoroShieldView */}

      {/* Delete-quest confirm (in-app — web Alert is a no-op) */}
      <PixelConfirmModal
        visible={pendingDeleteQuest !== null}
        title="DELETE QUEST?"
        message={pendingDeleteQuest ? `"${pendingDeleteQuest.title.slice(0, 60)}" will be removed permanently.` : ''}
        confirmLabel="DELETE"
        cancelLabel="CANCEL"
        destructive
        onConfirm={() => {
          const target = pendingDeleteQuest;
          setPendingDeleteQuest(null);
          if (target) {
            void (async () => {
              clearStagedProofs(target.id);
              await deleteQuest(target.id);
              await refresh();
            })();
          }
        }}
        onCancel={() => setPendingDeleteQuest(null)}
      />
      {noticeElement}
    </ScrollView>
  );
}
