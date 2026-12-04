import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Chip, HudBar, Panel } from '../hud';
import { usePixelStyles, useSubjectTone } from '../PixelCard';
import { useAppTheme } from '../../theme/ThemeContext';
import { makeType } from '../../theme/hudTheme';
import { Quest } from '../../types/database';
import { normalizeSubject } from '../../services/ilmuAi';
import { compareQuestPriority, isOverdue } from '../../services/questRules';
import { QUEST_SUBJECTS } from './QuestCard';

/** Quests shown per subject folder before "Show all". */
const FOLDER_PREVIEW = 3;

interface Props {
  activeQuests: Quest[];
  verifiedCount: number;
  totalQuests: number;
  /** Quest that must stay visible (expanded / being edited / verifying). */
  focusQuestId: string | null;
  renderQuest: (quest: Quest, subject: string) => React.ReactNode;
}


/** "Today's Quest Log": open quests grouped into collapsible subject folders. */
export function QuestLog({ activeQuests, verifiedCount, totalQuests, focusQuestId, renderQuest }: Props) {
  const theme = useAppTheme();
  const typeStyles = makeType(theme);
  const { hudLabelText, captionText } = usePixelStyles();
  const subjectTone = useSubjectTone();
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [showAll, setShowAll] = useState<Record<string, boolean>>({});

  const overdueQuests = activeQuests.filter((q) => isOverdue(q.due_date, q.created_at));
  const overdueCount = overdueQuests.length;

  const grouped = new Map<string, Quest[]>();
  if (overdueQuests.length > 0) {
    grouped.set('Overdue', overdueQuests);
  }
  for (const q of activeQuests) {
    if (isOverdue(q.due_date, q.created_at)) continue;
    const subj = normalizeSubject(q.subject, q.title);
    const list = grouped.get(subj);
    if (list) list.push(q);
    else grouped.set(subj, [q]);
  }
  const orderedSubjects = [
    ...(grouped.has('Overdue') ? ['Overdue'] : []),
    ...QUEST_SUBJECTS.filter((s) => grouped.has(s)),
    ...Array.from(grouped.keys()).filter(
      (s) => s !== 'Overdue' && !(QUEST_SUBJECTS as readonly string[]).includes(s),
    ),
  ];

  return (
    <Panel style={{ marginBottom: 0 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
        <Text style={typeStyles.sectionTitle}>{"Today's Quest Log"}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          {overdueCount > 0 ? (
            <Text style={[hudLabelText, { color: theme.danger }]}>{overdueCount} OVERDUE</Text>
          ) : null}
          <Text style={typeStyles.muted}>
            {verifiedCount}/{totalQuests} done · {activeQuests.length} open
          </Text>
        </View>
      </View>
      <HudBar value={verifiedCount} max={Math.max(totalQuests, 1)} color={theme.success} />
      {verifiedCount > 0 ? (
        <Text style={[captionText, { marginTop: theme.spacing.xs }]}>
          {verifiedCount} verified quest{verifiedCount === 1 ? '' : 's'} moved to the LOGS tab.
        </Text>
      ) : null}
      {activeQuests.length === 0 ? (
        <Text style={[captionText, { marginTop: theme.spacing.sm }]}>
          {totalQuests === 0 ? 'No quests yet — forge some homework quests above!' : 'All quests verified — check the LOGS tab for your trophies!'}
        </Text>
      ) : (
        orderedSubjects.map((subj) => {
          const subjectQuests = (grouped.get(subj) ?? []).slice().sort(compareQuestPriority);
          const hasFocus = subjectQuests.some((q) => q.id === focusQuestId);
          // A focused quest (opened from "Next step", being edited/verified) forces its folder open.
          const isCollapsed = Boolean(collapsed[subj]) && !hasFocus;
          const expandedList = Boolean(showAll[subj]);
          const visible = expandedList
            ? subjectQuests
            : subjectQuests.filter((q, i) => i < FOLDER_PREVIEW || q.id === focusQuestId);
          const hidden = subjectQuests.length - visible.length;
          const isOverdueFolder = subj === 'Overdue';
          const baseTone = subjectTone(subj);
          const tone = isOverdueFolder
            ? {
                fg: theme.danger,
                border: theme.danger,
                bg: theme.name === 'pink' ? 'rgba(225, 29, 72, 0.12)' : 'rgba(248, 113, 113, 0.14)',
              }
            : baseTone;
          return (
            <View key={subj} style={{ marginTop: theme.spacing.sm }}>
              <Pressable
                onPress={() => setCollapsed((prev) => ({ ...prev, [subj]: !prev[subj] }))}
                accessibilityRole="button"
                accessibilityLabel={`${subj} folder, ${subjectQuests.length} quests`}
                accessibilityState={{ expanded: !isCollapsed }}
                style={{
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  minHeight: 44,
                  backgroundColor: tone.bg,
                  borderWidth: 1,
                  borderColor: tone.border,
                  borderRadius: 8,
                  paddingHorizontal: theme.spacing.sm,
                  marginBottom: isCollapsed ? 0 : theme.spacing.xs,
                }}
              >
                <Chip label={subj.toUpperCase()} tone={tone} />
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Text style={[typeStyles.muted, { color: tone.fg }]}>
                    {subjectQuests.length} {subjectQuests.length === 1 ? 'quest' : 'quests'}
                  </Text>
                  <Text style={[hudLabelText, { color: tone.fg }]}>{isCollapsed ? '▸' : '▾'}</Text>
                </View>
              </Pressable>

              {!isCollapsed ? (
                <>
                  {visible.map((quest) => (
                    <React.Fragment key={quest.id}>
                      {renderQuest(quest, normalizeSubject(quest.subject, quest.title))}
                    </React.Fragment>
                  ))}
                  {hidden > 0 || expandedList ? (
                    <Pressable
                      onPress={() => setShowAll((prev) => ({ ...prev, [subj]: !prev[subj] }))}
                      accessibilityRole="button"
                      accessibilityLabel={expandedList ? `Show fewer ${subj} quests` : `Show all ${subjectQuests.length} ${subj} quests`}
                      style={{ minHeight: 44, justifyContent: 'center', alignItems: 'center' }}
                    >
                      <Text style={[hudLabelText, { color: tone.fg }]}>
                        {expandedList ? '▴ Show fewer' : `▾ Show all ${subjectQuests.length}`}
                      </Text>
                    </Pressable>
                  ) : null}
                </>
              ) : null}
            </View>
          );
        })
      )}
    </Panel>
  );
}
