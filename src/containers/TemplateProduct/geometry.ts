import { Platform } from 'react-native';

import type { TileRect } from '@/lib/template-transition';

/**
 * Where everything sits, computed once from the window and the safe area —
 * absolute and deterministic, so the grow animation knows its landing rect
 * synchronously (no measuring, no first-frame jump).
 *
 *   ┌──────────────────────── status bar ────────────────────────┐
 *   │▐ ┌─ hero: a website's live site, edge to edge ───────┐ ▐│
 *   │▐ │ (X)                                                │ ▐│
 *   │▐ │                                                    │ ▐│
 *   │▐ └─────────────── down to the box ─────────────────────┘ ▐│
 *   │ ┌─ box (frosted glass): kind · tags · devices / pills / CTAs ┐│
 *   │ └─────────────────────────────────────────────────────────┘ │
 *   └─────────────────────── home indicator ─────────────────────┘
 *
 * An app instead sits in `phone`: the Home masonry's iPhone frame, as tall
 * as the hero and centred in it, so apps and websites read differently at a
 * glance. `▐` is the previous / next template peeking in at the edges.
 * Nothing above the hero (no breadcrumb): the template gets the focus.
 */

/** The gap between the panels and the screen edges / each other. */
export const GUTTER = 8;
/** How much of the previous / next template shows at the screen edges. */
export const PEEK = 4;
/** The hero's corner radius (continuous curve). */
export const HERO_RADIUS = 15;
/** The details box's corner radius. */
export const BOX_RADIUS = 13;
/** The details box: 11 pad + 26 kind/tags row + 8 + 26 feature pills + 8
 *  air + 50 CTAs + 11 pad + 6 — compact, so the hero gets the height. */
const BOX_H = 146;
const BOX_GAP = 8;
/** The hero's width : height — a little wider than a phone. */
const HERO_RATIO = 0.58;
/** The hero's least margin to the screen edge (the neighbours peek there). */
const HERO_MARGIN = 12;
/** Between neighbouring pages (so the side cards barely peek in). */
const PAGE_GAP = 12;
/** An app's screens grid: its margin to the screen edge, and the gap to
 *  the next page (so neighbours peek in by WIDE_MARGIN - WIDE_GAP). */
const WIDE_MARGIN = 16;
const WIDE_GAP = 6;
/** The close button, inside the hero's top-left corner. */
export const CLOSE_SIZE = 34;
export const CLOSE_INSET = 10;
/** The landing-page iPhone's height : width (phone-frame.tsx). */
const PHONE_ASPECT = 812 / 390;

export type Geometry = {
  W: number;
  H: number;
  insetTop: number;
  insetBottom: number;
  /** A website's hero: centred, from under the status bar to the box. */
  hero: TileRect;
  /** An app's iPhone frame: the hero's height, centred in it. */
  phone: TileRect;
  /** An app's grid of screens: inset so the previous / next template
   *  peeks in at the sides (it scrolls on down behind the box). */
  wide: TileRect;
  /** Page-to-page distance for app grids. */
  wideStride: number;
  /** Page-to-page distance: one hero plus one gap. */
  stride: number;
  /** The close button, over the hero's top-left corner. */
  close: TileRect;
  /** An app's close button, just left of the phone's rim. */
  closeApp: TileRect;
  /** The details box at the bottom. */
  box: TileRect;
};

type Insets = { top: number; bottom: number };

export function pageGeometry(W: number, H: number, insets: Insets): Geometry {
  const full = W - GUTTER * 2;
  const y = insets.top + 4;
  // iOS: down to the home indicator (it may overlap the box's bottom
  // padding). Android: the nav bar holds buttons, so the box ends above it.
  const boxBottom =
    Platform.OS === 'android'
      ? H - insets.bottom - GUTTER
      : H - Math.max(GUTTER, insets.bottom - 12);
  const boxY = boxBottom - BOX_H;
  const height = boxY - BOX_GAP - y;
  const width = Math.min(W - HERO_MARGIN * 2, Math.round(height * HERO_RATIO));
  const x = Math.round((W - width) / 2);
  const pw = Math.min(width, Math.floor(height / PHONE_ASPECT));
  const ph = Math.round(pw * PHONE_ASPECT);
  const phone = { x: Math.round((W - pw) / 2), y, width: pw, height: ph };
  const closeX = x + CLOSE_INSET;
  return {
    W,
    H,
    insetTop: insets.top,
    insetBottom: insets.bottom,
    hero: { x, y, width, height },
    phone,
    wide: { x: WIDE_MARGIN, y, width: W - WIDE_MARGIN * 2, height },
    wideStride: W - WIDE_MARGIN * 2 + WIDE_GAP,
    stride: width + PAGE_GAP,
    close: {
      x: closeX,
      y: y + CLOSE_INSET,
      width: CLOSE_SIZE,
      height: CLOSE_SIZE,
    },
    closeApp: {
      x: Math.max(4, phone.x - CLOSE_SIZE - 6),
      y: y + CLOSE_INSET,
      width: CLOSE_SIZE,
      height: CLOSE_SIZE,
    },
    box: { x: GUTTER, y: boxY, width: full, height: boxBottom - boxY },
  };
}
