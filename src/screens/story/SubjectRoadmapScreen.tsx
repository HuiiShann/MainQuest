/**
 * SubjectRoadmapScreen — Sketch 2: full-screen scrollable fantasy world map for
 * one subject using the tall vertical pixel-art autumn map image.
 *
 * - Full device width (`useWindowDimensions`) with dynamic tall vertical world
 *   height (~2480px+ growing automatically as chapter count scales).
 * - Analog joystick and Back / Title / + HUD controls stay fixed on screen
 *   while the avatar walks freely in world `(x, y)` coordinates.
 * - Camera smoothly auto-follows the avatar up and down the ScrollView.
 * - Chapter checkpoints are placed dynamically along the winding dirt trail
 *   from top to bottom with guaranteed non-overlapping vertical spacing.
 * - Standing inside a checkpoint's forgiving zone for 2 seconds smoothly
 *   darkens its signboard and enters the Sub-Chapter Roadmap.
 * - `+` supports Gemini native PDF scanning (digital + scanned PDFs), photos,
 *   and pasted chapter notes without producing empty or duplicate chapters.
 */

import { useSafeInsets } from '../../components/AppSafeArea';
import { PixelGlyph } from '../../components/story/PixelGlyph';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { PixelButton } from '../../components/PixelCard';
import { useNotice } from '../../components/PixelNoticeModal';
import { AnimatedPixelHourglass } from '../../components/PixelStatIcons';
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
import { PixelJoystick, JoystickVector } from '../../components/story/PixelJoystick';
import { DwellProgress } from '../../components/story/DwellProgress';
import {
  CheckpointSpeechBubble,
  CheckpointWoodenSign,
  WoodenHeaderBoard,
} from '../../components/story/WoodenHeaderBoard';
import {
  computeWorldMetrics,
  ScrollableWorldMapBackground,
  WorldPoint,
} from '../../components/story/ScrollableWorldMap';
import { StoryChapter, SubjectMap } from '../../types/story';
import { appendChapters, loadStoryData } from '../../services/storyService';
import { parseTextbookContent } from '../../services/storyAi';
import { detectChapterHints, extractPdf } from '../../services/fileExtract';

const DWELL_MS = 2000;
/** Walking speed in world pixels per second at full joystick deflection. */
const AVATAR_SPEED_PX = 225;
/** Generous forgiving checkpoint trigger radius in world pixels. */
const CHECKPOINT_RADIUS_PX = 54;
const BACK_ARROW_IMG = require('../../../assets/sign_button/back_arrow_button.png');
const PLUS_BUTTON_IMG = require('../../../assets/sign_button/plus_button.png');
const CROWN_IMG = require('../../../assets/UI_emoji/01_crown.png');
const OLD_SCRIPT_IMG = require('../../../assets/UI_emoji/old_script.png');
const CAMERA_IMG = require('../../../assets/UI_emoji/camera.png');
const PICTURE_IMG = require('../../../assets/UI_emoji/picture.png');
const HAMMER_IMG = require('../../../assets/UI_emoji/02_hammer.png');
const RED_CLOSE_IMG = require('../../../assets/sign_button/04_red_square_close.png');
const RED_X_IMG = require('../../../assets/sign_button/05_red_x_transparent.png');

interface UploadState {
  visible: boolean;
  parsing: boolean;
  statusText?: string;
}

interface PickedPdfInfo {
  name: string;
  description: string;
  uri?: string;
  sizeBytes?: number;
  base64?: string;
  extractedText: string;
  chapterHints: string[];
}

interface SelectedPhoto {
  id: string;
  base64: string;
  uri?: string;
  label: string;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function SubjectRoadmapScreen({
  map,
  avatarVariant = 'male',
  avatarConfig,
  onBack,
  onEnterChapter,
}: {
  map: SubjectMap;
  avatarVariant?: AvatarVariant;
  avatarConfig?: AvatarConfig;
  onBack: () => void;
  onEnterChapter: (chapter: StoryChapter) => void;
}) {
  const safe = useSafeInsets();
  const { notice, noticeElement } = useNotice();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const [chapters, setChapters] = useState<StoryChapter[]>(() =>
    map.chapters.filter((c) => c.subChapters.length > 0 || (c.quiz?.length ?? 0) > 0),
  );
  const [viewportHeight, setViewportHeight] = useState(Math.max(400, windowHeight - 100));
  const [upload, setUpload] = useState<UploadState>({ visible: false, parsing: false });
  const [typedNotes, setTypedNotes] = useState('');
  const [photos, setPhotos] = useState<SelectedPhoto[]>([]);
  const [pdfInfo, setPdfInfo] = useState<PickedPdfInfo | null>(null);
  const [scanNotice, setScanNotice] = useState<{
    title: string;
    message: string;
    flaggedPhotos?: string[];
    flaggedPdf?: boolean;
    reopenSheet?: boolean;
  } | null>(null);

  // Sync latest saved progress (studied scrolls / boss defeated) on mount.
  // The how-to hint covers the map, so it fades after a few seconds.
  const [hintOn, setHintOn] = useState(true);
  useEffect(() => {
    const t = setTimeout(() => setHintOn(false), 6000);
    return () => clearTimeout(t);
  }, []);
  useEffect(() => {
    let active = true;
    void loadStoryData().then((d) => {
      if (!active) return;
      const fresh = d.maps.find((m) => m.id === map.id);
      if (fresh) {
        setChapters(
          fresh.chapters.filter((c) => c.subChapters.length > 0 || (c.quiz?.length ?? 0) > 0),
        );
      }
    });
    return () => {
      active = false;
    };
  }, [map.id]);

  // Compute tall world geometry + evenly spaced winding-trail chapter checkpoints.
  const metrics = useMemo(
    () => computeWorldMetrics(windowWidth, chapters.length),
    [windowWidth, chapters.length],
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

  // Clamp avatar inside world bounds if screen width/world height changes.
  useEffect(() => {
    const clamped: WorldPoint = {
      x: clamp(avatarPosRef.current.x, 26, metrics.worldWidth - 26),
      y: clamp(avatarPosRef.current.y, 88, metrics.worldHeight - 40),
    };
    avatarPosRef.current = clamped;
    setAvatar(clamped);
  }, [metrics.worldWidth, metrics.worldHeight]);

  // ScrollView + auto-following camera refs.
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView> | null>(null);
  const cameraYRef = useRef(0);

  // Dwell state for the 2-second signboard darkening trigger.
  const dwellRef = useRef<{ chapterId: string; start: number } | null>(null);
  const [dwell, setDwell] = useState<{ chapterId: string; progress: number } | null>(null);
  const dwellTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const [nearChapterId, setNearChapterId] = useState<string | null>(null);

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

        // Update facing direction using dominant joystick axis.
        const nextDir = directionFromJoystick(v.dx, v.dy, v.magnitude, facingRef.current);
        if (nextDir !== facingRef.current) {
          facingRef.current = nextDir;
          setFacing(nextDir);
        }

        // Advance walk cycle smoothly (~5..9 fps scaling with stick deflection).
        const fps = 4.5 + 4.5 * v.magnitude;
        walkPhaseRef.current = (walkPhaseRef.current + (dt / 1000) * fps) % 4;
        const nextFrame = Math.floor(walkPhaseRef.current) % 4;
        if (nextFrame !== walkFrameRef.current) {
          walkFrameRef.current = nextFrame;
          setWalkFrame(nextFrame);
        }

        // Smoothly pan ScrollView so avatar stays centered vertically while walking.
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
          // Hold clean idle/standing frame facing the last direction moved.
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

  /** Zero velocity on joystick release without cancelling an active dwell. */
  const haltVelocity = useCallback(() => {
    vectorRef.current = { dx: 0, dy: 0, magnitude: 0 };
  }, []);

  /** Cancel an in-progress checkpoint dwell without touching held velocity. */
  const cancelDwell = useCallback(() => {
    dwellRef.current = null;
    setDwell(null);
    if (dwellTimer.current) {
      clearInterval(dwellTimer.current);
      dwellTimer.current = null;
    }
  }, []);

  // Forgiving checkpoint trigger zone & 2-second signboard darkening detector.
  useEffect(() => {
    let nearId: string | null = null;
    let bestDist = Infinity;
    metrics.points.forEach((spot, i) => {
      const ch = chapters[i];
      if (!ch) return;
      const dist = Math.hypot(avatar.x - spot.x, avatar.y - spot.y);
      if (dist <= CHECKPOINT_RADIUS_PX && dist < bestDist) {
        bestDist = dist;
        nearId = ch.id;
      }
    });

    setTimeout(() => setNearChapterId(nearId), 0);

    if (!nearId) {
      // Walked out early — reset darkening/dwell while keeping held joystick motion.
      setTimeout(cancelDwell, 0);
      return;
    }

    if (dwellRef.current?.chapterId !== nearId) {
      dwellRef.current = { chapterId: nearId, start: Date.now() };
      if (dwellTimer.current) clearInterval(dwellTimer.current);
      dwellTimer.current = setInterval(() => {
        const dwellState = dwellRef.current;
        if (!dwellState) return;
        const progress = Math.min(1, (Date.now() - dwellState.start) / DWELL_MS);
        setDwell({ chapterId: dwellState.chapterId, progress });
        if (progress >= 1) {
          cancelDwell();
          haltVelocity();
          const ch = chapters.find((c) => c.id === dwellState.chapterId);
          if (ch) onEnterChapter(ch);
        }
      }, 50);
    }
  }, [avatar, chapters, metrics.points, onEnterChapter, cancelDwell, haltVelocity]);

  // Cleanup timers/velocity on unmount.
  useEffect(() => {
    return () => {
      haltVelocity();
      cancelDwell();
    };
  }, [haltVelocity, cancelDwell]);

  // ---- Upload append flow (Gemini native PDF + local fallback + photo) ----
  const pickPdf = async () => {
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: 'application/pdf',
        copyToCacheDirectory: true,
      });
      if (res.canceled || !res.assets?.[0]) return;
      const asset = res.assets[0];
      const extracted = await extractPdf({ uri: asset.uri, name: asset.name, size: asset.size });
      const hints = detectChapterHints(extracted.text);
      setPdfInfo({
        name: extracted.fileName ?? asset.name ?? 'textbook.pdf',
        description: extracted.description,
        uri: extracted.pdfUri ?? asset.uri,
        sizeBytes: extracted.sizeBytes ?? asset.size,
        base64: extracted.pdfBase64,
        extractedText: extracted.text,
        chapterHints: hints,
      });
    } catch {
      notice('PICK FAILED', 'Could not read that PDF. Try another file or snap a photo instead.', 'error');
    }
  };

  const snapPhoto = async () => {
    try {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      let res = await ImagePicker.launchCameraAsync({ quality: 0.5, base64: true, exif: false });
      if (res.canceled && !permission.granted) {
        res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.5, base64: true });
      }
      if (res.canceled || !res.assets?.[0]?.base64) return;
      const asset = res.assets[0];
      setPhotos((prev) => [
        ...prev,
        {
          id: `snap-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          base64: asset.base64!,
          uri: asset.uri,
          label: asset.fileName || `Photo ${prev.length + 1}`,
        },
      ]);
    } catch {
      notice('SNAP FAILED', 'Could not capture photo. Try again.', 'error');
    }
  };

  const pickPictures = async () => {
    try {
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsMultipleSelection: true,
        orderedSelection: true,
        selectionLimit: 0,
        quality: 0.5,
        base64: true,
      });
      if (res.canceled || !res.assets?.length) return;
      const validAssets = res.assets.filter((a) => Boolean(a.base64));
      if (validAssets.length === 0) {
        notice('PICK FAILED', 'Could not read image data from the selected pictures.', 'error');
        return;
      }
      setPhotos((prev) => [
        ...prev,
        ...validAssets.map((a, idx) => ({
          id: `pic-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
          base64: a.base64!,
          uri: a.uri,
          label: a.fileName || `Picture ${prev.length + idx + 1}`,
        })),
      ]);
    } catch {
      notice('PICK FAILED', 'Could not pick pictures. Try again.', 'error');
    }
  };

  const removePdf = () => {
    setPdfInfo(null);
  };

  const removePhoto = (photoId: string) => {
    setPhotos((prev) => prev.filter((p) => p.id !== photoId));
  };

  const confirmUpload = async () => {
    if (!typedNotes.trim() && photos.length === 0 && !pdfInfo) {
      notice('CONTENT NEEDED', 'Type notes, pick a PDF, snap a page, or choose pictures first.', 'error');
      return;
    }
    setUpload({
      visible: true,
      parsing: true,
      statusText:
        photos.length > 1
          ? `Scanning ${photos.length} textbook photos…`
          : 'Preparing textbook…',
    });
    try {
      const combinedNotes = [typedNotes.trim(), pdfInfo?.extractedText?.trim() ?? '']
        .filter(Boolean)
        .join('\n\n');
      const photoBase64List = photos.map((p) => p.base64);
      const photoLabelList = photos.map((p, idx) => p.label || `Photo ${idx + 1}`);
      const outcome = await parseTextbookContent(
        map.subject,
        combinedNotes,
        photoBase64List.length > 0 ? photoBase64List : undefined,
        pdfInfo?.description,
        pdfInfo?.chapterHints ?? [],
        pdfInfo
          ? {
              uri: pdfInfo.uri,
              fileName: pdfInfo.name,
              sizeBytes: pdfInfo.sizeBytes,
              base64: pdfInfo.base64,
            }
          : undefined,
        (_pct, text) => setUpload({ visible: true, parsing: true, statusText: text }),
        photoLabelList.length > 0 ? photoLabelList : undefined,
      );
      if (outcome.chapters.length === 0) {
        setUpload({ visible: true, parsing: false });
        const photoList = outcome.noTextPhotos?.join(', ');
        const msg = photoList
          ? `No text was detected in: ${photoList}.\n\nPlease retake clear photo(s) that show readable text.`
          : outcome.failureReason ?? 'No readable text was detected in your upload. Please retake.';
        setScanNotice({
          title: 'NO TEXT DETECTED',
          message: msg,
          flaggedPhotos: outcome.noTextPhotos,
          flaggedPdf: outcome.noTextPdf,
          reopenSheet: false,
        });
        return;
      }
      await appendChapters(
        map.id,
        outcome.chapters.map((c) => ({ ...c, id: undefined as never })),
      );
      const d = await loadStoryData();
      const fresh = d.maps.find((m) => m.id === map.id);
      if (fresh) {
        setChapters(
          fresh.chapters.filter((c) => c.subChapters.length > 0 || (c.quiz?.length ?? 0) > 0),
        );
      }
      setUpload({ visible: false, parsing: false });
      setTypedNotes('');
      setPhotos([]);
      setPdfInfo(null);
      if (outcome.noTextPhotos?.length) {
        setScanNotice({
          title: 'SOME PHOTOS HAD NO TEXT',
          message: `${outcome.chapters.length} chapter(s) added, but no text was detected in: ${outcome.noTextPhotos.join(', ')}.\n\nTap RETAKE if you want to re-upload those photo(s).`,
          flaggedPhotos: outcome.noTextPhotos,
          reopenSheet: true,
        });
      } else {
        notice(
          'CHAPTERS ADDED!',
          `${outcome.chapters.length} chapter(s) added to the ${map.subject} roadmap.`,
          'success',
        );
      }
    } catch {
      setUpload({ visible: false, parsing: false });
      notice('FORGE FAILED', 'Could not parse the textbook content. Try again.', 'error');
    }
  };

  const topHeaderInset =
    Platform.OS === 'android' ? Math.max(8, Math.round((StatusBar.currentHeight ?? 0) * 0.25)) : 10;

  return (
    <View
      style={{ flex: 1, backgroundColor: C.mossDeep }}
      onLayout={(e) => {
        const h = e.nativeEvent.layout.height;
        if (h > 0) setViewportHeight(h);
      }}
    >
      {/* Scrollable tall pixel-art world */}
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
          // Keep camera ref in sync when the player manually swipes to look ahead.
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
          {/* Tall vertical pixel-art map image background */}
          <ScrollableWorldMapBackground metrics={metrics} />

          {/* Empty state notice if all chapters were empty/removed */}
          {chapters.length === 0 ? (
            <View
              style={{
                position: 'absolute',
                top: 250,
                left: 24,
                right: 24,
                backgroundColor: 'rgba(230,194,138,0.95)',
                borderWidth: 3,
                borderColor: C.umberOutline,
                padding: 14,
                alignItems: 'center',
                zIndex: 12,
              }}
            >
              <Text
                style={{
                  fontFamily: fonts.px,
                  fontSize: 13,
                  fontWeight: '700',
                  color: C.signText,
                  textAlign: 'center',
                }}
              >
                No chapters yet! Tap + at the top-right to scan a PDF, photo, or notes.
              </Text>
            </View>
          ) : null}

          {/* Dynamic chapter checkpoints spaced along the vertical trail */}
          {metrics.points.map((spot, i) => {
            const ch = chapters[i];
            if (!ch) return null;
            const state = ch.bossDefeated ? 'done' : allStudied(ch) ? 'active' : 'unlocked';
            const inZone = nearChapterId === ch.id;
            const dwellProgress = dwell?.chapterId === ch.id ? dwell.progress : 0;
            // Smoothly darken the wooden signboard 0 -> 82% over 2000ms.
            const darken = inZone ? Math.min(0.82, dwellProgress * 0.82) : 0;
            const plaqueText = ch.topics[0] || ch.title;

            return (
              <View
                key={ch.id}
                style={{
                  position: 'absolute',
                  left: spot.x - 86,
                  top: spot.y - 44,
                  width: 172,
                  alignItems: 'center',
                  zIndex: inZone ? 16 : 10,
                }}
              >
                {/* Forgiving trigger zone ring — highlights when avatar stands inside */}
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

                {dwell?.chapterId === ch.id ? <DwellProgress progress={dwellProgress} /> : null}

                {/* Standable woodenBoard.png signboard with smooth 2000ms darkening */}
                <CheckpointWoodenSign
                  label={ch.label}
                  badge={ch.bossDefeated ? CROWN_IMG : undefined}
                  darken={darken}
                  minWidth={108}
                />

                <View style={{ marginTop: 4 }}>
                  <Checkpoint state={state} />
                </View>

                {/* Speech bubble description (short or long PNG with wrapping) */}
                {plaqueText ? (
                  <View style={{ marginTop: 4 }}>
                    <CheckpointSpeechBubble text={plaqueText} />
                  </View>
                ) : null}
              </View>
            );
          })}

          {/* Player avatar in world pixel coordinates (foot-anchored 4-dir sprite) */}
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

      {/* Fixed Top HUD bar: aligned Back (top-left), Roadmap banner, + (top-right) */}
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
          accessibilityLabel="Back to Choose Map"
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
          title={`${map.subject} Roadmap`}
          subtitle={`${chapters.length} ${chapters.length === 1 ? 'chapter' : 'chapters'} · walk down the trail`}
          titleSize={15}
          style={{ marginHorizontal: 10 }}
        />

        <Pressable
          onPress={() => setUpload({ visible: true, parsing: false })}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel="Add Chapter PDF or Photo"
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
            source={PLUS_BUTTON_IMG}
            resizeMode="contain"
            style={{ width: 48, height: 48 }}
          />
        </Pressable>
      </View>

      {/* Fixed Bottom-Left Hint Pill */}
      <View
        pointerEvents="none"
        style={{
          opacity: hintOn ? 1 : 0,
          position: 'absolute',
          left: 12,
          right: 80,
          bottom: 16,
          backgroundColor: 'rgba(59,34,22,0.86)',
          borderWidth: 2,
          borderColor: C.parchment,
          paddingVertical: 6,
          paddingHorizontal: 10,
          zIndex: 28,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <PixelGlyph name="controller" size={18} style={{ marginRight: 6 }} />
          <Text style={{ flex: 1, fontFamily: fonts.px, fontSize: 12.5, color: C.pathCream }} numberOfLines={2}>
            Hold joystick to walk · Stand 2s on a Chap sign to enter · Crown = boss beaten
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

      {/* Upload-append modal */}
      <Modal visible={upload.visible} transparent animationType="slide">
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1, backgroundColor: 'rgba(20,10,4,0.9)', justifyContent: 'flex-end' }}>
          {/* Scrollable so the keyboard can never hide the buttons: the sheet shrinks and
              the child can scroll to Forge / Cancel while typing. */}
          <ScrollView
            style={{ flexGrow: 0, maxHeight: '92%', backgroundColor: C.parchment, borderWidth: 4, borderColor: C.umberOutline }}
            contentContainerStyle={{ padding: 16, paddingBottom: 16 + safe.bottom }}
            keyboardShouldPersistTaps="handled"
            nestedScrollEnabled
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 10 }}>
              <PixelGlyph name="plus" size={20} style={{ marginRight: 8 }} />
              <Text style={{ flex: 1, fontFamily: fonts.px, fontSize: 16, fontWeight: '700', color: C.signText }}>
                ADD CHAPTERS TO {map.subject.toUpperCase()}
              </Text>
            </View>
            <TextInput
              value={typedNotes}
              onChangeText={setTypedNotes}
              multiline
              scrollEnabled
              maxLength={120_000}
              placeholder="Paste textbook chapter content here (or attach PDF/photo below)..."
              placeholderTextColor={C.timberDeep}
              style={{
                fontFamily: fonts.px,
                fontSize: 13,
                minHeight: 80,
                maxHeight: 140,
                textAlignVertical: 'top',
                backgroundColor: '#FFF7E6',
                borderWidth: 3,
                borderColor: C.timberDeep,
                color: C.signText,
                padding: 10,
                marginBottom: 10,
              }}
            />
            <View style={{ flexDirection: 'row', marginBottom: 10 }}>
              <Pressable
                onPress={pickPdf}
                disabled={upload.parsing}
                accessibilityRole="button"
                accessibilityLabel="Pick PDF"
                style={({ pressed }) => ({
                  flex: 1,
                  marginRight: 6,
                  minHeight: 44,
                  paddingHorizontal: 6,
                  borderRadius: 8,
                  backgroundColor: C.timber,
                  borderWidth: 2,
                  borderColor: C.umberOutline,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  opacity: upload.parsing ? 0.6 : 1,
                  transform: [{ translateY: pressed && !upload.parsing ? 2 : 0 }],
                })}
              >
                <Image source={OLD_SCRIPT_IMG} resizeMode="contain" style={{ width: 16, height: 16, marginRight: 5 }} />
                <Text style={{ fontFamily: fonts.px, fontSize: 12, fontWeight: '700', color: C.signText }} numberOfLines={1}>
                  PDF
                </Text>
              </Pressable>

              <Pressable
                onPress={snapPhoto}
                disabled={upload.parsing}
                accessibilityRole="button"
                accessibilityLabel="Snap photo"
                style={({ pressed }) => ({
                  flex: 1,
                  marginRight: 6,
                  minHeight: 44,
                  paddingHorizontal: 6,
                  borderRadius: 8,
                  backgroundColor: C.timber,
                  borderWidth: 2,
                  borderColor: C.umberOutline,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  opacity: upload.parsing ? 0.6 : 1,
                  transform: [{ translateY: pressed && !upload.parsing ? 2 : 0 }],
                })}
              >
                <Image source={CAMERA_IMG} resizeMode="contain" style={{ width: 16, height: 16, marginRight: 5 }} />
                <Text style={{ fontFamily: fonts.px, fontSize: 12, fontWeight: '700', color: C.signText }} numberOfLines={1}>
                  SNAP
                </Text>
              </Pressable>

              <Pressable
                onPress={pickPictures}
                disabled={upload.parsing}
                accessibilityRole="button"
                accessibilityLabel="Pick multiple pictures"
                style={({ pressed }) => ({
                  flex: 1,
                  minHeight: 44,
                  paddingHorizontal: 6,
                  borderRadius: 8,
                  backgroundColor: C.timber,
                  borderWidth: 2,
                  borderColor: C.umberOutline,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  opacity: upload.parsing ? 0.6 : 1,
                  transform: [{ translateY: pressed && !upload.parsing ? 2 : 0 }],
                })}
              >
                <Image source={PICTURE_IMG} resizeMode="contain" style={{ width: 16, height: 16, marginRight: 5 }} />
                <Text style={{ fontFamily: fonts.px, fontSize: 12, fontWeight: '700', color: C.signText }} numberOfLines={1}>
                  PICTURE
                </Text>
              </Pressable>
            </View>
            {pdfInfo ? (
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  backgroundColor: '#FFF7E6',
                  borderWidth: 2,
                  borderColor: C.timberDeep,
                  paddingHorizontal: 8,
                  paddingVertical: 5,
                  marginBottom: 6,
                }}
              >
                <Image source={OLD_SCRIPT_IMG} resizeMode="contain" style={{ width: 16, height: 16, marginRight: 6 }} />
                <Text style={{ flex: 1, fontFamily: fonts.px, fontSize: 12.5, color: C.signText }} numberOfLines={1}>
                  {pdfInfo.description}
                </Text>
                {!upload.parsing ? (
                  <Pressable
                    onPress={removePdf}
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel="Remove selected PDF"
                    style={({ pressed }) => ({ marginLeft: 6, opacity: pressed ? 0.65 : 1 })}
                  >
                    <Image source={RED_X_IMG} resizeMode="contain" style={{ width: 20, height: 20 }} />
                  </Pressable>
                ) : null}
              </View>
            ) : null}
            {photos.length > 0 ? (
              <View style={{ marginBottom: 8 }}>
                {photos.length > 1 ? (
                  <Text style={{ fontFamily: fonts.px, fontSize: 12.5, fontWeight: '700', color: C.timberDeep, marginBottom: 4 }}>
                    {photos.length} photos selected
                  </Text>
                ) : null}
                <ScrollView style={{ maxHeight: 132 }} nestedScrollEnabled>
                  {photos.map((photo, idx) => (
                    <View
                      key={photo.id}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        backgroundColor: '#FFF7E6',
                        borderWidth: 2,
                        borderColor: C.timberDeep,
                        paddingHorizontal: 8,
                        paddingVertical: 4,
                        marginBottom: 5,
                      }}
                    >
                      {photo.uri ? (
                        <Image
                          source={{ uri: photo.uri }}
                          resizeMode="cover"
                          style={{ width: 26, height: 26, borderWidth: 1.5, borderColor: C.umberOutline, marginRight: 8 }}
                        />
                      ) : (
                        <Image source={PICTURE_IMG} resizeMode="contain" style={{ width: 18, height: 18, marginRight: 8 }} />
                      )}
                      <Text style={{ flex: 1, fontFamily: fonts.px, fontSize: 12.5, color: C.signText }} numberOfLines={1}>
                        {photo.label || `Photo ${idx + 1}`}
                      </Text>
                      {!upload.parsing ? (
                        <Pressable
                          onPress={() => removePhoto(photo.id)}
                          hitSlop={8}
                          accessibilityRole="button"
                          accessibilityLabel={`Remove ${photo.label || `Photo ${idx + 1}`}`}
                          style={({ pressed }) => ({ marginLeft: 6, opacity: pressed ? 0.65 : 1 })}
                        >
                          <Image source={RED_X_IMG} resizeMode="contain" style={{ width: 20, height: 20 }} />
                        </Pressable>
                      ) : null}
                    </View>
                  ))}
                </ScrollView>
              </View>
            ) : null}
            {upload.parsing && upload.statusText ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 8 }}>
                <AnimatedPixelHourglass size={16} style={{ marginRight: 6 }} />
                <Text style={{ flex: 1, fontFamily: fonts.px, fontSize: 12.5, fontWeight: '700', color: C.timberDeep }}>
                  {upload.statusText}
                </Text>
              </View>
            ) : null}
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Pressable
                onPress={() => setUpload({ visible: false, parsing: false })}
                disabled={upload.parsing}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="Cancel upload"
                style={({ pressed }) => ({
                  marginRight: 10,
                  opacity: upload.parsing ? 0.5 : pressed ? 0.78 : 1,
                  transform: [{ scale: pressed && !upload.parsing ? 0.94 : 1 }],
                })}
              >
                <Image source={RED_CLOSE_IMG} resizeMode="contain" style={{ width: 44, height: 44 }} />
              </Pressable>
              <View style={{ flex: 1 }}>
                <PixelButton
                  label={upload.parsing ? 'SCANNING...' : 'APPEND'}
                  image={upload.parsing ? undefined : HAMMER_IMG}
                  imageSize={15}
                  onPress={confirmUpload}
                  color={C.goldActive}
                  disabled={upload.parsing}
                  style={{ marginBottom: 0 }}
                />
              </View>
            </View>
          </ScrollView>

          {/* In-modal themed no-text prompt (rendered inside Modal so iOS displays it on top) */}
          {scanNotice ? (
            <View
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                right: 0,
                bottom: 0,
                backgroundColor: 'rgba(20,10,4,0.84)',
                justifyContent: 'center',
                padding: 24,
                zIndex: 50,
              }}
            >
              <View style={{ backgroundColor: C.parchment, borderWidth: 4, borderColor: C.umberOutline, padding: 18 }}>
                <Text style={{ fontFamily: fonts.px, fontSize: 16, fontWeight: '700', color: C.bossRed, textAlign: 'center', marginBottom: 8 }}>
                  {scanNotice.title}
                </Text>
                <Text style={{ fontFamily: fonts.px, fontSize: 12.5, lineHeight: 18, color: C.signText, textAlign: 'center', marginBottom: 16 }}>
                  {scanNotice.message}
                </Text>
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <View style={{ flex: 1 }}>
                    <PixelButton
                      label="CLOSE"
                      onPress={() => setScanNotice(null)}
                      color={C.pathDeep}
                      textStyle={{ color: C.signText }}
                      style={{ marginBottom: 0 }}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <PixelButton
                      label="RETAKE"
                      image={CAMERA_IMG}
                      imageSize={15}
                      onPress={() => {
                        const flaggedSet = new Set(scanNotice.flaggedPhotos ?? []);
                        const clearPdf = Boolean(scanNotice.flaggedPdf);
                        setScanNotice(null);
                        if (flaggedSet.size > 0) {
                          setPhotos((prev) =>
                            prev.filter((p, idx) => !flaggedSet.has(p.label || `Photo ${idx + 1}`)),
                          );
                        }
                        if (clearPdf) setPdfInfo(null);
                        void snapPhoto();
                      }}
                      color={C.goldActive}
                      style={{ marginBottom: 0 }}
                    />
                  </View>
                </View>
              </View>
            </View>
          ) : null}
        {upload.visible ? noticeElement : null}
        </KeyboardAvoidingView>
      </Modal>
      {upload.visible ? null : noticeElement}

      {/* Standalone themed no-text prompt when upload sheet already closed (partial success) */}
      <Modal
        visible={!upload.visible && scanNotice !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setScanNotice(null)}
      >
        <View style={{ flex: 1, backgroundColor: 'rgba(20,10,4,0.84)', justifyContent: 'center', padding: 24 }}>
          <View style={{ backgroundColor: C.parchment, borderWidth: 4, borderColor: C.umberOutline, padding: 18 }}>
            <Text style={{ fontFamily: fonts.px, fontSize: 16, fontWeight: '700', color: C.bossRed, textAlign: 'center', marginBottom: 8 }}>
              {scanNotice?.title ?? 'NO TEXT DETECTED'}
            </Text>
            <Text style={{ fontFamily: fonts.px, fontSize: 12.5, lineHeight: 18, color: C.signText, textAlign: 'center', marginBottom: 16 }}>
              {scanNotice?.message ?? ''}
            </Text>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <PixelButton
                  label="OK"
                  onPress={() => setScanNotice(null)}
                  color={C.pathDeep}
                  textStyle={{ color: C.signText }}
                  style={{ marginBottom: 0 }}
                />
              </View>
              <View style={{ flex: 1 }}>
                <PixelButton
                  label="RETAKE"
                  image={CAMERA_IMG}
                  imageSize={15}
                  onPress={() => {
                    setScanNotice(null);
                    setUpload({ visible: true, parsing: false });
                  }}
                  color={C.goldActive}
                  style={{ marginBottom: 0 }}
                />
              </View>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

/** Local helper — mirrors storyService.allSubChaptersStudied without extra import churn. */
function allStudied(chapter: StoryChapter): boolean {
  return chapter.subChapters.length > 0 && chapter.subChapters.every((s) => s.studied);
}
