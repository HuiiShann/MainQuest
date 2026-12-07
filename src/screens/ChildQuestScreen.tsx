import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform, ScrollView, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { PixelConfirmModal } from '../components/PixelConfirmModal';
import { useNotice } from '../components/PixelNoticeModal';
import { PomodoroShieldView } from '../components/PomodoroShieldView';
import { AvatarVariant } from '../components/StudentAvatar';
import { AvatarConfig, defaultAvatarConfig } from '../constants/avatarSkins';
import { HeroPanel } from '../components/childDashboard/HeroPanel';
import { NextStepCard, pickNextStep } from '../components/childDashboard/NextStepCard';
import { QuestForgeCard } from '../components/childDashboard/QuestForgeCard';
import { QuestLog } from '../components/childDashboard/QuestLog';
import { QuestCard, QuestEditCard, StagedPhoto } from '../components/childDashboard/QuestCard';
import { ProofSheet } from '../components/childDashboard/ProofSheet';
import { useAppTheme } from '../theme/ThemeContext';
import { Quest, QuestSubtask } from '../types/database';
import { GeneratedQuest, breakdownHomework, compressProofPhoto, normalizeSubject, verifyHomeworkPhoto } from '../services/ilmuAi';
import {
  addQuests,
  awardCoinsAndMinutes,
  deleteQuest,
  loadAppData,
  localDayISO,
  reconcileChildQuestsToSupabase,
  subscribeAppData,
  syncPlaytimeToBackend,
  updateQuest,
  uploadHomeworkProofs,
  settleRealPlayAgainstBank,
} from '../services/storageService';
import { getTimerSnapshot, subscribeTimer } from '../services/timerManager';
import { getTodayGameMinutes, isNativeMonitorAvailable, triggerOvertimeLockOverlay } from '../native/androidMonitor';
import {
  clampCoins,
  clampMinutes,
  cleanQuestTitle,
  dedupeByTitle,
  effectiveQuestRewards,
  gameMinutesAvailableToday,
  getLevel,
  totalXpFromQuests,
} from '../services/questRules';


export const ChildQuestScreen = function ChildQuestScreen(
  {
    childName,
    dailyLimitMins,
    view = 'full',
    avatarVariant = 'boy',
    avatarConfig,
    onNavigateToTimer,
    initialFocusQuestId,
    onFocusQuestHandled,
  }: {
    childName: string;
    dailyLimitMins: number;
    /** 'full' = dashboard (quests + forge); 'timer' = shield controls only. */
    view?: 'full' | 'timer';
    /** Hero gender shown in the dashboard HUD (owned by App). */
    avatarVariant?: AvatarVariant;
    /** Equipped skin config — overrides avatarVariant when provided. */
    avatarConfig?: AvatarConfig;
    /** "See game time" in Next step → jump to the TIMER tab. */
    onNavigateToTimer?: () => void;
    /** Quest id to expand and scroll to when redirected from Adventure Log. */
    initialFocusQuestId?: string | null;
    onFocusQuestHandled?: () => void;
  }
) {
  const theme = useAppTheme();
  const { notice, noticeElement } = useNotice();
  const [unlockedSeconds, setUnlockedSeconds] = useState(0);
  const [quests, setQuests] = useState<Quest[]>([]);
  /** Bonus XP from daily check-ins (profile.xp_bonus). */
  const [xpBonus, setXpBonus] = useState(0);
  /** Real game minutes used today (Android with Usage Access); 0 when not tracked. */
  const [usedTodayMins, setUsedTodayMins] = useState(0);

  const [homeworkInput, setHomeworkInput] = useState('');
  const [homeworkPhotoBase64, setHomeworkPhotoBase64] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  /** Staged proof photos (base64 + local uri for upload), keyed by quest id. */
  const [stagedProofs, setStagedProofs] = useState<Record<string, StagedPhoto[]>>({});
  const [verifyingQuestId, setVerifyingQuestId] = useState<string | null>(null);
  /** 0–100 fake-but-smooth progress shown while a verification request runs. */
  const [verifyProgress, setVerifyProgress] = useState(0);
  const [snappingQuestId, setSnappingQuestId] = useState<string | null>(null);
  const [pickingQuestId, setPickingQuestId] = useState<string | null>(null);

  /** The quest whose detail rows are expanded (one at a time). */
  const [expandedQuestId, setExpandedQuestId] = useState<string | null>(null);

  // ---------------- Quest edit / delete state ----------------
  const [editingQuestId, setEditingQuestId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editSubject, setEditSubject] = useState('General');

  /** Dashboard ScrollView ref — QUESTS DONE taps scroll to the quest log. */
  const scrollViewRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  /** Measured y-offset of the TODAY'S QUEST LOG card (set via onLayout). */
  const questLogYRef = useRef(0);
  /** Measured y-offset of the QUEST FORGE card (for the "Next step" shortcut). */
  const forgeYRef = useRef(0);
  /** Prevents concurrent auto-verification passes for queued offline proofs. */
  const offlineSyncBusyRef = useRef(false);
  const verifyingQuestIdRef = useRef<string | null>(null);
  useEffect(() => {
    verifyingQuestIdRef.current = verifyingQuestId;
  }, [verifyingQuestId]);

  const refresh = useCallback(async () => {
    const data = await loadAppData();
    setQuests(data.quests);
    setXpBonus(data.profile.xp_bonus ?? 0);
    setUnlockedSeconds(Math.round(data.profile.unlocked_playtime_mins * 60));
    // Only real tracked usage counts against today's limit; the web/iOS mock
    // numbers must not shrink the child's available time.
    const used = await getTodayGameMinutes(dailyLimitMins);
    if (isNativeMonitorAvailable()) {
      await settleRealPlayAgainstBank(used, Boolean(getTimerSnapshot().gameTime));
      const fresh = await loadAppData();
      setUnlockedSeconds(Math.round(fresh.profile.unlocked_playtime_mins * 60));
    }
    setUsedTodayMins(isNativeMonitorAvailable() ? used : 0);
  }, [dailyLimitMins]);

  useEffect(() => {
    void Promise.resolve().then(refresh);
  }, [view, refresh]);

  // When a "Use game time" countdown ends (runs out or stopped early), the minutes are
  // deducted in the background; reload so "YOU CAN PLAY TODAY" and the button show
  // the new balance instead of the old one.
  useEffect(() => {
    let hadSession = Boolean(getTimerSnapshot().gameTime);
    return subscribeTimer(() => {
      const hasSession = Boolean(getTimerSnapshot().gameTime);
      if (hadSession && !hasSession) {
        void (async () => {
          // Games played during the session were already paid by the session itself:
          // mark them settled so Android usage tracking doesn't take them off again.
          if (isNativeMonitorAvailable()) {
            const used = await getTodayGameMinutes(dailyLimitMins);
            await settleRealPlayAgainstBank(used, true);
          }
          await refresh();
        })();
      }
      hadSession = hasSession;
    });
  }, [refresh, dailyLimitMins]);

  useEffect(() => {
    // Sync Child's authoritative quest list to Supabase (pruning any previously
    // deleted stale rows and pushing current statuses) so Parent stays 100% in step.
    void reconcileChildQuestsToSupabase();
    const appSub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void reconcileChildQuestsToSupabase();
    });
    const onOnline = () => void reconcileChildQuestsToSupabase();
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.addEventListener('online', onOnline);
    }
    // Stay in sync when the header bar's check-in (or another tab) changes data.
    const unsubApp = subscribeAppData(() => void refresh());
    return () => {
      unsubApp();
      appSub.remove();
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        window.removeEventListener('online', onOnline);
      }
    };
  }, [refresh]);

  // Redirect from Adventure Log (Failed Quests) → expand that quest and scroll to Quest Log.
  useEffect(() => {
    if (!initialFocusQuestId || view !== 'full') return;
    const timer = setTimeout(() => {
      setExpandedQuestId(initialFocusQuestId);
      scrollViewRef.current?.scrollTo({ y: questLogYRef.current, animated: true });
      onFocusQuestHandled?.();
    }, 100);
    return () => clearTimeout(timer);
  }, [initialFocusQuestId, view, onFocusQuestHandled]);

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
  const finishGameSession = useCallback(async (minutesSpent: number) => {
    const result = await syncPlaytimeToBackend('com.mainquest.playtime', 'MainQuest Game Time', minutesSpent);
    await refresh();
    if (result?.should_lock) {
      // Android: bring MainQuest to the front (best effort). Everywhere: say so in-app.
      if (isNativeMonitorAvailable()) void triggerOvertimeLockOverlay(childName);
      notice("TIME'S UP", "You've used your game time. Finish more quests to earn more — your guardian can see today's usage.", 'info');
    }
  }, [childName, notice, refresh]);

  // ---------------- Homework quests ----------------
  const generateQuests = async () => {
    if (!homeworkInput.trim() && !homeworkPhotoBase64) {
      notice('INPUT NEEDED', 'Type the homework list or snap a photo of it first.', 'error');
      return;
    }
    setGenerating(true);
    try {
      const breakdown = await breakdownHomework(
        homeworkInput.trim(),
        homeworkPhotoBase64 ?? undefined,
      );
      if (breakdown.invalidPhoto) {
        setHomeworkPhotoBase64(null);
        notice(
          'NO HOMEWORK LIST FOUND',
          breakdown.reason ||
            'The photo taken does not have a list of homework. Please snap a clear photo of your homework list.',
          'error',
          undefined,
          {
            label: 'RE-SNAP',
            icon: 'camera',
            color: theme.primary,
            onPress: () => {
              void snapHomeworkList();
            },
          },
        );
        return;
      }
      const generated: GeneratedQuest[] = breakdown.quests;
      const cleaned = generated
        .map((g) => {
          const title = cleanQuestTitle(g.title);
          return { ...g, title, subject: normalizeSubject(g.subject, title) };
        })
        .filter((g) => g.title.length > 0);
      const openTitles = quests.filter((q) => q.status !== 'verified').map((q) => q.title);
      const { kept, skipped } = dedupeByTitle(cleaned, openTitles);
      if (kept.length === 0) {
        notice('NOTHING NEW', 'These quests are already in your log.', 'info');
        return;
      }
      await addQuests(
        kept.map((g) => {
          const subtasks: QuestSubtask[] | undefined =
            g.subtasks && g.subtasks.length > 0
              ? g.subtasks.map((st, idx) => ({
                  id: `sub-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
                  title: st,
                  completed: false,
                }))
              : undefined;
          return {
            title: g.title,
            subject: g.subject,
            xp_coins: clampCoins(g.xp_coins),
            reward_mins: clampMinutes(g.reward_mins),
            // Due the same day it is added (today's homework, done today).
            due_date: localDayISO(),
            subtasks,
          };
        }),
      );
      setHomeworkInput('');
      setHomeworkPhotoBase64(null);
      await refresh();
      const skippedNote = skipped > 0 ? ` ${skipped} duplicate${skipped === 1 ? '' : 's'} skipped.` : '';
      const totalSubtasks = kept.reduce((sum, g) => sum + (g.subtasks?.length ?? 0), 0);
      const anyUsedAi = kept.some((g) => g.usedAi);
      if (!anyUsedAi) {
        notice(
          'QUEST ADDED OFFLINE',
          `${kept.length} quest${kept.length === 1 ? '' : 's'} added without AI subtasks (no Wi-Fi). You can still upload proof — it will verify once Wi-Fi returns.${skippedNote}`,
          'info',
        );
      } else if (kept.length === 1 && totalSubtasks > 0) {
        notice(
          'QUEST FORGED!',
          `"${kept[0].title}" added with ${totalSubtasks} checkpoint subtask${totalSubtasks === 1 ? '' : 's'}. Tap it to view checkpoints & add proof.${skippedNote}`,
          'success',
        );
      } else {
        notice(
          'QUESTS FORGED!',
          `${kept.length} new homework quest${kept.length === 1 ? '' : 's'} added to your log.${skippedNote}`,
          'success',
        );
      }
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

  /** Homework list from the gallery (e.g. a photo the teacher sent). */
  const pickHomeworkFromGallery = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.5, base64: true });
      if (result.canceled || !result.assets?.[0]) return;
      const base64 = result.assets[0].base64;
      if (!base64) {
        notice('PHOTO FAILED', 'Could not read that image. Try another photo.', 'error');
        return;
      }
      setHomeworkPhotoBase64(base64);
    } catch {
      notice('PHOTO FAILED', 'Something went wrong. Try choosing again.', 'error');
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

  /** Toggle one AI checkpoint subtask on a main quest. */
  const toggleSubtask = async (quest: Quest, subtaskId: string) => {
    const current = quest.subtasks ?? [];
    if (current.length === 0) return;
    const next = current.map((s) => (s.id === subtaskId ? { ...s, completed: !s.completed } : s));
    await updateQuest(quest.id, { subtasks: next });
    await refresh();
  };

  /** Remove one saved offline proof photo from a quest. */
  const removePendingProof = async (quest: Quest, index: number) => {
    const next = (quest.pending_proofs ?? []).filter((_, i) => i !== index);
    await updateQuest(quest.id, {
      pending_proofs: next.length > 0 ? next : undefined,
      ai_feedback: next.length > 0 ? quest.ai_feedback : null,
    });
    await refresh();
  };

  /**
   * Automatically verify any proofs that were saved offline once Wi-Fi returns.
   * Silently exits if still offline so the user is never spammed with errors.
   */
  const processPendingOfflineProofs = useCallback(async () => {
    if (offlineSyncBusyRef.current || verifyingQuestIdRef.current !== null) return;
    const data = await loadAppData();
    const queued = data.quests.filter(
      (q) => q.status !== 'verified' && Array.isArray(q.pending_proofs) && q.pending_proofs.length > 0,
    );
    if (queued.length === 0) return;

    offlineSyncBusyRef.current = true;
    const verifiedTitles: string[] = [];
    const rejectedTitles: string[] = [];
    let totalCoinsAwarded = 0;
    let totalMinsAwarded = 0;

    try {
      for (const quest of queued) {
        const pending = quest.pending_proofs ?? [];
        if (pending.length === 0) continue;
        const outcome = await verifyHomeworkPhoto(
          quest.title,
          pending.map((p) => p.base64),
        );
        if (outcome.source !== 'ai') {
          // Still offline — stop and try again later when Wi-Fi returns.
          break;
        }
        const verdict = outcome.result;
        const proofUrl = await uploadHomeworkProofs(pending, quest.id);
        await updateQuest(quest.id, {
          status: verdict.verified ? 'verified' : 'rejected',
          proof_image_url: proofUrl,
          ai_feedback: verdict.feedback,
          pending_proofs: undefined,
          ...(verdict.verified ? { verified_at: new Date().toISOString() } : {}),
        });
        if (verdict.verified) {
          const reward = effectiveQuestRewards(quest);
          await awardCoinsAndMinutes(reward.coins, reward.mins);
          totalCoinsAwarded += reward.coins;
          totalMinsAwarded += reward.mins;
          verifiedTitles.push(cleanQuestTitle(quest.title));
        } else {
          rejectedTitles.push(cleanQuestTitle(quest.title));
        }
      }

      if (verifiedTitles.length > 0 || rejectedTitles.length > 0) {
        await refresh();
        if (verifiedTitles.length > 0) {
          notice(
            'OFFLINE PROOF VERIFIED!',
            `${verifiedTitles.join(', ')} verified now that Wi-Fi is back! +${totalCoinsAwarded} coins, +${totalMinsAwarded} game minutes unlocked!`,
            'success',
          );
        } else if (rejectedTitles.length > 0) {
          notice(
            'OFFLINE PROOF CHECKED',
            `${rejectedTitles.join(', ')} was not verified. Tap the quest to view feedback and retake photos.`,
            'error',
          );
        }
      }
    } finally {
      offlineSyncBusyRef.current = false;
    }
  }, [refresh, notice]);

  const hasQueuedOfflineProofs = quests.some(
    (q) => q.status !== 'verified' && (q.pending_proofs?.length ?? 0) > 0,
  );

  // Auto-verify queued offline proofs on mount, app resume, online event, or 15s poll while queued.
  useEffect(() => {
    if (view !== 'full' || !hasQueuedOfflineProofs) return;
    void processPendingOfflineProofs();

    const appSub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void processPendingOfflineProofs();
    });
    const timer = setInterval(() => {
      void processPendingOfflineProofs();
    }, 15000);

    const onOnline = () => void processPendingOfflineProofs();
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.addEventListener('online', onOnline);
    }

    return () => {
      appSub.remove();
      clearInterval(timer);
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        window.removeEventListener('online', onOnline);
      }
    };
  }, [view, hasQueuedOfflineProofs, processPendingOfflineProofs]);

  /** Send ALL staged (and any offline-saved) photos for this main quest to the AI in one check. */
  const verifyProof = async (quest: Quest) => {
    const staged = stagedProofs[quest.id] ?? [];
    const savedOffline = quest.pending_proofs ?? [];
    const allPhotos = [...savedOffline, ...staged];
    if (allPhotos.length === 0) {
      notice('NO PROOF YET', 'Snap or pick at least one photo of your work first.', 'error');
      return;
    }
    setVerifyingQuestId(quest.id);
    setVerifyProgress(5);
    try {
      const outcome = await verifyHomeworkPhoto(
        quest.title,
        allPhotos.map((p) => p.base64),
      );
      const verdict = outcome.result;
      if (outcome.source !== 'ai') {
        // Offline / no Wi-Fi: save proof photos on the quest (unverified) so
        // they persist and auto-verify as soon as Wi-Fi comes back.
        const compressedProofs = await Promise.all(
          allPhotos.map(async (p) => ({
            uri: p.uri,
            base64: await compressProofPhoto(p.base64),
          })),
        );
        await updateQuest(quest.id, {
          pending_proofs: compressedProofs,
          ai_feedback: 'Proof saved offline — will be verified automatically when Wi-Fi is back.',
        });
        clearStagedProofs(quest.id);
        await refresh();
        notice(
          'PROOF SAVED OFFLINE',
          'Your proof photo is saved, but not verified yet because there is no Wi-Fi. It will be verified automatically when Wi-Fi is back!',
          'info',
        );
        return;
      }
      // Upload every photo for the cloud proof record (local-first storage).
      const proofUrl = await uploadHomeworkProofs(allPhotos, quest.id);
      // uploadHomeworkProof falls back to the on-device path when the cloud upload
      // fails — tell the child instead of silently leaving the parent without a photo.
      const uploadNote = /^https?:/i.test(proofUrl)
        ? ''
        : '\n\nHeads up: your photo could not be uploaded, so your guardian may not be able to see it.';
      await updateQuest(quest.id, {
        status: verdict.verified ? 'verified' : 'rejected',
        proof_image_url: proofUrl,
        ai_feedback: verdict.feedback,
        pending_proofs: undefined,
        ...(verdict.verified ? { verified_at: new Date().toISOString() } : {}),
      });
      if (verdict.verified) {
        const reward = effectiveQuestRewards(quest);
        await awardCoinsAndMinutes(reward.coins, reward.mins);
        clearStagedProofs(quest.id);
        await refresh();
        notice(
          reward.isOverdue ? 'OVERDUE QUEST CLEARED!' : 'QUEST VERIFIED!',
          reward.isOverdue
            ? `${verdict.feedback}\n\nOverdue catch-up (50% coins): +${reward.coins} coins unlocked!${uploadNote}`
            : `${verdict.feedback}\n\n+${reward.coins} coins, +${reward.mins} game minutes unlocked!${uploadNote}`,
          'success',
        );
      } else {
        // Keep the photos staged so the child can add/retry without re-snapping.
        if (savedOffline.length > 0 && staged.length === 0) {
          setStagedProofs((prev) => ({ ...prev, [quest.id]: savedOffline }));
        }
        await refresh();
        notice('NOT VERIFIED', `${verdict.feedback}\n\nYou can add or retake photos and submit again.${uploadNote}`, 'error');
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
    setEditSubject(normalizeSubject(quest.subject, quest.title));
  };

  const saveEditedQuest = async () => {
    if (!editingQuestId) return;
    const title = cleanQuestTitle(editTitle);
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
  const levelInfo = getLevel(totalXpFromQuests(quests, xpBonus));
  const bankMins = Math.floor(unlockedSeconds / 60);
  const gameMinsToday = gameMinutesAvailableToday(bankMins, dailyLimitMins, usedTodayMins);
  const stagedCounts = Object.fromEntries(Object.entries(stagedProofs).map(([id, list]) => [id, list.length]));
  const nextStep = pickNextStep(activeQuests, stagedCounts, quests.length, gameMinsToday);
  const busy = snappingQuestId !== null || pickingQuestId !== null || verifyingQuestId !== null;
  // The Add Proof sheet handles the open quest, so the list only needs to keep
  // a quest in view while it is edited inline or verified.
  const focusQuestId = editingQuestId ?? verifyingQuestId;
  /** Quest shown in the Add Proof sheet (closes itself once verified or deleted). */
  const sheetQuest = expandedQuestId ? activeQuests.find((q) => q.id === expandedQuestId) : undefined;

  const openQuest = (quest: Quest) => {
    setExpandedQuestId(quest.id);
  };

  if (view === 'timer') {
    return (
      <ScrollView style={{ flex: 1, backgroundColor: 'transparent' }} contentContainerStyle={{ padding: theme.spacing.md, paddingBottom: 120 }}>
        <PomodoroShieldView
          // Playable time is capped by what's left of today's limit.
          unlockedSeconds={Math.min(unlockedSeconds, gameMinsToday * 60)}
          bankMins={bankMins}
          dailyLimitMins={dailyLimitMins}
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
      contentContainerStyle={{ padding: theme.spacing.md, paddingBottom: 120, gap: 12 }}
    >
      <HeroPanel avatarConfig={avatarConfig ?? defaultAvatarConfig(avatarVariant)} levelInfo={levelInfo} />

      <NextStepCard
        step={nextStep}
        onOpenQuest={openQuest}
        onForge={() => scrollViewRef.current?.scrollTo({ y: forgeYRef.current, animated: true })}
        onPlay={() => onNavigateToTimer?.()}
      />


      <View onLayout={(e) => (forgeYRef.current = e.nativeEvent.layout.y)}>
        <QuestForgeCard
          homeworkInput={homeworkInput}
          onChangeHomework={setHomeworkInput}
          hasPhoto={homeworkPhotoBase64 !== null}
          onRemovePhoto={() => setHomeworkPhotoBase64(null)}
          onSnapHomework={snapHomeworkList}
          onPickHomework={pickHomeworkFromGallery}
          onForge={generateQuests}
          generating={generating}
        />
      </View>

      {/* Quest log — active work only; verified quests live in the LOGS tab */}
      <View onLayout={(e) => (questLogYRef.current = e.nativeEvent.layout.y)}>
        <QuestLog
          activeQuests={activeQuests}
          verifiedCount={verifiedCount}
          totalQuests={quests.length}
          focusQuestId={focusQuestId}
          renderQuest={(quest, subject, view) =>
            editingQuestId === quest.id ? (
              <QuestEditCard
                title={editTitle}
                subject={editSubject}
                onChangeTitle={setEditTitle}
                onChangeSubject={setEditSubject}
                onCancel={() => setEditingQuestId(null)}
                onSave={saveEditedQuest}
              />
            ) : (
              <QuestCard
                quest={quest}
                subject={subject}
                staged={stagedProofs[quest.id] ?? []}
                // Proof controls live in the Add Proof sheet; the list row stays slim.
                expanded={false}
                verifying={verifyingQuestId === quest.id}
                verifyProgress={verifyProgress}
                snapping={snappingQuestId === quest.id}
                picking={pickingQuestId === quest.id}
                busy={busy}
                onToggleExpanded={() => setExpandedQuestId(quest.id)}
                onSnap={() => snapProof(quest)}
                onPick={() => pickProofFromLibrary(quest)}
                onRemovePhoto={(i) => removeStagedProof(quest.id, i)}
                onRemovePendingProof={(i) => void removePendingProof(quest, i)}
                onToggleSubtask={(subId) => void toggleSubtask(quest, subId)}
                onVerify={() => verifyProof(quest)}
                onEdit={() => startEditQuest(quest)}
                onDelete={() => confirmDeleteQuest(quest)}
                compact={view.compact}
                hideSubjectChip={view.hideSubjectChip}
              />
            )
          }
        />
      </View>

      {/* Daily check-in calendar + milestone chests (STREAK stat tap) */}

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
      <ProofSheet
        visible={sheetQuest !== undefined}
        busy={busy}
        onClose={() => setExpandedQuestId(null)}
        overlay={sheetQuest ? noticeElement : null}
      >
        {sheetQuest ? (
          <QuestCard
            quest={sheetQuest}
            subject={normalizeSubject(sheetQuest.subject, sheetQuest.title)}
            staged={stagedProofs[sheetQuest.id] ?? []}
            expanded
            inSheet
            verifying={verifyingQuestId === sheetQuest.id}
            verifyProgress={verifyProgress}
            snapping={snappingQuestId === sheetQuest.id}
            picking={pickingQuestId === sheetQuest.id}
            busy={busy}
            onToggleExpanded={() => setExpandedQuestId(null)}
            onSnap={() => snapProof(sheetQuest)}
            onPick={() => pickProofFromLibrary(sheetQuest)}
            onRemovePhoto={(i) => removeStagedProof(sheetQuest.id, i)}
            onRemovePendingProof={(i) => void removePendingProof(sheetQuest, i)}
            onToggleSubtask={(subId) => void toggleSubtask(sheetQuest, subId)}
            onVerify={() => verifyProof(sheetQuest)}
            onEdit={() => {
              setExpandedQuestId(null);
              startEditQuest(sheetQuest);
            }}
            onDelete={() => {
              setExpandedQuestId(null);
              confirmDeleteQuest(sheetQuest);
            }}
          />
        ) : null}
      </ProofSheet>
      {/* While the sheet is open, notices render inside its Modal instead. */}
      {sheetQuest ? null : noticeElement}
    </ScrollView>
  );
};
