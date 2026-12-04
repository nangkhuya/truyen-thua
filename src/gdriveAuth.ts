export const SCOPES = ['https://www.googleapis.com/auth/drive.file'] as const;

export const TOKEN_REFRESH_MARGIN_MS = 60_000;

export type DriveErrorCode =
  | ''
  | 'not_connected'
  | 'reauth_required'
  | 'not_configured'
  | 'temporary'
  | 'unsupported_env'
  | 'server_unavailable';

export interface DriveEnvironmentInfo {
  isInAppBrowser: boolean;
  inAppBrowserName: string;
  isStandaloneIos: boolean;
  isFileOrShare: boolean;
  supportsAuthRedirect: boolean;
}

export interface DriveAuthState {
  ready: boolean;
  serverAvailable: boolean;
  configured: boolean;
  connected: boolean;
  needsAuth: boolean;
  needsReauth: boolean;
  hasToken: boolean;
  lastErrorCode: DriveErrorCode;
  env: DriveEnvironmentInfo;
}

type AuthListener = (state: DriveAuthState) => void;

export function detectDriveEnvironmentFromUA(
  ua: string,
  opts: {
    protocol?: string;
    hasShareData?: boolean;
    standalone?: boolean;
    displayModeStandalone?: boolean;
  } = {},
): DriveEnvironmentInfo {
  const agent = String(ua || '');
  let inAppBrowserName = '';
  if (/Zalo/i.test(agent)) {
    inAppBrowserName = 'Zalo';
  } else if (/Messenger|FB_IAB.*MESSENGER/i.test(agent)) {
    inAppBrowserName = 'Messenger';
  } else if (/FBAN|FBAV|FB_IAB/i.test(agent)) {
    inAppBrowserName = 'Facebook';
  } else if (/Instagram/i.test(agent)) {
    inAppBrowserName = 'Instagram';
  } else if (/BytedanceWebview|TikTok|musical_ly/i.test(agent)) {
    inAppBrowserName = 'TikTok';
  } else if (/Line\//i.test(agent)) {
    inAppBrowserName = 'LINE';
  } else if (/MicroMessenger|WeChat/i.test(agent)) {
    inAppBrowserName = 'WeChat';
  } else if (/; wv\)/i.test(agent)) {
    inAppBrowserName = 'Trình duyệt trong ứng dụng';
  }

  const isInAppBrowser = !!inAppBrowserName;
  const isIos = /iPhone|iPad|iPod/i.test(agent);
  const isStandaloneIos = isIos && !!(opts.standalone || opts.displayModeStandalone);
  const isFileOrShare = opts.protocol === 'file:' || !!opts.hasShareData;

  return {
    isInAppBrowser,
    inAppBrowserName,
    isStandaloneIos,
    isFileOrShare,
    supportsAuthRedirect: !isInAppBrowser && !isFileOrShare,
  };
}

export function detectDriveEnvironment(): DriveEnvironmentInfo {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return detectDriveEnvironmentFromUA('');
  }
  let displayModeStandalone = false;
  try {
    displayModeStandalone = !!window.matchMedia?.('(display-mode: standalone)')?.matches;
  } catch {
    displayModeStandalone = false;
  }
  const nav = navigator as Navigator & { standalone?: boolean };
  const win = window as Window & { __TRUYENTHUA_SHARE_DATA__?: unknown };
  return detectDriveEnvironmentFromUA(navigator.userAgent || '', {
    protocol: window.location?.protocol || '',
    hasShareData: Boolean(win.__TRUYENTHUA_SHARE_DATA__),
    standalone: nav.standalone === true,
    displayModeStandalone,
  });
}

export function shouldReuseCachedToken(
  token: string | null,
  expiresAt: number,
  now = Date.now(),
  marginMs = TOKEN_REFRESH_MARGIN_MS,
): boolean {
  return Boolean(token) && Number.isFinite(expiresAt) && expiresAt > now + marginMs;
}

export function parseAuthParams(search: string): {
  drive: 'connected' | 'error' | null;
  reason: string;
  cleanSearch: string;
} {
  const params = new URLSearchParams(search || '');
  const rawDrive = params.get('drive');
  const drive = rawDrive === 'connected' || rawDrive === 'error' ? rawDrive : null;
  const reason = (params.get('reason') || '').trim();
  params.delete('drive');
  params.delete('reason');
  const rest = params.toString();
  return {
    drive,
    reason,
    cleanSearch: rest ? `?${rest}` : '',
  };
}

export function buildCleanReturnTo(pathname: string, search: string): string {
  const safePath = pathname && pathname.startsWith('/') && !pathname.startsWith('//') ? pathname : '/';
  const { cleanSearch } = parseAuthParams(search);
  return `${safePath}${cleanSearch}`;
}

export function buildDriveStartUrl(options: { returnTo?: string; loginHint?: string } = {}): string {
  const fallbackReturnTo =
    typeof window !== 'undefined'
      ? buildCleanReturnTo(window.location.pathname || '/', window.location.search || '')
      : '/';
  const returnTo = options.returnTo && options.returnTo.startsWith('/') && !options.returnTo.startsWith('//')
    ? options.returnTo
    : fallbackReturnTo;
  const params = new URLSearchParams();
  params.set('returnTo', returnTo);
  const hint = String(options.loginHint || '').trim();
  if (hint && hint.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(hint)) {
    params.set('login_hint', hint);
  }
  return `/api/drive/start?${params.toString()}`;
}

// Strictly in-memory token cache (never written to localStorage, sessionStorage, or IndexedDB).
let cachedAccessToken: string | null = null;
let cachedTokenExpiresAt = 0;
let inFlightTokenPromise: Promise<string | null> | null = null;
let inFlightStatusPromise: Promise<DriveAuthState> | null = null;

let authReady = false;
let serverAvailable = false;
let configured = false;
let connected = false;
let needsReauth = false;
let lastErrorCode: DriveErrorCode = '';
let initialized = false;
const listeners = new Set<AuthListener>();

function currentState(): DriveAuthState {
  const env = detectDriveEnvironment();
  const hasToken = shouldReuseCachedToken(cachedAccessToken, cachedTokenExpiresAt);
  return {
    ready: authReady,
    serverAvailable,
    configured,
    connected,
    needsAuth: !connected,
    needsReauth,
    hasToken,
    lastErrorCode,
    env,
  };
}

function notifyListeners(): void {
  const snapshot = currentState();
  listeners.forEach((listener) => {
    try {
      listener(snapshot);
    } catch {
      // Ignore listener errors to keep auth state subscribers isolated.
    }
  });
}

export function resetAuthStateForTest(): void {
  cachedAccessToken = null;
  cachedTokenExpiresAt = 0;
  inFlightTokenPromise = null;
  inFlightStatusPromise = null;
  authReady = false;
  serverAvailable = false;
  configured = false;
  connected = false;
  needsReauth = false;
  lastErrorCode = '';
  initialized = false;
  listeners.clear();
}

export async function checkStatus(): Promise<DriveAuthState> {
  if (inFlightStatusPromise) {
    return inFlightStatusPromise;
  }
  inFlightStatusPromise = (async () => {
    const env = detectDriveEnvironment();
    if (env.isFileOrShare) {
      authReady = true;
      serverAvailable = false;
      configured = false;
      connected = false;
      needsReauth = false;
      cachedAccessToken = null;
      cachedTokenExpiresAt = 0;
      lastErrorCode = 'server_unavailable';
      const snap = currentState();
      notifyListeners();
      return snap;
    }

    try {
      const res = await fetch('/api/drive/status', {
        method: 'GET',
        cache: 'no-store',
        credentials: 'same-origin',
      });
      const contentType = (res.headers.get('content-type') || '').toLowerCase();
      if (!res.ok || !contentType.includes('application/json')) {
        authReady = true;
        serverAvailable = false;
        configured = false;
        connected = false;
        cachedAccessToken = null;
        cachedTokenExpiresAt = 0;
        lastErrorCode = 'server_unavailable';
        const snap = currentState();
        notifyListeners();
        return snap;
      }

      const data = (await res.json()) as { configured?: unknown; connected?: unknown };
      if (typeof data?.configured !== 'boolean' || typeof data?.connected !== 'boolean') {
        authReady = true;
        serverAvailable = false;
        configured = false;
        connected = false;
        cachedAccessToken = null;
        cachedTokenExpiresAt = 0;
        lastErrorCode = 'server_unavailable';
        const snap = currentState();
        notifyListeners();
        return snap;
      }

      authReady = true;
      serverAvailable = true;
      configured = data.configured;
      connected = data.configured && data.connected;
      if (!connected) {
        cachedAccessToken = null;
        cachedTokenExpiresAt = 0;
        if (!configured) {
          lastErrorCode = 'not_configured';
          needsReauth = false;
        }
      } else {
        needsReauth = false;
        if (lastErrorCode === 'not_connected' || lastErrorCode === 'reauth_required' || lastErrorCode === 'not_configured' || lastErrorCode === 'server_unavailable') {
          lastErrorCode = '';
        }
      }
      const snap = currentState();
      notifyListeners();
      return snap;
    } catch {
      authReady = true;
      // Preserve serverAvailable if we were previously confirmed connected so temporary offline
      // mode doesn't permanently hide Google Drive UI once connectivity returns.
      if (!connected) {
        serverAvailable = false;
        configured = false;
      }
      lastErrorCode = 'temporary';
      const snap = currentState();
      notifyListeners();
      return snap;
    } finally {
      inFlightStatusPromise = null;
    }
  })();
  return inFlightStatusPromise;
}

export function initAuth(
  onAuthSuccess?: (state: DriveAuthState) => void,
  onAuthFailure?: (state: DriveAuthState) => void,
): () => void {
  const listener: AuthListener = (state) => {
    if (!state.ready) return;
    if (state.connected) {
      onAuthSuccess?.(state);
    } else {
      onAuthFailure?.(state);
    }
  };
  listeners.add(listener);

  if (!initialized) {
    initialized = true;
    void checkStatus();
  } else if (authReady) {
    listener(currentState());
  }

  return () => {
    listeners.delete(listener);
  };
}

export function subscribeAuth(listener: AuthListener): () => void {
  listeners.add(listener);
  if (authReady) {
    listener(currentState());
  }
  return () => {
    listeners.delete(listener);
  };
}

export async function getAccessToken(forceRefresh = false): Promise<string | null> {
  const env = detectDriveEnvironment();
  if (env.isFileOrShare) {
    return null;
  }
  if (!forceRefresh && shouldReuseCachedToken(cachedAccessToken, cachedTokenExpiresAt)) {
    return cachedAccessToken;
  }
  if (forceRefresh) {
    cachedAccessToken = null;
    cachedTokenExpiresAt = 0;
  }
  if (inFlightTokenPromise) {
    return inFlightTokenPromise;
  }

  inFlightTokenPromise = (async () => {
    try {
      const res = await fetch('/api/drive/token', {
        method: 'POST',
        cache: 'no-store',
        credentials: 'same-origin',
        headers: {
          'X-Truyen-Thua': '1',
        },
      });
      const contentType = (res.headers.get('content-type') || '').toLowerCase();
      if (!contentType.includes('application/json')) {
        authReady = true;
        serverAvailable = false;
        configured = false;
        connected = false;
        cachedAccessToken = null;
        cachedTokenExpiresAt = 0;
        lastErrorCode = 'server_unavailable';
        notifyListeners();
        return null;
      }

      const data = (await res.json()) as {
        access_token?: unknown;
        expires_in?: unknown;
        error?: unknown;
      };

      if (res.ok && typeof data?.access_token === 'string' && data.access_token) {
        const expiresSec = Math.max(60, Number(data.expires_in) || 3600);
        cachedAccessToken = data.access_token;
        cachedTokenExpiresAt = Date.now() + expiresSec * 1000;
        authReady = true;
        serverAvailable = true;
        configured = true;
        connected = true;
        needsReauth = false;
        lastErrorCode = '';
        notifyListeners();
        return cachedAccessToken;
      }

      authReady = true;
      serverAvailable = true;

      if (res.status === 401) {
        cachedAccessToken = null;
        cachedTokenExpiresAt = 0;
        configured = true;
        connected = false;
        const errCode = String(data?.error || 'reauth_required');
        needsReauth = errCode === 'reauth_required';
        lastErrorCode = errCode === 'not_connected' ? 'not_connected' : 'reauth_required';
        notifyListeners();
        return null;
      }

      if (res.status === 503) {
        cachedAccessToken = null;
        cachedTokenExpiresAt = 0;
        configured = false;
        connected = false;
        needsReauth = false;
        lastErrorCode = 'not_configured';
        notifyListeners();
        return null;
      }

      // Transient server or upstream error (e.g. 502): do NOT trigger reauth_required.
      lastErrorCode = 'temporary';
      notifyListeners();
      return null;
    } catch {
      lastErrorCode = 'temporary';
      notifyListeners();
      return null;
    } finally {
      inFlightTokenPromise = null;
    }
  })();

  return inFlightTokenPromise;
}

export function invalidateAccessToken(): void {
  cachedAccessToken = null;
  cachedTokenExpiresAt = 0;
  notifyListeners();
}

export function getAuthState(): DriveAuthState {
  return currentState();
}

export function getLastError(): DriveErrorCode {
  return lastErrorCode;
}

export function googleSignIn(options: {
  returnTo?: string;
  loginHint?: string;
  navigate?: (url: string) => void;
} = {}): void {
  const env = detectDriveEnvironment();
  if (env.isInAppBrowser) {
    throw new Error(
      `Trình duyệt trong ${env.inAppBrowserName} không hỗ trợ đăng nhập Google an toàn. Vui lòng mở liên kết bằng Safari hoặc Chrome.`,
    );
  }
  if (env.isFileOrShare) {
    throw new Error('Phiên bản mở từ tệp cục bộ không có máy chủ kết nối Google Drive. Hãy dùng “Tải file .json”.');
  }
  const url = buildDriveStartUrl({
    returnTo: options.returnTo,
    loginHint: options.loginHint,
  });
  if (typeof options.navigate === 'function') {
    options.navigate(url);
    return;
  }
  if (typeof window !== 'undefined' && window.location) {
    window.location.assign(url);
  }
}

export async function logout(): Promise<void> {
  cachedAccessToken = null;
  cachedTokenExpiresAt = 0;
  connected = false;
  needsReauth = false;
  lastErrorCode = '';
  try {
    await fetch('/api/drive/disconnect', {
      method: 'POST',
      cache: 'no-store',
      credentials: 'same-origin',
      headers: {
        'X-Truyen-Thua': '1',
      },
    });
  } catch {
    // Even if offline, clear local connection flags and notify listeners.
  }
  authReady = true;
  notifyListeners();
}

declare global {
  interface Window {
    TTGDriveAuth?: {
      SCOPES: readonly string[];
      initAuth: typeof initAuth;
      subscribeAuth: typeof subscribeAuth;
      checkStatus: typeof checkStatus;
      googleSignIn: typeof googleSignIn;
      getAccessToken: typeof getAccessToken;
      invalidateAccessToken: typeof invalidateAccessToken;
      getAuthState: typeof getAuthState;
      getLastError: typeof getLastError;
      logout: typeof logout;
      detectDriveEnvironment: typeof detectDriveEnvironment;
      parseAuthParams: typeof parseAuthParams;
      buildCleanReturnTo: typeof buildCleanReturnTo;
    };
  }
}

if (typeof window !== 'undefined') {
  window.TTGDriveAuth = {
    SCOPES,
    initAuth,
    subscribeAuth,
    checkStatus,
    googleSignIn,
    getAccessToken,
    invalidateAccessToken,
    getAuthState,
    getLastError,
    logout,
    detectDriveEnvironment,
    parseAuthParams,
    buildCleanReturnTo,
  };
}
