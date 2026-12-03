import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type Auth,
  type User,
} from 'firebase/auth';
import firebaseConfig from '../firebase-applet-config.json';

export const SCOPES = ['https://www.googleapis.com/auth/drive.file'] as const;

export interface DriveAuthUser {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string;
}

export interface DriveAuthState {
  ready: boolean;
  needsAuth: boolean;
  user: DriveAuthUser | null;
  hasToken: boolean;
}

type AuthListener = (state: DriveAuthState) => void;

const app: FirebaseApp = getApps().length ? getApp() : initializeApp(firebaseConfig);
const auth: Auth = getAuth(app);

const provider = new GoogleAuthProvider();
SCOPES.forEach((scope) => provider.addScope(scope));
provider.setCustomParameters({ prompt: 'select_account' });

// Strictly in-memory token cache (never stored in localStorage or sessionStorage).
let isSigningIn = false;
let cachedAccessToken: string | null = null;
let currentFirebaseUser: User | null = null;
let authReady = false;
let initialized = false;
const listeners = new Set<AuthListener>();

function toPublicUser(user: User | null): DriveAuthUser | null {
  if (!user) return null;
  return {
    uid: user.uid,
    email: user.email || '',
    displayName: user.displayName || user.email || 'Tài khoản Google',
    photoURL: user.photoURL || '',
  };
}

function currentState(): DriveAuthState {
  const hasToken = !!cachedAccessToken;
  return {
    ready: authReady,
    needsAuth: !currentFirebaseUser || !hasToken,
    user: toPublicUser(currentFirebaseUser),
    hasToken,
  };
}

function notifyListeners(): void {
  const snapshot = currentState();
  listeners.forEach((listener) => {
    try {
      listener(snapshot);
    } catch {
      // Ignore listener errors to avoid breaking auth state sync.
    }
  });
}

export function initAuth(
  onAuthSuccess?: (user: DriveAuthUser, token: string) => void,
  onAuthFailure?: (user: DriveAuthUser | null) => void,
): () => void {
  if (!initialized) {
    initialized = true;
    onAuthStateChanged(auth, (user) => {
      authReady = true;
      currentFirebaseUser = user;
      if (user) {
        if (cachedAccessToken) {
          notifyListeners();
          if (onAuthSuccess) onAuthSuccess(toPublicUser(user)!, cachedAccessToken);
        } else if (!isSigningIn) {
          cachedAccessToken = null;
          notifyListeners();
          if (onAuthFailure) onAuthFailure(toPublicUser(user));
        }
      } else {
        cachedAccessToken = null;
        notifyListeners();
        if (onAuthFailure) onAuthFailure(null);
      }
    });
  } else if (authReady) {
    if (currentFirebaseUser && cachedAccessToken) {
      if (onAuthSuccess) onAuthSuccess(toPublicUser(currentFirebaseUser)!, cachedAccessToken);
    } else if (onAuthFailure) {
      onAuthFailure(toPublicUser(currentFirebaseUser));
    }
  }

  const listener: AuthListener = (state) => {
    if (state.user && cachedAccessToken) {
      if (onAuthSuccess) onAuthSuccess(state.user, cachedAccessToken);
    } else if (state.ready && !isSigningIn) {
      if (onAuthFailure) onAuthFailure(state.user);
    }
  };
  listeners.add(listener);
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

export async function googleSignIn(): Promise<{ user: DriveAuthUser; accessToken: string }> {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Không nhận được quyền truy cập Google Drive từ Google.');
    }
    cachedAccessToken = credential.accessToken;
    currentFirebaseUser = result.user;
    authReady = true;
    notifyListeners();
    return {
      user: toPublicUser(result.user)!,
      accessToken: cachedAccessToken,
    };
  } finally {
    isSigningIn = false;
  }
}

export async function getAccessToken(): Promise<string | null> {
  return cachedAccessToken;
}

export function invalidateAccessToken(): void {
  cachedAccessToken = null;
  notifyListeners();
}

export function getAuthState(): DriveAuthState {
  return currentState();
}

export async function logout(): Promise<void> {
  cachedAccessToken = null;
  currentFirebaseUser = null;
  await signOut(auth);
  notifyListeners();
}

declare global {
  interface Window {
    TTGDriveAuth?: {
      SCOPES: readonly string[];
      initAuth: typeof initAuth;
      subscribeAuth: typeof subscribeAuth;
      googleSignIn: typeof googleSignIn;
      getAccessToken: typeof getAccessToken;
      invalidateAccessToken: typeof invalidateAccessToken;
      getAuthState: typeof getAuthState;
      logout: typeof logout;
    };
  }
}

if (typeof window !== 'undefined') {
  window.TTGDriveAuth = {
    SCOPES,
    initAuth,
    subscribeAuth,
    googleSignIn,
    getAccessToken,
    invalidateAccessToken,
    getAuthState,
    logout,
  };
}
