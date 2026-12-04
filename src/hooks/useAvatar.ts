import { useCallback, useEffect, useState } from 'react';
import { AvatarConfig, defaultAvatarConfig } from '../constants/avatarSkins';
import { loadAppData, setAvatarGender, subscribeAppData } from '../services/storageService';

/**
 * Hero avatar state, derived from the persisted profile (coins, unlocked
 * and equipped skins) so purchases anywhere in the app keep the dashboard
 * HUD and settings screen in sync. Falls back to the school-uniform boy
 * until the first storage read resolves.
 */
export function useAvatar() {
  const [config, setConfig] = useState<AvatarConfig>(() => defaultAvatarConfig('boy'));

  // Initial read + follow every data write (coin spends, unlocks, equips).
  useEffect(() => {
    let mounted = true;
    const readProfile = () => {
      void loadAppData()
        .then((data) => {
          if (!mounted) return;
          setConfig({ variant: data.profile.avatar_gender, skinId: data.profile.equipped_outfit as AvatarConfig['skinId'] });
        })
        .catch(() => {});
    };
    readProfile();
    const unsubscribe = subscribeAppData(readProfile);
    return () => {
      mounted = false;
      unsubscribe();
    };
  }, []);

  /** Switch the hero gender; the equipped skin carries over. */
  const selectAvatar = useCallback((variant: 'boy' | 'girl') => {
    void setAvatarGender(variant);
  }, []);

  return { config, variant: config.variant, selectAvatar };
}
