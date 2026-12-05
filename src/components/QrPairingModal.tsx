import React, { useEffect, useState } from 'react';
import { Modal, Platform, Pressable, Text, TextInput, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { CameraView, scanFromURLAsync, useCameraPermissions } from 'expo-camera';
import QRCode from 'react-native-qrcode-svg';
import { HudButton } from './hud';
import { PixelCard, PixelSlot, usePixelStyles } from './PixelCard';
import { useAppTheme } from '../theme/ThemeContext';
import { readableInk } from '../theme/hudTheme';
import { UserRole } from '../types/database';
import {
  MainQuestQrPayload,
  loadAppData,
  pairChildAndParent,
  parseMainQuestQr,
  seedChildDataFromAppData,
} from '../services/storageService';
import { getLevel, totalXpFromQuests } from '../services/questRules';

interface QrPairingModalProps {
  visible: boolean;
  role: UserRole;
  accountId: string;
  displayName: string;
  onClose: () => void;
  onPaired: (pairedName: string) => void;
  /** Tab the modal opens on — parents pairing their first child start on SCAN. */
  initialTab?: 'my_qr' | 'scan';
}

export function QrPairingModal({
  visible,
  role,
  accountId,
  displayName,
  onClose,
  onPaired,
  initialTab = 'my_qr',
}: QrPairingModalProps) {
  const theme = useAppTheme();
  const { hudTitleText, hudLabelText, bodyText, captionText } = usePixelStyles();
  const [tab, setTab] = useState<'my_qr' | 'scan'>(initialTab);

  // Re-apply the requested tab each time the modal opens (async so the lint
  // rule about sync setState in effects stays happy — matches refreshPairing).
  useEffect(() => {
    if (visible) void Promise.resolve().then(() => setTab(initialTab));
  }, [visible, initialTab]);
  const [permission, requestPermission] = useCameraPermissions();
  const [scannedTarget, setScannedTarget] = useState<MainQuestQrPayload | null>(null);
  const [scanError, setScanError] = useState('');
  const [manualCode, setManualCode] = useState('');
  const [pairing, setPairing] = useState(false);
  const [pickingGallery, setPickingGallery] = useState(false);

  const handleClose = () => {
    setScannedTarget(null);
    setScanError('');
    setManualCode('');
    onClose();
  };

  const myPayload: MainQuestQrPayload = {
    app: 'mainquest',
    role,
    id: accountId,
    nicknameOrName: displayName,
  };
  const myQrValue = JSON.stringify(myPayload);
  const expectedTargetRole: UserRole = role === 'child' ? 'parent' : 'child';

  const handleQrData = (raw: string) => {
    if (scannedTarget) return;
    const parsed = parseMainQuestQr(raw);
    if (!parsed) {
      setScanError('Not a valid MainQuest QR code.');
      return;
    }
    if (parsed.role !== expectedTargetRole) {
      setScanError(
        expectedTargetRole === 'parent'
          ? 'Please scan a Parent QR code.'
          : 'Please scan a Child QR code.',
      );
      return;
    }
    setScanError('');
    setScannedTarget(parsed);
  };

  const handlePickFromGallery = async () => {
    if (pickingGallery) return;
    setPickingGallery(true);
    setScanError('');
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        setScanError('Gallery permission is needed to choose a QR image.');
        return;
      }
      const picked = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 1,
      });
      if (picked.canceled || !picked.assets?.length) return;
      const uri = picked.assets[0].uri;
      const results = await scanFromURLAsync(uri, ['qr']);
      if (!results.length || !results[0]?.data) {
        setScanError('No QR code found in that image.');
        return;
      }
      handleQrData(results[0].data);
    } catch {
      setScanError('Could not read a QR code from that image.');
    } finally {
      setPickingGallery(false);
    }
  };

  const confirmPair = async () => {
    if (!scannedTarget || pairing) return;
    setPairing(true);
    try {
      const appData = await loadAppData();
      const childLevel = getLevel(totalXpFromQuests(appData.quests, appData.profile.xp_bonus ?? 0)).level;
      if (role === 'parent') {
        await pairChildAndParent({
          parentId: accountId,
          parentName: displayName,
          childId: scannedTarget.id,
          childNickname: scannedTarget.nicknameOrName,
          childLevel,
          childCoins: appData.profile.coins,
          childStreak: appData.profile.streak_days,
        });
        // The QR account id differs from profile.id — seed the paired child's
        // isolated record with the live snapshot so the parent dashboard shows
        // real quests/coins/streak instead of zeros.
        await seedChildDataFromAppData(scannedTarget.id, scannedTarget.nicknameOrName);
      } else {
        await pairChildAndParent({
          parentId: scannedTarget.id,
          parentName: scannedTarget.nicknameOrName,
          childId: accountId,
          childNickname: displayName,
          childLevel,
          childCoins: appData.profile.coins,
          childStreak: appData.profile.streak_days,
        });
        // Child side: this device holds the child's real AppData — keep the
        // per-child record in sync for parent-mode reads on this device too.
        await seedChildDataFromAppData(accountId, displayName);
      }
      const pairedName = scannedTarget.nicknameOrName;
      setScannedTarget(null);
      onPaired(pairedName);
      handleClose();
    } finally {
      setPairing(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={handleClose}>
      <View style={{ flex: 1, backgroundColor: theme.overlayScrim, justifyContent: 'center', padding: theme.spacing.md }}>
        <PixelCard
          icon="shield"
          title="QR FAMILY PAIRING"
          badge={role === 'child' ? 'CHILD' : 'PARENT'}
          badgeColor={role === 'child' ? theme.emerald : theme.enchanted}
          style={{ marginBottom: 0 }}
        >
          {/* Mode Switcher: Show My QR / Scan QR */}
          <View style={{ flexDirection: 'row', marginBottom: theme.spacing.sm }}>
            {([
              { id: 'my_qr', label: 'SHOW MY QR' },
              { id: 'scan', label: 'SCAN QR' },
            ] as const).map((item, idx) => {
              const active = tab === item.id;
              const bg = active ? theme.diamond : theme.canvas;
              return (
                <Pressable
                  key={item.id}
                  onPress={() => {
                    setTab(item.id);
                    setScanError('');
                    setScannedTarget(null);
                  }}
                  style={{
                    flex: 1,
                    marginRight: idx === 0 ? theme.spacing.xs : 0,
                    paddingVertical: 8,
                    alignItems: 'center',
                    backgroundColor: bg,
                    borderWidth: 2,
                    borderColor: active ? theme.diamondDeep : theme.outline,
                  }}
                >
                  <Text style={[hudLabelText, { color: active ? readableInk(bg) : theme.textSecondary }]}>
                    {item.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {scannedTarget ? (
            <PixelSlot>
              <Text style={[hudTitleText, { fontSize: theme.typography.body, marginBottom: 4 }]}>
                {expectedTargetRole === 'parent'
                  ? `Pair with Parent "${scannedTarget.nicknameOrName}"?`
                  : `Pair with Child "${scannedTarget.nicknameOrName}"?`}
              </Text>
              <Text style={[captionText, { color: theme.textSecondary, marginBottom: theme.spacing.sm }]}>
                {expectedTargetRole === 'parent'
                  ? 'Is this your parent? Confirm to link your accounts.'
                  : 'Is this your child? Confirm to link and monitor their progress.'}
              </Text>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <View style={{ flex: 1 }}>
                  <HudButton
                    label={pairing ? 'PAIRING...' : 'YES, PAIR'}
                    variant="verify"
                    onPress={() => void confirmPair()}
                    disabled={pairing}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <HudButton
                    label="CANCEL"
                    variant="secondary"
                    onPress={() => setScannedTarget(null)}
                    disabled={pairing}
                  />
                </View>
              </View>
            </PixelSlot>
          ) : tab === 'my_qr' ? (
            <PixelSlot style={{ alignItems: 'center' }}>
              <View style={{ backgroundColor: '#FFFFFF', padding: 12, borderRadius: 8, marginBottom: theme.spacing.xs }}>
                <QRCode value={myQrValue} size={176} backgroundColor="#FFFFFF" color="#04132B" />
              </View>
              <Text style={[hudLabelText, { color: theme.goldText, marginTop: 4 }]}>
                {role === 'child' ? `HERO: ${displayName}` : `PARENT: ${displayName}`}
              </Text>
              <Text style={[captionText, { color: theme.textSecondary, textAlign: 'center', marginTop: 4 }]}>
                {role === 'child'
                  ? 'Let your parent scan this QR code to pair with your account.'
                  : 'Let your child scan this QR code to pair with your account.'}
              </Text>
            </PixelSlot>
          ) : (
            <PixelSlot>
              {Platform.OS !== 'web' ? (
                !permission ? (
                  <Text style={captionText}>Checking camera permission...</Text>
                ) : !permission.granted ? (
                  <View>
                    <Text style={[captionText, { color: theme.textSecondary, marginBottom: theme.spacing.xs }]}>
                      Camera access is needed to scan QR codes.
                    </Text>
                    <HudButton
                      label="ALLOW CAMERA"
                      variant="primary"
                      onPress={() => void requestPermission()}
                    />
                  </View>
                ) : (
                  <View
                    style={{
                      height: 220,
                      borderRadius: 6,
                      overflow: 'hidden',
                      borderWidth: 2,
                      borderColor: theme.outline,
                      marginBottom: theme.spacing.xs,
                    }}
                  >
                    <CameraView
                      style={{ flex: 1 }}
                      facing="back"
                      barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
                      onBarcodeScanned={({ data }) => handleQrData(data)}
                    />
                  </View>
                )
              ) : (
                <View>
                  <Text style={[captionText, { color: theme.textSecondary, marginBottom: theme.spacing.xs }]}>
                    Camera QR scanning works on mobile devices. On web, paste the QR payload JSON below to test pairing:
                  </Text>
                  <TextInput
                    value={manualCode}
                    onChangeText={setManualCode}
                    placeholder='{"app":"mainquest",...}'
                    placeholderTextColor={theme.textMuted}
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
                  <HudButton
                    label="VERIFY QR DATA"
                    variant="primary"
                    onPress={() => handleQrData(manualCode)}
                  />
                </View>
              )}
              <HudButton
                label={pickingGallery ? 'SCANNING IMAGE...' : 'CHOOSE FROM GALLERY'}
                variant="primary"
                onPress={() => void handlePickFromGallery()}
                disabled={pickingGallery}
                style={{ marginTop: theme.spacing.xs }}
              />
              {scanError ? (
                <Text style={[captionText, { color: theme.redstone, marginTop: 4 }]}>
                  {scanError}
                </Text>
              ) : null}
            </PixelSlot>
          )}

          <HudButton label="CLOSE" variant="secondary" onPress={handleClose} />
        </PixelCard>
      </View>
    </Modal>
  );
}
