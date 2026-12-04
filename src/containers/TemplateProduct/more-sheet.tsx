import * as React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  FadeOut,
  SlideInDown,
  SlideOutDown,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { MarketTemplate } from '@/api/templates';
import { PressableScale } from '@/components/ui';
import { F } from '@/lib/fonts';

import { AppDetails } from './app-details';
import { BOX_RADIUS, type Geometry } from './geometry';
import { TemplateInfo } from './template-info';
import type { PageTheme } from './theme';

/**
 * "More" from the details box: everything the box leaves out — for a
 * published app the full detail page (what's included, ratings, comments,
 * information), else the description, tags and ecosystem apps — in a card
 * that rises over the box. A tap outside or "Done" closes it.
 */

type Props = {
  template: MarketTemplate | null;
  g: Geometry;
  t: PageTheme;
  dark: boolean;
  onClose: () => void;
};

export function MoreSheet({ template, g, t, dark, onClose }: Props) {
  const insets = useSafeAreaInsets();
  if (!template) return null;
  return (
    <View style={StyleSheet.absoluteFill}>
      <Animated.View
        entering={FadeIn.duration(220)}
        exiting={FadeOut.duration(200)}
        style={[StyleSheet.absoluteFill, s.dim]}
      >
        <Pressable
          accessibilityLabel="Close details"
          style={StyleSheet.absoluteFill}
          onPress={onClose}
        />
      </Animated.View>
      <Animated.View
        entering={SlideInDown.duration(280).easing(Easing.out(Easing.cubic))}
        exiting={SlideOutDown.duration(220)}
        style={[
          s.card,
          {
            maxHeight: g.H * 0.88,
            paddingBottom: Math.max(insets.bottom, 14),
            backgroundColor: t.panel,
            borderColor: t.panelEdge,
          },
        ]}
      >
        <ScrollView
          contentContainerStyle={s.content}
          showsVerticalScrollIndicator={false}
        >
          {template.kind === 'code' ? (
            // The whole detail page, as a mobile app shows under its
            // screenshots: about, what's included, ratings, comments,
            // related and information (the website's template page).
            <AppDetails template={template} dark={dark} enabled />
          ) : (
            <TemplateInfo template={template} t={t} dark={dark} />
          )}
        </ScrollView>
        <PressableScale
          onPress={onClose}
          style={[s.done, { backgroundColor: t.primaryBg }]}
        >
          <Text style={[s.doneText, { color: t.primaryFg }]}>Done</Text>
        </PressableScale>
      </Animated.View>
    </View>
  );
}

const s = StyleSheet.create({
  dim: { backgroundColor: 'rgba(0,0,0,0.32)' },
  // A bottom sheet: pinned to the screen's bottom edge, full width, rising
  // straight up (no spring) — the same as every other sheet in the app.
  card: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    borderTopLeftRadius: BOX_RADIUS,
    borderTopRightRadius: BOX_RADIUS,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: 0,
    overflow: 'hidden',
    padding: 14,
  },
  content: { padding: 6, paddingBottom: 18 },
  done: {
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  doneText: { fontFamily: F.sans700, fontSize: 15 },
});
