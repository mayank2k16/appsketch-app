/**
 * Single source of truth for everything auth-related: session state/storage,
 * the email/phone OTP flow, and Google Sign-In. Deliberately kept as one file
 * rather than split across lib/hooks/components — this used to be scattered
 * across `src/lib/auth/*` (store + storage) and
 * `src/components/auth/use-continue-auth-flow.ts` (OTP steps), plus an
 * orphaned duplicate that used to live at this exact path. Consolidated here.
 */
import { Env } from '@env';
import * as AppleAuthentication from 'expo-apple-authentication';
import * as AuthSession from 'expo-auth-session';
import {
  GoogleSignin,
  isErrorWithCode,
  isSuccessResponse,
  statusCodes,
} from '@react-native-google-signin/google-signin';
import * as WebBrowser from 'expo-web-browser';
import * as React from 'react';
import { Animated, Easing, Platform } from 'react-native';
import { create } from 'zustand';

import {
  continueApple,
  continueAuth,
  continueGoogle,
  verifyOtp,
} from '@/api/auth';
import type {
  AuthNextStep,
  AuthUser,
  ContinueAuthResponse,
  UserSubscription,
  VerifyOtpResponse,
} from '@/api/auth/types';
import { getFCMToken } from '@/lib/notifications';
import { getItem, removeItem, setItem } from '@/lib/storage';
import { toast } from '@/lib/toast';
import { createSelectors } from '@/lib/utils';

WebBrowser.maybeCompleteAuthSession();

// ─────────────────────────────────────────────────────────────────────────────
//  Token/user storage (MMKV)
// ─────────────────────────────────────────────────────────────────────────────
const TOKEN_KEY = 'token';
const USER_KEY = 'user';
const GUEST_KEY = 'guest_mode';

export type TokenType = {
  access: string;
  refresh: string;
};

const getToken = () => getItem<TokenType>(TOKEN_KEY);
const removeToken = () => removeItem(TOKEN_KEY);
const setToken = (value: TokenType) => setItem<TokenType>(TOKEN_KEY, value);

const getUser = () => getItem<AuthUser>(USER_KEY);
const removeUser = () => removeItem(USER_KEY);
const setUser = (value: AuthUser) => setItem<AuthUser>(USER_KEY, value);

// ─────────────────────────────────────────────────────────────────────────────
//  Session state (zustand)
// ─────────────────────────────────────────────────────────────────────────────
interface AuthState {
  token: TokenType | null;
  user: AuthUser | null;
  status: 'idle' | 'signOut' | 'signIn' | 'guest';
  signIn: (data: TokenType, user?: AuthUser) => void;
  signOut: () => void;
  signInAsGuest: () => void;
  hydrate: () => void;
  updateSubscription: (subscription: UserSubscription) => void;
  updateUserFields: (fields: Partial<AuthUser>) => void;
}

const _useAuth = create<AuthState>((set, get) => ({
  status: 'idle',
  token: null,
  user: null,

  signIn: (token, user) => {
    setToken(token);
    if (user) setUser(user);
    else removeUser();
    // Clear guest flag if they were browsing as guest
    removeItem(GUEST_KEY);
    set({ status: 'signIn', token, user: user ?? null });
  },

  signOut: () => {
    removeToken();
    removeUser();
    removeItem(GUEST_KEY);
    set({ status: 'signOut', token: null, user: null });
  },

  signInAsGuest: () => {
    setItem(GUEST_KEY, true);
    set({ status: 'guest', token: null, user: null });
  },

  hydrate: () => {
    try {
      const userToken = getToken();
      if (userToken !== null) {
        get().signIn(userToken, getUser() ?? undefined);
      } else {
        // Restore guest session if they were in guest mode before
        const wasGuest = getItem<boolean>(GUEST_KEY);
        if (wasGuest) {
          set({ status: 'guest', token: null, user: null });
        } else {
          get().signOut();
        }
      }
    } catch (e) {
      console.error(e);
    }
  },

  // Patches `user.subscription` after a successful subscription payment —
  // same effect as the web reference writing it into the localStorage
  // `user` object, but through the store so every screen reading
  // `useAuth.use.user()` picks it up immediately.
  updateSubscription: (subscription) => {
    const current = get().user;
    if (!current) return;
    const updated: AuthUser = { ...current, subscription };
    setUser(updated);
    set({ user: updated });
  },

  // Patches arbitrary top-level fields on `user` — used after a successful
  // self-profile save so name/email/phone update everywhere instantly,
  // same optimistic pattern as `updateSubscription`.
  updateUserFields: (fields) => {
    const current = get().user;
    if (!current) return;
    const updated: AuthUser = { ...current, ...fields };
    setUser(updated);
    set({ user: updated });
  },
}));

export const useAuth = createSelectors(_useAuth);

export const signOut = () => _useAuth.getState().signOut();
export const signIn = (token: TokenType, user?: AuthUser) =>
  _useAuth.getState().signIn(token, user);
export const signInAsGuest = () => _useAuth.getState().signInAsGuest();
export const hydrateAuth = () => _useAuth.getState().hydrate();
export const updateSubscription = (subscription: UserSubscription) =>
  _useAuth.getState().updateSubscription(subscription);
export const updateUserFields = (fields: Partial<AuthUser>) =>
  _useAuth.getState().updateUserFields(fields);

/** Reads `user.subscription` — see `UserSubscription` in `@/api/auth/types` for the field-name caveat. */
export const getUserSubscription = (
  user: AuthUser | null
): UserSubscription | null =>
  (user?.subscription as UserSubscription | undefined) ?? null;

/** True when the user is browsing without an account */
export const isGuest = () => _useAuth.getState().status === 'guest';

function signInAfterVerify(response: VerifyOtpResponse): void {
  const pendingItems =
    getItem<{ id: number; quantity: number }[]>('pending_cart_sync') ?? [];

  signIn(
    {
      access: response.token.access,
      refresh: response.token.refresh,
    },
    response.user
  );

  void removeItem('pending_cart_sync');

  if (pendingItems.length) {
    const { useCart } = require('@/lib/store/cart-store');
    void useCart.getState().syncPendingCartItems(pendingItems);
  }
}

// ─────────────────────────────────────────────────────────────────────────────
//  Email/phone OTP flow
// ─────────────────────────────────────────────────────────────────────────────
export type Step = 'landing' | 'contact' | 'name' | 'otp';

// OTP length isn't fixed by the backend, so the input is a plain free-length
// field rather than a fixed set of digit boxes — only a loose sanity minimum
// is enforced here.
const OTP_MIN_LENGTH = 4;
const RESEND_COOLDOWN_SECONDS = 30;
// Matches the web reference (Vite/src/Containers/Login/LoginForm) — Indian mobile numbers.
const INDIAN_PHONE_REGEX = /^(?:\+91|91|0)?[6-9]\d{9}$/;

export const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
export const isValidIndianPhone = (v: string) =>
  INDIAN_PHONE_REGEX.test(v.trim());

type AuthFlowState = {
  nextStep: AuthNextStep | null;
  otpSentVia?: string;
  email?: string;
  phone?: string;
  sessionId?: string;
};

function showErrorFlash(err: unknown, fallback: string) {
  let msg: string | null = null;
  if (err && typeof err === 'object' && 'response' in err) {
    const res = (err as any).response?.data;
    if (typeof res === 'object' && res !== null && 'detail' in res) {
      const d = res.detail;
      msg = Array.isArray(d) ? d.map(String).join(' ') : String(d);
    }
  }
  toast.error(msg || fallback);
}

/**
 * Shared state machine for the contact -> (name) -> otp -> verify flow, used
 * by both the full-page login screen and the AuthSheet modal so the two
 * can't drift out of sync (e.g. one having session_id handling and the other not).
 */
export function useContinueAuthFlow(initialStep: Step, onVerified: () => void) {
  const [step, setStep] = React.useState<Step>(initialStep);
  const [loading, setLoading] = React.useState(false);
  const [resendLoading, setResendLoading] = React.useState(false);
  const [resendCooldown, setResendCooldown] = React.useState(0);
  const [authState, setAuthState] = React.useState<AuthFlowState | null>(null);

  const [contact, setContact] = React.useState('');
  const [name, setName] = React.useState('');
  const [otp, setOtp] = React.useState('');

  const stepAnim = React.useRef(new Animated.Value(1)).current;

  React.useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setInterval(() => {
      setResendCooldown((s) => Math.max(0, s - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendCooldown]);

  function transitionStep(newStep: Step) {
    Animated.timing(stepAnim, {
      toValue: 0,
      duration: 120,
      easing: Easing.out(Easing.ease),
      useNativeDriver: true,
    }).start(() => {
      setStep(newStep);
      Animated.spring(stepAnim, {
        toValue: 1,
        tension: 70,
        friction: 12,
        useNativeDriver: true,
      }).start();
    });
  }

  function reset() {
    setStep(initialStep);
    setAuthState(null);
    setContact('');
    setName('');
    setOtp('');
    setResendCooldown(0);
  }

  async function handleContinueContact() {
    const c = contact.trim();
    if (!c) {
      toast.error('Enter your email or phone number');
      return;
    }

    let payload: { email: string } | { phone: string };
    if (isEmail(c)) {
      payload = { email: c };
    } else {
      if (!isValidIndianPhone(c)) {
        toast.error('Enter a valid phone number');
        return;
      }
      payload = { phone: c };
    }

    setLoading(true);
    try {
      const res: ContinueAuthResponse = await continueAuth(payload);
      setAuthState({
        nextStep: res.next_step,
        otpSentVia: res.otp_sent_via,
        sessionId: res.session_id,
        ...payload,
      });
      if (res.next_step === 'ASK_NAME') {
        transitionStep('name');
      } else if (res.next_step === 'VERIFY_OTP') {
        transitionStep('otp');
        setResendCooldown(RESEND_COOLDOWN_SECONDS);
        toast.success(
          `Code sent to your ${'email' in payload ? 'email' : 'phone'}.`
        );
      }
    } catch (err) {
      showErrorFlash(err, 'Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  async function handleSubmitName() {
    const n = name.trim();
    if (!n) {
      toast.error('Please enter your name');
      return;
    }
    if (!authState) return;
    setLoading(true);
    try {
      const payload = authState.email
        ? { email: authState.email, name: n }
        : { phone: authState.phone, name: n };
      const res: ContinueAuthResponse = await continueAuth(payload);
      setAuthState((prev) =>
        prev
          ? {
              ...prev,
              nextStep: res.next_step,
              otpSentVia: res.otp_sent_via,
              sessionId: res.session_id,
            }
          : null
      );
      transitionStep('otp');
      setResendCooldown(RESEND_COOLDOWN_SECONDS);
      toast.success(
        `Code sent to your ${authState.email ? 'email' : 'phone'}.`
      );
    } catch (err) {
      showErrorFlash(err, 'Registration failed. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyOtp(directOtp?: string) {
    const o = (directOtp ?? otp).replace(/\s/g, '');
    if (o.length < OTP_MIN_LENGTH) {
      toast.error('Enter the code sent to you');
      return;
    }
    if (!authState?.email && !authState?.phone) {
      toast.error('Session expired. Please start again.');
      reset();
      return;
    }
    setLoading(true);
    try {
      // Best-effort — a missing token (simulator, permission denied, etc.)
      // shouldn't block sign-in; the staff member just won't get push alerts.
      const device_id = (await getFCMToken().catch(() => null)) ?? undefined;
      const payload = authState.email
        ? { otp: o, email: authState.email, device_id }
        : {
            otp: o,
            phone: authState.phone,
            session_id: authState.sessionId,
            device_id,
          };
      const data = await verifyOtp(payload);
      signInAfterVerify(data);
      const saved = authState.phone || authState.email || '';
      if (saved) void setItem('user_contact', saved);
      toast.success('Welcome to AppSketch! 👋');
      onVerified();
    } catch (err) {
      showErrorFlash(err, 'Invalid code. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  async function handleResendOtp() {
    if (!authState?.email && !authState?.phone) return;
    if (resendCooldown > 0) return;
    setResendLoading(true);
    try {
      const payload = authState.email
        ? { email: authState.email }
        : { phone: authState.phone };
      const res: ContinueAuthResponse = await continueAuth(payload);
      setAuthState((prev) =>
        prev ? { ...prev, sessionId: res.session_id } : prev
      );
      setResendCooldown(RESEND_COOLDOWN_SECONDS);
      toast.success(
        `New code sent to your ${authState.email ? 'email' : 'phone'}.`
      );
    } catch (err) {
      showErrorFlash(err, 'Could not resend. Please try again.');
    } finally {
      setResendLoading(false);
    }
  }

  return {
    step,
    setStep,
    transitionStep,
    stepAnim,
    reset,
    loading,
    resendLoading,
    resendCooldown,
    contact,
    setContact,
    name,
    setName,
    otp,
    setOtp,
    authState,
    handleContinueContact,
    handleSubmitName,
    handleVerifyOtp,
    handleResendOtp,
  };
}

const GOOGLE_AUTHORIZATION_ENDPOINT =
  'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_TOKEN_ENDPOINT = 'https://oauth2.googleapis.com/token';

/** iOS uses its own iOS-type OAuth client: Google only accepts the reversed
 *  client ID as the redirect for it, and only the code flow with PKCE (no
 *  secret). Web clients reject app-scheme redirects outright (Error 400
 *  invalid_request), so the Web client stays for platforms without one. */
function googleClientConfig() {
  const iosId = Env.GOOGLE_IOS_CLIENT_ID;
  if (Platform.OS === 'ios' && iosId) {
    const reversed = `com.googleusercontent.apps.${iosId.replace('.apps.googleusercontent.com', '')}`;
    return {
      clientId: iosId,
      redirectUri: `${reversed}:/oauthredirect`,
      codeFlow: true,
    };
  }
  return {
    clientId: Env.GOOGLE_OAUTH_CLIENT_ID,
    redirectUri: AuthSession.makeRedirectUri(),
    codeFlow: false,
  };
}

/** Android signs in with Google's native account picker. Google blocks the
 *  browser flow for Android apps (app-scheme redirects on a Web client, and
 *  custom schemes on new Android clients). The native SDK matches this app by
 *  package name + signing SHA-1 against the Android OAuth clients in the same
 *  Google Cloud project as the Web client (appsketch-ai-auth). Play installs
 *  are signed with Play's app-signing key, so that SHA-1 needs a client too.
 *  The backend takes the access token, as on iOS. */
let googleConfigured = false;
async function signInWithGoogleAndroid(
  setLoading: (v: boolean) => void,
  onSuccess: () => void
) {
  setLoading(true);
  try {
    if (!googleConfigured) {
      GoogleSignin.configure({
        webClientId: Env.GOOGLE_OAUTH_CLIENT_ID,
        scopes: ['openid', 'email', 'profile'],
      });
      googleConfigured = true;
    }
    await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    // Always show the account picker rather than reusing the last account.
    await GoogleSignin.signOut().catch(() => undefined);
    const res = await GoogleSignin.signIn();
    if (!isSuccessResponse(res)) return; // closed the picker
    const { accessToken } = await GoogleSignin.getTokens();
    if (!accessToken) throw new Error('no Google access token');
    const data = await continueGoogle({ token: accessToken });
    signInAfterVerify(data);
    toast.success('Welcome to AppSketch! 👋');
    onSuccess();
  } catch (e) {
    if (isErrorWithCode(e)) {
      if (
        e.code === statusCodes.SIGN_IN_CANCELLED ||
        e.code === statusCodes.IN_PROGRESS
      )
        return;
      if (e.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
        toast.error('Google Play services is needed for Google sign-in.');
        return;
      }
    }
    if (__DEV__) console.warn('[google-signin]', e);
    toast.error('Google sign-in failed. Please try again.');
  } finally {
    setLoading(false);
  }
}

export function useGoogleSignIn(onSuccess: () => void) {
  const [loading, setLoading] = React.useState(false);
  const cfg = React.useMemo(googleClientConfig, []);
  const isConfigured = Boolean(cfg.clientId);

  const [request, response, promptAsync] = AuthSession.useAuthRequest(
    {
      clientId: cfg.clientId || 'unconfigured',
      scopes: ['openid', 'email', 'profile'],
      responseType: cfg.codeFlow
        ? AuthSession.ResponseType.Code
        : AuthSession.ResponseType.Token,
      usePKCE: cfg.codeFlow,
      redirectUri: cfg.redirectUri,
    },
    { authorizationEndpoint: GOOGLE_AUTHORIZATION_ENDPOINT }
  );

  React.useEffect(() => {
    if (response?.type !== 'success') return;

    (async () => {
      setLoading(true);
      try {
        let accessToken = response.params?.access_token;
        const code = response.params?.code;
        if (!accessToken && code && request?.codeVerifier) {
          const tokens = await AuthSession.exchangeCodeAsync(
            {
              clientId: cfg.clientId,
              code,
              redirectUri: cfg.redirectUri,
              extraParams: { code_verifier: request.codeVerifier },
            },
            { tokenEndpoint: GOOGLE_TOKEN_ENDPOINT }
          );
          accessToken = tokens.accessToken;
        }
        if (!accessToken) throw new Error('no Google access token');
        const data = await continueGoogle({ token: accessToken });
        signInAfterVerify(data);
        toast.success('Welcome to AppSketch! 👋');
        onSuccess();
      } catch {
        toast.error('Google sign-in failed. Please try again.');
      } finally {
        setLoading(false);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [response]);

  const signInWithGoogle = React.useCallback(() => {
    if (!isConfigured) {
      toast.error('Google Sign-In is not configured yet.');
      return;
    }
    if (Platform.OS === 'android') {
      void signInWithGoogleAndroid(setLoading, onSuccess);
      return;
    }
    void promptAsync();
  }, [isConfigured, promptAsync, onSuccess]);

  return { signInWithGoogle, loading, isConfigured, ready: Boolean(request) };
}

// ─────────────────────────────────────────────────────────────────────────────
//  Sign in with Apple (iOS only — App Store guideline 4.8)
// ─────────────────────────────────────────────────────────────────────────────
/** True once we know the device can show the system Apple button (iOS 13+,
 *  not on Android/web). Starts false so the button never flashes in. */
export function useAppleSignInAvailable(): boolean {
  const [available, setAvailable] = React.useState(false);
  React.useEffect(() => {
    if (Platform.OS !== 'ios') return;
    let alive = true;
    AppleAuthentication.isAvailableAsync()
      .then((ok) => alive && setAvailable(ok))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
  return available;
}

function isAppleCancel(err: unknown): boolean {
  return (err as { code?: string } | null)?.code === 'ERR_REQUEST_CANCELED';
}

/** Native Apple sheet → identity token → our backend → same session handling
 *  as Google. Apple shares the name/email only on the first authorization,
 *  so they are sent when present and null otherwise. */
export function useAppleSignIn(onSuccess: () => void) {
  const [loading, setLoading] = React.useState(false);

  const signInWithApple = React.useCallback(async () => {
    let credential: AppleAuthentication.AppleAuthenticationCredential;
    try {
      credential = await AppleAuthentication.signInAsync({
        requestedScopes: [
          AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
          AppleAuthentication.AppleAuthenticationScope.EMAIL,
        ],
      });
    } catch (err) {
      if (!isAppleCancel(err))
        toast.error('Apple sign-in failed. Please try again.');
      return;
    }
    if (!credential.identityToken) {
      toast.error('Apple sign-in failed. Please try again.');
      return;
    }
    const name = credential.fullName;
    const hasName = Boolean(name?.givenName || name?.familyName);
    setLoading(true);
    try {
      const data = await continueApple({
        identity_token: credential.identityToken,
        full_name: hasName
          ? {
              given_name: name?.givenName ?? null,
              family_name: name?.familyName ?? null,
            }
          : null,
        email: credential.email ?? null,
      });
      signInAfterVerify(data);
      toast.success('Welcome to AppSketch! 👋');
      onSuccess();
    } catch {
      toast.error('Apple sign-in failed. Please try again.');
    } finally {
      setLoading(false);
    }
  }, [onSuccess]);

  return { signInWithApple, loading };
}
