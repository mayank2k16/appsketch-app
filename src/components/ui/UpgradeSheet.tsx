import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useColorScheme } from 'nativewind';
import * as React from 'react';
import {
  Animated,
  Linking,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useSheetSlide } from '@/components/ui/use-sheet-slide';
import { F } from '@/lib/fonts';
import type { AppColors } from '@/lib/theme';

import { PressableScale } from './pressable-scale';

type Props = {
  visible: boolean;
  onClose: () => void;
  t: AppColors;
  /** Name of the locked model that triggered this, shown in the body copy. */
  modelLabel?: string;
  /** Overrides the default model-lock copy for other triggers (domain, token limit). */
  body?: string;
};

const UPGRADE_URL = 'https://appsketch.ai/pricing';
// Plans are bought in the app on iOS (App Store) and Android (Google Play).
const IOS = Platform.OS === 'ios' || Platform.OS === 'android';

// iOS: plans are App Store subscriptions on the Pricing tab (guideline
// 3.1.1 — no web checkout links or mentions on iOS), so the CTA opens that
// tab. Android keeps the web hand-off: plans are bought on
// appsketch.ai/pricing and the app picks up the new plan/tokens the next
// time the same phone number signs in.
// White (docs/white-theme.md): ink scrim, raised sheet on the hairline, an
// inset lock badge in ink, and orange for the one action — Upgrade.
const WHITE = {
  scrim: 'rgba(11,11,12,0.32)',
  border: '#E7E7E4',
  badgeBg: '#F4F4F2',
  badgeIcon: '#0B0B0C',
  cta: '#F2600C',
};

/** iOS: the Pricing tab (App Store subscriptions). Android: the web. */
function UpgradeCta({
  onClose,
  color,
}: {
  onClose: () => void;
  color: string;
}) {
  return (
    <PressableScale
      onPress={() => {
        onClose();
        if (IOS)
          router.navigate({
            pathname: '/pricing',
            params: { plan: 'next' },
          } as never);
        else Linking.openURL(UPGRADE_URL).catch(() => {});
      }}
      style={[s.cta, IOS && s.ctaIos, { backgroundColor: color }]}
    >
      <Text style={s.ctaText}>{IOS ? 'See plans' : 'Upgrade in Browser'}</Text>
    </PressableScale>
  );
}

export function UpgradeSheet({ visible, onClose, t, modelLabel, body }: Props) {
  const { colorScheme } = useColorScheme();
  const dark = colorScheme === 'dark';
  const message =
    body ??
    (modelLabel
      ? `${modelLabel} is available on paid plans. Upgrade to unlock every AI model.`
      : 'Upgrade your plan to continue.');

  const slide = useSheetSlide(visible);
  const insets = useSafeAreaInsets();

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <Pressable
        style={[s.backdrop, !dark && { backgroundColor: WHITE.scrim }]}
        onPress={onClose}
      >
        <Animated.View style={slide}>
          <Pressable
            style={[
              s.sheet,
              {
                backgroundColor: t.sheetBg,
                borderColor: dark ? t.agentInputBorder : WHITE.border,
                paddingBottom: Math.max(insets.bottom, 16) + 20,
              },
            ]}
          >
            <View
              style={[
                s.iconWrap,
                { backgroundColor: dark ? `${t.accent}1A` : WHITE.badgeBg },
              ]}
            >
              <Ionicons
                name="lock-closed"
                size={22}
                color={dark ? t.accent : WHITE.badgeIcon}
              />
            </View>
            <Text style={[s.title, { color: t.text }]}>Upgrade your plan</Text>
            <Text style={[s.body, { color: t.textSub }]}>{message}</Text>
            {IOS ? null : (
              <Text style={[s.hint, { color: t.textSub }]}>
                Upgrade from a browser, then sign in here with the same phone
                number — it unlocks instantly.
              </Text>
            )}
            <UpgradeCta onClose={onClose} color={dark ? t.accent : WHITE.cta} />
            <PressableScale onPress={onClose} style={s.dismiss}>
              <Text style={[s.dismissText, { color: t.textSub }]}>Not now</Text>
            </PressableScale>
          </Pressable>
        </Animated.View>
      </Pressable>
    </Modal>
  );
}

const s = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderWidth: 1,
    borderBottomWidth: 0,
    padding: 22,
    alignItems: 'center',
  },
  iconWrap: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  title: {
    fontFamily: F.sans700,
    fontSize: 17,
    marginBottom: 6,
  },
  body: {
    fontFamily: F.sans400,
    fontSize: 13.5,
    lineHeight: 19,
    textAlign: 'center',
    marginBottom: 8,
  },
  hint: {
    fontFamily: F.sans400,
    fontSize: 12,
    lineHeight: 17,
    textAlign: 'center',
    marginBottom: 20,
    opacity: 0.85,
  },
  cta: {
    alignSelf: 'stretch',
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
  },
  ctaIos: { marginTop: 12 },
  ctaText: {
    fontFamily: F.sans700,
    fontSize: 14.5,
    color: '#FFFFFF',
  },
  dismiss: {
    paddingVertical: 14,
  },
  dismissText: {
    fontFamily: F.sans600,
    fontSize: 13,
  },
});
