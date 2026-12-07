/**
 * BattleSprite — animated battle character built from the 2x4 battle sprite
 * sheets sliced by `scripts/sliceBattleSprites.py`:
 *   Row 0 = `breath` idle loop (plays continuously while waiting)
 *   Row 1 = `attack` one-shot (plays frames 0->3 once, then returns to idle)
 *
 * All 8 frames are pre-mounted at zero opacity except the active frame (with
 * `fadeDuration={0}`) so switching frames or states never flickers. Frames are
 * bottom-foot-aligned in uniform boxes, so nothing jitters between states.
 */

import React, { useEffect, useRef, useState } from 'react';
import { Image, View } from 'react-native';
import { SkinId } from '../../constants/avatarSkins';
import { OUTFIT_BATTLE_FRAMES, OUTFIT_BATTLE_SCENES } from '../../constants/outfitSprites.generated';

export { OUTFIT_BATTLE_SCENES };

const MALE_FRAMES = {
  breath: [
    require('../../../assets/sprites/battle/male/breath_0.png'),
    require('../../../assets/sprites/battle/male/breath_1.png'),
    require('../../../assets/sprites/battle/male/breath_2.png'),
    require('../../../assets/sprites/battle/male/breath_3.png'),
  ],
  attack: [
    require('../../../assets/sprites/battle/male/attack_0.png'),
    require('../../../assets/sprites/battle/male/attack_1.png'),
    require('../../../assets/sprites/battle/male/attack_2.png'),
    require('../../../assets/sprites/battle/male/attack_3.png'),
  ],
} as const;

const WIZARD_FRAMES = {
  breath: [
    require('../../../assets/sprites/battle/wizard/breath_0.png'),
    require('../../../assets/sprites/battle/wizard/breath_1.png'),
    require('../../../assets/sprites/battle/wizard/breath_2.png'),
    require('../../../assets/sprites/battle/wizard/breath_3.png'),
  ],
  attack: [
    require('../../../assets/sprites/battle/wizard/attack_0.png'),
    require('../../../assets/sprites/battle/wizard/attack_1.png'),
    require('../../../assets/sprites/battle/wizard/attack_2.png'),
    require('../../../assets/sprites/battle/wizard/attack_3.png'),
  ],
} as const;

/** True when this outfit has its own battle sheet + win/lose scenes. */
export function hasOutfitBattle(skinId: SkinId | undefined, variant: 'male' | 'female'): boolean {
  return Boolean(skinId && OUTFIT_BATTLE_FRAMES[`${skinId}:${variant}`]);
}

export type BattleCharacter = 'male' | 'wizard';
type BattleAnim = 'breath' | 'attack';

const BREATH_FRAME_MS = 220; // smooth, natural idle cadence
const ATTACK_FRAME_MS = 130; // snappy one-shot

export function BattleSprite({
  character,
  attackTrigger,
  size = 80,
  skinId,
  variant = 'male',
}: {
  character: BattleCharacter;
  /** Equipped outfit; uses its own battle sheet when one exists. */
  skinId?: SkinId;
  /** Which gender's outfit sheet to use (only for character 'male'). */
  variant?: 'male' | 'female';
  /** Increment this number to play the attack animation once. */
  attackTrigger: number;
  size?: number;
}) {
  const outfitKey = character === 'male' && skinId ? `${skinId}:${variant}` : '';
  const outfitFrames = outfitKey ? OUTFIT_BATTLE_FRAMES[outfitKey] : undefined;
  const frames = outfitFrames ?? (character === 'male' ? MALE_FRAMES : WIZARD_FRAMES);
  const frameSet = outfitFrames ? outfitKey : character;
  const [anim, setAnim] = useState<BattleAnim>('breath');
  const [frame, setFrame] = useState(0);
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Idle breathing loop (Row 0), runs whenever no attack is active.
  useEffect(() => {
    if (anim !== 'breath') return;
    const id = setInterval(() => {
      setFrame((f) => (f + 1) % 4);
    }, BREATH_FRAME_MS);
    return () => clearInterval(id);
  }, [anim]);

  // One-shot attack (Row 1): bumped by `attackTrigger`, plays 0->3 once then
  // cleanly falls back to the breathing loop. Rapid re-triggers restart the
  // sequence instead of stacking, so it can never get stuck. All state updates
  // happen inside timer callbacks (never synchronously in the effect body).
  useEffect(() => {
    if (attackTrigger <= 0) return;
    let i = 0;
    let id: ReturnType<typeof setTimeout> | null = null;
    const step = () => {
      if (!mountedRef.current) return;
      if (i >= 4) {
        setAnim('breath');
        setFrame(0);
      } else {
        setAnim('attack');
        setFrame(i);
        i += 1;
        id = setTimeout(step, ATTACK_FRAME_MS);
      }
    };
    id = setTimeout(step, 0);
    return () => {
      if (id) clearTimeout(id);
    };
  }, [attackTrigger]);

  return (
    <View
      pointerEvents="none"
      style={{ width: size, height: size, alignItems: 'center', justifyContent: 'flex-end' }}
    >
      <View
        style={{
          position: 'absolute',
          bottom: Math.max(1, Math.round(size * 0.02)),
          width: Math.round(size * 0.56),
          height: Math.max(6, Math.round(size * 0.12)),
          borderRadius: Math.round(size * 0.27),
          backgroundColor: 'rgba(20,12,6,0.32)',
        }}
      />
      {(['breath', 'attack'] as const).map((row) =>
        frames[row].map((src, idx) => {
          const active = anim === row && idx === frame;
          return (
            <Image
              key={`${frameSet}-${row}-${idx}`}
              source={src}
              resizeMode="contain"
              fadeDuration={0}
              style={{
                position: 'absolute',
                bottom: 0,
                left: 0,
                width: size,
                height: size,
                opacity: active ? 1 : 0,
              }}
            />
          );
        }),
      )}
    </View>
  );
}
