import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  getAuth,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User
} from 'firebase/auth';
import {
  doc,
  getDoc,
  getDocFromServer,
  getFirestore,
  serverTimestamp,
  setDoc,
  updateDoc
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write'
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export interface FirebaseAuthUserSnapshot {
  uid: string;
  email: string;
  displayName: string;
  emailVerified: boolean;
  providerId: 'password' | 'google.com';
}

export interface FirebaseAuthState {
  ready: boolean;
  configured: boolean;
  signedIn: boolean;
  user: FirebaseAuthUserSnapshot | null;
  lastResetEmail: string;
  lastResetSentAt: number;
}

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const current = auth.currentUser;
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: current?.uid,
      email: current?.email,
      emailVerified: current?.emailVerified,
      isAnonymous: current?.isAnonymous,
      tenantId: current?.tenantId,
      providerInfo:
        current?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email
        })) || []
    },
    operationType,
    path
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

export function normalizeEmailInput(raw: string): string {
  return String(raw || '').trim().toLowerCase().slice(0, 254);
}

export function isValidEmailAddress(email: string): boolean {
  const clean = normalizeEmailInput(email);
  return clean.length >= 3 && clean.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean);
}

export function mapFirebaseAuthErrorMessage(err: unknown): {
  code: string;
  message: string;
  needsProviderConsoleSetup?: boolean;
} {
  const rawCode = String((err as { code?: string } | null)?.code || '');
  switch (rawCode) {
    case 'auth/invalid-email':
      return { code: rawCode, message: 'Địa chỉ email không đúng định dạng.' };
    case 'auth/user-not-found':
      return { code: rawCode, message: 'Không tìm thấy tài khoản nào ứng với email này.' };
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return { code: rawCode, message: 'Email hoặc mật khẩu chưa đúng.' };
    case 'auth/email-already-in-use':
      return { code: rawCode, message: 'Email này đã được đăng ký. Bạn có thể đăng nhập hoặc chọn Quên mật khẩu.' };
    case 'auth/weak-password':
      return { code: rawCode, message: 'Mật khẩu quá yếu (cần ít nhất 6 ký tự).' };
    case 'auth/too-many-requests':
      return { code: rawCode, message: 'Bạn đã gửi yêu cầu quá nhiều lần. Vui lòng đợi ít phút rồi thử lại.' };
    case 'auth/network-request-failed':
      return { code: rawCode, message: 'Không có kết nối mạng để liên hệ Firebase Auth.' };
    case 'auth/popup-closed-by-user':
      return { code: rawCode, message: 'Bạn đã đóng cửa sổ đăng nhập Google.' };
    case 'auth/popup-blocked':
      return { code: rawCode, message: 'Trình duyệt đang chặn cửa sổ bật lên. Hãy cho phép popup rồi thử lại.' };
    case 'auth/operation-not-allowed':
      return {
        code: rawCode,
        needsProviderConsoleSetup: true,
        message: 'Phương thức đăng nhập Email/Mật khẩu chưa được bật trong Firebase Console (Authentication → Sign-in method → Email/Password).'
      };
    case 'auth/requires-recent-login':
      return { code: rawCode, message: 'Vui lòng đăng nhập lại trước khi thực hiện thao tác bảo mật này.' };
    default: {
      const fallback = err instanceof Error ? err.message : String(err || 'Đã xảy ra lỗi xác thực Firebase.');
      return { code: rawCode || 'auth/unknown', message: fallback };
    }
  }
}

function resolveProviderId(user: User): 'password' | 'google.com' {
  const hasGoogle = user.providerData?.some((p) => p.providerId === 'google.com');
  return hasGoogle ? 'google.com' : 'password';
}

function sanitizeDisplayName(raw: string | null | undefined, email: string): string {
  const cleaned = String(raw || '').trim();
  if (cleaned) return cleaned.slice(0, 120);
  const localPart = String(email || '').split('@')[0] || '';
  return localPart.slice(0, 120);
}

async function syncVerifiedUserProfile(user: User): Promise<void> {
  if (!user.uid || !user.email || !user.emailVerified) return;
  const userPath = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  const payloadBase = {
    uid: user.uid,
    email: normalizeEmailInput(user.email),
    displayName: sanitizeDisplayName(user.displayName, user.email),
    authProvider: resolveProviderId(user)
  };
  let existsDoc = false;
  try {
    const snap = await getDoc(ref);
    existsDoc = snap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userPath);
  }
  try {
    if (!existsDoc) {
      await setDoc(ref, {
        ...payloadBase,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
    } else {
      await updateDoc(ref, {
        displayName: payloadBase.displayName,
        email: payloadBase.email,
        authProvider: payloadBase.authProvider,
        updatedAt: serverTimestamp()
      });
    }
  } catch (error) {
    handleFirestoreError(error, existsDoc ? OperationType.UPDATE : OperationType.CREATE, userPath);
  }
}

async function recordVerifiedPasswordResetAudit(user: User): Promise<void> {
  if (!user.uid || !user.emailVerified) return;
  const userPath = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await syncVerifiedUserProfile(user);
    }
    await updateDoc(ref, {
      lastPasswordResetRequestedAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, userPath);
  }
}

function toUserSnapshot(user: User | null): FirebaseAuthUserSnapshot | null {
  if (!user || !user.uid) return null;
  const email = normalizeEmailInput(user.email || '');
  return {
    uid: user.uid,
    email,
    displayName: sanitizeDisplayName(user.displayName, email),
    emailVerified: Boolean(user.emailVerified),
    providerId: resolveProviderId(user)
  };
}

let ready = false;
let currentUserSnapshot: FirebaseAuthUserSnapshot | null = null;
let lastResetEmail = '';
let lastResetSentAt = 0;
const listeners = new Set<(state: FirebaseAuthState) => void>();

export function getAuthState(): FirebaseAuthState {
  return {
    ready,
    configured: Boolean(firebaseConfig?.apiKey && firebaseConfig?.projectId),
    signedIn: Boolean(currentUserSnapshot),
    user: currentUserSnapshot,
    lastResetEmail,
    lastResetSentAt
  };
}

function notifyAuthListeners(): void {
  const snapshot = getAuthState();
  listeners.forEach((listener) => {
    try {
      listener(snapshot);
    } catch {
      // Keep subscribers isolated.
    }
  });
}

export function subscribeAuth(listener: (state: FirebaseAuthState) => void): () => void {
  listeners.add(listener);
  if (ready) {
    listener(getAuthState());
  }
  return () => {
    listeners.delete(listener);
  };
}

export async function signInWithEmail(email: string, password: string): Promise<FirebaseAuthUserSnapshot> {
  const cleanEmail = normalizeEmailInput(email);
  if (!isValidEmailAddress(cleanEmail)) {
    throw new Error('Vui lòng nhập địa chỉ email hợp lệ.');
  }
  if (!password) {
    throw new Error('Vui lòng nhập mật khẩu.');
  }
  try {
    const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
    const snap = toUserSnapshot(cred.user);
    if (!snap) throw new Error('Không thể đọc thông tin tài khoản.');
    if (cred.user.emailVerified) {
      void syncVerifiedUserProfile(cred.user).catch(() => {});
    }
    return snap;
  } catch (err) {
    const mapped = mapFirebaseAuthErrorMessage(err);
    const wrapped = new Error(mapped.message) as Error & { code?: string; needsProviderConsoleSetup?: boolean };
    wrapped.code = mapped.code;
    wrapped.needsProviderConsoleSetup = mapped.needsProviderConsoleSetup;
    throw wrapped;
  }
}

export async function signUpWithEmail(
  email: string,
  password: string,
  displayName = ''
): Promise<FirebaseAuthUserSnapshot> {
  const cleanEmail = normalizeEmailInput(email);
  if (!isValidEmailAddress(cleanEmail)) {
    throw new Error('Vui lòng nhập địa chỉ email hợp lệ.');
  }
  if (String(password || '').length < 6) {
    throw new Error('Mật khẩu cần có ít nhất 6 ký tự.');
  }
  const cleanName = String(displayName || '').trim().slice(0, 120);
  try {
    const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
    if (cleanName) {
      await updateProfile(cred.user, { displayName: cleanName });
    }
    try {
      await sendEmailVerification(cred.user);
    } catch {
      // Verification email is best-effort on registration.
    }
    const snap = toUserSnapshot(cred.user);
    if (!snap) throw new Error('Không thể khởi tạo hồ sơ tài khoản.');
    currentUserSnapshot = snap;
    notifyAuthListeners();
    return snap;
  } catch (err) {
    const mapped = mapFirebaseAuthErrorMessage(err);
    const wrapped = new Error(mapped.message) as Error & { code?: string; needsProviderConsoleSetup?: boolean };
    wrapped.code = mapped.code;
    wrapped.needsProviderConsoleSetup = mapped.needsProviderConsoleSetup;
    throw wrapped;
  }
}

export async function signInWithGoogle(): Promise<FirebaseAuthUserSnapshot> {
  try {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    const cred = await signInWithPopup(auth, provider);
    const snap = toUserSnapshot(cred.user);
    if (!snap) throw new Error('Không thể đọc thông tin tài khoản Google.');
    if (cred.user.emailVerified) {
      void syncVerifiedUserProfile(cred.user).catch(() => {});
    }
    return snap;
  } catch (err) {
    const mapped = mapFirebaseAuthErrorMessage(err);
    const wrapped = new Error(mapped.message) as Error & { code?: string; needsProviderConsoleSetup?: boolean };
    wrapped.code = mapped.code;
    wrapped.needsProviderConsoleSetup = mapped.needsProviderConsoleSetup;
    throw wrapped;
  }
}

export async function sendForgotPasswordEmail(email: string): Promise<{ email: string; sentAt: number }> {
  const cleanEmail = normalizeEmailInput(email);
  if (!isValidEmailAddress(cleanEmail)) {
    throw new Error('Vui lòng nhập địa chỉ email hợp lệ để nhận liên kết đặt lại mật khẩu.');
  }
  try {
    await sendPasswordResetEmail(auth, cleanEmail);
    lastResetEmail = cleanEmail;
    lastResetSentAt = Date.now();
    if (auth.currentUser && normalizeEmailInput(auth.currentUser.email || '') === cleanEmail && auth.currentUser.emailVerified) {
      void recordVerifiedPasswordResetAudit(auth.currentUser).catch(() => {});
    }
    notifyAuthListeners();
    return { email: cleanEmail, sentAt: lastResetSentAt };
  } catch (err) {
    const mapped = mapFirebaseAuthErrorMessage(err);
    const wrapped = new Error(mapped.message) as Error & { code?: string; needsProviderConsoleSetup?: boolean };
    wrapped.code = mapped.code;
    wrapped.needsProviderConsoleSetup = mapped.needsProviderConsoleSetup;
    throw wrapped;
  }
}

export async function resendVerificationEmail(): Promise<void> {
  if (!auth.currentUser) {
    throw new Error('Bạn chưa đăng nhập.');
  }
  try {
    await sendEmailVerification(auth.currentUser);
  } catch (err) {
    const mapped = mapFirebaseAuthErrorMessage(err);
    const wrapped = new Error(mapped.message) as Error & { code?: string };
    wrapped.code = mapped.code;
    throw wrapped;
  }
}

export async function refreshCurrentUser(): Promise<FirebaseAuthUserSnapshot | null> {
  if (!auth.currentUser) return null;
  await auth.currentUser.reload();
  currentUserSnapshot = toUserSnapshot(auth.currentUser);
  if (auth.currentUser.emailVerified) {
    void syncVerifiedUserProfile(auth.currentUser).catch(() => {});
  }
  notifyAuthListeners();
  return currentUserSnapshot;
}

export async function logout(): Promise<void> {
  await signOut(auth);
  currentUserSnapshot = null;
  notifyAuthListeners();
}

export function initFirebaseAuth(): void {
  if (typeof window === 'undefined') return;
  void testConnection();
  onAuthStateChanged(auth, (user) => {
    ready = true;
    currentUserSnapshot = toUserSnapshot(user);
    if (user && user.emailVerified) {
      void syncVerifiedUserProfile(user).catch(() => {});
    }
    notifyAuthListeners();
  });
}

declare global {
  interface Window {
    TTFirebaseAuth?: {
      getAuthState: typeof getAuthState;
      subscribeAuth: typeof subscribeAuth;
      signInWithEmail: typeof signInWithEmail;
      signUpWithEmail: typeof signUpWithEmail;
      signInWithGoogle: typeof signInWithGoogle;
      sendForgotPasswordEmail: typeof sendForgotPasswordEmail;
      resendVerificationEmail: typeof resendVerificationEmail;
      refreshCurrentUser: typeof refreshCurrentUser;
      logout: typeof logout;
      isValidEmailAddress: typeof isValidEmailAddress;
      mapFirebaseAuthErrorMessage: typeof mapFirebaseAuthErrorMessage;
    };
  }
}

if (typeof window !== 'undefined') {
  initFirebaseAuth();
  window.TTFirebaseAuth = {
    getAuthState,
    subscribeAuth,
    signInWithEmail,
    signUpWithEmail,
    signInWithGoogle,
    sendForgotPasswordEmail,
    resendVerificationEmail,
    refreshCurrentUser,
    logout,
    isValidEmailAddress,
    mapFirebaseAuthErrorMessage
  };
}
