import { useCallback, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  AvatarConfig,
  AvatarVariant,
  defaultAvatarConfig,
  sanitizeAvatarConfig,
} from '../components/avatarItems';

const AVATAR_KEY = 'mainquest_avatar_v2';
// Legacy key from the variant-only era — migrated once on first load.
const LEGACY_AVATAR_KEY = 'mainquest_avatar_v1';

async function loadAvatarConfig(): Promise<AvatarConfig> {
  try {
    const raw = await AsyncStorage.getItem(AVATAR_KEY);
    if (raw) {
      const config = sanitizeAvatarConfig(JSON.parse(raw));
      if (config) return config;
    }
    // Fall back to the old variant-only choice, then to defaults.
    const legacy = await AsyncStorage.getItem(LEGACY_AVATAR_KEY);
    if (legacy === 'male' || legacy === 'female') {
      return defaultAvatarConfig(legacy);
    }
  } catch {
    // corrupted value — fall through to default
  }
  return defaultAvatarConfig('male');
}

async function saveAvatarConfig(config: AvatarConfig): Promise<void> {
  try {
    await AsyncStorage.setItem(AVATAR_KEY, JSON.stringify(config));
  } catch {
    // storage unavailable — choice just won't persist
  }
}

/**
 * Full hero avatar dress-up config, persisted in AsyncStorage and shared
 * across the dashboard HUD and the Hero Profile settings screen. All-'none'
 * renders the untouched reference duo characters; any equipped item switches
 * to the layered renderer. `variant` is kept as a convenience accessor for
 * the base gender.
 */
export function useAvatar() {
  const [config, setConfig] = useState<AvatarConfig>(() => defaultAvatarConfig('male'));

  useEffect(() => {
    void loadAvatarConfig().then(setConfig);
  }, []);

  /** Commit a full config (Save in the customizer / base switch). */
  const selectAvatarConfig = useCallback((next: AvatarConfig) => {
    setConfig(next);
    void saveAvatarConfig(next);
  }, []);

  /** Switch the base gender, keeping the current outfit. */
  const selectAvatar = useCallback(
    (variant: AvatarVariant) => {
      setConfig((prev) => {
        const next: AvatarConfig = { ...prev, variant };
        void saveAvatarConfig(next);
        return next;
      });
    },
    [],
  );

  return { config, variant: config.variant, selectAvatar, selectAvatarConfig };
}
