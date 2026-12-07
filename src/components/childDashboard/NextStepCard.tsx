import React from 'react';
import { Text, View } from 'react-native';
import { HudButton, HudButtonVariant, Panel } from '../hud';
import { PixelIcon, PixelIconName } from '../PixelIcon';
import { AnimatedPixelCoin } from '../PixelStatIcons';
import { useAppTheme } from '../../theme/ThemeContext';
import { makeType } from '../../theme/hudTheme';
import { Quest } from '../../types/database';
import { cleanQuestTitle, compareQuestPriority, effectiveQuestRewards } from '../../services/questRules';
import { formatQuestDate } from '../../services/format';

export type NextStep =
  | { kind: 'verify'; quest: Quest; photos: number }
  | { kind: 'retry'; quest: Quest }
  | { kind: 'do'; quest: Quest }
  | { kind: 'forge' }
  | { kind: 'play'; minutes: number }
  | { kind: 'done' };

/**
 * Pick the single most useful action for the child right now:
 * staged photos to submit > rejected quest to redo > next open quest >
 * forge homework (empty log) > see game time > nothing left.
 */
export function pickNextStep(activeQuests: Quest[], stagedCounts: Record<string, number>, totalQuests: number, gameMinsToday: number): NextStep {
  const withPhotos = activeQuests.find((q) => (stagedCounts[q.id] ?? 0) > 0);
  if (withPhotos) return { kind: 'verify', quest: withPhotos, photos: stagedCounts[withPhotos.id] };
  const ordered = activeQuests.slice().sort(compareQuestPriority);
  const first = ordered[0];
  if (first?.status === 'rejected') return { kind: 'retry', quest: first };
  if (first) return { kind: 'do', quest: first };
  if (totalQuests === 0) return { kind: 'forge' };
  if (gameMinsToday > 0) return { kind: 'play', minutes: gameMinsToday };
  return { kind: 'done' };
}

interface Props {
  step: NextStep;
  onOpenQuest: (quest: Quest) => void;
  onForge: () => void;
  onPlay: () => void;
}

/** "Next step" banner at the top of the dashboard. */
export function NextStepCard({ step, onOpenQuest, onForge, onPlay }: Props) {
  const theme = useAppTheme();
  const typeStyles = makeType(theme);

  let icon: PixelIconName = 'sword';
  let headline = '';
  let detail: React.ReactNode = '';
  let action: { label: string; variant: HudButtonVariant; onPress: () => void } | null = null;

  switch (step.kind) {
    case 'verify': {
      const uploaded = formatQuestDate(step.quest.created_at);
      icon = 'camera';
      headline = `Send your proof for "${cleanQuestTitle(step.quest.title)}"`;
      detail = `${step.photos} photo${step.photos === 1 ? '' : 's'} ready · +${step.quest.xp_coins} coins${uploaded ? ` · ${uploaded}` : ''}`;
      action = { label: 'Open quest', variant: 'verify', onPress: () => onOpenQuest(step.quest) };
      break;
    }
    case 'retry': {
      const uploaded = formatQuestDate(step.quest.created_at);
      icon = 'cross';
      headline = `Try again: "${cleanQuestTitle(step.quest.title)}"`;
      detail = `Add clearer photos and submit again.${uploaded ? ` · ${uploaded}` : ''}`;
      action = { label: 'Open quest', variant: 'primary', onPress: () => onOpenQuest(step.quest) };
      break;
    }
    case 'do': {
      const reward = effectiveQuestRewards(step.quest);
      const uploaded = formatQuestDate(step.quest.created_at);
      icon = 'sword';
      headline = cleanQuestTitle(step.quest.title);
      detail = (
        <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginTop: 4 }}>
          {uploaded ? <Text style={typeStyles.muted}>{uploaded}</Text> : null}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <AnimatedPixelCoin size={14} />
            <Text style={typeStyles.coins}>+{reward.coins} coins</Text>
          </View>
          <Text style={typeStyles.muted}>{reward.mins > 0 ? `+${reward.mins} min` : '0 min (late)'}</Text>
        </View>
      );
      action = { label: 'Add proof', variant: 'primary', onPress: () => onOpenQuest(step.quest) };
      break;
    }
    case 'forge':
      icon = 'wizard';
      headline = 'Turn your homework into quests';
      detail = 'Type or snap your homework list in Quest Forge below.';
      action = { label: 'Go to Quest Forge', variant: 'primary', onPress: onForge };
      break;
    case 'play':
      icon = 'controller';
      headline = 'All quests done!';
      detail = `You have ${step.minutes}m of game time today.`;
      action = { label: 'See game time', variant: 'gold', onPress: onPlay };
      break;
    case 'done':
      icon = 'check';
      headline = 'All quests done for now';
      detail = 'Great work. New homework? Forge more quests below.';
      break;
  }

  return (
    <Panel style={{ marginBottom: 0 }}>
      <Text style={[typeStyles.sectionTitle, { marginBottom: 8 }]}>Next step</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <PixelIcon name={icon} size={22} />
        <View style={{ flex: 1 }}>
          <Text style={typeStyles.questTitle} numberOfLines={2}>
            {headline}
          </Text>
          {typeof detail === 'string' ? (
            <Text style={[typeStyles.muted, { marginTop: 2 }]}>{detail}</Text>
          ) : (
            detail
          )}
        </View>
      </View>
      {action ? (
        <View style={{ marginTop: 10 }}>
          <HudButton label={action.label} variant={action.variant} onPress={action.onPress} />
        </View>
      ) : null}
    </Panel>
  );
}
