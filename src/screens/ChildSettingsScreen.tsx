import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { usePixelStyles, PixelButton,
  PixelCard,
  PixelSlot,
  HudButton } from '../components/PixelCard';
import { StudentAvatar, AvatarVariant } from '../components/StudentAvatar';
import { AvatarConfig } from '../constants/avatarSkins';
import { AvatarCustomizerModal } from '../components/AvatarCustomizerModal';
import { QrPairingModal } from '../components/QrPairingModal';
import { IconQrScan } from '../components/IconQrScan';
import { IconEdit } from '../components/IconEdit';
import { ThemePickerSlot } from '../components/ThemePickerSlot';
import { useNotice } from '../components/PixelNoticeModal';
import {
  PairedParentLink,
  getPairedParentsForChild,
  loadAppData,
  loadRememberedUser,
  renameChildNickname,
  resetDemoData,
} from '../services/storageService';
import { IS_DEMO_MODE } from '../config/appVariant';
import { readableInk } from '../theme/hudTheme';
import { useAppTheme } from '../theme/ThemeContext';
import { displayName } from '../services/format';


interface ChildSettingsScreenProps {
  childName: string;
  onLogOut: () => void;
  /** Demo only: rebuild the sample data. Hidden when omitted. */
  onResetDemo?: () => void;
  /** Currently active theme id ('pixel_dark' | 'pixel_pink'). */
  activeThemeId: string;
  onThemeChange: (id: string) => void;
  /** Selected hero avatar (gender + equipped skin), owned by App so the dashboard stays in sync. */
  avatarConfig: AvatarConfig;
  onSelectAvatar: (variant: AvatarVariant) => void;
  /** "Go earn coins" from the outfit shop jumps to the dashboard quests or story. */
  onGoToDashboard?: () => void;
  onGoToStory?: () => void;
  onChildNameChange?: (nextName: string) => void;
}

export function ChildSettingsScreen({ childName, onLogOut, onResetDemo, activeThemeId, onThemeChange, avatarConfig, onSelectAvatar, onGoToDashboard, onGoToStory, onChildNameChange }: ChildSettingsScreenProps) {
  const theme = useAppTheme();
  const { hudLabelText, hudValueText, bodyText, captionText } = usePixelStyles();
  const { notice, noticeElement } = useNotice();
  const [customizerVisible, setCustomizerVisible] = useState(false);
  const [qrVisible, setQrVisible] = useState(false);
  const [accountId, setAccountId] = useState('child-local');
  const [childEmail, setChildEmail] = useState<string | undefined>(undefined);
  const [pairedParents, setPairedParents] = useState<PairedParentLink[]>([]);
  const [editingNick, setEditingNick] = useState(false);
  const [nickDraft, setNickDraft] = useState(childName);
  const avatar = avatarConfig.variant;

  const refreshPairing = useCallback(async () => {
    const [data, remembered] = await Promise.all([loadAppData(), loadRememberedUser()]);
    const id = data.profile.id;
    setAccountId(id);
    setChildEmail(remembered?.role === 'child' && remembered.email ? remembered.email.trim().toLowerCase() : undefined);
    setPairedParents(await getPairedParentsForChild(id));
  }, []);

  useEffect(() => {
    void Promise.resolve().then(refreshPairing);
  }, [refreshPairing]);

  const handleResetDemoData = useCallback(async () => {
    const fresh = await resetDemoData();
    onChildNameChange?.(fresh.profile.child_name);
    await refreshPairing();
    notice('DEMO DATA RESET', 'Restored all sample quests, rewards, analytics, and paired profiles.', 'success');
  }, [notice, onChildNameChange, refreshPairing]);

  const avatarOptions: { variant: AvatarVariant; label: string }[] = [
    { variant: 'girl', label: 'GIRL' },
    { variant: 'boy', label: 'BOY' },
  ];

  return (
    <ScrollView style={{ flex: 1, backgroundColor: 'transparent' }} contentContainerStyle={{ padding: theme.spacing.md, paddingBottom: 96 }}>
      <PixelCard icon="pixel_monster" title="HERO PROFILE" badge="PLAYER" badgeColor={theme.primary}>
        <PixelSlot>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <View style={{ flex: 1 }}>
              <Text style={hudLabelText}>HERO NICKNAME</Text>
              {!editingNick ? (
                <Text style={[hudValueText, { color: theme.primary, fontSize: theme.typography.body }]}>
                  {displayName(childName)}
                </Text>
              ) : null}
            </View>
            {!editingNick ? (
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Pressable
                  onPress={() => {
                    setNickDraft(childName);
                    setEditingNick(true);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel="Edit hero nickname"
                  style={{
                    backgroundColor: theme.diamond,
                    paddingHorizontal: 10,
                    paddingVertical: 4,
                    borderWidth: 1,
                    borderColor: theme.diamondDeep,
                  }}
                >
                  <IconEdit size={16} color={readableInk(theme.diamond)} />
                </Pressable>
              </View>
            ) : null}
          </View>
          {editingNick ? (
            <View style={{ marginTop: theme.spacing.xs }}>
              <TextInput
                value={nickDraft}
                onChangeText={setNickDraft}
                placeholder="Enter new nickname"
                placeholderTextColor={theme.textMuted}
                autoCapitalize="none"
                autoCorrect={false}
                style={[
                  bodyText,
                  {
                    backgroundColor: theme.canvas,
                    borderWidth: 2,
                    borderColor: theme.outline,
                    color: theme.textPrimary,
                    paddingHorizontal: theme.spacing.sm,
                    paddingVertical: theme.spacing.xs,
                    marginBottom: theme.spacing.xs,
                  },
                ]}
              />
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <View style={{ flex: 1 }}>
                  <HudButton
                    label="SAVE"
                    variant="verify"
                    onPress={() => {
                      void renameChildNickname(childName, nickDraft).then((res) => {
                        if (!res.ok) {
                          notice('CANNOT RENAME', res.error, 'error');
                          return;
                        }
                        onChildNameChange?.(res.nickname);
                        setEditingNick(false);
                        notice('NICKNAME UPDATED', `Your hero nickname is now "${res.nickname}".`, 'success');
                      });
                    }}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <HudButton
                    label="CANCEL"
                    variant="secondary"
                    onPress={() => setEditingNick(false)}
                  />
                </View>
              </View>
            </View>
          ) : null}
        </PixelSlot>
        <PixelSlot>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text style={hudLabelText}>PAIRED PARENT STATUS</Text>
            <Pressable
              onPress={() => setQrVisible(true)}
              accessibilityRole="button"
              accessibilityLabel="Show or scan pairing QR code"
              style={{
                backgroundColor: theme.slotSurface,
                paddingHorizontal: 8,
                paddingVertical: 4,
                borderWidth: 1,
                borderColor: theme.outline,
              }}
            >
              <IconQrScan size={16} color={theme.primary} />
            </Pressable>
          </View>
          {pairedParents.length === 0 ? (
            <Text style={[captionText, { color: theme.textMuted, marginTop: 2 }]}>
              Not paired yet — tap the QR icon to show your QR or scan your parent&apos;s QR.
            </Text>
          ) : (
            pairedParents.map((p) => (
              <View
                key={p.parentId}
                style={{
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginTop: 4,
                }}
              >
                <Text style={[bodyText, { color: theme.textPrimary }]}>{p.name}</Text>
                <Text style={[hudLabelText, { color: theme.successText, fontSize: 10 }]}>LINKED</Text>
              </View>
            ))
          )}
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
        {IS_DEMO_MODE ? (
          <PixelButton
            label="Reset Demo Data"
            onPress={handleResetDemoData}
            color={theme.enchanted}
            style={{ marginBottom: theme.spacing.sm }}
          />
        ) : onResetDemo ? (
          <PixelButton label="Reset demo data" onPress={onResetDemo} color={theme.diamond} />
        ) : null}
        <PixelButton label={onResetDemo ? 'Exit demo' : 'Log out'} onPress={onLogOut} color={theme.danger} />
      </PixelCard>
      <QrPairingModal
        visible={qrVisible}
        role="child"
        accountId={accountId}
        displayName={childName}
        email={childEmail}
        onClose={() => setQrVisible(false)}
        onPaired={(parentName) => {
          void refreshPairing();
          notice('PARENT PAIRED!', `Paired with ${parentName}.`, 'success');
        }}
      />
      {noticeElement}
    </ScrollView>
  );
}
