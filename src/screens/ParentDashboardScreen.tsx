import { useSafeInsets } from '../components/AppSafeArea';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Image, Modal, Pressable, RefreshControl, ScrollView, ScrollViewInstance, Text, TextInput, View } from 'react-native';
import { PixelCoin } from '../components/PixelCoin';
import { HudButton, PixelButton, PixelCard, PixelIcon, PixelSlot } from '../components/PixelCard';
import { QrPairingModal } from '../components/QrPairingModal';
import { IconQrScan } from '../components/IconQrScan';
import { PixelConfirmModal } from '../components/PixelConfirmModal';
import { readableInk } from '../theme/hudTheme';
import {
  PairedChildLink,
  getChildDailyLimit,
  renamePairingSide,
  getOrCreateAccountId,
  getPairedChildrenForParent,
  loadRememberedUser,
  profileIdForEmail,
  saveAccountRecord,
  saveRememberedUser,
  unpairChildFromParent,
} from '../services/storageService';
import { IS_DEMO_MODE } from '../config/appVariant';

import { RESEARCH_DETAILS } from '../data/expertResearch';
import { ParentSection, slotInputStyle, useParentDashboard } from './parent/useParentDashboard';
import { MonitorSection } from './parent/MonitorSection';
import { SummarySection } from './parent/SummarySection';
import { RewardsSection } from './parent/RewardsSection';
import { GuidesSection } from './parent/GuidesSection';
import { DailyLimitControl } from './parent/DailyLimitControl';
import { PlayHoursControl } from './parent/PlayHoursControl';
import { ThemePickerSlot } from '../components/ThemePickerSlot';
import { displayName, formatQuestDate, getQuestDoneIso, splitProofUrls } from '../services/format';

export type { ParentSection };

/** Parent Mode shell: shared state lives in useParentDashboard; each tab is its own section component. */
export function ParentDashboardScreen(props: {
  dailyLimitMins: number;
  childName?: string;
  activeSection?: ParentSection;
  onLogOut?: () => void;
  /** Demo only: rebuild the sample data. Hidden when omitted. */
  onResetDemo?: () => void;
  /** Parent changed the daily game limit in Settings. */
  onDailyLimitChange?: (mins: number) => void;
  activeThemeId?: string;
  onThemeChange?: (id: string) => void;
  onParentPinChange?: (pin: string) => void;
  /** The PIN that unlocks Guardian mode right now. */
  currentParentPin?: string;
  /** Active child in the App header switcher; null = no child selected yet. */
  selectedChildId?: string | null;
  /** Tell the App header switcher which child was picked here. */
  onSelectChild?: (childId: string) => void;
  /** App-level pairing list sync — keeps the header pills in step with this screen. */
  onPairedChildrenChange?: (children: PairedChildLink[]) => void;
  /** Jump to a Parent tab (e.g. Summary's "Adjust limit" opens Settings). */
  onNavigate?: (tab: ParentSection) => void;
}) {
  const safe = useSafeInsets();
  const { selectedChildId: liftedChildId, onPairedChildrenChange } = props;
  const [showChangePinView, setShowChangePinView] = useState(false);
  const [qrVisible, setQrVisible] = useState(false);
  /** Which tab QrPairingModal opens on — empty states jump straight to SCAN. */
  const [qrInitialTab, setQrInitialTab] = useState<'my_qr' | 'scan'>('my_qr');
  const [parentId, setParentId] = useState('parent-local');
  const [parentDisplayName, setParentDisplayName] = useState('Guardian');
  const [pairedChildren, setPairedChildren] = useState<PairedChildLink[]>([]);
  const [selectedChildId, setSelectedChildId] = useState<string | null>(liftedChildId ?? null);

  // The App header switcher owns the selection whenever it passes one down;
  // a null lifted value keeps whatever this screen last had (standalone use).
  const activeChildId = liftedChildId !== undefined ? liftedChildId : selectedChildId;

  const isChildPaired = activeChildId !== null;

  const openQrModal = useCallback((tab: 'my_qr' | 'scan') => {
    setQrInitialTab(tab);
    setQrVisible(true);
  }, []);

  const ctx = useParentDashboard({ ...props, selectedChildId: activeChildId, isChildPaired });
  const { activeSection, onLogOut, theme, notice, noticeElement, hudTitleText, hudLabelText, bodyText, captionText, refreshing, scrollRef, scrollToQuests, selectedQuest, setSelectedQuest, proofLoadError, setProofLoadError, selectedArticle, setSelectedArticle, pullToRefresh, openArticleUrl, currentPinInput, setCurrentPinInput, pinInput, setPinInput, saveParentPin } = ctx;
  const [editingParentName, setEditingParentName] = useState(false);
  const [parentNameDraft, setParentNameDraft] = useState('');

  const saveParentName = useCallback(async () => {
    const clean = parentNameDraft.trim();
    if (!clean) {
      notice('INVALID NAME', 'Enter your guardian name.', 'error');
      return;
    }
    setParentDisplayName(clean);
    const remembered = await loadRememberedUser();
    if (remembered && remembered.role === 'parent') {
      const updated = { ...remembered, name: clean, updatedAt: new Date().toISOString() };
      await saveRememberedUser(updated);
      await saveAccountRecord(updated);
    }
    // Paired children read the guardian name from the pairing link.
    await renamePairingSide({ parentId: await getOrCreateAccountId('parent'), parentName: clean });
    setEditingParentName(false);
    notice('NAME UPDATED', `Guardian name is now "${clean}".`, 'success');
  }, [notice, parentNameDraft]);

  const lastPairingKeyRef = useRef('');
  const refreshPairing = useCallback(async () => {
    const id = await getOrCreateAccountId('parent');
    setParentId(id);
    const remembered = await loadRememberedUser();
    if (remembered && remembered.role === 'parent' && remembered.name) {
      setParentDisplayName(remembered.name);
    }
    const list = await getPairedChildrenForParent(id);
    // Polled every few seconds: only push a new list when something changed,
    // so the screen doesn't re-render (and re-read limits) for nothing.
    const key = JSON.stringify(list);
    if (key === lastPairingKeyRef.current) return;
    lastPairingKeyRef.current = key;
    setPairedChildren(list);
    onPairedChildrenChange?.(list);
    setSelectedChildId((prev) => {
      if (prev && list.some((c) => c.childId === prev)) return prev;
      const lifted = liftedChildId ?? null;
      if (lifted && list.some((c) => c.childId === lifted)) return lifted;
      return list[0]?.childId ?? null;
    });
  }, [liftedChildId, onPairedChildrenChange]);

  /** Child pending the UNPAIR confirmation dialog. */
  const [confirmingUnpair, setConfirmingUnpair] = useState<PairedChildLink | null>(null);
  /** Child whose daily-limit edit sub-page is open (settings only). */
  const [editingLimitChild, setEditingLimitChild] = useState<PairedChildLink | null>(null);
  /** Child the GAME LOCK card is editing (defaults to the active / first child). */
  const [lockChildId, setLockChildId] = useState<string | null>(null);
  const lockChild =
    pairedChildren.find((c) => c.childId === (lockChildId ?? activeChildId)) ?? pairedChildren[0] ?? null;
  /** Per-child daily limits for the PAIRED CHILDREN pills, keyed by childId. */
  const [childLimits, setChildLimits] = useState<Record<string, number>>({});

  // Load each paired child's own daily limit (primary child = profile value,
  // others = their isolated record, default 60).
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      if (pairedChildren.length === 0) {
        setChildLimits({});
        return;
      }
      const entries = await Promise.all(
        pairedChildren.map(async (child) => {
          return [child.childId, await getChildDailyLimit(child.childId, child.email)] as const;
        }),
      );
      if (!cancelled) setChildLimits(Object.fromEntries(entries));
    };
    void Promise.resolve().then(load);
    return () => {
      cancelled = true;
    };
    // Re-read when the dashboard's limit changes (e.g. pulled from the cloud),
    // so the pill never lags behind the dashboard.
  }, [pairedChildren, ctx.dailyLimitMins]);

  const unpairChild = useCallback(
    async (child: PairedChildLink) => {
      const ok = await unpairChildFromParent(parentId, child.childId);
      if (!ok) return;
      if (activeChildId === child.childId) setSelectedChildId(null);
      await refreshPairing();
      notice('CHILD UNPAIRED', `${child.nickname} was removed from this guardian account.`, 'info');
    },
    [activeChildId, notice, parentId, refreshPairing],
  );

  // Pick up a pairing made on the child's phone (child scans this guardian's
  // QR) without reopening the app: on mount, every few seconds, and on resume.
  useEffect(() => {
    void Promise.resolve().then(refreshPairing);
    const timer = setInterval(() => void refreshPairing(), 5000);
    const appSub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refreshPairing();
    });
    return () => {
      clearInterval(timer);
      appSub.remove();
    };
  }, [refreshPairing]);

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
      {activeSection === 'dashboard' ? <MonitorSection ctx={ctx} onScanChildQr={() => openQrModal('scan')} /> : null}

      {/* Weekly & monthly summary */}
      {activeSection === 'summary' ? (
        <SummarySection
          ctx={ctx}
          onScanChildQr={() => openQrModal('scan')}
          onOpenSettings={() => props.onNavigate?.('settings')}
          onOpenQuests={() => {
            props.onNavigate?.('dashboard');
            // Tab-switch effect scrolls to the top first; scroll to the quest
            // board once the Dash has mounted (next frame, after layout).
            void Promise.resolve().then(() => setTimeout(() => scrollToQuests(), 350));
          }}
        />
      ) : null}

      {/* Custom reward rules */}
      {activeSection === 'reward' ? <RewardsSection ctx={ctx} /> : null}

      {/* Recent reward redemptions — what the child actually claimed */}

      {/* Expert research */}
      {activeSection === 'guides' ? <GuidesSection ctx={ctx} /> : null}

      {/* Settings */}
      {activeSection === 'settings' ? (
        editingLimitChild ? (
          <>
          <Pressable
            onPress={() => setEditingLimitChild(null)}
            accessibilityRole="button"
            style={{ marginBottom: theme.spacing.xs, alignSelf: 'flex-start', paddingVertical: 6 }}
          >
            <Text style={[hudLabelText, { color: theme.primary }]}>◂ BACK TO SETTINGS</Text>
          </Pressable>
          <PixelCard title="DAILY GAME LIMIT" badge="PER CHILD" badgeColor={theme.gold}>
            <DailyLimitControl
              dailyLimitMins={childLimits[editingLimitChild.childId] ?? 60}
              childId={editingLimitChild.childId}
              childEmail={editingLimitChild.email}
              childNickname={editingLimitChild.nickname}
              onChange={(mins, sync) => {
                // Refresh the pill on their PAIRED CHILDREN row immediately.
                setChildLimits((prev) => ({ ...prev, [editingLimitChild.childId]: mins }));
                // Keep the app-level limit (Child Mode timer) in step for the
                // primary child; other children own an isolated record.
                if (editingLimitChild.childId === activeChildId) {
                  ctx.setActiveDailyLimitMins(mins);
                  props.onDailyLimitChange?.(mins);
                }
                if (sync === 'local-only') {
                  notice(
                    'SAVED ON THIS PHONE ONLY',
                    `${editingLimitChild.nickname}'s phone could not be reached: they may not have signed in on their own phone yet, or you are offline. The ${mins} min limit will reach them once they sign in and you save it again.`,
                    'info',
                  );
                } else {
                  notice('LIMIT SAVED', `${editingLimitChild.nickname}'s daily game limit is now ${mins} min.`, 'success');
                }
                setEditingLimitChild(null);
              }}
            />
          </PixelCard>
          </>
        ) : showChangePinView ? (
          <>
          <Pressable
            onPress={() => {
              setCurrentPinInput('');
              setPinInput('');
              setShowChangePinView(false);
            }}
            accessibilityRole="button"
            style={{ marginBottom: theme.spacing.xs, alignSelf: 'flex-start', paddingVertical: 6 }}
          >
            <Text style={[hudLabelText, { color: theme.primary }]}>◂ BACK TO SETTINGS</Text>
          </Pressable>
          <PixelCard title="CHANGE GUARDIAN PIN" badge="SECURITY" badgeColor={theme.primary}>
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
          </>
        ) : (
          <>
          {lockChild ? (
            <PixelCard title="GAME LOCK" badge="ANDROID" badgeColor={theme.gold}>
              {pairedChildren.length > 1 ? (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.xs, marginBottom: theme.spacing.sm }}>
                  {pairedChildren.map((c) => {
                    const on = c.childId === lockChild.childId;
                    return (
                      <Pressable
                        key={c.childId}
                        onPress={() => setLockChildId(c.childId)}
                        accessibilityRole="button"
                        accessibilityLabel={`Edit game lock for ${c.nickname}`}
                        style={{
                          backgroundColor: on ? theme.primary : theme.slotSurface,
                          paddingHorizontal: 10,
                          paddingVertical: 6,
                          borderWidth: 1,
                          borderColor: on ? theme.primary : theme.outline,
                        }}
                      >
                        <Text style={[hudLabelText, { color: on ? readableInk(theme.primary) : theme.textSecondary, fontSize: 11 }]}>
                          {c.nickname}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              ) : null}
              <PlayHoursControl
                key={lockChild.childId}
                profileId={lockChild.email ? profileIdForEmail(lockChild.email) : lockChild.childId}
                childNickname={lockChild.nickname}
                onSaved={() => notice('GAME LOCK SAVED', `${lockChild.nickname}'s game lock rules are updated.`, 'success')}
              />
            </PixelCard>
          ) : null}
          <PixelCard title="GUARDIAN SETTINGS" badge="APP" badgeColor={theme.enchanted}>
            <PixelSlot>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <View style={{ flex: 1 }}>
                  <Text style={hudLabelText}>GUARDIAN PROFILE</Text>
                  {!editingParentName ? (
                    <Text style={bodyText}>{displayName(parentDisplayName)}</Text>
                  ) : null}
                </View>
                {!editingParentName ? (
                  <Pressable
                    onPress={() => {
                      setParentNameDraft(parentDisplayName);
                      setEditingParentName(true);
                    }}
                    accessibilityRole="button"
                    accessibilityLabel="Edit guardian name"
                    style={{
                      backgroundColor: theme.diamond,
                      paddingHorizontal: 10,
                      paddingVertical: 4,
                      borderWidth: 1,
                      borderColor: theme.diamondDeep,
                    }}
                  >
                    <Text style={[hudLabelText, { color: readableInk(theme.diamond), fontSize: 10 }]}>
                      EDIT
                    </Text>
                  </Pressable>
                ) : null}
              </View>
              {editingParentName ? (
                <View style={{ marginTop: theme.spacing.xs }}>
                  <TextInput
                    value={parentNameDraft}
                    onChangeText={setParentNameDraft}
                    placeholder="Enter guardian name"
                    placeholderTextColor={theme.textMuted}
                    autoCapitalize="words"
                    style={[bodyText, slotInputStyle(theme), { marginBottom: theme.spacing.xs }]}
                  />
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <View style={{ flex: 1 }}>
                      <HudButton
                        label="SAVE"
                        variant="verify"
                        onPress={() => void saveParentName()}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <HudButton
                        label="CANCEL"
                        variant="secondary"
                        onPress={() => setEditingParentName(false)}
                      />
                    </View>
                  </View>
                </View>
              ) : null}
            </PixelSlot>
            <PixelSlot>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={hudLabelText}>PAIRED CHILDREN ({pairedChildren.length})</Text>
                <Pressable
                  onPress={() => openQrModal('my_qr')}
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
                  <IconQrScan size={18} color={theme.primary} />
                </Pressable>
              </View>
              {pairedChildren.length === 0 ? (
                <Text style={[captionText, { color: theme.textMuted, marginTop: 4 }]}>
                  No children paired yet — tap the QR icon to scan your child&apos;s QR or show yours.
                </Text>
              ) : (
                pairedChildren.map((child) => {
                  const isActive = child.childId === activeChildId;
                  return (
                    <Pressable
                      key={child.childId}
                      onPress={() => {
                        // The App header owns the selection; update it too,
                        // or tapping here did nothing.
                        setSelectedChildId(child.childId);
                        props.onSelectChild?.(child.childId);
                      }}
                      accessibilityRole="button"
                      accessibilityLabel={`Select child ${child.nickname}`}
                      accessibilityState={{ selected: isActive }}
                      style={{
                        marginTop: 8,
                        padding: 10,
                        backgroundColor: theme.canvas,
                        borderWidth: isActive ? 2 : 1,
                        borderColor: isActive ? theme.diamond : theme.outline,
                      }}
                    >
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                        <Text style={[hudTitleText, { fontSize: theme.typography.body, color: theme.textPrimary, flex: 1, textTransform: 'none' }]} numberOfLines={1}>
                          {child.nickname}
                        </Text>
                        <View
                          style={{
                            // Green ACTIVE / neutral LINKED so both stay clearly
                            // distinct from the redstone UNPAIR button (the
                            // Pink theme's diamond and danger are near-twins).
                            backgroundColor: isActive ? theme.success : theme.slotSurface,
                            paddingHorizontal: 7,
                            paddingVertical: 2,
                            marginLeft: theme.spacing.xs,
                            borderWidth: 1,
                            borderColor: isActive ? theme.successEdge : theme.outline,
                          }}
                        >
                          <Text
                            style={[
                              hudLabelText,
                              {
                                color: isActive
                                  ? readableInk(theme.success)
                                  : theme.textSecondary,
                                fontSize: 10,
                              },
                            ]}
                          >
                            {isActive ? 'ACTIVE' : 'LINKED'}
                          </Text>
                        </View>
                      </View>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 }}>
                        <Text style={[captionText, { color: theme.textSecondary, flex: 1, marginRight: theme.spacing.xs }]}>
                          Lv {child.level} · {child.coins} coins · {child.streakDays}d streak
                        </Text>
                        {/* This child's daily game limit — tap to edit on its own sub-page. */}
                        <Pressable
                          onPress={(e) => {
                            e.stopPropagation?.();
                            setEditingLimitChild(child);
                          }}
                          accessibilityRole="button"
                          accessibilityLabel={`Edit daily game limit for ${child.nickname}`}
                          style={{
                            backgroundColor: theme.slotSurface,
                            paddingHorizontal: 8,
                            paddingVertical: 4,
                            borderWidth: 1,
                            borderColor: theme.outline,
                            marginLeft: theme.spacing.xs,
                          }}
                        >
                          <Text style={[hudLabelText, { color: theme.primary, fontSize: 10 }]}>
                            {childLimits[child.childId] ?? 60} MIN/DAY ▸
                          </Text>
                        </Pressable>
                        <Pressable
                          onPress={(e) => {
                            e.stopPropagation?.();
                            setConfirmingUnpair(child);
                          }}
                          accessibilityRole="button"
                          accessibilityLabel={`Unpair ${child.nickname}`}
                          style={{
                            backgroundColor: theme.danger,
                            paddingHorizontal: 10,
                            paddingVertical: 4,
                            borderWidth: 1,
                            borderColor: theme.dangerEdge,
                            marginLeft: theme.spacing.xs,
                          }}
                        >
                          <Text style={[hudLabelText, { color: readableInk(theme.danger), fontSize: 10 }]}>
                            UNPAIR
                          </Text>
                        </Pressable>
                      </View>
                    </Pressable>
                  );
                })
              )}
            </PixelSlot>
            <PixelSlot>
              <Text style={hudLabelText}>GUARDIAN PIN</Text>
              <Text style={[captionText, { color: theme.textMuted, marginTop: 2, marginBottom: theme.spacing.xs }]}>
                4-digit PIN required when entering Guardian Mode.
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
            {props.onResetDemo ? (
              <PixelButton label="Reset demo data" onPress={props.onResetDemo} color={theme.diamond} />
            ) : null}
            {onLogOut ? <PixelButton label={IS_DEMO_MODE ? 'Switch to child view' : props.onResetDemo ? 'Exit demo' : 'Log out'} onPress={onLogOut} color={IS_DEMO_MODE ? theme.primary : theme.danger} style={{ marginBottom: 0 }} /> : null}
          </PixelCard>
          </>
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
            paddingTop: theme.spacing.md + safe.top,
            paddingBottom: theme.spacing.md + safe.bottom,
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
                  {selectedQuest.status === 'verified' ? (
                    <Text style={[captionText, { color: theme.successText, marginTop: 4 }]}>
                      Done {formatQuestDate(getQuestDoneIso(selectedQuest))}
                    </Text>
                  ) : formatQuestDate(selectedQuest.created_at) ? (
                    <Text style={[captionText, { color: theme.textMuted, marginTop: 4 }]}>
                      {formatQuestDate(selectedQuest.created_at)}
                    </Text>
                  ) : null}
                </PixelSlot>

                <PixelSlot>
                  <Text style={[hudLabelText, { marginBottom: theme.spacing.xs }]}>CHILD SNAPSHOT</Text>
                  {splitProofUrls(selectedQuest.proof_image_url).length > 0 && !proofLoadError ? (
                    splitProofUrls(selectedQuest.proof_image_url).map((uri, i, all) => (
                      <View key={uri} style={{ marginBottom: i < all.length - 1 ? theme.spacing.sm : 0 }}>
                        {all.length > 1 ? (
                          <Text style={[captionText, { marginBottom: 2 }]}>PHOTO {i + 1} / {all.length}</Text>
                        ) : null}
                        <Image
                          source={{ uri }}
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
                      </View>
                    ))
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
            paddingTop: theme.spacing.md + safe.top,
            paddingBottom: theme.spacing.md + safe.bottom,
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
                          <Text style={[hudLabelText, { color: theme.goldText, marginBottom: 4 }]}>WHAT GUARDIANS CAN DO</Text>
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
      {/* Unpair confirmation — CONFIRM removes the pairing, CANCEL keeps it. */}
      <PixelConfirmModal
        visible={confirmingUnpair !== null}
        title="UNPAIR CHILD?"
        message={`Remove ${confirmingUnpair?.nickname ?? ''} from your paired children?`}
        confirmLabel="CONFIRM"
        cancelLabel="CANCEL"
        destructive
        onConfirm={() => {
          const target = confirmingUnpair;
          setConfirmingUnpair(null);
          if (target) void unpairChild(target);
        }}
        onCancel={() => setConfirmingUnpair(null)}
      />
      <QrPairingModal
        visible={qrVisible}
        role="parent"
        accountId={parentId}
        displayName={parentDisplayName}
        initialTab={qrInitialTab}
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


