import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import * as React from 'react';
import {
  ActivityIndicator,
  Linking,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { type AppBinary, getAppBuilds } from '@/api/coder';
import { PressableScale } from '@/components/ui';
import { hasPaidPlan } from '@/containers/AppCart/use-cart-totals';
import { getUserSubscription, useAuth } from '@/hooks/useAuth';
import { appTheme } from '@/lib/theme';
import { toast } from '@/lib/toast';

type Format = 'apk' | 'aab';
type Start = () => Promise<'ok' | 'upgrade' | 'error'>;

const IN_PROGRESS = new Set([
  'QUEUED',
  'PREPARING',
  'INSTALLING_DEPS',
  'BUILDING',
  'DEPLOYING',
]);

const ORANGE = appTheme.light.accent;

/** The APK/AAB built from the code as it stands; re-read when a build ends. */
function useCurrentBinary(tenantId: string, status: string | null) {
  const [bin, setBin] = React.useState<AppBinary | null>(null);
  React.useEffect(() => {
    if (status && status !== 'COMPLETED') return;
    let live = true;
    getAppBuilds(tenantId)
      .then((r) => live && setBin(r.current_apk ?? null))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [tenantId, status]);
  return bin;
}

function useBuildPress(p: {
  paid: boolean;
  busy: boolean;
  bin: AppBinary | null;
  start: Start;
}) {
  const router = useRouter();
  const toPlans = React.useCallback(() => {
    toast.info('Building an APK or AAB needs a paid plan.');
    router.push('/(tabs)/pricing' as never);
  }, [router]);
  return async (f: Format) => {
    if (!p.paid) return toPlans();
    if (p.busy) return;
    const url = f === 'apk' ? p.bin?.url : p.bin?.aab_url;
    if (url) {
      Linking.openURL(url);
      return;
    }
    const r = await p.start();
    if (r === 'upgrade') toPlans();
    else if (r === 'error') toast.error('Could not start the build.');
    else toast.info('Building your APK and AAB — we’ll email you the links.');
  };
}

/**
 * A mobile app's installables in the preview header: APK and AAB (one build
 * makes both). Paid-plan features — the server answers 402 for free users
 * too — so a free user sees them locked and a tap opens the plans. Once
 * built from the current code, each one downloads its file.
 */
export function AppBuildButtons({
  tenantId,
  status,
  deploying,
  start,
}: {
  tenantId: string;
  status: string | null;
  deploying: boolean;
  start: Start;
}) {
  const paid = hasPaidPlan(getUserSubscription(useAuth.use.user()));
  const busy = deploying || (status ? IN_PROGRESS.has(status) : false);
  const bin = useCurrentBinary(tenantId, busy ? 'BUILDING' : status);
  const press = useBuildPress({ paid, busy, bin, start });

  return (
    <View style={st.row}>
      {(['apk', 'aab'] as const).map((f) => {
        const ready = !!(f === 'apk' ? bin?.url : bin?.aab_url);
        const icon = !paid
          ? 'lock-closed'
          : ready
            ? 'download-outline'
            : 'logo-android';
        return (
          <PressableScale
            key={f}
            onPress={() => press(f)}
            accessibilityLabel={
              paid ? `Build ${f.toUpperCase()}` : `${f} — needs a paid plan`
            }
            style={[
              st.btn,
              paid ? { backgroundColor: ORANGE } : st.locked,
              busy && { opacity: 0.75 },
            ]}
          >
            {paid && busy ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Ionicons
                name={icon}
                size={13}
                color={paid ? '#FFFFFF' : '#6B6B70'}
              />
            )}
            <Text style={[st.label, { color: paid ? '#FFFFFF' : '#3A3A3F' }]}>
              {f.toUpperCase()}
            </Text>
          </PressableScale>
        );
      })}
    </View>
  );
}

const st = StyleSheet.create({
  row: { flexDirection: 'row', gap: 6 },
  btn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 32,
    paddingHorizontal: 11,
    borderRadius: 16,
  },
  locked: {
    backgroundColor: '#EFEFEC',
    borderWidth: 1,
    borderColor: '#D9D9D4',
  },
  label: { fontSize: 12, fontWeight: '700' },
});
