import React, { useEffect, useRef, useState } from 'react';
import { LayoutChangeEvent, NativeScrollEvent, NativeSyntheticEvent, Pressable, ScrollView, ScrollViewInstance, Text, View } from 'react-native';
import { PixelIcon, usePixelStyles } from '../components/PixelCard';
import { useAppTheme } from '../theme/ThemeContext';
import { NpcChapter, NpcSubject } from '../types/database';

const NODE_SIZE = 96;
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
  const theme = useAppTheme();
  const { hudLabelText, captionText } = usePixelStyles();
  const laneRefs = useRef<Record<string, ScrollViewInstance | null>>({});
  // Per lane: has the far edge been scrolled to (fade hidden)?
  const [edgeReached, setEdgeReached] = useState<Record<string, boolean>>({});
  const laneLayoutWidth = useRef<Record<string, number>>({});
  const laneContentWidth = useRef<Record<string, number>>({});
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
      ? 'MATH REALM'
      : subject === 'English'
        ? 'ENGLISH REALM'
        : `${subject.toUpperCase()} REALM`;

  // Auto-scroll each lane to the first uncleared node so the next fight is
  // immediately visible without manual swiping.
  useEffect(() => {
    for (const { subject, items } of bySubject) {
      const lane = laneRefs.current[subject];
      if (!lane) continue;
      const firstOpen = items.findIndex((c) => !c.cleared);
      const target = firstOpen <= 0 ? 0 : Math.max(0, (firstOpen - 1) * NODE_SPACING);
      lane.scrollTo({ x: target, animated: false });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chapters]);

  const evaluateLaneWidth = (subject: string) => {
    const layout = laneLayoutWidth.current[subject] ?? 0;
    const content = laneContentWidth.current[subject] ?? 0;
    if (layout > 0 && content > 0) {
      const fits = content <= layout + 4;
      setEdgeReached((prev) => (prev[subject] === fits ? prev : { ...prev, [subject]: fits }));
    }
  };

  const onLaneLayout = (subject: string) => (e: LayoutChangeEvent) => {
    laneLayoutWidth.current[subject] = e.nativeEvent.layout.width;
    evaluateLaneWidth(subject);
  };

  const onLaneContentSize = (subject: string) => (w: number) => {
    laneContentWidth.current[subject] = w;
    evaluateLaneWidth(subject);
  };

  const onLaneScroll = (subject: string) =>
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      const { contentOffset, layoutMeasurement, contentSize } = e.nativeEvent;
      const atEdge = contentOffset.x + layoutMeasurement.width >= contentSize.width - 4;
      setEdgeReached((prev) => (prev[subject] === atEdge ? prev : { ...prev, [subject]: atEdge }));
    };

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
                ref={(r) => {
                  laneRefs.current[subject] = r;
                }}
                onScroll={onLaneScroll(subject)}
                onLayout={onLaneLayout(subject)}
                onContentSizeChange={onLaneContentSize(subject)}
                scrollEventThrottle={64}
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
                        <Pressable
                          onPress={() => !locked && onEnterStage(chapter)}
                          accessibilityRole="button"
                          accessibilityLabel={`${chapter.chapter_title}, ${locked ? 'locked' : isCleared ? 'cleared' : 'ready to fight'}`}
                          accessibilityState={{ disabled: locked }}
                          disabled={locked}
                          style={{
                            width: NODE_SIZE,
                            alignItems: 'center',
                            backgroundColor: isCleared ? theme.colors.emeraldTint : theme.colors.slotSurface,
                            borderWidth: theme.borders.outline,
                            borderColor: isCleared ? theme.colors.emerald : locked ? theme.colors.slotShadowBorder : accent(subject),
                            padding: theme.spacing.xs,
                          }}
                        >
                          <PixelIcon
                            name={isCleared ? 'check' : locked ? 'question_mark' : 'pixel_monster'}
                            size={22}
                            style={{ marginTop: 2 }}
                          />
                          <Text
                            style={{
                              fontFamily: theme.typography.mono,
                              fontSize: theme.typography.micro + 1,
                              fontWeight: '700',
                              color: isCleared ? theme.colors.emerald : theme.colors.textPrimary,
                              textAlign: 'center',
                              marginTop: 2,
                              minHeight: 30,
                            }}
                            numberOfLines={2}
                          >
                            {chapter.chapter_title}
                          </Text>
                          {/* Status label is display-only — the whole node is the tap target. */}
                          <Text
                            style={{
                              fontFamily: theme.typography.mono,
                              fontSize: theme.typography.micro + 1,
                              fontWeight: '700',
                              color: locked ? theme.colors.textMuted : theme.colors.onAccent,
                              backgroundColor: locked ? theme.colors.slotSurface : isCleared ? theme.colors.emerald : theme.colors.gold,
                              paddingHorizontal: 5,
                              paddingVertical: 3,
                              marginTop: 2,
                            }}
                          >
                            {locked ? 'LOCKED' : isCleared ? 'AGAIN' : 'FIGHT'}
                          </Text>
                        </Pressable>
                      </React.Fragment>
                    );
                  })}
                </View>
              </ScrollView>
              {/* Edge fade: four steps of increasing opacity hint the lane
                  continues; hidden once the far end is reached. */}
              {edgeReached[subject] ? null : (
                <View style={{ position: 'absolute', right: 0, top: 0, bottom: 0, width: 24, flexDirection: 'row', pointerEvents: 'none' }}>
                  {[0.12, 0.3, 0.55, 0.85].map((opacity, i) => (
                    <View key={i} style={{ flex: 1, backgroundColor: theme.colors.cardSurface, opacity }} />
                  ))}
                </View>
              )}
            </View>
          </View>
        ))
      )}
    </ScrollView>
  );
}
