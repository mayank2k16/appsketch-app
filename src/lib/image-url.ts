import { PixelRatio } from 'react-native';

/**
 * Template screenshots on the CDN are full captures (1280–1920px sites,
 * 780×1688 phones). A tile shows them a few hundred pixels wide, so the app
 * asks appsketch.ai's own image resizer (Next.js `/_next/image`, the one the
 * website's gallery uses, cached on the server) for a copy at the size it is
 * drawn: ~16 KB instead of ~140 KB for a site tile, and ~10× fewer pixels to
 * decode on the phone. Same picture, same crop.
 */

const RESIZER = 'https://appsketch.ai/_next/image';
// Next.js only serves these widths (deviceSizes + imageSizes).
const WIDTHS = [256, 384, 640, 750, 828, 1080, 1200, 1920] as const;
// The server only allows its configured qualities (Next 16: 75).
const QUALITY = 75;
const RESIZABLE = /^https:\/\/cdn\.appsketch\.ai\//;

/** `uri` at (at least) `widthPt` points wide on this screen. */
export function sizedImage(uri: string, widthPt: number): string {
  if (!uri || !RESIZABLE.test(uri) || widthPt <= 0) return uri;
  const px = Math.ceil(widthPt * PixelRatio.get());
  const w = WIDTHS.find((x) => x >= px) ?? WIDTHS[WIDTHS.length - 1];
  return `${RESIZER}?url=${encodeURIComponent(uri)}&w=${w}&q=${QUALITY}`;
}
