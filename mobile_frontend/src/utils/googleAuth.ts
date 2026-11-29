import { Platform } from 'react-native';

export interface InAppBrowserInfo {
  isInApp: boolean;
  appName: string | null;
}

/**
 * Detects embedded in-app browsers (WhatsApp, Instagram, Facebook, Line, Snapchat, Telegram,
 * and generic Android/iOS WebViews) where Google Identity Services popups/iframes are blocked or restricted.
 */
export function detectInAppBrowser(userAgent?: string): InAppBrowserInfo {
  const ua =
    typeof userAgent === 'string'
      ? userAgent
      : typeof navigator !== 'undefined' && navigator.userAgent
      ? navigator.userAgent
      : '';

  if (!ua) return { isInApp: false, appName: null };

  const checks: { pattern: RegExp; name: string }[] = [
    { pattern: /WhatsApp/i, name: 'WhatsApp' },
    { pattern: /Instagram/i, name: 'Instagram' },
    { pattern: /FBAN|FBAV|FB_IAB|FBIOS|Facebook/i, name: 'Facebook' },
    { pattern: /\bLine\//i, name: 'LINE' },
    { pattern: /Snapchat/i, name: 'Snapchat' },
    { pattern: /Telegram/i, name: 'Telegram' },
    { pattern: /; wv\)/i, name: 'In-App WebView' },
    { pattern: /\bWebView\b/i, name: 'In-App WebView' }
  ];

  for (const c of checks) {
    if (c.pattern.test(ua)) {
      return { isInApp: true, appName: c.name };
    }
  }

  // iOS WKWebView heuristic: AppleWebKit without Safari or standard iOS browsers
  if (/iPhone|iPad|iPod/i.test(ua) && /AppleWebKit/i.test(ua) && !/Safari/i.test(ua) && !/CriOS|FxiOS|EdgiOS/i.test(ua)) {
    return { isInApp: true, appName: 'In-App Browser' };
  }

  return { isInApp: false, appName: null };
}

export function getGoogleWebClientId(): string {
  return (process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID || '').trim();
}

export function isGoogleAuthAvailableOnPlatform(): boolean {
  if (Platform.OS === 'web') {
    return Boolean(getGoogleWebClientId());
  }
  const nativeId =
    Platform.OS === 'ios'
      ? process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID
      : process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID;
  return Boolean(nativeId && nativeId.trim());
}

export function generateGoogleNonce(): string {
  if (typeof window !== 'undefined' && window.crypto && typeof window.crypto.getRandomValues === 'function') {
    const arr = new Uint8Array(16);
    window.crypto.getRandomValues(arr);
    return Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('');
  }
  return `${Date.now().toString(16)}${Math.random().toString(16).slice(2, 14)}`;
}

let gsiScriptPromise: Promise<void> | null = null;
let gsiInitializedKey: string | null = null;
let activeCredentialCallback: ((credential: string) => void) | null = null;
let activeErrorCallback: ((friendlyMessage: string) => void) | null = null;

export function loadGoogleGsiScript(): Promise<void> {
  if (Platform.OS !== 'web' || typeof document === 'undefined') {
    return Promise.reject(new Error('Google Identity Services is only available on web.'));
  }
  const win = window as any;
  if (win.google?.accounts?.id) {
    return Promise.resolve();
  }
  if (gsiScriptPromise) return gsiScriptPromise;

  gsiScriptPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector('script[src="https://accounts.google.com/gsi/client"]');
    if (existing) {
      existing.addEventListener('load', () => resolve());
      existing.addEventListener('error', () => {
        gsiScriptPromise = null;
        reject(new Error('Google Sign-In script was blocked or failed to load. Please use Email OTP instead.'));
      });
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => {
      gsiScriptPromise = null;
      reject(new Error('Google Sign-In could not load (possibly blocked by browser or network). Please use Email OTP instead.'));
    };
    document.head.appendChild(script);
  });

  return gsiScriptPromise;
}

export async function renderGoogleSignInButton(
  container: HTMLElement | null,
  options: {
    nonce: string;
    text?: 'signin_with' | 'signup_with' | 'continue_with';
    onCredential: (credential: string) => void;
    onError: (friendlyMessage: string) => void;
  }
): Promise<void> {
  const clientId = getGoogleWebClientId();
  if (!clientId) {
    options.onError('Google Sign-In is not configured. Please verify with Email OTP.');
    return;
  }
  if (!container) return;

  try {
    await loadGoogleGsiScript();
    const gsi = (window as any).google?.accounts?.id;
    if (!gsi) {
      options.onError('Google Sign-In is unavailable in this browser. Please use Email OTP.');
      return;
    }

    activeCredentialCallback = options.onCredential;
    activeErrorCallback = options.onError;

    const initKey = `${clientId}:${options.nonce}`;
    if (gsiInitializedKey !== initKey) {
      gsi.initialize({
        client_id: clientId,
        nonce: options.nonce,
        ux_mode: 'popup',
        cancel_on_tap_outside: true,
        callback: (response: { credential?: string; select_by?: string }) => {
          if (response && response.credential) {
            activeCredentialCallback?.(response.credential);
          } else {
            activeErrorCallback?.('Google Sign-In was cancelled or blocked. You can retry or use Email OTP.');
          }
        },
        error_callback: (err: any) => {
          const type = err?.type || '';
          if (type === 'popup_closed') {
            activeErrorCallback?.('Google Sign-In popup was closed before completing. Please try again or use Email OTP.');
          } else if (type === 'popup_failed_to_open') {
            activeErrorCallback?.('Google Sign-In popup was blocked by your browser. Allow popups or use Email OTP.');
          } else {
            activeErrorCallback?.('Google Sign-In is unavailable (may be restricted by Google Workspace admin). Please use Email OTP.');
          }
        }
      });
      gsiInitializedKey = initKey;
    }

    container.innerHTML = '';
    gsi.renderButton(container, {
      type: 'standard',
      theme: 'outline',
      size: 'large',
      text: options.text || 'continue_with',
      shape: 'rectangular',
      width: Math.min(380, Math.max(280, container.clientWidth || 340))
    });
  } catch (err: any) {
    options.onError(err?.message || 'Google Sign-In failed to initialize. Please use Email OTP.');
  }
}

