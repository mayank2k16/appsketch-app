import { useColorScheme } from 'nativewind';
import * as React from 'react';
import { Dimensions, StyleSheet, Text, View } from 'react-native';

import { GradientText } from '@/components/ui/GradientText';
import { F } from '@/lib/fonts';

import {
  HOME_BRAND_RAMP,
  type HomeColors,
  homeTheme,
} from '../theme/HomeTheme';

const { width: W } = Dimensions.get('window');

/** The headline's first line — white, holding its value the whole way across.
 *  It is the line that has to read as plain product copy so the coloured one
 *  below it lands as emphasis rather than decoration. */
function HeadingLine({ text, t }: { text: string; t: HomeColors }) {
  return (
    <GradientText
      style={s.heading}
      colors={[t.text, t.text, t.heroHeadingFade]}
      locations={[0, 0.52, 1]}
    >
      {text}
    </GradientText>
  );
}

/** The second line, carrying the brand ramp warm→cool across its full width.
 *  Only ONE line takes it: running both would leave the headline with no
 *  hierarchy and nothing for the colour to point at. Stops are held at the
 *  edges (0 → 1) rather than fading out early, so the last glyph lands on
 *  full violet instead of trailing into grey the way the white ramp did. */
function BrandHeadingLine({ text }: { text: string }) {
  return (
    <GradientText
      style={s.heading}
      colors={[...HOME_BRAND_RAMP]}
      locations={[0, 0.5, 1]}
    >
      {text}
    </GradientText>
  );
}

/**
 * White theme's headline (docs/white-theme.md). The dark ramp is tuned to
 * glow on black; on white the same orange/pink/violet read washed out. Here
 * the first line is solid ink, and the brand line takes a deeper, more
 * saturated ramp on its own — no highlighter behind it.
 */
const INK = '#0B0B0C';
const WHITE_RAMP = ['#FF5A0A', '#EE1B7E', '#7B2FF2'];

function WhiteHeading() {
  return (
    <View style={s.headingWrap}>
      <Text style={[s.heading, s.headingWhite, { color: INK }]}>
        {'Start from\nsomething'}
      </Text>
      <View style={s.brandLine}>
        <GradientText
          style={{ ...s.heading, ...s.headingWhite }}
          colors={WHITE_RAMP}
          locations={[0, 0.48, 1]}
        >
          extraordinary.
        </GradientText>
      </View>
    </View>
  );
}

// ─── Hero content with staggered entrance ─────────────────────────────────────
function HeroContent({ t, dark }: { t: HomeColors; dark: boolean }) {
  // A one-shot `Animated.timing().start()` fired this early in the component
  // lifecycle silently never completes on this device/RN build (looped
  // animations elsewhere in this screen work fine — only one-shot entrance
  // animations get stuck at their initial value forever), which made this
  // content invisible. Rendering it statically visible is the robust fix.
  return (
    <View style={[s.content, { pointerEvents: 'box-none' }]}>
      {dark ? (
        <View style={s.headingWrap}>
          <HeadingLine text="Start from" t={t} />
          <HeadingLine text="something" t={t} />
          <BrandHeadingLine text="extraordinary." />
        </View>
      ) : (
        <WhiteHeading />
      )}

      <Text style={[s.subtitle, { color: t.textSub }]}>
        Run your entire business with 350+ Templates available with fully
        functional CMS, admin panel, backend with 100+ Features. You can select
        any template, customise with AI, and deploy it on your own server.
      </Text>
    </View>
  );
}

// ─── HeroBanner ───────────────────────────────────────────────────────────────
// The hero is copy only now. Its "Get started" / "Learn more" pair was removed
// along with the identical pair in the Gallery section — two CTA rows on one
// scroll, both pointing at the same builder, and the prompt card sitting
// directly under this one is already the real way in. With them gone the
// headline and the card are adjacent, which is the whole point of the screen.
// The press handlers went with them; add props back if a CTA ever returns.
export function HeroBanner() {
  const { colorScheme } = useColorScheme();
  const t = homeTheme[colorScheme === 'dark' ? 'dark' : 'light'];

  return (
    // No background colour here (and no owned TwinkleDots any more) — Home
    // now renders a single shared dotted backdrop behind Header+Hero+AgentV2
    // instead of each section owning its own animated instance.
    <View style={s.hero}>
      <HeroContent t={t} dark={colorScheme === 'dark'} />
    </View>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────
const s = StyleSheet.create({
  // Density pass: the hero used to open on 25px of dead space under a header
  // that already carries its own padding, and the block below it added 40 more
  // before the prompt card. Trimmed at both ends so the headline sits closer
  // to the wordmark and the card comes up into view without a scroll.
  hero: {
    width: W,
    paddingTop: 12,
    paddingBottom: 2,
    alignItems: 'center',
  },

  content: {
    width: '100%',
    paddingHorizontal: 20,
    paddingTop: 0,
    paddingBottom: 0,
    alignItems: 'center',
    zIndex: 2,
  },

  headingWrap: {
    marginBottom: 12,
  },

  heading: {
    fontFamily: F.display900,
    fontSize: 40,
    letterSpacing: -1.4,
    textAlign: 'center',
    lineHeight: 46,
  },

  // The subtitle is the last thing in the hero now that the buttons are gone,
  // so its bottom margin is the only gap left between the headline block and
  // the prompt card. Kept small: the card should read as the hero's own input,
  // not as a separate section below it.
  // White: a touch tighter and heavier-set, so the ink line reads as solid.
  headingWhite: {
    fontSize: 42,
    letterSpacing: -1.7,
    lineHeight: 48,
  },

  brandLine: { alignSelf: 'center' },

  subtitle: {
    fontFamily: F.sans400,
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 19,
    maxWidth: 340,
    opacity: 0.85,
    marginBottom: 18,
  },
});
