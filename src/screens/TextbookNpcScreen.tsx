import React, { useCallback, useEffect, useState } from 'react';
import { Alert, ScrollView, Text, TextInput, View } from 'react-native';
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
    if (!notesInput.trim()) {
      Alert.alert('INPUT NEEDED', 'Type or paste the textbook chapter notes first.');
      return;
    }
    setForging(true);
    try {
      const stage: GeneratedNpcStage = await generateNpcStage(subject, notesInput.trim());
      await addChapter({
        subject,
        chapter_title: stage.chapter_title,
        npc_name: stage.npc_name,
        npc_intro: stage.npc_intro,
        questions: stage.questions,
        reward_coins: 20,
      });
      setNotesInput('');
      await refresh();
      Alert.alert('BOSS STAGE FORGED!', `"${stage.npc_name}" now guards this chapter on your world map.`);
    } catch {
      Alert.alert('FORGE FAILED', 'Could not generate the boss stage. Try again.');
    } finally {
      setForging(false);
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
