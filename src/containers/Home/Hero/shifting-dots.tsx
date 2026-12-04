import { useIsFocused } from 'expo-router';
import * as React from 'react';
import { StyleSheet, View } from 'react-native';
import Reanimated from 'react-native-reanimated';

import { useOnScreen, type Zone } from '../on-screen';
import { TwinkleDots } from './TwinkleDots';

/**
 * White theme's hero dots: the dark theme's grid (same pitch and size), its
 * colour melting slowly through soft brand pastels. One TwinkleDots field per
 * colour, cross-faded by opacity in a native CSS animation — no re-render,
 * no per-frame JS.
 *
 * Every instance reads the same wall clock, so two fields (the one behind the
 * header and the one on the hero band) are always the same colour at the
 * same moment and never show a seam where they meet.
 */
export const DOT_COLORS = ['#FFB37F', '#F9A8D4', '#C4B5FD', '#93C5FD'] as const;

/** Each colour holds, then melts into the next. */
const STEP_MS = 3200;
const CYCLE_MS = STEP_MS * DOT_COLORS.length;
const EPOCH = Date.now();

/**
 * A colour's opacity over one cycle: full while the cycle sits on it, a ~60%
 * cross-fade either side (the old worklet: 1.3 − 1.3·d, d = distance in
 * steps, clamped). With 4 steps that is full for ±0.2308 step, gone at ±1.
 */
const HOLD = 0.3 / 1.3 / DOT_COLORS.length; // 5.77% of the cycle
const GONE = 1 / DOT_COLORS.length; // 25%
const pct = (x: number) => `${(x * 100).toFixed(3)}%`;
const LAYER_KEYFRAMES = {
  '0%': { opacity: 1 },
  [pct(HOLD)]: { opacity: 1 },
  [pct(GONE)]: { opacity: 0 },
  [pct(1 - GONE)]: { opacity: 0 },
  [pct(1 - HOLD)]: { opacity: 1 },
  '100%': { opacity: 1 },
};

/** Where colour `k`'s cycle is at wall-clock `now` (0…1). */
function phaseOf(k: number, now: number) {
  const f = ((now - EPOCH) % CYCLE_MS) / CYCLE_MS;
  return (((f - k / DOT_COLORS.length) % 1) + 1) % 1;
}

/** Colour `k`'s opacity at phase `p` (same curve as the keyframes). */
function opacityAt(p: number) {
  const n = DOT_COLORS.length;
  let d = Math.abs(p * n);
  d = Math.min(d, n - d);
  return Math.min(1, Math.max(0, 1.3 - d * 1.3));
}

/**
 * One colour of the field. A CSS animation (runs natively, on iOS in Core
 * Animation — no JavaScript per frame). Each time it (re)starts it is placed
 * at the shared wall clock's phase, so the header's field and the hero's
 * always show the same colour where they meet.
 */
function Layer({
  k,
  on,
  children,
}: {
  k: number;
  on: boolean;
  children: React.ReactNode;
}) {
  // Re-read the clock whenever the field starts running again.
  const start = React.useMemo(() => Date.now(), [on]); // eslint-disable-line react-hooks/exhaustive-deps
  const p = phaseOf(k, start);
  const style = on
    ? {
        opacity: opacityAt(p),
        animationName: LAYER_KEYFRAMES,
        animationDuration: CYCLE_MS,
        animationDelay: -p * CYCLE_MS,
        animationIterationCount: 'infinite' as const,
        animationTimingFunction: 'linear' as const,
      }
    : { opacity: opacityAt(p), animationName: 'none' as const };
  return (
    <Reanimated.View style={[StyleSheet.absoluteFill, style]}>
      {children}
    </Reanimated.View>
  );
}

export function ShiftingDots({
  width,
  height,
  gridHeight = height,
  zone,
}: {
  width: number;
  height: number;
  /** See TwinkleDots: the height the grid is laid out for. */
  gridHeight?: number;
  /** Which on-screen flag (on-screen.ts) pauses this field. */
  zone?: Zone;
}) {
  const focused = useIsFocused();
  const live = useOnScreen(zone);
  const on = focused && live;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {DOT_COLORS.map((color, k) => (
        <Layer key={color} k={k} on={on}>
          <TwinkleDots
            width={width}
            height={height}
            color={color}
            spacing={31}
            radius={1.1}
            baseOpacity={0.55}
            peakOpacity={1}
            gridHeight={gridHeight}
            live={live}
          />
        </Layer>
      ))}
    </View>
  );
}
