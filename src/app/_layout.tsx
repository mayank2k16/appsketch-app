// Import  global CSS file
import '../../global.css';

import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  Inter_800ExtraBold,
  Inter_900Black,
} from '@expo-google-fonts/inter';
import { BottomSheetModalProvider } from '@gorhom/bottom-sheet';
import { useFonts } from 'expo-font';
import { Image as ExpoImage } from 'expo-image';
import { Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useColorScheme } from 'nativewind';
import React from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { APIProvider } from '@/api';
import { EtaOverlay } from '@/components/eta';
import { hydrateAuth } from '@/hooks/useAuth';
import { loadSelectedTheme } from '@/lib';
import { resolveGeoCurrency } from '@/lib/geo-currency';
import { LOGIN_MONTAGE_IMAGES } from '@/lib/login-montage-images';
import { hydrateStudio } from '@/lib/store/studio-store';
import { TenantProvider } from '@/lib/tenant';
import { appTheme } from '@/lib/theme';
import { ToastContainer } from '@/lib/toast-container';
import { useThemeConfig } from '@/lib/use-theme-config';

export { ErrorBoundary } from 'expo-router';

// Show Fashion splash first, then redirect to login or home
export const unstable_settings = {
  initialRouteName: 'splash',
};

hydrateAuth();
loadSelectedTheme();
hydrateStudio();
// INR in India, USD elsewhere: settled while the splash plays, used by
// every price request (plans, services, domains, checkout).
resolveGeoCurrency();
// Fire at app-launch time (splash is shown for ~2.6s regardless), so the
// login montage's images are already decoded and disk/memory-cached by the
// time the login screen mounts — whichever path gets there (splash, sign-out,
// session expiry, pricing gate, etc.), not just the splash->login route.
// Disk only: decoding nine full-size images into memory at launch cost a
// low-end phone CPU right while the intro plays; from disk they still show
// at once.
ExpoImage.prefetch(LOGIN_MONTAGE_IMAGES, 'disk');
// The in-memory image cache is unbounded by default and the template feed
// shows hundreds of screenshots: cap it (bytes of decoded pixels) so a deep
// scroll recycles old images instead of growing until iOS kills the app.
// iOS only: expo-image has no configureCache on Android, and calling it there
// crashes the app at launch (Play rejected build 80 for this).
if (Platform.OS === 'ios') {
  // Feed screenshots are fetched at their drawn size (lib/image-url.ts), so
  // ~0.5 MB decoded each: 64 MB still holds 100+ of them.
  ExpoImage.configureCache({ maxMemoryCost: 64 * 1024 * 1024 });
}
// Prevent the splash screen from auto-hiding before asset loading is complete.
SplashScreen.preventAutoHideAsync();
// Set the animation options. This is optional.
// The in-app splash starts on the launch screen's exact picture, so the fade
// is only a guard against a first paint that lands a frame late.
SplashScreen.setOptions({
  duration: 200,
  fade: true,
});

// ── Inter (replaces Proxima Nova app-wide, mapped via @/lib/fonts) ──
const FONTS = {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  Inter_800ExtraBold,
  Inter_900Black,
};

/** A native form sheet at these heights (fractions of the screen). */
const sheet = (detents: number[]) =>
  ({
    headerShown: false,
    presentation: 'formSheet',
    sheetAllowedDetents: detents,
    sheetGrabberVisible: true,
    sheetCornerRadius: 28,
  }) as const;

function RootLayoutContent() {
  const { colorScheme } = useColorScheme();
  const screenBg = appTheme[colorScheme === 'dark' ? 'dark' : 'light'].bg;

  const [fontsLoaded] = useFonts(FONTS);

  // Keep splash until fonts ready — avoids flash of unstyled text
  if (!fontsLoaded) return null;

  return (
    <>
      <Stack
        initialRouteName="splash"
        // React Navigation renders each screen on an opaque card that defaults to
        // the nav theme's `background` — which is WHITE here (`useThemeConfig`
        // returns LightTheme regardless of scheme). Screens paint their own dark
        // backgrounds, so during a push/replace, and for the frame or two before
        // a heavy screen's first paint, that white card was visible as a flash.
        // Pin the card to the same background the screens actually use.
        screenOptions={{ contentStyle: { backgroundColor: screenBg } }}
      >
        <Stack.Screen name="splash" options={{ headerShown: false }} />
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        {/* The splash irises into the canvas the welcome screen starts on, so
          it arrives with no stack animation. */}
        <Stack.Screen
          name="welcome"
          options={{ headerShown: false, animation: 'none' }}
        />
        <Stack.Screen name="login" options={{ headerShown: false }} />
        <Stack.Screen name="(app)" options={{ headerShown: false }} />
        <Stack.Screen name="onboarding" options={{ headerShown: false }} />
        <Stack.Screen name="cms" options={{ headerShown: false }} />
        <Stack.Screen name="app-preview" options={{ headerShown: false }} />
        <Stack.Screen name="scan" options={{ headerShown: false }} />
        <Stack.Screen name="open" options={{ headerShown: false }} />
        <Stack.Screen name="about" options={{ headerShown: false }} />
        <Stack.Screen name="contact" options={{ headerShown: false }} />
        <Stack.Screen name="code-editor" options={{ headerShown: false }} />
        <Stack.Screen name="privacy-policy" options={{ headerShown: false }} />
        <Stack.Screen name="tnc" options={{ headerShown: false }} />
        {/* `/pricing` is a tab now; Marketplace is a pushed screen. */}
        <Stack.Screen name="marketplace" options={{ headerShown: false }} />
        <Stack.Screen name="profile" options={{ headerShown: false }} />
        {/* Services cart (Razorpay) and domains — docs/domains.md. */}
        <Stack.Screen name="cart" options={{ headerShown: false }} />
        <Stack.Screen name="domains" options={{ headerShown: false }} />
        <Stack.Screen name="support" options={{ headerShown: false }} />
        <Stack.Screen name="support-chat" options={{ headerShown: false }} />
        <Stack.Screen name="category/[name]" options={{ headerShown: false }} />
        {/* The template product page draws its own grow-from-tile motion over
          a still-visible Home, so: no stack animation, transparent card. */}
        <Stack.Screen
          name="template/[key]"
          options={{
            headerShown: false,
            presentation: 'transparentModal',
            animation: 'none',
            gestureEnabled: false,
            contentStyle: { backgroundColor: 'transparent' },
          }}
        />
        {/* "Customise with AI" form: a native sheet over the template page. */}
        <Stack.Screen name="customise" options={sheet([0.66, 0.94])} />
        <Stack.Screen name="template-limit" options={sheet([0.72, 0.94])} />
      </Stack>
      <NavBarScrim color={screenBg} />
    </>
  );
}

/** Android draws edge-to-edge, so pages ran on under the 3-button nav bar
 *  (screenshots and cards showing through the buttons). A solid strip of
 *  the screen colour behind the bar keeps every screen ending at its top
 *  edge; the screens themselves already pad by the inset. */
function NavBarScrim({ color }: { color: string }) {
  const { bottom } = useSafeAreaInsets();
  if (Platform.OS !== 'android' || bottom <= 0) return null;
  return (
    <View
      pointerEvents="none"
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 0,
        height: bottom,
        backgroundColor: color,
      }}
    />
  );
}

export default function RootLayout() {
  return (
    <Providers>
      <RootLayoutContent />
    </Providers>
  );
}

function Providers({ children }: { children: React.ReactNode }) {
  const theme = useThemeConfig();
  return (
    <GestureHandlerRootView
      style={styles.container}
      className={theme.dark ? `dark` : undefined}
    >
      <KeyboardProvider>
        <ThemeProvider value={theme}>
          <APIProvider>
            <TenantProvider>
              <BottomSheetModalProvider>
                {children}
                <EtaOverlay />
                <ToastContainer />
              </BottomSheetModalProvider>
            </TenantProvider>
          </APIProvider>
        </ThemeProvider>
      </KeyboardProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
});
