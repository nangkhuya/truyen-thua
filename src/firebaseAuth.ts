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
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Timestamp
} from 'firebase/firestore';
import defaultFirebaseConfig from '../firebase-applet-config.json';
import { initSyncCode } from './syncCode';

export const PHAT_SU_PROJECT_ID = 'gen-lang-client-0291103872';
export const BOOTSTRAP_ADMIN_EMAILS = ['gacungtu912@gmail.com'] as const;
export const LINEAGE_COLLECTION = 'lineage_lines';
export const LINEAGE_CHUNKS_SUBCOLLECTION = 'chunks';
const MAX_CHUNK_BYTES = 400_000;

interface FirebaseWebConfig {
  apiKey?: string;
  authDomain?: string;
  projectId?: string;
  storageBucket?: string;
  messagingSenderId?: string;
  appId?: string;
  measurementId?: string;
  firestoreDatabaseId?: string;
}

const runtimeOverride: FirebaseWebConfig | null =
  typeof window !== 'undefined' &&
  (window as unknown as { __PHAT_SU_FIREBASE_CONFIG__?: FirebaseWebConfig }).__PHAT_SU_FIREBASE_CONFIG__
    ? (window as unknown as { __PHAT_SU_FIREBASE_CONFIG__?: FirebaseWebConfig }).__PHAT_SU_FIREBASE_CONFIG__ || null
    : null;

const hasRuntimePhatSuConfig = Boolean(runtimeOverride && runtimeOverride.apiKey && runtimeOverride.projectId);
const firebaseConfig: FirebaseWebConfig = hasRuntimePhatSuConfig
  ? (runtimeOverride as FirebaseWebConfig)
  : (defaultFirebaseConfig as FirebaseWebConfig);

const databaseId = (firebaseConfig.firestoreDatabaseId || '(default)').trim() || '(default)';
export const isPhatSuProject = String(firebaseConfig.projectId || '').trim() === PHAT_SU_PROJECT_ID;
export const isConfigured = Boolean(firebaseConfig.apiKey && firebaseConfig.projectId);

export interface FirebaseAuthUserSnapshot {
  uid: string;
  email: string;
  displayName: string;
  emailVerified: boolean;
  providerId: 'password' | 'google.com';
  isAdmin: boolean;
}

export interface FirebaseAuthState {
  ready: boolean;
  configured: boolean;
  projectId: string;
  isPhatSuProject: boolean;
  signedIn: boolean;
  isAdmin: boolean;
  user: FirebaseAuthUserSnapshot | null;
  lastResetEmail: string;
  lastResetSentAt: number;
}

export interface CloudLineageLine {
  id: string;
  name: string;
  description?: string;
  hidden: boolean;
  memberCount: number;
  chunkCount: number;
  order?: number;
  metaJson?: string;
  updatedBy?: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, databaseId);
export const auth = getAuth(app);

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
        message: 'Phương thức đăng nhập Email/Mật khẩu chưa được bật trong Firebase Console.'
      };
    case 'auth/requires-recent-login':
      return { code: rawCode, message: 'Vui lòng đăng nhập lại trước khi thực hiện thao tác bảo mật này.' };
    case 'permission-denied':
      return {
        code: rawCode,
        message: 'Bạn không có quyền quản trị trên Firestore của Phật Sự.'
      };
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

function sanitizeLineId(raw: string): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return (cleaned || `line-${Date.now().toString(36)}`).slice(0, 128);
}

function utf8Length(str: string): number {
  return new TextEncoder().encode(str).length;
}

function chunkPeopleJson(people: unknown[]): Array<{ index: number; data: string; count: number }> {
  const chunks: Array<{ index: number; data: string; count: number }> = [];
  let batch: string[] = [];
  let batchBytes = 2;

  for (const person of people) {
    const serialized = JSON.stringify(person);
    const itemBytes = utf8Length(serialized) + (batch.length > 0 ? 1 : 0);
    if (batch.length > 0 && batchBytes + itemBytes > MAX_CHUNK_BYTES) {
      chunks.push({ index: chunks.length, data: `[${batch.join(',')}]`, count: batch.length });
      batch = [];
      batchBytes = 2;
    }
    batch.push(serialized);
    batchBytes += itemBytes;
  }

  if (batch.length > 0) {
    chunks.push({ index: chunks.length, data: `[${batch.join(',')}]`, count: batch.length });
  }
  return chunks;
}

async function resolvePhatSuAdmin(user: User | null): Promise<boolean> {
  if (!user || !user.emailVerified || !user.email) return false;
  const email = normalizeEmailInput(user.email);
  if ((BOOTSTRAP_ADMIN_EMAILS as readonly string[]).includes(email)) {
    return true;
  }
  if (!isPhatSuProject) return false;
  try {
    const metaSnap = await getDoc(doc(db, 'staff_meta', 'primary_admin'));
    if (metaSnap.exists()) {
      const primary = normalizeEmailInput(String(metaSnap.data()?.primaryEmail || ''));
      if (primary && primary === email) return true;
    }
  } catch {
    // non-admin cannot read staff_meta/primary_admin — ignore
  }
  try {
    const staffSnap = await getDoc(doc(db, 'staff', user.uid));
    if (staffSnap.exists() && staffSnap.data()?.role === 'admin') {
      return true;
    }
  } catch {
    // ignore
  }
  return false;
}

function toUserSnapshot(user: User | null, isAdmin = false): FirebaseAuthUserSnapshot | null {
  if (!user || !user.uid) return null;
  const email = normalizeEmailInput(user.email || '');
  return {
    uid: user.uid,
    email,
    displayName: sanitizeDisplayName(user.displayName, email),
    emailVerified: Boolean(user.emailVerified),
    providerId: resolveProviderId(user),
    isAdmin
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
    configured: isConfigured,
    projectId: String(firebaseConfig.projectId || ''),
    isPhatSuProject,
    signedIn: Boolean(currentUserSnapshot),
    isAdmin: Boolean(currentUserSnapshot?.isAdmin),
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
      // keep isolated
    }
  });
}

export function subscribeAuth(listener: (state: FirebaseAuthState) => void): () => void {
  listeners.add(listener);
  if (ready) listener(getAuthState());
  return () => {
    listeners.delete(listener);
  };
}

export async function signInWithEmail(email: string, password: string): Promise<FirebaseAuthUserSnapshot> {
  const cleanEmail = normalizeEmailInput(email);
  if (!isValidEmailAddress(cleanEmail)) throw new Error('Vui lòng nhập địa chỉ email hợp lệ.');
  if (!password) throw new Error('Vui lòng nhập mật khẩu.');
  try {
    const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
    const admin = await resolvePhatSuAdmin(cred.user);
    const snap = toUserSnapshot(cred.user, admin);
    if (!snap) throw new Error('Không thể đọc thông tin tài khoản.');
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

export async function signUpWithEmail(
  email: string,
  password: string,
  displayName = ''
): Promise<FirebaseAuthUserSnapshot> {
  const cleanEmail = normalizeEmailInput(email);
  if (!isValidEmailAddress(cleanEmail)) throw new Error('Vui lòng nhập địa chỉ email hợp lệ.');
  if (String(password || '').length < 6) throw new Error('Mật khẩu cần có ít nhất 6 ký tự.');
  const cleanName = String(displayName || '').trim().slice(0, 120);
  try {
    const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
    if (cleanName) await updateProfile(cred.user, { displayName: cleanName });
    try {
      await sendEmailVerification(cred.user);
    } catch {
      // best-effort
    }
    const snap = toUserSnapshot(cred.user, false);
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
    const admin = await resolvePhatSuAdmin(cred.user);
    const snap = toUserSnapshot(cred.user, admin);
    if (!snap) throw new Error('Không thể đọc thông tin tài khoản Google.');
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

export async function sendForgotPasswordEmail(email: string): Promise<{ email: string; sentAt: number }> {
  const cleanEmail = normalizeEmailInput(email);
  if (!isValidEmailAddress(cleanEmail)) {
    throw new Error('Vui lòng nhập địa chỉ email hợp lệ để nhận liên kết đặt lại mật khẩu.');
  }
  try {
    await sendPasswordResetEmail(auth, cleanEmail);
    lastResetEmail = cleanEmail;
    lastResetSentAt = Date.now();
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
  if (!auth.currentUser) throw new Error('Bạn chưa đăng nhập.');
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
  const admin = await resolvePhatSuAdmin(auth.currentUser);
  currentUserSnapshot = toUserSnapshot(auth.currentUser, admin);
  notifyAuthListeners();
  return currentUserSnapshot;
}

export async function logout(): Promise<void> {
  await signOut(auth);
  currentUserSnapshot = null;
  notifyAuthListeners();
}

// =============================================================================
// SHARED PHAT-SU FIRESTORE LINEAGE SYNC (ONLINE ONLY)
// =============================================================================
function mapCloudLine(id: string, data: Record<string, unknown>): CloudLineageLine {
  return {
    id: String(data.id || id),
    name: String(data.name || 'Dòng truyền thừa'),
    description: typeof data.description === 'string' ? data.description : undefined,
    hidden: Boolean(data.hidden),
    memberCount: typeof data.memberCount === 'number' ? data.memberCount : 0,
    chunkCount: typeof data.chunkCount === 'number' ? data.chunkCount : 0,
    order: typeof data.order === 'number' ? data.order : undefined,
    metaJson: typeof data.metaJson === 'string' ? data.metaJson : undefined,
    updatedBy: typeof data.updatedBy === 'string' ? data.updatedBy : undefined,
    createdAt: (data.createdAt as Timestamp | null) ?? null,
    updatedAt: (data.updatedAt as Timestamp | null) ?? null
  };
}

function ensureOnline(): void {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new Error('Cần kết nối mạng để tải hoặc đồng bộ với kho chung Phật Sự.');
  }
}

export async function listCloudLineages(): Promise<CloudLineageLine[]> {
  ensureOnline();
  const colRef = collection(db, LINEAGE_COLLECTION);
  const q = currentUserSnapshot?.isAdmin ? query(colRef) : query(colRef, where('hidden', '==', false));
  const snap = await getDocs(q);
  const items = snap.docs.map((d) => mapCloudLine(d.id, d.data() as Record<string, unknown>));
  items.sort((a, b) => {
    const oa = typeof a.order === 'number' ? a.order : 99999;
    const ob = typeof b.order === 'number' ? b.order : 99999;
    if (oa !== ob) return oa - ob;
    return a.name.localeCompare(b.name, 'vi');
  });
  return items;
}

export function subscribeCloudLineages(
  onData: (lines: CloudLineageLine[]) => void,
  onError?: (err: Error) => void
): () => void {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    onData([]);
    return () => {};
  }
  const colRef = collection(db, LINEAGE_COLLECTION);
  const q = currentUserSnapshot?.isAdmin ? query(colRef) : query(colRef, where('hidden', '==', false));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => mapCloudLine(d.id, d.data() as Record<string, unknown>));
      items.sort((a, b) => {
        const oa = typeof a.order === 'number' ? a.order : 99999;
        const ob = typeof b.order === 'number' ? b.order : 99999;
        if (oa !== ob) return oa - ob;
        return a.name.localeCompare(b.name, 'vi');
      });
      onData(items);
    },
    (error) => {
      onError?.(error instanceof Error ? error : new Error(String(error)));
    }
  );
}

export async function loadCloudLineagePeople(lineId: string): Promise<unknown[]> {
  ensureOnline();
  const id = sanitizeLineId(lineId);
  const q = query(
    collection(db, LINEAGE_COLLECTION, id, LINEAGE_CHUNKS_SUBCOLLECTION),
    orderBy('index', 'asc')
  );
  const snap = await getDocs(q);
  const people: unknown[] = [];
  for (const d of snap.docs) {
    const raw = d.data()?.data;
    if (typeof raw === 'string') {
      try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) people.push(...parsed);
      } catch {
        // skip corrupted chunk
      }
    }
  }
  return people;
}

export async function pushCloudLineage(
  line: { id: string; name: string; description?: string; hidden?: boolean; meta?: Record<string, unknown> },
  people: unknown[]
): Promise<string> {
  ensureOnline();
  if (!currentUserSnapshot?.isAdmin) {
    throw new Error('Chỉ tài khoản Admin của Phật Sự mới có quyền ghi lên kho chung Firestore.');
  }
  const id = sanitizeLineId(line.id);
  const chunksCol = collection(db, LINEAGE_COLLECTION, id, LINEAGE_CHUNKS_SUBCOLLECTION);
  const existingChunksSnap = await getDocs(chunksCol);
  const list = Array.isArray(people) ? people : [];
  const chunks = chunkPeopleJson(list);
  const updatedBy = currentUserSnapshot.email || currentUserSnapshot.uid;

  const batch = writeBatch(db);
  for (const chunk of chunks) {
    const chunkId = `c_${String(chunk.index).padStart(4, '0')}`;
    batch.set(doc(db, LINEAGE_COLLECTION, id, LINEAGE_CHUNKS_SUBCOLLECTION, chunkId), {
      index: chunk.index,
      data: chunk.data,
      count: chunk.count,
      updatedAt: serverTimestamp()
    });
  }

  const validIds = new Set(chunks.map((c) => `c_${String(c.index).padStart(4, '0')}`));
  for (const oldDoc of existingChunksSnap.docs) {
    if (!validIds.has(oldDoc.id)) batch.delete(oldDoc.ref);
  }

  const payload: Record<string, unknown> = {
    id,
    name: String(line.name || 'Dòng truyền thừa').trim().slice(0, 200),
    hidden: Boolean(line.hidden ?? true),
    memberCount: list.length,
    chunkCount: chunks.length,
    updatedBy: updatedBy.slice(0, 160),
    updatedAt: serverTimestamp()
  };
  if (line.description?.trim()) payload.description = line.description.trim().slice(0, 2000);
  if (line.meta) payload.metaJson = JSON.stringify(line.meta).slice(0, 600_000);

  batch.set(doc(db, LINEAGE_COLLECTION, id), payload, { merge: true });
  await batch.commit();
  return id;
}

export async function setCloudLineageHidden(lineId: string, hidden: boolean): Promise<void> {
  ensureOnline();
  if (!currentUserSnapshot?.isAdmin) {
    throw new Error('Chỉ Admin của Phật Sự mới có quyền ẩn/hiện dòng truyền thừa.');
  }
  const id = sanitizeLineId(lineId);
  await updateDoc(doc(db, LINEAGE_COLLECTION, id), {
    hidden: Boolean(hidden),
    updatedBy: (currentUserSnapshot.email || currentUserSnapshot.uid).slice(0, 160),
    updatedAt: serverTimestamp()
  });
}

export async function deleteCloudLineage(lineId: string): Promise<void> {
  ensureOnline();
  if (!currentUserSnapshot?.isAdmin) {
    throw new Error('Chỉ Admin của Phật Sự mới có quyền xóa dòng truyền thừa.');
  }
  const id = sanitizeLineId(lineId);
  try {
    const chunksSnap = await getDocs(collection(db, LINEAGE_COLLECTION, id, LINEAGE_CHUNKS_SUBCOLLECTION));
    const batch = writeBatch(db);
    chunksSnap.docs.forEach((d) => batch.delete(d.ref));
    batch.delete(doc(db, LINEAGE_COLLECTION, id));
    await batch.commit();
  } catch {
    await deleteDoc(doc(db, LINEAGE_COLLECTION, id));
  }
}

// =============================================================================
// LIGHTWEIGHT CLOUD PANEL UI (NON-INTRUSIVE, ONLINE-ONLY, SEPARATE FROM LOCAL)
// =============================================================================
let cloudPanelUnsub: (() => void) | null = null;
let cloudLinesCache: CloudLineageLine[] = [];

function escapeHtml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getAppGlobals(): {
  LN?: Array<Record<string, unknown>>;
  ALL?: Array<Record<string, unknown>>;
  cur?: string | null;
  openLine?: (id: string) => void;
  save?: () => void;
  homeDraw?: () => void;
  toast?: (msg: string, kind?: string) => void;
} {
  return window as unknown as {
    LN?: Array<Record<string, unknown>>;
    ALL?: Array<Record<string, unknown>>;
    cur?: string | null;
    openLine?: (id: string) => void;
    save?: () => void;
    homeDraw?: () => void;
    toast?: (msg: string, kind?: string) => void;
  };
}

function notifyToast(msg: string, kind?: string): void {
  const g = getAppGlobals();
  if (typeof g.toast === 'function') g.toast(msg, kind);
}

function mountCloudPanel(): void {
  if (!hasRuntimePhatSuConfig) return;
  if (typeof document === 'undefined' || document.getElementById('ttCloudPanelBtn')) return;

  const btn = document.createElement('button');
  btn.id = 'ttCloudPanelBtn';
  btn.type = 'button';
  btn.title = 'Kho chung dòng truyền thừa (Firestore Phật Sự — chỉ trực tuyến)';
  btn.textContent = 'Kho Phật Sự';
  btn.style.cssText =
    'position:fixed;right:14px;bottom:54px;z-index:9900;padding:8px 13px;border-radius:999px;' +
    'border:1px solid rgba(63,98,72,0.35);background:#3f6248;color:#fff;font:600 12px/1.2 system-ui,sans-serif;' +
    'box-shadow:0 6px 18px rgba(0,0,0,0.18);cursor:pointer;display:flex;align-items:center;gap:6px;';

  const drawer = document.createElement('div');
  drawer.id = 'ttCloudPanelDrawer';
  drawer.hidden = true;
  drawer.style.cssText =
    'position:fixed;right:14px;bottom:98px;z-index:9901;width:min(380px,calc(100vw - 28px));max-height:70vh;' +
    'overflow:auto;background:#fffdfa;color:#1f2a2e;border:1px solid rgba(63,98,72,0.28);border-radius:14px;' +
    'box-shadow:0 16px 40px rgba(0,0,0,0.22);padding:14px;font:13px/1.45 system-ui,sans-serif;';

  document.body.appendChild(btn);
  document.body.appendChild(drawer);

  const renderDrawer = (statusMsg = '') => {
    const online = typeof navigator === 'undefined' || navigator.onLine !== false;
    const isAdmin = Boolean(currentUserSnapshot?.isAdmin);
    const projectNote = !isPhatSuProject
      ? `<div style="margin:6px 0;padding:8px 10px;border-radius:8px;background:#fef3c7;border:1px solid #fcd34d;font-size:12px;color:#92400e;">
          Cấu hình hiện tại đang trỏ tới project <code>${escapeHtml(String(firebaseConfig.projectId || ''))}</code>.
          Hãy cập nhật <code>firebase-applet-config.json</code> sang project Phật Sự (<code>${PHAT_SU_PROJECT_ID}</code>) để dùng chung Firestore.
        </div>`
      : '';

    const itemsHtml = !online
      ? '<div style="font-size:12px;color:#6b7280;padding:8px 0;">Đang ngoại tuyến — kho chung Phật Sự chỉ tải khi có mạng. Dữ liệu cá nhân trên máy vẫn dùng bình thường.</div>'
      : cloudLinesCache.length === 0
      ? '<div style="font-size:12px;color:#6b7280;padding:8px 0;">Chưa có dòng truyền thừa nào trên kho chung Firestore.</div>'
      : cloudLinesCache
          .map(
            (l) => `
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 10px;border:1px solid #e5e7eb;border-radius:10px;margin-top:6px;background:${l.hidden ? '#f3f4f6' : '#fff'};opacity:${l.hidden ? '0.8' : '1'};">
          <div style="min-width:0;flex:1;">
            <div style="font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(l.name)}${l.hidden ? ' <span style="font-size:10px;padding:1px 5px;border-radius:999px;background:#d1d5db;color:#374151;font-weight:600;">Đang ẩn</span>' : ''}</div>
            <div style="font-size:11px;color:#6b7280;">${l.memberCount} vị${l.description ? ' · ' + escapeHtml(l.description) : ''}</div>
          </div>
          <div style="display:flex;gap:4px;flex-shrink:0;">
            <button data-tt-cloud-open="${escapeHtml(l.id)}" style="padding:4px 8px;border-radius:7px;border:1px solid #3f6248;background:#3f6248;color:#fff;font-size:11px;cursor:pointer;">Tải</button>
            ${
              isAdmin
                ? `<button data-tt-cloud-toggle="${escapeHtml(l.id)}" data-hidden="${l.hidden ? '1' : '0'}" style="padding:4px 7px;border-radius:7px;border:1px solid #d1d5db;background:#fff;font-size:11px;cursor:pointer;">${l.hidden ? 'Hiện' : 'Ẩn'}</button>
                   <button data-tt-cloud-del="${escapeHtml(l.id)}" style="padding:4px 7px;border-radius:7px;border:1px solid #fca5a5;background:#fef2f2;color:#991b1b;font-size:11px;cursor:pointer;">Xóa</button>`
                : ''
            }
          </div>
        </div>`
          )
          .join('');

    drawer.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px;">
        <strong style="font-size:14px;">Kho chung Phật Sự</strong>
        <button data-tt-cloud-close="1" style="border:none;background:transparent;font-size:18px;line-height:1;cursor:pointer;color:#4b5563;">&times;</button>
      </div>
      <div style="font-size:11px;color:#57534e;margin-bottom:8px;">
        ${isAdmin ? 'Quyền Admin Phật Sự · có thể thêm / đẩy / ẩn / hiện / xóa đồng bộ.' : 'Chỉ đọc trực tuyến · tách riêng với dữ liệu cá nhân lưu trên máy.'}
      </div>
      ${projectNote}
      ${statusMsg ? `<div style="font-size:12px;margin:6px 0;padding:6px 8px;border-radius:7px;background:#ecfdf5;color:#065f46;border:1px solid #a7f3d0;">${escapeHtml(statusMsg)}</div>` : ''}
      ${
        isAdmin && online
          ? `<div style="display:flex;gap:6px;margin-bottom:8px;">
               <button data-tt-cloud-push-cur="1" style="flex:1;padding:6px 10px;border-radius:8px;border:1px solid #3f6248;background:#3f6248;color:#fff;font-size:12px;font-weight:600;cursor:pointer;">Đẩy dòng đang mở lên kho</button>
               <button data-tt-cloud-refresh="1" style="padding:6px 10px;border-radius:8px;border:1px solid #d1d5db;background:#fff;font-size:12px;cursor:pointer;">Làm mới</button>
             </div>`
          : online
          ? `<div style="margin-bottom:8px;"><button data-tt-cloud-refresh="1" style="padding:5px 10px;border-radius:8px;border:1px solid #d1d5db;background:#fff;font-size:12px;cursor:pointer;">Làm mới danh sách</button></div>`
          : ''
      }
      <div>${itemsHtml}</div>
    `;
  };

  const startLiveSync = () => {
    if (cloudPanelUnsub) {
      cloudPanelUnsub();
      cloudPanelUnsub = null;
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      renderDrawer();
      return;
    }
    cloudPanelUnsub = subscribeCloudLineages(
      (lines) => {
        cloudLinesCache = lines;
        if (!drawer.hidden) renderDrawer();
      },
      (err) => {
        if (!drawer.hidden) renderDrawer(`Lỗi tải: ${err.message}`);
      }
    );
  };

  btn.addEventListener('click', () => {
    drawer.hidden = !drawer.hidden;
    if (!drawer.hidden) {
      renderDrawer();
      startLiveSync();
    }
  });

  drawer.addEventListener('click', async (ev) => {
    const target = ev.target as HTMLElement | null;
    if (!target) return;

    if (target.dataset.ttCloudClose) {
      drawer.hidden = true;
      return;
    }
    if (target.dataset.ttCloudRefresh) {
      try {
        cloudLinesCache = await listCloudLineages();
        renderDrawer('Đã làm mới danh sách.');
      } catch (e) {
        renderDrawer(e instanceof Error ? e.message : 'Không tải được dữ liệu.');
      }
      return;
    }
    if (target.dataset.ttCloudPushCur) {
      const g = getAppGlobals();
      const curId = g.cur;
      if (!curId || !Array.isArray(g.LN) || !Array.isArray(g.ALL)) {
        renderDrawer('Hãy mở một dòng truyền thừa trước khi đẩy lên kho chung.');
        return;
      }
      const lineObj = g.LN.find((x) => String(x.id) === String(curId));
      if (!lineObj) {
        renderDrawer('Không tìm thấy thông tin dòng đang mở.');
        return;
      }
      const people = g.ALL.filter((p) => String(p.lin) === String(curId));
      try {
        renderDrawer('Đang đẩy dữ liệu lên Firestore...');
        await pushCloudLineage(
          {
            id: String(lineObj.id),
            name: String(lineObj.name || 'Dòng truyền thừa'),
            description: typeof lineObj.desc === 'string' ? lineObj.desc : undefined,
            hidden: true,
            meta: lineObj
          },
          people
        );
        renderDrawer(`Đã đẩy “${String(lineObj.name || curId)}” (${people.length} vị) lên kho chung ở chế độ Đang ẩn. Bấm “Hiện” khi muốn công bố.`);
        notifyToast('Đã đồng bộ dòng truyền thừa lên Firestore Phật Sự');
      } catch (e) {
        renderDrawer(e instanceof Error ? e.message : 'Lỗi đẩy dữ liệu.');
      }
      return;
    }
    if (target.dataset.ttCloudToggle) {
      const lineId = target.dataset.ttCloudToggle;
      const nextHidden = target.dataset.hidden !== '1';
      try {
        await setCloudLineageHidden(lineId, nextHidden);
        renderDrawer(nextHidden ? 'Đã ẩn dòng khỏi người dùng thường.' : 'Đã hiện dòng cho mọi người dùng.');
      } catch (e) {
        renderDrawer(e instanceof Error ? e.message : 'Không thể đổi trạng thái ẩn/hiện.');
      }
      return;
    }
    if (target.dataset.ttCloudDel) {
      const lineId = target.dataset.ttCloudDel;
      const found = cloudLinesCache.find((l) => l.id === lineId);
      if (!window.confirm(`Xóa vĩnh viễn dòng “${found?.name || lineId}” khỏi kho chung Firestore?`)) return;
      try {
        await deleteCloudLineage(lineId);
        renderDrawer('Đã xóa dòng khỏi kho chung.');
      } catch (e) {
        renderDrawer(e instanceof Error ? e.message : 'Không thể xóa dòng.');
      }
      return;
    }
    if (target.dataset.ttCloudOpen) {
      const lineId = target.dataset.ttCloudOpen;
      const lineMeta = cloudLinesCache.find((l) => l.id === lineId);
      if (!lineMeta) return;
      try {
        renderDrawer(`Đang tải “${lineMeta.name}” từ Firestore...`);
        const people = await loadCloudLineagePeople(lineId);
        const g = getAppGlobals();
        if (!Array.isArray(g.LN) || !Array.isArray(g.ALL) || typeof g.openLine !== 'function') {
          renderDrawer('Ứng dụng đang khởi tạo, vui lòng thử lại sau vài giây.');
          return;
        }
        let parsedMeta: Record<string, unknown> = { id: lineMeta.id, name: lineMeta.name };
        if (lineMeta.metaJson) {
          try {
            const p = JSON.parse(lineMeta.metaJson);
            if (p && typeof p === 'object') parsedMeta = { ...p, id: lineMeta.id, name: lineMeta.name };
          } catch {
            // fallback
          }
        }
        const existingIdx = g.LN.findIndex((x) => String(x.id) === lineMeta.id);
        if (existingIdx >= 0) g.LN[existingIdx] = parsedMeta;
        else g.LN.push(parsedMeta);
        const normalizedPeople = (people as Array<Record<string, unknown>>).map((p) => ({
          ...p,
          lin: lineMeta.id
        }));
        const others = g.ALL.filter((p) => String(p.lin) !== lineMeta.id);
        g.ALL.splice(0, g.ALL.length, ...others, ...normalizedPeople);
        g.openLine(lineMeta.id);
        drawer.hidden = true;
        notifyToast(`Đã tải “${lineMeta.name}” (${normalizedPeople.length} vị) từ kho Phật Sự`);
      } catch (e) {
        renderDrawer(e instanceof Error ? e.message : 'Không thể tải dòng từ Firestore.');
      }
    }
  });

  subscribeAuth(() => {
    if (!drawer.hidden) {
      startLiveSync();
      renderDrawer();
    }
  });
}

export function initFirebaseAuth(): void {
  if (typeof window === 'undefined') return;
  initSyncCode();
  onAuthStateChanged(auth, async (user) => {
    const admin = user ? await resolvePhatSuAdmin(user) : false;
    ready = true;
    currentUserSnapshot = toUserSnapshot(user, admin);
    notifyAuthListeners();
  });
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mountCloudPanel, { once: true });
  } else {
    mountCloudPanel();
  }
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
    TTCloudLineage?: {
      isConfigured: () => boolean;
      isPhatSuProject: () => boolean;
      isOnline: () => boolean;
      isAdmin: () => boolean;
      listLineages: typeof listCloudLineages;
      subscribeLineages: typeof subscribeCloudLineages;
      loadLineagePeople: typeof loadCloudLineagePeople;
      pushLineage: typeof pushCloudLineage;
      setLineageHidden: typeof setCloudLineageHidden;
      deleteLineage: typeof deleteCloudLineage;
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
  window.TTCloudLineage = {
    isConfigured: () => isConfigured,
    isPhatSuProject: () => isPhatSuProject,
    isOnline: () => typeof navigator === 'undefined' || navigator.onLine !== false,
    isAdmin: () => Boolean(currentUserSnapshot?.isAdmin),
    listLineages: listCloudLineages,
    subscribeLineages: subscribeCloudLineages,
    loadLineagePeople: loadCloudLineagePeople,
    pushLineage: pushCloudLineage,
    setLineageHidden: setCloudLineageHidden,
    deleteLineage: deleteCloudLineage
  };
}
