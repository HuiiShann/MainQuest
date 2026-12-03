import React, { useCallback, useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { File } from 'expo-file-system';
import { usePixelStyles, PixelButton,
  PixelCard,
  PixelIcon,
  PixelIconName,
  PixelProgressBar,
  PixelSlot } from '../components/PixelCard';
import { AppTheme } from '../theme/pixelDarkTheme';
import { useAppTheme } from '../theme/ThemeContext';
import { ChapterRoadmap } from '../components/ChapterRoadmap';
import { PixelConfirmModal } from '../components/PixelConfirmModal';
import { useNotice } from '../components/PixelNoticeModal';
import { NpcChapter, NpcQuestion, NpcSubject } from '../types/database';
import { GeneratedNpcStage, generateNpcStage } from '../services/ilmuAi';
import { addChapter, loadAppData, markChapterCleared } from '../services/storageService';


const attachmentChipStyle = (theme: AppTheme) => ({
  flexDirection: 'row' as const,
  justifyContent: 'space-between' as const,
  alignItems: 'center' as const,
  backgroundColor: theme.colors.slotSurface,
  borderWidth: 2,
  borderColor: theme.colors.enchanted,
  padding: theme.spacing.sm,
  marginBottom: theme.spacing.sm,
});

interface BattleState {
  chapter: NpcChapter;
  questionIndex: number;
  selected: number | null;
  revealed: boolean;
  correctCount: number;
  finished: boolean;
}

export function TextbookNpcScreen() {
  const theme = useAppTheme();
  const { notice, noticeElement } = useNotice();
  const { hudTitleText, hudLabelText, bodyText, captionText } = usePixelStyles();
  const [chapters, setChapters] = useState<NpcChapter[]>([]);
  const [subject, setSubject] = useState<NpcSubject>('Math');
  const [notesInput, setNotesInput] = useState('');
  const [photoBase64, setPhotoBase64] = useState<string | null>(null);
  const [pdfName, setPdfName] = useState<string | null>(null);
  const [forging, setForging] = useState(false);
  const [battle, setBattle] = useState<BattleState | null>(null);

  const refresh = useCallback(async () => {
    const data = await loadAppData();
    setChapters(data.chapters);
  }, []);

  useEffect(() => {
    void Promise.resolve().then(refresh);
  }, [refresh]);

  const forgeStage = async () => {
    if (!notesInput.trim() && !photoBase64 && !pdfName) {
      notice('INPUT NEEDED', 'Pick a chapter PDF, snap the textbook, or type the notes first.', 'error');
      return;
    }
    setForging(true);
    try {
      const stage: GeneratedNpcStage = await generateNpcStage(
        subject,
        notesInput.trim(),
        photoBase64 ?? undefined,
      );
      await addChapter({
        subject,
        chapter_title: stage.chapter_title,
        npc_name: stage.npc_name,
        npc_intro: stage.npc_intro,
        questions: stage.questions,
        reward_coins: 20,
      });
      setNotesInput('');
      setPhotoBase64(null);
      setPdfName(null);
      await refresh();
      notice('BOSS STAGE FORGED!', `"${stage.npc_name}" now guards this chapter on your world map.`, 'success');
    } catch {
      notice('FORGE FAILED', 'Could not generate the boss stage. Try again.', 'error');
    } finally {
      setForging(false);
    }
  };

  // ---------------- Pick chapter PDF ----------------
  const pickChapterPdf = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ['application/pdf', 'text/*'],
        multiple: false,
      });
      if (result.canceled || !result.assets?.[0]) {
        return;
      }
      const asset = result.assets[0];
      if (asset.mimeType === 'application/pdf') {
        // PDFs cannot be OCR'd client-side in this MVP; the AI needs text, so ask
        // for a plain-text paste and remember the file as context for the child.
        setPdfName(asset.name);
        setPhotoBase64(null);
        notice(
          'PDF SELECTED',
          `"${asset.name}" is set as this chapter's source. PDF text cannot be read on-device yet — also type or paste the key points, or snap the pages so the AI can see them.`,
          'info',
        );
        return;
      }
      // Plain-text file: read its content straight into the notes box.
      const text = await new File(asset.uri).text();
      if (text && text.trim()) {
        setNotesInput(text.trim().slice(0, 4000));
        setPdfName(asset.name);
      } else {
        notice('EMPTY FILE', 'That file has no readable text.', 'error');
      }
    } catch {
      notice('PICK FAILED', 'Could not read that file. Try again.', 'error');
    }
  };

  // ---------------- Snap textbook page ----------------
  const snapTextbookPage = async () => {
    try {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      let result = await ImagePicker.launchCameraAsync({
        quality: 0.5,
        base64: true,
        exif: false,
      });
      if (result.canceled && !permission.granted) {
        result = await ImagePicker.launchImageLibraryAsync({ quality: 0.5, base64: true });
      }
      if (result.canceled || !result.assets?.[0]) {
        return;
      }
      const base64 = result.assets[0].base64;
      if (!base64) {
        notice('SNAP FAILED', 'Could not read image data. Retake the photo.', 'error');
        return;
      }
      setPhotoBase64(base64);
      setPdfName(null);
    } catch {
      notice('SNAP FAILED', 'Something went wrong. Try snapping again.', 'error');
    }
  };

  const startBattle = (chapter: NpcChapter) => {
    setBattle({
      chapter,
      questionIndex: 0,
      selected: null,
      revealed: false,
      correctCount: 0,
      finished: false,
    });
  };

  const answer = (index: number) => {
    if (!battle || battle.revealed) return; // revealed: answers are inert
    const question: NpcQuestion = battle.chapter.questions[battle.questionIndex];
    const correct = index === question.correct_index;
    const correctCount = battle.correctCount + (correct ? 1 : 0);
    const isLast = battle.questionIndex >= battle.chapter.questions.length - 1;
    setBattle({
      ...battle,
      selected: index,
      revealed: true,
      correctCount,
      finished: isLast,
    });
  };

  const nextQuestion = async () => {
    if (!battle) return;
    if (battle.finished) {
      const passed = battle.correctCount >= Math.ceil(battle.chapter.questions.length / 2);
      if (passed && !battle.chapter.cleared) {
        await markChapterCleared(battle.chapter.id, battle.chapter.reward_coins);
        await refresh();
        // The result notice renders inside the battle Modal; the battle
        // closes when the player taps OK.
        notice(
          'STAGE CLEARED!',
          `${battle.chapter.npc_name} bows to your knowledge! +${battle.chapter.reward_coins} coins earned.`,
          'success',
          () => setBattle(null),
        );
      } else if (!passed) {
        notice('STAGE FAILED', 'You need at least 50% to pass. Study the explanations and retry!', 'error', () => setBattle(null));
      } else {
        setBattle(null);
      }
    } else {
      setBattle({
        ...battle,
        questionIndex: battle.questionIndex + 1,
        selected: null,
        revealed: false,
      });
    }
  };

  // Leaving mid-battle discards progress — confirm before closing.
  const [confirmExitVisible, setConfirmExitVisible] = useState(false);
  const confirmExitBattle = () => {
    if (!battle) return;
    setConfirmExitVisible(true);
  };

  const currentQuestion = battle ? battle.chapter.questions[battle.questionIndex] : null;

  return (
    <ScrollView style={{ flex: 1, backgroundColor: theme.colors.canvas }} contentContainerStyle={{ padding: theme.spacing.md, paddingBottom: 96 }}>
      {/* Forge stage */}
      <PixelCard title="FORGE TEXTBOOK BOSS STAGE" badge="NPC SMITH" badgeColor={theme.colors.enchanted}>
        <View style={{ flexDirection: 'row', marginBottom: theme.spacing.sm }}>
          {(['Math', 'English'] as NpcSubject[]).map((s) => (
            <View key={s} style={{ flex: 1, marginRight: s === 'Math' ? theme.spacing.sm : 0 }}>
              <PixelButton
                icon={s === 'Math' ? 'abacus' : 'old_script'} label={s === 'Math' ? 'MATH' : 'ENGLISH'}
                onPress={() => setSubject(s)}
                color={subject === s ? theme.colors.enchanted : theme.colors.slotSurface}
                textStyle={{ color: subject === s ? theme.colors.onAccent : theme.colors.textSecondary }}
                style={{ marginBottom: 0 }}
              />
            </View>
          ))}
        </View>
        <TextInput
          value={notesInput}
          onChangeText={setNotesInput}
          multiline
          placeholder={`Paste ${subject} chapter notes or type the key topics, e.g. 'adding fractions with unlike denominators, simplifying'`}
          placeholderTextColor={theme.colors.textMuted}
          style={[
            bodyText,
            {
              backgroundColor: theme.colors.slotSurface,
              borderWidth: 2,
              borderTopColor: theme.colors.slotShadowBorder,
              borderLeftColor: theme.colors.slotShadowBorder,
              borderBottomColor: theme.colors.slotHighlightBorder,
              borderRightColor: theme.colors.slotHighlightBorder,
              color: theme.colors.textPrimary,
              padding: theme.spacing.sm,
              minHeight: 70,
              textAlignVertical: 'top',
              marginBottom: theme.spacing.sm,
            },
          ]}
        />
        {pdfName ? (
          <View style={attachmentChipStyle(theme)}>
            <Text style={[captionText, { flex: 1 }]} numberOfLines={1}>
              {pdfName}
            </Text>
            <Text
              onPress={() => setPdfName(null)}
              style={[hudLabelText, { color: theme.colors.redstone, marginLeft: theme.spacing.sm }]}
            >
              REMOVE
            </Text>
          </View>
        ) : null}
        {photoBase64 ? (
          <View style={attachmentChipStyle(theme)}>
            <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
              <PixelIcon name="camera" size={14} style={{ marginRight: theme.spacing.xs }} />
              <Text style={[captionText, { flex: 1 }]} numberOfLines={1}>
                Textbook page captured — AI will read it when forging.
              </Text>
            </View>
            <Text
              onPress={() => setPhotoBase64(null)}
              style={[hudLabelText, { color: theme.colors.redstone, marginLeft: theme.spacing.sm }]}
            >
              REMOVE
            </Text>
          </View>
        ) : null}
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: theme.spacing.sm }}>
          <View style={{ flex: 1, marginRight: theme.spacing.sm }}>
            <PixelButton
              icon="old_script"
              label="PICK PDF"
              onPress={pickChapterPdf}
              color={theme.colors.slotSurface}
              textStyle={{ color: theme.colors.textPrimary }}
              style={{ marginBottom: 0 }}
            />
          </View>
          <View style={{ flex: 1 }}>
            <PixelButton
              icon="camera"
              label="SNAP TEXTBOOK"
              onPress={snapTextbookPage}
              color={theme.colors.slotSurface}
              textStyle={{ color: theme.colors.textPrimary }}
              style={{ marginBottom: 0 }}
            />
          </View>
        </View>
        <PixelButton
          icon="pixel_monster"
          label={forging ? 'FORGING BOSS...' : 'FORGE BOSS STAGE'}
          onPress={forgeStage}
          color={theme.colors.enchanted}
          disabled={forging}
        />
      </PixelCard>

      {/* World map — Mario-style horizontal roadmap */}
      <PixelCard
        icon="map"
        title="STORY ROADMAP"
        badge={`${chapters.filter((c) => c.cleared).length}/${chapters.length} CLEARED`}
        badgeColor={theme.colors.emerald}
      >
        <ChapterRoadmap chapters={chapters} onEnterStage={startBattle} />
      </PixelCard>

      {/* Battle — full-screen modal so the fight is immediately visible
          after tapping a roadmap node (the old inline card sat below the
          fold). */}
      {battle && currentQuestion ? (
        <Modal visible transparent animationType="fade" onRequestClose={confirmExitBattle}>
          <View style={{ flex: 1, backgroundColor: theme.colors.overlayScrim, justifyContent: 'center', padding: theme.spacing.md }}>
            <ScrollView style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', paddingTop: theme.spacing.xl }}>
              {/* Close lives on its own row above the card so it can't collide
                  with the Q1/3 badge on the PixelCard title bar. */}
              <View style={{ flexDirection: 'row', justifyContent: 'flex-end' }}>
                <Pressable
                  onPress={confirmExitBattle}
                  accessibilityRole="button"
                  accessibilityLabel="Close battle"
                  hitSlop={8}
                  style={{ minHeight: 44, justifyContent: 'center', alignItems: 'center', paddingLeft: theme.spacing.lg }}
                >
                  <Text style={[hudLabelText, { color: theme.colors.redstone }]}>✕ CLOSE</Text>
                </Pressable>
              </View>
              <PixelCard
                icon="pixel_monster" title={battle.chapter.npc_name}
                badge={`Q${battle.questionIndex + 1}/${battle.chapter.questions.length}`}
                badgeColor={theme.colors.redstone}
              >
                  <Text style={[bodyText, { color: theme.colors.enchanted, marginBottom: theme.spacing.sm }]}>
                    {battle.questionIndex === 0 ? battle.chapter.npc_intro : 'The boss awaits your answer...'}
                  </Text>
                  <PixelProgressBar value={battle.correctCount} max={battle.chapter.questions.length} color={theme.colors.emerald} />
                  <PixelSlot style={{ marginTop: theme.spacing.sm }}>
                    <Text style={[hudTitleText, { fontSize: theme.typography.body, lineHeight: 18 }]}>{currentQuestion.prompt}</Text>
                  </PixelSlot>
                  {currentQuestion.options.map((option, i) => {
                    const isSelected = battle.selected === i;
                    const isCorrect = i === currentQuestion.correct_index;
                    let color = theme.colors.slotSurface;
                    let textColor = theme.colors.textPrimary;
                    let optionIcon: PixelIconName | undefined;
                    if (battle.revealed && isCorrect) {
                      color = theme.colors.emerald;
                      textColor = theme.colors.onAccent;
                      optionIcon = 'check';
                    } else if (battle.revealed && isSelected) {
                      color = theme.colors.redstone;
                      textColor = theme.colors.onAccent;
                      optionIcon = 'cross';
                    } else if (isSelected) {
                      color = theme.colors.diamond;
                      textColor = theme.colors.onAccent;
                    }
                    return (
                      <PixelButton
                        key={i}
                        icon={optionIcon}
                        label={option}
                        onPress={() => answer(i)}
                        color={color}
                        textStyle={{ color: textColor, textAlign: 'left' }}
                        inert={battle.revealed}
                      />
                    );
                  })}
                  {battle.revealed && currentQuestion.explanation ? (
                    <Text style={[captionText, { color: theme.colors.textSecondary, marginBottom: theme.spacing.sm }]}>
                      {currentQuestion.explanation}
                    </Text>
                  ) : null}
                  {battle.revealed ? (
                    <PixelButton
                      icon={battle.finished ? 'check' : 'question_mark'} label={battle.finished ? 'FINISH BATTLE' : 'NEXT QUESTION'}
                      onPress={nextQuestion}
                      color={theme.colors.gold}
                    />
                  ) : null}
                </PixelCard>
            </ScrollView>

            {/* Leave-battle confirm (in-app — web Alert is a no-op). Nested
                inside the battle Modal: sibling Modals may not present on iOS
                while another Modal is already up. */}
            <PixelConfirmModal
              visible={confirmExitVisible}
              title="LEAVE BATTLE?"
              message="Progress in this battle will not be saved."
              confirmLabel="LEAVE"
              cancelLabel="KEEP FIGHTING"
              destructive
              onConfirm={() => {
                setConfirmExitVisible(false);
                setBattle(null);
              }}
              onCancel={() => setConfirmExitVisible(false)}
            />
            {noticeElement}
          </View>
        </Modal>
      ) : null}
      {/* Outside a battle, notices render at the root; during one, inside the
          battle Modal (above) so iOS can present them. */}
      {battle && currentQuestion ? null : noticeElement}
    </ScrollView>
  );
}
