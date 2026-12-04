/**
 * ChapterBuildingScreen — Sketch 3 & 4: scrollable vertical sub-chapter roadmap
 * for one chapter using the same tall pixel-art autumn map world.
 *
 * - Sub-chapter checkpoints (1.1, 1.2, ...) are spaced cleanly down the winding
 *   trail with zero overlap even for chapters with 6+ sub-chapters.
 * - The Boss (Quiz) monster gate sits cleanly at the final trail checkpoint.
 * - Analog joystick + Back / Title / Scroll Progress HUD stay fixed on screen
 *   while the camera smoothly follows the player avatar up and down the map.
 * - Standing on a sub-chapter for 2 seconds smoothly darkens its signboard and
 *   opens the Scroll Reader; studying all scrolls unlocks the Boss Battle.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Image,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { FantasyMapColors as C } from '../../theme/storyMapTheme';
import {
  Checkpoint,
  MonsterAvatar,
  PlayerAvatar,
  WoodenSign,
} from '../../components/story/FantasyMapSprites';
import { JoystickVector, PixelJoystick } from '../../components/story/PixelJoystick';
import { DwellProgress } from '../../components/story/DwellProgress';
import {
  computeWorldMetrics,
  ScrollableWorldMapBackground,
  WorldPoint,
} from '../../components/story/ScrollableWorldMap';
import { StoryChapter, StorySubChapter } from '../../types/story';
import {
  allSubChaptersStudied,
  loadStoryData,
  markSubChapterStudied,
} from '../../services/storyService';

const DWELL_MS = 2000;
const AVATAR_SPEED_PX = 225;
const CHECKPOINT_RADIUS_PX = 54;
const BACK_ARROW_IMG = require('../../../assets/back_arrow_button.png');
const PARCHMENT_SCROLL_IMG = require('../../../assets/parchment_scroll_pixel8.png');

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

/**
 * Only render blue counting-block squares when the sub-chapter is genuinely
 * about small-number counting / basic arithmetic (hides generic `[1,2,3]` blocks
 * on Science, Language, History, and other non-counting notes — including
 * previously saved scrolls).
 */
function shouldShowCountingBlocks(sub: StorySubChapter): boolean {
  const dots = sub.diagram.dots;
  if (!dots || dots.length === 0) return false;
  const hay = `${sub.title} ${sub.explanation}`.toLowerCase();
  const isCountingTopic =
    /\b(count|counting|addition|add\s+numbers|subtraction|subtract|number\s+bond|place\s+value|grouping|times\s+table)\b/.test(
      hay,
    );
  if (!isCountingTopic) return false;
  const eq = sub.diagram.equation ?? '';
  return /^\s*\d{1,2}\s*[+\-×x÷]\s*\d{1,2}\s*=\s*\d{1,2}\s*$/.test(eq);
}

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
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const [subs, setSubs] = useState<StorySubChapter[]>(chapter.subChapters);
  const [bossDefeated, setBossDefeated] = useState(Boolean(chapter.bossDefeated));
  const [viewportHeight, setViewportHeight] = useState(Math.max(400, windowHeight - 100));
  const [readingSub, setReadingSub] = useState<StorySubChapter | null>(null);
  const [bossHint, setBossHint] = useState<string | null>(null);
  const [dwell, setDwell] = useState<{ subId: string; progress: number } | null>(null);
  const [nearSubId, setNearSubId] = useState<string | null>(null);

  // Sync latest saved studied/boss state on mount.
  useEffect(() => {
    let active = true;
    void loadStoryData().then((d) => {
      if (!active) return;
      const fresh = d.maps
        .find((m) => m.id === mapId)
        ?.chapters.find((c) => c.id === chapter.id);
      if (fresh) {
        setSubs(fresh.subChapters);
        setBossDefeated(Boolean(fresh.bossDefeated));
      }
    });
    return () => {
      active = false;
    };
  }, [mapId, chapter.id]);

  // All sub-chapter nodes + 1 final Boss Gate node along the tall winding trail.
  const metrics = useMemo(
    () => computeWorldMetrics(windowWidth, subs.length + 1),
    [windowWidth, subs.length],
  );
  const subPoints = useMemo(() => metrics.points.slice(0, subs.length), [metrics.points, subs.length]);
  const bossSpot: WorldPoint = useMemo(
    () => metrics.points[subs.length] ?? { x: Math.round(metrics.worldWidth * 0.5), y: 520 },
    [metrics.points, metrics.worldWidth, subs.length],
  );

  const metricsRef = useRef(metrics);
  useEffect(() => {
    metricsRef.current = metrics;
  }, [metrics]);

  const viewportHeightRef = useRef(viewportHeight);
  useEffect(() => {
    viewportHeightRef.current = viewportHeight;
  }, [viewportHeight]);

  // Avatar position in world pixel coordinates.
  const [avatar, setAvatar] = useState<WorldPoint>(() => metrics.avatarSpawn);
  const avatarPosRef = useRef<WorldPoint>(metrics.avatarSpawn);

  useEffect(() => {
    const clamped: WorldPoint = {
      x: clamp(avatarPosRef.current.x, 26, metrics.worldWidth - 26),
      y: clamp(avatarPosRef.current.y, 88, metrics.worldHeight - 40),
    };
    avatarPosRef.current = clamped;
    setAvatar(clamped);
  }, [metrics.worldWidth, metrics.worldHeight]);

  const scrollRef = useRef<React.ComponentRef<typeof ScrollView> | null>(null);
  const cameraYRef = useRef(0);

  const dwellRef = useRef<{ subId: string; start: number } | null>(null);
  const dwellTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const firedRef = useRef<Set<string>>(new Set());

  // ---- Continuous analog joystick movement + smooth auto-following camera ----
  const vectorRef = useRef<JoystickVector>({ dx: 0, dy: 0, magnitude: 0 });
  const frameRef = useRef<number | null>(null);
  const lastFrameRef = useRef<number>(0);

  useEffect(() => {
    const tick = (t: number) => {
      const dt = lastFrameRef.current ? Math.min(64, t - lastFrameRef.current) : 16;
      lastFrameRef.current = t;
      const v = vectorRef.current;

      if (v.magnitude > 0) {
        const m = metricsRef.current;
        const step = AVATAR_SPEED_PX * v.magnitude * (dt / 1000);
        const cur = avatarPosRef.current;
        const nx = clamp(cur.x + v.dx * step, 26, m.worldWidth - 26);
        const ny = clamp(cur.y + v.dy * step, 88, m.worldHeight - 40);
        const nextPos = { x: nx, y: ny };
        avatarPosRef.current = nextPos;
        setAvatar(nextPos);

        const vh = viewportHeightRef.current;
        const maxScroll = Math.max(0, m.worldHeight - vh);
        const targetY = clamp(ny - vh * 0.45, 0, maxScroll);
        const ease = Math.min(1, dt * 0.015);
        cameraYRef.current = cameraYRef.current + (targetY - cameraYRef.current) * ease;
        scrollRef.current?.scrollTo({ y: cameraYRef.current, animated: false });
      }

      frameRef.current = requestAnimationFrame(tick);
    };
    frameRef.current = requestAnimationFrame(tick);
    return () => {
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
    };
  }, []);

  const moveJoystick = useCallback((v: JoystickVector) => {
    vectorRef.current = v;
  }, []);

  const haltVelocity = useCallback(() => {
    vectorRef.current = { dx: 0, dy: 0, magnitude: 0 };
  }, []);

  const cancelDwell = useCallback(() => {
    dwellRef.current = null;
    setDwell(null);
    if (dwellTimer.current) {
      clearInterval(dwellTimer.current);
      dwellTimer.current = null;
    }
  }, []);

  // Dwell detection over sub-chapter checkpoints and the boss gate.
  useEffect(() => {
    if (readingSub !== null) return;

    let nearId: string | null = null;
    let bestDist = Infinity;
    subPoints.forEach((spot, i) => {
      const s = subs[i];
      if (!s) return;
      const dist = Math.hypot(avatar.x - spot.x, avatar.y - spot.y);
      if (dist <= CHECKPOINT_RADIUS_PX && dist < bestDist) {
        bestDist = dist;
        nearId = s.id;
      }
    });
    const bossDist = Math.hypot(avatar.x - bossSpot.x, avatar.y - bossSpot.y);
    const nearBoss = bossDist <= CHECKPOINT_RADIUS_PX + 6 && bossDist < bestDist;
    const targetKey = nearBoss ? 'boss' : nearId;

    setTimeout(() => setNearSubId(targetKey), 0);

    if (!targetKey) {
      firedRef.current.clear();
      setTimeout(cancelDwell, 0);
      return;
    }

    if (firedRef.current.has(targetKey)) return;

    if (dwellRef.current?.subId !== targetKey) {
      dwellRef.current = { subId: targetKey, start: Date.now() };
      if (dwellTimer.current) clearInterval(dwellTimer.current);
      dwellTimer.current = setInterval(() => {
        const st = dwellRef.current;
        if (!st) return;
        const progress = Math.min(1, (Date.now() - st.start) / DWELL_MS);
        setDwell({ subId: st.subId, progress });
        if (progress >= 1) {
          firedRef.current.add(st.subId);
          cancelDwell();
          haltVelocity();
          if (st.subId === 'boss') {
            void loadStoryData().then((d) => {
              const fresh = d.maps
                .find((m) => m.id === mapId)
                ?.chapters.find((c) => c.id === chapter.id);
              if (fresh?.bossDefeated || allSubChaptersStudied(fresh ?? chapter)) {
                setBossDefeated(Boolean(fresh?.bossDefeated));
                onOpenBoss();
              } else {
                const done = (fresh ?? chapter).subChapters.filter((s) => s.studied).length;
                setBossHint(
                  `🔒 Boss locked! Study all ${(fresh ?? chapter).subChapters.length} scrolls first (${done} done).`,
                );
                setTimeout(() => setBossHint(null), 4200);
              }
            });
          } else {
            const s = subs.find((x) => x.id === st.subId);
            if (s) setReadingSub(s);
          }
        }
      }, 50);
    }
  }, [
    avatar,
    subs,
    subPoints,
    bossSpot,
    chapter,
    mapId,
    readingSub,
    onOpenBoss,
    cancelDwell,
    haltVelocity,
  ]);

  useEffect(() => {
    return () => {
      haltVelocity();
      cancelDwell();
    };
  }, [haltVelocity, cancelDwell]);

  const closeScroll = () => {
    if (readingSub) {
      void markSubChapterStudied(mapId, chapter.id, readingSub.id).then(() => {
        setSubs((prev) =>
          prev.map((s) => (s.id === readingSub.id ? { ...s, studied: true } : s)),
        );
      });
    }
    setReadingSub(null);
  };

  const studiedCount = subs.filter((s) => s.studied).length;
  const bossUnlocked = allSubChaptersStudied({ ...chapter, subChapters: subs });
  const topHeaderInset =
    Platform.OS === 'android' ? Math.max(8, Math.round((StatusBar.currentHeight ?? 0) * 0.25)) : 10;

  // Dimensions for the 100%-opacity parchment scroll reader modal (trims transparent margins around rollers).
  const scrollModalWidth = Math.min(windowWidth - 16, 410);
  const scrollModalHeight = Math.min(Math.round(windowHeight * 0.86), 680);
  const parchmentImgWidth = Math.round(scrollModalWidth / 0.92);
  const parchmentImgHeight = Math.round(scrollModalHeight / 0.72);
  const parchmentImgLeft = -Math.round(parchmentImgWidth * 0.04);
  const parchmentImgTop = -Math.round(parchmentImgHeight * 0.14);

  return (
    <View
      style={{ flex: 1, backgroundColor: C.timberDeep }}
      onLayout={(e) => {
        const h = e.nativeEvent.layout.height;
        if (h > 0) setViewportHeight(h);
      }}
    >
      {/* Scrollable tall vertical world */}
      <ScrollView
        ref={scrollRef}
        style={{ flex: 1 }}
        contentContainerStyle={{
          width: metrics.worldWidth,
          height: metrics.worldHeight,
        }}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        onScroll={(e) => {
          if (vectorRef.current.magnitude === 0) {
            cameraYRef.current = e.nativeEvent.contentOffset.y;
          }
        }}
      >
        <View
          style={{
            width: metrics.worldWidth,
            height: metrics.worldHeight,
            overflow: 'hidden',
          }}
        >
          {/* Tall pixel-art map background */}
          <ScrollableWorldMapBackground metrics={metrics} />

          {/* Sub-chapter checkpoints spaced along the vertical trail */}
          {subPoints.map((spot, i) => {
            const s = subs[i];
            if (!s) return null;
            const state = s.studied ? 'done' : 'unlocked';
            const inZone = nearSubId === s.id;
            const dwellProgress = dwell?.subId === s.id ? dwell.progress : 0;
            const darken = inZone ? Math.min(0.82, dwellProgress * 0.82) : 0;
            return (
              <View
                key={s.id}
                style={{
                  position: 'absolute',
                  left: spot.x - 68,
                  top: spot.y - 46,
                  width: 136,
                  alignItems: 'center',
                  zIndex: inZone ? 16 : 10,
                }}
              >
                {inZone ? (
                  <View
                    pointerEvents="none"
                    style={{
                      position: 'absolute',
                      top: -12,
                      width: CHECKPOINT_RADIUS_PX * 2,
                      height: CHECKPOINT_RADIUS_PX * 2,
                      borderRadius: CHECKPOINT_RADIUS_PX,
                      borderWidth: 3,
                      borderColor: C.goldActive,
                      backgroundColor: 'rgba(240,180,60,0.18)',
                      zIndex: 5,
                    }}
                  />
                ) : null}
                {dwell?.subId === s.id ? <DwellProgress progress={dwellProgress} /> : null}
                <View>
                  <WoodenSign
                    label={s.studied ? `${s.label} ✓` : s.label}
                    color={s.studied ? C.mossLight : C.parchment}
                    width={78}
                  />
                  {darken > 0 ? (
                    <View
                      pointerEvents="none"
                      style={{
                        position: 'absolute',
                        top: 0,
                        left: 0,
                        right: 0,
                        height: 34,
                        backgroundColor: C.umberOutline,
                        opacity: darken,
                      }}
                    />
                  ) : null}
                </View>
                <View style={{ marginTop: 4 }}>
                  <Checkpoint state={state} />
                </View>
                <View
                  style={{
                    marginTop: 5,
                    maxWidth: 132,
                    backgroundColor: 'rgba(230,194,138,0.95)',
                    borderWidth: 2,
                    borderColor: C.umberOutline,
                    paddingHorizontal: 7,
                    paddingVertical: 2,
                  }}
                >
                  <Text
                    style={{
                      fontFamily: 'monospace',
                      fontSize: 10,
                      fontWeight: '700',
                      color: C.signText,
                      textAlign: 'center',
                    }}
                    numberOfLines={1}
                  >
                    {s.title}
                  </Text>
                </View>
              </View>
            );
          })}

          {/* Boss gate at the end of the vertical trail */}
          <View
            style={{
              position: 'absolute',
              left: bossSpot.x - 68,
              top: bossSpot.y - 48,
              width: 136,
              alignItems: 'center',
              zIndex: nearSubId === 'boss' ? 18 : 15,
            }}
          >
            {nearSubId === 'boss' ? (
              <View
                pointerEvents="none"
                style={{
                  position: 'absolute',
                  top: -14,
                  width: (CHECKPOINT_RADIUS_PX + 4) * 2,
                  height: (CHECKPOINT_RADIUS_PX + 4) * 2,
                  borderRadius: CHECKPOINT_RADIUS_PX + 4,
                  borderWidth: 3,
                  borderColor: C.goldActive,
                  backgroundColor: 'rgba(240,180,60,0.18)',
                  zIndex: 5,
                }}
              />
            ) : null}
            {dwell?.subId === 'boss' ? <DwellProgress progress={dwell.progress} /> : null}
            <MonsterAvatar size={50} />
            <View style={{ marginTop: 4 }}>
              <View
                style={{
                  backgroundColor: bossDefeated
                    ? C.mossLight
                    : bossUnlocked
                      ? C.bossRed
                      : C.timberDeep,
                  borderWidth: 3,
                  borderColor: C.umberOutline,
                  paddingHorizontal: 9,
                  paddingVertical: 4,
                }}
              >
                <Text
                  style={{
                    fontFamily: 'monospace',
                    fontSize: 11,
                    fontWeight: '700',
                    color: bossDefeated ? C.signText : C.pathCream,
                  }}
                >
                  {bossDefeated ? 'BOSS ✓' : bossUnlocked ? '⚔️ BOSS (Quiz)' : '🔒 BOSS (Quiz)'}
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

          {/* Player avatar */}
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              left: avatar.x - 24,
              top: avatar.y - 24,
              zIndex: 20,
            }}
          >
            <PlayerAvatar size={48} />
          </View>
        </View>
      </ScrollView>

      {/* Fixed Top Bar: Back + Chapter Title + Progress Ribbon */}
      <View
        pointerEvents="box-none"
        style={{
          position: 'absolute',
          top: topHeaderInset,
          left: 12,
          right: 12,
          flexDirection: 'row',
          alignItems: 'center',
          zIndex: 30,
        }}
      >
        <Pressable
          onPress={onBack}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel="Back to Subject Roadmap"
          style={({ pressed }) => ({
            width: 48,
            height: 48,
            alignItems: 'center',
            justifyContent: 'center',
            opacity: pressed ? 0.78 : 1,
            transform: [{ scale: pressed ? 0.94 : 1 }],
          })}
        >
          <Image
            source={BACK_ARROW_IMG}
            resizeMode="contain"
            style={{ width: 48, height: 48 }}
          />
        </Pressable>

        <View
          pointerEvents="none"
          style={{
            flex: 1,
            marginLeft: 10,
            backgroundColor: 'rgba(230,194,138,0.95)',
            borderWidth: 3,
            borderColor: C.umberOutline,
            paddingVertical: 5,
            paddingHorizontal: 10,
            alignItems: 'center',
            elevation: 3,
          }}
        >
          <Text
            style={{ fontFamily: 'monospace', fontSize: 14, fontWeight: '700', color: C.signText }}
            numberOfLines={1}
          >
            {chapter.label} · {chapter.title}
          </Text>
          <Text style={{ fontFamily: 'monospace', fontSize: 10, color: C.timberDeep }}>
            📖 {studiedCount}/{subs.length} scrolls studied {bossUnlocked ? '· ⚔️ Boss ready!' : ''}
          </Text>
        </View>
      </View>

      {/* Fixed Bottom-Left Hint Pill */}
      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          left: 12,
          right: 138,
          bottom: 16,
          backgroundColor: 'rgba(59,34,22,0.88)',
          borderWidth: 2,
          borderColor: bossHint ? C.goldActive : C.parchment,
          paddingVertical: 6,
          paddingHorizontal: 10,
          zIndex: 28,
        }}
      >
        <Text style={{ fontFamily: 'monospace', fontSize: 10, color: C.pathCream }} numberOfLines={3}>
          {bossHint ??
            (bossUnlocked
              ? '⚔️ Boss unlocked — walk to the bottom monster and stand 2s to fight!'
              : '🕹 Stand on a scroll sign for 2s to study · Beat the boss at the end')}
        </Text>
      </View>

      {/* Fixed On-Screen Analog Joystick */}
      <View style={{ position: 'absolute', right: 16, bottom: 16, zIndex: 35 }}>
        <PixelJoystick onMove={moveJoystick} onStop={haltVelocity} size={112} />
      </View>

      {/* Scroll Reader modal (Sketch 4) — 100% opacity parchment_scroll_pixel8.png backdrop */}
      <Modal visible={readingSub !== null} transparent animationType="fade">
        <View
          style={{
            flex: 1,
            backgroundColor: 'rgba(14,8,4,0.88)',
            alignItems: 'center',
            justifyContent: 'center',
            paddingHorizontal: 8,
          }}
        >
          {readingSub ? (
            <View
              style={{
                width: scrollModalWidth,
                height: scrollModalHeight,
                overflow: 'hidden',
              }}
            >
              {/* Full-opacity parchment scroll background */}
              <Image
                source={PARCHMENT_SCROLL_IMG}
                resizeMode="stretch"
                pointerEvents="none"
                style={{
                  position: 'absolute',
                  left: parchmentImgLeft,
                  top: parchmentImgTop,
                  width: parchmentImgWidth,
                  height: parchmentImgHeight,
                  opacity: 1,
                }}
              />

              {/* Scrollable study notes safely inset inside the parchment rollers & edges */}
              <ScrollView
                style={{
                  flex: 1,
                  marginTop: Math.round(scrollModalHeight * 0.088),
                  marginBottom: Math.round(scrollModalHeight * 0.088),
                  marginHorizontal: Math.round(scrollModalWidth * 0.105),
                }}
                contentContainerStyle={{ paddingHorizontal: 10, paddingVertical: 8 }}
                showsVerticalScrollIndicator={false}
              >
                {/* back + title row */}
                <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 12 }}>
                  <Pressable
                    onPress={closeScroll}
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel="Close scroll"
                    style={({ pressed }) => ({
                      width: 42,
                      height: 42,
                      alignItems: 'center',
                      justifyContent: 'center',
                      opacity: pressed ? 0.78 : 1,
                      transform: [{ scale: pressed ? 0.94 : 1 }],
                    })}
                  >
                    <Image
                      source={BACK_ARROW_IMG}
                      resizeMode="contain"
                      style={{ width: 42, height: 42 }}
                    />
                  </Pressable>
                  <Text style={{ flex: 1, textAlign: 'center', fontFamily: 'monospace', fontSize: 20, fontWeight: '700', color: C.signText }}>
                    {readingSub.label}
                  </Text>
                  <View style={{ width: 42 }} />
                </View>
                <Text style={{ fontFamily: 'monospace', fontSize: 15, fontWeight: '700', color: C.signText, marginBottom: 8 }}>
                  {readingSub.title}
                </Text>

                {/* thorough concept explanation */}
                <Text style={{ fontFamily: 'monospace', fontSize: 13, lineHeight: 21, color: C.signText, marginBottom: 14 }}>
                  {readingSub.explanation}
                </Text>

                {/* key formula / summary rule banner */}
                {readingSub.diagram.equation ? (
                  <View style={{ alignItems: 'center', marginBottom: 14 }}>
                    <View style={{ backgroundColor: 'rgba(230,194,138,0.85)', borderWidth: 3, borderColor: C.umberOutline, paddingHorizontal: 14, paddingVertical: 10, width: '100%' }}>
                      <Text style={{ fontFamily: 'monospace', fontSize: 16, fontWeight: '700', color: C.signText, letterSpacing: 1, textAlign: 'center' }}>
                        {readingSub.diagram.equation}
                      </Text>
                    </View>
                  </View>
                ) : null}

                {/* genuine useful key points */}
                {readingSub.keyPoints?.length ? (
                  <View
                    style={{
                      backgroundColor: 'rgba(255,247,230,0.82)',
                      borderWidth: 3,
                      borderColor: C.umberOutline,
                      padding: 12,
                      marginBottom: 14,
                    }}
                  >
                    <Text
                      style={{
                        fontFamily: 'monospace',
                        fontSize: 12,
                        fontWeight: '700',
                        color: C.timberDeep,
                        letterSpacing: 1,
                        marginBottom: 8,
                      }}
                    >
                      📌 KEY POINTS
                    </Text>
                    {readingSub.keyPoints.map((point, pi) => (
                      <View
                        key={pi}
                        style={{
                          flexDirection: 'row',
                          alignItems: 'flex-start',
                          marginBottom: pi === readingSub.keyPoints!.length - 1 ? 0 : 7,
                        }}
                      >
                        <View
                          style={{
                            width: 8,
                            height: 8,
                            backgroundColor: C.goldActive,
                            borderWidth: 1.5,
                            borderColor: C.umberOutline,
                            marginTop: 5,
                            marginRight: 8,
                          }}
                        />
                        <Text
                          style={{
                            flex: 1,
                            fontFamily: 'monospace',
                            fontSize: 12.5,
                            lineHeight: 19,
                            color: C.signText,
                          }}
                        >
                          {point}
                        </Text>
                      </View>
                    ))}
                  </View>
                ) : null}

                {/* concrete worked or real-life example */}
                {readingSub.example ? (
                  <View
                    style={{
                      backgroundColor: 'rgba(230,194,138,0.82)',
                      borderWidth: 3,
                      borderColor: C.timberDeep,
                      padding: 12,
                      marginBottom: 14,
                    }}
                  >
                    <Text
                      style={{
                        fontFamily: 'monospace',
                        fontSize: 11,
                        fontWeight: '700',
                        color: C.timberDeep,
                        letterSpacing: 1,
                        marginBottom: 5,
                      }}
                    >
                      💡 EXAMPLE
                    </Text>
                    <Text style={{ fontFamily: 'monospace', fontSize: 12.5, lineHeight: 19, color: C.signText }}>
                      {readingSub.example}
                    </Text>
                  </View>
                ) : null}

                {/* counting blocks — ONLY shown for actual early-math counting topics */}
                {shouldShowCountingBlocks(readingSub) ? (
                  <View style={{ alignItems: 'center', marginBottom: 12 }}>
                    {readingSub.diagram.dots!.map((count, gi) => (
                      <View key={gi} style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', marginBottom: 6 }}>
                        {Array.from({ length: Math.max(1, Math.min(12, count)) }, (_, di) => (
                          <View key={di} style={{ width: 14, height: 14, backgroundColor: C.water, borderWidth: 2, borderColor: C.umberOutline, marginRight: 5, marginBottom: 5 }} />
                        ))}
                      </View>
                    ))}
                  </View>
                ) : null}

                {readingSub.diagram.caption ? (
                  <Text style={{ fontFamily: 'monospace', fontSize: 12, lineHeight: 18, color: C.timberDeep, textAlign: 'center', marginBottom: 8 }}>
                    ✨ {readingSub.diagram.caption}
                  </Text>
                ) : null}

                <Text style={{ fontFamily: 'monospace', fontSize: 11, color: C.timberDeep, textAlign: 'center', marginTop: 6, marginBottom: 8 }}>
                  ✅ Scroll studied! Find the next one, or fight the boss when all are done.
                </Text>
              </ScrollView>
            </View>
          ) : null}
        </View>
      </Modal>
    </View>
  );
}
