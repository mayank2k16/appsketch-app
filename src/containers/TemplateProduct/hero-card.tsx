import { Image } from 'expo-image';
import * as React from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import Animated, {
  interpolate,
  type SharedValue,
  useAnimatedStyle,
} from 'react-native-reanimated';

import type { MarketTemplate } from '@/api/templates';
import { EtaCanvas } from '@/components/eta';
import { thumbOf } from '@/containers/Home/TemplateReel/layout';
import {
  phoneScreenOf,
  PhoneShell,
} from '@/containers/Home/TemplateReel/phone-frame';
import { F } from '@/lib/fonts';
import { sizedImage } from '@/lib/image-url';

import { AppGallery } from './app-gallery';
import { DotSurface } from './dot-loader';
import { type Geometry, HERO_RADIUS, PEEK } from './geometry';
import { HeroShot } from './hero-shot';
import { LiveLoader, paletteOf } from './live-loader';
import { LivePreview } from './live-preview';
import {
  type Device,
  isAppGallery,
  isAppShot,
  liveUrlOf,
  screensOf,
} from './live-url';
import type { ProductMotion } from './use-product-transition';

const ANDROID = Platform.OS === 'android';
/**
 * One template's hero in the pager. A website shows its live site edge to
 * edge in a panel with big continuous corners and an orange border; an app
 * shows only its screenshot (hero-shot.tsx), never a live render, inside the
 * Home masonry's iPhone frame (phone-frame.tsx) — the two kinds read
 * differently at a glance.
 * A website's panel rests on the orange dot ripple (dot-loader.tsx) until
 * its site has painted, then the site crossfades in over it
 * (live-preview.tsx); an app's screenshot fades in over the flowing
 * loader (live-loader.tsx). The
 * centred page mounts its WebView at once (`load: 'on'`, interactive); its
 * neighbours preload theirs hidden and paused (`'warm'`) once the centred
 * site is up, so a swipe lands on a site that is already rendered.
 *
 * Its offset, scale and motion blur follow the pager position `x`: off
 * centre it slides by one stride less a PEEK, so exactly 4pt of the next /
 * previous template shows at each screen edge — its orange border and a
 * strip of its loader colour, a deck edge — and shrinks a little about its
 * NEAR edge. No motion blur: a card is always sharp, mid-swipe included
 * (the blur read as a smeared, low-res page and cost a live effect layer
 * per mounted card).
 */

type Props = {
  template: MarketTemplate;
  i: number;
  x: SharedValue<number>;
  g: Geometry;
  m: ProductMotion;
  /** The page the tile opened: hidden until the flying copy lands. */
  origin: boolean;
  /** 'on' = centred: live site mounted and interactive; 'warm' = a
   *  neighbour preloading hidden; 'off' = no WebView. */
  load: 'on' | 'warm' | 'off';
  active: boolean;
  dark: boolean;
  edge: string;
  device: Device;
  onLive: (key: string, on: boolean) => void;
};

function useHeroStyles(p: Props) {
  const { i, x, g, m, origin } = p;
  const w = heroRectOf(p.template, g).width;
  const card = useAnimatedStyle(() => {
    const d = i - x.value;
    const a = Math.min(1, Math.abs(d));
    const scale = 1 - a * 0.05;
    const near = Math.sign(d) * (1 - scale) * (w / 2);
    const peek = Math.sign(d) * a * PEEK;
    return {
      // The tile's own page waits for the flying copy; the others fade in
      // with the page (on a solo open/close the whole band fades instead).
      opacity: m.solo.value ? 1 : origin ? m.landed.value : m.reveal.value,
      transform: [{ translateX: d * g.stride - near - peek }, { scale }],
    };
  });
  // At rest a neighbour peeks in at the screen edge (the hero is phone-
  // shaped and centred), its content softly tinted with its loader colour
  // so the centred template leads. The tint fades as it comes to centre.
  const tint = useAnimatedStyle(() => ({
    opacity: interpolate(Math.abs(i - x.value), [0.6, 1], [0, 0.3], 'clamp'),
  }));
  return { card, tint };
}

function NoLive({ dark }: { dark: boolean }) {
  return (
    <Text style={[s.none, { color: dark ? '#E4E4E7' : '#3F3F46' }]}>
      No live preview for this template
    </Text>
  );
}

/** What fills the panel over the loader: the app's screenshot, the live
 *  site, or a "no preview" line. */
type BodyProps = Omit<Props, 'onLive'> & { onLive: (on: boolean) => void };

function HeroBody(p: BodyProps) {
  const app = isAppShot(p.template);
  const hero = heroRectOf(p.template, p.g);
  // The panel's INSIDE (its border clips the content), so a Desktop site
  // scales its full 1280px into what is actually visible; an app's phone
  // screen under its status bar.
  const size = React.useMemo(
    () =>
      app
        ? phoneScreenOf(hero.width)
        : { width: hero.width - BORDER * 2, height: hero.height - BORDER * 2 },
    [app, hero.width, hero.height]
  );
  const { onLive } = p;
  const onShown = React.useCallback(() => onLive(true), [onLive]);
  const on = p.load === 'on';
  const shot = isAppShot(p.template) ? thumbOf(p.template) : '';
  if (shot) {
    return (
      <HeroShot
        uri={shot}
        size={size}
        interactive={on}
        dark={p.dark}
        onShown={onShown}
      />
    );
  }
  const url = liveUrlOf(p.template);
  if (!url) return <NoLive dark={p.dark} />;
  if (p.load === 'off') return null;
  return (
    <OnScreen i={p.i} x={p.x}>
      <LivePreview
        url={url}
        size={size}
        device={p.device}
        interactive={on}
        dark={p.dark}
        onLive={onLive}
      />
    </OnScreen>
  );
}

/**
 * Draws a page's live site only while some of the page is on screen. A
 * neighbour's preloaded site is fully off screen at rest, but on Android
 * every frame still re-drew each mounted WebView (a bitmap upload per
 * WebView per frame): the page ran at ~85 ms a frame on a Galaxy M14
 * (2026-12-06). At opacity 0 the renderer skips the view; the instant a
 * swipe moves the page into view it is 1 again, on the UI thread — so what
 * is on screen never changes, and the site stays loaded.
 */
function OnScreen({
  i,
  x,
  children,
}: {
  i: number;
  x: SharedValue<number>;
  children: React.ReactNode;
}) {
  const style = useAnimatedStyle(() => ({
    // Android: compositing a live WebView cost ~18 ms a frame (up to 200+)
    // on a Galaxy M14, so it hides the moment the pager moves and the
    // screenshot poster under it (SitePoster) carries the swipe; it shows
    // again once the page is still. iOS keeps it until fully off screen.
    opacity: Math.abs(x.value - i) < (ANDROID ? 0.002 : 0.995) ? 1 : 0,
  }));
  return (
    <Animated.View
      pointerEvents="box-none"
      style={[StyleSheet.absoluteFill, style]}
    >
      {children}
    </Animated.View>
  );
}

/** A single-screen app lands in the phone frame; a website, or an app's
 *  grid of screens, in the hero panel. */
export const heroRectOf = (t: MarketTemplate, g: Geometry) =>
  isAppGallery(t) ? g.wide : isAppShot(t) ? g.phone : g.hero;

/** Several phones, one screen each (app-gallery.tsx), then the details.
 *  It is wider than a page stride, so off centre it fades out instead of
 *  peeking (a peek would overlap the centred page). */
function GalleryHero(p: Props) {
  const { i, x, g, m, origin, onLive, template } = p;
  // The column runs 8pt from the screen edges (the details cards use it
  // all); the screens grid inside keeps g.wide's inset so neighbours peek.
  const left = EDGE;
  const top = g.wide.y;
  const width = g.W - EDGE * 2;
  const card = useAnimatedStyle(() => {
    const d = i - x.value;
    const a = Math.min(1, Math.abs(d));
    const base = m.solo.value ? 1 : origin ? m.landed.value : m.reveal.value;
    return {
      opacity: base * interpolate(a, [0, 1], [1, 0.6], 'clamp'),
      transform: [{ translateX: d * g.wideStride }, { scale: 1 - a * 0.05 }],
    };
  });
  const onShown = React.useCallback(
    () => onLive(template.key, true),
    [onLive, template.key]
  );
  return (
    <Animated.View
      pointerEvents={p.load === 'on' ? 'box-none' : 'none'}
      style={[s.gallery, { left, top, width, height: g.H - top }, card]}
    >
      <AppGallery
        template={template}
        screens={screensOf(template)}
        width={width}
        inset={g.wide.x - EDGE}
        bottomPad={g.H - g.box.y + 12}
        near={p.load !== 'off'}
        interactive={p.load === 'on'}
        dark={p.dark}
        onShown={onShown}
      />
    </Animated.View>
  );
}

/** A website's hero rests on its own screenshot (what its tile showed and
 *  what flew in), whole across the top, until the live site fades in over
 *  it — never a placeholder surface first. Static: nothing animates. */
const SitePoster = React.memo(function SitePoster({
  uri,
  width,
  dark,
}: {
  uri: string;
  width: number;
  dark: boolean;
}) {
  return (
    <Image
      source={{ uri: sizedImage(uri, width) }}
      contentFit="contain"
      contentPosition="top"
      cachePolicy="memory-disk"
      transition={0}
      style={[
        StyleSheet.absoluteFill,
        { backgroundColor: dark ? '#111113' : '#FFFFFF' },
      ]}
    />
  );
});

/** The poster under a live site is not drawn while the site covers it
 *  (Android overdraw: poster + its paper under an opaque WebView, every
 *  frame). It is back the moment the pager moves — the live site hides
 *  then (OnScreen) and the poster carries the swipe. `covered` waits out
 *  the site's fade-in first, so the backdrop never shows through. */
function PosterUnder({
  i,
  x,
  covered,
  children,
}: {
  i: number;
  x: SharedValue<number>;
  covered: boolean;
  children: React.ReactNode;
}) {
  const [settled, setSettled] = React.useState(false);
  React.useEffect(() => {
    if (!covered || !ANDROID) {
      setSettled(false);
      return;
    }
    const t = setTimeout(() => setSettled(true), 600);
    return () => clearTimeout(t);
  }, [covered]);
  const style = useAnimatedStyle(() => ({
    opacity: settled && Math.abs(x.value - i) < 0.002 ? 0 : 1,
  }));
  return (
    <Animated.View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, style]}
    >
      {children}
    </Animated.View>
  );
}

export const HeroCard = React.memo(function HeroCard(p: Props) {
  return isAppGallery(p.template) ? (
    <GalleryHero {...p} />
  ) : (
    <PanelHero {...p} />
  );
});

// eslint-disable-next-line max-lines-per-function -- one hero, three surfaces
function PanelHero(p: Props) {
  const st = useHeroStyles(p);
  const hero = heroRectOf(p.template, p.g);
  const { onLive: report, template } = p;
  // Once the site (or screenshot) is up, the loader under it stops
  // animating: it is covered, and would cost frames while the site scrolls.
  const [live, setLive] = React.useState(false);
  const onLive = React.useCallback(
    (on: boolean) => {
      setLive(on);
      report(template.key, on);
    },
    [report, template.key]
  );
  const on = p.load === 'on';
  const spin = on && p.active && !live;
  const { x: left, y: top, width, height } = hero;
  const rect = { left, top, width, height };
  const tint = (
    <Animated.View
      pointerEvents="none"
      style={[
        StyleSheet.absoluteFill,
        { backgroundColor: paletteOf(template.key)[0] },
        st.tint,
      ]}
    />
  );
  if (isAppShot(template)) {
    return (
      <Animated.View
        pointerEvents={on ? 'box-none' : 'none'}
        style={[s.phone, rect, st.card]}
      >
        <PhoneShell w={hero.width} dark={p.dark}>
          <View style={s.screen}>
            <LiveLoader seed={template.key} dark={p.dark} animate={spin} />
            <HeroBody {...p} onLive={onLive} />
            {tint}
          </View>
        </PhoneShell>
      </Animated.View>
    );
  }
  return (
    <Animated.View
      pointerEvents={on ? 'box-none' : 'none'}
      style={[s.card, rect, { borderColor: p.edge }, st.card]}
    >
      {liveUrlOf(template) && thumbOf(template) ? (
        <PosterUnder i={p.i} x={p.x} covered={live}>
          <SitePoster uri={thumbOf(template)} width={width} dark={p.dark} />
        </PosterUnder>
      ) : liveUrlOf(template) ? (
        <DotSurface dark={p.dark} animate={spin} />
      ) : (
        <LiveLoader seed={template.key} dark={p.dark} animate={spin} />
      )}
      <HeroBody {...p} onLive={onLive} />
      {liveUrlOf(template) ? (
        <EtaCanvas
          kind="site"
          label="Loading the live site"
          dark={p.dark}
          loading={on && p.active}
          done={live}
        />
      ) : null}
      {tint}
    </Animated.View>
  );
}

const BORDER = 1.5;

/** The app column's margin to the screen edges. */
const EDGE = 8;

const s = StyleSheet.create({
  gallery: { position: 'absolute', overflow: 'hidden' },
  phone: { position: 'absolute' },
  screen: { flex: 1, overflow: 'hidden' },
  card: {
    position: 'absolute',
    overflow: 'hidden',
    borderRadius: HERO_RADIUS,
    borderCurve: 'continuous',
    borderWidth: BORDER,
  },
  none: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 40,
    textAlign: 'center',
    fontFamily: F.sans600,
    fontSize: 13,
  },
});
