import { Image } from 'expo-image';
import * as React from 'react';
import { StyleSheet } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';

import { sizedImage } from '@/lib/image-url';
import type { TileRect } from '@/lib/template-transition';

import { DotSurface } from './dot-loader';
import { HERO_RADIUS } from './geometry';
import { LiveLoader } from './live-loader';
import type { ProductMotion } from './use-product-transition';

/**
 * The tile in flight: the page shows no screenshots, so what grows from the
 * tapped tile's rect (with its ~10pt corners) onto the hero is the hero's
 * own resting surface — the dot surface for a website, the flowing
 * gradient for an app — fading up
 * over the tile as it leaves. Once `landed` flips it hides in the same
 * frame the hero shows the identical surface, so the hand-over cannot be
 * seen; the live site then fades in on the hero. On close it reappears
 * there (following a pull-down, if any) and flies back onto the tile.
 */

const TILE_RADIUS = 10;

/** The tapped tile's own picture grows onto the hero — no coloured
 *  placeholder first. Its tile-size copy is already decoded in memory (the
 *  feed just drew it), so it is the instant placeholder; the hero-size copy
 *  sharpens it during the flight. */
const FlyShot = React.memo(function FlyShot({
  thumb,
  site,
  dark,
  from,
  to,
}: {
  thumb: string;
  site: boolean;
  dark: boolean;
  from: number;
  to: number;
}) {
  return (
    <Image
      source={{ uri: sizedImage(thumb, to) }}
      placeholder={{ uri: sizedImage(thumb, from) }}
      placeholderContentFit={site ? 'contain' : 'cover'}
      contentFit={site ? 'contain' : 'cover'}
      contentPosition="top"
      cachePolicy="memory-disk"
      transition={120}
      style={[
        StyleSheet.absoluteFill,
        { backgroundColor: site ? (dark ? '#111113' : '#FFFFFF') : undefined },
      ]}
    />
  );
});

type Props = {
  seed: string;
  dark: boolean;
  /** A website: fly the dot surface its hero rests on, not the gradient. */
  dots: boolean;
  /** The tile's screenshot: what actually flies (see FlyShot). */
  thumb?: string;
  /** A website capture: shown whole across the top, as on its tile. */
  site?: boolean;
  rect: TileRect;
  to: TileRect;
  m: ProductMotion;
};

export const GrowOverlay = React.memo(function GrowOverlay({
  seed,
  dark,
  dots,
  thumb,
  site = false,
  rect,
  to,
  m,
}: Props) {
  const style = useAnimatedStyle(() => {
    const p = m.grow.value;
    const lerp = (a: number, b: number) => a + (b - a) * p;
    return {
      opacity: m.landed.value ? 0 : Math.min(1, p * 4),
      left: lerp(rect.x, to.x),
      top: lerp(rect.y, to.y),
      width: Math.max(1, lerp(rect.width, to.width)),
      height: Math.max(1, lerp(rect.height, to.height)),
      borderRadius: lerp(TILE_RADIUS, HERO_RADIUS),
      transform: [{ translateY: m.drag.value }],
    };
  });
  return (
    <Animated.View pointerEvents="none" style={[s.fly, style]}>
      {thumb ? (
        <FlyShot
          thumb={thumb}
          site={site}
          dark={dark}
          from={rect.width}
          to={to.width}
        />
      ) : dots ? (
        <DotSurface dark={dark} animate={false} />
      ) : (
        <LiveLoader seed={seed} dark={dark} animate={false} />
      )}
    </Animated.View>
  );
});

const s = StyleSheet.create({
  fly: {
    position: 'absolute',
    overflow: 'hidden',
    borderCurve: 'continuous',
  },
});
