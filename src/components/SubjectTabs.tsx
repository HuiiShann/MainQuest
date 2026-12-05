import React from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import { withAlpha } from './hud';
import { useSubjectTone } from './PixelCard';
import { IconFlask, IconMath, IconScroll, IconSubjectAll, IconSubjectGeneral } from './pixelIcons';
import { useAppTheme } from '../theme/ThemeContext';
import { makeType, readableInk } from '../theme/hudTheme';

/** Shared quest-list layout for Child and Parent: subject side tabs + status pills. */

export const SUBJECT_TABS = ['All', 'Math', 'Science', 'English', 'General'] as const;
export type SubjectTab = (typeof SUBJECT_TABS)[number];
const RAIL_WIDTH = 52;

export function SubjectGlyph({ subject, size = 22 }: { subject: SubjectTab; size?: number }) {
  if (subject === 'Math') return <IconMath size={size} />;
  if (subject === 'Science') return <IconFlask size={size} />;
  if (subject === 'English') return <IconScroll size={size} />;
  if (subject === 'General') return <IconSubjectGeneral size={size} />;
  return <IconSubjectAll size={size} />;
}

export interface FilterPill<T extends string> {
  id: T;
  label: string;
  /** Uses the danger color when active (e.g. Overdue). */
  danger?: boolean;
}

/** Row of equal-width status pills ("All 12 / Proof 3 / Overdue 2"). */
export function FilterPills<T extends string>({
  pills,
  active,
  onSelect,
}: {
  pills: FilterPill<T>[];
  active: T;
  onSelect: (id: T) => void;
}) {
  const theme = useAppTheme();
  const type = makeType(theme);
  return (
    <View style={{ flexDirection: 'row', gap: 8, marginBottom: 10 }} accessibilityRole="tablist">
      {pills.map((pill) => {
        const on = active === pill.id;
        const bg = on ? (pill.danger ? theme.danger : theme.primary) : 'transparent';
        return (
          <Pressable
            key={pill.id}
            onPress={() => onSelect(pill.id)}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            style={{
              flex: 1,
              minHeight: 40,
              justifyContent: 'center',
              alignItems: 'center',
              borderRadius: 8,
              borderWidth: 2,
              borderColor: on ? bg : theme.border,
              backgroundColor: bg,
              ...(Platform.OS === 'web' ? ({ cursor: 'pointer' } as object) : null),
            }}
          >
            <Text style={[type.button, { fontSize: 13, color: on ? readableInk(bg) : theme.textSecondary }]} numberOfLines={1}>
              {pill.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/**
 * Subject side tabs (like a category rail) joined to a list panel. The
 * active tab pokes out and merges with the panel; `children` is the list.
 */
export function SubjectBoard({
  subject,
  onSelectSubject,
  countFor,
  children,
}: {
  subject: SubjectTab;
  onSelectSubject: (s: SubjectTab) => void;
  countFor: (s: SubjectTab) => number;
  children: React.ReactNode;
}) {
  const theme = useAppTheme();
  const type = makeType(theme);
  const subjectTone = useSubjectTone();
  const allTone = { fg: theme.text, border: theme.border, bg: withAlpha(theme.slot, 0.68) };
  const toneOf = (s: SubjectTab) => (s === 'All' ? allTone : subjectTone(s));
  const activeTone = toneOf(subject);

  return (
    <View style={{ flexDirection: 'row' }}>
      <View style={{ width: RAIL_WIDTH, gap: 6, zIndex: 1 }} accessibilityRole="tablist">
        {SUBJECT_TABS.map((s) => {
          const active = subject === s;
          const tone = toneOf(s);
          return (
            <Pressable
              key={s}
              onPress={() => onSelectSubject(s)}
              accessibilityRole="tab"
              accessibilityLabel={`${s}, ${countFor(s)} quests`}
              accessibilityState={{ selected: active }}
              style={{
                width: active ? RAIL_WIDTH : RAIL_WIDTH - 6,
                height: 52,
                alignItems: 'center',
                justifyContent: 'center',
                borderTopLeftRadius: 10,
                borderBottomLeftRadius: 10,
                borderWidth: 2,
                borderRightWidth: active ? 0 : 2,
                borderColor: active ? tone.fg : tone.border,
                backgroundColor: active ? theme.panel : tone.bg,
                overflow: 'visible',
                ...(Platform.OS === 'web' ? ({ cursor: 'pointer' } as object) : null),
              }}
            >
              {active ? (
                <View
                  pointerEvents="none"
                  style={{
                    position: 'absolute',
                    top: 0,
                    bottom: 0,
                    right: -2,
                    width: 4,
                    backgroundColor: theme.panel,
                  }}
                />
              ) : null}
              <SubjectGlyph subject={s} size={active ? 24 : 20} />
              <Text style={{ fontFamily: type.button.fontFamily, fontSize: 11, color: tone.fg, marginTop: 2 }}>{countFor(s)}</Text>
            </Pressable>
          );
        })}
      </View>

      <View
        style={{
          flex: 1,
          minWidth: 0,
          minHeight: 5 * 58 + 6,
          marginLeft: -2,
          borderWidth: 2,
          borderColor: activeTone.fg,
          borderRadius: 10,
          borderTopLeftRadius: subject === 'All' ? 0 : 10,
          backgroundColor: theme.panel,
          padding: 8,
          gap: 8,
        }}
      >
        <Text style={[type.sectionTitle, { fontSize: 13, color: activeTone.fg }]}>{subject === 'All' ? 'All subjects' : subject}</Text>
        {children}
      </View>
    </View>
  );
}
