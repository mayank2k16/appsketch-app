/**
 * Injected before a preview page's own scripts run: keeps the dev-mode
 * warning toasts (Expo/RN LogBox's "Encountered two children with the same
 * key…", Next's "Issues" badge) out of app previews. Both overlays find
 * those warnings by wrapping `console.warn` / `console.error` when they
 * boot, so the console methods are pinned here: later assignments are
 * ignored and the warnings stay in the devtools console only.
 *
 * Crashes still show: an uncaught error (a render that fails, a Next
 * runtime/build error) reaches the overlays through the global error
 * handlers, not through console patching, so the full-screen error stays.
 */
export const PREVIEW_QUIET_JS = `(function () {
  try {
    if (window.__asQuiet) return;
    window.__asQuiet = true;
    ['warn', 'error'].forEach(function (k) {
      var fn = console[k];
      Object.defineProperty(console, k, {
        configurable: true,
        get: function () { return fn; },
        set: function () {}
      });
    });
  } catch (e) {}
})();
`;

/** The preview's "Connect a domain… Buy Plan Now" bar links here
 *  (deploy/web-runner, chromeHtml); the app opens its own Plans instead. */
export function isPlanOfferUrl(url: string): boolean {
  return /^https:\/\/(www\.)?appsketch\.ai\/cart\?[^#]*from=preview/.test(url);
}
