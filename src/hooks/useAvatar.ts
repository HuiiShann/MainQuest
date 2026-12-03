import { useCallback, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AvatarVariant } from '../components/StudentAvatar';

const AVATAR_KEY = 'mainquest_avatar_v1';

function isAvatarVariant(value: unknown): value is AvatarVariant {
  return value === 'male' || value === 'female';
}

async function loadAvatar(): Promise<AvatarVariant> {
  try {
    const value = await AsyncStorage.getItem(AVATAR_KEY);
    if (isAvatarVariant(value)) return value;
  } catch {
    // corrupted value — fall through to default
  }
  return 'male';
}

async function saveAvatar(variant: AvatarVariant): Promise<void> {
  try {
    await AsyncStorage.setItem(AVATAR_KEY, variant);
  } catch {
    // storage unavailable — choice just won't persist
  }
}

/**
 * Hero avatar choice ('male' | 'female'), persisted in AsyncStorage and
 * shared across the dashboard HUD and the Hero Profile settings screen.
 */
export function useAvatar() {
  const [avatar, setAvatar] = useState<AvatarVariant>('male');

  useEffect(() => {
    void loadAvatar().then(setAvatar);
  }, []);

  const selectAvatar = useCallback((variant: AvatarVariant) => {
    setAvatar(variant);
    void saveAvatar(variant);
  }, []);

  return { avatar, selectAvatar };
}
