import { Ionicons } from '@expo/vector-icons';
import * as React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { PressableScale } from '@/components/ui';
import { F } from '@/lib/fonts';

import { GAP, SHOWCASE_FOOT, SHOWCASE_HEAD, SHOWCASE_TOP, W } from './geometry';
import type { ShowcaseBlock } from './recipes';
import { ShowcaseRow } from './rows';
import { StoryCard } from './story-card';
import { useStudioActions } from './studio-context';

/**
 * The feed's ONE black section, like a product shot: a curated bento of
 * silver phones and silver-framed websites on black (the sites play live
 * when the live budget picks them), under one heading, with a "Create
 * yours" pill at the foot. It is the only black in the feed; as it scrolls
 * through the viewport, Home turns the header and the tab bar black with it
 * (see `chromeTone`). Faint neutral spotlights (native radial gradients) give the black
 * some depth. Three App Store-style story cards (story-card.tsx) sit
 * between its rows: after the first group, about 60% down, and at the end.
 */

/** The two faint spotlights, as native radial gradients (the same
 *  centres, radii and stops the SVG had). The SVG spanned the whole
 *  section, ~11 000 px tall: react-native-svg draws on the CPU into a
 *  bitmap that size (48 MB) and Android re-uploaded it to the GPU on EVERY
 *  frame, flushing every other image out of the texture cache — Home, and
 *  any page drawn over it, ran at ~1 fps on a Galaxy M14 (2026-12-06). A
 *  view background gradient is drawn by the GPU directly. */
const SPOT_1 =
  'radial-gradient(ellipse 60% 60% at 50% 22%, rgba(255,255,255,0.09) 0%, rgba(255,255,255,0) 100%)';
const SPOT_2 =
  'radial-gradient(ellipse 55% 55% at 50% 72%, rgba(255,255,255,0.07) 0%, rgba(255,255,255,0) 100%)';

const Spotlight = React.memo(function Spotlight() {
  return (
    <>
      <View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          { experimental_backgroundImage: SPOT_1 },
        ]}
      />
      <View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          { experimental_backgroundImage: SPOT_2 },
        ]}
      />
    </>
  );
});

function Head() {
  return (
    <View style={s.head}>
      <Text style={s.eyebrow}>APPS AND WEBSITES</Text>
      <Text style={s.title}>Built to feel{'\n'}like the real thing.</Text>
      <Text style={s.sub}>
        Native iOS and Android apps and live websites, made with AppSketch.
      </Text>
    </View>
  );
}

export const Showcase = React.memo(function Showcase({
  blocks,
  h,
}: {
  blocks: ShowcaseBlock[];
  h: number;
}) {
  const { create } = useStudioActions();
  return (
    <View style={[s.root, { height: h }]}>
      <Spotlight />
      <Head />
      <View style={s.rows}>
        {blocks.map((b, i) =>
          b.kind === 'row' ? (
            <ShowcaseRow key={i} row={b.row} />
          ) : (
            <StoryCard key={b.story.key} story={b.story} />
          )
        )}
      </View>
      <View style={s.foot}>
        <PressableScale
          onPress={create}
          accessibilityRole="button"
          accessibilityLabel="Create your own app or website"
          style={s.cta}
        >
          <Text style={s.ctaText}>Create yours</Text>
          <Ionicons name="arrow-forward" size={14} color="#FFFFFF" />
        </PressableScale>
      </View>
    </View>
  );
});

const s = StyleSheet.create({
  root: {
    width: W,
    marginBottom: GAP,
    paddingTop: SHOWCASE_TOP,
    backgroundColor: '#000000',
  },
  head: {
    height: SHOWCASE_HEAD,
    paddingHorizontal: 20,
    justifyContent: 'center',
    gap: 6,
  },
  eyebrow: {
    fontFamily: F.sans600,
    fontSize: 11,
    letterSpacing: 1.6,
    color: 'rgba(255,255,255,0.55)',
  },
  title: {
    fontFamily: F.sans800,
    fontSize: 28,
    lineHeight: 32,
    letterSpacing: -0.9,
    color: '#FFFFFF',
  },
  sub: { fontFamily: F.sans500, fontSize: 13, color: 'rgba(255,255,255,0.6)' },
  rows: { gap: GAP },
  foot: {
    height: SHOWCASE_FOOT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 36,
    paddingHorizontal: 16,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.3)',
  },
  ctaText: { fontFamily: F.sans600, fontSize: 13, color: '#FFFFFF' },
});
