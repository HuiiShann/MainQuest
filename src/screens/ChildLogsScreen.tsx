import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import {
  PixelButton,
  PixelCard,
  PixelIcon,
  PixelSlot,
  usePixelStyles,
} from '../components/PixelCard';
import { PixelCoin } from '../components/PixelCoin';
import { PixelConfirmModal } from '../components/PixelConfirmModal';
import { useNotice } from '../components/PixelNoticeModal';
import { useAppTheme } from '../theme/ThemeContext';
import { NpcChapter, Quest } from '../types/database';
import { ClearedBossRecord } from '../types/story';
import {
  deleteVerifiedQuestsWithoutProof,
  loadAppData,
  subscribeAppData,
} from '../services/storageService';
import { getClearedStoryStages, loadStoryData, subscribeStoryData } from '../services/storyService';
import { cleanQuestTitle } from '../services/questRules';
import { formatQuestDate, getQuestDoneIso } from '../services/format';
import { makeType } from '../theme/hudTheme';
import { EmptyState } from '../components/EmptyState';

function formatStoryStageTitle(stage: ClearedBossRecord): string {
  const stripped = stage.chapterTitle
    .trim()
    .replace(/^(?:chapter|chap\.?|ch\.?|unit|lesson|module|part|bab)\s*[.-]?\s*\d+\s*[:.\-–—]?\s*/i, '')
    .trim();
  const chapterHeading = stripped ? `${stage.chapterLabel}: ${stripped}` : stage.chapterLabel;
  return stage.subject ? `${stage.subject} · ${chapterHeading}` : chapterHeading;
}


function dayLabel(iso: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  const now = new Date();
  const startOfDay = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const dayDiff = Math.round((startOfDay(now) - startOfDay(d)) / 86400000);
  if (dayDiff === 0) return 'TODAY';
  if (dayDiff === 1) return 'YESTERDAY';
  return formatQuestDate(iso) || iso.slice(0, 10);
}

/**
 * AI feedback under a log entry: one line, with a MORE toggle only when the
 * text really needs more than one line (measured, not guessed from length).
 */
function FeedbackLine({ text, label, expanded, onToggle }: { text: string; label: string; expanded: boolean; onToggle: () => void }) {
  const theme = useAppTheme();
  const { hudLabelText, captionText } = usePixelStyles();
  const [overflows, setOverflows] = useState(false);
  const textStyle = [captionText, { color: theme.textSecondary }];
  return (
    <View style={{ marginTop: 2 }}>
      {/* Invisible full-width copy used only to count how many lines the text needs. */}
      <Text
        style={[textStyle, { position: 'absolute', left: 0, right: 0, opacity: 0 }]}
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        onTextLayout={(e) => setOverflows(e.nativeEvent.lines.length > 1)}
      >
        {text}
      </Text>
      {overflows ? (
        <Pressable
          onPress={onToggle}
          accessibilityRole="button"
          accessibilityLabel={label}
          accessibilityState={{ expanded }}
          hitSlop={8}
          style={{ minHeight: 44, justifyContent: 'center' }}
        >
          <Text style={textStyle} numberOfLines={expanded ? undefined : 1}>{text}</Text>
          <Text style={[hudLabelText, { color: theme.primary, marginTop: 2 }]}>{expanded ? '▾ LESS' : '▸ MORE'}</Text>
        </Pressable>
      ) : (
        <Text style={textStyle}>{text}</Text>
      )}
    </View>
  );
}

/**
 * Roughly how many mono caption characters fit on one line of a log slot at
 * phone width. Longer feedback is truncated to one line with a MORE toggle;
 * shorter feedback renders as plain text. (A length check instead of
 * onTextLayout, which is unreliable on react-native-web.)
 */

export function ChildLogsScreen({ onGoToQuests }: { onGoToQuests: (questId?: string) => void }) {
  const theme = useAppTheme();
  const { notice, noticeElement } = useNotice();
  const { hudTitleText, hudLabelText, hudValueText, bodyText, captionText } = usePixelStyles();
  const [quests, setQuests] = useState<Quest[]>([]);
  const [chapters, setChapters] = useState<NpcChapter[]>([]);
  const [storyCleared, setStoryCleared] = useState<ClearedBossRecord[]>([]);
  const [showOlder, setShowOlder] = useState(false);
  const [showAllStages, setShowAllStages] = useState(false);
  /** Per-quest expanded AI feedback (default one line, tap to expand). */
  const [expandedFeedback, setExpandedFeedback] = useState<Record<string, boolean>>({});
  const [confirmCleanNoProof, setConfirmCleanNoProof] = useState(false);

  const refresh = useCallback(async () => {
    const [data, storyData] = await Promise.all([loadAppData(), loadStoryData()]);
    setQuests(data.quests);
    setChapters(data.chapters);
    setStoryCleared(getClearedStoryStages(storyData));
  }, []);

  useEffect(() => {
    void Promise.resolve().then(refresh);
    const unsubStory = subscribeStoryData(() => {
      void refresh();
    });
    const unsubApp = subscribeAppData(() => {
      void refresh();
    });
    return () => {
      unsubStory();
      unsubApp();
    };
  }, [refresh]);

  const verified = quests.filter((q) => q.status === 'verified');
  const photoLessVerified = verified.filter((q) => !q.proof_image_url || !q.proof_image_url.trim());
  const rejected = quests.filter((q) => q.status === 'rejected');
  const legacyCleared = chapters.filter((c) => c.cleared);
  const clearedStages = [
    ...storyCleared.map((s) => ({
      id: s.id,
      title: formatStoryStageTitle(s),
      subtitle: `Wizard Boss defeated · +${s.rewardCoins} coins · +${s.rewardMins} mins`,
      rewardCoins: s.rewardCoins,
      clearedAt: s.clearedAt,
    })),
    ...legacyCleared.map((c) => ({
      id: c.id,
      title: c.chapter_title,
      subtitle: `Boss ${c.npc_name} defeated · +${c.reward_coins} coins`,
      rewardCoins: c.reward_coins,
      clearedAt: c.created_at,
    })),
  ].sort((a, b) => (a.clearedAt < b.clearedAt ? 1 : -1));
  const totalCoinsEarned =
    verified.reduce((sum, q) => sum + q.xp_coins, 0) +
    clearedStages.reduce((sum, c) => sum + c.rewardCoins, 0);

  // Group verified quests by local verification day, newest done first.
  const grouped = new Map<string, Quest[]>();
  for (const q of [...verified].sort((a, b) => (getQuestDoneIso(a) < getQuestDoneIso(b) ? 1 : -1))) {
    const label = dayLabel(getQuestDoneIso(q));
    const list = grouped.get(label);
    if (list) list.push(q);
    else grouped.set(label, [q]);
  }
  const groups = Array.from(grouped.entries());
  const visibleGroups = showOlder ? groups : groups.slice(0, 7);

  return (
    <ScrollView style={{ flex: 1, backgroundColor: 'transparent' }} contentContainerStyle={{ padding: theme.spacing.md, paddingBottom: 96 }}>
      <PixelCard icon="old_script" title="ADVENTURE LOG" badge={`${verified.length} QUESTS DONE`} badgeColor={theme.success}>
        {/* Two summary blocks mirroring the DASH stat grid */}
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: theme.spacing.sm }}>
          <PixelSlot style={{ flex: 1, marginRight: theme.spacing.xs, marginBottom: 0, minHeight: 64, justifyContent: 'center' }}>
            <Text style={[hudLabelText, { color: theme.goldText }]}>COINS EARNED</Text>
            <Text style={[hudValueText, { color: theme.goldText }]}>{totalCoinsEarned}</Text>
          </PixelSlot>
          <PixelSlot style={{ flex: 1, marginBottom: 0, minHeight: 64, justifyContent: 'center' }}>
            <Text style={[hudLabelText, { color: theme.enchanted }]}>BOSSES CLEARED</Text>
            <Text style={[hudValueText, { color: theme.enchanted }]}>{clearedStages.length}</Text>
          </PixelSlot>
        </View>
        {photoLessVerified.length > 0 ? (
          <PixelButton
            icon="cross"
            label={`Clean ${photoLessVerified.length} old quest${photoLessVerified.length === 1 ? '' : 's'} without photo`}
            onPress={() => setConfirmCleanNoProof(true)}
            color={theme.danger}
            style={{ marginBottom: theme.spacing.sm }}
          />
        ) : null}
        {verified.length === 0 ? (
          <PixelSlot>
            <EmptyState icon="old_script" text="No completed quests yet. Your legend starts on the Dashboard." />
            <PixelButton icon="sword" label="Go to quests" onPress={() => onGoToQuests()} color={theme.enchanted} style={{ marginTop: theme.spacing.xs, marginBottom: 0 }} />
          </PixelSlot>
        ) : (
          visibleGroups.map(([label, dayQuests]) => (
            <View key={label} style={{ marginBottom: theme.spacing.xs }}>
              <Text style={[hudLabelText, { color: theme.textMuted, marginBottom: theme.spacing.xs, letterSpacing: 1 }]}>
                {label}
              </Text>
              {dayQuests.map((q) => (
                <PixelSlot key={q.id}>
                  {/* Row 1: title (two lines) */}
                  <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <PixelIcon name="check" size={14} style={{ marginRight: theme.spacing.sm }} />
                    {/* Quest names keep their own case, like on the dashboard. */}
                    <Text style={[makeType(theme).questTitle, { flex: 1 }]} numberOfLines={2}>
                      {cleanQuestTitle(q.title)}
                    </Text>
                  </View>
                  {/* Row 2: rewards + done date + missing-photo badge if legacy offline entry */}
                  <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginTop: 2 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                      <PixelCoin size={11} style={{ marginRight: 4 }} />
                      <Text style={[captionText, { color: theme.goldText }]}>
                        +{q.xp_coins} coins · +{q.reward_mins} mins
                      </Text>
                    </View>
                    {formatQuestDate(getQuestDoneIso(q)) ? (
                      <Text style={[captionText, { color: theme.successText }]}>
                        Done {formatQuestDate(getQuestDoneIso(q))}
                      </Text>
                    ) : null}
                    {!q.proof_image_url || !q.proof_image_url.trim() ? (
                      <Text style={[hudLabelText, { color: theme.danger, fontSize: 10 }]}>NO PHOTO</Text>
                    ) : null}
                  </View>
                  {/* Row 3: AI feedback, one line, tap to expand (▸ MORE / ▾ LESS hints) */}
                  {q.ai_feedback ? (
                    <FeedbackLine
                      text={q.ai_feedback}
                      label={`AI feedback for ${q.title}`}
                      expanded={Boolean(expandedFeedback[q.id])}
                      onToggle={() => setExpandedFeedback((prev) => ({ ...prev, [q.id]: !prev[q.id] }))}
                    />
                  ) : null}
                </PixelSlot>
              ))}
            </View>
          ))
        )}
        {!showOlder && groups.length > 7 ? (
          <PixelButton
            label={`Show older (${groups.length - 7} DAYS)`}
            onPress={() => setShowOlder(true)}
            color={theme.slotSurface}
            textStyle={{ color: theme.textPrimary }}
            style={{ marginTop: theme.spacing.xs, marginBottom: 0 }}
          />
        ) : null}
      </PixelCard>

      {rejected.length > 0 ? (
        <PixelCard icon="cross" title="FAILED QUESTS" badge={`${rejected.length}`} badgeColor={theme.danger}>
          {rejected.map((q) => (
            <Pressable
              key={q.id}
              onPress={() => onGoToQuests(q.id)}
              accessibilityRole="button"
              accessibilityLabel={`Go to ${q.title} on Dashboard`}
              style={({ pressed }) => ({ opacity: pressed ? 0.8 : 1 })}
            >
              <PixelSlot>
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <PixelIcon name="cross" size={14} style={{ marginRight: theme.spacing.sm }} />
                  <Text style={[bodyText, { flex: 1, color: theme.textPrimary }]} numberOfLines={2}>
                    {cleanQuestTitle(q.title)}
                  </Text>
                </View>
                {formatQuestDate(q.created_at) ? (
                  <Text style={[captionText, { color: theme.textMuted, marginTop: 2 }]}>
                    {formatQuestDate(q.created_at)}
                  </Text>
                ) : null}
                {q.ai_feedback ? (
                  <Text style={[captionText, { color: theme.textSecondary, marginTop: 2 }]} numberOfLines={2}>
                    {q.ai_feedback}
                  </Text>
                ) : null}
                <Text style={[hudLabelText, { color: theme.primary, marginTop: 4 }]}>
                  VIEW ON DASHBOARD ▸
                </Text>
              </PixelSlot>
            </Pressable>
          ))}
        </PixelCard>
      ) : null}

      <PixelCard icon="pixel_monster" title="CLEARED NPC STAGES" badge={`${clearedStages.length} CLEARED`} badgeColor={theme.gold}>
        {clearedStages.length === 0 ? (
          <PixelSlot style={{ marginBottom: 0 }}>
            <EmptyState icon="pixel_monster" text="No boss stages cleared yet. Defeat a chapter boss in the Map tab!" />
          </PixelSlot>
        ) : (
          (showAllStages ? clearedStages : clearedStages.slice(0, 3)).map((c) => (
            <PixelSlot key={c.id}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Text style={[hudTitleText, { flex: 1, fontSize: theme.typography.body }]} numberOfLines={2}>
                  {c.title}
                </Text>
                {c.clearedAt ? (
                  <Text style={[hudLabelText, { color: theme.textMuted, marginLeft: theme.spacing.xs }]}>
                    {dayLabel(c.clearedAt)}
                  </Text>
                ) : null}
              </View>
              <Text style={[captionText, { color: theme.goldText, marginTop: 2 }]}>
                {c.subtitle}
              </Text>
            </PixelSlot>
          ))
        )}
        {clearedStages.length > 3 ? (
          <PixelButton
            label={showAllStages ? 'Show less' : `Show all (${clearedStages.length})`}
            onPress={() => setShowAllStages((v) => !v)}
            color={theme.slotSurface}
            textStyle={{ color: theme.textPrimary }}
            style={{ marginTop: theme.spacing.xs, marginBottom: 0 }}
          />
        ) : null}
      </PixelCard>

      <PixelConfirmModal
        visible={confirmCleanNoProof}
        title="CLEAN OLD QUESTS?"
        message={`Delete ${photoLessVerified.length} old verified quest${photoLessVerified.length === 1 ? '' : 's'} that have no proof photo? Your Story maps and quests with photos will stay safe.`}
        confirmLabel="DELETE ALL"
        cancelLabel="CANCEL"
        destructive
        onConfirm={() => {
          setConfirmCleanNoProof(false);
          void (async () => {
            const removed = await deleteVerifiedQuestsWithoutProof();
            await refresh();
            notice(
              'CLEANUP DONE',
              `Removed ${removed} old quest${removed === 1 ? '' : 's'} without proof photos from both this device and Supabase.`,
              'success',
            );
          })();
        }}
        onCancel={() => setConfirmCleanNoProof(false)}
      />

      {noticeElement}
    </ScrollView>
  );
}
