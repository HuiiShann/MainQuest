import React, { useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import { Chip, Panel, withAlpha } from '../../components/hud';
import { PixelButton, PixelIcon, PixelIconName, useSubjectTone } from '../../components/PixelCard';
import { PixelCoin } from '../../components/PixelCoin';
import { FilterPills, SubjectBoard, SubjectTab } from '../../components/SubjectTabs';
import { useAppTheme } from '../../theme/ThemeContext';
import { makeType, readableInk } from '../../theme/hudTheme';
import { Quest } from '../../types/database';
import { cleanQuestTitle, isOverdue } from '../../services/questRules';
import { normalizeSubject } from '../../services/ilmuAi';
import { ParentQuestFilter } from './useParentDashboard';
import { EmptyState } from '../../components/EmptyState';

/** Quests listed before "Show all". */
const PREVIEW_COUNT = 8;

interface Props {
  quests: Quest[];
  verifiedCount: number;
  questFilter: ParentQuestFilter;
  setQuestFilter: (f: ParentQuestFilter) => void;
  showAll: boolean;
  setShowAll: (fn: (v: boolean) => boolean) => void;
  onOpenQuest: (q: Quest) => void;
}

/** "Overdue 3 days" / "Due today" / "Due in 2 days" — no date math for the parent. */
function dueLabel(q: Quest, now: Date = new Date()): string {
  if (q.status === 'verified') return 'Done';
  if (!q.due_date) return '';
  const due = new Date(q.due_date.length === 10 ? `${q.due_date}T00:00:00` : q.due_date);
  if (Number.isNaN(due.getTime())) return '';
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const dueDay = new Date(due.getFullYear(), due.getMonth(), due.getDate());
  const days = Math.round((dueDay.getTime() - today.getTime()) / 86400000);
  if (days < 0) return `Overdue ${-days} day${days === -1 ? '' : 's'}`;
  if (days === 0) return 'Due today';
  if (days === 1) return 'Due tomorrow';
  return `Due in ${days} days`;
}

/** Proof waiting for review first, then other pending, then the rest. */
function reviewRank(q: Quest): number {
  if (q.proof_image_url && q.status !== 'verified') return 0;
  if (q.status === 'rejected') return 1;
  if (q.status === 'pending') return 2;
  return 3;
}

/**
 * Parent quest list in the Child Mode style: subject side tabs (like a
 * category rail) plus status filters on top. Both filters combine.
 */
export function ParentQuestBoard({ quests, verifiedCount, questFilter, setQuestFilter, showAll, setShowAll, onOpenQuest }: Props) {
  const theme = useAppTheme();
  const type = makeType(theme);
  const subjectTone = useSubjectTone();
  const [subject, setSubject] = useState<SubjectTab>('All');

  const overdue = (q: Quest) => q.status !== 'verified' && isOverdue(q.due_date, q.created_at);
  const subjectOf = (q: Quest) => normalizeSubject(q.subject, q.title);
  const inSubject = quests.filter((q) => subject === 'All' || subjectOf(q) === subject);
  const overdueCount = inSubject.filter(overdue).length;
  const proofCount = inSubject.filter((q) => Boolean(q.proof_image_url)).length;
  const filtered = inSubject
    .filter((q) => (questFilter === 'proof' ? Boolean(q.proof_image_url) : questFilter === 'overdue' ? overdue(q) : true))
    .sort((a, b) => reviewRank(a) - reviewRank(b) || (a.due_date ?? '').localeCompare(b.due_date ?? ''));
  const visible = showAll ? filtered : filtered.slice(0, PREVIEW_COUNT);
  const tabCount = (s: SubjectTab) => (s === 'All' ? quests.length : quests.filter((q) => subjectOf(q) === s).length);

  const statusTabs: { id: ParentQuestFilter; label: string; danger?: boolean }[] = [
    { id: 'all', label: `All ${inSubject.length}` },
    { id: 'proof', label: `Proof ${proofCount}` },
    { id: 'overdue', label: `Overdue ${overdueCount}`, danger: true },
  ];

  return (
    <Panel style={{ marginBottom: 12 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <PixelIcon name="old_script" size={16} />
          <Text style={type.sectionTitle}>Quests</Text>
        </View>
        <Text style={type.muted}>
          {verifiedCount}/{quests.length} done
        </Text>
      </View>

      <FilterPills pills={statusTabs} active={questFilter} onSelect={setQuestFilter} />

      <SubjectBoard
        subject={subject}
        onSelectSubject={(s) => {
          setSubject(s);
          setShowAll(() => false);
        }}
        countFor={tabCount}
      >
          {visible.length === 0 ? (
            <EmptyState icon="old_script" text={quests.length === 0 ? 'No quests yet.' : 'No quests match this filter.'} />
          ) : (
            visible.map((q) => {
              const subj = subjectOf(q);
              const tone = subjectTone(subj);
              const late = overdue(q);
              const due = dueLabel(q);
              const hasProof = Boolean(q.proof_image_url);
              const statusIcon: PixelIconName = q.status === 'verified' ? 'check' : q.status === 'rejected' ? 'cross' : 'hourglass';
              return (
                <Pressable
                  key={q.id}
                  onPress={() => onOpenQuest(q)}
                  accessibilityRole="button"
                  accessibilityLabel={`${cleanQuestTitle(q.title)}, ${subj}, ${q.status}${due ? `, ${due}` : ''}${hasProof ? ', has proof' : ''}`}
                  style={({ pressed }) => ({
                    minHeight: 56,
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 8,
                    padding: 8,
                    borderRadius: 8,
                    borderWidth: 2,
                    borderColor: late ? theme.danger : hasProof && q.status !== 'verified' ? theme.primary : theme.border,
                    backgroundColor: withAlpha(theme.slot, pressed ? 0.9 : 0.68),
                    ...(Platform.OS === 'web' ? ({ cursor: 'pointer' } as object) : null),
                  })}
                >
                  <PixelIcon name={statusIcon} size={14} />
                  <View style={{ flex: 1 }}>
                    <Text style={[type.questTitle, { fontSize: 14 }]} numberOfLines={2}>
                      {cleanQuestTitle(q.title)}
                    </Text>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginTop: 4 }}>
                      {subject === 'All' ? <Chip label={subj} tone={tone} /> : null}
                      {due ? (
                        <Text style={[type.muted, late ? { color: theme.danger } : q.status === 'verified' ? { color: theme.successText } : null]}>
                          {due}
                        </Text>
                      ) : null}
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
                        <PixelCoin size={11} />
                        <Text style={type.muted}>
                          {q.xp_coins} · +{q.reward_mins}m
                        </Text>
                      </View>
                    </View>
                  </View>
                  {hasProof ? (
                    <View
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 4,
                        paddingHorizontal: 8,
                        minHeight: 32,
                        borderRadius: 6,
                        backgroundColor: theme.primary,
                      }}
                    >
                      <PixelIcon name="photo" size={12} />
                      <Text style={[type.button, { fontSize: 12, color: readableInk(theme.primary) }]}>View</Text>
                    </View>
                  ) : null}
                </Pressable>
              );
            })
          )}
          {filtered.length > PREVIEW_COUNT ? (
            <PixelButton
              label={showAll ? 'Show less' : `Show all ${filtered.length}`}
              onPress={() => setShowAll((v) => !v)}
              color={theme.slotSurface}
              style={{ marginBottom: 0 }}
            />
          ) : null}
      </SubjectBoard>
      <Text style={[type.muted, { marginTop: 8 }]}>Tap a quest to see its proof and AI feedback.</Text>
    </Panel>
  );
}
