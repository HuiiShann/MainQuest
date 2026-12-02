import React, { useCallback, useEffect, useState } from 'react';
import { Alert, ScrollView, Text, TextInput, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { File } from 'expo-file-system';
import {
  PixelButton,
  PixelCard,
  PixelProgressBar,
  PixelSlot,
  bodyText,
  captionText,
  hudLabelText,
  hudTitleText,
} from '../components/PixelCard';
import { PixelDarkTheme } from '../theme/pixelDarkTheme';
import { NpcChapter, NpcQuestion, NpcSubject } from '../types/database';
import { GeneratedNpcStage, generateNpcStage } from '../services/ilmuAi';
import { addChapter, loadAppData, markChapterCleared } from '../services/storageService';

const theme = PixelDarkTheme;

const attachmentChipStyle = {
  flexDirection: 'row' as const,
  justifyContent: 'space-between' as const,
  alignItems: 'center' as const,
  backgroundColor: theme.colors.slotSurface,
  borderWidth: 2,
  borderColor: theme.colors.enchanted,
  padding: theme.spacing.sm,
  marginBottom: theme.spacing.sm,
};

interface BattleState {
  chapter: NpcChapter;
  questionIndex: number;
  selected: number | null;
  revealed: boolean;
  correctCount: number;
  finished: boolean;
}

export function TextbookNpcScreen() {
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
    refresh();
  }, [refresh]);

  const forgeStage = async () => {
    if (!notesInput.trim() && !photoBase64 && !pdfName) {
      Alert.alert('INPUT NEEDED', 'Pick a chapter PDF, snap the textbook, or type the notes first.');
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
      Alert.alert('BOSS STAGE FORGED!', `"${stage.npc_name}" now guards this chapter on your world map.`);
    } catch {
      Alert.alert('FORGE FAILED', 'Could not generate the boss stage. Try again.');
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
        Alert.alert(
          'PDF SELECTED',
          `"${asset.name}" is set as this chapter's source. PDF text cannot be read on-device yet — also type or paste the key points, or snap the pages so the AI can see them.`,
        );
        return;
      }
      // Plain-text file: read its content straight into the notes box.
      const text = await new File(asset.uri).text();
      if (text && text.trim()) {
        setNotesInput(text.trim().slice(0, 4000));
        setPdfName(asset.name);
      } else {
        Alert.alert('EMPTY FILE', 'That file has no readable text.');
      }
    } catch {
      Alert.alert('PICK FAILED', 'Could not read that file. Try again.');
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
        Alert.alert('SNAP FAILED', 'Could not read image data. Retake the photo.');
        return;
      }
      setPhotoBase64(base64);
      setPdfName(null);
    } catch {
      Alert.alert('SNAP FAILED', 'Something went wrong. Try snapping again.');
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
    if (!battle || battle.revealed) return;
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
        Alert.alert(
          '🎉 STAGE CLEARED!',
          `${battle.chapter.npc_name} bows to your knowledge! +${battle.chapter.reward_coins} coins earned.`,
        );
      } else if (!passed) {
        Alert.alert('💀 STAGE FAILED', 'You need at least 50% to pass. Study the explanations and retry!');
      }
      setBattle(null);
    } else {
      setBattle({
        ...battle,
        questionIndex: battle.questionIndex + 1,
        selected: null,
        revealed: false,
      });
    }
  };

  const currentQuestion = battle ? battle.chapter.questions[battle.questionIndex] : null;

  return (
    <ScrollView style={{ flex: 1, backgroundColor: theme.colors.canvas }} contentContainerStyle={{ padding: theme.spacing.md }}>
      {/* Forge stage */}
      <PixelCard title="FORGE TEXTBOOK BOSS STAGE" badge="NPC SMITH" badgeColor={theme.colors.enchanted}>
        <View style={{ flexDirection: 'row', marginBottom: theme.spacing.sm }}>
          {(['Math', 'English'] as NpcSubject[]).map((s) => (
            <View key={s} style={{ flex: 1, marginRight: s === 'Math' ? theme.spacing.sm : 0 }}>
              <PixelButton
                label={s === 'Math' ? '🧮 MATH' : '📖 ENGLISH'}
                onPress={() => setSubject(s)}
                color={subject === s ? theme.colors.enchanted : theme.colors.slotSurface}
                textStyle={{ color: subject === s ? '#121412' : theme.colors.textSecondary }}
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
          <View style={attachmentChipStyle}>
            <Text style={[captionText, { flex: 1 }]} numberOfLines={1}>
              📄 {pdfName}
            </Text>
            <Text
              onPress={() => setPdfName(null)}
              style={[hudLabelText, { color: theme.colors.redstone, marginLeft: theme.spacing.sm }]}
            >
              ✕ REMOVE
            </Text>
          </View>
        ) : null}
        {photoBase64 ? (
          <View style={attachmentChipStyle}>
            <Text style={[captionText, { flex: 1 }]} numberOfLines={1}>
              📸 Textbook page captured — AI will read it when forging.
            </Text>
            <Text
              onPress={() => setPhotoBase64(null)}
              style={[hudLabelText, { color: theme.colors.redstone, marginLeft: theme.spacing.sm }]}
            >
              ✕ REMOVE
            </Text>
          </View>
        ) : null}
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: theme.spacing.sm }}>
          <View style={{ flex: 1, marginRight: theme.spacing.sm }}>
            <PixelButton
              label="📄 PICK PDF"
              onPress={pickChapterPdf}
              color={theme.colors.slotSurface}
              textStyle={{ color: theme.colors.textPrimary }}
              style={{ marginBottom: 0 }}
            />
          </View>
          <View style={{ flex: 1 }}>
            <PixelButton
              label="📷 SNAP TEXTBOOK"
              onPress={snapTextbookPage}
              color={theme.colors.slotSurface}
              textStyle={{ color: theme.colors.textPrimary }}
              style={{ marginBottom: 0 }}
            />
          </View>
        </View>
        <PixelButton
          label={forging ? '⚙️ FORGING BOSS...' : '🔮 FORGE BOSS STAGE'}
          onPress={forgeStage}
          color={theme.colors.enchanted}
          disabled={forging}
        />
      </PixelCard>

      {/* World map */}
      <PixelCard title="WORLD MAP CHAPTERS" badge={`${chapters.filter((c) => c.cleared).length}/${chapters.length} CLEARED`} badgeColor={theme.colors.emerald}>
        {chapters.length === 0 ? (
          <Text style={captionText}>No stages forged yet. Create a boss stage from your textbook notes!</Text>
        ) : (
          chapters.map((chapter) => (
            <PixelSlot key={chapter.id}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 2 }}>
                <Text style={[hudTitleText, { flex: 1, fontSize: theme.typography.body }]} numberOfLines={2}>
                  {chapter.cleared ? '🏆 ' : '👾 '}
                  {chapter.chapter_title}
                </Text>
                <View style={{ backgroundColor: theme.colors.enchantedDeep, paddingHorizontal: theme.spacing.xs, marginLeft: theme.spacing.xs }}>
                  <Text style={[hudLabelText, { color: theme.colors.enchanted }]}>{chapter.subject}</Text>
                </View>
              </View>
              <Text style={captionText}>
                {chapter.cleared ? 'CLEARED' : `BOSS: ${chapter.npc_name}`} · 💰 {chapter.reward_coins} coins
              </Text>
              <PixelButton
                label={chapter.cleared ? '⚔️ REBATTLE' : '⚔️ ENTER STAGE'}
                onPress={() => startBattle(chapter)}
                color={chapter.cleared ? theme.colors.emeraldDeep : theme.colors.enchanted}
                textStyle={{ color: chapter.cleared ? theme.colors.textSecondary : '#121412' }}
                style={{ marginTop: theme.spacing.xs, marginBottom: 0 }}
              />
            </PixelSlot>
          ))
        )}
      </PixelCard>

      {/* Battle modal */}
      {battle && currentQuestion ? (
        <PixelCard
          title={`👾 ${battle.chapter.npc_name}`}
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
            if (battle.revealed && isCorrect) {
              color = theme.colors.emerald;
              textColor = '#121412';
            } else if (battle.revealed && isSelected) {
              color = theme.colors.redstone;
              textColor = '#121412';
            } else if (isSelected) {
              color = theme.colors.diamond;
              textColor = '#121412';
            }
            return (
              <PixelButton
                key={i}
                label={option}
                onPress={() => answer(i)}
                color={color}
                textStyle={{ color: textColor, textAlign: 'left' }}
                disabled={battle.revealed}
              />
            );
          })}
          {battle.revealed && currentQuestion.explanation ? (
            <Text style={[captionText, { color: theme.colors.textSecondary, marginBottom: theme.spacing.sm }]}>
              💡 {currentQuestion.explanation}
            </Text>
          ) : null}
          {battle.revealed ? (
            <PixelButton
              label={battle.finished ? '🏁 FINISH BATTLE' : '➡️ NEXT QUESTION'}
              onPress={nextQuestion}
              color={theme.colors.gold}
            />
          ) : null}
        </PixelCard>
      ) : null}
    </ScrollView>
  );
}
