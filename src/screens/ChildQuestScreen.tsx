import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import {
  PixelButton,
  PixelCard,
  PixelIcon,
  PixelProgressBar,
  PixelSlot,
  usePixelStyles,
} from '../components/PixelCard';
import { PixelCoin } from '../components/PixelCoin';
import { PixelConfirmModal } from '../components/PixelConfirmModal';
import { useNotice } from '../components/PixelNoticeModal';
import { PomodoroShieldView } from '../components/PomodoroShieldView';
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
  triggerOvertimeLockOverlay,
} from '../native/androidMonitor';

const SUBJECT_ORDER = ['Math', 'English', 'Science', 'General'] as const;

/**
 * Pixelated loading bar: a fixed row of small square blocks that fill up as
 * `percent` advances, with the live percentage right beside it. Matches the
 * voxel theme via hard square blocks and theme colors.
 */
function PixelProgressBlocks({ percent, color }: { percent: number; color: string }) {
  const theme = useAppTheme();
  const { hudLabelText } = usePixelStyles();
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
  icon: 'coins' | 'sword' | 'controller' | 'fire';
}

export const ChildQuestScreen = function ChildQuestScreen(
  {
    childName,
    dailyLimitMins,
    view = 'full',
  }: {
    childName: string;
    dailyLimitMins: number;
    /** 'full' = dashboard (quests + forge); 'timer' = shield controls only. */
    view?: 'full' | 'timer';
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

  const refresh = useCallback(async () => {
    const data = await loadAppData();
    setCoins(data.profile.coins);
    setStreakDays(data.profile.streak_days);
    setQuests(data.quests);
    setUnlockedSeconds(Math.round(data.profile.unlocked_playtime_mins * 60));
  }, []);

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
  const statCells: StatCell[] = [
    { label: 'GOLD COINS', value: `${coins}`, color: theme.colors.gold, icon: 'coins' },
    { label: 'QUESTS DONE', value: `${verifiedCount}/${quests.length}`, color: theme.colors.emerald, icon: 'sword' },
    { label: 'GAME TIME', value: `${Math.floor(unlockedSeconds / 60)}m`, color: theme.colors.diamond, icon: 'controller' },
    { label: 'STREAK', value: `${streakDays}d`, color: theme.colors.enchanted, icon: 'fire' },
  ];

  if (view === 'timer') {
    return (
      <ScrollView style={{ flex: 1, backgroundColor: theme.colors.canvas }} contentContainerStyle={{ padding: theme.spacing.md, paddingBottom: 96 }}>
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
    <ScrollView style={{ flex: 1, backgroundColor: theme.colors.canvas }} contentContainerStyle={{ padding: theme.spacing.md, paddingBottom: 96 }}>
      {/* 4-stat HUD grid — fixed-height cards so the grid stays aligned */}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', marginBottom: theme.spacing.md }}>
        {statCells.map((cell) => (
          <View key={cell.label} style={{ width: '49%', marginBottom: theme.spacing.sm }}>
            <PixelCard style={{ marginBottom: 0, minHeight: 76, justifyContent: 'center', alignItems: 'center' }}>
              <Text style={[hudLabelText, { color: cell.color }]}>{cell.label}</Text>
              <Text style={[hudValueText, { color: cell.color }]}>{cell.value}</Text>
              <PixelIcon name={cell.icon} size={16} style={{ marginTop: 2 }} />
            </PixelCard>
          </View>
        ))}
      </View>

      {/* New homework quests */}
      <PixelCard icon="sword" title="+ NEW HOMEWORK QUESTS" badge="AI FORGE" badgeColor={theme.colors.enchanted}>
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
        <View style={{ flexDirection: 'row', alignItems: 'stretch' }}>
          <View style={{ flex: 1, marginRight: theme.spacing.sm }}>
            <PixelButton
              icon="camera"
              label="SNAP HOMEWORK"
              onPress={snapHomeworkList}
              color={theme.colors.slotSurface}
              textStyle={{ color: theme.colors.textPrimary }}
              style={{ marginBottom: 0, flex: 1 }}
            />
          </View>
          <View style={{ flex: 1 }}>
            <PixelButton
              icon="sword"
              label={generating ? 'FORGING...' : 'FORGE QUESTS'}
              onPress={generateQuests}
              color={theme.colors.enchanted}
              disabled={generating}
              style={{ marginBottom: 0, flex: 1 }}
            />
          </View>
        </View>
      </PixelCard>

      {/* Quest log — active work only; verified quests live in the LOGS tab */}
      <PixelCard icon="sword" title="TODAY'S QUEST LOG" badge={`${verifiedCount}/${quests.length} DONE`} badgeColor={theme.colors.emerald}>
        <PixelProgressBar value={verifiedCount} max={Math.max(quests.length, 1)} color={theme.colors.emerald} />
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
                        {subj.toUpperCase()}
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
                            {/* Tap the title row to expand/collapse */}
                            <Pressable
                              onPress={() => setExpandedQuestId(isExpanded ? null : quest.id)}
                              accessibilityRole="button"
                              accessibilityLabel={`Quest ${quest.title}`}
                              accessibilityState={{ expanded: isExpanded }}
                            >
                              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                                <PixelIcon name={statusIcon} size={14} style={{ marginRight: theme.spacing.xs }} />
                                <Text style={[hudTitleText, { flex: 1, fontSize: theme.typography.body }]} numberOfLines={2}>
                                  {quest.title}
                                </Text>
                                <Text style={[hudLabelText, { color: theme.colors.textMuted, marginLeft: theme.spacing.xs }]}>
                                  {isExpanded ? '▾' : '▸'}
                                </Text>
                              </View>
                              <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: theme.spacing.xs }}>
                                <PixelCoin size={13} style={{ marginRight: 5 }} />
                                <Text style={[captionText, { flex: 1 }]}>
                                  {quest.xp_coins} coins · +{quest.reward_mins} mins
                                </Text>
                              </View>
                            </Pressable>

                            {isExpanded ? (
                              <>
                                {quest.ai_feedback ? <Text style={[captionText, { color: theme.colors.textSecondary, marginTop: theme.spacing.xs }]}>{quest.ai_feedback}</Text> : null}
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
                                      {staged.length} PHOTO{staged.length === 1 ? '' : 'S'} STAGED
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
                                          Photo {i + 1}
                                        </Text>
                                        <Pressable
                                          onPress={() => removeStagedProof(quest.id, i)}
                                          accessibilityRole="button"
                                          accessibilityLabel={`Remove staged photo ${i + 1} from ${quest.title}`}
                                          hitSlop={8}
                                          style={{ minHeight: 44, justifyContent: 'center', marginLeft: theme.spacing.sm }}
                                        >
                                          <Text style={[hudLabelText, { color: theme.colors.redstone }]}>
                                            REMOVE
                                          </Text>
                                        </Pressable>
                                      </View>
                                    ))}
                                  </View>
                                ) : null}

                                {/* Add/retake photos — available on pending AND rejected quests */}
                                <View style={{ flexDirection: 'row', marginTop: theme.spacing.xs }}>
                                  <View style={{ flex: 1, marginRight: theme.spacing.xs }}>
                                    <PixelButton
                                      icon="camera"
                                      label={snappingQuestId === quest.id ? 'SNAPPING...' : 'SNAP PROOF'}
                                      onPress={() => snapProof(quest)}
                                      color={theme.colors.slotSurface}
                                      textStyle={{ color: theme.colors.textPrimary }}
                                      disabled={busy}
                                      style={{ marginBottom: 0 }}
                                    />
                                  </View>
                                  <View style={{ flex: 1 }}>
                                    <PixelButton
                                      icon="photo"
                                      label={pickingQuestId === quest.id ? 'PICKING...' : 'PICK PHOTO'}
                                      onPress={() => pickProofFromLibrary(quest)}
                                      color={theme.colors.slotSurface}
                                      textStyle={{ color: theme.colors.textPrimary }}
                                      disabled={busy}
                                      style={{ marginBottom: 0 }}
                                    />
                                  </View>
                                </View>
                                <PixelButton
                                  label={isVerifying ? 'VERIFYING...' : `VERIFY PROOF${staged.length > 0 ? ` (${staged.length})` : ''}`}
                                  onPress={() => verifyProof(quest)}
                                  color={theme.colors.emerald}
                                  disabled={busy || staged.length === 0}
                                  style={{ marginTop: theme.spacing.xs, marginBottom: 0 }}
                                />

                                {/* Low-key secondary actions at the bottom so they
                                    don't compete with the primary verify flow */}
                                <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: theme.spacing.xs }}>
                                  <Pressable
                                    onPress={busy ? undefined : () => startEditQuest(quest)}
                                    disabled={busy}
                                    accessibilityRole="button"
                                    accessibilityLabel={`Edit quest ${quest.title}`}
                                    accessibilityState={{ disabled: busy }}
                                    hitSlop={8}
                                    style={{ minHeight: 44, justifyContent: 'center' }}
                                  >
                                    <Text style={[hudLabelText, { color: busy ? theme.colors.textMuted : theme.colors.textSecondary }]}>
                                      EDIT
                                    </Text>
                                  </Pressable>
                                  <Pressable
                                    onPress={busy ? undefined : () => confirmDeleteQuest(quest)}
                                    disabled={busy}
                                    accessibilityRole="button"
                                    accessibilityLabel={`Delete quest ${quest.title}`}
                                    accessibilityState={{ disabled: busy }}
                                    hitSlop={8}
                                    style={{ minHeight: 44, justifyContent: 'center' }}
                                  >
                                    <Text style={[hudLabelText, { color: busy ? theme.colors.textMuted : theme.colors.redstone }]}>
                                      DELETE
                                    </Text>
                                  </Pressable>
                                </View>
                              </>
                            ) : (
                              /* Collapsed: one primary action — add proof or verify */
                              <View style={{ marginTop: theme.spacing.xs }}>
                                {staged.length > 0 ? (
                                  <PixelButton
                                    label={isVerifying ? 'VERIFYING...' : `VERIFY (${staged.length})`}
                                    onPress={() => verifyProof(quest)}
                                    color={theme.colors.emerald}
                                    disabled={busy || staged.length === 0}
                                    style={{ marginBottom: 0 }}
                                  />
                                ) : (
                                  <PixelButton
                                    icon="camera"
                                    label="ADD PROOF"
                                    onPress={() => setExpandedQuestId(quest.id)}
                                    color={theme.colors.slotSurface}
                                    textStyle={{ color: theme.colors.textPrimary }}
                                    disabled={busy}
                                    style={{ marginBottom: 0 }}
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
      </PixelCard>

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
