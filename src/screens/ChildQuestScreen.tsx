import React, { useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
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
import { PixelCoin } from '../components/PixelCoin';
import { PixelDarkTheme } from '../theme/pixelDarkTheme';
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

const theme = PixelDarkTheme;
const FOCUS_SECONDS = 25 * 60;

const SUBJECT_ORDER = ['Math', 'English', 'Science', 'General'] as const;

const SUBJECT_META: Record<string, { icon: string; color: string }> = {
  Math: { icon: '📐', color: theme.colors.diamond },
  English: { icon: '📖', color: theme.colors.emerald },
  Science: { icon: '🧪', color: theme.colors.enchanted },
  General: { icon: '📝', color: theme.colors.gold },
};

function formatClock(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60).toString().padStart(2, '0');
  const s = Math.floor(totalSeconds % 60).toString().padStart(2, '0');
  return `${m}:${s}`;
}

/**
 * Pixelated loading bar: a fixed row of small square blocks that fill up as
 * `percent` advances, with the live percentage right beside it. Matches the
 * voxel theme via hard square blocks and theme colors.
 */
function PixelProgressBlocks({ percent, color }: { percent: number; color: string }) {
  const BLOCK_COUNT = 12;
  const BLOCK = 10; // px per square
  const GAP = 3; // px gap between squares
  const filled = Math.min(BLOCK_COUNT, Math.round((percent / 100) * BLOCK_COUNT));
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: theme.spacing.xs }}>
      {Array.from({ length: BLOCK_COUNT }, (_, i) => (
        <View
          key={i}
          style={{
            width: BLOCK,
            height: BLOCK,
            marginRight: GAP,
            backgroundColor: i < filled ? color : theme.colors.slotSurface,
            borderWidth: 1,
            borderColor: theme.colors.outline,
          }}
        />
      ))}
      <Text style={[hudLabelText, { color, marginLeft: theme.spacing.xs }]}>{Math.round(percent)}%</Text>
    </View>
  );
}

interface StatCell {
  label: string;
  value: string;
  color: string;
}

export interface ChildQuestHandle {
  /** Opens the focus/game-time shield chooser (used by the floating TIMER button). */
  openShieldChooser: () => void;
}

export const ChildQuestScreen = React.forwardRef(function ChildQuestScreen(
  {
    childName,
    dailyLimitMins,
    view = 'full',
  }: {
    childName: string;
    dailyLimitMins: number;
    /** 'full' = dashboard (quests + forge); 'timer' = shield controls only. */
    view?: 'full' | 'timer';
  },
  ref: React.Ref<ChildQuestHandle>,
) {
  const [coins, setCoins] = useState(0);
  const [unlockedSeconds, setUnlockedSeconds] = useState(0);
  const [streakDays, setStreakDays] = useState(0);
  const [quests, setQuests] = useState<Quest[]>([]);
  const [gameMinutes, setGameMinutes] = useState(0);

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
  const [shieldChooserVisible, setShieldChooserVisible] = useState(false);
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

  const refresh = useCallback(async () => {
    const data = await loadAppData();
    setCoins(data.profile.coins);
    setStreakDays(data.profile.streak_days);
    setQuests(data.quests);
    setUnlockedSeconds(Math.round(data.profile.unlocked_playtime_mins * 60));
    const used = await getTodayGameMinutes(dailyLimitMins);
    setGameMinutes(used);
  }, [dailyLimitMins]);

  useEffect(() => {
    refresh();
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
    setVerifyProgress(5);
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
  useImperativeHandle(ref, () => ({ openShieldChooser: () => setShieldChooserVisible(true) }));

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
          '✅ QUEST VERIFIED!',
          `${verdict.feedback}${sourceNote}\n\n+${quest.xp_coins} coins, +${quest.reward_mins} game minutes unlocked!`,
        );
      } else {
        // Keep the staged photos so the child can add/retry without re-snapping.
        await refresh();
        Alert.alert('❌ NOT VERIFIED', `${verdict.feedback}${sourceNote}\n\nYou can add or retake photos and submit again.`);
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
      '🗑 DELETE QUEST?',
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
  const statCells: StatCell[] = [
    { label: 'GOLD COINS', value: `${coins}`, color: theme.colors.gold },
    { label: 'QUESTS DONE', value: `${verifiedCount}/${quests.length}`, color: theme.colors.emerald },
    { label: 'GAME TIME', value: `${Math.floor(unlockedSeconds / 60)}m`, color: theme.colors.diamond },
    { label: 'STREAK', value: `${streakDays}d`, color: theme.colors.enchanted },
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

  const renderShieldChooser = () => (
    <Modal visible={shieldChooserVisible} transparent animationType="fade">
      <View style={{ flex: 1, backgroundColor: theme.colors.overlayScrim, justifyContent: 'center', alignItems: 'center', padding: theme.spacing.lg }}>
        <View style={{ width: '100%', maxWidth: 340 }}>
          <PixelCard title="⏱ FOCUS & PLAYTIME SHIELD" badge="TIMER" badgeColor={theme.colors.gold} style={{ marginBottom: 0 }}>
            <PixelButton
              label={`💎 START FOCUS LOCK (25M)`}
              onPress={() => {
                setShieldChooserVisible(false);
                startFocusLock();
              }}
              color={theme.colors.diamond}
            />
            <PixelButton
              label={`🎮 USE GAME TIME (${formatClock(unlockedSeconds)})`}
              onPress={() => {
                setShieldChooserVisible(false);
                startGameTime();
              }}
              color={theme.colors.gold}
            />
            <PixelButton label="✕ CLOSE" onPress={() => setShieldChooserVisible(false)} color={theme.colors.slotSurface} textStyle={{ color: theme.colors.textPrimary }} style={{ marginBottom: 0 }} />
          </PixelCard>
        </View>
      </View>
    </Modal>
  );

  if (view === 'timer') {
    return (
      <ScrollView style={{ flex: 1, backgroundColor: theme.colors.canvas }} contentContainerStyle={{ padding: theme.spacing.md }}>
        {renderShieldCard()}
        {renderFocusOverlay()}
        {renderGameTimeOverlay()}
        {renderShieldChooser()}
      </ScrollView>
    );
  }

  return (
    <ScrollView style={{ flex: 1, backgroundColor: theme.colors.canvas }} contentContainerStyle={{ padding: theme.spacing.md }}>
      {/* 4-stat HUD grid — fixed-height cards so the grid stays aligned */}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', marginBottom: theme.spacing.md }}>
        {statCells.map((cell) => (
          <View key={cell.label} style={{ width: '49%', marginBottom: theme.spacing.sm }}>
            <PixelCard style={{ marginBottom: 0, minHeight: 76, justifyContent: 'center', alignItems: 'center' }}>
              <Text style={[hudLabelText, { color: cell.color }]}>{cell.label}</Text>
              <Text style={[hudValueText, { color: cell.color }]}>{cell.value}</Text>
              {cell.label === 'GOLD COINS' ? (
                <View style={{ marginTop: 3 }}>
                  <PixelCoin size={18} />
                </View>
              ) : (
                <Text style={{ fontSize: 14, marginTop: 2 }}>
                  {cell.label === 'QUESTS DONE' ? '⚔️' : cell.label === 'GAME TIME' ? '🎮' : '🔥'}
                </Text>
              )}
            </PixelCard>
          </View>
        ))}
      </View>

      {/* New homework quests */}
      <PixelCard title="+ NEW HOMEWORK QUESTS" badge="AI FORGE" badgeColor={theme.colors.enchanted}>
        <TextInput
          value={homeworkInput}
          onChangeText={setHomeworkInput}
          multiline
          placeholder="Paste homework here, e.g. 'Math worksheet pg 12, English essay draft, science vocab 20 words'"
          placeholderTextColor={theme.colors.textMuted}
          style={[
            bodyText,
            {
              backgroundColor: theme.colors.slotSurface,
              borderWidth: 2,
              borderTopColor: theme.colors.slotShadowBorder,
              borderLeftColor: theme.colors.slotShadowBorder,
              borderBottomColor: theme.colors.slotHighlightBorder,
              borderRightColor: theme.colors.slotHighlightBorder,
              color: theme.colors.textPrimary,
              padding: theme.spacing.sm,
              minHeight: 70,
              textAlignVertical: 'top',
              marginBottom: theme.spacing.sm,
            },
          ]}
        />
        {homeworkPhotoBase64 ? (
          <View
            style={{
              flexDirection: 'row',
              justifyContent: 'space-between',
              alignItems: 'center',
              backgroundColor: theme.colors.slotSurface,
              borderWidth: 2,
              borderColor: theme.colors.enchanted,
              padding: theme.spacing.sm,
              marginBottom: theme.spacing.sm,
            }}
          >
            <Text style={[captionText, { flex: 1 }]} numberOfLines={1}>
              📸 Homework photo captured — AI will read it when forging.
            </Text>
            <Text
              onPress={() => setHomeworkPhotoBase64(null)}
              style={[hudLabelText, { color: theme.colors.redstone, marginLeft: theme.spacing.sm }]}
            >
              ✕ REMOVE
            </Text>
          </View>
        ) : null}
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <View style={{ flex: 1, marginRight: theme.spacing.sm }}>
            <PixelButton
              label="📷 SNAP HOMEWORK"
              onPress={snapHomeworkList}
              color={theme.colors.slotSurface}
              textStyle={{ color: theme.colors.textPrimary }}
              style={{ marginBottom: 0 }}
            />
          </View>
          <View style={{ flex: 1 }}>
            <PixelButton
              label={generating ? '⚙️ FORGING...' : '⚔️ FORGE QUESTS'}
              onPress={generateQuests}
              color={theme.colors.enchanted}
              disabled={generating}
              style={{ marginBottom: 0 }}
            />
          </View>
        </View>
      </PixelCard>

      {/* Quest log — active work only; verified quests live in the LOGS tab */}
      <PixelCard title="TODAY'S QUEST LOG" badge={`${verifiedCount}/${quests.length} DONE`} badgeColor={theme.colors.emerald}>
        <PixelProgressBar value={verifiedCount} max={Math.max(quests.length, 1)} color={theme.colors.emerald} />
        {verifiedCount > 0 ? (
          <Text style={[captionText, { color: theme.colors.textMuted, marginTop: theme.spacing.xs }]}>
            {verifiedCount} verified quest{verifiedCount === 1 ? '' : 's'} moved to the LOGS tab. 🎉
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
              const meta = SUBJECT_META[subj] ?? { icon: '📘', color: theme.colors.gold };
              return (
                <View key={subj} style={{ marginTop: theme.spacing.sm }}>
                  <Pressable
                    onPress={() => toggleFolder(subj)}
                    style={{
                      flexDirection: 'row',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      backgroundColor: theme.colors.slotSurface,
                      borderWidth: 2,
                      borderColor: meta.color,
                      paddingHorizontal: theme.spacing.sm,
                      paddingVertical: theme.spacing.xs,
                      marginBottom: collapsed ? 0 : theme.spacing.xs,
                    }}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
                      <Text style={[hudTitleText, { color: meta.color }]}>
                        {collapsed ? '📁' : '📂'} {meta.icon} {subj.toUpperCase()}
                      </Text>
                    </View>
                    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                      <View
                        style={{
                          backgroundColor: theme.colors.cardSurface,
                          borderWidth: 1,
                          borderColor: meta.color,
                          paddingHorizontal: theme.spacing.xs,
                          marginRight: theme.spacing.sm,
                        }}
                      >
                        <Text style={[hudLabelText, { color: meta.color }]}>
                          {subjectQuests.length} {subjectQuests.length === 1 ? 'QUEST' : 'QUESTS'}
                        </Text>
                      </View>
                      <Text style={[hudTitleText, { color: meta.color }]}>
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
                              <Text style={[hudLabelText, { color: theme.colors.enchanted }]}>✏️ EDIT QUEST</Text>
                              <TextInput
                                value={editTitle}
                                onChangeText={setEditTitle}
                                multiline
                                placeholder="Quest title"
                                placeholderTextColor={theme.colors.textMuted}
                                style={[
                                  bodyText,
                                  {
                                    backgroundColor: theme.colors.slotSurface,
                                    borderWidth: 2,
                                    borderTopColor: theme.colors.slotShadowBorder,
                                    borderLeftColor: theme.colors.slotShadowBorder,
                                    borderBottomColor: theme.colors.slotHighlightBorder,
                                    borderRightColor: theme.colors.slotHighlightBorder,
                                    color: theme.colors.textPrimary,
                                    padding: theme.spacing.sm,
                                    marginTop: theme.spacing.xs,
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
                                    backgroundColor: theme.colors.slotSurface,
                                    borderWidth: 2,
                                    borderTopColor: theme.colors.slotShadowBorder,
                                    borderLeftColor: theme.colors.slotShadowBorder,
                                    borderBottomColor: theme.colors.slotHighlightBorder,
                                    borderRightColor: theme.colors.slotHighlightBorder,
                                    color: theme.colors.textPrimary,
                                    padding: theme.spacing.sm,
                                    marginTop: theme.spacing.xs,
                                  },
                                ]}
                              />
                              <View style={{ flexDirection: 'row', marginTop: theme.spacing.xs }}>
                                <View style={{ flex: 1, marginRight: theme.spacing.xs }}>
                                  <TextInput
                                    value={editCoins}
                                    onChangeText={setEditCoins}
                                    keyboardType="number-pad"
                                    placeholder="Coins"
                                    placeholderTextColor={theme.colors.textMuted}
                                    style={[
                                      bodyText,
                                      {
                                        backgroundColor: theme.colors.slotSurface,
                                        borderWidth: 2,
                                        borderTopColor: theme.colors.slotShadowBorder,
                                        borderLeftColor: theme.colors.slotShadowBorder,
                                        borderBottomColor: theme.colors.slotHighlightBorder,
                                        borderRightColor: theme.colors.slotHighlightBorder,
                                        color: theme.colors.textPrimary,
                                        padding: theme.spacing.sm,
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
                                        backgroundColor: theme.colors.slotSurface,
                                        borderWidth: 2,
                                        borderTopColor: theme.colors.slotShadowBorder,
                                        borderLeftColor: theme.colors.slotShadowBorder,
                                        borderBottomColor: theme.colors.slotHighlightBorder,
                                        borderRightColor: theme.colors.slotHighlightBorder,
                                        color: theme.colors.textPrimary,
                                        padding: theme.spacing.sm,
                                      },
                                    ]}
                                  />
                                </View>
                              </View>
                              <View style={{ flexDirection: 'row', marginTop: theme.spacing.xs }}>
                                <View style={{ flex: 1, marginRight: theme.spacing.xs }}>
                                  <PixelButton
                                    label="✕ CANCEL"
                                    onPress={() => setEditingQuestId(null)}
                                    color={theme.colors.slotSurface}
                                    textStyle={{ color: theme.colors.textPrimary }}
                                    style={{ marginBottom: 0 }}
                                  />
                                </View>
                                <View style={{ flex: 2 }}>
                                  <PixelButton
                                    label="💾 SAVE QUEST"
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
                            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                              <Text style={[hudTitleText, { flex: 1, fontSize: theme.typography.body }]} numberOfLines={2}>
                                {quest.status === 'rejected' ? '❌ ' : '⬜ '}
                                {quest.title}
                              </Text>
                              <View style={{ backgroundColor: theme.colors.enchantedDeep, paddingHorizontal: theme.spacing.xs, marginLeft: theme.spacing.xs }}>
                                <Text style={[hudLabelText, { color: theme.colors.enchanted }]}>{subj}</Text>
                              </View>
                            </View>
                            <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 3 }}>
                              <PixelCoin size={13} style={{ marginRight: 5 }} />
                              <Text style={captionText}>
                                {quest.xp_coins} coins · ⏱ +{quest.reward_mins} mins
                              </Text>
                            </View>
                            {quest.ai_feedback ? <Text style={[captionText, { color: theme.colors.textSecondary, marginTop: 2 }]}>{quest.ai_feedback}</Text> : null}
                            {quest.status === 'rejected' ? (
                              <Text style={[captionText, { color: theme.colors.redstone, marginTop: 2 }]}>
                                Add or retake photos, then submit proof again.
                              </Text>
                            ) : null}

                            {/* Pixelated verification progress — shown only while checking */}
                            {isVerifying ? (
                              <PixelProgressBlocks percent={verifyProgress} color={theme.colors.enchanted} />
                            ) : null}

                            {/* Staged proof photos — removable before submission */}
                            {staged.length > 0 ? (
                              <View style={{ marginTop: theme.spacing.xs }}>
                                <Text style={[hudLabelText, { color: theme.colors.emerald }]}>
                                  📎 {staged.length} PHOTO{staged.length === 1 ? '' : 'S'} STAGED
                                </Text>
                                {staged.map((photo, i) => (
                                  <View
                                    key={`${i}-${photo.uri}`}
                                    style={{
                                      flexDirection: 'row',
                                      justifyContent: 'space-between',
                                      alignItems: 'center',
                                      backgroundColor: theme.colors.slotSurface,
                                      borderWidth: 2,
                                      borderColor: theme.colors.outline,
                                      padding: theme.spacing.xs,
                                      marginTop: theme.spacing.xs,
                                    }}
                                  >
                                    <Text style={[captionText, { flex: 1 }]} numberOfLines={1}>
                                      🖼 Photo {i + 1}
                                    </Text>
                                    <Text
                                      onPress={() => removeStagedProof(quest.id, i)}
                                      style={[hudLabelText, { color: theme.colors.redstone, marginLeft: theme.spacing.sm }]}
                                    >
                                      ✕ REMOVE
                                    </Text>
                                  </View>
                                ))}
                              </View>
                            ) : null}

                            {/* Add/retake photos — available on pending AND rejected quests */}
                            <View style={{ flexDirection: 'row', marginTop: theme.spacing.xs }}>
                              <View style={{ flex: 1, marginRight: theme.spacing.xs }}>
                                <PixelButton
                                  label={snappingQuestId === quest.id ? '📷 SNAPPING...' : '📷 SNAP PROOF'}
                                  onPress={() => snapProof(quest)}
                                  color={theme.colors.slotSurface}
                                  textStyle={{ color: theme.colors.textPrimary }}
                                  disabled={busy}
                                  style={{ marginBottom: 0 }}
                                />
                              </View>
                              <View style={{ flex: 1 }}>
                                <PixelButton
                                  label={pickingQuestId === quest.id ? '🖼 PICKING...' : '🖼 PICK PHOTO'}
                                  onPress={() => pickProofFromLibrary(quest)}
                                  color={theme.colors.slotSurface}
                                  textStyle={{ color: theme.colors.textPrimary }}
                                  disabled={busy}
                                  style={{ marginBottom: 0 }}
                                />
                              </View>
                            </View>
                            <PixelButton
                              label={isVerifying ? '⚙️ VERIFYING...' : `✅ VERIFY PROOF${staged.length > 0 ? ` (${staged.length})` : ''}`}
                              onPress={() => verifyProof(quest)}
                              color={theme.colors.emerald}
                              disabled={busy || staged.length === 0}
                              style={{ marginTop: theme.spacing.xs, marginBottom: 0 }}
                            />

                            {/* Fix typos or remove accidental quests */}
                            <View style={{ flexDirection: 'row', marginTop: theme.spacing.xs }}>
                              <View style={{ flex: 1, marginRight: theme.spacing.xs }}>
                                <PixelButton
                                  label="✏️ EDIT"
                                  onPress={() => startEditQuest(quest)}
                                  color={theme.colors.slotSurface}
                                  textStyle={{ color: theme.colors.textPrimary }}
                                  disabled={busy}
                                  style={{ marginBottom: 0 }}
                                />
                              </View>
                              <View style={{ flex: 1 }}>
                                <PixelButton
                                  label="🗑 DELETE"
                                  onPress={() => confirmDeleteQuest(quest)}
                                  color={theme.colors.slotSurface}
                                  textStyle={{ color: theme.colors.redstone }}
                                  disabled={busy}
                                  style={{ marginBottom: 0 }}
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
      </PixelCard>

      {/* Focus & game-time overlays + floating-timer chooser */}
      {renderFocusOverlay()}
      {renderGameTimeOverlay()}
      {renderShieldChooser()}
    </ScrollView>
  );
});
