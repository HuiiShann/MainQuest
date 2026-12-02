import React from 'react';
import { ScrollView, Text, View } from 'react-native';
import {
  PixelButton,
  PixelCard,
  PixelSlot,
  bodyText,
  captionText,
  hudLabelText,
  hudTitleText,
  hudValueText,
} from '../components/PixelCard';
import { PixelDarkTheme } from '../theme/pixelDarkTheme';

const theme = PixelDarkTheme;

interface ChildSettingsScreenProps {
  childName: string;
  onLogOut: () => void;
}

export function ChildSettingsScreen({ childName, onLogOut }: ChildSettingsScreenProps) {
  return (
    <ScrollView style={{ flex: 1, backgroundColor: theme.colors.canvas }} contentContainerStyle={{ padding: theme.spacing.md }}>
      <PixelCard title="👤 HERO PROFILE" badge="PLAYER" badgeColor={theme.colors.diamond}>
        <PixelSlot>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Text style={hudLabelText}>HERO NAME</Text>
            <Text style={[hudValueText, { color: theme.colors.diamond, fontSize: theme.typography.body }]}>
              {childName}
            </Text>
          </View>
        </PixelSlot>
        <PixelSlot>
          <Text style={hudLabelText}>THEME</Text>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 }}>
            <View style={{ flex: 1, marginRight: theme.spacing.sm }}>
              <PixelButton
                label="🌌 DEEP BLUE"
                onPress={() => {}}
                color={theme.colors.slotSurface}
                textStyle={{ color: theme.colors.diamond }}
                style={{ marginBottom: 0 }}
              />
            </View>
            <View style={{ flex: 1 }}>
              <PixelButton
                label="🌸 PINK (SOON)"
                onPress={() => {}}
                color={theme.colors.slotSurface}
                textStyle={{ color: theme.colors.textMuted }}
                disabled
                style={{ marginBottom: 0 }}
              />
            </View>
          </View>
          <Text style={[captionText, { marginTop: theme.spacing.xs, color: theme.colors.textMuted }]}>
            More themes arrive in a future update.
          </Text>
        </PixelSlot>
      </PixelCard>

      <PixelCard title="⚙️ SETTINGS" badge="APP" badgeColor={theme.colors.enchanted}>
        <PixelSlot>
          <Text style={[bodyText, { color: theme.colors.textSecondary }]}>
            MainQuest v1.0 · Built for the ILMU AI Hackathon
          </Text>
          <Text style={[captionText, { color: theme.colors.textMuted, marginTop: theme.spacing.xs }]}>
            Anti-gaming-addiction companion: turn homework into quests, earn game minutes, level up.
          </Text>
        </PixelSlot>
        <PixelButton label="🚪 LOG OUT" onPress={onLogOut} color={theme.colors.redstone} />
      </PixelCard>
    </ScrollView>
  );
}
