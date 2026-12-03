/**
 * SubjectRoadmapScreen — Sketch 2: full-screen fantasy map for one subject.
 * Autumn forest border, meadow ground, dirt trail connecting chapter
 * checkpoints (Chap 1..N) with topic plaques and a pond. The player avatar is
 * moved with the bottom-right joystick; standing on a chapter checkpoint for
 * 2 seconds enters its Chapter Building. `+` appends chapters from a new
 * textbook upload. Bottom navigation is hidden by the parent while here.
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { PixelButton } from '../../components/PixelCard';
import { FantasyMapColors as C } from '../../theme/storyMapTheme';
import {
  AutumnTree,
  Checkpoint,
  MossBush,
  Pond,
  PlayerAvatar,
  WoodenSign,
} from '../../components/story/FantasyMapSprites';
import { PixelJoystick } from '../../components/story/PixelJoystick';
import { DwellProgress } from '../../components/story/DwellProgress';
import { StoryChapter, SubjectMap } from '../../types/story';
import { appendChapters, loadStoryData } from '../../services/storyService';
import { parseTextbookContent } from '../../services/storyAi';

/** Layout positions of chapter checkpoints on the map (percent coords). */
function chapterLayout(count: number): { x: number; y: number }[] {
  const spots: { x: number; y: number }[] = [
    { x: 30, y: 16 },
    { x: 72, y: 34 },
    { x: 38, y: 52 },
    { x: 68, y: 68 },
    { x: 34, y: 84 },
  ];
  const out: { x: number; y: number }[] = [];
  for (let i = 0; i < count; i++) {
    const base = spots[i % spots.length];
    const lane = Math.floor(i / spots.length);
    out.push({ x: Math.min(85, base.x + lane * 6), y: base.y });
  }
  return out;
}

const DWELL_MS = 2000;

interface UploadState {
  visible: boolean;
  parsing: boolean;
}

export function SubjectRoadmapScreen({
  map,
  onBack,
  onEnterChapter,
}: {
  map: SubjectMap;
  onBack: () => void;
  onEnterChapter: (chapter: StoryChapter) => void;
}) {
  const [avatar, setAvatar] = useState({ x: 50, y: 92 }); // percent of map area
  const [chapters, setChapters] = useState<StoryChapter[]>(map.chapters);
  const [upload, setUpload] = useState<UploadState>({ visible: false, parsing: false });
  const [typedNotes, setTypedNotes] = useState('');
  const [photoBase64, setPhotoBase64] = useState<string | null>(null);
  const [pdfName, setPdfName] = useState<string | null>(null);

  const dwellRef = useRef<{ chapterId: string; start: number } | null>(null);
  const [dwell, setDwell] = useState<{ chapterId: string; progress: number } | null>(null);
  const dwellTimer = useRef<ReturnType<typeof setInterval> | null>(null);

  // ---- Analog movement: joystick reports a vector; a requestAnimationFrame
  // loop integrates it so avatar speed scales smoothly with deflection. ----
  const vectorRef = useRef({ dx: 0, dy: 0, magnitude: 0 });
  const frameRef = useRef<number | null>(null);
  const lastFrameRef = useRef<number>(0);
  const [nearChapterId, setNearChapterId] = useState<string | null>(null);

  useEffect(() => {
    const tick = (t: number) => {
      const dt = lastFrameRef.current ? Math.min(64, t - lastFrameRef.current) : 16;
      lastFrameRef.current = t;
      const v = vectorRef.current;
      if (v.magnitude > 0) {
        // Speed scales with how far the thumb is pushed (max ~22%/s of map).
        const speed = 22 * v.magnitude * (dt / 1000);
        setAvatar((prev) => ({
          x: Math.max(6, Math.min(92, prev.x + v.dx * speed)),
          y: Math.max(10, Math.min(95, prev.y + v.dy * speed)),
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

  /** Cancel an in-progress checkpoint dwell (leaves velocity untouched). */
  const cancelDwell = useCallback(() => {
    dwellRef.current = null;
    setDwell(null);
    if (dwellTimer.current) {
      clearInterval(dwellTimer.current);
      dwellTimer.current = null;
    }
  }, []);

  // ---- Forgiving checkpoint regions: a circular zone (radius ~9% of map)
  // around each checkpoint triggers the dwell; a zone outline highlights
  // while the avatar stands inside it. ----
  const CHECKPOINT_RADIUS = 9;
  const layout = chapterLayout(chapters.length);

  useEffect(() => {
    let nearId: string | null = null;
    layout.forEach((spot, i) => {
      const ch = chapters[i];
      if (!ch) return;
      const dist = Math.hypot(avatar.x - spot.x, avatar.y - spot.y);
      if (dist <= CHECKPOINT_RADIUS) nearId = ch.id;
    });
    // Deferred so the effect body isn't a synchronous setState (react-hooks).
    setTimeout(() => setNearChapterId(nearId), 0);
    if (!nearId) {
      // Stepped out of the zone — cancel the dwell but KEEP the held joystick
      // velocity so the avatar keeps walking in the held direction.
      setTimeout(cancelDwell, 0);
      return;
    }
    if (dwellRef.current?.chapterId !== nearId) {
      // newly arrived — start dwell window
      dwellRef.current = { chapterId: nearId, start: Date.now() };
      if (dwellTimer.current) clearInterval(dwellTimer.current);
      dwellTimer.current = setInterval(() => {
        const dwellState = dwellRef.current;
        if (!dwellState) return;
        const progress = Math.min(1, (Date.now() - dwellState.start) / DWELL_MS);
        setDwell({ chapterId: dwellState.chapterId, progress });
        if (progress >= 1) {
          // Entering the chapter: cancel dwell UI and zero velocity (the
          // screen is being replaced anyway).
          cancelDwell();
          haltVelocity();
          const ch = chapters.find((c) => c.id === dwellState.chapterId);
          if (ch) onEnterChapter(ch);
        }
      }, 100);
    }
  }, [avatar, chapters, onEnterChapter, cancelDwell, haltVelocity]);

  // Joystick released → zero velocity (dwell state is handled by the effect).
  useEffect(() => haltVelocity, [haltVelocity]);

  // ---- Upload append flow ----
  const pickPdf = async () => {
    const res = await DocumentPicker.getDocumentAsync({ type: 'application/pdf', copyToCacheDirectory: true });
    if (res.canceled || !res.assets?.[0]) return;
    setPdfName(res.assets[0].name);
    setPhotoBase64(null);
  };
  const snapPhoto = async () => {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    let res = await ImagePicker.launchCameraAsync({ quality: 0.5, base64: true, exif: false });
    if (res.canceled && !permission.granted) {
      res = await ImagePicker.launchImageLibraryAsync({ quality: 0.5, base64: true });
    }
    if (res.canceled || !res.assets?.[0]?.base64) return;
    setPhotoBase64(res.assets[0].base64);
    setPdfName(null);
  };
  const confirmUpload = async () => {
    if (!typedNotes.trim() && !photoBase64 && !pdfName) {
      Alert.alert('CONTENT NEEDED', 'Type notes, snap a page, or pick a PDF first.');
      return;
    }
    setUpload({ visible: true, parsing: true });
    try {
      const { chapters: parsed } = await parseTextbookContent(map.subject, typedNotes.trim(), photoBase64 ?? undefined, pdfName ?? undefined);
      await appendChapters(
        map.id,
        parsed.map((c) => ({ ...c, id: undefined as never })),
      );
      const d = await loadStoryData();
      const fresh = d.maps.find((m) => m.id === map.id);
      if (fresh) setChapters(fresh.chapters);
      setUpload({ visible: false, parsing: false });
      setTypedNotes('');
      setPhotoBase64(null);
      setPdfName(null);
      Alert.alert('CHAPTERS ADDED!', `${parsed.length} new chapter(s) appended to the ${map.subject} map.`);
    } catch {
      setUpload({ visible: false, parsing: false });
      Alert.alert('FORGE FAILED', 'Could not parse the textbook content. Try again.');
    }
  };


  return (
    <View style={{ flex: 1, backgroundColor: C.mossDeep }}>
      {/* Forest canopy border (top) */}
      <View style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 46, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-around', overflow: 'hidden', zIndex: 5 }}>
        {Array.from({ length: 8 }, (_, i) => (
          <AutumnTree key={i} scale={0.8} />
        ))}
      </View>

      {/* Top bar: back / title / plus */}
      <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 44, paddingHorizontal: 12, zIndex: 10 }}>
        <Pressable
          onPress={onBack}
          style={{ width: 46, height: 40, backgroundColor: C.parchment, borderWidth: 3, borderColor: C.umberOutline, alignItems: 'center', justifyContent: 'center' }}
        >
          <Text style={{ fontFamily: 'monospace', fontSize: 18, fontWeight: '700', color: C.signText }}>←</Text>
        </Pressable>
        <View style={{ flex: 1, marginHorizontal: 10, backgroundColor: C.parchment, borderWidth: 3, borderColor: C.umberOutline, paddingVertical: 7, alignItems: 'center' }}>
          <Text style={{ fontFamily: 'monospace', fontSize: 16, fontWeight: '700', color: C.signText }} numberOfLines={1}>
            {map.subject} Roadmap
          </Text>
        </View>
        <Pressable
          onPress={() => setUpload({ visible: true, parsing: false })}
          style={{ width: 46, height: 40, backgroundColor: C.goldActive, borderWidth: 3, borderColor: C.umberOutline, alignItems: 'center', justifyContent: 'center' }}
        >
          <Text style={{ fontFamily: 'monospace', fontSize: 20, fontWeight: '700', color: C.signText }}>+</Text>
        </Pressable>
      </View>

      {/* The map itself */}
      <View style={{ flex: 1, margin: 12, marginBottom: 0, backgroundColor: C.moss, borderWidth: 4, borderColor: C.umberOutline, overflow: 'hidden' }}>
        {/* meadow decorations */}
        <View style={{ position: 'absolute', left: '12%', top: '38%' }}>
          <MossBush scale={1.4} />
        </View>
        <View style={{ position: 'absolute', right: '8%', bottom: '18%' }}>
          <Pond width={110} />
        </View>
        <View style={{ position: 'absolute', left: '55%', top: '24%' }}>
          <AutumnTree scale={0.7} />
        </View>
        <View style={{ position: 'absolute', left: '70%', top: '50%' }}>
          <AutumnTree scale={0.6} />
        </View>

        {/* dirt trail connecting checkpoints in sequence */}
        {layout.slice(0, -1).map((spot, i) => {
          const next = layout[i + 1];
          const dx = next.x - spot.x;
          const dy = next.y - spot.y;
          const len = Math.hypot(dx, dy);
          const midX = (spot.x + next.x) / 2;
          const midY = (spot.y + next.y) / 2;
          return (
            <View
              key={`trail-${i}`}
              style={{
                position: 'absolute',
                left: `${midX}%`,
                top: `${midY}%`,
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

        {/* chapter checkpoints + signposts with forgiving trigger zones */}
        {layout.map((spot, i) => {
          const ch = chapters[i];
          if (!ch) return null;
          const state = ch.bossDefeated ? 'done' : allStudied(ch) ? 'active' : 'unlocked';
          const inZone = nearChapterId === ch.id;
          const dwellProgress = dwell?.chapterId === ch.id ? dwell.progress : 0;
          // Smoothly darken the signboard 0 → 82% over the 2-second dwell.
          const darken = inZone ? Math.min(0.82, dwellProgress * 0.82) : 0;
          return (
            <View key={ch.id} style={{ position: 'absolute', left: `${spot.x}%`, top: `${spot.y}%`, alignItems: 'center' }}>
              {/* forgiving trigger zone ring — visible when avatar is inside */}
              {inZone ? (
                <View
                  pointerEvents="none"
                  style={{
                    position: 'absolute',
                    top: -14,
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
              {dwell?.chapterId === ch.id ? <DwellProgress progress={dwellProgress} /> : null}
              {/* signboard with animated darkening overlay */}
              <View>
                <WoodenSign label={ch.label} color={state === 'active' ? C.goldActive : state === 'done' ? C.mossLight : C.parchment} width={78} />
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
              <View style={{ marginTop: 6 }}>
                <Checkpoint state={state} />
              </View>
              {ch.topics[0] ? (
                <View style={{ marginTop: 6, backgroundColor: C.parchment, borderWidth: 3, borderColor: C.umberOutline, paddingHorizontal: 8, paddingVertical: 3 }}>
                  <Text style={{ fontFamily: 'monospace', fontSize: 10, fontWeight: '700', color: C.signText }} numberOfLines={1}>
                    {ch.topics[0]}
                  </Text>
                </View>
              ) : null}
            </View>
          );
        })}

        {/* player avatar */}
        <View style={{ position: 'absolute', left: `${avatar.x}%`, top: `${avatar.y}%`, marginLeft: -22, marginTop: -22, zIndex: 20 }}>
          <PlayerAvatar size={44} />
        </View>

        {/* virtual joystick */}
        <View style={{ position: 'absolute', right: 14, bottom: 14, zIndex: 25 }}>
          <PixelJoystick onMove={moveJoystick} onStop={haltVelocity} />
        </View>
      </View>

      {/* hint footer */}
      <View style={{ padding: 10, alignItems: 'center' }}>
        <Text style={{ fontFamily: 'monospace', fontSize: 11, color: C.pathCream }}>
          🕹 Stand on a Chap sign for 2 seconds to enter · 👑 = boss beaten
        </Text>
      </View>

      {/* Upload-append modal */}
      <Modal visible={upload.visible} transparent animationType="slide">
        <View style={{ flex: 1, backgroundColor: 'rgba(20,10,4,0.9)', justifyContent: 'flex-end' }}>
          <View style={{ backgroundColor: C.parchment, borderWidth: 4, borderColor: C.umberOutline, padding: 16 }}>
            <Text style={{ fontFamily: 'monospace', fontSize: 16, fontWeight: '700', color: C.signText, marginBottom: 10 }}>
              ➕ ADD CHAPTERS TO {map.subject.toUpperCase()}
            </Text>
            <TextInput
              value={typedNotes}
              onChangeText={setTypedNotes}
              multiline
              placeholder="Paste textbook chapter content here..."
              placeholderTextColor={C.timberDeep}
              style={{
                fontFamily: 'monospace',
                fontSize: 13,
                minHeight: 80,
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
              <View style={{ flex: 1, marginRight: 6 }}>
                <PixelButton label="📄 PICK PDF" onPress={pickPdf} color={C.timber} textStyle={{ color: C.signText }} style={{ marginBottom: 0 }} />
              </View>
              <View style={{ flex: 1 }}>
                <PixelButton label="📷 SNAP PAGE" onPress={snapPhoto} color={C.timber} textStyle={{ color: C.signText }} style={{ marginBottom: 0 }} />
              </View>
            </View>
            {pdfName ? <Text style={{ fontFamily: 'monospace', fontSize: 12, color: C.signText, marginBottom: 6 }}>📄 {pdfName}</Text> : null}
            {photoBase64 ? <Text style={{ fontFamily: 'monospace', fontSize: 12, color: C.signText, marginBottom: 6 }}>📷 Textbook photo attached</Text> : null}
            <View style={{ flexDirection: 'row' }}>
              <View style={{ flex: 1, marginRight: 6 }}>
                <PixelButton
                  label="✕ CANCEL"
                  onPress={() => setUpload({ visible: false, parsing: false })}
                  color={C.pathDeep}
                  textStyle={{ color: C.signText }}
                  style={{ marginBottom: 0 }}
                />
              </View>
              <View style={{ flex: 2 }}>
                <PixelButton
                  label={upload.parsing ? '⚙️ PARSING...' : '⚒️ APPEND'}
                  onPress={confirmUpload}
                  color={C.goldActive}
                  disabled={upload.parsing}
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
