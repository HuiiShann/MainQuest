/**
 * ChooseMapScreen — Sketch 1: "Choose Map" header banner, `+` upload button
 * (PDFs / photos parsed in the BACKGROUND by storyAi into chapters), and a
 * 2-column grid of subject map tiles. New uploads appear immediately as a
 * "downloading app"-style tile: dark tinted square with a sweeping clock/radial
 * progress overlay, percentage and status text; the tile unlocks when the
 * background job finishes, or shows a retry badge on error.
 */

import { useSafeInsets } from '../../components/AppSafeArea';
import { PixelGlyph } from '../../components/story/PixelGlyph';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Image, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { PixelButton } from '../../components/PixelCard';
import { useNotice } from '../../components/PixelNoticeModal';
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

const CHOOSE_MAP_BG = require('../../../assets/background/chooseMapBackground.jpeg');
const PLUS_BUTTON_IMG = require('../../../assets/sign_button/plus_button.png');
const SETTING_ICON_IMG = require('../../../assets/sign_button/settingIcon.png');
const OLD_SCRIPT_IMG = require('../../../assets/UI_emoji/old_script.png');
const CAMERA_IMG = require('../../../assets/UI_emoji/camera.png');
const PICTURE_IMG = require('../../../assets/UI_emoji/picture.png');
const TREASURE_MAP_IMG = require('../../../assets/UI_emoji/03_treasure_map.png');
const HAMMER_IMG = require('../../../assets/UI_emoji/02_hammer.png');
const RED_CLOSE_IMG = require('../../../assets/sign_button/04_red_square_close.png');
const RED_X_IMG = require('../../../assets/sign_button/05_red_x_transparent.png');
const SEASONAL_CARD_BGS = [
  require('../../../assets/background/autumn.jpeg'),
  require('../../../assets/background/spring.jpeg'),
  require('../../../assets/background/summer.jpeg'),
  require('../../../assets/background/winter.jpeg'),
];

interface UploadSheetState {
  visible: boolean;
  /** Map to append chapters to; null = create a new subject map. */
  mapId: string | null;
}

interface SelectedPhoto {
  id: string;
  base64: string;
  uri?: string;
  label: string;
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
        {failed ? 'FAILED' : `${Math.round(progress)}%`}
      </Text>
      <Text style={{ fontFamily: fonts.px, fontSize: 11.5, color: C.pathCream, textAlign: 'center', paddingHorizontal: 8 }} numberOfLines={4}>
        {statusText}
      </Text>
    </View>
  );
}

export function ChooseMapScreen({ onOpenMap }: { onOpenMap: (map: SubjectMap) => void }) {
  const safe = useSafeInsets();
  const { notice, noticeElement } = useNotice();
  const [maps, setMaps] = useState<SubjectMap[]>([]);
  const [jobs, setJobs] = useState<GenerationJobList>([]);
  const [sheet, setSheet] = useState<UploadSheetState>({ visible: false, mapId: null });
  const [optionsMap, setOptionsMap] = useState<SubjectMap | null>(null);
  const [deletingMap, setDeletingMap] = useState<SubjectMap | null>(null);
  const [renamingMap, setRenamingMap] = useState<SubjectMap | null>(null);
  const [renameText, setRenameText] = useState('');
  const [noTextNotice, setNoTextNotice] = useState<{
    title: string;
    message: string;
    jobId?: string;
    subject?: string;
    targetMapId?: string | null;
    isError?: boolean;
  } | null>(null);
  const shownNoticeJobIdsRef = useRef<Set<string>>(new Set());
  const [subjectName, setSubjectName] = useState('');
  const [typedNotes, setTypedNotes] = useState('');
  const [photos, setPhotos] = useState<SelectedPhoto[]>([]);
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

  // Live job list for the downloading-app tiles; auto-refresh maps when a job finishes,
  // and immediately prompt the user if any uploaded photo(s) or PDF had no readable text.
  useEffect(() => {
    return subscribeGenerationJobs((nextJobs) => {
      setJobs(nextJobs);
      if (nextJobs.some((j) => j.status === 'done')) {
        void refresh();
      }
      for (const job of nextJobs) {
        if (shownNoticeJobIdsRef.current.has(job.id)) continue;
        const hasNoTextIssue = Boolean(job.noTextPhotos?.length || job.noTextPdf);
        if (job.status === 'error' && hasNoTextIssue) {
          shownNoticeJobIdsRef.current.add(job.id);
          const photoList = job.noTextPhotos?.join(', ');
          const msg = photoList
            ? `No text was detected in: ${photoList}.\n\nPlease retake clear photo(s) that show readable text.`
            : job.errorMessage || 'No readable text was detected in the uploaded PDF. Please upload a clearer PDF or retake photos.';
          setNoTextNotice({
            title: 'NO TEXT DETECTED',
            message: msg,
            jobId: job.id,
            subject: job.subject,
            targetMapId: job.targetMapId,
            isError: true,
          });
          break;
        }
        if (job.status === 'done' && job.noTextPhotos?.length) {
          shownNoticeJobIdsRef.current.add(job.id);
          setNoTextNotice({
            title: 'SOME PHOTOS HAD NO TEXT',
            message: `Your map was created, but no text was detected in: ${job.noTextPhotos.join(', ')}.\n\nTap RETAKE if you want to retake those photo(s).`,
            jobId: job.id,
            subject: job.subject,
            targetMapId: job.targetMapId,
            isError: false,
          });
          break;
        }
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
      if (extracted.text) {
        setNotes(extracted.text.slice(0, 120_000));
      }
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
      if (res.canceled || !res.assets?.[0]) return;
      const asset = res.assets[0];
      if (!asset.base64) {
        notice('SNAP FAILED', 'Could not read image data. Retake the photo.', 'error');
        return;
      }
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
      notice('SNAP FAILED', 'Something went wrong. Try again.', 'error');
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
    setNotes('');
  };

  const removePhoto = (photoId: string) => {
    setPhotos((prev) => prev.filter((p) => p.id !== photoId));
  };

  const confirmUpload = async () => {
    const subject = (subjectName.trim() || 'New Subject').slice(0, 24);
    if (!typedNotes.trim() && !notes.trim() && photos.length === 0 && !pdfInfo) {
      notice('CONTENT NEEDED', 'Type notes, pick a PDF, snap a page, or choose pictures first.', 'error');
      return;
    }
    // Snapshot inputs, close the sheet immediately, and let the placeholder
    // tile show progress while the AI works in the background.
    const allNotes = [typedNotes.trim(), notes.trim()].filter(Boolean).join('\n\n');
    const usedPdf = pdfInfo;
    const usedPhotoBase64s = photos.map((p) => p.base64);
    const usedPhotoLabels = photos.map((p, idx) => p.label || `Photo ${idx + 1}`);
    setSheet({ visible: false, mapId: null });
    setSubjectName('');
    setTypedNotes('');
    setNotes('');
    setPhotos([]);
    setPdfInfo(null);

    startGenerationJob({
      subject,
      targetMapId: sheet.mapId,
      typedNotes: allNotes,
      photoBase64s: usedPhotoBase64s.length > 0 ? usedPhotoBase64s : undefined,
      photoLabels: usedPhotoLabels.length > 0 ? usedPhotoLabels : undefined,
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
      notice('SUBJECT NEEDED', 'Enter a subject name.', 'error');
      return;
    }
    const targetId = renamingMap.id;
    setRenamingMap(null);
    await renameSubjectMap(targetId, trimmed);
    await refresh();
  };

  /** Open themed parchment delete confirmation modal. */
  const requestDeleteMap = (map: SubjectMap) => {
    setDeletingMap(map);
  };

  const confirmDeleteMap = async () => {
    if (!deletingMap) return;
    const targetId = deletingMap.id;
    setDeletingMap(null);
    await deleteSubjectMap(targetId);
    await refresh();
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
                      notice(
                        'MAP NOT CREATED',
                        job.errorMessage ?? 'Generation failed.',
                        'error',
                        () => dismissGenerationJob(job.id),
                        { label: 'RETRY', onPress: () => retryGenerationJob(job.id) },
                      );
                    }
                  }}
                >
                  {job.status === 'error' ? (
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }}>
                      <PixelGlyph name="warn" size={16} style={{ marginRight: 5 }} />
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
                      Tap for details
                    </Text>
                    </View>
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
                      <Text style={{ fontFamily: fonts.px, fontSize: 12.5, fontWeight: '700', color: C.pathCream }}>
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
              // A pasted chapter can be thousands of lines: keep the box a fixed
              // scrollable height so it never pushes the buttons off the sheet.
              scrollEnabled
              maxLength={120_000}
              placeholder="Paste textbook chapter content here..."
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
                  transform: [{ translateY: pressed ? 2 : 0 }],
                })}
              >
                <Image source={OLD_SCRIPT_IMG} resizeMode="contain" style={{ width: 16, height: 16, marginRight: 5 }} />
                <Text style={{ fontFamily: fonts.px, fontSize: 12, fontWeight: '700', color: C.signText }} numberOfLines={1}>
                  PDF
                </Text>
              </Pressable>

              <Pressable
                onPress={snapPhoto}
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
                  transform: [{ translateY: pressed ? 2 : 0 }],
                })}
              >
                <Image source={CAMERA_IMG} resizeMode="contain" style={{ width: 16, height: 16, marginRight: 5 }} />
                <Text style={{ fontFamily: fonts.px, fontSize: 12, fontWeight: '700', color: C.signText }} numberOfLines={1}>
                  SNAP
                </Text>
              </Pressable>

              <Pressable
                onPress={pickPictures}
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
                  transform: [{ translateY: pressed ? 2 : 0 }],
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
                <Text style={{ flex: 1, fontFamily: fonts.px, fontSize: 12, color: C.signText }} numberOfLines={1}>
                  {pdfInfo.description}
                </Text>
                <Pressable
                  onPress={removePdf}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel="Remove selected PDF"
                  style={({ pressed }) => ({ marginLeft: 6, opacity: pressed ? 0.65 : 1 })}
                >
                  <Image source={RED_X_IMG} resizeMode="contain" style={{ width: 20, height: 20 }} />
                </Pressable>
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
                      <Text style={{ flex: 1, fontFamily: fonts.px, fontSize: 12, color: C.signText }} numberOfLines={1}>
                        {photo.label || `Photo ${idx + 1}`}
                      </Text>
                      <Pressable
                        onPress={() => removePhoto(photo.id)}
                        hitSlop={8}
                        accessibilityRole="button"
                        accessibilityLabel={`Remove ${photo.label || `Photo ${idx + 1}`}`}
                        style={({ pressed }) => ({ marginLeft: 6, opacity: pressed ? 0.65 : 1 })}
                      >
                        <Image source={RED_X_IMG} resizeMode="contain" style={{ width: 20, height: 20 }} />
                      </Pressable>
                    </View>
                  ))}
                </ScrollView>
              </View>
            ) : null}
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Pressable
                onPress={() => setSheet({ visible: false, mapId: null })}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="Cancel upload"
                style={({ pressed }) => ({
                  marginRight: 10,
                  opacity: pressed ? 0.78 : 1,
                  transform: [{ scale: pressed ? 0.94 : 1 }],
                })}
              >
                <Image source={RED_CLOSE_IMG} resizeMode="contain" style={{ width: 44, height: 44 }} />
              </Pressable>
              <View style={{ flex: 1 }}>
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
          </ScrollView>
        {sheet.visible ? noticeElement : null}
        </KeyboardAvoidingView>
      </Modal>
      {sheet.visible ? null : noticeElement}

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
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1, backgroundColor: 'rgba(20,10,4,0.78)', justifyContent: 'center', padding: 24 }}>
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
        </KeyboardAvoidingView>
      </Modal>

      {/* Themed parchment delete map confirmation modal */}
      <Modal visible={deletingMap !== null} transparent animationType="fade" onRequestClose={() => setDeletingMap(null)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(20,10,4,0.82)', justifyContent: 'center', padding: 24 }}>
          <View style={{ backgroundColor: C.parchment, borderWidth: 4, borderColor: C.umberOutline, padding: 18 }}>
            <Text style={{ fontFamily: fonts.px, fontSize: 17, fontWeight: '700', color: C.signText, textAlign: 'center', marginBottom: 8 }}>
              Confirm delete permanently?
            </Text>
            <Text style={{ fontFamily: fonts.px, fontSize: 12.5, color: C.timberDeep, textAlign: 'center', marginBottom: 16 }}>
              {deletingMap
                ? `"${deletingMap.subject}" and all ${deletingMap.chapters.length} chapter(s) will be removed.`
                : ''}
            </Text>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <PixelButton
                  label="NO"
                  onPress={() => setDeletingMap(null)}
                  color={C.pathDeep}
                  textStyle={{ color: C.signText }}
                  style={{ marginBottom: 0 }}
                />
              </View>
              <View style={{ flex: 1 }}>
                <PixelButton
                  label="YES"
                  onPress={() => void confirmDeleteMap()}
                  color={C.bossRed}
                  style={{ marginBottom: 0 }}
                />
              </View>
            </View>
          </View>
        </View>
      </Modal>

      {/* Themed parchment no-text photo / PDF retake prompt */}
      <Modal visible={noTextNotice !== null} transparent animationType="fade" onRequestClose={() => setNoTextNotice(null)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(20,10,4,0.84)', justifyContent: 'center', padding: 24 }}>
          <View style={{ backgroundColor: C.parchment, borderWidth: 4, borderColor: C.umberOutline, padding: 18 }}>
            <Text style={{ fontFamily: fonts.px, fontSize: 16, fontWeight: '700', color: C.bossRed, textAlign: 'center', marginBottom: 8 }}>
              {noTextNotice?.title ?? 'NO TEXT DETECTED'}
            </Text>
            <Text style={{ fontFamily: fonts.px, fontSize: 12.5, lineHeight: 18, color: C.signText, textAlign: 'center', marginBottom: 16 }}>
              {noTextNotice?.message ?? ''}
            </Text>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <PixelButton
                  label="CLOSE"
                  onPress={() => setNoTextNotice(null)}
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
                    const current = noTextNotice;
                    setNoTextNotice(null);
                    if (current?.isError && current.jobId) {
                      dismissGenerationJob(current.jobId);
                    }
                    if (current?.subject && !current.targetMapId) {
                      setSubjectName(current.subject);
                    }
                    setSheet({ visible: true, mapId: current?.targetMapId ?? null });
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

/** Dismiss a finished job tile explicitly (exported for future UI controls). */
export { dismissGenerationJob };
