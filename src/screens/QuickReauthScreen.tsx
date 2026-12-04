import React from 'react';
import { SafeAreaView, ScrollView, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import {
  PixelButton,
  PixelCard,
  PixelSlot,
  usePixelStyles,
} from '../components/PixelCard';
import { useAppTheme } from '../theme/ThemeContext';
import { RememberedUser } from '../services/storageService';
import { UserRole } from '../types/database';

interface QuickReauthScreenProps {
  role: UserRole;
  rememberedUser: RememberedUser;
  onConfirm: () => void;
  onSwitchAccount: () => void;
  onBack: () => void;
}

/**
 * Shown after selecting Child or Parent when a previous user is remembered.
 * Displays "Hi, <Name>" with "Yes, it's me" and "Not me / Change account".
 */
export function QuickReauthScreen({
  role,
  rememberedUser,
  onConfirm,
  onSwitchAccount,
  onBack,
}: QuickReauthScreenProps) {
  const theme = useAppTheme();
  const { hudLabelText, hudTitleText, hudValueText, captionText } = usePixelStyles();
  const isChild = role === 'child';
  const accent = isChild ? theme.emerald : theme.enchanted;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.canvas }}>
      <StatusBar style={theme.statusBar} />
      <ScrollView contentContainerStyle={{ padding: theme.spacing.md, flexGrow: 1, justifyContent: 'center' }}>
        <PixelCard
          icon={isChild ? 'pixel_monster' : 'shield'}
          title="WELCOME BACK"
          badge={isChild ? 'CHILD' : 'PARENT'}
          badgeColor={accent}
        >
          <PixelSlot>
            <View style={{ alignItems: 'center', paddingVertical: theme.spacing.sm }}>
              <Text style={[hudValueText, { color: theme.goldText, fontSize: 22 }]}>
                Hi, {rememberedUser.name}
              </Text>
              {rememberedUser.childNickname ? (
                <Text style={[captionText, { color: theme.textSecondary, marginTop: theme.spacing.xs }]}>
                  @{rememberedUser.childNickname}
                </Text>
              ) : null}
              {rememberedUser.email ? (
                <Text style={[captionText, { color: theme.textSecondary, marginTop: theme.spacing.xs }]}>
                  {rememberedUser.email}
                </Text>
              ) : null}
              <Text style={[hudLabelText, { color: theme.textMuted, marginTop: theme.spacing.xs }]}>
                {rememberedUser.provider === 'google' ? 'GOOGLE ACCOUNT REMEMBERED' : 'SAVED PROFILE'}
              </Text>
            </View>
          </PixelSlot>

          <Text style={[hudTitleText, { textAlign: 'center', marginBottom: theme.spacing.sm }]}>
            CONTINUE AS {rememberedUser.name.toUpperCase()}?
          </Text>

          <PixelButton
            icon="check"
            label="YES, IT'S ME"
            onPress={onConfirm}
            color={accent}
          />
          <PixelButton
            icon="question_mark"
            label="NOT ME / CHANGE ACCOUNT"
            onPress={onSwitchAccount}
            color={theme.slotSurface}
            textStyle={{ color: theme.textPrimary }}
          />
          <PixelButton
            label="BACK"
            onPress={onBack}
            color={theme.cardSurface}
            textStyle={{ color: theme.textSecondary }}
            style={{ marginBottom: 0 }}
          />
        </PixelCard>
      </ScrollView>
    </SafeAreaView>
  );
}
