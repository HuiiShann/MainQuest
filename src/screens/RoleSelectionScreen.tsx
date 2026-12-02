import React from 'react';
import { SafeAreaView, ScrollView, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { usePixelStyles, PixelButton, PixelCard, PixelSlot } from '../components/PixelCard';
import { useAppTheme } from '../theme/ThemeContext';
import { UserRole } from '../types/database';
import { MainQuestLogo } from '../components/MainQuestLogo';


interface RoleSelectionScreenProps {
  onSelectRole: (role: UserRole) => void;
}

/**
 * Entry step 2: pick Child or Parent. No auth yet — the choice is handed
 * straight to the info form.
 */
export function RoleSelectionScreen({ onSelectRole }: RoleSelectionScreenProps) {
  const theme = useAppTheme();
  const { hudLabelText } = usePixelStyles();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.canvas }}>
      <StatusBar style={theme.statusBarStyle} />
      <ScrollView contentContainerStyle={{ padding: theme.spacing.md, flexGrow: 1, justifyContent: 'center' }}>
        <View style={{ alignItems: 'center', marginBottom: theme.spacing.xl }}>
          <MainQuestLogo tagline="WHO'S PLAYING TODAY?" />
        </View>

        <PixelCard title="CHOOSE YOUR ROLE" badge="START" badgeColor={theme.colors.gold}>
          <PixelSlot>
            <Text style={hudLabelText}>Turn homework into RPG quests, earn game minutes.</Text>
          </PixelSlot>
          <PixelButton
            icon="pixel_monster" label="CHILD"
            onPress={() => onSelectRole('child')}
            color={theme.colors.emerald}
            textStyle={{ fontSize: 16 }}
          />
          <PixelButton
            icon="shield" label="PARENT"
            onPress={() => onSelectRole('parent')}
            color={theme.colors.enchanted}
            textStyle={{ fontSize: 16 }}
          />
          <Text style={[hudLabelText, { textAlign: 'center' }]}>
            Parents: the PIN gate still applies when switching modes later.
          </Text>
        </PixelCard>

        <Text style={[hudLabelText, { textAlign: 'center', marginTop: theme.spacing.sm, letterSpacing: 1 }]}>
          MAINQUEST · ANTI-GAMING-ADDICTION COMPANION
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}
