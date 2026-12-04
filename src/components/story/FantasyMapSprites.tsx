/**
 * Fantasy map primitives — pure-View pixel sprites for the Story maps:
 * autumn trees, meadow terrain, dirt trail segments, wooden signboards,
 * checkpoint medallions, water ponds, bookshelves, candles, and the player
 * avatar. Everything is drawn with square Views (no image assets) so the
 * maps render identically on iOS/Android/web.
 */

import React from 'react';
import { Text, View } from 'react-native';
import { FantasyMapColors as C } from '../../theme/storyMapTheme';
import { fonts } from '../../theme/hudTheme';

/** Chunky square with a hard dark pixel outline — the base cell of all sprites. */
function P({ size, color, style }: { size: number; color: string; style?: Record<string, unknown> }) {
  return <View style={[{ width: size, height: size, backgroundColor: color }, style]} />;
}

/** Autumn tree: layered amber/russet canopy over a bark trunk. */
export function AutumnTree({ scale = 1 }: { scale?: number }) {
  const s = (n: number) => n * scale;
  return (
    <View style={{ width: s(34), height: s(38), alignItems: 'center' }}>
      <View style={{ flexDirection: 'row' }}>
        <P size={s(10)} color={C.treeAmber} />
        <P size={s(12)} color={C.treeRusset} />
        <P size={s(10)} color={C.treeAmber} />
      </View>
      <View style={{ flexDirection: 'row', marginTop: -s(2) }}>
        <P size={s(12)} color={C.treeRusset} />
        <P size={s(14)} color={C.treeAmber} />
        <P size={s(12)} color={C.treeRusset} />
      </View>
      <View style={{ flexDirection: 'row', marginTop: -s(2) }}>
        <P size={s(9)} color={C.treeBark} />
        <P size={s(9)} color={C.treeBark} />
      </View>
    </View>
  );
}

/** Moss bush blob for meadow decoration. */
export function MossBush({ scale = 1 }: { scale?: number }) {
  const s = (n: number) => n * scale;
  return (
    <View style={{ width: s(28), height: s(14), flexDirection: 'row', alignItems: 'flex-end' }}>
      <P size={s(8)} color={C.mossDeep} />
      <P size={s(12)} color={C.mossLight} />
      <P size={s(8)} color={C.mossDeep} />
    </View>
  );
}

/** Wooden signboard on a post — parchment plank with dark pixel text. */
export function WoodenSign({
  label,
  width = 92,
  color = C.goldActive,
  textStyle,
}: {
  label: string;
  width?: number;
  /** Plank fill: gold for unlocked, parchment for normal, red for boss. */
  color?: string;
  textStyle?: Record<string, unknown>;
}) {
  return (
    <View style={{ alignItems: 'center' }}>
      <View
        style={{
          minWidth: width,
          backgroundColor: color,
          borderWidth: 3,
          borderColor: C.umberOutline,
          paddingHorizontal: 10,
          paddingVertical: 6,
          alignItems: 'center',
        }}
      >
        <Text
          numberOfLines={1}
          style={[
            {
              fontFamily: fonts.px,
              fontSize: 13,
              fontWeight: '700',
              color: C.signText,
            },
            textStyle,
          ]}
        >
          {label}
        </Text>
      </View>
      <P size={6} color={C.timberDeep} />
      <View style={{ width: 8, height: 14, backgroundColor: C.timberDeep }} />
    </View>
  );
}

/** Round checkpoint medallion with a ring color reflecting its state. */
export function Checkpoint({
  state,
  size = 34,
}: {
  state: 'locked' | 'unlocked' | 'active' | 'done';
  size?: number;
}) {
  const ring =
    state === 'done'
      ? C.mossDeep
      : state === 'active'
        ? C.goldActive
        : state === 'unlocked'
          ? C.pathHighlight
          : C.timberDeep;
  const inner = state === 'done' ? C.mossLight : state === 'locked' ? C.pathDeep : C.pathCream;
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: ring,
        borderWidth: 3,
        borderColor: C.umberOutline,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <View style={{ width: size * 0.45, height: size * 0.45, borderRadius: size * 0.225, backgroundColor: inner }} />
    </View>
  );
}

/** Small pond / stream accent. */
export function Pond({ width = 90 }: { width?: number }) {
  return (
    <View
      style={{
        width,
        height: 26,
        backgroundColor: C.water,
        borderWidth: 3,
        borderColor: C.umberOutline,
        borderRadius: 13,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <P size={6} color={C.pathCream} style={{ marginRight: 6 }} />
      <P size={6} color={C.pathCream} style={{ marginRight: 6 }} />
      <P size={6} color={C.pathCream} />
    </View>
  );
}

/** Dirt trail segment (horizontal or vertical) with darker border speckle. */
export function Trail({ horizontal = true, length = 60 }: { horizontal?: boolean; length?: number }) {
  return (
    <View
      style={
        horizontal
          ? { width: length, height: 10, backgroundColor: C.path, borderWidth: 2, borderColor: C.pathDeep }
          : { width: 10, height: length, backgroundColor: C.path, borderWidth: 2, borderColor: C.pathDeep }
      }
    />
  );
}

/** Bookshelf prop for chapter interiors. */
export function Bookshelf({ scale = 1 }: { scale?: number }) {
  const s = (n: number) => n * scale;
  const bookColors = [C.bossRed, C.goldActive, C.water, C.mossLight, C.treeAmber];
  return (
    <View style={{ borderWidth: 3, borderColor: C.timberDeep, backgroundColor: C.timber }}>
      {[0, 1].map((row) => (
        <View key={row} style={{ flexDirection: 'row', padding: s(4) }}>
          {bookColors.map((bc, i) => (
            <View key={i} style={{ width: s(7), height: s(16), backgroundColor: bc, marginRight: s(3), borderTopWidth: 3, borderTopColor: C.umberOutline }} />
          ))}
        </View>
      ))}
    </View>
  );
}

/** Twin candles prop. */
export function Candles({ scale = 1 }: { scale?: number }) {
  const s = (n: number) => n * scale;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end' }}>
      {[0, 1].map((i) => (
        <View key={i} style={{ alignItems: 'center', marginRight: s(8) }}>
          <P size={s(5)} color={C.goldActive} />
          <View style={{ width: s(8), height: s(18), backgroundColor: C.pathCream, borderWidth: 2, borderColor: C.umberOutline }} />
        </View>
      ))}
    </View>
  );
}

/** Player avatar sprite — a little hooded explorer. */
export function PlayerAvatar({ size = 44 }: { size?: number }) {
  const u = size / 8; // unit cell
  return (
    <View style={{ width: size, height: size, alignItems: 'center' }}>
      {/* hood */}
      <View style={{ flexDirection: 'row' }}>
        <P size={u * 2} color={C.treeRusset} />
        <P size={u * 4} color={C.treeAmber} />
        <P size={u * 2} color={C.treeRusset} />
      </View>
      {/* face */}
      <View style={{ flexDirection: 'row' }}>
        <P size={u * 2} color={C.pathCream} />
        <P size={u * 2} color={C.umberOutline} />
        <P size={u * 2} color={C.pathCream} />
        <P size={u * 2} color={C.umberOutline} />
      </View>
      {/* body */}
      <View style={{ flexDirection: 'row' }}>
        <P size={u * 2} color={C.timberDeep} />
        <P size={u * 4} color={C.timber} />
        <P size={u * 2} color={C.timberDeep} />
      </View>
      {/* feet */}
      <View style={{ flexDirection: 'row' }}>
        <P size={u * 2} color={C.umberOutline} />
        <P size={u * 4} color={C.pathCream} />
        <P size={u * 2} color={C.umberOutline} />
      </View>
    </View>
  );
}

/** Monster sprite for the boss gate and battlefield. */
export function MonsterAvatar({ size = 56 }: { size?: number }) {
  const u = size / 8;
  return (
    <View style={{ width: size, height: size, alignItems: 'center' }}>
      {/* ears/horns */}
      <View style={{ flexDirection: 'row', alignItems: 'flex-end' }}>
        <View style={{ width: u * 2, height: u * 3, backgroundColor: C.bossRed, borderWidth: 2, borderColor: C.umberOutline }} />
        <View style={{ width: u * 4 }} />
        <View style={{ width: u * 2, height: u * 3, backgroundColor: C.bossRed, borderWidth: 2, borderColor: C.umberOutline }} />
      </View>
      {/* head */}
      <View style={{ flexDirection: 'row', marginTop: -u }}>
        <P size={u * 2} color={C.bossRed} />
        <P size={u * 4} color={C.bossRed} />
        <P size={u * 2} color={C.bossRed} />
      </View>
      {/* eyes */}
      <View style={{ flexDirection: 'row' }}>
        <P size={u * 2} color={C.umberOutline} />
        <P size={u * 4} color={C.bossRed} />
        <P size={u * 2} color={C.umberOutline} />
      </View>
      {/* mouth */}
      <View style={{ flexDirection: 'row' }}>
        <P size={u * 2} color={C.umberOutline} />
        <P size={u * 4} color={C.pathCream} />
        <P size={u * 2} color={C.umberOutline} />
      </View>
      {/* body */}
      <View style={{ flexDirection: 'row' }}>
        <P size={u * 2} color={C.timberDeep} />
        <P size={u * 4} color={C.bossRed} />
        <P size={u * 2} color={C.timberDeep} />
      </View>
    </View>
  );
}
