import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Chip, Panel } from '../../components/hud';
import { PixelButton, PixelIcon, PixelIconName, PixelSlot, useSubjectTone } from '../../components/PixelCard';
import { PixelCoin } from '../../components/PixelCoin';
import { FilterPills, SubjectBoard, SubjectTab } from '../../components/SubjectTabs';
import { useAppTheme } from '../../theme/ThemeContext';
import { makeType, readableInk } from '../../theme/hudTheme';
import { Quest } from '../../types/database';
import { cleanQuestTitle, isOverdue } from '../../services/questRules';
import { formatQuestDate, getQuestDoneIso } from '../../services/format';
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
  if (q.status === 'verified') return '';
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
export function ParentQuestBoard({ quests, verifiedCount: _verifiedCount, questFilter, setQuestFilter, showAll, setShowAll, onOpenQuest }: Props) {
  const theme = useAppTheme();
  const type = makeType(theme);
  const subjectTone = useSubjectTone();
  const [subject, setSubject] = useState<SubjectTab>('All');

  const overdue = (q: Quest) => q.status !== 'verified' && isOverdue(q.due_date, q.created_at);
  // "Today" = open quests still in time; overdue ones live in their own pill.
  const isHomework = (q: Quest) => q.status !== 'verified' && !overdue(q);
  const isDoneWithProof = (q: Quest) => q.status === 'verified' && Boolean(q.proof_image_url && q.proof_image_url.trim());
  const matchesFilter = (q: Quest) =>
    questFilter === 'proof' ? isDoneWithProof(q) : questFilter === 'overdue' ? overdue(q) : isHomework(q);
  const subjectOf = (q: Quest) => normalizeSubject(q.subject, q.title);
  const inSubject = quests.filter((q) => subject === 'All' || subjectOf(q) === subject);
  const homeworkCount = inSubject.filter(isHomework).length;
  const doneCount = inSubject.filter(isDoneWithProof).length;
  const overdueCount = inSubject.filter(overdue).length;
  const filtered = inSubject
    .filter(matchesFilter)
    .sort((a, b) =>
      questFilter === 'proof'
        ? getQuestDoneIso(b).localeCompare(getQuestDoneIso(a))
        : reviewRank(a) - reviewRank(b) || (a.due_date ?? '').localeCompare(b.due_date ?? ''),
    );
  const visible = showAll ? filtered : filtered.slice(0, PREVIEW_COUNT);
  const tabCount = (s: SubjectTab) =>
    quests.filter((q) => matchesFilter(q) && (s === 'All' || subjectOf(q) === s)).length;

  const statusTabs: { id: ParentQuestFilter; label: string; danger?: boolean }[] = [
    { id: 'all', label: `Today ${homeworkCount}` },
    { id: 'proof', label: `Done ${doneCount}` },
    { id: 'overdue', label: `Overdue ${overdueCount}`, danger: true },
  ];

  return (
    <Panel style={{ marginBottom: 12 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <PixelIcon name="old_script" size={16} />
          <Text style={type.sectionTitle}>Quests</Text>
        </View>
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
              const dateText = formatQuestDate(q.status === 'verified' ? getQuestDoneIso(q) : q.created_at);
              const dateLabel = dateText ? (q.status === 'verified' ? `Done ${dateText}` : dateText) : q.status === 'verified' ? 'Done' : '';
              const hasProof = Boolean(q.proof_image_url);
              const statusIcon: PixelIconName = q.status === 'verified' ? 'check' : q.status === 'rejected' ? 'cross' : 'hourglass';
              return (
                <PixelSlot key={q.id}>
                  <Pressable
                    onPress={() => onOpenQuest(q)}
                    accessibilityRole="button"
                    accessibilityLabel={`${cleanQuestTitle(q.title)}, ${subj}, ${q.status}${dateLabel ? `, ${dateLabel}` : ''}${due ? `, ${due}` : ''}${hasProof ? ', has proof' : ''}`}
                    style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}
                  >
                    {/* Same row layout as the Child "Today's Quest Log" compact card. */}
                    <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
                      <View style={{ flex: 1 }}>
                        <Text style={[type.questTitle, { fontSize: 14 }]} numberOfLines={2}>
                          {cleanQuestTitle(q.title)}
                        </Text>
                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginTop: 5 }}>
                          {subject === 'All' ? <Chip label={subj} tone={tone} /> : null}
                          {dateLabel ? (
                            <Text style={[type.muted, q.status === 'verified' ? { color: theme.successText } : null]}>
                              {dateLabel}
                            </Text>
                          ) : null}
                          {due ? (
                            <Text style={[type.muted, late ? { color: theme.danger } : null]}>
                              {due}
                            </Text>
                          ) : null}
                          {late ? <Chip label="Overdue · 50%" tone={{ fg: theme.danger, border: theme.danger, bg: 'transparent' }} /> : null}
                          {hasProof ? <Chip label="Proof ready" tone={{ fg: theme.primary, border: theme.primary, bg: 'transparent' }} /> : null}
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
                            <PixelCoin size={11} />
                            <Text style={type.muted}>
                              {q.xp_coins} · +{q.reward_mins}m
                            </Text>
                          </View>
                        </View>
                      </View>
                    </View>
                    {/* Status on the right, same as the Child log row. */}
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <PixelIcon name={statusIcon} size={14} />
                      <Text style={[type.button, { fontSize: 12, color: readableInk(theme.primary) }]}>▸</Text>
                    </View>
                  </Pressable>
                </PixelSlot>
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
