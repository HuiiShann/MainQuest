/**
 * Avatar dress-up system driven by the sliced sprite-sheet PNGs in
 * assets/avatar/. The two base characters (boy/girl from the reference
 * sheet) are the initial avatars, wearing the school uniform from the
 * reference image (white shirt + tie/bow, navy bottoms); items layer on
 * top in draw order base → shoes → bottom → top → face → head.
 *
 * Anchor offsets and per-category item scales were calibrated by
 * compositing test overlays: each item is horizontally centered on the
 * base's face center-x, vertically placed at its category's anchor line
 * (in base-sprite pixel coordinates) and drawn at the category's scale —
 * separately per base body so both chibi proportions fit.
 */
import React from 'react';
import { Image, ImageRequireSource, ImageStyle, Platform, View } from 'react-native';

export type AvatarVariant = 'male' | 'female';
export type AvatarCategory = 'head' | 'face' | 'top' | 'bottom' | 'shoes';

// Base sprites: 177x253 (male), 170x233 (female), sliced from the school-uniform sheet.
export const BASE_SPRITES: Record<AvatarVariant, { src: ImageRequireSource; w: number; h: number; faceCx: number }> = {
  male: { src: require('../../assets/avatar/base/base_male.png'), w: 177, h: 253, faceCx: 89 },
  female: { src: require('../../assets/avatar/base/base_female.png'), w: 170, h: 233, faceCx: 84 },
};

// Default look: the school-uniform characters, rendered as-is (no
// layering) when every category is 'none' — the exact characters the user drew.
export const DEFAULT_SPRITES: Record<AvatarVariant, { src: ImageRequireSource; w: number; h: number }> = {
  male: { src: require('../../assets/avatar/defaults/default_male.png'), w: 177, h: 253 },
  female: { src: require('../../assets/avatar/defaults/default_female.png'), w: 170, h: 233 },
};

/**
 * Vertical anchor line per category (top of the item image), in base-sprite
 * pixel coordinates — calibrated separately per base body so items sit
 * correctly on both the boy and the girl proportions.
 */
export const CATEGORY_ANCHOR_Y: Record<AvatarVariant, Record<AvatarCategory, number>> = {
  male: { head: 0, face: 98, top: 160, bottom: 205, shoes: 234 },
  female: { head: 0, face: 100, top: 146, bottom: 182, shoes: 202 },
};

/**
 * Per-category item scale relative to the raw item sprite size. The item
 * sprites were drawn for the older, taller bases; the new school-uniform
 * bases are chibi-proportioned (bigger head, shorter body), so clothing
 * and shoes are drawn scaled down to fit.
 */
export const CATEGORY_ITEM_SCALE: Record<AvatarCategory, number> = {
  head: 1,
  face: 0.8,
  top: 0.62,
  bottom: 0.5,
  shoes: 0.5,
};

export interface AvatarItem {
  id: string;
  label: string;
  category: AvatarCategory;
  src: ImageRequireSource;
  w: number;
  h: number;
}

// Static require calls — Metro resolves these at bundle time.
const ITEM_SPRITES = {
  cap: require('../../assets/avatar/items/cap.png'),
  beret: require('../../assets/avatar/items/beret.png'),
  beanie_cat: require('../../assets/avatar/items/beanie_cat.png'),
  hat_bunny: require('../../assets/avatar/items/hat_bunny.png'),
  beanie_blue: require('../../assets/avatar/items/beanie_blue.png'),
  halo: require('../../assets/avatar/items/halo.png'),
  crown: require('../../assets/avatar/items/crown.png'),
  leaf: require('../../assets/avatar/items/leaf.png'),
  headphones: require('../../assets/avatar/items/headphones.png'),
  bow_black: require('../../assets/avatar/items/bow_black.png'),
  bow_pink: require('../../assets/avatar/items/bow_pink.png'),
  bow_blue: require('../../assets/avatar/items/bow_blue.png'),
  headband_maid: require('../../assets/avatar/items/headband_maid.png'),
  catears_black: require('../../assets/avatar/items/catears_black.png'),
  catears_white: require('../../assets/avatar/items/catears_white.png'),
  headband_maid2: require('../../assets/avatar/items/headband_maid2.png'),
  witch_hat: require('../../assets/avatar/items/witch_hat.png'),
  glasses_round: require('../../assets/avatar/items/glasses_round.png'),
  glasses_square: require('../../assets/avatar/items/glasses_square.png'),
  sunglasses: require('../../assets/avatar/items/sunglasses.png'),
  glasses_heart: require('../../assets/avatar/items/glasses_heart.png'),
  goggles: require('../../assets/avatar/items/goggles.png'),
  magnifier: require('../../assets/avatar/items/magnifier.png'),
  stars: require('../../assets/avatar/items/stars.png'),
  bandage: require('../../assets/avatar/items/bandage.png'),
  bandage2: require('../../assets/avatar/items/bandage2.png'),
  hoodie_black: require('../../assets/avatar/items/hoodie_black.png'),
  sailor_white: require('../../assets/avatar/items/sailor_white.png'),
  blazer: require('../../assets/avatar/items/blazer.png'),
  shirt_tie: require('../../assets/avatar/items/shirt_tie.png'),
  hoodie_stain: require('../../assets/avatar/items/hoodie_stain.png'),
  cardigan: require('../../assets/avatar/items/cardigan.png'),
  jacket_stripes: require('../../assets/avatar/items/jacket_stripes.png'),
  hoodie_star: require('../../assets/avatar/items/hoodie_star.png'),
  varsity: require('../../assets/avatar/items/varsity.png'),
  jacket_bw: require('../../assets/avatar/items/jacket_bw.png'),
  hoodie_pink: require('../../assets/avatar/items/hoodie_pink.png'),
  sweater_bear: require('../../assets/avatar/items/sweater_bear.png'),
  sweater_skull: require('../../assets/avatar/items/sweater_skull.png'),
  jacket_green: require('../../assets/avatar/items/jacket_green.png'),
  vest: require('../../assets/avatar/items/vest.png'),
  blouse_bow: require('../../assets/avatar/items/blouse_bow.png'),
  hoodie_splatter: require('../../assets/avatar/items/hoodie_splatter.png'),
  hoodie_blue: require('../../assets/avatar/items/hoodie_blue.png'),
  sailor_blue: require('../../assets/avatar/items/sailor_blue.png'),
  pants_black: require('../../assets/avatar/items/pants_black.png'),
  pants_cargo: require('../../assets/avatar/items/pants_cargo.png'),
  jeans_light: require('../../assets/avatar/items/jeans_light.png'),
  skirt_plaid: require('../../assets/avatar/items/skirt_plaid.png'),
  pants_belt: require('../../assets/avatar/items/pants_belt.png'),
  dress_white: require('../../assets/avatar/items/dress_white.png'),
  pants_dark: require('../../assets/avatar/items/pants_dark.png'),
  pants_white: require('../../assets/avatar/items/pants_white.png'),
  pants_stripe_purple: require('../../assets/avatar/items/pants_stripe_purple.png'),
  pants_stripe_gray: require('../../assets/avatar/items/pants_stripe_gray.png'),
  shorts_dark: require('../../assets/avatar/items/shorts_dark.png'),
  shoes_black: require('../../assets/avatar/items/shoes_black.png'),
  shoes_white: require('../../assets/avatar/items/shoes_white.png'),
  shoes_gray: require('../../assets/avatar/items/shoes_gray.png'),
  shoes_boots: require('../../assets/avatar/items/shoes_boots.png'),
  shoes_purple: require('../../assets/avatar/items/shoes_purple.png'),
  shoes_brown: require('../../assets/avatar/items/shoes_brown.png'),
  shoes_gray_dark: require('../../assets/avatar/items/shoes_gray_dark.png'),
  shoes_black_round: require('../../assets/avatar/items/shoes_black_round.png'),
  shoes_laced: require('../../assets/avatar/items/shoes_laced.png'),
  shoes_mary: require('../../assets/avatar/items/shoes_mary.png'),
  shoes_white_small: require('../../assets/avatar/items/shoes_white_small.png'),
  jacket_brown: require('../../assets/avatar/items/jacket_brown.png'),
} as const;

type ItemSpriteId = keyof typeof ITEM_SPRITES;

// Sprite dimensions (from the slice manifest).
const DIMS: Record<ItemSpriteId, [number, number]> = {
  cap: [119, 85], beret: [122, 78], beanie_cat: [122, 90], hat_bunny: [139, 131],
  beanie_blue: [108, 89], halo: [74, 48], crown: [76, 66], leaf: [79, 57],
  headphones: [105, 93], bow_black: [99, 81], bow_pink: [97, 66], bow_blue: [101, 71],
  headband_maid: [136, 79], catears_black: [101, 79], catears_white: [112, 74],
  headband_maid2: [129, 78], witch_hat: [137, 117],
  glasses_round: [135, 56], glasses_square: [119, 45], sunglasses: [116, 38],
  glasses_heart: [99, 46], goggles: [113, 55], magnifier: [60, 70],
  stars: [59, 60], bandage: [60, 60], bandage2: [60, 49],
  hoodie_black: [145, 119], sailor_white: [141, 114], blazer: [141, 116],
  shirt_tie: [135, 115], hoodie_stain: [131, 115], cardigan: [134, 115],
  jacket_stripes: [142, 116], hoodie_star: [137, 119], varsity: [142, 115],
  jacket_bw: [130, 115], hoodie_pink: [151, 114], sweater_bear: [145, 114],
  sweater_skull: [137, 112], jacket_green: [141, 116], vest: [127, 113],
  blouse_bow: [127, 112], hoodie_splatter: [146, 124], hoodie_blue: [139, 114],
  sailor_blue: [139, 105], jacket_brown: [127, 109],
  pants_black: [116, 143], pants_cargo: [114, 142], jeans_light: [111, 142],
  skirt_plaid: [125, 105], pants_belt: [113, 137], dress_white: [115, 104],
  pants_dark: [114, 144], pants_white: [113, 151], pants_stripe_purple: [111, 147],
  pants_stripe_gray: [90, 151], shorts_dark: [88, 99],
  shoes_black: [121, 69], shoes_white: [117, 69], shoes_gray: [109, 73],
  shoes_boots: [106, 72], shoes_purple: [106, 68], shoes_brown: [106, 70],
  shoes_gray_dark: [62, 71], shoes_black_round: [60, 71], shoes_laced: [102, 64],
  shoes_mary: [93, 64], shoes_white_small: [106, 69],
};

function item(category: AvatarCategory, id: ItemSpriteId, label: string): AvatarItem {
  const [w, h] = DIMS[id];
  return { id, label, category, src: ITEM_SPRITES[id], w, h };
}

// Head — hats, ears, headbands, bows.
const HEAD_ITEMS: AvatarItem[] = [
  item('head', 'cap', 'Cap'),
  item('head', 'beret', 'Beret'),
  item('head', 'beanie_cat', 'Cat Beanie'),
  item('head', 'hat_bunny', 'Bunny Hat'),
  item('head', 'beanie_blue', 'Blue Beanie'),
  item('head', 'halo', 'Halo'),
  item('head', 'crown', 'Crown'),
  item('head', 'leaf', 'Leaf Sprout'),
  item('head', 'headphones', 'Headphones'),
  item('head', 'bow_black', 'Black Bow'),
  item('head', 'bow_pink', 'Pink Bow'),
  item('head', 'bow_blue', 'Blue Bow'),
  item('head', 'headband_maid', 'Maid Band'),
  item('head', 'catears_black', 'Cat Ears'),
  item('head', 'catears_white', 'Cat Ears W'),
  item('head', 'headband_maid2', 'Frilly Band'),
  item('head', 'witch_hat', 'Witch Hat'),
];

// Face — glasses, goggles, stickers.
const FACE_ITEMS: AvatarItem[] = [
  item('face', 'glasses_round', 'Round Glasses'),
  item('face', 'glasses_square', 'Square Glasses'),
  item('face', 'sunglasses', 'Sunglasses'),
  item('face', 'glasses_heart', 'Heart Glasses'),
  item('face', 'goggles', 'Goggles'),
  item('face', 'magnifier', 'Monocle'),
  item('face', 'stars', 'Star Stickers'),
  item('face', 'bandage', 'Bandage'),
  item('face', 'bandage2', 'Bandage 2'),
];

// Tops — hoodies, jackets, sweaters.
const TOP_ITEMS: AvatarItem[] = [
  item('top', 'hoodie_black', 'Black Hoodie'),
  item('top', 'sailor_white', 'Sailor Top'),
  item('top', 'blazer', 'Blazer'),
  item('top', 'shirt_tie', 'Shirt & Tie'),
  item('top', 'hoodie_stain', 'Stain Hoodie'),
  item('top', 'cardigan', 'Cardigan'),
  item('top', 'jacket_stripes', 'Stripe Jacket'),
  item('top', 'hoodie_star', 'Star Hoodie'),
  item('top', 'varsity', 'Varsity'),
  item('top', 'hoodie_pink', 'Pink Hoodie'),
  item('top', 'sweater_bear', 'Bear Sweater'),
  item('top', 'sweater_skull', 'Ghost Sweater'),
  item('top', 'jacket_green', 'Green Jacket'),
  item('top', 'vest', 'Vest'),
  item('top', 'blouse_bow', 'Blouse'),
  item('top', 'hoodie_splatter', 'Splatter Hoodie'),
  item('top', 'hoodie_blue', 'Blue Hoodie'),
  item('top', 'sailor_blue', 'Sailor Blue'),
  item('top', 'jacket_brown', 'Field Jacket'),
  item('top', 'jacket_bw', 'Zip Jacket'),
];

// Bottoms — pants, skirts, shorts.
const BOTTOM_ITEMS: AvatarItem[] = [
  item('bottom', 'pants_black', 'Black Pants'),
  item('bottom', 'pants_cargo', 'Cargo Pants'),
  item('bottom', 'jeans_light', 'Lt Jeans'),
  item('bottom', 'skirt_plaid', 'Plaid Skirt'),
  item('bottom', 'pants_belt', 'Belt Pants'),
  item('bottom', 'dress_white', 'White Skirt'),
  item('bottom', 'pants_dark', 'Dark Pants'),
  item('bottom', 'pants_white', 'White Pants'),
  item('bottom', 'pants_stripe_purple', 'Purple Pants'),
  item('bottom', 'pants_stripe_gray', 'Gray Pants'),
  item('bottom', 'shorts_dark', 'Shorts'),
];

// Shoes — sneakers, boots, mary janes.
const SHOES_ITEMS: AvatarItem[] = [
  item('shoes', 'shoes_black', 'Black Sneakers'),
  item('shoes', 'shoes_white', 'White Sneakers'),
  item('shoes', 'shoes_gray', 'Gray Sneakers'),
  item('shoes', 'shoes_boots', 'Boots'),
  item('shoes', 'shoes_purple', 'Purple Sneakers'),
  item('shoes', 'shoes_brown', 'Brown Sneakers'),
  item('shoes', 'shoes_gray_dark', 'High Tops'),
  item('shoes', 'shoes_black_round', 'Round Shoes'),
  item('shoes', 'shoes_laced', 'Laced Sneakers'),
  item('shoes', 'shoes_mary', 'Mary Janes'),
  item('shoes', 'shoes_white_small', 'White Shoes'),
];

/** Category tabs shown in the customizer (order matters). */
export const AVATAR_CATEGORIES: { id: AvatarCategory; label: string; cn: string }[] = [
  { id: 'head', label: 'Head', cn: '头饰' },
  { id: 'face', label: 'Face', cn: '脸饰' },
  { id: 'top', label: 'Top', cn: '衣服' },
  { id: 'bottom', label: 'Bottom', cn: '裤子' },
  { id: 'shoes', label: 'Shoes', cn: '鞋子' },
];

export const AVATAR_ITEMS: Record<AvatarCategory, AvatarItem[]> = {
  head: HEAD_ITEMS,
  face: FACE_ITEMS,
  top: TOP_ITEMS,
  bottom: BOTTOM_ITEMS,
  shoes: SHOES_ITEMS,
};

/** Draw order for equipped layers (back to front). */
export const LAYER_ORDER: AvatarCategory[] = ['shoes', 'bottom', 'top', 'face', 'head'];

export interface AvatarConfig {
  variant: AvatarVariant;
  head: string;
  face: string;
  top: string;
  bottom: string;
  shoes: string;
}

/**
 * The two characters exactly as they appear in the reference duo image:
 * all 'none' renders the complete original sprite (black hoodie, cargo
 * pants / pleated skirt, sneakers, sprout) with no layering.
 */
export const DEFAULT_AVATAR_CONFIG: Record<AvatarVariant, AvatarConfig> = {
  male: { variant: 'male', head: 'none', face: 'none', top: 'none', bottom: 'none', shoes: 'none' },
  female: { variant: 'female', head: 'none', face: 'none', top: 'none', bottom: 'none', shoes: 'none' },
};

/** True when the config renders the untouched duo-image character. */
export function isDefaultLook(config: AvatarConfig): boolean {
  return (
    config.head === 'none' && config.face === 'none' && config.top === 'none' &&
    config.bottom === 'none' && config.shoes === 'none'
  );
}

export function defaultAvatarConfig(variant: AvatarVariant): AvatarConfig {
  return { ...DEFAULT_AVATAR_CONFIG[variant] };
}

export function findAvatarItem(category: AvatarCategory, id: string): AvatarItem | null {
  return AVATAR_ITEMS[category].find((entry) => entry.id === id) ?? null;
}

/** Drops unknown item ids (e.g. from an older catalog) to 'none'. */
export function sanitizeAvatarConfig(raw: unknown): AvatarConfig | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (r.variant !== 'male' && r.variant !== 'female') return null;
  const check = (cat: AvatarCategory, value: unknown): string => {
    if (value === 'none') return 'none';
    return typeof value === 'string' && findAvatarItem(cat, value) ? value : 'none';
  };
  return {
    variant: r.variant,
    head: check('head', r.head),
    face: check('face', r.face),
    top: check('top', r.top),
    bottom: check('bottom', r.bottom),
    shoes: check('shoes', r.shoes),
  };
}

/** Crisp pixel scaling on web; ignored harmlessly on native. */
export const pixelatedStyle: ImageStyle | null =
  Platform.OS === 'web' ? ({ imageRendering: 'pixelated' } as unknown as ImageStyle) : null;

export interface AvatarLayer {
  src: ImageRequireSource;
  /** Position within the base sprite's pixel coordinate space. */
  left: number;
  top: number;
  w: number;
  h: number;
}

/** All layers (base first, then equipped items back → front) with positions. */
export function avatarLayers(config: AvatarConfig): { base: typeof BASE_SPRITES.male; layers: AvatarLayer[] } {
  const base = BASE_SPRITES[config.variant];
  const anchors = CATEGORY_ANCHOR_Y[config.variant];
  const layers: AvatarLayer[] = [];
  for (const category of LAYER_ORDER) {
    const id = config[category];
    if (id === 'none') continue;
    const entry = findAvatarItem(category, id);
    if (!entry) continue;
    const scale = CATEGORY_ITEM_SCALE[category];
    const w = Math.round(entry.w * scale);
    const h = Math.round(entry.h * scale);
    layers.push({
      src: entry.src,
      left: base.faceCx - Math.round(w / 2),
      top: anchors[category],
      w,
      h,
    });
  }
  return { base, layers };
}

/** Renders the avatar at `height`: the untouched duo sprite for the default
 *  look, otherwise the layered base + equipped items. */
export function AvatarSprite({ config, height, style }: { config: AvatarConfig; height: number; style?: ImageStyle }) {
  if (isDefaultLook(config)) {
    const sprite = DEFAULT_SPRITES[config.variant];
    const scale = height / sprite.h;
    return (
      <Image
        source={sprite.src}
        style={{ width: sprite.w * scale, height, ...pixelatedStyle, ...style }}
        accessibilityLabel="Avatar"
      />
    );
  }
  const { base, layers } = avatarLayers(config);
  const scale = height / base.h;
  return (
    <View style={[{ width: base.w * scale, height: base.h * scale }, style]}>
      <Image
        source={base.src}
        style={{ width: base.w * scale, height: base.h * scale, ...pixelatedStyle }}
      />
      {layers.map((layer, i) => (
        <Image
          key={i}
          source={layer.src}
          style={{
            position: 'absolute',
            left: layer.left * scale,
            top: layer.top * scale,
            width: layer.w * scale,
            height: layer.h * scale,
            ...pixelatedStyle,
          }}
        />
      ))}
    </View>
  );
}
