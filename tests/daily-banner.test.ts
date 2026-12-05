import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { APP_VERSION_META } from '../src/version.ts';

function createMockElement(id = '') {
  const classes = new Set<string>();
  const attrs = new Map<string, string>();
  const props = new Map<string, string>();
  const listeners = new Map<string, Set<(e: any) => void>>();
  const children = new Set<any>();
  return {
    id,
    hidden: true,
    checked: true,
    textContent: '',
    offsetWidth: 0,
    style: {
      transform: '',
      opacity: '',
      setProperty(k: string, v: string) {
        props.set(k, String(v));
      },
      getPropertyValue(k: string) {
        return props.get(k) ?? '';
      },
    },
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
      attrs.set(k, String(v));
    },
    getAttribute(k: string) {
      return attrs.get(k) ?? null;
    },
    addEventListener(type: string, fn: (e: any) => void) {
      const set = listeners.get(type) || new Set();
      set.add(fn);
      listeners.set(type, set);
    },
    removeEventListener(type: string, fn: (e: any) => void) {
      listeners.get(type)?.delete(fn);
    },
    addChild(child: any) {
      children.add(child);
    },
    contains(target: any) {
      return target === this || children.has(target);
    },
    getListenerCount(type: string) {
      return listeners.get(type)?.size ?? 0;
    },
  };
}

function loadDailyBannerModule(opts: { autoplayRejects?: boolean; docHidden?: boolean; headerBottom?: number } = {}) {
  const html = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
  const match = html.match(/<script type="text\/plain" id="tt-main">([\s\S]*?)<\/script>/);
  assert.ok(match && match[1], 'Không tìm thấy #tt-main trong index.html');
  const src = match[1];

  const notifStart = src.indexOf("const NOTIF_SOUND_KEY='truyenthua-notif-sound';");
  const notifEnd = src.indexOf('function renderSettingsModal(){', notifStart);
  assert.ok(notifStart >= 0 && notifEnd > notifStart, 'Không tìm thấy khối NOTIF_SOUND_KEY');

  const bannerStart = src.indexOf('/* === DAILY FIRST-VISIT SLIDE-IN BANNER');
  assert.ok(bannerStart >= 0, 'Không tìm thấy khối DAILY FIRST-VISIT SLIDE-IN BANNER');
  const bannerSnippet = src.slice(bannerStart).replace('initDailyFeatureBanner();', '');

  const storage = new Map<string, string>();
  const banner = createMockElement('dailyFeatureBanner');
  const toggle = createMockElement('dailyBannerToggle');
  banner.addChild(toggle);
  const body = createMockElement('dailyBannerBody');
  const hint = createMockElement('dailyBannerHintText');
  const verEl = createMockElement('dailyBannerVer');
  const soundBtn = createMockElement('dailyBannerSoundBtn');
  banner.addChild(soundBtn);
  const guideBtn = createMockElement('guideQuickBtn');
  const toolsBtn = createMockElement('homeToolsBtn');
  const toolsPopover = createMockElement('homeToolsPopover');
  toolsPopover.hidden = true;
  const settingSoundChk = createMockElement('settingNotifSound');
  const settingSoundCtrl = createMockElement('settingNotifSoundCtrl');
  const settingSoundState = createMockElement('settingNotifSoundState');
  const headerEl = {
    getBoundingClientRect: () => ({ bottom: opts.headerBottom ?? 56 }),
  };
  const guideSearchInput = { value: '', focused: false, focus() { this.focused = true; } };

  const docListeners = new Map<string, Set<(e: any) => void>>();
  const winListeners = new Map<string, Set<(e: any) => void>>();
  let playCalls = 0;
  let pauseCalls = 0;
  let lastAudioSrc = '';
  let lastAudioVolume = 0;
  let guideOpened = false;
  let renderedGuideQuery: string | null = null;
  let rejectOnce = !!opts.autoplayRejects;
  let docHidden = !!opts.docHidden;
  let flushCalls = 0;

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
      lastAudioVolume = this.volume;
      if (rejectOnce) {
        rejectOnce = false;
        return Promise.reject(new Error('NotAllowedError'));
      }
      return Promise.resolve();
    }
    pause() {
      pauseCalls += 1;
    }
  }

  const win: Record<string, any> = {
    __TT_HYDRATED: {},
    addEventListener(type: string, fn: (e: any) => void) {
      const set = winListeners.get(type) || new Set();
      set.add(fn);
      winListeners.set(type, set);
    },
    removeEventListener(type: string, fn: (e: any) => void) {
      winListeners.get(type)?.delete(fn);
    },
  };

  const doc: Record<string, any> = {
    get hidden() {
      return docHidden;
    },
    body: { classList: { contains: () => false } },
    activeElement: null,
    addEventListener(type: string, fn: (e: any) => void) {
      const set = docListeners.get(type) || new Set();
      set.add(fn);
      docListeners.set(type, set);
    },
    removeEventListener(type: string, fn: (e: any) => void) {
      docListeners.get(type)?.delete(fn);
    },
  };

  const ctx = vm.createContext({
    APP_VERSION: APP_VERSION_META.version,
    Audio: MockAudio,
    window: win,
    document: doc,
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
      if (sel === '#homeToolsBtn') return toolsBtn;
      if (sel === '#homeToolsPopover') return toolsPopover;
      if (sel === '#settingNotifSound') return settingSoundChk;
      if (sel === '#settingNotifSoundCtrl') return settingSoundCtrl;
      if (sel === '#settingNotifSoundState') return settingSoundState;
      if (sel === 'header.app-header') return headerEl;
      if (sel === '#guideSearchInput') return guideSearchInput;
      return null;
    },
    ttdOn: () => true,
    ttdFlush: () => {
      flushCalls += 1;
    },
    requestAnimationFrame: (fn: () => void) => {
      fn();
      return 1;
    },
    cancelAnimationFrame: () => {},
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
    `${src.slice(notifStart, notifEnd)}\n${bannerSnippet}\nthis.api = { NOTIF_SOUND_KEY, DAILY_BANNER_STORAGE_KEY, DAILY_BANNER_AUDIO_SRC, dailyBannerState, isNotifSoundEnabled, setNotifSoundEnabled, dailyBannerDateKey, shouldShowDailyFeatureBanner, showDailyFeatureBanner, toggleDailyFeatureBanner, dismissDailyFeatureBanner, playDailyBannerMeow, openGuideWithLunarQuery, initDailyFeatureBanner, syncDailyBannerPosition };`,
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
    soundBtn,
    guideBtn,
    toolsBtn,
    settingSoundChk,
    settingSoundCtrl,
    settingSoundState,
    guideSearchInput,
    docListeners,
    winListeners,
    setDocHidden: (v: boolean) => {
      docHidden = v;
    },
    dispatchDoc(type: string, event: any) {
      for (const fn of [...(docListeners.get(type) || [])]) fn(event);
    },
    getPlayCalls: () => playCalls,
    getPauseCalls: () => pauseCalls,
    getLastAudioSrc: () => lastAudioSrc,
    getLastAudioVolume: () => lastAudioVolume,
    getGuideOpened: () => guideOpened,
    getRenderedGuideQuery: () => renderedGuideQuery,
    getFlushCalls: () => flushCalls,
    api: ctx.api as any,
  };
}

async function runTests() {
  let passed = 0;
  const test = async (name: string, fn: () => void | Promise<void>) => {
    await fn();
    console.log(`PASS: ${name}`);
    passed += 1;
  };

  await test('1. Changelog v1.3.14 & package.json đồng bộ (góc phải trên, meow x2, cài đặt âm thanh)', () => {
    assert.equal(APP_VERSION_META.version, '1.3.14');
    assert.equal(APP_VERSION_META.updatedAt, '2026-12-05');
    const latest = APP_VERSION_META.changelog[0];
    assert.equal(latest.version, '1.3.14');
    const joined = latest.changes.join(' ');
    assert.ok(joined.includes('tháng nhuần') && joined.includes('Dương lịch'));
    assert.ok(joined.includes('góc phải trên') && joined.includes('meow') && joined.includes('Âm thanh thông báo'));
    const pkg = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'package.json'), 'utf8'));
    assert.equal(pkg.version, '1.3.14');
  });

  await test('2. Markup <section>, CSS góc phải trên, tệp meow & công tắc Cài đặt tồn tại đầy đủ', () => {
    const audioPath = path.resolve(process.cwd(), 'public/assets/aistudio/meow_56156f06.wav');
    assert.ok(fs.existsSync(audioPath), 'Thiếu tệp public/assets/aistudio/meow_56156f06.wav');
    const html = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
    assert.ok(html.includes('<section id="dailyFeatureBanner"'));
    assert.ok(html.includes('/assets/aistudio/meow_56156f06.wav'));
    assert.match(html, /\.daily-banner\{[^}]*top:var\(--daily-banner-top/);
    assert.match(html, /\.daily-banner\{[^}]*right:calc\(18px/);
    assert.match(html, /\.daily-banner\{[^}]*translate3d\(calc\(100% \+ 36px\),0,0\)/);
    assert.doesNotMatch(html, /body\.home \.daily-banner\{bottom:/);
    assert.match(html, /body\.presentation-mode #dailyFeatureBanner\{display:none!important\}/);
    assert.ok(html.includes('id="settingNotifSound" role="switch"'));
    assert.ok(html.includes('header.app-header #guideQuickBtn.is-banner-spotlight'));
  });

  await test('3. Hiện lần đầu mỗi ngày, tự canh top theo header & phát meow lần 1 -> click mở phát meow lần 2', async () => {
    const mod = loadDailyBannerModule({ headerBottom: 62 });
    const day1 = new Date(2026, 11, 5, 9, 0, 0);
    const day1Later = new Date(2026, 11, 5, 18, 30, 0);
    const day2 = new Date(2026, 11, 6, 8, 15, 0);

    assert.equal(mod.api.isNotifSoundEnabled(), true, 'Mặc định âm thanh thông báo phải BẬT (ON)');
    assert.equal(mod.api.showDailyFeatureBanner({ date: day1 }), true);
    assert.equal(mod.banner.hidden, false);
    assert.equal(mod.banner.classList.contains('is-visible'), true);
    assert.equal(mod.banner.style.getPropertyValue('--daily-banner-top'), '72px');
    assert.equal(mod.getLastAudioSrc(), '/assets/aistudio/meow_56156f06.wav');
    assert.equal(mod.getPlayCalls(), 1, 'Xuất hiện phải phát meow lần 1');
    assert.equal(mod.getLastAudioVolume(), 0.62);

    // Click expand -> Meow lần 2
    mod.api.toggleDailyFeatureBanner();
    await Promise.resolve();
    assert.equal(mod.banner.classList.contains('is-expanded'), true);
    assert.equal(mod.guideBtn.classList.contains('is-banner-spotlight'), true);
    assert.equal(mod.toolsBtn.classList.contains('is-banner-spotlight'), true);
    assert.equal(mod.getPlayCalls(), 2, 'Click mở banner phải phát meow lần 2');
    assert.equal(mod.getLastAudioVolume(), 0.74);

    // Click collapse -> thu gọn êm, không phát thừa
    mod.api.toggleDailyFeatureBanner();
    assert.equal(mod.banner.classList.contains('is-expanded'), false);
    assert.equal(mod.getPlayCalls(), 2);

    // Cùng ngày không hiện lại, sang ngày mới tự hiện lại
    assert.equal(mod.api.shouldShowDailyFeatureBanner(day1Later), false);
    assert.equal(mod.api.showDailyFeatureBanner({ date: day1Later }), false);
    assert.equal(mod.api.shouldShowDailyFeatureBanner(day2), true);
  });

  await test('4. Esc (kể cả khi đang mở rộng), nút X & click ngoại vi đều trượt banner vô lại + dọn listener', () => {
    const mod = loadDailyBannerModule();

    // 4a. Click bên trong KHÔNG đóng banner; click bên ngoài ĐÓNG ngay & dừng audio
    mod.api.showDailyFeatureBanner({ force: true, withSound: true });
    assert.equal(mod.api.dailyBannerState.visible, true);
    assert.ok((mod.docListeners.get('pointerdown')?.size ?? 0) >= 1);

    mod.dispatchDoc('pointerdown', { button: 0, pointerType: 'mouse', target: mod.toggle });
    assert.equal(mod.api.dailyBannerState.visible, true, 'Click trong banner không được đóng');

    const outsideEl = createMockElement('outsideCanvas');
    mod.dispatchDoc('pointerdown', { button: 0, pointerType: 'mouse', target: outsideEl });
    assert.equal(mod.api.dailyBannerState.visible, false, 'Click ngoại vi phải trượt banner vô lại');
    assert.equal(mod.banner.hidden, true);
    assert.equal(mod.getPauseCalls(), 1);
    assert.equal(mod.docListeners.get('pointerdown')?.size ?? 0, 0, 'Phải gỡ listener pointerdown sau khi đóng');
    assert.equal(mod.winListeners.get('resize')?.size ?? 0, 0, 'Phải gỡ listener resize sau khi đóng');

    // 4b. Esc khi đang expand vẫn trượt banner vô lại ngay
    mod.api.showDailyFeatureBanner({ force: true, withSound: false, expanded: true });
    assert.equal(mod.api.dailyBannerState.expanded, true);
    mod.dispatchDoc('keydown', { key: 'Escape' });
    assert.equal(mod.api.dailyBannerState.visible, false, 'Esc phải trượt banner vô lại ngay cả khi đang mở rộng');
    assert.equal(mod.guideBtn.classList.contains('is-banner-spotlight'), false);
  });

  await test('5. Cài đặt ON/OFF âm thanh thông báo (mặc định ON) đồng bộ UI, tắt tiếng & lưu trữ bền vững', async () => {
    const mod = loadDailyBannerModule();
    assert.equal(mod.api.isNotifSoundEnabled(), true);

    mod.api.setNotifSoundEnabled(false);
    assert.equal(mod.api.isNotifSoundEnabled(), false);
    assert.equal(mod.storage.get(mod.api.NOTIF_SOUND_KEY), '0');
    assert.equal(mod.settingSoundChk.checked, false);
    assert.equal(mod.settingSoundCtrl.classList.contains('is-on'), false);
    assert.equal(mod.settingSoundState.textContent, 'Tắt');
    assert.equal(mod.soundBtn.classList.contains('is-muted'), true);
    assert.ok(mod.getFlushCalls() >= 1);

    // Khi OFF: xuất hiện và click đều KHÔNG phát âm thanh
    mod.api.showDailyFeatureBanner({ force: true, withSound: true });
    mod.api.toggleDailyFeatureBanner();
    assert.equal(mod.getPlayCalls(), 0, 'Khi tắt âm thanh thông báo, banner không được tự phát meow');

    // Nút Nghe thử (forceSound: true) vẫn phát để kiểm tra loa
    await mod.api.playDailyBannerMeow({ manual: true, reason: 'preview', forceSound: true });
    assert.equal(mod.getPlayCalls(), 1);

    // Bật lại ON -> xuất hiện & click phát lại đầy đủ
    mod.api.setNotifSoundEnabled(true);
    assert.equal(mod.storage.get(mod.api.NOTIF_SOUND_KEY), '1');
    assert.equal(mod.soundBtn.classList.contains('is-muted'), false);
    mod.api.showDailyFeatureBanner({ force: true, withSound: true });
    assert.equal(mod.getPlayCalls(), 2);
    mod.api.toggleDailyFeatureBanner();
    assert.equal(mod.getPlayCalls(), 3);
  });

  await test('6. Chặn autoplay: retry sạch trên phím hợp lệ, không phát ma khi click ngoại vi/Esc', async () => {
    const mod = loadDailyBannerModule({ autoplayRejects: true });
    mod.api.showDailyFeatureBanner({ force: true, withSound: true });
    await Promise.resolve();
    await Promise.resolve();
    assert.equal(mod.getPlayCalls(), 1);
    assert.equal(mod.api.dailyBannerState.playedForShow, false);

    // Nhấn phím Tab -> mở khóa & phát lại meow ngay (không bị debounce chặn)
    mod.dispatchDoc('keydown', { type: 'keydown', key: 'Tab', target: {} });
    await Promise.resolve();
    assert.equal(mod.getPlayCalls(), 2);
    assert.equal(mod.api.dailyBannerState.playedForShow, true);

    // Trường hợp khác: bị chặn autoplay rồi user click ngoại vi đóng -> KHÔNG phát tiếng ma
    const mod2 = loadDailyBannerModule({ autoplayRejects: true });
    mod2.api.showDailyFeatureBanner({ force: true, withSound: true });
    await Promise.resolve();
    await Promise.resolve();
    assert.equal(mod2.getPlayCalls(), 1);
    mod2.dispatchDoc('pointerdown', { type: 'pointerdown', button: 0, pointerType: 'mouse', target: createMockElement('bg') });
    await Promise.resolve();
    assert.equal(mod2.api.dailyBannerState.visible, false);
    assert.equal(mod2.getPlayCalls(), 1, 'Không được phát meow ma khi người dùng click ngoại vi để đóng');
  });

  await test('7. Hoãn hiển thị khi tab đang ẩn (background tab) và mở thẳng Thông tin với từ khóa', () => {
    const mod = loadDailyBannerModule({ docHidden: true });
    mod.api.initDailyFeatureBanner();
    assert.equal(mod.api.dailyBannerState.visible, false, 'Không hiện banner khi tab đang ẩn');

    mod.setDocHidden(false);
    mod.dispatchDoc('visibilitychange', {});
    assert.equal(mod.api.dailyBannerState.visible, true, 'Tự hiện khi người dùng quay lại tab');

    mod.api.openGuideWithLunarQuery('tháng 6 nhuần');
    assert.equal(mod.getGuideOpened(), true);
    assert.equal(mod.guideSearchInput.value, 'tháng 6 nhuần');
    assert.equal(mod.getRenderedGuideQuery(), 'tháng 6 nhuần');
    assert.equal(mod.api.dailyBannerState.visible, false);
  });

  console.log(`\nTất cả ${passed} test banner góc phải trên, meow x2 & cài đặt âm thanh đều ĐẠT.`);
}

void runTests();
