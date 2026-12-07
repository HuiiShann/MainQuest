/**
 * summaryParts — building blocks for the redesigned Parent Summary screen.
 * Calmer than the pixel HUD panels: flat cards with a soft 1.5px border,
 * one strongly-bordered StatusBanner for the verdict, and compact controls.
 * All colors come from the active theme palette (no hex values here).
 */

import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { HudBar, HudButton } from './hud';
import { StudentAvatar } from './StudentAvatar';
import { fonts, makeType, readableInk } from '../theme/hudTheme';
import { useAppTheme } from '../theme/ThemeContext';
import { AppTheme } from '../theme/pixelDarkTheme';

export type Severity = 'good' | 'warn' | 'bad';

type FeatherName = React.ComponentProps<typeof Feather>['name'];

const SEV_ICONS: Record<Severity, FeatherName> = {
  good: 'check-circle',
  warn: 'alert-triangle',
  bad: 'alert-octagon',
};

const sevStyle = (t: AppTheme, s: Severity): { fg: string; bg: string; bd: string; icon: FeatherName } => ({
  fg: s === 'good' ? t.success : s === 'warn' ? t.warn : t.danger,
  bg: s === 'good' ? t.successBg : s === 'warn' ? t.warnBg : t.dangerBg,
  bd: s === 'good' ? t.successBorder : s === 'warn' ? t.warnBorder : t.dangerBorder,
  icon: SEV_ICONS[s],
});

/** Flat card: 1.5px soft border, radius 10. No nested frames. */
export function Card({ children, style }: { children?: React.ReactNode; style?: object }) {
  const t = useAppTheme();
  return (
    <View
      style={[
        { backgroundColor: t.panel, borderWidth: 1.5, borderColor: t.borderSoft, borderRadius: 10, padding: 14 },
        style,
      ]}
    >
      {children}
    </View>
  );
}

/** Verdict banner at the top of the screen — the only strongly-bordered block. */
export function StatusBanner({
  severity,
  title,
  body,
  actions,
}: {
  severity: Severity;
  title: string;
  body: string;
  actions?: { label: string; onPress: () => void }[];
}) {
  const t = useAppTheme();
  const type = makeType(t);
  const s = sevStyle(t, severity);
  return (
    <View style={{ backgroundColor: s.bg, borderWidth: 2, borderColor: s.bd, borderRadius: 10, padding: 14, gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Feather name={s.icon} size={20} color={s.fg} />
        <Text style={[type.sectionTitle, { color: s.fg }]}>{title}</Text>
      </View>
      <Text style={{ fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: t.text }}>{body}</Text>
      {actions?.length ? (
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 4 }}>
          {actions.map((a, i) => (
            <View key={a.label} style={{ flex: 1 }}>
              <HudButton
                label={a.label}
                onPress={a.onPress}
                variant={i === 0 ? 'primary' : 'secondary'}
                style={{ marginBottom: 0 }}
              />
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

/**
 * KPI card: value, short sub-label, change vs the previous period, optional
 * thin bar. The delta arrow + colored text keep the change readable without
 * color alone.
 */
export function KpiCard({
  label,
  value,
  sub,
  delta,
  deltaUnit = '',
  deltaSuffix,
  goodWhen = 'up',
  bar,
  barColor,
  barMax,
  style,
}: {
  label: string;
  value: string;
  sub?: string;
  delta?: number;
  deltaUnit?: string;
  /** e.g. "vs last week" / "vs previous 30 days". */
  deltaSuffix?: string;
  goodWhen?: 'up' | 'down';
  bar?: number;
  barColor?: string;
  barMax?: number;
  style?: object;
}) {
  const t = useAppTheme();
  const type = makeType(t);
  const good = delta === undefined || delta === 0 ? undefined : delta > 0 === (goodWhen === 'up');
  const dColor = good === undefined ? t.textMuted : good ? t.success : t.danger;
  return (
    <Card style={[{ flex: 1, gap: 6 }, style]}>
      <Text style={type.muted}>{label}</Text>
      <Text style={type.statNumber}>{value}</Text>
      {sub ? <Text style={type.muted}>{sub}</Text> : null}
      {bar !== undefined ? <HudBar value={bar} max={barMax} color={barColor ?? t.primary} /> : null}
      {delta !== undefined ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 18 }}>
          <Feather
            name={delta === 0 ? 'minus' : delta > 0 ? 'arrow-up' : 'arrow-down'}
            size={14}
            color={dColor}
          />
          <Text style={{ fontFamily: fonts.bodySemi, fontSize: 12, color: dColor }}>
            {Math.abs(delta)}
            {deltaUnit} {deltaSuffix ?? 'vs previous'}
          </Text>
        </View>
      ) : null}
    </Card>
  );
}

/** Compact 7 / 30 day toggle. */
export function RangeToggle({ value, onChange }: { value: 7 | 30; onChange: (v: 7 | 30) => void }) {
  const t = useAppTheme();
  return (
    <View
      style={{ flexDirection: 'row', backgroundColor: t.slot, borderRadius: 8, borderWidth: 1.5, borderColor: t.borderSoft, padding: 2 }}
      accessibilityRole="tablist"
    >
      {[7, 30].map((v) => {
        const on = v === value;
        return (
          <Pressable
            key={v}
            onPress={() => onChange(v as 7 | 30)}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={`${v} days`}
            hitSlop={{ top: 6, bottom: 6 }}
            style={{
              minWidth: 52,
              minHeight: 40,
              alignItems: 'center',
              justifyContent: 'center',
              borderRadius: 6,
              backgroundColor: on ? t.primary : 'transparent',
            }}
          >
            <Text style={{ fontFamily: fonts.px, fontSize: 13, color: on ? readableInk(t.primary) : t.textHeading }}>
              {v}D
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Child switcher replacing the floating name chip (avatar + name + level). */
export function ChildSwitcher({
  kids,
  activeId,
  onChange,
}: {
  kids: { id: string; name: string; level?: number; skinId?: string; variant?: 'boy' | 'girl' }[];
  activeId: string;
  onChange: (id: string) => void;
}) {
  const t = useAppTheme();
  const type = makeType(t);
  return (
    <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
      {kids.map((k) => {
        const on = k.id === activeId;
        return (
          <Pressable
            key={k.id}
            onPress={() => onChange(k.id)}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            accessibilityLabel={`Switch to ${k.name}`}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 8,
              minHeight: 48,
              paddingHorizontal: 10,
              borderRadius: 10,
              borderWidth: 2,
              borderColor: on ? t.primary : t.borderSoft,
              backgroundColor: on ? t.navActiveBg : t.panel,
            }}
          >
            <StudentAvatar skinId={k.skinId} variant={k.variant ?? 'boy'} size={32} showBadge={false} />
            <View>
              <Text style={[type.button, { color: t.text }]}>{k.name}</Text>
              {k.level !== undefined ? <Text style={type.muted}>Lv {k.level}</Text> : null}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

/**
 * Daily playtime chart with a dashed limit line, per-day bars colored by
 * over/under the limit, an average line, and tap-to-inspect. data length
 * follows the 7/30 toggle.
 */
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "2026-11-28" -> "28 Nov" (falls back to the raw tail if not a date). */
function shortDate(iso: string): string {
  const m = /^\d{4}-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return iso.slice(-5);
  return `${Number(m[2])} ${MONTHS[Number(m[1]) - 1] ?? ''}`.trim();
}

export function LimitChart({
  data,
  limit,
  avg,
}: {
  data: { date: string; minutes: number }[];
  limit: number;
  avg: number;
}) {
  const t = useAppTheme();
  const type = makeType(t);
  const [sel, setSel] = useState<number | null>(null);
  const [plotWidth, setPlotWidth] = useState(0);
  const PLOT = 140;
  const max = Math.max(limit * 1.5, ...data.map((d) => d.minutes), 1);
  const y = (m: number) => Math.round((m / max) * PLOT);
  const step = data.length > 10 ? 5 : 1;
  const s = sel !== null ? data[sel] : null;
  return (
    <View>
      <Text style={[type.muted, { minHeight: 18, marginBottom: 4, color: s ? t.text : t.textMuted }]}>
        {s
          ? `${s.date}: ${s.minutes} min${s.minutes > limit ? ` (${s.minutes - limit} over)` : ' (within limit)'}`
          : 'Tap a bar for details'}
      </Text>
      <View style={{ height: PLOT }}>
        <View style={{ flex: 1, flexDirection: 'row', alignItems: 'flex-end', gap: data.length > 10 ? 2 : 6 }}>
          {data.map((d, i) => (
            <Pressable
              key={d.date}
              onPress={() => setSel(i === sel ? null : i)}
              accessibilityRole="button"
              accessibilityLabel={`${d.date}, ${d.minutes} minutes`}
              style={{ flex: 1, height: PLOT, justifyContent: 'flex-end' }}
            >
              <View
                style={{
                  height: Math.max(y(d.minutes), 3),
                  backgroundColor: d.minutes > limit ? t.danger : t.success,
                  borderRadius: 2,
                  opacity: sel === null || sel === i ? 1 : 0.45,
                }}
              />
            </Pressable>
          ))}
        </View>
        {/* Dashed limit line */}
        <View
          pointerEvents="none"
          style={{ position: 'absolute', left: 0, right: 0, bottom: y(limit), borderTopWidth: 1.5, borderStyle: 'dashed', borderColor: t.warn }}
        />
        {/* Average line */}
        <View
          pointerEvents="none"
          style={{ position: 'absolute', left: 0, right: 0, bottom: y(avg), borderTopWidth: 1, borderColor: t.textMuted, opacity: 0.7 }}
        />
      </View>
      {/* Date labels: a few wide labels centred under their bar (not one squeezed
          label per bar, which truncated to "1…" on the 30-day view). */}
      <View style={{ height: 16, marginTop: 4 }} onLayout={(e) => setPlotWidth(e.nativeEvent.layout.width)}>
        {plotWidth > 0
          ? data.map((d, i) => {
              const isLast = i === data.length - 1;
              if (i % step !== 0 && !isLast) return null;
              // Skip a regular label that would collide with the last one.
              if (!isLast && data.length - 1 - i < step / 2 && step > 1) return null;
              const slot = plotWidth / data.length;
              const LABEL_W = 44;
              const left = Math.min(Math.max(slot * i + slot / 2 - LABEL_W / 2, 0), plotWidth - LABEL_W);
              return (
                <Text
                  key={d.date}
                  numberOfLines={1}
                  style={[type.muted, { position: 'absolute', left, width: LABEL_W, fontSize: 10, textAlign: 'center' }]}
                >
                  {shortDate(d.date)}
                </Text>
              );
            })
          : null}
      </View>
      <View style={{ flexDirection: 'row', gap: 16, marginTop: 8, flexWrap: 'wrap' }}>
        <Text style={[type.muted, { color: t.warn }]}>- - Limit {limit}m</Text>
        <Text style={type.muted}>__ Average {Math.round(avg)}m</Text>
        <Text style={[type.muted, { color: t.danger }]}>Red = over limit</Text>
        <Text style={[type.muted, { color: t.success }]}>Green = within limit</Text>
      </View>
    </View>
  );
}

/** Loading skeleton: gray rounded blocks, no animation. */
export function SummarySkeleton() {
  const t = useAppTheme();
  const block = { backgroundColor: t.barTrack, borderRadius: 8 };
  return (
    <View style={{ gap: 12 }}>
      <View style={[block, { height: 72, borderWidth: 1.5, borderColor: t.borderSoft }]} />
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <View style={[block, { flex: 1, height: 110 }]} />
        <View style={[block, { flex: 1, height: 110 }]} />
      </View>
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <View style={[block, { flex: 1, height: 110 }]} />
        <View style={[block, { flex: 1, height: 110 }]} />
      </View>
      <View style={[block, { height: 200 }]} />
    </View>
  );
}
