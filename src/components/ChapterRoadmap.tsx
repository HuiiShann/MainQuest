import React from 'react';
import { Dimensions, ScrollView, Text, View } from 'react-native';
import { PixelButton, captionText, hudLabelText, hudTitleText } from '../components/PixelCard';
import { PixelDarkTheme } from '../theme/pixelDarkTheme';
import { NpcChapter, NpcSubject } from '../types/database';

const theme = PixelDarkTheme;
const { width: SCREEN_W } = Dimensions.get('window');
const NODE_SIZE = 84;
const NODE_GAP = 26;
const NODE_SPACING = NODE_SIZE + NODE_GAP;

interface ChapterRoadmapProps {
  chapters: NpcChapter[];
  onEnterStage: (chapter: NpcChapter) => void;
}

/**
 * Mario-world-map style horizontal roadmap: chapters are checkpoint nodes
 * connected by a dotted path, grouped into subject lanes. Cleared stages fly
 * a victory flag; uncleared ones show the guarding boss.
 */
export function ChapterRoadmap({ chapters, onEnterStage }: ChapterRoadmapProps) {
  const bySubject: { subject: NpcSubject; items: NpcChapter[] }[] = [];
  for (const subject of ['Math', 'English'] as NpcSubject[]) {
    const items = chapters.filter((c) => c.subject === subject);
    if (items.length) bySubject.push({ subject, items });
  }
  const otherSubjects = chapters
    .map((c) => c.subject)
    .filter((s): s is Exclude<NpcSubject, 'Math' | 'English'> => s !== 'Math' && s !== 'English');
  const otherSubjectNames = Array.from(new Set(otherSubjects));
  for (const subject of otherSubjectNames) {
    bySubject.push({ subject, items: chapters.filter((c) => c.subject === subject) });
  }

  const laneColor: Record<string, string> = {
    Math: theme.colors.diamond,
    English: theme.colors.enchanted,
  };
  const accent = (subject: string) => laneColor[subject] ?? theme.colors.emerald;

  const realmLabel = (subject: string) =>
    subject === 'Math'
      ? '🧮 MATH REALM'
      : subject === 'English'
        ? '📖 ENGLISH REALM'
        : `⚔️ ${subject.toUpperCase()} REALM`;

  return (
    <ScrollView
      horizontal={false}
      style={{ flex: 1, backgroundColor: theme.colors.canvas }}
      contentContainerStyle={{ padding: theme.spacing.md }}
    >
      {bySubject.length === 0 ? (
        <Text style={captionText}>
          No chapters on the map yet — forge a boss stage from your textbook below!
        </Text>
      ) : (
        bySubject.map(({ subject, items }) => (
          <View key={subject} style={{ marginBottom: theme.spacing.md }}>
            <Text style={[hudLabelText, { color: accent(subject), marginBottom: theme.spacing.xs, letterSpacing: 2 }]}>
              {realmLabel(subject)}
            </Text>
            <View
              style={{
                backgroundColor: theme.colors.cardSurface,
                borderWidth: theme.borders.outline,
                borderColor: theme.colors.outline,
                padding: theme.spacing.md,
              }}
            >
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ paddingRight: theme.spacing.xl }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  {items.map((chapter, index) => {
                    const isCleared = chapter.cleared;
                    const locked = !isCleared && index > 0 && !items[index - 1].cleared;
                    return (
                      <React.Fragment key={chapter.id}>
                        {index > 0 ? (
                          <View style={{ width: NODE_GAP, height: 4, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }}>
                            {[0, 1, 2].map((dot) => (
                              <View
                                key={dot}
                                style={{
                                  width: 6,
                                  height: 6,
                                  backgroundColor: items[index - 1].cleared ? accent(subject) : theme.colors.slotShadowBorder,
                                  marginHorizontal: 2,
                                }}
                              />
                            ))}
                          </View>
                        ) : null}
                        <View
                          style={{
                            width: NODE_SIZE,
                            alignItems: 'center',
                            backgroundColor: isCleared ? theme.colors.emeraldDeep : theme.colors.slotSurface,
                            borderWidth: theme.borders.outline,
                            borderColor: isCleared ? theme.colors.emerald : locked ? theme.colors.slotShadowBorder : accent(subject),
                            padding: theme.spacing.xs,
                          }}
                        >
                          <Text style={{ fontSize: 24 }}>{isCleared ? '🚩' : locked ? '🔒' : '👾'}</Text>
                          <Text
                            style={{
                              fontFamily: theme.typography.mono,
                              fontSize: 8,
                              fontWeight: '700',
                              color: isCleared ? theme.colors.emerald : theme.colors.textPrimary,
                              textAlign: 'center',
                              marginTop: 2,
                              height: 30,
                            }}
                            numberOfLines={3}
                          >
                            {chapter.chapter_title.slice(0, 34)}
                          </Text>
                          <Text
                            onPress={() => !locked && onEnterStage(chapter)}
                            style={{
                              fontFamily: theme.typography.mono,
                              fontSize: 8,
                              fontWeight: '700',
                              color: locked ? theme.colors.textMuted : '#0A1428',
                              backgroundColor: locked ? theme.colors.slotSurface : isCleared ? theme.colors.emerald : theme.colors.gold,
                              paddingHorizontal: 5,
                              paddingVertical: 3,
                              marginTop: 2,
                            }}
                          >
                            {locked ? 'LOCKED' : isCleared ? 'AGAIN' : 'FIGHT'}
                          </Text>
                        </View>
                      </React.Fragment>
                    );
                  })}
                </View>
              </ScrollView>
            </View>
          </View>
        ))
      )}
    </ScrollView>
  );
}
