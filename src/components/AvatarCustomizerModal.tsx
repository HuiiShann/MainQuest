import { useSafeInsets } from './AppSafeArea';
import React, { useEffect, useState } from 'react';
import { Image, ImageStyle, Modal, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { HudButton } from './hud';
import { fonts, makeType } from '../theme/hudTheme';
import { usePixelStyles } from './PixelCard';
import { PixelCoin } from './PixelCoin';
import { useAppTheme } from '../theme/ThemeContext';
import { PixelConfirmModal } from './PixelConfirmModal';
import { useNotice } from './PixelNoticeModal';
import {
  AVATAR_SKINS,
  AvatarConfig,
  AvatarSkin,
  skinSource,
} from '../constants/avatarSkins';
import { equipAvatarSkin, loadAppData, unlockAvatarSkin } from '../services/storageService';

interface AvatarCustomizerModalProps {
  visible: boolean;
  /** Current avatar (gender + equipped skin) — used for the live preview. */
  config: AvatarConfig;
  onClose: () => void;
  /** "Go earn coins" jumps to the dashboard quests or story so the child can top up. */
  onGoEarnCoins?: () => void;
  onGoStory?: () => void;
}

/** Crisp pixel scaling on web; ignored harmlessly on native. */
const pixelatedStyle: ImageStyle | null =
  Platform.OS === 'web' ? ({ imageRendering: 'pixelated' } as unknown as ImageStyle) : null;

/**
 * Skin shop & equipping modal: big live preview on a pixel slot frame, then
 * a 3-per-row grid of all nine skins. Locked skins show a dim overlay, a
 * lock badge and their coin price; the legendary Celestial Champion gets
 * the gold border treatment. Unlocking opens a retro pixel confirm dialog
 * (preview + name + cost + balance) and equipping a owned skin is instant.
 */
export function AvatarCustomizerModal({ visible, config, onClose, onGoEarnCoins, onGoStory }: AvatarCustomizerModalProps) {
  const theme = useAppTheme();
  const safe = useSafeInsets();
  const typeStyles = makeType(theme);
  const { hudTitleText, hudLabelText, bodyText, captionText } = usePixelStyles();
  const { notice, noticeElement } = useNotice();

  const [coinBalance, setCoinBalance] = useState(0);
  const [unlockedIds, setUnlockedIds] = useState<string[]>(['default']);
  const [equippedId, setEquippedId] = useState<string>(config.skinId);
  /** Temporary try-on preview for locked outfits (never persisted unless unlocked). */
  const [previewingSkin, setPreviewingSkin] = useState<AvatarSkin | null>(null);
  /** Skin pending unlock confirmation in the pixel dialog. */
  const [pendingSkin, setPendingSkin] = useState<AvatarSkin | null>(null);
  const [busy, setBusy] = useState(false);

  // Refresh balance/ownership whenever the modal opens or app data changes.
  useEffect(() => {
    if (!visible) return;
    void loadAppData().then((data) => {
      setPreviewingSkin(null);
      setPendingSkin(null);
      setCoinBalance(data.profile.coins);
      setUnlockedIds(data.profile.unlocked_outfits);
      setEquippedId(data.profile.equipped_outfit);
    });
  }, [visible]);

  const gender = config.variant;

  const handleClose = () => {
    setPreviewingSkin(null);
    setPendingSkin(null);
    onClose();
  };

  const handleSkinPress = (skin: AvatarSkin) => {
    if (busy) return;
    const owned = unlockedIds.includes(skin.id);
    if (owned) {
      setPreviewingSkin(null);
      if (skin.id === equippedId) return;
      setBusy(true);
      void equipAvatarSkin(skin.id).then((result) => {
        setBusy(false);
        if (result.ok) setEquippedId(skin.id);
      });
      return;
    }
    // Locked outfit: switch the live preview immediately so the player can
    // inspect the details without saving or forcing a purchase dialog.
    setPreviewingSkin(skin);
  };

  const confirmUnlock = () => {
    const skin = pendingSkin;
    if (!skin || busy) return;
    // Insufficient balance: the service returns the friendly shortfall
    // message; show it and keep the dialog open so the requirement is clear.
    if (skin.price > coinBalance) {
      notice('NOT ENOUGH COINS', `Need ${skin.price - coinBalance} more coins! Complete quests to earn coins.`, 'error');
      return;
    }
    setBusy(true);
    void unlockAvatarSkin(skin.id).then((result) => {
      setBusy(false);
      if (result.ok) {
        setCoinBalance(result.profile.coins);
        setUnlockedIds(result.profile.unlocked_outfits);
        setEquippedId(result.profile.equipped_outfit);
        setPreviewingSkin(null);
        notice('OUTFIT UNLOCKED!', `${skin.name} is yours — equipped and ready!`, 'success');
      } else {
        notice('NOT ENOUGH COINS', result.error, 'error');
      }
      setPendingSkin(null);
    });
  };

  const previewSkin =
    pendingSkin ?? previewingSkin ?? AVATAR_SKINS.find((s) => s.id === equippedId) ?? AVATAR_SKINS[0];
  const isTryingOnLocked = previewingSkin !== null && !unlockedIds.includes(previewingSkin.id);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={handleClose}>
      <View
        style={{
          flex: 1,
          backgroundColor: theme.overlayScrim,
          justifyContent: 'center',
          padding: theme.spacing.md,
        }}
      >
        <View
          style={{
            backgroundColor: theme.panel,
            borderWidth: 2,
            borderColor: theme.border,
            borderRadius: 10,
            maxHeight: '92%',
            overflow: 'hidden',
          }}
        >
          {/* Header */}
          <View
            style={{
              flexDirection: 'row',
              justifyContent: 'space-between',
              alignItems: 'center',
              paddingHorizontal: theme.spacing.md,
              paddingVertical: theme.spacing.sm,
              borderBottomWidth: 2,
              borderBottomColor: theme.borderSoft,
            }}
          >
            <Text style={typeStyles.sectionTitle}>AVATAR OUTFITS</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <PixelCoin size={14} />
              <Text style={[typeStyles.muted, { color: theme.goldText }]}>{coinBalance}</Text>
            </View>
          </View>

          <ScrollView nestedScrollEnabled contentContainerStyle={{ padding: theme.spacing.md, gap: 12 }}>
            {/* Live preview on a clean pixel slot frame */}
            <View style={{ alignItems: 'center' }}>
              <View
                style={{
                  width: 150,
                  height: 172,
                  borderRadius: 9,
                  borderWidth: 3,
                  borderColor: previewSkin.legendary ? theme.gold : theme.primary,
                  backgroundColor: theme.avatarBg,
                  alignItems: 'center',
                  justifyContent: 'flex-end',
                  paddingBottom: 6,
                  overflow: 'hidden',
                }}
              >
                <Image
                  source={skinSource(previewSkin.id, gender)}
                  style={{ width: 140, height: 140, ...pixelatedStyle }}
                  accessibilityLabel={previewSkin.name}
                />
              </View>
              <Text style={[hudLabelText, { marginTop: 8, color: theme.textHeading }]}>{previewSkin.name.toUpperCase()}</Text>
              {isTryingOnLocked ? (
                <Text style={[captionText, { marginTop: 2, color: theme.goldText }]}>
                  PREVIEW ONLY · {previewSkin.price} COINS TO UNLOCK
                </Text>
              ) : null}
            </View>

            {/* Skin grid — 3 per row */}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {AVATAR_SKINS.map((skin) => {
                const owned = unlockedIds.includes(skin.id);
                const equipped = skin.id === equippedId;
                const previewing = previewingSkin?.id === skin.id;
                return (
                  <SkinSlot
                    key={skin.id}
                    skin={skin}
                    gender={gender}
                    owned={owned}
                    equipped={equipped}
                    previewing={previewing}
                    onPress={() => handleSkinPress(skin)}
                    theme={theme}
                    typeStyles={typeStyles}
                    captionStyle={captionText}
                  />
                );
              })}
            </View>
          </ScrollView>

          {/* Footer */}
          <View
            style={{
              flexDirection: 'row',
              gap: 12,
              paddingHorizontal: theme.spacing.md,
              paddingTop: theme.spacing.sm,
              paddingBottom: theme.spacing.md,
              borderTopWidth: 2,
              borderTopColor: theme.borderSoft,
            }}
          >
            <View style={{ flex: 1 }}>
              <HudButton label="Close" variant="secondary" onPress={handleClose} />
            </View>
            {isTryingOnLocked && previewingSkin ? (
              <View style={{ flex: 1 }}>
                <HudButton
                  label={
                    previewingSkin.price > coinBalance
                      ? `Need ${previewingSkin.price - coinBalance} more`
                      : `Unlock (${previewingSkin.price})`
                  }
                  variant={previewingSkin.price > coinBalance ? 'secondary' : 'gold'}
                  onPress={() => setPendingSkin(previewingSkin)}
                />
              </View>
            ) : null}
          </View>
        </View>
      </View>

      {/* Unlock confirmation when child has enough coins */}
      <PixelConfirmModal
        visible={pendingSkin !== null && pendingSkin.price <= coinBalance}
        title="UNLOCK OUTFIT?"
        message={
          pendingSkin
            ? `${pendingSkin.name} costs ${pendingSkin.price} coins. You have ${coinBalance}. Unlock and equip it now?`
            : ''
        }
        confirmLabel="UNLOCK"
        cancelLabel="CANCEL"
        onConfirm={confirmUnlock}
        onCancel={() => setPendingSkin(null)}
      />

      {/* Insufficient coins: let the child choose Dashboard (Do Quests) or Story */}
      <Modal
        visible={pendingSkin !== null && pendingSkin.price > coinBalance}
        transparent
        animationType="fade"
        onRequestClose={() => setPendingSkin(null)}
      >
        <View style={{ flex: 1, backgroundColor: theme.overlayScrim, justifyContent: 'center', padding: theme.spacing.lg, paddingTop: theme.spacing.lg + safe.top, paddingBottom: theme.spacing.lg + safe.bottom }}>
          <View
            style={{
              backgroundColor: theme.panel,
              borderWidth: 2,
              borderColor: theme.border,
              borderRadius: 10,
              padding: theme.spacing.md,
            }}
          >
            <Text style={[hudTitleText, { color: theme.textHeading, marginBottom: theme.spacing.xs }]}>
              NEED MORE COINS
            </Text>
            <Text style={[bodyText, { color: theme.textPrimary, marginBottom: theme.spacing.md }]}>
              {pendingSkin
                ? `${pendingSkin.name} costs ${pendingSkin.price} coins — you have ${coinBalance}. Need ${pendingSkin.price - coinBalance} more coins! Choose where to earn coins:`
                : ''}
            </Text>
            <HudButton
              label="DO QUESTS"
              variant="verify"
              onPress={() => {
                setPendingSkin(null);
                setPreviewingSkin(null);
                onGoEarnCoins?.();
              }}
              style={{ marginBottom: theme.spacing.xs }}
            />
            <HudButton
              label="GO TO STORY"
              variant="primary"
              onPress={() => {
                setPendingSkin(null);
                setPreviewingSkin(null);
                onGoStory?.();
              }}
              style={{ marginBottom: theme.spacing.xs }}
            />
            <HudButton
              label="Cancel"
              variant="secondary"
              onPress={() => setPendingSkin(null)}
            />
          </View>
        </View>
      </Modal>
      {noticeElement}
    </Modal>
  );
}

/** 8-bit padlock drawn from square Views (no asset needed), crisp on every platform. */
function PixelLock({ color, keyhole }: { color: string; keyhole: string }) {
  return (
    <View style={{ width: 12, height: 14, alignItems: 'center' }}>
      {/* shackle */}
      <View style={{ width: 8, height: 6, borderWidth: 2, borderBottomWidth: 0, borderColor: color }} />
      {/* body */}
      <View style={{ width: 12, height: 8, backgroundColor: color, alignItems: 'center', justifyContent: 'center' }}>
        <View style={{ width: 2, height: 3, backgroundColor: keyhole }} />
      </View>
    </View>
  );
}

function SkinSlot({
  skin,
  gender,
  owned,
  equipped,
  previewing,
  onPress,
  theme,
  typeStyles,
  captionStyle,
}: {
  skin: AvatarSkin;
  gender: 'boy' | 'girl';
  owned: boolean;
  equipped: boolean;
  previewing: boolean;
  onPress: () => void;
  theme: ReturnType<typeof useAppTheme>;
  typeStyles: ReturnType<typeof makeType>;
  captionStyle: ReturnType<typeof usePixelStyles>['captionText'];
}) {
  const borderColor = equipped
    ? theme.gold
    : previewing
      ? theme.primary
      : skin.legendary
        ? theme.enchanted
        : owned
          ? theme.primary
          : theme.border;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${skin.name}${owned ? (equipped ? ' (equipped)' : ' (equip)') : ` (locked, ${skin.price} coins)`}`}
      style={{ width: '31%', ...(Platform.OS === 'web' ? ({ cursor: 'pointer' } as object) : null) }}
    >
      <View
        style={{
          height: 86,
          borderRadius: 7,
          borderWidth: 2,
          borderColor,
          backgroundColor: theme.slot,
          alignItems: 'center',
          justifyContent: 'flex-end',
          paddingBottom: 4,
          overflow: 'hidden',
        }}
      >
        <Image
          source={skinSource(skin.id, gender)}
          style={{
            width: 72,
            height: 72,
            ...pixelatedStyle,
            opacity: owned ? 1 : 0.45,
          }}
        />
        {/* Badges over the thumbnail */}
        <View style={{ position: 'absolute', top: 3, left: 3, right: 3, flexDirection: 'row', justifyContent: 'space-between' }}>
          {equipped ? (
            <View style={{ backgroundColor: theme.gold, borderWidth: 1, borderColor: theme.outline, paddingHorizontal: 4, paddingVertical: 1 }}>
              <Text style={{ fontFamily: fonts.px, fontSize: 10, color: theme.onAccent }}>EQUIPPED</Text>
            </View>
          ) : owned ? (
            <View style={{ backgroundColor: theme.primary, borderWidth: 1, borderColor: theme.outline, paddingHorizontal: 4, paddingVertical: 1 }}>
              <Text style={{ fontFamily: fonts.px, fontSize: 10, color: theme.onAccent }}>EQUIP</Text>
            </View>
          ) : (
            <View style={{ backgroundColor: theme.slotSurface, borderWidth: 1, borderColor: theme.outline, paddingHorizontal: 4, paddingVertical: 2 }}>
              <PixelLock color={theme.textPrimary} keyhole={theme.slotSurface} />
            </View>
          )}
          {!owned && skin.price > 0 ? (
            <View style={{ backgroundColor: theme.slotSurface, borderWidth: 1, borderColor: theme.goldBorder, paddingHorizontal: 4, paddingVertical: 1, flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start' }}>
              <Text style={{ fontFamily: fonts.px, fontSize: 11, color: theme.goldText }}>{skin.price}</Text>
              <View style={{ marginLeft: 3 }}>
                <PixelCoin size={12} />
              </View>
            </View>
          ) : null}
        </View>
        {skin.legendary ? (
          <View style={{ position: 'absolute', bottom: 3, alignSelf: 'center', backgroundColor: theme.enchanted, borderWidth: 1, borderColor: theme.gold, paddingHorizontal: 4, paddingVertical: 1 }}>
            <Text style={{ fontFamily: fonts.px, fontSize: 10, color: theme.onAccent }}>LEGENDARY</Text>
          </View>
        ) : null}
      </View>
      <Text
        numberOfLines={2}
        style={[
          captionStyle,
          {
            fontSize: 11,
            minHeight: 28,
            textAlign: 'center',
            marginTop: 3,
            color: equipped ? theme.textHeading : owned ? theme.textPrimary : theme.textMuted,
          },
        ]}
      >
        {skin.name}
      </Text>
    </Pressable>
  );
}
