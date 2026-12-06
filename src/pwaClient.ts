export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export interface PwaState {
  supported: boolean;
  isStandalone: boolean;
  isIOS: boolean;
  isInstallable: boolean;
  isInstalled: boolean;
  isOnline: boolean;
  swStatus: 'unsupported' | 'skipped' | 'registering' | 'ready' | 'error';
  swVersion: string;
  updateAvailable: boolean;
  waitingVersion: string;
  updateDismissed: boolean;
  checkingUpdate: boolean;
  lastCheckedAt: number;
  isEmbeddedShare: boolean;
}

type PwaListener = (state: PwaState) => void;

const UPDATE_CHECK_INTERVAL_MS = 60 * 60 * 1000; // 1 hour

function detectIsStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    if (
      window.matchMedia &&
      (window.matchMedia('(display-mode: standalone)').matches ||
        window.matchMedia('(display-mode: window-controls-overlay)').matches)
    ) {
      return true;
    }
  } catch {
    // ignore
  }
  return Boolean((window.navigator as Navigator & { standalone?: boolean })?.standalone === true);
}

export interface PwaCacheStatus {
  version: string;
  shellCached: boolean;
  shellCount: number;
  expectedCoreCount: number;
  runtimeCount: number;
  fontCount: number;
}

export function detectIsIOSFromUA(ua: string, maxTouchPoints = 0): boolean {
  const s = String(ua || '').toLowerCase();
  if (/iphone|ipad|ipod/.test(s)) return true;
  // iPadOS 13+ reports Macintosh with touch points
  if (/macintosh/.test(s) && maxTouchPoints > 1) return true;
  return false;
}

function isEmbeddedOrFileEnv(): boolean {
  if (typeof window === 'undefined') return true;
  const proto = window.location?.protocol || '';
  if (proto === 'file:' || proto === 'blob:' || proto === 'data:') return true;
  const win = window as Window & { __TRUYENTHUA_SHARE_DATA__?: unknown };
  return Boolean(win.__TRUYENTHUA_SHARE_DATA__);
}

function currentAppVersion(): string {
  if (typeof window === 'undefined') return '';
  const win = window as Window & { __APP_META__?: { version?: string } };
  return String(win.__APP_META__?.version || '').trim();
}

export function compareSemver(a: string, b: string): number {
  const parse = (v: string) =>
    String(v || '')
      .trim()
      .replace(/^v/i, '')
      .split('.')
      .map((part) => {
        const n = parseInt(part, 10);
        return Number.isFinite(n) ? n : 0;
      });
  const pa = parse(a);
  const pb = parse(b);
  const len = Math.max(pa.length, pb.length, 3);
  for (let i = 0; i < len; i++) {
    const da = pa[i] ?? 0;
    const db = pb[i] ?? 0;
    if (da > db) return 1;
    if (da < db) return -1;
  }
  return 0;
}

function isNewerVersion(candidate: string, current: string): boolean {
  const next = String(candidate || '').trim();
  const cur = String(current || '').trim();
  if (!next || next === '__SW_VERSION__') return false;
  if (!cur) return true;
  return compareSemver(next, cur) > 0;
}

let deferredPrompt: BeforeInstallPromptEvent | null = null;
let swRegistration: ServiceWorkerRegistration | null = null;
let waitingWorker: ServiceWorker | null = null;
let reloadingForUpdate = false;
let checkIntervalId: number | null = null;
const listeners = new Set<PwaListener>();

const state: PwaState = {
  supported: typeof navigator !== 'undefined' && 'serviceWorker' in navigator,
  isStandalone: detectIsStandalone(),
  isIOS:
    typeof navigator !== 'undefined'
      ? detectIsIOSFromUA(navigator.userAgent || '', navigator.maxTouchPoints || 0)
      : false,
  isInstallable: false,
  isInstalled: detectIsStandalone(),
  isOnline: typeof navigator !== 'undefined' ? navigator.onLine !== false : true,
  swStatus: 'unsupported',
  swVersion: currentAppVersion(),
  updateAvailable: false,
  waitingVersion: '',
  updateDismissed: false,
  checkingUpdate: false,
  lastCheckedAt: 0,
  isEmbeddedShare: isEmbeddedOrFileEnv(),
};

export function getPwaState(): PwaState {
  return { ...state };
}

function emit(): void {
  const snap = getPwaState();
  listeners.forEach((fn) => {
    try {
      fn(snap);
    } catch {
      // keep listeners isolated
    }
  });
  syncDomIndicators(snap);
}

export function subscribePwa(listener: PwaListener): () => void {
  listeners.add(listener);
  listener(getPwaState());
  return () => {
    listeners.delete(listener);
  };
}

function queryWorkerVersion(worker: ServiceWorker | null): Promise<string> {
  return new Promise((resolve) => {
    if (!worker || typeof MessageChannel === 'undefined') {
      resolve('');
      return;
    }
    let settled = false;
    const timer = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve('');
      }
    }, 1200);
    try {
      const channel = new MessageChannel();
      channel.port1.onmessage = (ev) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        const v = String(ev?.data?.version || '').trim();
        resolve(v && v !== '__SW_VERSION__' ? v : '');
      };
      worker.postMessage({ type: 'GET_VERSION' }, [channel.port2]);
    } catch {
      if (!settled) {
        settled = true;
        window.clearTimeout(timer);
        resolve('');
      }
    }
  });
}

async function markWaitingWorker(worker: ServiceWorker): Promise<boolean> {
  waitingWorker = worker;
  const v = await queryWorkerVersion(worker);
  const curVer = currentAppVersion();
  // Suppress false "new version" banners when only a same-version technical SW refresh occurred.
  if (!isNewerVersion(v, curVer)) {
    state.updateAvailable = false;
    state.waitingVersion = '';
    emit();
    return false;
  }
  state.updateAvailable = true;
  state.updateDismissed = false;
  state.waitingVersion = v;
  emit();
  return true;
}

export async function getCacheStatus(): Promise<PwaCacheStatus | null> {
  if (typeof window === 'undefined' || !state.supported) return null;
  const worker = swRegistration?.active || navigator.serviceWorker?.controller || null;
  if (!worker || typeof MessageChannel === 'undefined') return null;
  return new Promise((resolve) => {
    let settled = false;
    const timer = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve(null);
      }
    }, 1200);
    try {
      const channel = new MessageChannel();
      channel.port1.onmessage = (ev) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        const d = ev?.data;
        if (!d || typeof d !== 'object') {
          resolve(null);
          return;
        }
        resolve({
          version: String(d.version || ''),
          shellCached: Boolean(d.shellCached),
          shellCount: Number(d.shellCount) || 0,
          expectedCoreCount: Number(d.expectedCoreCount) || 0,
          runtimeCount: Number(d.runtimeCount) || 0,
          fontCount: Number(d.fontCount) || 0,
        });
      };
      worker.postMessage({ type: 'GET_CACHE_STATUS' }, [channel.port2]);
    } catch {
      if (!settled) {
        settled = true;
        window.clearTimeout(timer);
        resolve(null);
      }
    }
  });
}

function consumeEarlyInstallPrompt(): void {
  if (typeof window === 'undefined') return;
  const early = window.__TT_DEFERRED_INSTALL_PROMPT__;
  if (early && typeof early.prompt === 'function') {
    deferredPrompt = early;
    state.isInstallable = !state.isInstalled && !state.isStandalone;
    try {
      delete window.__TT_DEFERRED_INSTALL_PROMPT__;
    } catch {
      window.__TT_DEFERRED_INSTALL_PROMPT__ = undefined;
    }
  }
}

export async function promptInstall(): Promise<'accepted' | 'dismissed' | 'ios' | 'unavailable'> {
  if (state.isInstalled || state.isStandalone) {
    return 'unavailable';
  }
  if (!deferredPrompt) {
    consumeEarlyInstallPrompt();
  }
  if (deferredPrompt) {
    const promptEvent = deferredPrompt;
    deferredPrompt = null;
    state.isInstallable = false;
    try {
      await promptEvent.prompt();
      const choice = await promptEvent.userChoice;
      if (choice.outcome === 'accepted') {
        state.isInstalled = true;
        emit();
        return 'accepted';
      }
      emit();
      return 'dismissed';
    } catch {
      emit();
      return 'dismissed';
    }
  }
  if (state.isIOS) {
    openIOSGuide();
    return 'ios';
  }
  openIOSGuide();
  return 'unavailable';
}

export function openIOSGuide(): void {
  if (typeof document === 'undefined') return;
  const modal = document.getElementById('pwaIosModal');
  if (!modal) return;
  const iosBlock = document.getElementById('pwaGuideIosSteps');
  const otherBlock = document.getElementById('pwaGuideOtherSteps');
  if (iosBlock) iosBlock.hidden = !state.isIOS;
  if (otherBlock) otherBlock.hidden = state.isIOS;
  modal.classList.add('open');
}

export function closeIOSGuide(): void {
  if (typeof document === 'undefined') return;
  document.getElementById('pwaIosModal')?.classList.remove('open');
}

export function dismissUpdateBanner(): void {
  state.updateDismissed = true;
  emit();
}

export async function checkForUpdate(): Promise<{
  checked: boolean;
  updateAvailable: boolean;
  waitingVersion: string;
  reason?: string;
}> {
  if (state.isEmbeddedShare) {
    return { checked: false, updateAvailable: false, waitingVersion: '', reason: 'embedded' };
  }
  if (!state.supported || !swRegistration) {
    return { checked: false, updateAvailable: state.updateAvailable, waitingVersion: state.waitingVersion, reason: 'unavailable' };
  }
  if (!state.isOnline) {
    return { checked: false, updateAvailable: state.updateAvailable, waitingVersion: state.waitingVersion, reason: 'offline' };
  }
  state.checkingUpdate = true;
  emit();
  try {
    await swRegistration.update();
    state.lastCheckedAt = Date.now();
    if (swRegistration.waiting) {
      await markWaitingWorker(swRegistration.waiting);
    } else if (swRegistration.installing) {
      const installing = swRegistration.installing;
      await new Promise<void>((resolve) => {
        const timeout = window.setTimeout(resolve, 4000);
        installing.addEventListener('statechange', () => {
          if (installing.state === 'installed' || installing.state === 'redundant') {
            window.clearTimeout(timeout);
            resolve();
          }
        });
      });
      if (swRegistration.waiting) {
        await markWaitingWorker(swRegistration.waiting);
      }
    }
    state.checkingUpdate = false;
    emit();
    return {
      checked: true,
      updateAvailable: state.updateAvailable,
      waitingVersion: state.waitingVersion,
    };
  } catch {
    state.checkingUpdate = false;
    state.lastCheckedAt = Date.now();
    emit();
    return { checked: false, updateAvailable: state.updateAvailable, waitingVersion: state.waitingVersion, reason: 'error' };
  }
}

export function applyUpdate(): boolean {
  if (waitingWorker) {
    reloadingForUpdate = true;
    try {
      waitingWorker.postMessage({ type: 'SKIP_WAITING' });
    } catch {
      window.location.reload();
    }
    // Safety fallback if controllerchange doesn't fire within 2.5s
    window.setTimeout(() => {
      if (reloadingForUpdate) {
        window.location.reload();
      }
    }, 2500);
    return true;
  }
  if (state.updateAvailable) {
    window.location.reload();
    return true;
  }
  return false;
}

export function triggerUpdateBannerPreview(nextVersion = ''): void {
  state.updateAvailable = true;
  state.updateDismissed = false;
  state.waitingVersion = nextVersion || currentAppVersion() || 'mới';
  emit();
}

function syncDomIndicators(snap: PwaState): void {
  if (typeof document === 'undefined') return;

  // Quick bar install button
  const quickBtn = document.getElementById('pwaInstallQuickBtn');
  if (quickBtn) {
    const showQuick = !snap.isEmbeddedShare && !snap.isInstalled && !snap.isStandalone && (snap.isInstallable || snap.isIOS);
    quickBtn.hidden = !showQuick;
  }

  // Home bottom bar subtle install button
  const homeBtn = document.getElementById('homePwaInstallBtn');
  if (homeBtn) {
    const dismissedHome = homeBtn.dataset.dismissed === '1';
    const showHome = !dismissedHome && !snap.isEmbeddedShare && !snap.isInstalled && !snap.isStandalone && (snap.isInstallable || snap.isIOS);
    homeBtn.hidden = !showHome;
  }

  // Offline status indicator
  const offlinePill = document.getElementById('pwaOfflineIndicator');
  if (offlinePill) {
    offlinePill.hidden = snap.isOnline || snap.isEmbeddedShare;
  }

  // Route update availability to the single unified top-right version banner (#dailyFeatureBanner)
  const unifiedBanner = typeof window !== 'undefined' ? window.TTDailyBanner : undefined;
  const showBanner = snap.updateAvailable && !snap.updateDismissed && !snap.isEmbeddedShare;
  if (unifiedBanner) {
    if (showBanner && typeof unifiedBanner.showUpdate === 'function') {
      unifiedBanner.showUpdate({
        waitingVersion: snap.waitingVersion,
        currentVersion: currentAppVersion(),
      });
    } else if (!showBanner && typeof unifiedBanner.clearUpdate === 'function') {
      unifiedBanner.clearUpdate();
    }
  }
}

async function registerServiceWorker(): Promise<void> {
  if (state.isEmbeddedShare) {
    state.swStatus = 'skipped';
    emit();
    return;
  }
  if (!state.supported) {
    state.swStatus = 'unsupported';
    emit();
    return;
  }
  state.swStatus = 'registering';
  emit();
  try {
    const reg = await navigator.serviceWorker.register('/sw.js', {
      scope: '/',
      updateViaCache: 'none',
    });
    swRegistration = reg;
    state.swStatus = 'ready';

    if (reg.active) {
      const v = await queryWorkerVersion(reg.active);
      if (v) state.swVersion = v;
    }

    if (reg.waiting && navigator.serviceWorker.controller) {
      await markWaitingWorker(reg.waiting);
    }

    reg.addEventListener('updatefound', () => {
      const installing = reg.installing;
      if (!installing) return;
      installing.addEventListener('statechange', () => {
        if (installing.state === 'installed' && navigator.serviceWorker.controller) {
          void markWaitingWorker(installing);
        }
      });
    });

    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (reloadingForUpdate) {
        reloadingForUpdate = false;
        window.location.reload();
      }
    });

    navigator.serviceWorker.addEventListener('message', (event) => {
      const data = event.data;
      if (data?.type === 'SW_ACTIVATED' && data.version && data.version !== '__SW_VERSION__') {
        state.swVersion = String(data.version);
        emit();
      }
    });

    // Periodic background update checks (hourly + on tab revisit)
    if (checkIntervalId !== null) window.clearInterval(checkIntervalId);
    checkIntervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible' && navigator.onLine) {
        void reg.update().catch(() => {});
      }
    }, UPDATE_CHECK_INTERVAL_MS);

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && navigator.onLine) {
        const since = Date.now() - state.lastCheckedAt;
        if (since > 10 * 60 * 1000) {
          state.lastCheckedAt = Date.now();
          void reg.update().catch(() => {});
        }
      }
    });

    emit();
  } catch {
    state.swStatus = 'error';
    emit();
  }
}

export function initPwaClient(): void {
  if (typeof window === 'undefined') return;

  consumeEarlyInstallPrompt();

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredPrompt = event as BeforeInstallPromptEvent;
    state.isInstallable = !state.isInstalled && !state.isStandalone;
    emit();
  });

  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    state.isInstallable = false;
    state.isInstalled = true;
    emit();
  });

  try {
    const onChange = () => {
      const standalone = detectIsStandalone();
      state.isStandalone = standalone;
      if (standalone) {
        state.isInstalled = true;
        state.isInstallable = false;
      }
      emit();
    };
    for (const query of ['(display-mode: standalone)', '(display-mode: window-controls-overlay)']) {
      const mq = window.matchMedia(query);
      if (typeof mq.addEventListener === 'function') mq.addEventListener('change', onChange);
    }
  } catch {
    // ignore
  }

  window.addEventListener('online', () => {
    state.isOnline = true;
    emit();
    if (swRegistration) {
      void swRegistration.update().catch(() => {});
    }
  });

  window.addEventListener('offline', () => {
    state.isOnline = false;
    emit();
  });

  const boot = () => {
    syncDomIndicators(getPwaState());
    void registerServiceWorker();
  };

  if (document.readyState === 'complete') {
    boot();
  } else {
    window.addEventListener('load', boot, { once: true });
    if (document.readyState !== 'loading') {
      syncDomIndicators(getPwaState());
    } else {
      document.addEventListener('DOMContentLoaded', () => syncDomIndicators(getPwaState()), { once: true });
    }
  }
}

declare global {
  interface Window {
    __TT_DEFERRED_INSTALL_PROMPT__?: BeforeInstallPromptEvent;
    TTDailyBanner?: {
      showUpdate?: (info: { waitingVersion: string; currentVersion: string }) => void;
      clearUpdate?: () => void;
    };
    TTPWA?: {
      getState: typeof getPwaState;
      getCacheStatus: typeof getCacheStatus;
      subscribe: typeof subscribePwa;
      promptInstall: typeof promptInstall;
      checkForUpdate: typeof checkForUpdate;
      applyUpdate: typeof applyUpdate;
      dismissUpdateBanner: typeof dismissUpdateBanner;
      openIOSGuide: typeof openIOSGuide;
      closeIOSGuide: typeof closeIOSGuide;
      triggerUpdateBannerPreview: typeof triggerUpdateBannerPreview;
      syncUI: () => void;
    };
  }
}

if (typeof window !== 'undefined') {
  window.TTPWA = {
    getState: getPwaState,
    getCacheStatus,
    subscribe: subscribePwa,
    promptInstall,
    checkForUpdate,
    applyUpdate,
    dismissUpdateBanner,
    openIOSGuide,
    closeIOSGuide,
    triggerUpdateBannerPreview,
    syncUI: () => syncDomIndicators(getPwaState()),
  };
  initPwaClient();
}
