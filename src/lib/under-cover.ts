import { makeMutable } from 'react-native-reanimated';

/**
 * 1 while a full-screen page (the template product page) completely covers
 * the tabs. That page is a transparent modal drawn over a live Home, and
 * Android's renderer does not skip views hidden underneath: every frame on
 * the template page also re-drew Home's feed images and dot fields — 1 s+
 * GPU frames on a Galaxy M14 (2026-12-06). The tabs fade to opacity 0 (no
 * unmount, nothing re-laid out) while covered, and come back on the first
 * frame of a close or drag, before any of Home could show.
 */
export const tabsCovered = makeMutable(0);
