import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { HudBar, Panel } from '../hud';
import { usePixelStyles } from '../PixelCard';
import { useAppTheme } from '../../theme/ThemeContext';
import { makeType } from '../../theme/hudTheme';
import { Quest } from '../../types/database';
import { normalizeSubject } from '../../services/ilmuAi';
import { compareQuestPriority, isOverdue } from '../../services/questRules';
import { EmptyState } from '../EmptyState';
import { FilterPills, SubjectBoard, SubjectTab } from '../SubjectTabs';

/** Quests shown before "Show all". */
const PREVIEW_COUNT = 5;
type StatusFilter = 'all' | 'overdue';

interface Props {
  activeQuests: Quest[];
  verifiedCount: number;
  totalQuests: number;
  /** Quest that must stay visible (expanded / being edited / verifying). */
  focusQuestId: string | null;
  renderQuest: (quest: Quest, subject: string, view: { compact: boolean; hideSubjectChip: boolean }) => React.ReactNode;
}

/**
 * "Today's Quest Log": the same layout as the Parent quest board — subject
 * side tabs plus All / Overdue pills — so both roles read quests the same way.
 */
export function QuestLog({ activeQuests, verifiedCount, totalQuests, focusQuestId, renderQuest }: Props) {
  const theme = useAppTheme();
  const typeStyles = makeType(theme);
  const { hudLabelText, captionText } = usePixelStyles();
  const [subject, setSubject] = useState<SubjectTab>('All');
  const [filter, setFilter] = useState<StatusFilter>('all');
  const [showAll, setShowAll] = useState(false);
  const [lastFocus, setLastFocus] = useState<string | null>(focusQuestId);

  // A quest opened from "Next step" (or being edited/verified) must be on
  // screen: jump back to All when the focus changes.
  if (focusQuestId !== lastFocus) {
    setLastFocus(focusQuestId);
    if (focusQuestId) {
      setSubject('All');
      setFilter('all');
    }
  }

  const overdue = (q: Quest) => isOverdue(q.due_date, q.created_at);
  const subjectOf = (q: Quest) => normalizeSubject(q.subject, q.title);
  const inSubject = activeQuests.filter((q) => subject === 'All' || subjectOf(q) === subject);
  const overdueInSubject = inSubject.filter(overdue).length;
  const filtered = inSubject
    .filter((q) => (filter === 'overdue' ? overdue(q) : true))
    .sort((a, b) => Number(overdue(b)) - Number(overdue(a)) || compareQuestPriority(a, b));
  const visible = showAll ? filtered : filtered.filter((q, i) => i < PREVIEW_COUNT || q.id === focusQuestId);
  const tabCount = (s: SubjectTab) => (s === 'All' ? activeQuests.length : activeQuests.filter((q) => subjectOf(q) === s).length);

  return (
    <Panel style={{ marginBottom: 0 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
        <Text style={typeStyles.sectionTitle}>{"Today's Quest Log"}</Text>
        <Text style={typeStyles.muted}>
          {verifiedCount}/{totalQuests} done
        </Text>
      </View>
      <HudBar value={verifiedCount} max={Math.max(totalQuests, 1)} color={theme.success} />
      {verifiedCount > 0 ? (
        <Text style={[captionText, { marginTop: theme.spacing.xs }]}>
          {verifiedCount} verified quest{verifiedCount === 1 ? '' : 's'} moved to the LOGS tab.
        </Text>
      ) : null}
      {activeQuests.length === 0 ? (
        <EmptyState
          icon={totalQuests === 0 ? 'sword' : 'check'}
          text={totalQuests === 0 ? 'No quests yet. Forge your homework into quests above.' : 'All quests verified. Your trophies are in the LOGS tab.'}
        />
      ) : (
        <View style={{ marginTop: theme.spacing.sm }}>
          <FilterPills<StatusFilter>
            pills={[
              { id: 'all', label: `All ${inSubject.length}` },
              { id: 'overdue', label: `Overdue ${overdueInSubject}`, danger: true },
            ]}
            active={filter}
            onSelect={(f) => {
              setFilter(f);
              setShowAll(false);
            }}
          />
          <SubjectBoard
            subject={subject}
            onSelectSubject={(s) => {
              setSubject(s);
              setShowAll(false);
            }}
            countFor={tabCount}
          >
            {visible.length === 0 ? (
              <EmptyState icon="check" text={filter === 'overdue' ? 'Nothing overdue here.' : 'No open quests in this subject.'} />
            ) : (
              visible.map((quest) => <React.Fragment key={quest.id}>{renderQuest(quest, subjectOf(quest), { compact: true, hideSubjectChip: subject !== 'All' })}</React.Fragment>)
            )}
            {filtered.length > PREVIEW_COUNT ? (
              <Pressable
                onPress={() => setShowAll((v) => !v)}
                accessibilityRole="button"
                accessibilityLabel={showAll ? 'Show fewer quests' : `Show all ${filtered.length} quests`}
                style={{ minHeight: 44, justifyContent: 'center', alignItems: 'center' }}
              >
                <Text style={[hudLabelText, { color: theme.primary }]}>
                  {showAll ? 'Show fewer' : `Show all ${filtered.length}`}
                </Text>
              </Pressable>
            ) : null}
          </SubjectBoard>
        </View>
      )}
    </Panel>
  );
}
