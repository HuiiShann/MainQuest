import React, { useState } from 'react';
import { Image, Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { HudButton } from './hud';
import { colors, type } from '../theme/hudTheme';
import { usePixelStyles } from './PixelCard';
import {
  AVATAR_CATEGORIES,
  AVATAR_ITEMS,
  AvatarCategory,
  AvatarConfig,
  AvatarSprite,
  BASE_SPRITES,
  defaultAvatarConfig,
  pixelatedStyle,
} from './avatarItems';
import { useAppTheme } from '../theme/ThemeContext';

interface AvatarCustomizerModalProps {
  visible: boolean;
  config: AvatarConfig;
  onClose: () => void;
  /** Commits the working config (persisted by the owner). */
  onSave: (config: AvatarConfig) => void;
}

/**
 * Dress-up customizer: big live preview, five category tabs (Head / Face /
 * Top / Bottom / Shoes) and a scrollable item grid whose first slot is
 * always "None" (unequip). Selections apply to the preview instantly; Save
 * commits them, Reset restores the reference default outfit.
 */
export function AvatarCustomizerModal({ visible, config, onClose, onSave }: AvatarCustomizerModalProps) {
  const theme = useAppTheme();
  const { captionText } = usePixelStyles();
  const [draft, setDraft] = useState<AvatarConfig>(config);
  const [activeCategory, setActiveCategory] = useState<AvatarCategory>('head');

  // Derive-during-render: if the owner's saved config changed (e.g. the
  // customizer was reopened after a Save), reset the draft to it.
  const [lastSeenConfig, setLastSeenConfig] = useState(config);
  if (config !== lastSeenConfig) {
    setLastSeenConfig(config);
    setDraft(config);
  }

  const items = AVATAR_ITEMS[activeCategory];
  const base = BASE_SPRITES[draft.variant];

  const equip = (category: AvatarCategory, itemId: string) => {
    setDraft((prev) => ({ ...prev, [category]: itemId }));
  };

  // Preview sprite height; width follows the base's aspect ratio.
  const previewHeight = 170;
  const previewWidth = (base.w / base.h) * previewHeight;
  // Item thumbnails: scaled to fit the grid slot.
  const thumbScale = 46 / 230;
  const thumbWidth = (w: number) => Math.round(w * thumbScale);
  const thumbHeight = (h: number) => Math.min(46, Math.round(h * thumbScale));

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View
        style={{
          flex: 1,
          backgroundColor: colors.overlayScrim,
          justifyContent: 'center',
          padding: theme.spacing.md,
        }}
      >
        <View
          style={{
            backgroundColor: colors.panel,
            borderWidth: 2,
            borderColor: colors.border,
            borderRadius: 10,
            maxHeight: '92%',
            overflow: 'hidden',
          }}
        >
          {/* Header */}
          <View
            style={{
              flexDirection: 'row',
              justifyContent: 'space-between',
              alignItems: 'center',
              paddingHorizontal: theme.spacing.md,
              paddingVertical: theme.spacing.sm,
              borderBottomWidth: 2,
              borderBottomColor: colors.borderSoft,
            }}
          >
            <Text style={type.sectionTitle}>CUSTOMIZE AVATAR</Text>
            <Text style={type.muted}>DRESS-UP</Text>
          </View>

          <ScrollView nestedScrollEnabled contentContainerStyle={{ padding: theme.spacing.md, gap: 12 }}>
            {/* Showcase — large live preview + quick Reset on the side */}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md }}>
              <View
                style={{
                  width: previewWidth + 24,
                  height: previewHeight + 24,
                  borderRadius: 9,
                  borderWidth: 3,
                  borderColor: colors.cyan,
                  backgroundColor: colors.avatarBg,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <AvatarSprite config={draft} height={previewHeight} />
              </View>
              <View style={{ flex: 1, gap: 10 }}>
                <Text style={[captionText, { color: theme.colors.textMuted }]}>
                  Tap an item to try it on instantly.
                </Text>
                <HudButton
                  label="Reset"
                  variant="secondary"
                  onPress={() => setDraft(defaultAvatarConfig(draft.variant))}
                />
              </View>
            </View>

            {/* Category tabs — Head / Face / Top / Bottom / Shoes */}
            <View style={{ flexDirection: 'row', gap: 6 }}>
              {AVATAR_CATEGORIES.map((cat) => {
                const active = activeCategory === cat.id;
                const equipped = draft[cat.id] !== 'none';
                return (
                  <Pressable
                    key={cat.id}
                    onPress={() => setActiveCategory(cat.id)}
                    accessibilityRole="tab"
                    accessibilityLabel={cat.label}
                    accessibilityState={{ selected: active }}
                    style={{
                      flex: 1,
                      alignItems: 'center',
                      paddingVertical: 6,
                      borderRadius: 7,
                      borderWidth: 2,
                      borderColor: active ? colors.cyan : colors.border,
                      backgroundColor: active ? colors.navActiveBg : colors.slot,
                    }}
                  >
                    <Text style={[type.nav, { color: active ? colors.cyanLight : colors.textMuted }]}>{cat.label}</Text>
                    <Text style={{ fontSize: 9, color: equipped ? colors.goldText : colors.textMuted }}>{cat.cn}</Text>
                  </Pressable>
                );
              })}
            </View>

            {/* Item grid — 4 per row, "None" always first */}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {/* None slot (unequip) */}
              <ItemSlot
                label="None"
                selected={draft[activeCategory] === 'none'}
                onPress={() => equip(activeCategory, 'none')}
                theme={theme}
              >
                <Text style={[type.muted, { fontSize: 10 }]}>—</Text>
              </ItemSlot>
              {items.map((item) => (
                <ItemSlot
                  key={item.id}
                  label={item.label}
                  selected={draft[activeCategory] === item.id}
                  onPress={() => equip(activeCategory, item.id)}
                  theme={theme}
                >
                  <Image
                    source={item.src}
                    style={{ width: thumbWidth(item.w), height: thumbHeight(item.h), ...pixelatedStyle }}
                  />
                </ItemSlot>
              ))}
            </View>
          </ScrollView>

          {/* Footer — Back / Save */}
          <View
            style={{
              flexDirection: 'row',
              gap: 12,
              paddingHorizontal: theme.spacing.md,
              paddingTop: theme.spacing.sm,
              paddingBottom: theme.spacing.md,
              borderTopWidth: 2,
              borderTopColor: colors.borderSoft,
            }}
          >
            <View style={{ flex: 1 }}>
              <HudButton label="Back" variant="secondary" onPress={onClose} />
            </View>
            <View style={{ flex: 1 }}>
              <HudButton label="Save" variant="verify" onPress={() => onSave(draft)} />
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
}

function ItemSlot({
  label,
  selected,
  onPress,
  children,
  theme,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  children: React.ReactNode;
  theme: ReturnType<typeof useAppTheme>;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      style={{ width: '23%' }}
    >
      <View
        style={{
          height: 54,
          borderRadius: 7,
          borderWidth: 2,
          borderColor: selected ? colors.cyan : colors.border,
          backgroundColor: colors.slot,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {children}
      </View>
      <Text
        numberOfLines={1}
        style={[
          type.muted,
          { fontSize: 9, textAlign: 'center', marginTop: 3, color: selected ? colors.cyanLight : theme.colors.textMuted },
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}
