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

import { useSafeInsets } from '../../components/AppSafeArea';
import { PixelGlyph } from '../../components/story/PixelGlyph';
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
import { fonts } from '../../theme/hudTheme';
import { Checkpoint } from '../../components/story/FantasyMapSprites';
import {
  AvatarVariant,
  directionFromJoystick,
  genderToSpriteVariant,
  SPRITE_MOVE_DEADZONE,
  SpriteDirection,
  WalkableSpriteAvatar,
} from '../../components/story/WalkableSpriteAvatar';
import type { AvatarConfig } from '../../constants/avatarSkins';
import { JoystickVector, PixelJoystick } from '../../components/story/PixelJoystick';
import { DwellProgress } from '../../components/story/DwellProgress';
import {
  CheckpointSpeechBubble,
  CheckpointWoodenSign,
  WoodenHeaderBoard,
} from '../../components/story/WoodenHeaderBoard';
import {
  computeSubchapterWorldMetrics,
  SubchapterWorldMapBackground,
  WorldPoint,
} from '../../components/story/ScrollableWorldMap';
import { StoryChapter, StorySubChapter } from '../../types/story';
import {
  allSubChaptersStudied,
  loadStoryData,
  markSubChapterStudied,
} from '../../services/storyService';
import { cleanNoteText } from '../../utils/cleanNoteText';

const DWELL_MS = 2000;
const AVATAR_SPEED_PX = 225;
const CHECKPOINT_RADIUS_PX = 48;
const BACK_ARROW_IMG = require('../../../assets/sign_button/back_arrow_button.png');
const PARCHMENT_SCROLL_IMG = require('../../../assets/background/parchment_scroll_pixel8.png');
const WIZARD_BOSS_IMG = require('../../../assets/sprites/wizard_front_clean.png');

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

/** Format "Chap 3: Coordination and Response" without duplicating a leading "Chapter 3:" in title. */
function formatChapterHeading(label: string, title: string): string {
  const cleanTitle = title
    .trim()
    .replace(/^(?:chapter|chap\.?|ch\.?|unit|lesson|module|part|bab)\s*[.-]?\s*\d+\s*[:.\-–—]?\s*/i, '')
    .trim();
  return cleanTitle ? `${label}: ${cleanTitle}` : label;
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
  avatarVariant = 'male',
  avatarConfig,
  onBack,
  onOpenBoss,
}: {
  mapId: string;
  chapter: StoryChapter;
  avatarVariant?: AvatarVariant;
  avatarConfig?: AvatarConfig;
  onBack: () => void;
  onOpenBoss: () => void;
}) {
  const safe = useSafeInsets();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const [subs, setSubs] = useState<StorySubChapter[]>(chapter.subChapters);
  const [bossDefeated, setBossDefeated] = useState(Boolean(chapter.bossDefeated));
  const [viewportHeight, setViewportHeight] = useState(Math.max(400, windowHeight - 100));
  const [readingSub, setReadingSub] = useState<StorySubChapter | null>(null);
  const [bossHint, setBossHint] = useState<string | null>(null);
  // The how-to hint covers the map, so it fades after a few seconds.
  const [hintOn, setHintOn] = useState(true);
  useEffect(() => {
    const t = setTimeout(() => setHintOn(false), 6000);
    return () => clearTimeout(t);
  }, []);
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

  // Sub-chapter checkpoints sit directly on the wooden study tables of
  // subchapterRoadmap.png; Boss Gate sits on the grand green rug at the bottom.
  const metrics = useMemo(
    () => computeSubchapterWorldMetrics(windowWidth, subs.length),
    [windowWidth, subs.length],
  );
  const subPoints = metrics.points;
  const bossSpot: WorldPoint = useMemo(
    () => metrics.bossPoint ?? { x: Math.round(metrics.worldWidth * 0.5), y: metrics.worldHeight - 80 },
    [metrics.bossPoint, metrics.worldWidth, metrics.worldHeight],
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

  // ---- Continuous analog joystick movement + 4-directional walk cycle + camera follow ----
  const vectorRef = useRef<JoystickVector>({ dx: 0, dy: 0, magnitude: 0 });
  const frameRef = useRef<number | null>(null);
  const lastFrameRef = useRef<number>(0);
  const [facing, setFacing] = useState<SpriteDirection>('down');
  const [walkFrame, setWalkFrame] = useState<number>(0);
  const [isMoving, setIsMoving] = useState<boolean>(false);
  const facingRef = useRef<SpriteDirection>('down');
  const walkPhaseRef = useRef<number>(0);
  const walkFrameRef = useRef<number>(0);
  const isMovingRef = useRef<boolean>(false);

  useEffect(() => {
    const tick = (t: number) => {
      const dt = lastFrameRef.current ? Math.min(64, t - lastFrameRef.current) : 16;
      lastFrameRef.current = t;
      const v = vectorRef.current;

      if (v.magnitude > SPRITE_MOVE_DEADZONE) {
        if (!isMovingRef.current) {
          isMovingRef.current = true;
          setIsMoving(true);
        }
        const m = metricsRef.current;
        const step = AVATAR_SPEED_PX * v.magnitude * (dt / 1000);
        const cur = avatarPosRef.current;
        const nx = clamp(cur.x + v.dx * step, 26, m.worldWidth - 26);
        const ny = clamp(cur.y + v.dy * step, 88, m.worldHeight - 40);
        const nextPos = { x: nx, y: ny };
        avatarPosRef.current = nextPos;
        setAvatar(nextPos);

        const nextDir = directionFromJoystick(v.dx, v.dy, v.magnitude, facingRef.current);
        if (nextDir !== facingRef.current) {
          facingRef.current = nextDir;
          setFacing(nextDir);
        }

        const fps = 4.5 + 4.5 * v.magnitude;
        walkPhaseRef.current = (walkPhaseRef.current + (dt / 1000) * fps) % 4;
        const nextFrame = Math.floor(walkPhaseRef.current) % 4;
        if (nextFrame !== walkFrameRef.current) {
          walkFrameRef.current = nextFrame;
          setWalkFrame(nextFrame);
        }

        const vh = viewportHeightRef.current;
        const maxScroll = Math.max(0, m.worldHeight - vh);
        const targetY = clamp(ny - vh * 0.45, 0, maxScroll);
        const ease = Math.min(1, dt * 0.015);
        cameraYRef.current = cameraYRef.current + (targetY - cameraYRef.current) * ease;
        scrollRef.current?.scrollTo({ y: cameraYRef.current, animated: false });
      } else {
        if (isMovingRef.current) {
          isMovingRef.current = false;
          setIsMoving(false);
        }
        if (walkFrameRef.current !== 0) {
          walkPhaseRef.current = 0;
          walkFrameRef.current = 0;
          setWalkFrame(0);
        }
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
                  `Boss locked! Study all ${(fresh ?? chapter).subChapters.length} scrolls first (${done} done).`,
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
          {/* Cozy library study-hall background (subchapterRoadmap.png) */}
          <SubchapterWorldMapBackground metrics={metrics} />

          {/* Sub-chapter checkpoints placed directly on the wooden study tables */}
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
                  left: spot.x - 86,
                  top: spot.y - 42,
                  width: 172,
                  alignItems: 'center',
                  zIndex: inZone ? 16 : 10,
                }}
              >
                {inZone ? (
                  <View
                    pointerEvents="none"
                    style={{
                      position: 'absolute',
                      top: -10,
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
                <CheckpointWoodenSign
                  label={s.label}
                  darken={darken}
                  minWidth={98}
                />
                <View style={{ marginTop: 3 }}>
                  <Checkpoint state={state} size={28} />
                </View>
                <View style={{ marginTop: 3 }}>
                  <CheckpointSpeechBubble text={s.title} />
                </View>
              </View>
            );
          })}

          {/* Boss gate (wizard standing on the green carpet at the bottom) */}
          <View
            style={{
              position: 'absolute',
              left: bossSpot.x - 68,
              top: bossSpot.y - 74,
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
                  top: 4,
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
            <Image
              source={WIZARD_BOSS_IMG}
              resizeMode="contain"
              style={{ width: 54, height: 82 }}
            />
            <View style={{ marginTop: 2 }}>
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
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <PixelGlyph name={bossDefeated ? 'crown' : bossUnlocked ? 'sword' : 'lock'} size={16} style={{ marginRight: 5 }} />
                  <Text
                  style={{
                    fontFamily: fonts.px,
                    fontSize: 12.5,
                    fontWeight: '700',
                    color: bossDefeated ? C.signText : C.pathCream,
                  }}
                >
                  {bossDefeated ? 'BOSS DEFEATED' : 'BOSS (Quiz)'}
                </Text>
                </View>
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

          {/* Player avatar (foot-anchored 4-dir sprite following Settings avatar choice) */}
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              left: avatar.x - 32,
              top: avatar.y - 46,
              zIndex: 20,
            }}
          >
            <WalkableSpriteAvatar
              variant={avatarConfig ? genderToSpriteVariant(avatarConfig.variant) : avatarVariant}
              skinId={avatarConfig?.skinId}
              direction={facing}
              frameIndex={walkFrame}
              isMoving={isMoving}
              size={64}
            />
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

        <WoodenHeaderBoard
          title={formatChapterHeading(chapter.label, chapter.title)}
          subtitle={`${studiedCount}/${subs.length} scrolls studied${bossUnlocked ? ' · Boss ready!' : ''}`}
          titleSize={13}
          style={{ marginHorizontal: 10 }}
        />
        <View style={{ width: 48 }} />
      </View>

      {/* Fixed Bottom-Left Hint Pill */}
      <View
        pointerEvents="none"
        style={{
          opacity: (hintOn || Boolean(bossHint)) ? 1 : 0,
          position: 'absolute',
          left: 12,
          right: 80,
          bottom: 16,
          backgroundColor: 'rgba(59,34,22,0.88)',
          borderWidth: 2,
          borderColor: bossHint ? C.goldActive : C.parchment,
          paddingVertical: 6,
          paddingHorizontal: 10,
          zIndex: 28,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <PixelGlyph name={bossHint ? 'lock' : bossUnlocked ? 'sword' : 'controller'} size={18} style={{ marginRight: 6 }} />
          <Text style={{ flex: 1, fontFamily: fonts.px, fontSize: 12.5, color: C.pathCream }} numberOfLines={3}>
            {bossHint ??
              (bossUnlocked
                ? 'Boss unlocked — walk to the bottom monster and stand 2s to fight!'
                : 'Stand on a scroll sign for 2s to study · Beat the boss at the end')}
          </Text>
        </View>
        <Text style={{ fontFamily: fonts.px, fontSize: 11, color: C.parchment, marginTop: 3 }}>
          AI can make mistakes, check important information.
        </Text>
      </View>

      {/* Fixed On-Screen Analog Joystick (positioned cleanly above the AI Mentor button) */}
      <View style={{ position: 'absolute', right: 16, bottom: 86, zIndex: 35 }}>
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
            paddingTop: safe.top,
            paddingBottom: safe.bottom,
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
                  <Text style={{ flex: 1, textAlign: 'center', fontFamily: fonts.px, fontSize: 20, fontWeight: '700', color: C.signText }}>
                    {readingSub.label}
                  </Text>
                  <View style={{ width: 42 }} />
                </View>
                <Text style={{ fontFamily: fonts.px, fontSize: 15, fontWeight: '700', color: C.signText, marginBottom: 8 }}>
                  {cleanNoteText(readingSub.title)}
                </Text>

                {/* kid explanation */}
                <Text style={{ fontFamily: fonts.px, fontSize: 13, lineHeight: 20, color: C.signText, marginBottom: 14 }}>
                  {cleanNoteText(readingSub.explanation)}
                </Text>

                {/* key formula / summary rule banner */}
                {readingSub.diagram.equation ? (
                  <View style={{ alignItems: 'center', marginBottom: 12 }}>
                    <View style={{ backgroundColor: C.parchment, borderWidth: 3, borderColor: C.umberOutline, paddingHorizontal: 14, paddingVertical: 10, width: '100%' }}>
                      <Text style={{ fontFamily: fonts.px, fontSize: 17, fontWeight: '700', color: C.signText, letterSpacing: 1, textAlign: 'center' }}>
                        {cleanNoteText(readingSub.diagram.equation)}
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
                    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
<PixelGlyph name="pin" size={16} style={{ marginRight: 6 }} />
<Text
                      style={{
                        fontFamily: fonts.px,
                        fontSize: 12,
                        fontWeight: '700',
                        color: C.timberDeep,
                        letterSpacing: 1,
                        marginBottom: 8,
                      }}
                    >
                      KEY POINTS
                    </Text>
</View>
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
                            fontFamily: fonts.px,
                            fontSize: 12.5,
                            lineHeight: 19,
                            color: C.signText,
                          }}
                        >
                          {cleanNoteText(point)}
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
                    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
<PixelGlyph name="bulb" size={16} style={{ marginRight: 6 }} />
<Text
                      style={{
                        fontFamily: fonts.px,
                        fontSize: 12.5,
                        fontWeight: '700',
                        color: C.timberDeep,
                        letterSpacing: 1,
                        marginBottom: 5,
                      }}
                    >
                      EXAMPLE
                    </Text>
</View>
                    <Text style={{ fontFamily: fonts.px, fontSize: 12.5, lineHeight: 19, color: C.signText }}>
                      {cleanNoteText(readingSub.example)}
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
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginBottom: 8 }}>
                    <PixelGlyph name="sparkle" size={16} style={{ marginRight: 6 }} />
                    <Text style={{ flexShrink: 1, fontFamily: fonts.px, fontSize: 12.5, color: C.timberDeep, textAlign: 'center' }}>
                      {cleanNoteText(readingSub.diagram.caption)}
                    </Text>
                  </View>
                ) : null}

                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: 6, marginBottom: 8 }}>
                  <PixelGlyph name="check" size={16} style={{ marginRight: 6 }} />
                  <Text style={{ flexShrink: 1, fontFamily: fonts.px, fontSize: 12, color: C.timberDeep, textAlign: 'center' }}>
                    Scroll studied! Find the next one, or fight the boss when all are done.
                  </Text>
                </View>
                <Pressable
                  onPress={closeScroll}
                  accessibilityRole="button"
                  accessibilityLabel="Close scroll"
                  style={({ pressed }) => ({
                    alignSelf: 'center',
                    marginTop: 4,
                    marginBottom: 6,
                    paddingHorizontal: 22,
                    paddingVertical: 10,
                    backgroundColor: C.goldActive,
                    borderWidth: 3,
                    borderColor: C.umberOutline,
                    opacity: pressed ? 0.8 : 1,
                    transform: [{ scale: pressed ? 0.96 : 1 }],
                  })}
                >
                  <Text style={{ fontFamily: fonts.px, fontSize: 13, fontWeight: '700', color: C.signText, letterSpacing: 1 }}>
                    BACK TO MAP
                  </Text>
                </Pressable>
              </ScrollView>
            </View>
          ) : null}
        </View>
      </Modal>
    </View>
  );
}
