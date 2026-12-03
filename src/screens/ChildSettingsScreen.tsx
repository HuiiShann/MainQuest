import React from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { usePixelStyles, PixelButton,
  PixelCard,
  PixelSlot } from '../components/PixelCard';
import { StudentAvatar, AvatarVariant } from '../components/StudentAvatar';
import { THEMES, useAppTheme } from '../theme/ThemeContext';
import { PixelIcon } from '../components/PixelIcon';


interface ChildSettingsScreenProps {
  childName: string;
  onLogOut: () => void;
  /** Currently active theme id ('pixel_dark' | 'pixel_pink'). */
  activeThemeId: string;
  onThemeChange: (id: string) => void;
  /** Selected hero avatar, owned by App so the dashboard stays in sync. */
  avatarVariant: AvatarVariant;
  onSelectAvatar: (variant: AvatarVariant) => void;
}

export function ChildSettingsScreen({ childName, onLogOut, activeThemeId, onThemeChange, avatarVariant, onSelectAvatar }: ChildSettingsScreenProps) {
  const theme = useAppTheme();
  const { hudLabelText, hudValueText, bodyText, captionText } = usePixelStyles();
  const avatar = avatarVariant;
  const selectAvatar = onSelectAvatar;

  const avatarOptions: { variant: AvatarVariant; label: string }[] = [
    { variant: 'female', label: 'FEMALE' },
    { variant: 'male', label: 'MALE' },
  ];

  return (
    <ScrollView style={{ flex: 1, backgroundColor: 'transparent' }} contentContainerStyle={{ padding: theme.spacing.md, paddingBottom: 96 }}>
      <PixelCard icon="pixel_monster" title="HERO PROFILE" badge="PLAYER" badgeColor={theme.colors.diamond}>
        <PixelSlot>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Text style={hudLabelText}>HERO NAME</Text>
            <Text style={[hudValueText, { color: theme.colors.diamond, fontSize: theme.typography.body }]}>
              {childName}
            </Text>
          </View>
        </PixelSlot>
        <PixelSlot>
          <Text style={hudLabelText}>AVATAR</Text>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: theme.spacing.xs }}>
            {avatarOptions.map((option) => {
              const active = avatar === option.variant;
              return (
                <Pressable
                  key={option.variant}
                  onPress={() => selectAvatar(option.variant)}
                  style={({ pressed }) => ({
                    flex: 1,
                    alignItems: 'center',
                    padding: theme.spacing.xs,
                    marginRight: option.variant === 'female' ? theme.spacing.sm : 0,
                    backgroundColor: active
                      ? theme.colors.enchantedDeep
                      : pressed
                        ? theme.colors.slotSurface
                        : 'transparent',
                    borderWidth: 2,
                    borderColor: active ? theme.colors.enchanted : theme.colors.outline,
                  })}
                >
                  <StudentAvatar variant={option.variant} size={84} showBadge={false} />
                  <View
                    style={{
                      backgroundColor: active ? theme.colors.enchanted : theme.colors.slotSurface,
                      borderWidth: 1,
                      borderColor: active ? theme.colors.enchanted : theme.colors.outline,
                      paddingHorizontal: theme.spacing.sm,
                      marginTop: theme.spacing.xs,
                    }}
                  >
                    <Text
                      style={[
                        hudLabelText,
                        { color: active ? theme.colors.onAccent : theme.colors.textSecondary },
                      ]}
                    >
                      {active ? `${option.label} ON` : option.label}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </View>
          <Text style={[captionText, { marginTop: theme.spacing.xs, color: theme.colors.textMuted }]}>
            Pick your hero — the dashboard avatar updates instantly and is saved for next launch.
          </Text>
        </PixelSlot>
        <PixelSlot>
          <Text style={hudLabelText}>THEME</Text>
          <View
            style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: theme.spacing.xs }}
            accessibilityRole="radiogroup"
            accessibilityLabel="Theme"
          >
            {(['pixel_dark', 'pixel_pink'] as const).map((id, i) => {
              const preview = THEMES[id];
              const selected = activeThemeId === id;
              const swatches = [preview.colors.canvas, preview.colors.cardSurface, preview.colors.gold, preview.colors.emerald];
              return (
                <Pressable
                  key={id}
                  onPress={() => onThemeChange(id)}
                  accessibilityRole="radio"
                  accessibilityLabel={preview.name}
                  accessibilityState={{ selected }}
                  style={{
                    flex: 1,
                    marginRight: i === 0 ? theme.spacing.sm : 0,
                    backgroundColor: preview.colors.cardSurface,
                    borderWidth: selected ? 3 : 2,
                    borderColor: selected ? theme.colors.gold : theme.colors.outline,
                    padding: theme.spacing.xs,
                    minHeight: 90,
                  }}
                >
                  {/* Preview strip: 4 squares straight from that theme */}
                  <View style={{ flexDirection: 'row', height: 36 }}>
                    {swatches.map((color, j) => (
                      <View key={j} style={{ flex: 1, backgroundColor: color, borderWidth: 1, borderColor: preview.colors.outline }} />
                    ))}
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: theme.spacing.xs }}>
                    {selected ? <PixelIcon name="check" size={14} style={{ marginRight: theme.spacing.xs }} /> : null}
                    <Text style={[hudLabelText, { color: preview.colors.textPrimary }]}>
                      {id === 'pixel_dark' ? 'DEEP BLUE' : 'PINK'}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </View>
        </PixelSlot>
      </PixelCard>

      <PixelCard icon="gear" title="SETTINGS" badge="APP" badgeColor={theme.colors.enchanted}>
        <PixelSlot>
          <Text style={[bodyText, { color: theme.colors.textSecondary }]}>
            MainQuest v1.0 · Built for the ILMU AI Hackathon
          </Text>
          <Text style={[captionText, { color: theme.colors.textMuted, marginTop: theme.spacing.xs }]}>
            Anti-gaming-addiction companion: turn homework into quests, earn game minutes, level up.
          </Text>
        </PixelSlot>
        <PixelButton label="LOG OUT" onPress={onLogOut} color={theme.colors.redstone} />
      </PixelCard>
    </ScrollView>
  );
}
