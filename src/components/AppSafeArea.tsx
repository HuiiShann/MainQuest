import React from 'react';
import { Platform, SafeAreaView as RNSafeAreaView, StatusBar as RNStatusBar, StyleProp, View, ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/**
 * System-bar insets for Android edge-to-edge (status bar on top, gesture/nav bar
 * at the bottom). iOS is handled by RN's own SafeAreaView, so this returns 0 there.
 * Works inside Modals too: the insets come from the root provider.
 */
export function useSafeInsets(): { top: number; bottom: number } {
  const insets = useSafeAreaInsets();
  if (Platform.OS !== 'android') return { top: 0, bottom: 0 };
  // Some Android builds report a 0 top inset before the first layout pass; fall back to the
  // system status-bar height so content is never drawn underneath it.
  return { top: Math.max(insets.top, RNStatusBar.currentHeight ?? 0), bottom: insets.bottom };
}

/** Drop-in SafeAreaView that also pads for the Android status bar and navigation bar. */
export function SafeAreaView({ style, children }: { style?: StyleProp<ViewStyle>; children: React.ReactNode }) {
  const safe = useSafeInsets();
  if (Platform.OS !== 'android') return <RNSafeAreaView style={style}>{children}</RNSafeAreaView>;
  return <View style={[style, { paddingTop: safe.top, paddingBottom: safe.bottom }]}>{children}</View>;
}
