import React from 'react';
import { Image, Platform, Pressable, Text, View } from 'react-native';
import { PixelCard, PixelSlot } from '../../components/PixelCard';
import { readableInk } from '../../theme/hudTheme';
import { ParentDashboardCtx } from './useParentDashboard';

const GUIDES_BANNER = require('../../../assets/background/parentGuidesBanner.jpg');

export function GuidesSection({ ctx }: { ctx: ParentDashboardCtx }) {
  const { theme, hudTitleText, hudLabelText, captionText, articles, setSelectedArticle } = ctx;
  return (
    <>
        <PixelCard title="EXPERT RESEARCH & GUIDES" badge={`${articles.length} STUDIES`} badgeColor={theme.enchanted}>
          <View
            style={{
              width: '100%',
              borderWidth: 2,
              borderColor: theme.outline,
              borderRadius: 6,
              overflow: 'hidden',
              marginBottom: theme.spacing.sm,
            }}
          >
            <Image
              source={GUIDES_BANNER}
              resizeMode="cover"
              style={{ width: '100%', height: 96 }}
              accessibilityLabel="Guardian and child reading together"
            />
          </View>
          <Text style={[captionText, { color: theme.textMuted, marginBottom: theme.spacing.sm }]}>
            Peer-reviewed studies and clinical guidance. Tap any card to read the full findings and guardian action steps.
          </Text>
          {articles.map((article) => (
            <Pressable
              key={article.id}
              onPress={() => setSelectedArticle(article)}
              style={({ pressed }) => ({
                opacity: pressed ? 0.85 : 1,
                ...(Platform.OS === 'web' ? ({ cursor: 'pointer' } as object) : null),
              })}
            >
              <PixelSlot>
                <View
                  style={{
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                    marginBottom: 4,
                  }}
                >
                  <View
                    style={{
                      backgroundColor: theme.enchanted,
                      paddingHorizontal: theme.spacing.xs,
                    }}
                  >
                    <Text style={[hudLabelText, { color: readableInk(theme.enchanted) }]}>{article.category}</Text>
                  </View>
                  <Text style={captionText}>{article.read_time_mins} min read</Text>
                </View>
                <Text
                  style={[
                    hudTitleText,
                    {
                      color: theme.textPrimary,
                      fontSize: theme.typography.body,
                      lineHeight: 19,
                      marginBottom: 4,
                    },
                  ]}
                >
                  {article.title}
                </Text>
                <Text style={[captionText, { color: theme.textSecondary, marginBottom: 4 }]} numberOfLines={3}>
                  {article.summary}
                </Text>
                <View
                  style={{
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                  }}
                >
                  <Text style={[captionText, { flex: 1, color: theme.textMuted }]} numberOfLines={1}>
                    — {article.source_org}
                  </Text>
                  <Text
                    style={[
                      hudLabelText,
                      {
                        color: theme.primary,
                        marginLeft: theme.spacing.sm,
                      },
                    ]}
                  >
                    READ DETAIL ▸
                  </Text>
                </View>
              </PixelSlot>
            </Pressable>
          ))}
        </PixelCard>
    </>
  );
}
