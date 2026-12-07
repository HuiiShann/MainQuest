/**
 * BossBattleScreen — Sketch 5: Monster Quiz BattleField.
 * Top third: arena with player vs monster, hit animations, monster HP bar.
 * Bottom two thirds: MCQ card with 4 options and a dynamic heart life bar
 * (matches quiz count when < 5, capped at 5 when quiz count >= 5).
 * Wrong answer → monster hits avatar, -1 heart. Correct → avatar hits monster,
 * -1 wizard HP (wizard HP equals the number of quiz questions). Win → "Earned" (+coins/+mins
 * persisted through awardCoinsAndMinutes). Lose → "Try Again". Pause modal
 * offers Quit / Replay / resume X. Recap reviews missed questions.
 */

import { useSafeInsets } from '../../components/AppSafeArea';
import { PixelGlyph } from '../../components/story/PixelGlyph';
import React, { useCallback, useRef, useState } from 'react';
import { Image, ImageSourcePropType, Modal, Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { FantasyMapColors as C } from '../../theme/storyMapTheme';
import { fonts } from '../../theme/hudTheme';
import { BattleSprite, OUTFIT_BATTLE_SCENES, hasOutfitBattle } from '../../components/story/BattleSprite';
import { AvatarVariant, genderToSpriteVariant, WalkableSpriteAvatar } from '../../components/story/WalkableSpriteAvatar';
import type { AvatarConfig } from '../../constants/avatarSkins';
import { StoryChapter, StoryQuizQuestion, BOSS_REWARD_COINS, BOSS_REWARD_MINS } from '../../types/story';
import { loadStoryData, markBossDefeated, shuffleQuiz } from '../../services/storyService';
import { awardCoinsAndMinutes } from '../../services/storageService';

const MAX_USER_HEARTS = 5;

const PAUSE_IMG = require('../../../assets/sign_button/07_pause_button.png');
const RED_CLOSE_IMG = require('../../../assets/sign_button/04_red_square_close.png');
const WOOD_CLOSE_IMG = require('../../../assets/sign_button/08_wood_square_close.png');
const HOME_IMG = require('../../../assets/sign_button/10_home_button.png');
const EXIT_IMG = require('../../../assets/sign_button/11_red_exit_button.png');
const REPLAY_IMG = require('../../../assets/sign_button/12_replay_button.png');
const MAP_IMG = require('../../../assets/UI_emoji/03_treasure_map.png');
const MAP_BUTTON_IMG = require('../../../assets/sign_button/09_map_button.png');
const LIBRARY_BATTLE_BG = require('../../../assets/background/library_battle.png');
const HEART_FULL_IMG = require('../../../assets/UI_emoji/heart_icon.png');
const HEART_EMPTY_IMG = require('../../../assets/UI_emoji/heart_empty.png');
const MALE_WINS_IMG = require('../../../assets/sprites/male_wins_clean.png');
const WIZARD_WINS_IMG = require('../../../assets/sprites/wizard_wins_clean.png');
const COINS_IMG = require('../../../assets/UI_emoji/coins.png');
const CONTROLLER_IMG = require('../../../assets/UI_emoji/controller.png');

type BattlePhase = 'fighting' | 'won' | 'lost';

interface BattleRuntime {
  questions: StoryQuizQuestion[];
  index: number;
  maxHearts: number;
  hearts: number;
  wizardMaxHp: number;
  wizardHp: number;
  phase: BattlePhase;
  /** Questions answered wrong during this run. */
  mistakes: { question: StoryQuizQuestion; chosen: number }[];
}

function freshRuntime(quiz: StoryQuizQuestion[]): BattleRuntime {
  const questions = shuffleQuiz(quiz);
  const quizCount = Math.max(1, questions.length);
  // If quiz count < 5: both wizard and user health = quiz count.
  // Else (>= 5): wizard health = quiz count, user health = 5.
  const wizardMaxHp = quizCount;
  const maxHearts = quizCount < MAX_USER_HEARTS ? quizCount : MAX_USER_HEARTS;
  return {
    questions,
    index: 0,
    maxHearts,
    hearts: maxHearts,
    wizardMaxHp,
    wizardHp: wizardMaxHp,
    phase: 'fighting',
    mistakes: [],
  };
}

function Heart({ filled, size = 28 }: { filled: boolean; size?: number }) {
  return (
    <Image
      source={filled ? HEART_FULL_IMG : HEART_EMPTY_IMG}
      resizeMode="contain"
      style={{ width: size, height: Math.round(size * 0.91) }}
    />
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
  avatarConfig,
  onQuit,
  onHome,
}: {
  mapId: string;
  chapter: StoryChapter;
  avatarVariant?: AvatarVariant;
  avatarConfig?: AvatarConfig;
  /** Quit → back to the sub-chapter map (boss undefeated). */
  onQuit: () => void;
  /** Home → all the way back to Choose Map (bottom nav restored). */
  onHome: () => void;
}) {
  const safe = useSafeInsets();
  const playerVariant: AvatarVariant = avatarConfig ? genderToSpriteVariant(avatarConfig.variant) : avatarVariant;
  const playerSkin = avatarConfig?.skinId ?? 'default';
  // Outfits with their own battle sheet (and boys in the school uniform) use
  // the animated battle sprite; anything else falls back to the walk sprite.
  const outfitBattle = hasOutfitBattle(playerSkin, playerVariant);
  const useBattleSprite = outfitBattle || (playerSkin === 'default' && playerVariant === 'male');
  const outfitScenes = outfitBattle ? OUTFIT_BATTLE_SCENES[`${playerSkin}:${playerVariant}`] : undefined;
  const { width: windowWidth } = useWindowDimensions();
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
          const hearts = correct ? prev.hearts : Math.max(0, prev.hearts - 1);
          const wizardHp = correct ? Math.max(0, prev.wizardHp - 1) : prev.wizardHp;
          const last = prev.index >= prev.questions.length - 1;
          let phase: BattlePhase = 'fighting';
          if (wizardHp <= 0) phase = 'won';
          else if (hearts <= 0) phase = 'lost';
          else if (last) {
            phase = hearts / Math.max(1, prev.maxHearts) > wizardHp / Math.max(1, prev.wizardMaxHp) ? 'won' : 'lost';
          }
          return { ...prev, mistakes, hearts, wizardHp, phase, index: last ? prev.index : prev.index + 1 };
        });
        setRevealed(false);
        setSelected(null);
      }, 900);
    },
    [revealed, rt.phase, question],
  );

  const grantReward = useCallback(async () => {
    if (rewardedRef.current) return;
    rewardedRef.current = true;
    // Rewards are paid once per boss: replays are practice, so a child can't
    // farm coins and game time by beating the same boss again.
    const story = await loadStoryData();
    const alreadyCleared = story.maps
      .find((m) => m.id === mapId)
      ?.chapters.find((c) => c.id === chapter.id)?.bossDefeated;
    if (alreadyCleared) {
      setEarned({ coins: 0, mins: 0 });
      return;
    }
    await markBossDefeated(mapId, chapter.id);
    await awardCoinsAndMinutes(BOSS_REWARD_COINS, BOSS_REWARD_MINS);
    setEarned({ coins: BOSS_REWARD_COINS, mins: BOSS_REWARD_MINS });
  }, [mapId, chapter.id]);

  React.useEffect(() => {
    if (rt.phase === 'won') void Promise.resolve().then(grantReward);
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
  const replayWin = earned !== null && earned.coins === 0 && earned.mins === 0;
  const wizardHpRatio = rt.wizardHp / Math.max(1, rt.wizardMaxHp);
  const totalQuestions = rt.questions.length;
  const answeredCount =
    totalQuestions === 0
      ? 0
      : rt.phase === 'fighting'
        ? Math.min(totalQuestions, rt.index + (revealed ? 1 : 0))
        : totalQuestions;
  const remainingCount = Math.max(0, totalQuestions - answeredCount);
  const cleanChapterHeading = `${chapter.label}: ${
    chapter.title
      .trim()
      .replace(/^(?:chapter|chap\.?|ch\.?|unit|lesson|module|part|bab)\s*[.-]?\s*\d+\s*[:.\-–—]?\s*/i, '')
      .trim() || chapter.title
  }`;
  // Fit full width of library_battle.png cleanly on Android (e.g. Pixel 8 ~412dp)
  // so both left & right edges of the green carpet stay 100% visible.
  const arenaImgHeight = Math.max(148, Math.min(196, Math.round(windowWidth / 2.35)));

  return (
    <View style={{ flex: 1, backgroundColor: C.timberDeep }}>
      {/* ---- Upper third: topic + quiz counter header, library battlefield, HP bar ---- */}
      <View style={{ backgroundColor: C.umberOutline, borderBottomWidth: 4, borderColor: C.umberOutline }}>
        {/* Top bar: Chapter topic + answered/total quiz counter + pause button */}
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            paddingHorizontal: 12,
            paddingTop: 10,
            paddingBottom: 6,
            backgroundColor: C.timberDeep,
            borderBottomWidth: 2,
            borderColor: C.umberOutline,
          }}
        >
          <View style={{ width: 34 }} />
          <View style={{ flex: 1, alignItems: 'center', paddingHorizontal: 6 }}>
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
              {cleanChapterHeading}
            </Text>
            <Text
              style={{
                fontFamily: fonts.px,
                fontSize: 12.5,
                fontWeight: '700',
                color: C.goldActive,
                marginTop: 2,
              }}
            >
              Quiz {answeredCount}/{totalQuestions} answered · {remainingCount} left
            </Text>
          </View>
          <Pressable onPress={() => setPaused(true)} hitSlop={8} style={{ width: 34, alignItems: 'flex-end' }}>
            <Image source={PAUSE_IMG} resizeMode="contain" style={{ width: 32, height: 26 }} />
          </Pressable>
        </View>

        {/* Library battle scene fitted to phone width — avatars stand on the edges of the green carpet */}
        <View style={{ width: windowWidth, height: arenaImgHeight, overflow: 'hidden' }}>
          <Image
            source={LIBRARY_BATTLE_BG}
            resizeMode="stretch"
            pointerEvents="none"
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              width: windowWidth,
              height: arenaImgHeight,
            }}
          />

          {/* Player standing on the left edge of the green carpet */}
          <View
            style={{
              position: 'absolute',
              left: Math.round(windowWidth * 0.08),
              bottom: Math.round(arenaImgHeight * 0.07),
              transform: [{ translateX: hitAnim === 'player' ? 8 : 0 }],
            }}
          >
            {useBattleSprite ? (
              <BattleSprite
                character="male"
                skinId={outfitBattle ? playerSkin : undefined}
                variant={playerVariant}
                attackTrigger={playerAttack}
                size={outfitBattle ? 92 : 74}
              />
            ) : (
              <WalkableSpriteAvatar
                variant={playerVariant}
                skinId={playerSkin}
                direction="right"
                frameIndex={hitAnim === 'monster' ? 1 : 0}
                isMoving={hitAnim === 'monster'}
                size={72}
              />
            )}
          </View>

          {/* Wizard boss standing on the right edge of the green carpet */}
          <View
            style={{
              position: 'absolute',
              right: Math.round(windowWidth * 0.06),
              bottom: Math.round(arenaImgHeight * 0.07),
              transform: [{ translateX: hitAnim === 'monster' ? -8 : 0 }],
            }}
          >
            <BattleSprite character="wizard" attackTrigger={wizardAttack} size={86} />
          </View>
        </View>

        {/* Wizard HP bar */}
        <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 7, backgroundColor: C.timberDeep }}>
          <Text style={{ fontFamily: fonts.px, fontSize: 13, fontWeight: '700', color: C.pathCream, marginRight: 8 }}>HP</Text>
          <View style={{ flex: 1, height: 16, backgroundColor: 'rgba(59,34,22,0.6)', borderWidth: 3, borderColor: C.umberOutline }}>
            <View style={{ width: `${Math.round(wizardHpRatio * 100)}%`, height: '100%', backgroundColor: wizardHpRatio > 0.35 ? C.mossLight : C.bossRed }} />
          </View>
          <Text style={{ fontFamily: fonts.px, fontSize: 12, fontWeight: '700', color: C.pathCream, marginLeft: 8 }}>
            {rt.wizardHp}/{rt.wizardMaxHp}
          </Text>
        </View>
      </View>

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
                      <Text style={{ fontFamily: fonts.px, fontSize: 12.5, color: C.mossDeep, marginTop: 4 }}>{question.explanation}</Text>
                    ) : null}
                  </Pressable>
                );
              })}
            </View>
          </ScrollView>
        ) : (
          <Text style={{ fontFamily: fonts.px, color: C.pathCream, textAlign: 'center' }}>No quiz questions — forge this chapter again.</Text>
        )}

        {/* User heart life bar (matches quiz count when < 5, capped at 5 otherwise) */}
        <View style={{ flexDirection: 'row', justifyContent: 'center', marginTop: 4 }}>
          {Array.from({ length: rt.maxHearts }, (_, i) => (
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
            <View
              style={{
                flexDirection: 'row',
                justifyContent: 'space-evenly',
                alignItems: 'center',
                paddingTop: 6,
                paddingBottom: 4,
              }}
            >
              <Pressable
                onPress={onQuit}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel="Exit battle"
                style={({ pressed }) => ({
                  alignItems: 'center',
                  opacity: pressed ? 0.78 : 1,
                  transform: [{ scale: pressed ? 0.94 : 1 }],
                })}
              >
                <Image source={EXIT_IMG} resizeMode="contain" style={{ width: 60, height: 60 }} />
                <Text style={{ fontFamily: fonts.px, fontSize: 13, fontWeight: '700', color: C.signText, marginTop: 6 }}>
                  EXIT
                </Text>
              </Pressable>

              <Pressable
                onPress={replay}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel="Replay battle"
                style={({ pressed }) => ({
                  alignItems: 'center',
                  opacity: pressed ? 0.78 : 1,
                  transform: [{ scale: pressed ? 0.94 : 1 }],
                })}
              >
                <Image source={REPLAY_IMG} resizeMode="contain" style={{ width: 60, height: 60 }} />
                <Text style={{ fontFamily: fonts.px, fontSize: 13, fontWeight: '700', color: C.signText, marginTop: 6 }}>
                  REPLAY
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* ---- Win modal: Earned ---- */}
      <Modal visible={rt.phase === 'won' && !showRecap} transparent animationType="fade">
        <View style={{ flex: 1, backgroundColor: 'rgba(20,10,4,0.92)', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
          <View style={{ width: '100%', maxWidth: 340, backgroundColor: C.parchment, borderWidth: 4, borderColor: C.umberOutline, padding: 20, alignItems: 'center' }}>
            <Text style={{ fontFamily: fonts.px, fontSize: 22, fontWeight: '700', color: C.signText, marginBottom: 10 }}>
              {replayWin ? 'Cleared again!' : 'Earned!'}
            </Text>
            <Image
              source={outfitScenes?.win ?? MALE_WINS_IMG}
              resizeMode="contain"
              style={{ width: 220, height: 155, marginBottom: 12 }}
            />
            {replayWin ? (
              <Text style={{ fontFamily: fonts.px, fontSize: 14, color: C.signText, textAlign: 'center', marginBottom: 16 }}>
                Reward already claimed for this boss. Great practice!
              </Text>
            ) : (
            <>
            <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 4 }}>
              <Text style={{ fontFamily: fonts.px, fontSize: 16, fontWeight: '700', color: C.signText }}>
                +{earned?.coins ?? BOSS_REWARD_COINS}
              </Text>
              <Image source={COINS_IMG} resizeMode="contain" style={{ width: 18, height: 18, marginHorizontal: 6 }} />
              <Text style={{ fontFamily: fonts.px, fontSize: 16, fontWeight: '700', color: C.signText }}>
                coins
              </Text>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 16 }}>
              <Text style={{ fontFamily: fonts.px, fontSize: 16, fontWeight: '700', color: C.signText }}>
                +{earned?.mins ?? BOSS_REWARD_MINS} min game time
              </Text>
              <Image source={CONTROLLER_IMG} resizeMode="contain" style={{ width: 18, height: 18, marginLeft: 6 }} />
            </View>
            </>
            )}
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
            <Text style={{ fontFamily: fonts.px, fontSize: 22, fontWeight: '700', color: C.bossRed, marginBottom: 10 }}>Try Again!</Text>
            <Image
              source={outfitScenes?.lose ?? WIZARD_WINS_IMG}
              resizeMode="contain"
              style={{ width: 240, height: 155, marginBottom: 14 }}
            />
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', width: '100%', flexWrap: 'wrap' }}>
              <IconBtn imageSource={REPLAY_IMG} onPress={replay} />
              <IconBtn imageSource={MAP_BUTTON_IMG} onPress={onQuit} />
              <IconBtn imageSource={WOOD_CLOSE_IMG} onPress={() => setShowRecap(true)} />
              <IconBtn imageSource={HOME_IMG} onPress={onHome} />
            </View>
          </View>
        </View>
      </Modal>

      {/* ---- Recap mistakes modal ---- */}
      <Modal visible={showRecap} transparent animationType="slide">
        <View style={{ flex: 1, backgroundColor: 'rgba(20,10,4,0.95)', padding: 18, paddingTop: 56, paddingBottom: 18 + safe.bottom }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 12 }}>
            <Text style={{ flex: 1, fontFamily: fonts.px, fontSize: 18, fontWeight: '700', color: C.pathCream }}>Recap Mistakes</Text>
            <Pressable onPress={() => setShowRecap(false)} hitSlop={8}>
              <Image source={RED_CLOSE_IMG} resizeMode="contain" style={{ width: 36, height: 36 }} />
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={{ paddingBottom: 24 }}>
            {rt.mistakes.length === 0 ? (
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <PixelGlyph name="crown" size={22} style={{ marginRight: 8 }} />
                <Text style={{ flex: 1, fontFamily: fonts.px, fontSize: 14, color: C.pathCream }}>Perfect run — no mistakes to review!</Text>
              </View>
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
                    <Text style={{ fontFamily: fonts.px, fontSize: 12.5, color: C.timberDeep, marginTop: 4 }}>{m.question.explanation}</Text>
                  ) : null}
                </View>
              ))
            )}
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}
