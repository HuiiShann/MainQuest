import React from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { Chip, HudBar, HudButton, Slot } from '../hud';
import { PixelIcon, PixelSlot, usePixelStyles, useSubjectTone } from '../PixelCard';
import { AnimatedPixelCoin } from '../PixelStatIcons';
import { IconFlask, IconMath, IconScroll, IconSubjectAll, IconSubjectGeneral } from '../pixelIcons';
import { useAppTheme } from '../../theme/ThemeContext';
import { makeType } from '../../theme/hudTheme';
import { Quest } from '../../types/database';
import { cleanQuestTitle, effectiveQuestRewards } from '../../services/questRules';
import { formatQuestDate, getQuestDoneIso } from '../../services/format';

export const QUEST_SUBJECTS = ['Math', 'English', 'Science', 'General'] as const;

export interface StagedPhoto {
  base64: string;
  uri: string;
}

interface Props {
  quest: Quest;
  /** Normalized subject used for the icon/chip. */
  subject: string;
  staged: StagedPhoto[];
  expanded: boolean;
  verifying: boolean;
  verifyProgress: number;
  snapping: boolean;
  picking: boolean;
  /** Any photo/verify action is running somewhere — blocks other actions. */
  busy: boolean;
  onToggleExpanded: () => void;
  onSnap: () => void;
  onPick: () => void;
  onRemovePhoto: (index: number) => void;
  onRemovePendingProof?: (index: number) => void;
  onToggleSubtask?: (subtaskId: string) => void;
  onVerify: () => void;
  onEdit: () => void;
  onDelete: () => void;
  /** Slim row for the subject board: no big icon; tap the row for proof controls. */
  compact?: boolean;
  /** Hide the subject chip when the board already filters to one subject. */
  hideSubjectChip?: boolean;
  /** Shown inside the Add Proof sheet: the header is not a toggle. */
  inSheet?: boolean;
}

function SubjectIcon({ subject }: { subject: string }) {
  if (subject === 'Math') return <IconMath size={26} />;
  if (subject === 'Science') return <IconFlask size={26} />;
  if (subject === 'English') return <IconScroll size={26} />;
  if (subject === 'General') return <IconSubjectGeneral size={26} />;
  return <IconSubjectAll size={26} />;
}

/** One quest in the dashboard log: collapsed summary, or proof controls when expanded. */
export function QuestCard(props: Props) {
  const { quest, subject, staged, expanded, verifying, busy } = props;
  const theme = useAppTheme();
  const typeStyles = makeType(theme);
  const { hudLabelText, captionText } = usePixelStyles();
  const tone = useSubjectTone()(subject);
  const reward = effectiveQuestRewards(quest);
  const overdue = reward.isOverdue;
  const subtasks = quest.subtasks ?? [];
  const doneSubtasks = subtasks.filter((s) => s.completed).length;
  const pendingProofs = quest.pending_proofs ?? [];
  const totalPhotosReady = staged.length + pendingProofs.length;
  // Pending work shows an hourglass — a check would read as "already done".
  const statusIcon = quest.status === 'rejected' ? 'cross' : quest.status === 'verified' ? 'check' : 'hourglass';
  const photoCount = `${staged.length} photo${staged.length === 1 ? '' : 's'} ready`;
  const questDate = formatQuestDate(quest.status === 'verified' ? getQuestDoneIso(quest) : quest.created_at);
  const questDateLabel = questDate ? (quest.status === 'verified' ? `Done ${questDate}` : questDate) : '';

  return (
    <PixelSlot>
      <Pressable
        onPress={props.inSheet ? undefined : props.onToggleExpanded}
        disabled={props.inSheet}
        accessibilityRole={props.inSheet ? 'header' : 'button'}
        accessibilityLabel={props.inSheet ? quest.title : `${quest.title}, add proof`}
        style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
          {props.compact ? null : (
            <Slot size={46} style={{ marginRight: 8 }}>
              <SubjectIcon subject={subject} />
            </Slot>
          )}
          <View style={{ flex: 1 }}>
            <Text style={[typeStyles.questTitle, { flex: 1 }]} numberOfLines={2}>
              {/* Older quests may still carry generator noise like "[QUEST 1]". */}
              {cleanQuestTitle(quest.title)}
            </Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginTop: 5 }}>
              {props.hideSubjectChip ? null : <Chip label={subject} tone={tone} />}
              {questDateLabel ? (
                <Text style={[typeStyles.muted, quest.status === 'verified' ? { color: theme.successText } : null]}>
                  {questDateLabel}
                </Text>
              ) : null}
              {subtasks.length > 0 ? (
                <Chip
                  label={`${doneSubtasks}/${subtasks.length} steps`}
                  tone={{
                    fg: doneSubtasks === subtasks.length ? theme.successText : theme.primary,
                    border: doneSubtasks === subtasks.length ? theme.success : theme.border,
                    bg: 'transparent',
                  }}
                />
              ) : null}
              {overdue ? <Chip label="Overdue · 50%" tone={{ fg: theme.danger, border: theme.danger, bg: 'transparent' }} /> : null}
            </View>
            {/* Second line: reward only, so the first line stays category + date. */}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 5 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <AnimatedPixelCoin size={14} />
                <Text style={typeStyles.coins}>+{reward.coins} coins</Text>
              </View>
              <Text style={typeStyles.muted}>{reward.mins > 0 ? `+${reward.mins}m` : '0m (late)'}</Text>
            </View>
          </View>
        </View>
        {/* In the Add Proof sheet the status is already spelled out below and the sheet has its own close X. */}
        {props.inSheet ? null : (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <PixelIcon name={statusIcon} size={14} />
            <Text style={[hudLabelText, { color: theme.textMuted }]}>▸</Text>
          </View>
        )}
      </Pressable>

      {quest.ai_feedback ? <Text style={[captionText, { color: theme.textSecondary, marginTop: 8 }]}>{quest.ai_feedback}</Text> : null}
      {quest.status === 'rejected' ? (
        <Text style={[captionText, { color: theme.danger, marginTop: 4 }]}>Add or retake photos, then submit proof again.</Text>
      ) : null}

      {verifying ? (
        <View style={{ marginTop: 8 }}>
          <HudBar value={props.verifyProgress} max={100} color={theme.primary} />
        </View>
      ) : null}

      {!expanded && staged.length > 0 ? (
        <Text style={[hudLabelText, { color: theme.successText, marginTop: 8 }]}>{photoCount}</Text>
      ) : null}
      {!expanded && pendingProofs.length > 0 ? (
        <Text style={[hudLabelText, { color: theme.goldText, marginTop: 6 }]}>
          {`${pendingProofs.length} proof${pendingProofs.length === 1 ? '' : 's'} saved · waiting for Wi-Fi`}
        </Text>
      ) : null}

      {expanded ? (
        <>
          {/* AI-generated checkpoint subtasks (only shown when subtasks exist; omitted offline) */}
          {subtasks.length > 0 ? (
            <View
              style={{
                marginTop: 12,
                backgroundColor: theme.slot,
                borderWidth: 2,
                borderColor: theme.border,
                borderRadius: 8,
                padding: theme.spacing.sm,
              }}
            >
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <Text style={[hudLabelText, { color: theme.primary }]}>CHECKPOINTS</Text>
                <Text style={[captionText, { color: doneSubtasks === subtasks.length ? theme.successText : theme.textMuted }]}>
                  {doneSubtasks}/{subtasks.length} done
                </Text>
              </View>
              {subtasks.map((sub, idx) => (
                <Pressable
                  key={sub.id}
                  onPress={() => props.onToggleSubtask?.(sub.id)}
                  disabled={busy}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: sub.completed }}
                  accessibilityLabel={sub.title}
                  style={({ pressed }) => ({
                    flexDirection: 'row',
                    alignItems: 'flex-start',
                    width: '100%',
                    paddingVertical: 8,
                    borderTopWidth: idx === 0 ? 0 : 1,
                    borderTopColor: theme.border,
                    opacity: pressed ? 0.75 : 1,
                  })}
                >
                  <View
                    style={{
                      width: 24,
                      height: 24,
                      borderRadius: 5,
                      borderWidth: 2,
                      borderColor: sub.completed ? theme.success : theme.border,
                      backgroundColor: sub.completed ? theme.success : 'transparent',
                      alignItems: 'center',
                      justifyContent: 'center',
                      marginRight: 10,
                      marginTop: 1,
                      flexShrink: 0,
                    }}
                  >
                    {sub.completed ? <PixelIcon name="check" size={14} /> : null}
                  </View>
                  <Text
                    style={[
                      captionText,
                      {
                        flex: 1,
                        flexShrink: 1,
                        flexWrap: 'wrap',
                        fontSize: 13,
                        lineHeight: 19,
                        color: sub.completed ? theme.textMuted : theme.textPrimary,
                        textDecorationLine: sub.completed ? 'line-through' : 'none',
                      },
                    ]}
                  >
                    {sub.title}
                  </Text>
                </Pressable>
              ))}
            </View>
          ) : null}

          {/* Offline-saved proof photos waiting for Wi-Fi */}
          {pendingProofs.length > 0 ? (
            <View style={{ marginTop: 10 }}>
              <Text style={[hudLabelText, { color: theme.goldText }]}>
                {`SAVED OFFLINE (${pendingProofs.length}) · WILL VERIFY WHEN WI-FI RETURNS`}
              </Text>
              {pendingProofs.map((photo, i) => (
                <View
                  key={`pending-${i}-${photo.uri}`}
                  style={{
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    backgroundColor: theme.slot,
                    borderWidth: 2,
                    borderColor: theme.gold,
                    borderRadius: 8,
                    paddingHorizontal: theme.spacing.sm,
                    paddingVertical: 4,
                    marginTop: theme.spacing.xs,
                  }}
                >
                  <Text style={[captionText, { flex: 1 }]} numberOfLines={1}>
                    Saved Proof {i + 1} (unverified)
                  </Text>
                  {props.onRemovePendingProof ? (
                    <Pressable
                      onPress={() => props.onRemovePendingProof?.(i)}
                      accessibilityRole="button"
                      accessibilityLabel={`Remove saved offline proof ${i + 1}`}
                      hitSlop={8}
                      style={{ minHeight: 44, justifyContent: 'center', marginLeft: theme.spacing.sm }}
                    >
                      <Text style={[hudLabelText, { color: theme.danger }]}>REMOVE</Text>
                    </Pressable>
                  ) : null}
                </View>
              ))}
            </View>
          ) : null}

          {staged.length > 0 ? (
            <View style={{ marginTop: 8 }}>
              <Text style={[hudLabelText, { color: theme.successText }]}>{photoCount}</Text>
              {staged.map((photo, i) => (
                <View
                  key={`${i}-${photo.uri}`}
                  style={{
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    backgroundColor: theme.slot,
                    borderWidth: 2,
                    borderColor: theme.border,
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
                    onPress={() => props.onRemovePhoto(i)}
                    accessibilityRole="button"
                    accessibilityLabel={`Remove photo ${i + 1} from ${quest.title}`}
                    hitSlop={8}
                    style={{ minHeight: 44, justifyContent: 'center', marginLeft: theme.spacing.sm }}
                  >
                    <Text style={[hudLabelText, { color: theme.danger }]}>REMOVE</Text>
                  </Pressable>
                </View>
              ))}
            </View>
          ) : null}

          {/* Add/retake photos for the ONE main task — available on pending AND rejected quests */}
          <View style={{ flexDirection: 'row', marginTop: 10, gap: 12 }}>
            <View style={{ flex: 1 }}>
              <HudButton
                label={props.snapping ? 'Opening…' : 'Camera'}
                variant="secondary"
                icon={<PixelIcon name="camera" size={16} />}
                onPress={props.onSnap}
                disabled={busy}
              />
            </View>
            <View style={{ flex: 1 }}>
              <HudButton
                label={props.picking ? 'Picking…' : 'Gallery'}
                variant="secondary"
                icon={<PixelIcon name="photo" size={16} />}
                onPress={props.onPick}
                disabled={busy}
              />
            </View>
          </View>
          <View style={{ marginTop: 8 }}>
            <HudButton
              label={verifying ? 'Verifying…' : pendingProofs.length > 0 && staged.length === 0 ? 'Verify Saved Proof' : 'Verify'}
              variant="verify"
              onPress={props.onVerify}
              disabled={busy || totalPhotosReady === 0}
            />
          </View>

          {/* Low-key secondary actions so they don't compete with Verify */}
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 }}>
            <Pressable
              onPress={busy ? undefined : props.onEdit}
              disabled={busy}
              accessibilityRole="button"
              accessibilityLabel={`Edit quest ${quest.title}`}
              accessibilityState={{ disabled: busy }}
              hitSlop={8}
              style={{ minHeight: 44, minWidth: 44, justifyContent: 'center' }}
            >
              <Text style={[hudLabelText, { color: theme.textSecondary, opacity: busy ? 0.6 : 1 }]}>Edit</Text>
            </Pressable>
            <Pressable
              onPress={busy ? undefined : props.onDelete}
              disabled={busy}
              accessibilityRole="button"
              accessibilityLabel={`Delete quest ${quest.title}`}
              accessibilityState={{ disabled: busy }}
              hitSlop={8}
              style={{ minHeight: 44, minWidth: 44, justifyContent: 'center', alignItems: 'flex-end' }}
            >
              {/* Text, not a cross: the sheet's close button is already a cross. */}
              <Text style={[hudLabelText, { color: theme.danger, opacity: busy ? 0.6 : 1 }]}>Delete</Text>
            </Pressable>
          </View>
        </>
      ) : props.compact && staged.length === 0 ? null : (
        /* Collapsed: one primary action — add proof or verify */
        <View style={{ marginTop: 10 }}>
          {staged.length > 0 ? (
            <HudButton label={verifying ? 'Verifying…' : `Verify (${staged.length})`} variant="verify" onPress={props.onVerify} disabled={busy} />
          ) : (
            <HudButton label="Add Proof" variant="secondary" onPress={props.onToggleExpanded} disabled={busy} />
          )}
        </View>
      )}
    </PixelSlot>
  );
}

interface EditProps {
  title: string;
  subject: string;
  onChangeTitle: (t: string) => void;
  onChangeSubject: (s: string) => void;
  onCancel: () => void;
  onSave: () => void;
}

/**
 * Inline quest editor. Only title and subject are editable: rewards are fixed
 * so a child can't inflate coins or game minutes.
 */
export function QuestEditCard({ title, subject, onChangeTitle, onChangeSubject, onCancel, onSave }: EditProps) {
  const theme = useAppTheme();
  const { hudLabelText, bodyText, captionText } = usePixelStyles();
  const subjectTone = useSubjectTone();
  return (
    <PixelSlot>
      <Text style={[hudLabelText, { color: theme.enchanted }]}>EDIT QUEST</Text>
      <TextInput
        value={title}
        onChangeText={onChangeTitle}
        multiline
        placeholder="Quest title"
        placeholderTextColor={theme.textMuted}
        accessibilityLabel="Quest title"
        style={[
          bodyText,
          {
            backgroundColor: theme.slot,
            borderWidth: 2,
            borderColor: theme.border,
            borderRadius: 8,
            color: theme.textPrimary,
            padding: 10,
            marginTop: 8,
          },
        ]}
      />
      <Text style={[captionText, { marginTop: 10, marginBottom: 6 }]}>Subject</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }} accessibilityRole="radiogroup">
        {QUEST_SUBJECTS.map((s) => {
          const selected = s === subject;
          const tone = subjectTone(s);
          return (
            <Pressable
              key={s}
              onPress={() => onChangeSubject(s)}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              accessibilityLabel={s}
              style={{
                minHeight: 44,
                paddingHorizontal: 12,
                justifyContent: 'center',
                borderRadius: 8,
                borderWidth: 2,
                borderColor: selected ? tone.fg : tone.border,
                backgroundColor: selected ? tone.bg : 'transparent',
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                {selected ? <PixelIcon name="check" size={12} /> : null}
                <Text style={[hudLabelText, { color: tone.fg }]}>{s}</Text>
              </View>
            </Pressable>
          );
        })}
      </View>
      {/* Equal halves so "Cancel" never wraps inside the narrow subject board. */}
      <View style={{ flexDirection: 'row', marginTop: 12, gap: 8 }}>
        <View style={{ flex: 1 }}>
          <HudButton label="Cancel" variant="secondary" onPress={onCancel} />
        </View>
        <View style={{ flex: 1 }}>
          <HudButton label="Save" variant="verify" onPress={onSave} />
        </View>
      </View>
    </PixelSlot>
  );
}
