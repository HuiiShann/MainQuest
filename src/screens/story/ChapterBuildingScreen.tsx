/**
 * ChapterBuildingScreen — Sketch 3 & 4: interior sub-chapter roadmap for one
 * chapter. Sub-chapter checkpoints (2.1, 2.2, ...) with topic plaques along a
 * dirt trail, bookshelf & candle props, joystick avatar, and a Boss (Quiz)
 * monster gate at the path's end. Standing on a sub-chapter for 2 seconds
 * opens the pop-up Scroll Reader (Sketch 4); viewing it marks the sub-chapter
 * studied. All sub-chapters studied unlocks the boss.
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { FantasyMapColors as C } from '../../theme/storyMapTheme';
import {
  Bookshelf,
  Candles,
  Checkpoint,
  MonsterAvatar,
  MossBush,
  PlayerAvatar,
  WoodenSign,
} from '../../components/story/FantasyMapSprites';
import { PixelJoystick } from '../../components/story/PixelJoystick';
import { DwellProgress } from '../../components/story/DwellProgress';
import { StoryChapter, StorySubChapter } from '../../types/story';
import { allSubChaptersStudied, loadStoryData, markSubChapterStudied } from '../../services/storyService';

function subLayout(count: number): { x: number; y: number }[] {
  const spots = [
    { x: 32, y: 18 },
    { x: 70, y: 38 },
    { x: 36, y: 58 },
    { x: 66, y: 74 },
    { x: 30, y: 88 },
  ];
  const out: { x: number; y: number }[] = [];
  for (let i = 0; i < count; i++) out.push(spots[i % spots.length]);
  return out;
}

const BOSS_SPOT = { x: 22, y: 94 };
const DWELL_MS = 2000;

export function ChapterBuildingScreen({
  mapId,
  chapter,
  onBack,
  onOpenBoss,
}: {
  mapId: string;
  chapter: StoryChapter;
  onBack: () => void;
  onOpenBoss: () => void;
}) {
  const [subs, setSubs] = useState<StorySubChapter[]>(chapter.subChapters);
  const [bossDefeated, setBossDefeated] = useState(false);
  const [avatar, setAvatar] = useState({ x: 55, y: 8 });
  const [readingSub, setReadingSub] = useState<StorySubChapter | null>(null);
  const [bossHint, setBossHint] = useState<string | null>(null);
  const [dwell, setDwell] = useState<{ subId: string; progress: number } | null>(null);


  const dwellRef = useRef<{ subId: string; start: number } | null>(null);
  const dwellTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const firedRef = useRef<Set<string>>(new Set());

  // ---- Analog movement: joystick vector integrated over time. ----
  const vectorRef = useRef({ dx: 0, dy: 0, magnitude: 0 });
  const frameRef = useRef<number | null>(null);
  const lastFrameRef = useRef<number>(0);
  const [nearSubId, setNearSubId] = useState<string | null>(null);

  useEffect(() => {
    const tick = (t: number) => {
      const dt = lastFrameRef.current ? Math.min(64, t - lastFrameRef.current) : 16;
      lastFrameRef.current = t;
      const v = vectorRef.current;
      if (v.magnitude > 0) {
        const speed = 22 * v.magnitude * (dt / 1000);
        setAvatar((prev) => ({
          x: Math.max(8, Math.min(90, prev.x + v.dx * speed)),
          y: Math.max(6, Math.min(92, prev.y + v.dy * speed)),
        }));
      }
      frameRef.current = requestAnimationFrame(tick);
    };
    frameRef.current = requestAnimationFrame(tick);
    return () => {
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
    };
  }, []);

  const moveJoystick = useCallback((v: { dx: number; dy: number; magnitude: number }) => {
    // Velocity lives here; the rAF loop integrates it every frame — including
    // while the finger is held perfectly still (no new move events).
    vectorRef.current = v;
  }, []);

  /** Zero the velocity only (joystick released). Never touches dwell state. */
  const haltVelocity = useCallback(() => {
    vectorRef.current = { dx: 0, dy: 0, magnitude: 0 };
  }, []);

  /** Cancel an in-progress dwell (leaves velocity untouched). */
  const cancelDwell = useCallback(() => {
    dwellRef.current = null;
    setDwell(null);
    if (dwellTimer.current) {
      clearInterval(dwellTimer.current);
      dwellTimer.current = null;
    }
  }, []);

  // ---- Forgiving checkpoint regions (radius ~9.5%) over sub-chapters and
  // the boss gate; zone highlight while the avatar stands inside. ----
  const CHECKPOINT_RADIUS = 9.5;

  // Dwell detection over sub-chapter checkpoints and the boss gate.
  useEffect(() => {
    const layout = subLayout(subs.length);
    let nearId: string | null = null;
    layout.forEach((spot, i) => {
      const s = subs[i];
      if (!s) return;
      if (Math.hypot(avatar.x - spot.x, avatar.y - spot.y) <= CHECKPOINT_RADIUS) nearId = s.id;
    });
    const nearBoss = Math.hypot(avatar.x - BOSS_SPOT.x, avatar.y - BOSS_SPOT.y) <= CHECKPOINT_RADIUS + 0.5;
    // Deferred so the effect body isn't a synchronous setState (react-hooks).
    setTimeout(() => setNearSubId(nearId ?? (nearBoss ? 'boss' : null)), 0);
    if (!nearId && !nearBoss) {
      // Out of any zone — cancel the dwell but KEEP held velocity so the
      // avatar continues walking in the held direction. The fired-set is
      // cleared so walking back onto a checkpoint re-opens its scroll.
      firedRef.current.clear();
      setTimeout(cancelDwell, 0);
      return;
    }
    const key = nearId ?? 'boss';
    if (dwellRef.current?.subId !== key) {
      dwellRef.current = { subId: key, start: Date.now() };
      if (dwellTimer.current) clearInterval(dwellTimer.current);
      dwellTimer.current = setInterval(() => {
        const st = dwellRef.current;
        if (!st) return;
        const progress = Math.min(1, (Date.now() - st.start) / DWELL_MS);
        setDwell({ subId: st.subId, progress });
        if (progress >= 1) {
          // Dwell complete — open the scroll EVERY visit (studied state is
          // display/progress only; it never blocks re-reading).
          firedRef.current.add(st.subId);
          // Action fired: cancel the dwell UI and zero velocity.
          cancelDwell();
          haltVelocity();
          if (st.subId === 'boss') {
            // boss gate
            void loadStoryData().then((d) => {
              const fresh = d.maps.find((m) => m.id === mapId)?.chapters.find((c) => c.id === chapter.id);
              if (fresh?.bossDefeated || allSubChaptersStudied(fresh ?? chapter)) {
                setBossDefeated(Boolean(fresh?.bossDefeated));
                onOpenBoss();
              } else {
                const done = (fresh ?? chapter).subChapters.filter((s) => s.studied).length;
                setBossHint(
                  `🔒 Boss locked! Study all ${(fresh ?? chapter).subChapters.length} scrolls first (${done} done). Walk onto each sub-chapter sign and wait 2 seconds.`,
                );
                setTimeout(() => setBossHint(null), 4200);
              }
            });
          } else {
            const s = subs.find((x) => x.id === st.subId);
            if (s) setReadingSub(s);
          }
        }
      }, 100);
    }
  }, [avatar, subs, chapter, mapId, onOpenBoss, cancelDwell, haltVelocity]);

  // Joystick released → zero velocity (dwell handled by the effect above).
  useEffect(() => haltVelocity, [haltVelocity]);


  const closeScroll = () => {
    if (readingSub) {
      void markSubChapterStudied(mapId, chapter.id, readingSub.id).then(() => {
        setSubs((prev) => prev.map((s) => (s.id === readingSub.id ? { ...s, studied: true } : s)));
      });
    }
    setReadingSub(null);
  };

  const layout = subLayout(subs.length);
  const studiedCount = subs.filter((s) => s.studied).length;
  const bossUnlocked = allSubChaptersStudied({ ...chapter, subChapters: subs });

  return (
    <View style={{ flex: 1, backgroundColor: C.timberDeep }}>
      {/* Top bar: back + chapter title plaque */}
      <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 44, paddingHorizontal: 12, zIndex: 10 }}>
        <Pressable
          onPress={onBack}
          style={{ width: 46, height: 40, backgroundColor: C.parchment, borderWidth: 3, borderColor: C.umberOutline, alignItems: 'center', justifyContent: 'center' }}
        >
          <Text style={{ fontFamily: 'monospace', fontSize: 18, fontWeight: '700', color: C.signText }}>←</Text>
        </Pressable>
        <View style={{ flex: 1, marginHorizontal: 10, backgroundColor: C.parchment, borderWidth: 3, borderColor: C.umberOutline, paddingVertical: 7, alignItems: 'center' }}>
          <Text style={{ fontFamily: 'monospace', fontSize: 15, fontWeight: '700', color: C.signText }} numberOfLines={1}>
            {chapter.label} · {chapter.title}
          </Text>
        </View>
        <View style={{ width: 46 }} />
      </View>

      {/* Interior map */}
      <View style={{ flex: 1, margin: 12, marginBottom: 0, backgroundColor: C.moss, borderWidth: 4, borderColor: C.umberOutline, overflow: 'hidden' }}>
        {/* wooden floor feel at the edges */}
        <View style={{ position: 'absolute', left: 0, right: 0, top: 0, height: 14, backgroundColor: C.timber }} />
        <View style={{ position: 'absolute', left: '58%', top: '52%' }}>
          <Bookshelf scale={1.3} />
        </View>
        <View style={{ position: 'absolute', right: '6%', top: '6%' }}>
          <Candles scale={1.2} />
        </View>
        <View style={{ position: 'absolute', left: '6%', top: '42%' }}>
          <MossBush scale={1.1} />
        </View>

        {/* trail between sub-chapters */}
        {layout.slice(0, -1).map((spot, i) => {
          const next = layout[i + 1];
          const dx = next.x - spot.x;
          const dy = next.y - spot.y;
          const len = Math.hypot(dx, dy);
          return (
            <View
              key={`t-${i}`}
              style={{
                position: 'absolute',
                left: `${(spot.x + next.x) / 2}%`,
                top: `${(spot.y + next.y) / 2}%`,
                width: len * 3.4,
                height: 10,
                backgroundColor: C.path,
                borderWidth: 2,
                borderColor: C.pathDeep,
                transform: [{ rotate: `${Math.atan2(dy, dx)}rad` }],
                marginLeft: -len * 1.7,
                marginTop: -5,
              }}
            />
          );
        })}

        {/* sub-chapter checkpoints with forgiving zones + dwell darkening */}
        {layout.map((spot, i) => {
          const s = subs[i];
          if (!s) return null;
          const state = s.studied ? 'done' : 'unlocked';
          const inZone = nearSubId === s.id;
          const dwellProgress = dwell?.subId === s.id ? dwell.progress : 0;
          const darken = inZone ? Math.min(0.82, dwellProgress * 0.82) : 0;
          return (
            <View key={s.id} style={{ position: 'absolute', left: `${spot.x}%`, top: `${spot.y}%`, alignItems: 'center' }}>
              {inZone ? (
                <View
                  pointerEvents="none"
                  style={{
                    position: 'absolute',
                    top: -14,
                    width: 100,
                    height: 100,
                    borderRadius: 50,
                    borderWidth: 3,
                    borderColor: C.goldActive,
                    backgroundColor: 'rgba(240,180,60,0.14)',
                    zIndex: 5,
                  }}
                />
              ) : null}
              {dwell?.subId === s.id ? <DwellProgress progress={dwellProgress} /> : null}
              <View>
                <WoodenSign label={s.label} color={s.studied ? C.mossLight : C.parchment} width={64} />
                {darken > 0 ? (
                  <View
                    pointerEvents="none"
                    style={{
                      position: 'absolute',
                      top: 0,
                      left: 0,
                      right: 0,
                      height: 32,
                      backgroundColor: C.umberOutline,
                      opacity: darken,
                    }}
                  />
                ) : null}
              </View>
              <View style={{ marginTop: 6 }}>
                <Checkpoint state={state} />
              </View>
              {/* topic plaque below first two subs */}
              {chapter.topics[i] ? (
                <View style={{ marginTop: 6, backgroundColor: C.parchment, borderWidth: 3, borderColor: C.umberOutline, paddingHorizontal: 8, paddingVertical: 3 }}>
                  <Text style={{ fontFamily: 'monospace', fontSize: 10, fontWeight: '700', color: C.signText }} numberOfLines={1}>
                    {chapter.topics[i]}
                  </Text>
                </View>
              ) : null}
            </View>
          );
        })}

        {/* boss gate with zone + dwell darkening on its plaque */}
        <View style={{ position: 'absolute', left: `${BOSS_SPOT.x}%`, top: `${BOSS_SPOT.y}%`, alignItems: 'center', zIndex: 15 }}>
          {nearSubId === 'boss' ? (
            <View
              pointerEvents="none"
              style={{
                position: 'absolute',
                top: -18,
                width: 110,
                height: 110,
                borderRadius: 55,
                borderWidth: 3,
                borderColor: C.goldActive,
                backgroundColor: 'rgba(240,180,60,0.14)',
                zIndex: 5,
              }}
            />
          ) : null}
          {dwell?.subId === 'boss' ? <DwellProgress progress={dwell.progress} /> : null}
          <MonsterAvatar size={48} />
          <View style={{ marginTop: 4 }}>
            <View style={{ backgroundColor: bossDefeated ? C.mossLight : C.bossRed, borderWidth: 3, borderColor: C.umberOutline, paddingHorizontal: 8, paddingVertical: 3 }}>
              <Text style={{ fontFamily: 'monospace', fontSize: 11, fontWeight: '700', color: bossDefeated ? C.signText : C.pathCream }}>
                {bossDefeated ? 'BOSS ✓' : 'BOSS (Quiz)'}
              </Text>
            </View>
            {dwell?.subId === 'boss' ? (
              <View
                pointerEvents="none"
                style={{
                  position: 'absolute',
                  top: 0,
                  left: 0,
                  right: 0,
                  bottom: 0,
                  backgroundColor: C.umberOutline,
                  opacity: Math.min(0.82, dwell.progress * 0.82),
                }}
              />
            ) : null}
          </View>
        </View>

        {/* progress ribbon */}
        <View style={{ position: 'absolute', left: 10, top: 10, backgroundColor: 'rgba(59,34,22,0.75)', paddingVertical: 3, paddingHorizontal: 8, zIndex: 12 }}>
          <Text style={{ fontFamily: 'monospace', fontSize: 11, fontWeight: '700', color: C.pathCream }}>
            📖 {studiedCount}/{subs.length} scrolls studied
          </Text>
        </View>

        {/* avatar + joystick */}
        <View style={{ position: 'absolute', left: `${avatar.x}%`, top: `${avatar.y}%`, marginLeft: -22, marginTop: -22, zIndex: 20 }}>
          <PlayerAvatar size={44} />
        </View>
        <View style={{ position: 'absolute', right: 14, bottom: 14, zIndex: 25 }}>
          <PixelJoystick onMove={moveJoystick} onStop={haltVelocity} />
        </View>
      </View>

      {/* footer hint */}
      <View style={{ padding: 10, alignItems: 'center', minHeight: 44, justifyContent: 'center' }}>
        <Text style={{ fontFamily: 'monospace', fontSize: 11, color: C.pathCream, textAlign: 'center' }}>
          {bossHint ?? (bossUnlocked ? '⚔️ Boss unlocked — stand on the monster to fight!' : '🕹 Stand on a scroll sign for 2 seconds to read it')}
        </Text>
      </View>

      {/* Scroll Reader modal (Sketch 4) */}
      <Modal visible={readingSub !== null} transparent animationType="fade">
        <View style={{ flex: 1, backgroundColor: 'rgba(20,10,4,0.92)', padding: 18, justifyContent: 'center' }}>
          {readingSub ? (
            <View
              style={{
                backgroundColor: C.pathCream,
                borderWidth: 4,
                borderColor: C.umberOutline,
                borderRadius: 6,
                overflow: 'hidden',
                maxHeight: '88%',
              }}
            >
              {/* rolled scroll top border */}
              <View style={{ height: 22, backgroundColor: C.parchment, borderWidth: 3, borderColor: C.umberOutline, flexDirection: 'row', alignItems: 'center' }}>
                <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: C.timber, borderWidth: 2, borderColor: C.umberOutline, marginLeft: -8 }} />
                <View style={{ flex: 1 }} />
                <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: C.timber, borderWidth: 2, borderColor: C.umberOutline, marginRight: -8 }} />
              </View>

              <ScrollView contentContainerStyle={{ padding: 16 }}>
                {/* back + title row */}
                <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 12 }}>
                  <Pressable
                    onPress={closeScroll}
                    style={{ width: 44, height: 36, backgroundColor: C.parchment, borderWidth: 3, borderColor: C.umberOutline, alignItems: 'center', justifyContent: 'center' }}
                  >
                    <Text style={{ fontFamily: 'monospace', fontSize: 16, fontWeight: '700', color: C.signText }}>←</Text>
                  </Pressable>
                  <Text style={{ flex: 1, textAlign: 'center', fontFamily: 'monospace', fontSize: 20, fontWeight: '700', color: C.signText }}>
                    {readingSub.label}
                  </Text>
                  <View style={{ width: 44 }} />
                </View>
                <Text style={{ fontFamily: 'monospace', fontSize: 15, fontWeight: '700', color: C.signText, marginBottom: 8 }}>
                  {readingSub.title}
                </Text>

                {/* kid explanation */}
                <Text style={{ fontFamily: 'monospace', fontSize: 13, lineHeight: 20, color: C.signText, marginBottom: 14 }}>
                  {readingSub.explanation}
                </Text>

                {/* visual diagram blocks: equation + dot groups */}
                {readingSub.diagram.equation ? (
                  <View style={{ alignItems: 'center', marginBottom: 12 }}>
                    <View style={{ backgroundColor: C.parchment, borderWidth: 3, borderColor: C.umberOutline, paddingHorizontal: 16, paddingVertical: 10 }}>
                      <Text style={{ fontFamily: 'monospace', fontSize: 22, fontWeight: '700', color: C.signText, letterSpacing: 3 }}>
                        {readingSub.diagram.equation}
                      </Text>
                    </View>
                  </View>
                ) : null}
                {readingSub.diagram.dots?.length ? (
                  <View style={{ alignItems: 'center', marginBottom: 12 }}>
                    {readingSub.diagram.dots.map((count, gi) => (
                      <View key={gi} style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', marginBottom: 6 }}>
                        {Array.from({ length: Math.max(1, Math.min(12, count)) }, (_, di) => (
                          <View key={di} style={{ width: 14, height: 14, backgroundColor: C.water, borderWidth: 2, borderColor: C.umberOutline, marginRight: 5, marginBottom: 5 }} />
                        ))}
                      </View>
                    ))}
                  </View>
                ) : null}
                {readingSub.diagram.caption ? (
                  <Text style={{ fontFamily: 'monospace', fontSize: 12, color: C.timberDeep, textAlign: 'center', marginBottom: 8 }}>
                    {readingSub.diagram.caption}
                  </Text>
                ) : null}

                <Text style={{ fontFamily: 'monospace', fontSize: 11, color: C.timberDeep, textAlign: 'center', marginTop: 6 }}>
                  ✅ Scroll studied! Find the next one, or fight the boss when all are done.
                </Text>
              </ScrollView>

              {/* rolled scroll bottom border */}
              <View style={{ height: 22, backgroundColor: C.parchment, borderWidth: 3, borderColor: C.umberOutline, flexDirection: 'row', alignItems: 'center' }}>
                <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: C.timber, borderWidth: 2, borderColor: C.umberOutline, marginLeft: -8 }} />
                <View style={{ flex: 1 }} />
                <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: C.timber, borderWidth: 2, borderColor: C.umberOutline, marginRight: -8 }} />
              </View>
            </View>
          ) : null}
        </View>
      </Modal>
    </View>
  );
}
