import React, { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { usePixelStyles, PixelButton,
  PixelCard,
  PixelSlot,
  HudButton } from '../components/PixelCard';
import { StudentAvatar, AvatarVariant } from '../components/StudentAvatar';
import { AvatarConfig } from '../constants/avatarSkins';
import { AvatarCustomizerModal } from '../components/AvatarCustomizerModal';
import { ThemePickerSlot } from '../components/ThemePickerSlot';
import { useAppTheme } from '../theme/ThemeContext';
import { displayName } from '../services/format';


interface ChildSettingsScreenProps {
  childName: string;
  onLogOut: () => void;
  /** Currently active theme id ('pixel_dark' | 'pixel_pink'). */
  activeThemeId: string;
  onThemeChange: (id: string) => void;
  /** Selected hero avatar (gender + equipped skin), owned by App so the dashboard stays in sync. */
  avatarConfig: AvatarConfig;
  onSelectAvatar: (variant: AvatarVariant) => void;
  /** "Go earn coins" from the outfit shop jumps to the dashboard quests or story. */
  onGoToDashboard?: () => void;
  onGoToStory?: () => void;
}

export function ChildSettingsScreen({ childName, onLogOut, activeThemeId, onThemeChange, avatarConfig, onSelectAvatar, onGoToDashboard, onGoToStory }: ChildSettingsScreenProps) {
  const theme = useAppTheme();
  const { hudLabelText, hudValueText, bodyText, captionText } = usePixelStyles();
  const [customizerVisible, setCustomizerVisible] = useState(false);
  const avatar = avatarConfig.variant;

  const avatarOptions: { variant: AvatarVariant; label: string }[] = [
    { variant: 'girl', label: 'GIRL' },
    { variant: 'boy', label: 'BOY' },
  ];

  return (
    <ScrollView style={{ flex: 1, backgroundColor: 'transparent' }} contentContainerStyle={{ padding: theme.spacing.md, paddingBottom: 96 }}>
      <PixelCard icon="pixel_monster" title="HERO PROFILE" badge="PLAYER" badgeColor={theme.primary}>
        <PixelSlot>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Text style={hudLabelText}>HERO NAME</Text>
            <Text style={[hudValueText, { color: theme.primary, fontSize: theme.typography.body }]}>
              {displayName(childName)}
            </Text>
          </View>
        </PixelSlot>
        <PixelSlot>
          <Text style={hudLabelText}>AVATAR</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: theme.spacing.xs }}>
            {/* Current skin preview */}
            <View style={{ alignItems: 'center' }}>
              <StudentAvatar skinId={avatarConfig.skinId} variant={avatarConfig.variant} size={84} showBadge={false} />
              <Text style={[hudLabelText, { color: theme.textSecondary, marginTop: 4 }]}>
                {avatar === 'girl' ? 'GIRL' : 'BOY'}
              </Text>
            </View>
            {/* Base gender selection + skin shop entry point */}
            <View style={{ flex: 1, marginLeft: theme.spacing.md, gap: 10 }}>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                {avatarOptions.map((option) => {
                  const active = avatar === option.variant;
                  return (
                    <Pressable
                      key={option.variant}
                      onPress={() => onSelectAvatar(option.variant)}
                      accessibilityRole="radio"
                      accessibilityLabel={option.label}
                      accessibilityState={{ selected: active }}
                      style={({ pressed }) => ({
                        flex: 1,
                        alignItems: 'center',
                        padding: theme.spacing.xs,
                        backgroundColor: active
                          ? theme.enchantedDeep
                          : pressed
                            ? theme.slotSurface
                            : 'transparent',
                        borderWidth: 2,
                        borderColor: active ? theme.enchanted : theme.outline,
                      })}
                    >
                      <Text
                        style={[
                          hudLabelText,
                          { color: active ? theme.onAccent : theme.textSecondary },
                        ]}
                      >
                        {option.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
              <HudButton
                label="+ Outfit Shop"
                variant="primary"
                onPress={() => setCustomizerVisible(true)}
              />
            </View>
          </View>
          <Text style={[captionText, { marginTop: theme.spacing.xs, color: theme.textMuted }]}>
            Pick your hero and unlock outfits with coins — the dashboard avatar updates instantly and is saved for next launch.
          </Text>
        </PixelSlot>

        {/* Skin shop */}
        <AvatarCustomizerModal
          visible={customizerVisible}
          config={avatarConfig}
          onClose={() => setCustomizerVisible(false)}
          onGoEarnCoins={() => {
            setCustomizerVisible(false);
            onGoToDashboard?.();
          }}
          onGoStory={() => {
            setCustomizerVisible(false);
            onGoToStory?.();
          }}
        />
        <ThemePickerSlot activeThemeId={activeThemeId} onThemeChange={onThemeChange} />
      </PixelCard>

      <PixelCard icon="gear" title="SETTINGS" badge="APP" badgeColor={theme.enchanted}>
        <PixelSlot>
          <Text style={[bodyText, { color: theme.textSecondary }]}>
            MainQuest v1.0 · Built for the ILMU AI Hackathon
          </Text>
          <Text style={[captionText, { color: theme.textMuted, marginTop: theme.spacing.xs }]}>
            Anti-gaming-addiction companion: turn homework into quests, earn game minutes, level up.
          </Text>
        </PixelSlot>
        <PixelButton label="Log out" onPress={onLogOut} color={theme.danger} />
      </PixelCard>
    </ScrollView>
  );
}
