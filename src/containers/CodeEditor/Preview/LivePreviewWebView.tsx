import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useColorScheme } from 'nativewind';
import * as React from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type WebViewType from 'react-native-webview';
import type { WebViewMessageEvent } from 'react-native-webview';

import { EtaCanvas } from '@/components/eta';
import { PressableScale } from '@/components/ui';
import { isPlanOfferUrl, PREVIEW_QUIET_JS } from '@/lib/preview-quiet';
import type { AppColors } from '@/lib/theme';
import { toast } from '@/lib/toast';

import { useCodeEditor } from '../CodeEditorProvider';
import { INSPECTOR_SCRIPT } from '../Inspector/injectedScript';
import { InspectorOverlay } from '../Inspector/InspectorOverlay';

// `react-native-webview` has no RN-Web implementation (same guard used by
// `AppPreviewScreen`) — the web build falls back to a plain DOM `<iframe>`.
let WebView: React.ComponentType<any> | null = null;
if (Platform.OS !== 'web') {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  WebView = require('react-native-webview').WebView;
}
const isWeb = Platform.OS === 'web';

/** Captures uncaught page errors/rejections + `console.error` calls and
 * forwards them to RN via `postMessage` — the direct RN analog of Vite's
 * same-origin `contentDocument`/`contentWindow` reach-through (Vite needed
 * that hack because its preview sits in a same-origin iframe under a parent
 * page; here the WebView IS the whole page, so injecting straight into it
 * is simpler and doesn't depend on any origin match). */
const ERROR_CAPTURE_JS = `
(function () {
  function post(type, payload) {
    if (window.ReactNativeWebView) {
      window.ReactNativeWebView.postMessage(JSON.stringify({ type: type, payload: payload }));
    }
  }
  window.addEventListener('error', function (e) {
    post('runtime_error', { message: e.message, filename: e.filename, lineno: e.lineno });
  });
  window.addEventListener('unhandledrejection', function (e) {
    post('runtime_error', { message: String(e.reason) });
  });
  var origConsoleError = console.error;
  console.error = function () {
    post('console_error', { message: Array.prototype.slice.call(arguments).map(String).join(' ') });
    origConsoleError.apply(console, arguments);
  };
  true;
})();
`;

// Both scripts run once per page load — error capture always, the inspector
// content-script guards itself against double-injection (`if
// (window.__cwInspector) return;`), so combining them here is safe.
/**
 * Says when the preview is really up. While the dev server starts, the
 * runner serves a "Starting your preview…" page that refreshes itself every
 * 2s (web-runner STARTING_HTML); each refresh fires onLoadEnd, so load
 * events alone would end the loader early and restart it. This reports
 * `preview:booting` on that page and `preview:ready` once the app has
 * painted something (or after ~6s, so a blank page never loads forever).
 */
const READY_PROBE_JS = `
(function () {
  function post(t) {
    window.ReactNativeWebView &&
      window.ReactNativeWebView.postMessage(JSON.stringify({ type: t }));
  }
  if (document.querySelector('meta[http-equiv="refresh"],meta[http-equiv=refresh]')) {
    post('preview:booting');
    return;
  }
  var n = 0;
  (function tick() {
    var b = document.body;
    var painted =
      (b && (b.innerText || '').trim().length > 0) ||
      document.querySelector('img,canvas,svg,video');
    if (painted || ++n > 40) return post('preview:ready');
    setTimeout(tick, 150);
  })();
})();`;

// The probe runs first so a throw in the scripts after it can't stop it.
const COMBINED_INJECTED_JS = `${READY_PROBE_JS}\n${ERROR_CAPTURE_JS}\n${INSPECTOR_SCRIPT}`;

/** Pins the page to the device width before first paint.
 *
 * The generated site already ships `width=device-width` in its own <meta>
 * tag (see `contract.py`), so a cold load is fine. The overflow only shows up
 * mid-session: the dev server's HMR client swaps a page in without a full
 * navigation, and for one frame the incoming DOM has no stylesheet applied
 * yet (default `<ul>`/`<nav>` layout, no flex, no padding) — which is wider
 * than the screen and gets rendered before the CSS catches up. A real
 * navigation re-runs `injectedJavaScript` from scratch, so
 * `injectedJavaScriptBeforeContentLoaded` is what actually reaches an HMR
 * swap: it forces a `<meta name=viewport>` and a hard `overflow-x: hidden`
 * BEFORE any of the page's own content paints, so that unstyled frame is
 * clipped instead of visible.
 */
const VIEWPORT_LOCK_JS = `
(function () {
  function lock() {
    var m = document.querySelector('meta[name="viewport"]');
    if (!m) {
      m = document.createElement('meta');
      m.name = 'viewport';
      document.head && document.head.appendChild(m);
    }
    m.content = 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no';
    var style = document.getElementById('__cw_viewport_lock__');
    if (!style) {
      style = document.createElement('style');
      style.id = '__cw_viewport_lock__';
      (document.head || document.documentElement).appendChild(style);
    }
    style.textContent =
      'html,body{max-width:100vw!important;overflow-x:hidden!important}';
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', lock);
  } else {
    lock();
  }
  true;
})();
`;

export function LivePreviewWebView({
  url,
  colors,
  tenantId,
}: {
  url: string;
  colors: AppColors;
  tenantId: string;
}) {
  const router = useRouter();
  const { send } = useCodeEditor();
  const { colorScheme } = useColorScheme();
  const insets = useSafeAreaInsets();

  const [status, setStatus] = React.useState<'loading' | 'loaded' | 'error'>(
    'loading'
  );
  const [reloadKey, setReloadKey] = React.useState(0);
  const [previewError, setPreviewError] = React.useState<string | null>(null);
  const [bridgeMessage, setBridgeMessage] = React.useState<{
    type: string;
    payload?: Record<string, unknown>;
  } | null>(null);

  const webviewRef = React.useRef<WebViewType | null>(null);
  const captureContainerRef = React.useRef<View | null>(null);

  function handleMessage(event: WebViewMessageEvent) {
    try {
      const msg = JSON.parse(event.nativeEvent.data) as {
        type: string;
        payload?: Record<string, unknown>;
      };
      if (msg.type === 'preview:ready') {
        setStatus('loaded');
      } else if (msg.type === 'runtime_error' || msg.type === 'console_error') {
        setPreviewError(
          (msg.payload?.message as string) ?? 'A runtime error occurred.'
        );
      } else if (msg.type.startsWith('inspector:')) {
        setBridgeMessage(msg);
      }
    } catch {
      // ignore malformed bridge messages
    }
  }

  function handleAskAiToFix() {
    if (!previewError) return;
    send(`The preview is showing this error, please fix it:\n${previewError}`);
    setPreviewError(null);
    toast.success('Sent to the agent — check the Chat tab.');
  }

  return (
    <View
      ref={captureContainerRef}
      style={{ flex: 1, backgroundColor: colors.bg, overflow: 'hidden' }}
      collapsable={false}
    >
      {isWeb
        ? React.createElement('iframe', {
            key: reloadKey,
            src: url,
            style: {
              ...StyleSheet.absoluteFill,
              border: 0,
              width: '100%',
              height: '100%',
            },
            onLoad: () => setStatus('loaded'),
          })
        : WebView && (
            <WebView
              key={reloadKey}
              ref={webviewRef}
              source={{ uri: url }}
              style={StyleSheet.absoluteFill}
              injectedJavaScriptBeforeContentLoaded={
                PREVIEW_QUIET_JS + VIEWPORT_LOCK_JS
              }
              injectedJavaScript={COMBINED_INJECTED_JS}
              onShouldStartLoadWithRequest={(req: { url: string }) => {
                if (!isPlanOfferUrl(req.url)) return true;
                router.push('/(tabs)/pricing' as never);
                return false;
              }}
              onMessage={handleMessage}
              // Only a retry after an error re-covers the canvas; links the
              // user follows inside a loaded app don't bring the loader back.
              onLoadStart={() =>
                setStatus((s) => (s === 'error' ? 'loading' : s))
              }
              // 'loaded' comes from READY_PROBE_JS, not onLoadEnd: the
              // runner's self-refreshing start page would end it early.
              onError={() => setStatus('error')}
              onHttpError={() => setStatus('error')}
              // The dev-server HMR client patches the live DOM in place — no
              // new navigation, so nothing here re-fires per swap. What makes
              // this hold across swaps is that VIEWPORT_LOCK_JS's style tag
              // just sits in <head> for the life of the document; only a real
              // reload needs re-injecting, which onLoadStart's remount covers.
              scalesPageToFit={false}
              bounces={false}
              overScrollMode="never"
              automaticallyAdjustContentInsets={false}
              contentInsetAdjustmentBehavior="never"
            />
          )}

      {/* Web-only fallback (our own dev-preview verification path) has no
          WebView ref to drive injectedJavaScript from, so the inspector is
          native-only — exactly where the real app runs anyway. */}
      {!isWeb && status === 'loaded' && (
        <InspectorOverlay
          webviewRef={webviewRef}
          captureRef={captureContainerRef}
          tenantId={tenantId}
          bridgeMessage={bridgeMessage}
        />
      )}

      {/* Plain cover: hides the runner's start page and half-drawn
          frames, so the ETA card is the only loader from tap to app. */}
      {status === 'loading' && (
        <View
          style={[StyleSheet.absoluteFill, { backgroundColor: colors.bg }]}
          pointerEvents="none"
        />
      )}
      <EtaCanvas
        kind="preview"
        label="Loading your preview"
        dark={colorScheme === 'dark'}
        loading={status === 'loading'}
        done={status === 'loaded'}
      />

      {status === 'error' && (
        <View
          style={[
            st.center,
            StyleSheet.absoluteFill,
            { backgroundColor: colors.bg },
          ]}
        >
          <Text
            style={{ color: colors.text, fontWeight: '700', marginBottom: 4 }}
          >
            Couldn&rsquo;t load the preview
          </Text>
          <Text
            style={{ color: colors.textSub, fontSize: 12.5, marginBottom: 16 }}
          >
            Check your connection and try again.
          </Text>
          <PressableScale
            onPress={() => setReloadKey((k) => k + 1)}
            style={[st.retryBtn, { backgroundColor: colors.accent }]}
          >
            <Text style={st.retryText}>Retry</Text>
          </PressableScale>
        </View>
      )}

      {previewError ? (
        <View
          style={[
            st.errorBanner,
            {
              backgroundColor: colors.codeEditorSurface,
              borderColor: colors.codeEditorDanger,
              bottom: insets.bottom + 10,
            },
          ]}
        >
          <Ionicons
            name="warning-outline"
            size={16}
            color={colors.codeEditorDanger}
          />
          <Text
            style={{ color: colors.text, fontSize: 12, flex: 1 }}
            numberOfLines={2}
          >
            {previewError}
          </Text>
          <PressableScale
            onPress={handleAskAiToFix}
            style={[st.fixBtn, { backgroundColor: colors.accent }]}
          >
            <Text style={st.fixBtnText}>Ask AI to fix</Text>
          </PressableScale>
        </View>
      ) : null}
    </View>
  );
}

const st = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  retryBtn: {
    height: 38,
    paddingHorizontal: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  retryText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  errorBanner: {
    position: 'absolute',
    left: 10,
    right: 10,
    borderWidth: 1,
    borderRadius: 12,
    padding: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  fixBtn: { paddingHorizontal: 10, paddingVertical: 7, borderRadius: 8 },
  fixBtnText: { color: '#FFFFFF', fontSize: 11.5, fontWeight: '700' },
});
