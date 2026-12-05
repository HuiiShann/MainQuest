/**
 * ChooseMapScreen — Sketch 1: "Choose Map" header banner, `+` upload button
 * (PDFs / photos parsed in the BACKGROUND by storyAi into chapters), and a
 * 2-column grid of subject map tiles. New uploads appear immediately as a
 * "downloading app"-style tile: dark tinted square with a sweeping clock/radial
 * progress overlay, percentage and status text; the tile unlocks when the
 * background job finishes, or shows a retry badge on error.
 */

import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Image, Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { PixelButton } from '../../components/PixelCard';
import { AnimatedPixelHourglass } from '../../components/PixelStatIcons';
import { FantasyMapColors as C } from '../../theme/storyMapTheme';

import { fonts } from '../../theme/hudTheme';
import { WoodenHeaderBoard } from '../../components/story/WoodenHeaderBoard';
import { SubjectMap } from '../../types/story';
import { deleteSubjectMap, loadStoryData, renameSubjectMap } from '../../services/storyService';
import { detectChapterHints, extractPdf } from '../../services/fileExtract';
import {
  dismissGenerationJob,
  GenerationJobList,
  retryGenerationJob,
  startGenerationJob,
  subscribeGenerationJobs,
} from '../../services/storyGeneration';

const CHOOSE_MAP_BG = require('../../../assets/chooseMapBackground.jpeg');
const PLUS_BUTTON_IMG = require('../../../assets/plus_button.png');
const SETTING_ICON_IMG = require('../../../assets/settingIcon.png');
const OLD_SCRIPT_IMG = require('../../../assets/old_script.png');
const CAMERA_IMG = require('../../../assets/camera.png');
const TREASURE_MAP_IMG = require('../../../assets/UI_emoji/03_treasure_map.png');
const HAMMER_IMG = require('../../../assets/UI_emoji/02_hammer.png');
const SEASONAL_CARD_BGS = [
  require('../../../assets/autumn.jpeg'),
  require('../../../assets/spring.jpeg'),
  require('../../../assets/summer.jpeg'),
  require('../../../assets/winter.jpeg'),
];

interface UploadSheetState {
  visible: boolean;
  /** Map to append chapters to; null = create a new subject map. */
  mapId: string | null;
}

/** Sweeping clock progress overlay — reads like an app installing on a home screen. */
function DownloadingOverlay({ progress, statusText, failed }: { progress: number; statusText: string; failed: boolean }) {
  // Sweeping radial wedge drawn as a 12-segment pixel ring.
  const segments = 12;
  const filled = Math.round((progress / 100) * segments);
  const segAngle = 360 / segments;
  return (
    <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(20,12,6,0.78)', alignItems: 'center', justifyContent: 'center', zIndex: 40 }}>
      {/* clock/sweep indicator */}
      <View style={{ width: 64, height: 64, marginBottom: 8 }}>
        {Array.from({ length: segments }, (_, i) => {
          const transform = failed
            ? []
            : [{ rotate: `${i * segAngle}deg` }, { translateY: -26 }];
          return (
            <View
              key={i}
              pointerEvents="none"
              style={{
                position: 'absolute',
                left: 29,
                top: 29,
                width: 6,
                height: failed ? 3 : i < filled ? 8 : 3,
                backgroundColor: failed ? C.bossRed : i < filled ? C.goldActive : 'rgba(242,223,182,0.25)',
                transform,
              }}
            />
          );
        })}
        <View style={{ position: 'absolute', left: 24, top: 24, width: 16, height: 16, borderRadius: 8, backgroundColor: failed ? C.bossRed : C.pathCream, borderWidth: 2, borderColor: C.umberOutline }} />
      </View>
      <Text style={{ fontFamily: fonts.px, fontSize: 16, fontWeight: '700', color: failed ? C.bossRed : C.pathCream }}>
        {failed ? '✗' : `${Math.round(progress)}%`}
      </Text>
      <Text style={{ fontFamily: fonts.px, fontSize: 10, color: C.pathCream, textAlign: 'center', paddingHorizontal: 8 }} numberOfLines={4}>
        {statusText}
      </Text>
    </View>
  );
}

export function ChooseMapScreen({ onOpenMap }: { onOpenMap: (map: SubjectMap) => void }) {
  const [maps, setMaps] = useState<SubjectMap[]>([]);
  const [jobs, setJobs] = useState<GenerationJobList>([]);
  const [sheet, setSheet] = useState<UploadSheetState>({ visible: false, mapId: null });
  const [optionsMap, setOptionsMap] = useState<SubjectMap | null>(null);
  const [renamingMap, setRenamingMap] = useState<SubjectMap | null>(null);
  const [renameText, setRenameText] = useState('');
  const [subjectName, setSubjectName] = useState('');
  const [typedNotes, setTypedNotes] = useState('');
  const [photoBase64, setPhotoBase64] = useState<string | null>(null);
  const [pdfInfo, setPdfInfo] = useState<{
    name: string;
    description: string;
    uri?: string;
    sizeBytes?: number;
    base64?: string;
    chapterHints: string[];
  } | null>(null);
  const [notes, setNotes] = useState('');

  const refresh = useCallback(async () => {
    try {
      const data = await loadStoryData();
      setMaps(data.maps);
    } catch {
      // storage hiccup — keep whatever maps are already loaded
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(refresh);
  }, [refresh]);

  // Live job list for the downloading-app tiles; auto-refresh maps when a job finishes.
  useEffect(() => {
    return subscribeGenerationJobs((nextJobs) => {
      setJobs(nextJobs);
      if (nextJobs.some((j) => j.status === 'done')) {
        void refresh();
      }
    });
  }, [refresh]);

  const pickPdf = async () => {
    try {
      const res = await DocumentPicker.getDocumentAsync({ type: 'application/pdf', copyToCacheDirectory: true });
      if (res.canceled || !res.assets?.[0]) return;
      const asset = res.assets[0];
      // Safe extraction — captures PDF base64 for Gemini + local text fallback.
      const extracted = await extractPdf({ uri: asset.uri, name: asset.name, size: asset.size });
      const hints = detectChapterHints(extracted.text);
      setPdfInfo({
        name: extracted.fileName ?? asset.name ?? 'textbook.pdf',
        description: extracted.description,
        uri: extracted.pdfUri ?? asset.uri,
        sizeBytes: extracted.sizeBytes ?? asset.size,
        base64: extracted.pdfBase64,
        chapterHints: hints,
      });
      setPhotoBase64(null);
      if (extracted.text) {
        setNotes(extracted.text.slice(0, 120_000));
      }
    } catch {
      Alert.alert('PICK FAILED', 'Could not read that PDF. Try another file or snap a photo instead.');
    }
  };

  const snapPhoto = async () => {
    try {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      let res = await ImagePicker.launchCameraAsync({ quality: 0.5, base64: true, exif: false });
      if (res.canceled && !permission.granted) {
        res = await ImagePicker.launchImageLibraryAsync({ quality: 0.5, base64: true });
      }
      if (res.canceled || !res.assets?.[0]) return;
      const base64 = res.assets[0].base64;
      if (!base64) {
        Alert.alert('SNAP FAILED', 'Could not read image data. Retake the photo.');
        return;
      }
      setPhotoBase64(base64);
      setPdfInfo(null);
    } catch {
      Alert.alert('SNAP FAILED', 'Something went wrong. Try again.');
    }
  };

  const confirmUpload = async () => {
    const subject = (subjectName.trim() || 'New Subject').slice(0, 24);
    if (!typedNotes.trim() && !notes.trim() && !photoBase64 && !pdfInfo) {
      Alert.alert('CONTENT NEEDED', 'Type notes, snap a textbook page, or pick a PDF first.');
      return;
    }
    // Snapshot inputs, close the sheet immediately, and let the placeholder
    // tile show progress while the AI works in the background.
    const allNotes = [typedNotes.trim(), notes.trim()].filter(Boolean).join('\n\n');
    setSheet({ visible: false, mapId: null });
    setSubjectName('');
    setTypedNotes('');
    setNotes('');
    const usedPdf = pdfInfo;
    setPhotoBase64(null);
    setPdfInfo(null);

    startGenerationJob({
      subject,
      targetMapId: sheet.mapId,
      typedNotes: allNotes,
      photoBase64: photoBase64 ?? undefined,
      pdfUri: usedPdf?.uri,
      pdfFileName: usedPdf?.name,
      pdfSizeBytes: usedPdf?.sizeBytes,
      pdfBase64: usedPdf?.base64,
      pdfDescription: usedPdf?.description,
      chapterHints: usedPdf?.chapterHints,
    });
    void refresh(); // pick up the created map row once the job lands it
  };

  const openMapOptions = (map: SubjectMap) => {
    setOptionsMap(map);
  };

  const startRenameMap = (map: SubjectMap) => {
    setOptionsMap(null);
    setRenameText(map.subject);
    setRenamingMap(map);
  };

  const saveRenameMap = async () => {
    if (!renamingMap) return;
    const trimmed = renameText.trim().slice(0, 24);
    if (!trimmed) {
      Alert.alert('SUBJECT NEEDED', 'Enter a subject name.');
      return;
    }
    const targetId = renamingMap.id;
    setRenamingMap(null);
    await renameSubjectMap(targetId, trimmed);
    await refresh();
  };

  /** Step 1 of the double confirmation: explain what will be removed. */
  const requestDeleteMap = (map: SubjectMap) => {
    const chapterCount = map.chapters.length;
    const subCount = map.chapters.reduce((n, c) => n + c.subChapters.length, 0);
    Alert.alert(
      '🗑 DELETE MAP?',
      `"${map.subject}" will be removed together with ${chapterCount} chapter(s), ${subCount} studied scroll(s), coins and progress earned inside it.`,
      [
        { text: 'CANCEL', style: 'cancel' },
        { text: 'NEXT →', onPress: () => confirmDeleteMap(map) },
      ],
    );
  };

  /** Step 2 (final): irreversible confirmation. Deletes only after both. */
  const confirmDeleteMap = (map: SubjectMap) => {
    Alert.alert('⚠️ ARE YOU SURE?', 'This cannot be undone. The map and all its progress will be gone permanently.', [
      { text: 'CANCEL', style: 'cancel' },
      {
        text: 'DELETE PERMANENTLY',
        style: 'destructive',
        onPress: () => void deleteSubjectMap(map.id).then(refresh),
      },
    ]);
  };

  return (
    <View style={{ flex: 1, backgroundColor: '#0E1226' }}>
      {/* Low-opacity cosmic Story background */}
      <Image
        source={CHOOSE_MAP_BG}
        resizeMode="cover"
        pointerEvents="none"
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          width: '100%',
          height: '100%',
          opacity: 0.34,
        }}
      />
      {/* Header banner + plus button */}
      <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 18, paddingHorizontal: 16 }}>
        <WoodenHeaderBoard title="CHOOSE MAP" titleSize={20} letterSpacing={2} minHeight={60} />
        <Pressable
          onPress={() => setSheet({ visible: true, mapId: null })}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Add new subject map"
          style={({ pressed }) => ({
            marginLeft: 12,
            width: 52,
            height: 52,
            alignItems: 'center',
            justifyContent: 'center',
            opacity: pressed ? 0.78 : 1,
            transform: [{ scale: pressed ? 0.94 : 1 }],
          })}
        >
          <Image
            source={PLUS_BUTTON_IMG}
            resizeMode="contain"
            style={{ width: 52, height: 52 }}
          />
        </Pressable>
      </View>

      {/* 2-column map grid (+ background generation tiles) */}
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' }}>
          {/* downloading-app style placeholder tiles */}
          {jobs.map((job) => (
            <View key={job.id} style={{ width: '48%', marginBottom: 18 }}>
              <Pressable
                onPress={() => {
                  if (job.status === 'error') retryGenerationJob(job.id);
                }}
                style={{
                  height: 150,
                  backgroundColor: C.treeBark,
                  borderWidth: 4,
                  borderColor: C.umberOutline,
                  alignItems: 'center',
                  justifyContent: 'center',
                  overflow: 'hidden',
                }}
              >
                <DownloadingOverlay progress={job.progress} statusText={job.statusText} failed={job.status === 'error'} />
              </Pressable>
              <View style={{ backgroundColor: job.status === 'error' ? C.bossRed : C.parchment, borderWidth: 3, borderColor: C.umberOutline, paddingVertical: 5, paddingHorizontal: 4, alignItems: 'center' }}>
                <Pressable
                  onPress={() => {
                    if (job.status === 'error') {
                      // Full reason + remedies, with Retry / Dismiss actions.
                      Alert.alert(
                        '⚠️ MAP NOT CREATED',
                        job.errorMessage ?? 'Generation failed.',
                        [
                          { text: 'DISMISS', style: 'cancel', onPress: () => dismissGenerationJob(job.id) },
                          { text: 'RETRY', onPress: () => retryGenerationJob(job.id) },
                        ],
                      );
                    }
                  }}
                >
                  {job.status === 'error' ? (
                    <Text
                      style={{
                        fontFamily: fonts.px,
                        fontSize: 13,
                        fontWeight: '700',
                        color: C.pathCream,
                        textAlign: 'center',
                      }}
                      numberOfLines={2}
                    >
                      ⚠️ Tap for details
                    </Text>
                  ) : (
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }}>
                      <AnimatedPixelHourglass size={14} style={{ marginRight: 5 }} />
                      <Text
                        style={{
                          fontFamily: fonts.px,
                          fontSize: 13,
                          fontWeight: '700',
                          color: C.signText,
                          textAlign: 'center',
                        }}
                        numberOfLines={2}
                      >
                        {job.subject}
                      </Text>
                    </View>
                  )}
                </Pressable>
              </View>
            </View>
          ))}

          {/* real subject maps */}
          {maps.map((map, i) => {
            const seasonBg = SEASONAL_CARD_BGS[i % SEASONAL_CARD_BGS.length];
            const done = map.chapters.filter((c) => c.bossDefeated).length;
            return (
              <View key={map.id} style={{ width: '48%', marginBottom: 18 }}>
                <View style={{ height: 150, borderWidth: 4, borderColor: C.umberOutline, overflow: 'hidden' }}>
                  <Pressable
                    onPress={() => onOpenMap(map)}
                    style={({ pressed }) => ({
                      position: 'absolute',
                      top: 0,
                      left: 0,
                      right: 0,
                      bottom: 0,
                      opacity: pressed ? 0.88 : 1,
                    })}
                  >
                    <Image
                      source={seasonBg}
                      resizeMode="cover"
                      style={{ width: '100%', height: '100%' }}
                    />
                    <View
                      style={{
                        position: 'absolute',
                        left: 6,
                        bottom: 6,
                        flexDirection: 'row',
                        alignItems: 'center',
                        backgroundColor: 'rgba(20,12,6,0.72)',
                        borderWidth: 1.5,
                        borderColor: C.parchment,
                        paddingVertical: 2,
                        paddingHorizontal: 7,
                      }}
                    >
                      <Text style={{ fontFamily: fonts.px, fontSize: 11, fontWeight: '700', color: C.pathCream }}>
                        {done}/{map.chapters.length}
                      </Text>
                      <Image
                        source={OLD_SCRIPT_IMG}
                        resizeMode="contain"
                        style={{ width: 13, height: 13, marginLeft: 4 }}
                      />
                    </View>
                  </Pressable>
                  {/* Setting icon button — Rename or Delete */}
                  <Pressable
                    onPress={() => openMapOptions(map)}
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel={`Options for ${map.subject}`}
                    style={({ pressed }) => ({
                      position: 'absolute',
                      top: 4,
                      right: 4,
                      zIndex: 30,
                      width: 36,
                      height: 36,
                      alignItems: 'center',
                      justifyContent: 'center',
                      opacity: pressed ? 0.78 : 1,
                      transform: [{ scale: pressed ? 0.92 : 1 }],
                    })}
                  >
                    <Image
                      source={SETTING_ICON_IMG}
                      resizeMode="contain"
                      style={{ width: 36, height: 36 }}
                    />
                  </Pressable>
                </View>
                <View style={{ backgroundColor: C.parchment, borderWidth: 3, borderColor: C.umberOutline, paddingVertical: 5, alignItems: 'center' }}>
                  <Text style={{ fontFamily: fonts.px, fontSize: 14, fontWeight: '700', color: C.signText }} numberOfLines={1}>
                    {map.subject}
                  </Text>
                </View>
              </View>
            );
          })}
        </View>
      </ScrollView>

      {/* Upload sheet (new map or append chapters) */}
      <Modal visible={sheet.visible} transparent animationType="slide">
        <View style={{ flex: 1, backgroundColor: 'rgba(20,10,4,0.9)', justifyContent: 'flex-end' }}>
          <View style={{ backgroundColor: C.parchment, borderWidth: 4, borderColor: C.umberOutline, padding: 16 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 10 }}>
              <Image source={TREASURE_MAP_IMG} resizeMode="contain" style={{ width: 18, height: 18, marginRight: 6 }} />
              <Text style={{ fontFamily: fonts.px, fontSize: 16, fontWeight: '700', color: C.signText }}>
                {sheet.mapId ? 'ADD CHAPTERS TO MAP' : 'NEW SUBJECT MAP'}
              </Text>
            </View>
            {!sheet.mapId ? (
              <TextInput
                value={subjectName}
                onChangeText={setSubjectName}
                placeholder="Subject name (e.g. Chinese)"
                placeholderTextColor={C.timberDeep}
                style={{
                  fontFamily: fonts.px,
                  fontSize: 14,
                  backgroundColor: '#FFF7E6',
                  borderWidth: 3,
                  borderColor: C.timberDeep,
                  color: C.signText,
                  padding: 10,
                  marginBottom: 10,
                }}
              />
            ) : null}
            <TextInput
              value={typedNotes}
              onChangeText={setTypedNotes}
              multiline
              placeholder="Paste textbook chapter content here..."
              placeholderTextColor={C.timberDeep}
              style={{
                fontFamily: fonts.px,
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
                <PixelButton icon="old_script" label="PICK PDF" onPress={pickPdf} color={C.timber} textStyle={{ color: C.signText }} style={{ marginBottom: 0 }} />
              </View>
              <View style={{ flex: 1 }}>
                <PixelButton icon="camera" label="SNAP PAGE" onPress={snapPhoto} color={C.timber} textStyle={{ color: C.signText }} style={{ marginBottom: 0 }} />
              </View>
            </View>
            {pdfInfo ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 6 }}>
                <Image source={OLD_SCRIPT_IMG} resizeMode="contain" style={{ width: 14, height: 14, marginRight: 6 }} />
                <Text style={{ flex: 1, fontFamily: fonts.px, fontSize: 12, color: C.signText }}>
                  {pdfInfo.description}
                </Text>
              </View>
            ) : null}
            {photoBase64 ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 6 }}>
                <Image source={CAMERA_IMG} resizeMode="contain" style={{ width: 14, height: 14, marginRight: 6 }} />
                <Text style={{ flex: 1, fontFamily: fonts.px, fontSize: 12, color: C.signText }}>
                  Textbook photo attached
                </Text>
              </View>
            ) : null}
            <View style={{ flexDirection: 'row' }}>
              <View style={{ flex: 1, marginRight: 6 }}>
                <PixelButton
                  label="✕ CANCEL"
                  onPress={() => setSheet({ visible: false, mapId: null })}
                  color={C.pathDeep}
                  textStyle={{ color: C.signText }}
                  style={{ marginBottom: 0 }}
                />
              </View>
              <View style={{ flex: 2 }}>
                <PixelButton
                  label="FORGE IN BACKGROUND"
                  image={HAMMER_IMG}
                  imageSize={14}
                  onPress={confirmUpload}
                  color={C.goldActive}
                  style={{ marginBottom: 0 }}
                />
              </View>
            </View>
          </View>
        </View>
      </Modal>

      {/* 3-dot map options modal: Rename or Delete */}
      <Modal visible={optionsMap !== null} transparent animationType="fade" onRequestClose={() => setOptionsMap(null)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(20,10,4,0.78)', justifyContent: 'center', padding: 24 }}>
          <View style={{ backgroundColor: C.parchment, borderWidth: 4, borderColor: C.umberOutline, padding: 16 }}>
            <Text style={{ fontFamily: fonts.px, fontSize: 16, fontWeight: '700', color: C.signText, marginBottom: 12 }} numberOfLines={1}>
              {optionsMap?.subject ?? 'SUBJECT OPTIONS'}
            </Text>
            <PixelButton
              label="RENAME SUBJECT"
              onPress={() => {
                if (optionsMap) startRenameMap(optionsMap);
              }}
              color={C.goldActive}
              style={{ marginBottom: 8 }}
            />
            <PixelButton
              label="DELETE MAP"
              onPress={() => {
                const target = optionsMap;
                setOptionsMap(null);
                if (target) requestDeleteMap(target);
              }}
              color={C.bossRed}
              style={{ marginBottom: 8 }}
            />
            <PixelButton
              label="CANCEL"
              onPress={() => setOptionsMap(null)}
              color={C.pathDeep}
              textStyle={{ color: C.signText }}
              style={{ marginBottom: 0 }}
            />
          </View>
        </View>
      </Modal>

      {/* Rename subject modal */}
      <Modal visible={renamingMap !== null} transparent animationType="fade" onRequestClose={() => setRenamingMap(null)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(20,10,4,0.78)', justifyContent: 'center', padding: 24 }}>
          <View style={{ backgroundColor: C.parchment, borderWidth: 4, borderColor: C.umberOutline, padding: 16 }}>
            <Text style={{ fontFamily: fonts.px, fontSize: 16, fontWeight: '700', color: C.signText, marginBottom: 10 }}>
              RENAME SUBJECT
            </Text>
            <TextInput
              value={renameText}
              onChangeText={setRenameText}
              placeholder="Subject name (max 24 chars)"
              placeholderTextColor={C.umberOutline}
              maxLength={24}
              autoFocus
              style={{
                fontFamily: fonts.px,
                fontSize: 14,
                color: C.signText,
                backgroundColor: C.pathCream,
                borderWidth: 2,
                borderColor: C.umberOutline,
                padding: 10,
                marginBottom: 12,
              }}
            />
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <PixelButton
                  label="CANCEL"
                  onPress={() => setRenamingMap(null)}
                  color={C.pathDeep}
                  textStyle={{ color: C.signText }}
                  style={{ marginBottom: 0 }}
                />
              </View>
              <View style={{ flex: 1 }}>
                <PixelButton
                  label="SAVE"
                  onPress={() => void saveRenameMap()}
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

/** Dismiss a finished job tile explicitly (exported for future UI controls). */
export { dismissGenerationJob };
