import React, { useCallback, useEffect, useState } from 'react';
import { Image, Modal, Pressable, RefreshControl, ScrollView, ScrollViewInstance, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { PixelCoin } from '../components/PixelCoin';
import { PixelButton, PixelCard, PixelIcon, PixelSlot } from '../components/PixelCard';
import { QrPairingModal } from '../components/QrPairingModal';
import {
  PairedChildLink,
  getOrCreateAccountId,
  getPairedChildrenForParent,
  loadRememberedUser,
} from '../services/storageService';

import { RESEARCH_DETAILS } from '../data/expertResearch';
import { ParentSection, slotInputStyle, useParentDashboard } from './parent/useParentDashboard';
import { MonitorSection } from './parent/MonitorSection';
import { SummarySection } from './parent/SummarySection';
import { RewardsSection } from './parent/RewardsSection';
import { GuidesSection } from './parent/GuidesSection';
import { DailyLimitControl } from './parent/DailyLimitControl';
import { ThemePickerSlot } from '../components/ThemePickerSlot';
import { displayName } from '../services/format';

export type { ParentSection };

/** Parent Mode shell: shared state lives in useParentDashboard; each tab is its own section component. */
export function ParentDashboardScreen(props: {
  dailyLimitMins: number;
  childName?: string;
  activeSection?: ParentSection;
  onLogOut?: () => void;
  /** Parent changed the daily game limit in Settings. */
  onDailyLimitChange?: (mins: number) => void;
  activeThemeId?: string;
  onThemeChange?: (id: string) => void;
  onParentPinChange?: (pin: string) => void;
}) {
  const ctx = useParentDashboard(props);
  const [showChangePinView, setShowChangePinView] = useState(false);
  const [qrVisible, setQrVisible] = useState(false);
  const [parentId, setParentId] = useState('parent-local');
  const [parentDisplayName, setParentDisplayName] = useState('Parent');
  const [pairedChildren, setPairedChildren] = useState<PairedChildLink[]>([]);
  const [selectedChildId, setSelectedChildId] = useState<string | null>(null);

  const refreshPairing = useCallback(async () => {
    const id = await getOrCreateAccountId('parent');
    setParentId(id);
    const remembered = await loadRememberedUser();
    if (remembered && remembered.role === 'parent' && remembered.name) {
      setParentDisplayName(remembered.name);
    }
    const list = await getPairedChildrenForParent(id);
    setPairedChildren(list);
    setSelectedChildId((prev) => prev ?? list[0]?.childId ?? null);
  }, []);

  useEffect(() => {
    void Promise.resolve().then(refreshPairing);
  }, [refreshPairing]);

  const { dailyLimitMins, childName, activeSection, onLogOut, theme, notice, noticeElement, hudTitleText, hudLabelText, bodyText, captionText, refreshing, scrollRef, selectedQuest, setSelectedQuest, proofLoadError, setProofLoadError, selectedArticle, setSelectedArticle, pullToRefresh, openArticleUrl, currentPinInput, setCurrentPinInput, pinInput, setPinInput, saveParentPin } = ctx;
  return (
    <ScrollView
      ref={(r: ScrollViewInstance | null) => {
        scrollRef.current = r;
      }}
      style={{ flex: 1, backgroundColor: 'transparent' }}
      contentContainerStyle={{ padding: theme.spacing.md }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={pullToRefresh} tintColor={theme.primary} />}
    >
      {/* Today's monitor */}
      {activeSection === 'dashboard' ? <MonitorSection ctx={ctx} /> : null}

      {/* Weekly & monthly summary */}
      {activeSection === 'summary' ? <SummarySection ctx={ctx} /> : null}

      {/* Custom reward rules */}
      {activeSection === 'reward' ? <RewardsSection ctx={ctx} /> : null}

      {/* Recent reward redemptions — what the child actually claimed */}

      {/* Expert research */}
      {activeSection === 'guides' ? <GuidesSection ctx={ctx} /> : null}

      {/* Settings */}
      {activeSection === 'settings' ? (
        showChangePinView ? (
          <PixelCard title="CHANGE PARENT PIN" badge="SECURITY" badgeColor={theme.primary}>
            <Pressable
              onPress={() => {
                setCurrentPinInput('');
                setPinInput('');
                setShowChangePinView(false);
              }}
              accessibilityRole="button"
              style={{ marginBottom: theme.spacing.sm, alignSelf: 'flex-start', paddingVertical: 4 }}
            >
              <Text style={[hudLabelText, { color: theme.primary }]}>◂ BACK TO SETTINGS</Text>
            </Pressable>
            <PixelSlot>
              <Text style={hudLabelText}>ENTER CURRENT PIN</Text>
              <TextInput
                value={currentPinInput}
                onChangeText={(v) => setCurrentPinInput(v.replace(/\D/g, '').slice(0, 4))}
                placeholder="Current 4-digit PIN"
                placeholderTextColor={theme.textMuted}
                keyboardType="number-pad"
                maxLength={4}
                secureTextEntry
                style={[bodyText, slotInputStyle(theme), { marginTop: theme.spacing.xs, marginBottom: theme.spacing.sm }]}
              />
              <Text style={hudLabelText}>ENTER NEW PIN</Text>
              <TextInput
                value={pinInput}
                onChangeText={(v) => setPinInput(v.replace(/\D/g, '').slice(0, 4))}
                placeholder="New 4-digit PIN"
                placeholderTextColor={theme.textMuted}
                keyboardType="number-pad"
                maxLength={4}
                secureTextEntry
                style={[bodyText, slotInputStyle(theme), { marginTop: theme.spacing.xs, marginBottom: 0 }]}
              />
            </PixelSlot>
            <PixelButton
              icon="shield"
              label="Update PIN"
              onPress={() => {
                void saveParentPin().then((ok) => {
                  if (ok) setShowChangePinView(false);
                });
              }}
              color={theme.primary}
              style={{ marginBottom: 0 }}
            />
          </PixelCard>
        ) : (
          <PixelCard title="PARENT SETTINGS" badge="APP" badgeColor={theme.enchanted}>
            <PixelSlot>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <View style={{ flex: 1 }}>
                  <Text style={hudLabelText}>MANAGED CHILD PROFILE</Text>
                  <Text style={bodyText}>
                    {displayName(
                      pairedChildren.find((c) => c.childId === selectedChildId)?.nickname ?? childName,
                    )}
                  </Text>
                </View>
                <Pressable
                  onPress={() => setQrVisible(true)}
                  accessibilityRole="button"
                  accessibilityLabel="Show or scan pairing QR code"
                  style={{
                    backgroundColor: theme.slotSurface,
                    paddingHorizontal: 8,
                    paddingVertical: 6,
                    borderWidth: 1,
                    borderColor: theme.outline,
                  }}
                >
                  <Ionicons name="qr-code-outline" size={18} color={theme.primary} />
                </Pressable>
              </View>
            </PixelSlot>
            <PixelSlot>
              <Text style={hudLabelText}>PAIRED CHILDREN ({pairedChildren.length})</Text>
              {pairedChildren.length === 0 ? (
                <Text style={[captionText, { color: theme.textMuted, marginTop: 2 }]}>
                  No children paired yet — tap the QR icon above to scan your child&apos;s QR or show yours.
                </Text>
              ) : (
                pairedChildren.map((child) => {
                  const isActive = child.childId === selectedChildId;
                  return (
                    <Pressable
                      key={child.childId}
                      onPress={() => setSelectedChildId(child.childId)}
                      style={{
                        flexDirection: 'row',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        marginTop: 6,
                        paddingVertical: 6,
                        paddingHorizontal: 8,
                        backgroundColor: theme.canvas,
                        borderWidth: 1,
                        borderColor: isActive ? theme.diamond : theme.outline,
                      }}
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={[bodyText, { color: theme.textPrimary }]}>{child.nickname}</Text>
                        <Text style={[captionText, { color: theme.textSecondary }]}>
                          Lv {child.level} · {child.coins} coins · {child.streakDays}d streak
                        </Text>
                      </View>
                      <Text
                        style={[
                          hudLabelText,
                          { color: isActive ? theme.diamond : theme.successText, fontSize: 10 },
                        ]}
                      >
                        {isActive ? 'ACTIVE' : 'LINKED'}
                      </Text>
                    </Pressable>
                  );
                })
              )}
            </PixelSlot>
            <DailyLimitControl dailyLimitMins={dailyLimitMins} onChange={props.onDailyLimitChange} />
            <PixelSlot>
              <Text style={hudLabelText}>PARENT PIN</Text>
              <Text style={[captionText, { color: theme.textMuted, marginTop: 2, marginBottom: theme.spacing.xs }]}>
                4-digit PIN required when entering Parent Mode.
              </Text>
              <PixelButton
                icon="shield"
                label="Change PIN"
                onPress={() => setShowChangePinView(true)}
                color={theme.primary}
                style={{ marginBottom: 0 }}
              />
            </PixelSlot>
            {props.activeThemeId && props.onThemeChange ? (
              <ThemePickerSlot activeThemeId={props.activeThemeId} onThemeChange={props.onThemeChange} />
            ) : null}
            {onLogOut ? <PixelButton label="Log out" onPress={onLogOut} color={theme.danger} style={{ marginBottom: 0 }} /> : null}
          </PixelCard>
        )
      ) : null}

      {/* Quest proof photo detail modal */}
      <Modal visible={selectedQuest !== null} transparent animationType="fade" onRequestClose={() => setSelectedQuest(null)}>
        <View
          style={{
            flex: 1,
            backgroundColor: theme.overlayScrim,
            justifyContent: 'center',
            padding: theme.spacing.md,
          }}
        >
          {selectedQuest ? (
            <PixelCard
              title="HOMEWORK PROOF"
              badge={selectedQuest.status.toUpperCase()}
              badgeColor={
                selectedQuest.status === 'verified'
                  ? theme.success
                  : selectedQuest.status === 'rejected'
                    ? theme.danger
                    : theme.gold
              }
              style={{ marginBottom: 0, maxHeight: '88%' }}
            >
              <ScrollView>
                <PixelSlot>
                  <Text style={[hudTitleText, { fontSize: theme.typography.body }]}>{selectedQuest.title}</Text>
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      marginTop: 4,
                    }}
                  >
                    <Text style={[captionText, { color: theme.textSecondary, marginRight: 5 }]}>{selectedQuest.subject} ·</Text>
                    <PixelCoin size={13} style={{ marginRight: 4 }} />
                    <Text style={[captionText, { color: theme.textSecondary }]}>
                      {selectedQuest.xp_coins} coins · +{selectedQuest.reward_mins} mins
                    </Text>
                  </View>
                </PixelSlot>

                <PixelSlot>
                  <Text style={[hudLabelText, { marginBottom: theme.spacing.xs }]}>CHILD SNAPSHOT</Text>
                  {selectedQuest.proof_image_url && !proofLoadError ? (
                    <Image
                      source={{ uri: selectedQuest.proof_image_url }}
                      resizeMode="contain"
                      onError={() => setProofLoadError(true)}
                      style={{
                        width: '100%',
                        height: 260,
                        backgroundColor: theme.canvas,
                        borderWidth: 2,
                        borderColor: theme.outline,
                      }}
                    />
                  ) : (
                    <View
                      style={{
                        height: 140,
                        backgroundColor: theme.canvas,
                        borderWidth: 2,
                        borderColor: theme.outline,
                        justifyContent: 'center',
                        alignItems: 'center',
                        padding: theme.spacing.md,
                      }}
                    >
                      <Text
                        style={[
                          captionText,
                          {
                            textAlign: 'center',
                            color: theme.textMuted,
                          },
                        ]}
                      >
                        {proofLoadError
                          ? 'Photo could not load on this device (saved locally on the child device or offline).'
                          : 'No homework photo snapped for this quest yet.'}
                      </Text>
                    </View>
                  )}
                </PixelSlot>

                {selectedQuest.ai_feedback ? (
                  <PixelSlot>
                    <Text style={[hudLabelText, { color: theme.enchanted, marginBottom: 2 }]}>AI VERIFICATION NOTE</Text>
                    <Text style={captionText}>{selectedQuest.ai_feedback}</Text>
                  </PixelSlot>
                ) : null}
              </ScrollView>

              <PixelButton
                icon="cross"
                label="Close"
                onPress={() => setSelectedQuest(null)}
                color={theme.slotSurface}
                textStyle={{ color: theme.textPrimary }}
                style={{ marginTop: theme.spacing.sm, marginBottom: 0 }}
              />
            </PixelCard>
          ) : null}
        </View>
      </Modal>

      {/* Research article detail modal */}
      <Modal visible={selectedArticle !== null} transparent animationType="fade" onRequestClose={() => setSelectedArticle(null)}>
        <View
          style={{
            flex: 1,
            backgroundColor: theme.overlayScrim,
            justifyContent: 'center',
            padding: theme.spacing.md,
          }}
        >
          {selectedArticle
            ? (() => {
                const detail = RESEARCH_DETAILS[selectedArticle.id];
                return (
                  <PixelCard
                    title={selectedArticle.category.toUpperCase()}
                    badge={`${selectedArticle.read_time_mins} MIN READ`}
                    badgeColor={theme.enchanted}
                    style={{ marginBottom: 0, maxHeight: '88%' }}
                  >
                    <ScrollView>
                      <PixelSlot>
                        <Text
                          style={[
                            hudTitleText,
                            {
                              fontSize: 16,
                              lineHeight: 22,
                              color: theme.goldText,
                            },
                          ]}
                        >
                          {selectedArticle.title}
                        </Text>
                        <Text
                          style={[
                            captionText,
                            {
                              color: theme.primary,
                              marginTop: theme.spacing.xs,
                            },
                          ]}
                        >
                          {detail?.citation ?? selectedArticle.source_org}
                        </Text>
                      </PixelSlot>

                      <PixelSlot>
                        <Text
                          style={[
                            hudLabelText,
                            {
                              color: theme.textSecondary,
                              marginBottom: 4,
                            },
                          ]}
                        >
                          OVERVIEW
                        </Text>
                        <Text style={[bodyText, { lineHeight: 20 }]}>{selectedArticle.summary}</Text>
                      </PixelSlot>

                      {detail?.keyFindings?.length ? (
                        <PixelSlot>
                          <Text style={[hudLabelText, { color: theme.successText, marginBottom: 4 }]}>KEY RESEARCH FINDINGS</Text>
                          {detail.keyFindings.map((finding, idx) => (
                            <Text
                              key={idx}
                              style={[
                                captionText,
                                {
                                  color: theme.textPrimary,
                                  lineHeight: 18,
                                  marginBottom: 4,
                                },
                              ]}
                            >
                              • {finding}
                            </Text>
                          ))}
                        </PixelSlot>
                      ) : null}

                      {detail?.parentTakeaways?.length ? (
                        <PixelSlot>
                          <Text style={[hudLabelText, { color: theme.goldText, marginBottom: 4 }]}>WHAT PARENTS CAN DO</Text>
                          {detail.parentTakeaways.map((tip, idx) => (
                            <View
                              key={idx}
                              style={{
                                flexDirection: 'row',
                                alignItems: 'flex-start',
                                marginBottom: 4,
                              }}
                            >
                              <PixelIcon
                                name="check"
                                size={11}
                                style={{
                                  marginRight: theme.spacing.xs,
                                  marginTop: 3,
                                }}
                              />
                              <Text
                                style={[
                                  captionText,
                                  {
                                    flex: 1,
                                    color: theme.textSecondary,
                                    lineHeight: 18,
                                  },
                                ]}
                              >
                                {tip}
                              </Text>
                            </View>
                          ))}
                        </PixelSlot>
                      ) : null}
                    </ScrollView>

                    <View
                      style={{
                        flexDirection: 'row',
                        marginTop: theme.spacing.sm,
                      }}
                    >
                      {detail?.sourceUrl ? (
                        <View style={{ flex: 1, marginRight: theme.spacing.sm }}>
                          <PixelButton
                            icon="old_script"
                            label="Read source"
                            onPress={() => void openArticleUrl(detail.sourceUrl)}
                            color={theme.primary}
                            style={{ marginBottom: 0 }}
                          />
                        </View>
                      ) : null}
                      <View style={{ flex: 1 }}>
                        <PixelButton
                          icon="cross"
                          label="Close"
                          onPress={() => setSelectedArticle(null)}
                          color={theme.slotSurface}
                          textStyle={{ color: theme.textPrimary }}
                          style={{ marginBottom: 0 }}
                        />
                      </View>
                    </View>
                  </PixelCard>
                );
              })()
            : null}
          {/* Link errors fire while the article Modal is open — render the
              notice inside it so iOS can present it on top. */}
          {selectedArticle !== null ? noticeElement : null}
        </View>
      </Modal>
      <QrPairingModal
        visible={qrVisible}
        role="parent"
        accountId={parentId}
        displayName={parentDisplayName}
        onClose={() => setQrVisible(false)}
        onPaired={(pairedChildName) => {
          void refreshPairing();
          notice('CHILD PAIRED!', `Paired with ${pairedChildName}.`, 'success');
        }}
      />
      {selectedArticle !== null ? null : noticeElement}
    </ScrollView>
  );
}


