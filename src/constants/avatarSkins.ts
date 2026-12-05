/**
 * Avatar skin catalog — the full-body pre-rendered outfit system.
 *
 * Every skin is a single 512x512 transparent PNG per gender in
 * assets/avatars/ (processed by scripts/processAvatars.mjs: background
 * removed, trimmed, uniform baseline). `default` (school uniform) is free
 * and equipped from the start; the 8 themed skins are coin-locked and must
 * be unlocked once, then equipped freely.
 */
import { ImageRequireSource } from 'react-native';

export type AvatarGender = 'boy' | 'girl';
/** Legacy-compatible alias used by StudentAvatar and screens. */
export type AvatarVariant = AvatarGender;
export type SkinId = 'default' | 'hero' | 'ninja' | 'knight' | 'wizard' | 'pirate' | 'astronaut' | 'cyber' | 'legend';

export interface AvatarSkin {
  id: SkinId;
  name: string;
  price: number;
  /** Legendary tier gets the gold/enchanted border treatment in the shop. */
  legendary?: boolean;
  sources: Record<AvatarGender, ImageRequireSource>;
}

// Static requires — Metro resolves these at bundle time.
const skin = (boy: ImageRequireSource, girl: ImageRequireSource) => ({ boy, girl });

export const AVATAR_SKINS: AvatarSkin[] = [
  {
    id: 'default',
    name: 'School Uniform',
    price: 0,
    sources: skin(
      require('../../assets/avatars/boy_default.png'),
      require('../../assets/avatars/girl_default.png'),
    ),
  },
  {
    id: 'hero',
    name: 'Novice Hero',
    price: 100,
    sources: skin(
      require('../../assets/avatars/boy_hero.png'),
      require('../../assets/avatars/girl_hero.png'),
    ),
  },
  {
    id: 'ninja',
    name: 'Shadow Ninja',
    price: 200,
    sources: skin(
      require('../../assets/avatars/boy_ninja.png'),
      require('../../assets/avatars/girl_ninja.png'),
    ),
  },
  {
    id: 'knight',
    name: 'Pixel Knight',
    price: 300,
    sources: skin(
      require('../../assets/avatars/boy_knight.png'),
      require('../../assets/avatars/girl_knight.png'),
    ),
  },
  {
    id: 'wizard',
    name: 'Arcane Wizard',
    price: 400,
    sources: skin(
      require('../../assets/avatars/boy_wizard.png'),
      require('../../assets/avatars/girl_wizard.png'),
    ),
  },
  {
    id: 'pirate',
    name: 'Sky Pirate Captain',
    price: 500,
    sources: skin(
      require('../../assets/avatars/boy_pirate.png'),
      require('../../assets/avatars/girl_pirate.png'),
    ),
  },
  {
    id: 'astronaut',
    name: 'Space Explorer',
    price: 600,
    sources: skin(
      require('../../assets/avatars/boy_astronaut.png'),
      require('../../assets/avatars/girl_astronaut.png'),
    ),
  },
  {
    id: 'cyber',
    name: 'Cyber Mecha Pilot',
    price: 700,
    sources: skin(
      require('../../assets/avatars/boy_cyber.png'),
      require('../../assets/avatars/girl_cyber.png'),
    ),
  },
  {
    id: 'legend',
    name: 'Celestial Champion',
    price: 800,
    legendary: true,
    sources: skin(
      require('../../assets/avatars/boy_legend.png'),
      require('../../assets/avatars/girl_legend.png'),
    ),
  },
];

export const DEFAULT_SKIN_ID: SkinId = 'default';
export const DEFAULT_UNLOCKED_SKINS: SkinId[] = ['default'];

// ---------------- Avatar state (equipped skins + ownership) ----------------

export interface AvatarConfig {
  variant: AvatarGender;
  /** Equipped skin id (validated against the catalog + ownership). */
  skinId: SkinId;
}

export const DEFAULT_AVATAR_CONFIG: Record<AvatarGender, AvatarConfig> = {
  boy: { variant: 'boy', skinId: DEFAULT_SKIN_ID },
  girl: { variant: 'girl', skinId: DEFAULT_SKIN_ID },
};

export function defaultAvatarConfig(variant: AvatarGender): AvatarConfig {
  return { ...DEFAULT_AVATAR_CONFIG[variant] };
}

export interface AvatarOwnership {
  /** Equipped skin per gender. */
  configs: Record<AvatarGender, AvatarConfig>;
  /** Skins unlocked with coins (shared across genders). */
  unlockedSkins: SkinId[];
}

export const DEFAULT_OWNERSHIP: AvatarOwnership = {
  configs: { boy: DEFAULT_AVATAR_CONFIG.boy, girl: DEFAULT_AVATAR_CONFIG.girl },
  unlockedSkins: DEFAULT_UNLOCKED_SKINS,
};

const SKIN_BY_ID = new Map(AVATAR_SKINS.map((s) => [s.id, s]));

export function findSkin(id: string): AvatarSkin | null {
  return SKIN_BY_ID.get(id as SkinId) ?? null;
}

/** Skin image for a gender; unknown ids fall back to the school uniform. */
export function skinSource(id: string, gender: AvatarGender): ImageRequireSource {
  const s = findSkin(id);
  return (s ?? AVATAR_SKINS[0]).sources[gender];
}

/** Drops unknown ids; always keeps the free default unlockable. */
export function sanitizeUnlockedSkins(raw: unknown): SkinId[] {
  const out: SkinId[] = ['default'];
  if (Array.isArray(raw)) {
    for (const id of raw) {
      if (typeof id === 'string' && findSkin(id) && !out.includes(id as SkinId)) {
        out.push(id as SkinId);
      }
    }
  }
  return out;
}

/** Valid equipped id or 'default'. */
export function sanitizeEquippedSkin(raw: unknown, unlocked: SkinId[]): SkinId {
  if (typeof raw === 'string' && unlocked.includes(raw as SkinId)) return raw as SkinId;
  return DEFAULT_SKIN_ID;
}

/**
 * Validates an unknown persisted payload into an AvatarConfig. Accepts the
 * new shape ({variant, skinId}) and migrates the legacy dress-up shape
 * ({variant, head/face/top/bottom/shoes} with 'male'/'female') to the
 * school-uniform skin.
 */
export function sanitizeAvatarConfig(raw: unknown): AvatarConfig | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (r.variant !== 'boy' && r.variant !== 'girl' && r.variant !== 'male' && r.variant !== 'female') {
    return null;
  }
  const variant: AvatarGender = r.variant === 'male' ? 'boy' : r.variant === 'female' ? 'girl' : r.variant;
  const skinId = typeof r.skinId === 'string' ? (r.skinId as SkinId) : DEFAULT_SKIN_ID;
  // Unknown skins fall back to default; ownership is enforced by the
  // store layer, this only guards against corrupted values.
  return { variant, skinId };
}
