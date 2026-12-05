import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { APP_VERSION_META } from '../src/version.ts';

function createMockElement() {
  const classes = new Set<string>();
  const attrs = new Map<string, string>();
  return {
    hidden: true,
    textContent: '',
    offsetWidth: 0,
    classList: {
      add(...names: string[]) {
        names.forEach((n) => classes.add(n));
      },
      remove(...names: string[]) {
        names.forEach((n) => classes.delete(n));
      },
      toggle(name: string, force?: boolean) {
        if (force === undefined) {
          if (classes.has(name)) {
            classes.delete(name);
            return false;
          }
          classes.add(name);
          return true;
        }
        if (force) classes.add(name);
        else classes.delete(name);
        return force;
      },
      contains(name: string) {
        return classes.has(name);
      },
    },
    setAttribute(k: string, v: string) {
      attrs.set(k, v);
    },
    getAttribute(k: string) {
      return attrs.get(k) ?? null;
    },
  };
}

function loadDailyBannerModule(opts: { autoplayRejects?: boolean } = {}) {
  const html = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
  const match = html.match(/<script type="text\/plain" id="tt-main">([\s\S]*?)<\/script>/);
  assert.ok(match && match[1], 'Không tìm thấy #tt-main trong index.html');
  const src = match[1];
  const start = src.indexOf('/* === DAILY FIRST-VISIT SLIDE-IN BANNER');
  assert.ok(start >= 0, 'Không tìm thấy khối DAILY FIRST-VISIT SLIDE-IN BANNER');
  const snippet = src.slice(start).replace('initDailyFeatureBanner();', '');

  const storage = new Map<string, string>();
  const banner = createMockElement();
  const toggle = createMockElement();
  const body = createMockElement();
  const hint = createMockElement();
  const verEl = createMockElement();
  const soundBtn = createMockElement();
  const guideBtn = createMockElement();
  const guideSearchInput = { value: '', focused: false, focus() { this.focused = true; } };

  const docListeners = new Map<string, Set<(e: unknown) => void>>();
  let playCalls = 0;
  let lastAudioSrc = '';
  let guideOpened = false;
  let renderedGuideQuery: string | null = null;
  let rejectOnce = !!opts.autoplayRejects;

  class MockAudio {
    src: string;
    preload = '';
    volume = 1;
    currentTime = 0;
    constructor(src: string) {
      this.src = src;
      lastAudioSrc = src;
    }
    play() {
      playCalls += 1;
      if (rejectOnce) {
        rejectOnce = false;
        return Promise.reject(new Error('NotAllowedError'));
      }
      return Promise.resolve();
    }
  }

  const win: Record<string, unknown> = {};
  const ctx = vm.createContext({
    APP_VERSION: APP_VERSION_META.version,
    Audio: MockAudio,
    window: win,
    document: {
      body: { classList: { contains: () => false } },
      addEventListener(type: string, fn: (e: unknown) => void) {
        const set = docListeners.get(type) || new Set();
        set.add(fn);
        docListeners.set(type, set);
      },
      removeEventListener(type: string, fn: (e: unknown) => void) {
        docListeners.get(type)?.delete(fn);
      },
    },
    localStorage: {
      getItem: (k: string) => storage.get(k) ?? null,
      setItem: (k: string, v: string) => {
        storage.set(k, String(v));
      },
      removeItem: (k: string) => {
        storage.delete(k);
      },
    },
    $: (sel: string) => {
      if (sel === '#dailyFeatureBanner') return banner;
      if (sel === '#dailyBannerToggle') return toggle;
      if (sel === '#dailyBannerBody') return body;
      if (sel === '#dailyBannerHintText') return hint;
      if (sel === '#dailyBannerVer') return verEl;
      if (sel === '#dailyBannerSoundBtn') return soundBtn;
      if (sel === '#guideQuickBtn') return guideBtn;
      if (sel === '#guideSearchInput') return guideSearchInput;
      return null;
    },
    requestAnimationFrame: (fn: () => void) => fn(),
    setTimeout: (fn: () => void) => {
      fn();
      return 1;
    },
    clearTimeout: () => {},
    setHomeToolsOpen: () => {},
    openGuideModal: () => {
      guideOpened = true;
    },
    renderGuideModal: (q: string) => {
      renderedGuideQuery = q;
    },
    hasBlockingModalForPeek: () => false,
  });

  vm.runInContext(
    `${snippet}\nthis.api = { DAILY_BANNER_STORAGE_KEY, DAILY_BANNER_AUDIO_SRC, dailyBannerState, dailyBannerDateKey, shouldShowDailyFeatureBanner, showDailyFeatureBanner, toggleDailyFeatureBanner, dismissDailyFeatureBanner, playDailyBannerMeow, openGuideWithLunarQuery };`,
    ctx,
  );

  return {
    html,
    storage,
    banner,
    toggle,
    body,
    hint,
    verEl,
    guideBtn,
    guideSearchInput,
    docListeners,
    getPlayCalls: () => playCalls,
    getLastAudioSrc: () => lastAudioSrc,
    getGuideOpened: () => guideOpened,
    getRenderedGuideQuery: () => renderedGuideQuery,
    api: ctx.api as {
      DAILY_BANNER_STORAGE_KEY: string;
      DAILY_BANNER_AUDIO_SRC: string;
      dailyBannerState: { visible: boolean; expanded: boolean; playedForShow: boolean };
      dailyBannerDateKey: (d?: Date) => string;
      shouldShowDailyFeatureBanner: (d?: Date) => boolean;
      showDailyFeatureBanner: (opts?: { force?: boolean; withSound?: boolean; date?: Date; expanded?: boolean }) => boolean;
      toggleDailyFeatureBanner: () => void;
      dismissDailyFeatureBanner: (immediate?: boolean) => void;
      playDailyBannerMeow: (isManual?: boolean) => Promise<boolean>;
      openGuideWithLunarQuery: (q?: string) => void;
    },
  };
}

async function runTests() {
  let passed = 0;
  const test = async (name: string, fn: () => void | Promise<void>) => {
    await fn();
    console.log(`PASS: ${name}`);
    passed += 1;
  };

  await test('1. Changelog src/version.ts & package.json được cập nhật lên 1.3.14', () => {
    assert.equal(APP_VERSION_META.version, '1.3.14');
    assert.equal(APP_VERSION_META.updatedAt, '2026-12-05');
    const latest = APP_VERSION_META.changelog[0];
    assert.equal(latest.version, '1.3.14');
    const joined = latest.changes.join(' ');
    assert.ok(joined.includes('tháng nhuần') && joined.includes('Dương lịch'));
    assert.ok(joined.includes('meow'));
    const pkg = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'package.json'), 'utf8'));
    assert.equal(pkg.version, '1.3.14');
  });

  await test('2. HTML, CSS trượt ngang & tệp âm thanh meow tồn tại đầy đủ', () => {
    const audioPath = path.resolve(process.cwd(), 'public/assets/aistudio/meow_56156f06.wav');
    assert.ok(fs.existsSync(audioPath), 'Thiếu tệp public/assets/aistudio/meow_56156f06.wav');
    const html = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
    assert.ok(html.includes('<section id="dailyFeatureBanner"'));
    assert.ok(html.includes('/assets/aistudio/meow_56156f06.wav'));
    assert.match(html, /\.daily-banner\{[^}]*translate3d\(calc\(100% \+ 36px\),0,0\)/);
    assert.match(html, /body\.presentation-mode #dailyFeatureBanner\{display:none!important\}/);
    assert.ok(html.includes('header.app-header #guideQuickBtn.is-banner-spotlight'));
  });

  await test('3. Chỉ hiển thị lần đầu trong ngày và tự hiện lại vào ngày hôm sau', async () => {
    const mod = loadDailyBannerModule();
    const day1 = new Date(2026, 11, 5, 9, 0, 0);
    const day1Later = new Date(2026, 11, 5, 18, 30, 0);
    const day2 = new Date(2026, 11, 6, 8, 15, 0);

    assert.equal(mod.api.dailyBannerDateKey(day1), '2026-12-05');
    assert.equal(mod.api.shouldShowDailyFeatureBanner(day1), true);

    const shown1 = mod.api.showDailyFeatureBanner({ date: day1 });
    assert.equal(shown1, true);
    assert.equal(mod.banner.hidden, false);
    assert.equal(mod.banner.classList.contains('is-visible'), true);
    assert.equal(mod.verEl.textContent, 'v1.3.14');
    assert.equal(mod.storage.get(mod.api.DAILY_BANNER_STORAGE_KEY), '2026-12-05');
    assert.equal(mod.getLastAudioSrc(), '/assets/aistudio/meow_56156f06.wav');
    assert.equal(mod.getPlayCalls(), 1);

    assert.equal(mod.api.shouldShowDailyFeatureBanner(day1Later), false);
    assert.equal(mod.api.showDailyFeatureBanner({ date: day1Later }), false);

    assert.equal(mod.api.shouldShowDailyFeatureBanner(day2), true);
    assert.equal(mod.api.showDailyFeatureBanner({ date: day2 }), true);
    assert.equal(mod.storage.get(mod.api.DAILY_BANNER_STORAGE_KEY), '2026-12-06');
  });

  await test('4. Tự đăng ký mở khóa âm thanh khi trình duyệt chặn autoplay', async () => {
    const mod = loadDailyBannerModule({ autoplayRejects: true });
    mod.api.showDailyFeatureBanner({ force: true, withSound: true });
    await Promise.resolve();
    await Promise.resolve();
    assert.equal(mod.getPlayCalls(), 1);
    assert.equal(mod.api.dailyBannerState.playedForShow, false);
    const pointerHandlers = [...(mod.docListeners.get('pointerdown') || [])];
    assert.equal(pointerHandlers.length, 1);

    pointerHandlers[0]({ target: { closest: () => null } });
    await Promise.resolve();
    assert.equal(mod.getPlayCalls(), 2);
    assert.equal(mod.api.dailyBannerState.playedForShow, true);
    assert.equal((mod.docListeners.get('pointerdown') || new Set()).size, 0);
  });

  await test('5. Click expand/collapse banner, spotlight nút (i) & mở thẳng Thông tin với từ khóa', () => {
    const mod = loadDailyBannerModule();
    mod.api.showDailyFeatureBanner({ force: true, withSound: false });
    assert.equal(mod.toggle.getAttribute('aria-expanded'), 'false');
    assert.equal(mod.body.getAttribute('aria-hidden'), 'true');
    assert.equal(mod.guideBtn.classList.contains('is-banner-spotlight'), false);

    mod.api.toggleDailyFeatureBanner();
    assert.equal(mod.banner.classList.contains('is-expanded'), true);
    assert.equal(mod.toggle.getAttribute('aria-expanded'), 'true');
    assert.equal(mod.body.getAttribute('aria-hidden'), 'false');
    assert.equal(mod.guideBtn.classList.contains('is-banner-spotlight'), true);

    mod.api.openGuideWithLunarQuery('tháng 6 nhuần');
    assert.equal(mod.getGuideOpened(), true);
    assert.equal(mod.guideSearchInput.value, 'tháng 6 nhuần');
    assert.equal(mod.getRenderedGuideQuery(), 'tháng 6 nhuần');
    assert.equal(mod.api.dailyBannerState.visible, false);
    assert.equal(mod.guideBtn.classList.contains('is-banner-spotlight'), false);
  });

  console.log(`\nTất cả ${passed} test banner đầu ngày & changelog v1.3.14 đều ĐẠT.`);
}

void runTests();
