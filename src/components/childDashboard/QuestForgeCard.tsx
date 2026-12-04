import React from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { HudButton, Panel } from '../hud';
import { PixelIcon, usePixelStyles } from '../PixelCard';
import { useAppTheme } from '../../theme/ThemeContext';
import { makeType } from '../../theme/hudTheme';

interface Props {
  homeworkInput: string;
  onChangeHomework: (text: string) => void;
  hasPhoto: boolean;
  onRemovePhoto: () => void;
  onSnapHomework: () => void;
  onForge: () => void;
  generating: boolean;
}

/** Homework input (typed or photo) → AI quest generation. */
export function QuestForgeCard({ homeworkInput, onChangeHomework, hasPhoto, onRemovePhoto, onSnapHomework, onForge, generating }: Props) {
  const theme = useAppTheme();
  const typeStyles = makeType(theme);
  const { hudLabelText, bodyText, captionText } = usePixelStyles();
  return (
    <Panel style={{ marginBottom: 0 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 }}>
        <PixelIcon name="sword" size={16} />
        <Text style={typeStyles.sectionTitle}>Quest Forge</Text>
      </View>
      <TextInput
        value={homeworkInput}
        onChangeText={onChangeHomework}
        multiline
        accessibilityLabel="Homework list"
        placeholder="Paste homework here, e.g. 'Math worksheet pg 12, English essay draft, science vocab 20 words'"
        placeholderTextColor={theme.textMuted}
        style={[
          bodyText,
          {
            backgroundColor: theme.slot,
            borderWidth: 2,
            borderColor: theme.border,
            borderRadius: 8,
            color: theme.textPrimary,
            padding: 10,
            minHeight: 70,
            textAlignVertical: 'top',
            marginBottom: 12,
          },
        ]}
      />
      {hasPhoto ? (
        <View
          style={{
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
            backgroundColor: theme.slot,
            borderWidth: 2,
            borderColor: theme.border,
            borderRadius: 8,
            padding: theme.spacing.sm,
            marginBottom: 12,
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
            <PixelIcon name="camera" size={14} style={{ marginRight: theme.spacing.xs }} />
            <Text style={[captionText, { flex: 1 }]} numberOfLines={2}>
              Homework photo added — AI will read it when forging.
            </Text>
          </View>
          <Pressable
            onPress={onRemovePhoto}
            accessibilityRole="button"
            accessibilityLabel="Remove homework photo"
            hitSlop={8}
            style={{ minHeight: 44, justifyContent: 'center', marginLeft: theme.spacing.sm }}
          >
            <Text style={[hudLabelText, { color: theme.danger }]}>REMOVE</Text>
          </Pressable>
        </View>
      ) : null}
      <View style={{ flexDirection: 'row', alignItems: 'stretch', gap: 12 }}>
        <View style={{ flex: 1 }}>
          <HudButton
            label={hasPhoto ? 'Retake photo' : 'Snap list'}
            variant="secondary"
            icon={<PixelIcon name="camera" size={16} />}
            onPress={onSnapHomework}
            disabled={generating}
          />
        </View>
        <View style={{ flex: 1 }}>
          <HudButton
            label={generating ? 'Forging…' : 'Forge Quests'}
            variant="primary"
            icon={<PixelIcon name="sword" size={16} />}
            onPress={onForge}
            disabled={generating}
          />
        </View>
      </View>
    </Panel>
  );
}
