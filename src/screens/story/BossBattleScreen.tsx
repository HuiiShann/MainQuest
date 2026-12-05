/**
 * BossBattleScreen — Sketch 5: Monster Quiz BattleField.
 * Top third: arena with player vs monster, hit animations, monster HP bar.
 * Bottom two thirds: MCQ card with 4 options and a 5-heart life bar.
 * Wrong answer → monster hits avatar, -1 heart. Correct → avatar hits monster,
 * HP drops proportionally to total questions. Win → "Earned" (+coins/+mins
 * persisted through awardCoinsAndMinutes). Lose → "Try Again". Pause modal
 * offers Quit / Replay / resume X. Recap reviews missed questions.
 */

import React, { useCallback, useMemo, useRef, useState } from 'react';
import { Image, ImageSourcePropType, Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { PixelButton } from '../../components/PixelCard';
import { FantasyMapColors as C } from '../../theme/storyMapTheme';
import { fonts } from '../../theme/hudTheme';
import { BattleSprite } from '../../components/story/BattleSprite';
import { AvatarVariant, WalkableSpriteAvatar } from '../../components/story/WalkableSpriteAvatar';
import { StoryChapter, StoryQuizQuestion, BOSS_REWARD_COINS, BOSS_REWARD_MINS } from '../../types/story';
import { markBossDefeated, shuffleQuiz } from '../../services/storyService';
import { awardCoinsAndMinutes } from '../../services/storageService';

const TOTAL_HEARTS = 5;

const PAUSE_IMG = require('../../../assets/sign_button/07_pause_button.png');
const RED_CLOSE_IMG = require('../../../assets/sign_button/04_red_square_close.png');
const WOOD_CLOSE_IMG = require('../../../assets/sign_button/08_wood_square_close.png');
const HOME_IMG = require('../../../assets/sign_button/10_home_button.png');
const EXIT_IMG = require('../../../assets/sign_button/11_red_exit_button.png');
const REPLAY_IMG = require('../../../assets/sign_button/12_replay_button.png');
const MAP_IMG = require('../../../assets/UI_emoji/03_treasure_map.png');

type BattlePhase = 'fighting' | 'won' | 'lost';

interface BattleRuntime {
  questions: StoryQuizQuestion[];
  index: number;
  hearts: number;
  monsterHp: number; // 0..1
  phase: BattlePhase;
  /** Questions answered wrong during this run. */
  mistakes: { question: StoryQuizQuestion; chosen: number }[];
}

function freshRuntime(quiz: StoryQuizQuestion[]): BattleRuntime {
  const questions = shuffleQuiz(quiz);
  return {
    questions,
    index: 0,
    hearts: TOTAL_HEARTS,
    monsterHp: 1,
    phase: 'fighting',
    mistakes: [],
  };
}

function Heart({ filled, size = 20 }: { filled: boolean; size?: number }) {
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      {filled ? (
        <View style={{ width: size, height: size, backgroundColor: C.bossRed, borderWidth: 2, borderColor: C.umberOutline, borderRadius: 3, transform: [{ rotate: '45deg' }] }}>
          <View style={{ position: 'absolute', left: -size * 0.28, top: -size * 0.18, width: size * 0.5, height: size * 0.5, backgroundColor: C.bossRed, borderRadius: size * 0.25, borderWidth: 2, borderColor: C.umberOutline }} />
          <View style={{ position: 'absolute', left: size * 0.28 - 1, top: -size * 0.18, width: size * 0.5, height: size * 0.5, backgroundColor: C.bossRed, borderRadius: size * 0.25, borderWidth: 2, borderColor: C.umberOutline }} />
        </View>
      ) : (
        <View style={{ width: size, height: size, backgroundColor: 'rgba(59,34,22,0.25)', borderWidth: 2, borderColor: C.umberOutline, borderRadius: 3, transform: [{ rotate: '45deg' }] }}>
          <View style={{ position: 'absolute', left: -size * 0.28, top: -size * 0.18, width: size * 0.5, height: size * 0.5, backgroundColor: 'rgba(59,34,22,0.25)', borderRadius: size * 0.25, borderWidth: 2, borderColor: C.umberOutline }} />
          <View style={{ position: 'absolute', left: size * 0.28 - 1, top: -size * 0.18, width: size * 0.5, height: size * 0.5, backgroundColor: 'rgba(59,34,22,0.25)', borderRadius: size * 0.25, borderWidth: 2, borderColor: C.umberOutline }} />
        </View>
      )}
    </View>
  );
}

/** Clickable pixel-art action icon for battle end bars (no frame — the PNG is the button). */
function IconBtn({ imageSource, size = 38, onPress }: { imageSource: ImageSourcePropType; size?: number; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} hitSlop={8} style={{ alignItems: 'center', justifyContent: 'center' }}>
      <Image source={imageSource} resizeMode="contain" style={{ width: size, height: size }} />
    </Pressable>
  );
}

export function BossBattleScreen({
  mapId,
  chapter,
  avatarVariant = 'male',
  onQuit,
  onHome,
}: {
  mapId: string;
  chapter: StoryChapter;
  avatarVariant?: AvatarVariant;
  /** Quit → back to the sub-chapter map (boss undefeated). */
  onQuit: () => void;
  /** Home → all the way back to Choose Map (bottom nav restored). */
  onHome: () => void;
}) {
  const [rt, setRt] = useState<BattleRuntime>(() => freshRuntime(chapter.quiz));
  const [selected, setSelected] = useState<number | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [paused, setPaused] = useState(false);
  const [showRecap, setShowRecap] = useState(false);
  /** 'player' | 'monster' — whose hit shake is playing. */
  const [hitAnim, setHitAnim] = useState<'player' | 'monster' | null>(null);
  /** One-shot attack animation triggers (bumped per answered question). */
  const [playerAttack, setPlayerAttack] = useState(0);
  const [wizardAttack, setWizardAttack] = useState(0);
  const [earned, setEarned] = useState<{ coins: number; mins: number } | null>(null);
  const rewardedRef = useRef(false);

  const question = rt.questions[rt.index];
  const hpPerHit = useMemo(() => (rt.questions.length ? 1 / rt.questions.length : 0.2), [rt.questions.length]);

  const answer = useCallback(
    (choice: number) => {
      if (revealed || rt.phase !== 'fighting') return;
      setSelected(choice);
      setRevealed(true);
      const correct = choice === question.correctIndex;
      setHitAnim(correct ? 'monster' : 'player');
      if (correct) setPlayerAttack((n) => n + 1);
      else setWizardAttack((n) => n + 1);
      setTimeout(() => setHitAnim(null), 500);
      setTimeout(() => {
        setRt((prev) => {
          if (prev.phase !== 'fighting') return prev;
          const mistakes = correct ? prev.mistakes : [...prev.mistakes, { question: prev.questions[prev.index], chosen: choice }];
          const hearts = correct ? prev.hearts : prev.hearts - 1;
          const monsterHp = correct ? Math.max(0, prev.monsterHp - hpPerHit) : prev.monsterHp;
          const last = prev.index >= prev.questions.length - 1;
          let phase: BattlePhase = 'fighting';
          if (monsterHp <= 0) phase = 'won';
          else if (hearts <= 0) phase = 'lost';
          else if (last) phase = hearts > monsterHp / hpPerHit ? 'won' : 'lost'; // out of questions: higher HP share wins
          return { ...prev, mistakes, hearts, monsterHp, phase, index: last ? prev.index : prev.index + 1 };
        });
        setRevealed(false);
        setSelected(null);
      }, 900);
    },
    [revealed, rt.phase, question, hpPerHit],
  );

  const grantReward = useCallback(async () => {
    if (rewardedRef.current) return;
    rewardedRef.current = true;
    await markBossDefeated(mapId, chapter.id);
    await awardCoinsAndMinutes(BOSS_REWARD_COINS, BOSS_REWARD_MINS);
    setEarned({ coins: BOSS_REWARD_COINS, mins: BOSS_REWARD_MINS });
  }, [mapId, chapter.id]);

  React.useEffect(() => {
    if (rt.phase === 'won') void grantReward();
  }, [rt.phase, grantReward]);

  const replay = () => {
    rewardedRef.current = false;
    setEarned(null);
    setShowRecap(false);
    setPaused(false);
    setRt(freshRuntime(chapter.quiz));
    setRevealed(false);
    setSelected(null);
  };

  const battleOver = rt.phase !== 'fighting';

  return (
    <View style={{ flex: 1, backgroundColor: C.timberDeep }}>
      {/* ---- Upper third: battlefield arena ---- */}
      <View style={{ height: '34%', backgroundColor: C.mossDeep, borderBottomWidth: 4, borderColor: C.umberOutline, paddingTop: 42 }}>
        <View style={{ flex: 1, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', paddingHorizontal: 22, paddingBottom: 6 }}>
          {/* player (hit shake on monster attack) */}
          <View style={{ transform: [{ translateX: hitAnim === 'player' ? 8 : 0 }] }}>
            {avatarVariant === 'female' ? (
              <WalkableSpriteAvatar
                variant="female"
                direction="right"
                frameIndex={hitAnim === 'monster' ? 1 : 0}
                size={68}
              />
            ) : (
              <BattleSprite character="male" attackTrigger={playerAttack} size={72} />
            )}
          </View>
          <Text style={{ fontFamily: fonts.px, fontSize: 12, fontWeight: '700', color: C.pathCream, marginBottom: 18 }}>
            {`${chapter.label}: ${chapter.title.trim().replace(/^(?:chapter|chap\.?|ch\.?|unit|lesson|module|part|bab)\s*[.-]?\s*\d+\s*[:.\-–—]?\s*/i, '').trim() || chapter.title}`}
          </Text>
          {/* monster (hit shake on player attack) */}
          <View style={{ transform: [{ translateX: hitAnim === 'monster' ? -8 : 0 }] }}>
            <BattleSprite character="wizard" attackTrigger={wizardAttack} size={88} />
          </View>
        </View>

        {/* Monster HP bar */}
        <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingBottom: 8 }}>
          <Text style={{ fontFamily: fonts.px, fontSize: 13, fontWeight: '700', color: C.pathCream, marginRight: 8 }}>HP</Text>
          <View style={{ flex: 1, height: 16, backgroundColor: 'rgba(59,34,22,0.6)', borderWidth: 3, borderColor: C.umberOutline }}>
            <View style={{ width: `${Math.round(rt.monsterHp * 100)}%`, height: '100%', backgroundColor: rt.monsterHp > 0.35 ? C.mossLight : C.bossRed }} />
          </View>
        </View>
      </View>

      {/* pause button */}
      <Pressable
        onPress={() => setPaused(true)}
        style={{ position: 'absolute', top: 46, right: 12, zIndex: 30 }}
        hitSlop={8}
      >
        <Image source={PAUSE_IMG} resizeMode="contain" style={{ width: 32, height: 26 }} />
      </Pressable>

      {/* ---- Bottom two thirds: quiz card ---- */}
      <View style={{ flex: 1, padding: 14 }}>
        {question ? (
          <ScrollView contentContainerStyle={{ paddingBottom: 12 }}>
            <View style={{ backgroundColor: C.parchment, borderWidth: 4, borderColor: C.umberOutline, padding: 14 }}>
              <Text style={{ fontFamily: fonts.px, fontSize: 15, fontWeight: '700', color: C.signText, marginBottom: 12 }}>
                Q{rt.index + 1}. {question.prompt}
              </Text>
              {question.options.map((opt, i) => {
                const isCorrect = i === question.correctIndex;
                const isChosen = i === selected;
                const bg = revealed && isCorrect ? C.mossLight : revealed && isChosen ? C.bossRed : C.pathCream;
                return (
                  <Pressable
                    key={i}
                    onPress={() => answer(i)}
                    disabled={revealed || battleOver}
                    style={{
                      backgroundColor: bg,
                      borderWidth: 3,
                      borderColor: C.umberOutline,
                      padding: 12,
                      marginBottom: 10,
                    }}
                  >
                    <Text style={{ fontFamily: fonts.px, fontSize: 13, fontWeight: '700', color: C.signText }}>
                      {String.fromCharCode(65 + i)}. {opt}
                    </Text>
                    {revealed && isCorrect ? (
                      <Text style={{ fontFamily: fonts.px, fontSize: 11, color: C.mossDeep, marginTop: 4 }}>{question.explanation}</Text>
                    ) : null}
                  </Pressable>
                );
              })}
            </View>
          </ScrollView>
        ) : (
          <Text style={{ fontFamily: fonts.px, color: C.pathCream, textAlign: 'center' }}>No quiz questions — forge this chapter again.</Text>
        )}

        {/* 5-heart life bar */}
        <View style={{ flexDirection: 'row', justifyContent: 'center', marginTop: 4 }}>
          {Array.from({ length: TOTAL_HEARTS }, (_, i) => (
            <View key={i} style={{ marginHorizontal: 4 }}>
              <Heart filled={i < rt.hearts} />
            </View>
          ))}
        </View>
      </View>

      {/* ---- Pause modal ---- */}
      <Modal visible={paused} transparent animationType="fade">
        <View style={{ flex: 1, backgroundColor: 'rgba(20,10,4,0.9)', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
          <View style={{ width: '100%', maxWidth: 320, backgroundColor: C.parchment, borderWidth: 4, borderColor: C.umberOutline, padding: 18 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <Text style={{ fontFamily: fonts.px, fontSize: 18, fontWeight: '700', color: C.signText }}>Pause</Text>
              <Pressable onPress={() => setPaused(false)} hitSlop={8}>
                <Image source={RED_CLOSE_IMG} resizeMode="contain" style={{ width: 34, height: 34 }} />
              </Pressable>
            </View>
            <PixelButton label="QUIT" image={EXIT_IMG} imageSize={14} onPress={onQuit} color={C.pathDeep} textStyle={{ color: C.signText }} style={{ marginBottom: 10 }} />
            <PixelButton label="REPLAY" image={REPLAY_IMG} imageSize={14} onPress={replay} color={C.goldActive} style={{ marginBottom: 0 }} />
          </View>
        </View>
      </Modal>

      {/* ---- Win modal: Earned ---- */}
      <Modal visible={rt.phase === 'won' && !showRecap} transparent animationType="fade">
        <View style={{ flex: 1, backgroundColor: 'rgba(20,10,4,0.92)', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
          <View style={{ width: '100%', maxWidth: 340, backgroundColor: C.parchment, borderWidth: 4, borderColor: C.umberOutline, padding: 20, alignItems: 'center' }}>
            <Text style={{ fontFamily: fonts.px, fontSize: 22, fontWeight: '700', color: C.signText, marginBottom: 12 }}>Earned!</Text>
            <Text style={{ fontFamily: fonts.px, fontSize: 16, fontWeight: '700', color: C.signText }}>
              +{earned?.coins ?? BOSS_REWARD_COINS} 🪙 coins
            </Text>
            <Text style={{ fontFamily: fonts.px, fontSize: 16, fontWeight: '700', color: C.signText, marginBottom: 16 }}>
              +{earned?.mins ?? BOSS_REWARD_MINS} min game time 🎮
            </Text>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', width: '100%' }}>
              <IconBtn imageSource={MAP_IMG} onPress={onQuit} />
              <IconBtn imageSource={WOOD_CLOSE_IMG} onPress={() => setShowRecap(true)} />
              <IconBtn imageSource={HOME_IMG} onPress={onHome} />
            </View>
          </View>
        </View>
      </Modal>

      {/* ---- Lose modal: Try Again ---- */}
      <Modal visible={rt.phase === 'lost' && !showRecap} transparent animationType="fade">
        <View style={{ flex: 1, backgroundColor: 'rgba(20,10,4,0.92)', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
          <View style={{ width: '100%', maxWidth: 340, backgroundColor: C.parchment, borderWidth: 4, borderColor: C.umberOutline, padding: 20, alignItems: 'center' }}>
            <Text style={{ fontFamily: fonts.px, fontSize: 22, fontWeight: '700', color: C.bossRed, marginBottom: 16 }}>Try Again!</Text>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', width: '100%', flexWrap: 'wrap' }}>
              <IconBtn imageSource={REPLAY_IMG} onPress={replay} />
              <IconBtn imageSource={MAP_IMG} onPress={onQuit} />
              <IconBtn imageSource={WOOD_CLOSE_IMG} onPress={() => setShowRecap(true)} />
              <IconBtn imageSource={HOME_IMG} onPress={onHome} />
            </View>
          </View>
        </View>
      </Modal>

      {/* ---- Recap mistakes modal ---- */}
      <Modal visible={showRecap} transparent animationType="slide">
        <View style={{ flex: 1, backgroundColor: 'rgba(20,10,4,0.95)', padding: 18, paddingTop: 56 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 12 }}>
            <Text style={{ flex: 1, fontFamily: fonts.px, fontSize: 18, fontWeight: '700', color: C.pathCream }}>Recap Mistakes</Text>
            <Pressable onPress={() => setShowRecap(false)} hitSlop={8}>
              <Image source={RED_CLOSE_IMG} resizeMode="contain" style={{ width: 36, height: 36 }} />
            </Pressable>
          </View>
          <ScrollView>
            {rt.mistakes.length === 0 ? (
              <Text style={{ fontFamily: fonts.px, fontSize: 14, color: C.pathCream }}>Perfect run — no mistakes to review! 🎉</Text>
            ) : (
              rt.mistakes.map((m, i) => (
                <View key={i} style={{ backgroundColor: C.parchment, borderWidth: 3, borderColor: C.umberOutline, padding: 12, marginBottom: 10 }}>
                  <Text style={{ fontFamily: fonts.px, fontSize: 13, fontWeight: '700', color: C.signText, marginBottom: 6 }}>
                    {m.question.prompt}
                  </Text>
                  <Text style={{ fontFamily: fonts.px, fontSize: 12, color: C.bossRed }}>
                    Your answer: {m.question.options[m.chosen]}
                  </Text>
                  <Text style={{ fontFamily: fonts.px, fontSize: 12, color: C.mossDeep }}>
                    Correct: {m.question.options[m.question.correctIndex]}
                  </Text>
                  {m.question.explanation ? (
                    <Text style={{ fontFamily: fonts.px, fontSize: 11, color: C.timberDeep, marginTop: 4 }}>{m.question.explanation}</Text>
                  ) : null}
                </View>
              ))
            )}
            <PixelButton
              label="REPLAY BATTLE"
              image={REPLAY_IMG}
              imageSize={14}
              onPress={replay}
              color={C.goldActive}
              style={{ marginTop: 6 }}
            />
            <PixelButton label="HOME" image={HOME_IMG} imageSize={14} onPress={onHome} color={C.timber} textStyle={{ color: C.signText }} />
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}
