import React, { useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Alert, Modal, ScrollView, Text, TextInput, View } from 'react-native';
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
import { PixelDarkTheme } from '../theme/pixelDarkTheme';
import { Quest } from '../types/database';
import { GeneratedQuest, breakdownHomework, verifyHomeworkPhoto } from '../services/ilmuAi';
import {
  addQuests,
  awardCoinsAndMinutes,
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

function formatClock(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60).toString().padStart(2, '0');
  const s = Math.floor(totalSeconds % 60).toString().padStart(2, '0');
  return `${m}:${s}`;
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
  { childName, dailyLimitMins }: { childName: string; dailyLimitMins: number },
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
  const [snappingQuestId, setSnappingQuestId] = useState<string | null>(null);
  const [shieldChooserVisible, setShieldChooserVisible] = useState(false);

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

  // ---------------- Snap proof ----------------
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
      const verdict = await verifyHomeworkPhoto(quest.title, base64);
      const proofUrl = await uploadHomeworkProof(asset.uri, quest.id);
      await updateQuest(quest.id, {
        status: verdict.verified ? 'verified' : 'rejected',
        proof_image_url: proofUrl,
        ai_feedback: verdict.feedback,
      });
      if (verdict.verified) {
        await awardCoinsAndMinutes(quest.xp_coins, quest.reward_mins);
        await refresh();
        Alert.alert(
          '✅ QUEST VERIFIED!',
          `${verdict.feedback}\n\n+${quest.xp_coins} coins, +${quest.reward_mins} game minutes unlocked!`,
        );
      } else {
        await refresh();
        Alert.alert('❌ NOT VERIFIED', verdict.feedback);
      }
    } catch {
      Alert.alert('SNAP FAILED', 'Something went wrong. Try snapping again.');
    } finally {
      setSnappingQuestId(null);
    }
  };

  const verifiedCount = quests.filter((q) => q.status === 'verified').length;
  const statCells: StatCell[] = [
    { label: 'GOLD COINS', value: `${coins}`, color: theme.colors.gold },
    { label: 'QUESTS DONE', value: `${verifiedCount}/${quests.length}`, color: theme.colors.emerald },
    { label: 'GAME TIME', value: `${Math.floor(unlockedSeconds / 60)}m`, color: theme.colors.diamond },
    { label: 'STREAK', value: `${streakDays}d`, color: theme.colors.enchanted },
  ];

  return (
    <ScrollView style={{ flex: 1, backgroundColor: theme.colors.canvas }} contentContainerStyle={{ padding: theme.spacing.md }}>
      {/* 4-stat HUD grid — fixed-height cards so the grid stays aligned */}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', marginBottom: theme.spacing.md }}>
        {statCells.map((cell) => (
          <View key={cell.label} style={{ width: '49%', marginBottom: theme.spacing.sm }}>
            <PixelCard style={{ marginBottom: 0, minHeight: 76, justifyContent: 'center', alignItems: 'center' }}>
              <Text style={[hudLabelText, { color: cell.color }]}>{cell.label}</Text>
              <Text style={[hudValueText, { color: cell.color }]}>{cell.value}</Text>
              <Text style={{ fontSize: 14, marginTop: 2 }}>
                {cell.label === 'GOLD COINS' ? '🪙' : cell.label === 'QUESTS DONE' ? '⚔️' : cell.label === 'GAME TIME' ? '🎮' : '🔥'}
              </Text>
            </PixelCard>
          </View>
        ))}
      </View>

      {/* Focus & playtime shield */}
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

      {/* Quest log */}
      <PixelCard title="TODAY'S QUEST LOG" badge={`${verifiedCount}/${quests.length} DONE`} badgeColor={theme.colors.emerald}>
        <PixelProgressBar value={verifiedCount} max={Math.max(quests.length, 1)} color={theme.colors.emerald} />
        {quests.length === 0 ? (
          <Text style={[captionText, { marginTop: theme.spacing.sm }]}>No quests yet — forge some homework quests above!</Text>
        ) : (
          quests.map((quest) => (
            <PixelSlot key={quest.id}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={[hudTitleText, { flex: 1, fontSize: theme.typography.body }]} numberOfLines={2}>
                  {quest.status === 'verified' ? '✅ ' : quest.status === 'rejected' ? '❌ ' : '⬜ '}
                  {quest.title}
                </Text>
                <View style={{ backgroundColor: theme.colors.enchantedDeep, paddingHorizontal: theme.spacing.xs, marginLeft: theme.spacing.xs }}>
                  <Text style={[hudLabelText, { color: theme.colors.enchanted }]}>{quest.subject}</Text>
                </View>
              </View>
              <Text style={[captionText, { marginTop: 2 }]}>
                💰 {quest.xp_coins} coins · ⏱ +{quest.reward_mins} mins
              </Text>
              {quest.ai_feedback ? <Text style={[captionText, { color: theme.colors.textSecondary, marginTop: 2 }]}>{quest.ai_feedback}</Text> : null}
              {quest.status === 'pending' ? (
                <PixelButton
                  label={snappingQuestId === quest.id ? '📷 VERIFYING...' : '📷 SNAP PROOF'}
                  onPress={() => snapProof(quest)}
                  color={theme.colors.emerald}
                  disabled={snappingQuestId !== null}
                  style={{ marginTop: theme.spacing.xs, marginBottom: 0 }}
                />
              ) : null}
            </PixelSlot>
          ))
        )}
      </PixelCard>

      {/* Focus overlay */}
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

      {/* Game time overlay */}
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

      {/* Floating-timer shield chooser */}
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
    </ScrollView>
  );
});
