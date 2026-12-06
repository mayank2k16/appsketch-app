import { Ionicons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import { Image as ExpoImage } from 'expo-image';
import { useRouter } from 'expo-router';
import { useColorScheme } from 'nativewind';
import * as React from 'react';
import {
  Animated,
  Dimensions,
  Easing,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  AppearanceSwitch,
  HapticsSwitch,
} from '@/components/appearance-switch';
import { Text } from '@/components/ui';
import { PressableScale } from '@/components/ui/pressable-scale';
import {
  type DrawerColors,
  drawerTheme,
} from '@/containers/Home/theme/HomeTheme';
import { signOut, useAuth } from '@/hooks/useAuth';
import { F } from '@/lib/fonts';
import { haptic } from '@/lib/haptics';
import { useHapticsEnabled } from '@/lib/hooks/use-haptics-enabled';
import { useSelectedTheme } from '@/lib/hooks/use-selected-theme';
import { useVendorFilter } from '@/lib/store/vendor-filter-store';

const HEADER_LOGO = require('../../assets/logo.png');

const { width: SCREEN_W } = Dimensions.get('window');
const DRAWER_W = Math.min(SCREEN_W * 0.72, 290);

// ─── Accent (non-themed) ──────────────────────────────────────────────────────
// This was the brand indigo #6C5CE7, which is what put a violet ring on the
// logo, a violet dark-mode switch and violet icons all through a panel that is
// otherwise black and grey. Neutral now, matching the rest of the app's
// achromatic surfaces.
//
// A MID grey specifically, not near-white: this constant is baked into
// StyleSheet rules that light mode uses too, so it has to stay legible against
// a white panel as well as a black one. Anything scheme-dependent reads a
// `dt.*` token instead.
const ACCENT = '#9A9A9A';

type DrawerMenuProps = {
  visible: boolean;
  onClose: () => void;
};

// This build's only other screens (Feed/Style/Settings under the `(app)`
// route group) are leftover starter-kit boilerplate that isn't wired to
// onboarding/tenant state correctly — navigating there bounces straight
// back to /home. No real routes to add here until those are fixed or new
// screens are built. `/about` is a real, standalone route (src/app/about.tsx)
// so it's safe to link for both signed-in and guest users.
type MenuItem = {
  id: string;
  label: string;
  route: string;
  icon: React.ComponentProps<typeof Ionicons>['name'];
};

// Account shortcuts get their own section, above the general links. Plans
// live on the Pricing tab (App Store subscriptions on iOS) — no in-app cart.
const QUICK_ACCESS_ITEMS: MenuItem[] = [
  {
    id: 'profile',
    label: 'My Account',
    route: '/profile',
    icon: 'person-outline',
  },
];

// Signed-in only (matches Profile's own "Help & Support" entry) — a guest
// has no account for a support agent to attach the conversation to.
const SUPPORT_ITEM: MenuItem = {
  id: 'support',
  label: 'Help & Support',
  route: '/support',
  icon: 'help-buoy-outline',
};
// Reserved animation slots for Quick Access, sized for the signed-in case
// (Quick Access + Support) so item indices stay stable whether or not the
// guest variant actually renders every slot.
const QUICK_SLOT_COUNT = QUICK_ACCESS_ITEMS.length + 1;

const AUTH_MENU_ITEMS: MenuItem[] = [
  {
    id: 'pricing',
    label: 'Pricing & Plans',
    route: '/pricing',
    icon: 'pricetag-outline',
  },
  {
    id: 'about',
    label: 'About Us',
    route: '/about',
    icon: 'information-circle-outline',
  },
  {
    id: 'contact',
    label: 'Contact Us',
    route: '/contact',
    icon: 'call-outline',
  },
  {
    id: 'privacy',
    label: 'Privacy Policy',
    route: '/privacy-policy',
    icon: 'shield-checkmark-outline',
  },
  {
    id: 'tnc',
    label: 'Terms & Conditions',
    route: '/tnc',
    icon: 'document-text-outline',
  },
];

const GUEST_MENU_ITEMS: MenuItem[] = AUTH_MENU_ITEMS;

// ─── Elegant card row ──────────────────────────────────────────────────────────
// Every menu row shares this: a bordered card with a tinted circular icon
// badge, replacing the previous flat icon-next-to-label list.
function DrawerRow({
  dt,
  icon,
  label,
  iconColor,
  labelColor,
  onPress,
  right,
}: {
  dt: DrawerColors;
  icon: React.ComponentProps<typeof Ionicons>['name'];
  label: string;
  iconColor?: string;
  labelColor?: string;
  onPress: () => void;
  right?: React.ReactNode;
}) {
  return (
    <PressableScale
      onPress={onPress}
      scaleTo={0.98}
      style={[st.row, { backgroundColor: dt.rowBg, borderColor: dt.rowBorder }]}
    >
      <View style={[st.iconWrap, { backgroundColor: dt.iconWrapBg }]}>
        <Ionicons name={icon} size={16} color={iconColor ?? dt.iconColor} />
      </View>
      <Text
        style={[st.rowLabel, { color: labelColor ?? dt.labelColor }]}
        numberOfLines={1}
      >
        {label}
      </Text>
      {right}
    </PressableScale>
  );
}

// ─── Preferences: Share + Appearance ──────────────────────────────────────────
function handleShare() {
  Share.share({
    message:
      'Check out Appsketch — write anything and it compiles your dream interface in real-time. https://appsketch.ai',
    url: 'https://appsketch.ai',
  }).catch(() => {});
}

function PreferencesSection({
  dt,
  scheme,
}: {
  dt: DrawerColors;
  scheme: 'light' | 'dark';
}) {
  const { setSelectedTheme } = useSelectedTheme();
  const [hapticsOn, setHapticsOn] = useHapticsEnabled();
  const dark = scheme === 'dark';
  return (
    <>
      <Text style={[st.sectionLabel, { color: dt.dimColor }]}>Preferences</Text>

      {/* ── Share ── */}
      <DrawerRow
        dt={dt}
        icon="share-outline"
        label="Share Appsketch"
        onPress={handleShare}
      />

      {/* ── Appearance — the user-facing White / Dark setting. Tapping the
          row flips it; the segments pick one directly. ── */}
      <DrawerRow
        dt={dt}
        icon={dark ? 'moon-outline' : 'sunny-outline'}
        label="Appearance"
        onPress={() => {
          haptic.toggle(!dark);
          setSelectedTheme(dark ? 'light' : 'dark');
        }}
        right={<AppearanceSwitch scheme={scheme} />}
      />

      {/* ── Haptics — on/off for the app's touch feedback (default on).
          Tapping the row flips it; the segments pick one directly. ── */}
      <DrawerRow
        dt={dt}
        icon="pulse-outline"
        label="Haptics"
        onPress={() => {
          if (hapticsOn) haptic.toggle(false);
          setHapticsOn(!hapticsOn);
        }}
        right={<HapticsSwitch scheme={scheme} />}
      />

      {/* Divider — white uses the hairline, not an orange rule. */}
      <View
        style={[
          st.divider,
          dark
            ? { backgroundColor: dt.accentLine, opacity: 0.25 }
            : { backgroundColor: dt.rowBorder },
        ]}
      />
    </>
  );
}

// ─── DrawerMenu ────────────────────────────────────────────────────────────────
export function DrawerMenu({ visible, onClose }: DrawerMenuProps) {
  // Edge-to-edge: the panel runs under the status and nav bars, so the
  // header and the bottom bar take the system insets (Android 3-button nav).
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const status = useAuth.use.status();
  const isGuest = status === 'guest';
  const isSignedIn = status === 'signIn';
  const MENU_ITEMS = isGuest ? GUEST_MENU_ITEMS : AUTH_MENU_ITEMS;
  const quickAccessItems = isSignedIn
    ? [...QUICK_ACCESS_ITEMS, SUPPORT_ITEM]
    : QUICK_ACCESS_ITEMS;
  // Follows the selected theme (white by default, dark as a setting — the
  // Appearance switch below). Dark renders exactly as it always has.
  const { colorScheme } = useColorScheme();
  const scheme = colorScheme === 'dark' ? 'dark' : 'light';
  const dark = scheme === 'dark';
  const dt = drawerTheme[scheme];

  // ── Animation values ────────────────────────────────────────────────────────
  const translateX = React.useRef(new Animated.Value(DRAWER_W)).current;
  const overlayOpacity = React.useRef(new Animated.Value(0)).current;
  // Allocate for the largest list (AUTH) plus a dedicated trailing slot for
  // the sign-in/logout row's own animation, so that row never shares an
  // Animated.Value with the last menu item. Quick Access always reserves
  // QUICK_SLOT_COUNT slots (its signed-in size) so indices don't shift
  // between guest/signed-in renders.
  const itemAnims = React.useRef(
    Array.from(
      { length: QUICK_SLOT_COUNT + AUTH_MENU_ITEMS.length + 1 },
      () => new Animated.Value(0)
    )
  ).current;

  const [modalVisible, setModalVisible] = React.useState(false);

  React.useEffect(() => {
    if (visible) {
      setModalVisible(true);
      translateX.setValue(DRAWER_W);
      overlayOpacity.setValue(0);
      itemAnims.forEach((a) => a.setValue(0));

      Animated.parallel([
        Animated.timing(translateX, {
          toValue: 0,
          duration: 320,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(overlayOpacity, {
          toValue: 1,
          duration: 260,
          easing: Easing.out(Easing.ease),
          useNativeDriver: true,
        }),
      ]).start();

      Animated.stagger(
        40,
        itemAnims.map((a) =>
          Animated.timing(a, {
            toValue: 1,
            duration: 260,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          })
        )
      ).start();
    } else {
      Animated.parallel([
        Animated.timing(translateX, {
          toValue: DRAWER_W,
          duration: 240,
          easing: Easing.in(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(overlayOpacity, {
          toValue: 0,
          duration: 200,
          easing: Easing.in(Easing.ease),
          useNativeDriver: true,
        }),
      ]).start(() => setModalVisible(false));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  function handlePress(route: string) {
    onClose();
    setTimeout(() => router.push(route as never), 80);
  }

  function handleLogout() {
    onClose();
    setTimeout(() => {
      useVendorFilter.getState().clearSelectedVendor();
      signOut();
      router.replace('/welcome');
    }, 80);
  }

  function handleSignIn() {
    onClose();
    setTimeout(() => router.replace('/welcome'), 80);
  }

  return (
    <Modal
      visible={modalVisible}
      transparent
      animationType="none"
      onRequestClose={onClose}
      statusBarTranslucent
      // Edge-to-edge under the nav bar too: without it Android's dialog
      // window ran past the screen bottom and the insets padding missed.
      navigationBarTranslucent
    >
      {/* ── Backdrop ── */}
      <Animated.View
        style={[StyleSheet.absoluteFill, { opacity: overlayOpacity }]}
        pointerEvents="none"
      >
        <View style={[st.overlay, { backgroundColor: dt.overlay }]} />
      </Animated.View>

      {/* Tap outside to close */}
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />

      {/* ── Drawer panel — full-panel glass: same BlurView-plus-tint-overlay
          recipe as AgentV2's prompt card / Marketplace's TemplateCard, just
          tuned to a heavier tint (esp. in light mode) since this is a much
          bigger, taller glass surface than a small card. ── */}
      <Animated.View
        style={[
          st.drawer,
          !dark && st.drawerFlat,
          { shadowColor: dt.shadow, transform: [{ translateX }] },
        ]}
      >
        <BlurView
          intensity={Platform.OS === 'android' ? 70 : 35}
          tint={dark ? 'dark' : 'light'}
          style={StyleSheet.absoluteFill}
        />
        {/* White is an opaque paper panel: no blur tint showing through. */}
        <View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            { backgroundColor: dt.panelBg, opacity: dark ? 0.94 : 1 },
          ]}
        />

        <View
          style={[
            st.brandHeader,
            { borderBottomColor: dt.bottomBorder },
            insets.top > 0 && { paddingTop: insets.top + 12 },
          ]}
        >
          <View style={st.brandInner}>
            <View style={st.markClip}>
              <ExpoImage
                source={HEADER_LOGO}
                style={st.markImg}
                contentFit="contain"
              />
            </View>

            <Text style={[st.wordmarkFlat, { color: dt.wordmarkColor }]}>
              AppSketch
            </Text>

            <Pressable
              onPress={onClose}
              style={({ pressed }) => [
                st.closeBtn,
                { backgroundColor: dt.closeIconBg },
                pressed && { opacity: 0.6 },
              ]}
            >
              <Ionicons name="close" size={15} color={dt.closeIconText} />
            </Pressable>
          </View>
        </View>

        {/* ── Menu items ── */}
        <ScrollView
          style={{ flex: 1 }}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingTop: 10, paddingBottom: 24 }}
        >
          {/* ── Quick access: account/profile + cart (+ Help & Support when
              signed in), kept separate from the general menu links ── */}
          <Text style={[st.sectionLabel, { color: dt.dimColor }]}>
            Quick Access
          </Text>
          {quickAccessItems.map((item, idx) => {
            const anim = itemAnims[idx];
            return (
              <Animated.View
                key={item.id}
                style={{
                  opacity: anim,
                  transform: [
                    {
                      translateX: anim.interpolate({
                        inputRange: [0, 1],
                        outputRange: [28, 0],
                      }),
                    },
                  ],
                }}
              >
                <DrawerRow
                  dt={dt}
                  icon={item.icon}
                  label={item.label}
                  onPress={() => handlePress(item.route)}
                />
              </Animated.View>
            );
          })}

          {MENU_ITEMS.length > 0 && (
            <>
              <Text style={[st.sectionLabel, { color: dt.dimColor }]}>
                Menu
              </Text>
              {MENU_ITEMS.map((item, idx) => {
                const anim = itemAnims[QUICK_SLOT_COUNT + idx];
                return (
                  <Animated.View
                    key={item.id}
                    style={{
                      opacity: anim,
                      transform: [
                        {
                          translateX: anim.interpolate({
                            inputRange: [0, 1],
                            outputRange: [28, 0],
                          }),
                        },
                      ],
                    }}
                  >
                    <DrawerRow
                      dt={dt}
                      icon={item.icon}
                      label={item.label}
                      onPress={() => handlePress(item.route)}
                    />
                  </Animated.View>
                );
              })}
            </>
          )}

          <PreferencesSection dt={dt} scheme={scheme} />

          <Text style={[st.sectionLabel, { color: dt.dimColor }]}>Session</Text>

          {/* Sign in / Log out */}
          <Animated.View
            style={{
              opacity: itemAnims[itemAnims.length - 1],
              transform: [
                {
                  translateX: itemAnims[itemAnims.length - 1].interpolate({
                    inputRange: [0, 1],
                    outputRange: [28, 0],
                  }),
                },
              ],
            }}
          >
            {isSignedIn ? (
              <DrawerRow
                dt={dt}
                icon="log-out-outline"
                label="Log Out"
                iconColor={dark ? '#EF4444' : '#E5484D'}
                labelColor={dark ? '#EF4444' : '#E5484D'}
                onPress={handleLogout}
              />
            ) : (
              <DrawerRow
                dt={dt}
                icon="log-in-outline"
                label="Sign In / Register"
                iconColor={dt.labelColor}
                labelColor={dt.labelColor}
                onPress={handleSignIn}
              />
            )}
          </Animated.View>
        </ScrollView>

        {/* ── Bottom bar ── */}
        <Pressable
          style={({ pressed }) => [
            st.bottomBar,
            {
              borderColor: dt.bottomBorder,
              paddingBottom: 14 + insets.bottom,
            },
            pressed && { opacity: 0.6 },
          ]}
          onPress={() => Linking.openURL('https://appsketch.ai')}
        >
          <TextInput
            editable={false}
            caretHidden
            selectTextOnFocus={false}
            contextMenuHidden
            value="Powered by Appsketch"
            style={[st.versionText, { color: dt.bottomText }]}
          />
        </Pressable>
      </Animated.View>
    </Modal>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────
const st = StyleSheet.create({
  overlay: {
    flex: 1,
  },

  drawer: {
    position: 'absolute',
    right: 0,
    top: 0,
    bottom: 0,
    width: DRAWER_W,
    shadowOffset: { width: -6, height: 0 },
    shadowOpacity: 0.22,
    shadowRadius: 24,
    elevation: 28,
    overflow: 'hidden',
  },
  // White: no shadows (docs/white-theme.md).
  drawerFlat: {
    shadowOpacity: 0,
    elevation: 0,
  },

  // Brand header — flat, one hairline border underneath, no animated glow
  brandHeader: {
    paddingTop: Platform.OS === 'ios' ? 56 : 45,
    paddingBottom: 0,
    borderBottomWidth: 1,
  },

  brandInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 0,
    paddingHorizontal: 12,
    paddingLeft: 5,
    paddingBottom: 10,
  },

  // Real app logo, small and square — no glow behind it
  markClip: {
    width: 45,
    height: 45,
    borderRadius: 8,
    overflow: 'hidden',
  },
  markImg: {
    width: 50,
    height: 50,
  },

  wordmarkFlat: {
    flex: 1,
    fontFamily: F.sans600,
    fontSize: 17,
    letterSpacing: 0.6,
  },

  sectionLabel: {
    fontFamily: F.sans700,
    fontSize: 10.5,
    letterSpacing: 0.9,
    textTransform: 'uppercase',
    paddingHorizontal: 18,
    paddingTop: 14,
    paddingBottom: 6,
  },

  // Legacy square logo (kept in case tenant config provides one)
  logo: { width: 44, height: 44, borderRadius: 10 },
  logoFallback: {
    width: 44,
    height: 44,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    // backgroundColor: DIM_RED,
    borderWidth: 1.5,
    borderColor: `${ACCENT}60`,
  },
  logoEmoji: {
    fontSize: 22,
    padding: 0,
    margin: 0,
    backgroundColor: 'transparent',
    height: 28,
    textAlign: 'center',
    width: 30,
  },

  subtitle: {
    fontFamily: F.sans500,
    fontSize: 10,
    color: `${ACCENT}CC`,
    letterSpacing: 0.4,
    padding: 0,
    margin: 0,
    backgroundColor: 'transparent',
    height: 14,
    flex: 1,
  },

  // Pulsing live dot
  dotRing: {
    position: 'absolute',
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 1,
    borderColor: ACCENT,
    opacity: 0.45,
  },
  dotCore: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: ACCENT,
    alignSelf: 'center',
    margin: 'auto' as any,
    // Center it inside the 12×12 wrapper
    position: 'absolute',
    top: 3.5,
    left: 3.5,
  },

  // Close button — bg/text applied inline from theme
  closeBtn: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeBtnTxt: {
    fontSize: 11,
    fontFamily: F.sans700,
    lineHeight: 14,
  },

  // Card row — bordered surface + tinted circular icon badge, replacing the
  // previous flat icon-next-to-label list for a more polished, grouped feel.
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 14,
    marginBottom: 6,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    gap: 10,
  },
  iconWrap: {
    width: 30,
    height: 30,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowLabel: {
    flex: 1,
    fontFamily: F.sans600,
    fontSize: 13.5,
    letterSpacing: 0.1,
  },

  divider: {
    height: 1,
    marginHorizontal: 20,
    marginVertical: 10,
  },

  // Bottom bar — bg/border/text applied inline from theme
  bottomBar: {
    borderTopWidth: 1,
    paddingVertical: 14,
    alignItems: 'center',
  },
  versionText: {
    fontFamily: F.sans500,
    fontSize: 11,
    letterSpacing: 0.3,
    padding: 0,
    margin: 0,
    backgroundColor: 'transparent',
    height: 14,
  },
});
