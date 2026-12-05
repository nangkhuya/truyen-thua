import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

function loadI18nTestHarness() {
  const html = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
  const match = html.match(/<script type="text\/plain" id="tt-main">([\s\S]*?)<\/script>/);
  assert.ok(match && match[1], 'Không tìm thấy #tt-main trong index.html');
  const src = match[1];

  // Verify full #tt-main parses cleanly as JS
  new Function(src);

  const i18nStart = src.indexOf("const APP_LANG_KEY='truyenthua-app-lang';");
  const i18nEnd = src.indexOf('function presentationLifeText(', i18nStart);
  assert.ok(i18nStart >= 0 && i18nEnd > i18nStart, 'Không tìm thấy khối i18n trong #tt-main');

  const settingsStart = src.indexOf('function renderSettingsModal(){');
  const settingsEnd = src.indexOf('function openSettingsModal(){', settingsStart);
  assert.ok(settingsStart >= 0 && settingsEnd > settingsStart, 'Không tìm thấy renderSettingsModal trong #tt-main');

  interface StubNode {
    nodeType: number;
    tagName: string;
    className: string;
    children: StubNode[];
    childNodes: Array<{ nodeType: number; nodeValue?: string; parentElement?: unknown }>;
    parentElement: unknown;
    dataset: Record<string, string>;
    _classList: Set<string>;
    classList: {
      contains: (c: string) => boolean;
      add: (c: string) => void;
      remove: (c: string) => void;
      toggle: (c: string, force?: boolean) => void;
    };
    hasAttribute: (k: string) => boolean;
    getAttribute: (k: string) => string | null;
    setAttribute: (k: string, v: string) => void;
    closest: (sel: string) => StubNode | null;
    innerHTML: string;
    textContent: string;
  }

  const createStubNode = (tagName = 'DIV'): StubNode => {
    const attrs = new Map<string, string>();
    const node: StubNode = {
      nodeType: 1,
      tagName,
      className: '',
      children: [],
      childNodes: [],
      parentElement: null,
      dataset: {},
      _classList: new Set<string>(),
      classList: {
        contains: (c: string) => node._classList.has(c),
        add: (c: string) => { node._classList.add(c); },
        remove: (c: string) => { node._classList.delete(c); },
        toggle: (c: string, force?: boolean) => {
          if (force === undefined) {
            if (node._classList.has(c)) node._classList.delete(c);
            else node._classList.add(c);
          } else if (force) node._classList.add(c);
          else node._classList.delete(c);
        }
      },
      hasAttribute: (k: string) => attrs.has(k),
      getAttribute: (k: string) => (attrs.has(k) ? attrs.get(k)! : null),
      setAttribute: (k: string, v: string) => { attrs.set(k, String(v)); },
      closest: (sel: string) => {
        if (sel.includes('.settings-lang-btn') && node._classList.has('settings-lang-btn')) return node;
        if (sel.includes('.pn-name') && node._classList.has('pn-name')) return node;
        if (sel.includes('.mini') && node._classList.has('mini')) return node;
        return null;
      },
      innerHTML: '',
      textContent: ''
    };
    return node;
  };

  const store = new Map<string, string>();
  const settingBody = createStubNode('DIV');
  const settingModal = createStubNode('DIV');
  const toastLog: string[] = [];

  const docRoot = { lang: 'vi' };
  const docBody = createStubNode('BODY');
  docBody.classList.add('home');

  const elementsBySelector: Record<string, ReturnType<typeof createStubNode>> = {
    '#settingBody': settingBody,
    '#settingm': settingModal
  };

  const documentStub = {
    documentElement: docRoot,
    body: docBody,
    title: 'Truyền thừa tông môn',
    createTreeWalker: (start: unknown) => {
      const nodes: Array<{ nodeType: number; nodeValue?: string; parentElement?: unknown }> = [];
      const walk = (n: any) => {
        if (!n) return;
        if (n !== start) nodes.push(n);
        if (Array.isArray(n.childNodes)) {
          for (const child of n.childNodes) walk(child);
        }
      };
      walk(start);
      let idx = 0;
      return {
        nextNode: () => (idx < nodes.length ? nodes[idx++] : null)
      };
    }
  };

  const ctx = vm.createContext({
    window: { __TT_HYDRATED: {} },
    document: documentStub,
    navigator: { storage: {} },
    localStorage: {
      getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
      setItem: (k: string, v: string) => { store.set(k, String(v)); },
      removeItem: (k: string) => { store.delete(k); }
    },
    $: (sel: string) => elementsBySelector[sel] || null,
    esc: (v: unknown) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'),
    syncAppTheme: () => {},
    cur: null,
    appTheme: 'default',
    treeColorMode: 'branch',
    treeEdgeStyle: 'ortho',
    cardSizeMode: 'auto',
    siblingGroupThreshold: 6,
    pinGenerationLabels: false,
    treeLegendVisible: true,
    miniMapVisible: true,
    treeBottomBarOpen: false,
    advBottomBarOpen: false,
    showEvidence: true,
    photoMaxEdge: 160,
    ttdS: { abLast: 0, persisted: false },
    DRIVE_ICON_HTML: '<svg></svg>',
    BACKUP_WEEKDAYS: ['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'],
    loadBackupPlan: () => ({ freq: 'weekly', weekday: 0, monthDay: 1, autoSnapshot: true, remindDownload: true, lastDownloadAt: 0, lastSnapshotAt: 0 }),
    abCfg: () => ({ on: true, min: 30 }),
    nextScheduledDate: () => new Date('2026-12-10T00:00:00Z'),
    isLineLocked: () => false,
    lineHasPassword: () => false,
    isNewLineGuideEnabled: () => true,
    recoveryDate: () => '05/12/2026',
    gdHasCloudServer: () => false,
    toast: (msg: string) => { toastLog.push(msg); },
    homeDraw: () => {},
    setHomeHeading: () => {}
  });

  const code = [
    src.slice(i18nStart, i18nEnd),
    src.slice(settingsStart, settingsEnd),
    'this.api = { APP_LANG_KEY, APP_LANGS, normalizeAppLang, UI_I18N_EN, UI_I18N_ZH_HANT, UI_I18N_ZH_HANS, getAppLang: () => appLang, setAppLang, applyAppLanguage, translateUiStr, ttUiText, translateTextNode, translateElementAttrs, translateDomSubtree, renderSettingsModal };'
  ].join('\n');

  vm.runInContext(code, ctx);
  return {
    html,
    src,
    store,
    docRoot,
    docBody,
    documentStub,
    settingBody,
    toastLog,
    createStubNode,
    api: ctx.api as {
      APP_LANG_KEY: string;
      APP_LANGS: string[];
      normalizeAppLang: (raw: string) => 'vi' | 'en' | 'zh-Hant' | 'zh-Hans';
      UI_I18N_EN: Record<string, string>;
      UI_I18N_ZH_HANT: Record<string, string>;
      UI_I18N_ZH_HANS: Record<string, string>;
      getAppLang: () => 'vi' | 'en' | 'zh-Hant' | 'zh-Hans';
      setAppLang: (lang: string) => void;
      applyAppLanguage: (root?: unknown) => void;
      translateUiStr: (raw: string) => string;
      ttUiText: (vi: string, en?: string, zhHant?: string, zhHans?: string) => string;
      translateTextNode: (node: unknown) => void;
      translateElementAttrs: (el: unknown) => void;
      translateDomSubtree: (root: unknown) => void;
      renderSettingsModal: () => void;
    }
  };
}

// 1. Default Vietnamese mode, dictionary parity & Settings modal language toggle markup
{
  const { html, src, api, settingBody, docRoot, store } = loadI18nTestHarness();
  assert.equal(api.getAppLang(), 'vi');
  assert.equal(docRoot.lang, 'vi');
  assert.deepEqual([...api.APP_LANGS], ['vi', 'en', 'zh-Hant', 'zh-Hans']);
  assert.equal(api.normalizeAppLang('zh-TW'), 'zh-Hant');
  assert.equal(api.normalizeAppLang('classical'), 'zh-Hant');
  assert.equal(api.normalizeAppLang('zh-CN'), 'zh-Hans');
  assert.equal(api.normalizeAppLang('zh'), 'zh-Hans');
  assert.match(html, /class="settings-lang-switch" id="settingAppLangToggle"/);
  assert.match(src, /else if\(a==='setAppLang'\)\{setAppLang\(b\.dataset\.lang\)\}/);
  assert.match(src, /function toast\(msg,type\)\{const t=\$\('#toast'\);t\.textContent=typeof ttUiText==='function'\?ttUiText\(msg\):msg;/);
  assert.match(src, /genMatch=genText\.match\(\/\^\(\?:\(\?:đời\\s\*\(\?:thứ\\s\*\)\?\)\|\(\?:gen\(\?:eration\)\?\\s\*\)\|\(\?:第\\s\*\)\)\?\(\\d\+\)\(\?:\\s\*\[世代\]\)\?\$\/i\)/);

  // Key parity across EN, Classical/Traditional ZH-Hant, and Simplified ZH-Hans
  for (const key of Object.keys(api.UI_I18N_EN)) {
    assert.ok(Object.prototype.hasOwnProperty.call(api.UI_I18N_ZH_HANT, key), `UI_I18N_ZH_HANT thiếu khóa: ${key}`);
    assert.ok(Object.prototype.hasOwnProperty.call(api.UI_I18N_ZH_HANS, key), `UI_I18N_ZH_HANS thiếu khóa: ${key}`);
  }

  api.renderSettingsModal();
  assert.ok(settingBody.innerHTML.includes('id="settingAppLangToggle"'));
  assert.ok(settingBody.innerHTML.includes('id="settingLangViBtn" class="settings-lang-btn is-active" data-a="setAppLang" data-lang="vi" aria-pressed="true"'));
  assert.ok(settingBody.innerHTML.includes('id="settingLangEnBtn" class="settings-lang-btn" data-a="setAppLang" data-lang="en" aria-pressed="false"'));
  assert.ok(settingBody.innerHTML.includes('id="settingLangZhHantBtn" class="settings-lang-btn" data-a="setAppLang" data-lang="zh-Hant" aria-pressed="false"'));
  assert.ok(settingBody.innerHTML.includes('id="settingLangZhHansBtn" class="settings-lang-btn" data-a="setAppLang" data-lang="zh-Hans" aria-pressed="false"'));
  assert.equal(store.get(api.APP_LANG_KEY), undefined);
}

// 2. Switching across vi -> en -> zh-Hant -> zh-Hans -> vi updates state, persistence, translations, and restores cleanly
{
  const { api, settingBody, docRoot, documentStub, store, toastLog, createStubNode } = loadI18nTestHarness();

  const uiButton = createStubNode('BUTTON');
  uiButton.setAttribute('title', 'Giao diện Mặc định · nhấn để chuyển sang old');
  uiButton.setAttribute('aria-label', 'Cài đặt');
  const uiButtonText = { nodeType: 3, nodeValue: 'Cài đặt', parentElement: uiButton };
  uiButton.childNodes.push(uiButtonText);

  const searchInput = createStubNode('INPUT');
  searchInput.setAttribute('placeholder', 'Tìm tên, chùa, tịnh thất, quê quán, quốc gia…');

  const userProfileName = createStubNode('DIV');
  userProfileName._classList.add('pn-name');
  const userProfileText = { nodeType: 3, nodeValue: 'Thích Minh Tâm', parentElement: userProfileName };
  userProfileName.childNodes.push(userProfileText);

  const langBtn = createStubNode('BUTTON');
  langBtn._classList.add('settings-lang-btn');
  const langBtnText = { nodeType: 3, nodeValue: '繁體・文言', parentElement: langBtn };
  langBtn.childNodes.push(langBtnText);

  const mainContainer = createStubNode('DIV');
  mainContainer.childNodes.push(uiButton, searchInput, userProfileName, langBtn);

  // Switch to English
  api.setAppLang('en');
  assert.equal(api.getAppLang(), 'en');
  assert.equal(store.get(api.APP_LANG_KEY), 'en');
  assert.equal(docRoot.lang, 'en');
  assert.equal(documentStub.title, 'Monastic Lineage Studio');
  assert.equal(toastLog.at(-1), 'Interface language switched to English');

  api.renderSettingsModal();
  assert.ok(settingBody.innerHTML.includes('Interface Language / Ngôn ngữ'));
  assert.ok(settingBody.innerHTML.includes('id="settingLangEnBtn" class="settings-lang-btn is-active" data-a="setAppLang" data-lang="en" aria-pressed="true"'));

  api.applyAppLanguage(mainContainer);
  assert.equal(uiButtonText.nodeValue, 'Settings');
  assert.equal(uiButton.getAttribute('title'), 'Theme: Default · click to switch to old');
  assert.equal(uiButton.getAttribute('aria-label'), 'Settings');
  assert.equal(searchInput.getAttribute('placeholder'), 'Search names, temples, hermitages, hometowns, countries…');
  assert.equal(userProfileText.nodeValue, 'Thích Minh Tâm');
  assert.equal(langBtnText.nodeValue, '繁體・文言');

  // Switch directly from English -> Classical / Traditional Chinese (zh-Hant)
  api.setAppLang('zh-Hant');
  assert.equal(api.getAppLang(), 'zh-Hant');
  assert.equal(store.get(api.APP_LANG_KEY), 'zh-Hant');
  assert.equal(docRoot.lang, 'zh-Hant');
  assert.equal(documentStub.title, '宗門傳承錄');
  assert.equal(toastLog.at(-1), '介面語言已切換為繁體・文言');

  api.renderSettingsModal();
  assert.ok(settingBody.innerHTML.includes('介面語言 / Language'));
  assert.ok(settingBody.innerHTML.includes('id="settingLangZhHantBtn" class="settings-lang-btn is-active" data-a="setAppLang" data-lang="zh-Hant" aria-pressed="true"'));

  api.applyAppLanguage(mainContainer);
  assert.equal(uiButtonText.nodeValue, '系統設置');
  assert.equal(uiButton.getAttribute('aria-label'), '系統設置');
  assert.equal(uiButton.getAttribute('title'), '版面：默認 · 點擊切換至 old');
  assert.equal(searchInput.getAttribute('placeholder'), '檢尋法名、寺院、靜室、籍貫、國別…');
  assert.equal(userProfileText.nodeValue, 'Thích Minh Tâm');
  assert.equal(langBtnText.nodeValue, '繁體・文言');

  assert.equal(api.translateUiStr('Đời thứ 4'), '第4世');
  assert.equal(api.translateUiStr('12 vị · 5 đời'), '12 位 · 5 世');
  assert.equal(api.translateUiStr('Ẩn 8 mục'), '隱去 8 條');
  assert.equal(api.translateUiStr('Đâm chồi'), '萌芽宗圖');

  // Switch directly from zh-Hant -> Simplified Chinese (zh-Hans)
  api.setAppLang('zh-Hans');
  assert.equal(api.getAppLang(), 'zh-Hans');
  assert.equal(store.get(api.APP_LANG_KEY), 'zh-Hans');
  assert.equal(docRoot.lang, 'zh-Hans');
  assert.equal(documentStub.title, '宗门传承录');
  assert.equal(toastLog.at(-1), '界面语言已切换为简体中文');

  api.renderSettingsModal();
  assert.ok(settingBody.innerHTML.includes('界面语言 / Language'));
  assert.ok(settingBody.innerHTML.includes('id="settingLangZhHansBtn" class="settings-lang-btn is-active" data-a="setAppLang" data-lang="zh-Hans" aria-pressed="true"'));

  api.applyAppLanguage(mainContainer);
  assert.equal(uiButtonText.nodeValue, '设置');
  assert.equal(uiButton.getAttribute('aria-label'), '设置');
  assert.equal(uiButton.getAttribute('title'), '主题：默认 · 点击切换至 old');
  assert.equal(searchInput.getAttribute('placeholder'), '搜索法名、寺院、静室、籍贯、国家…');

  assert.equal(api.translateUiStr('Đời thứ 4'), '第4世');
  assert.equal(api.translateUiStr('12 vị · 5 đời'), '12 位 · 5 世');
  assert.equal(api.translateUiStr('Ẩn 8 mục'), '隐藏 8 项');
  assert.equal(api.translateUiStr('Đâm chồi'), '萌芽宗谱树');

  // Dynamic update to an already-tracked element attribute & text node while in zh-Hans
  uiButton.setAttribute('title', 'Giao diện old · nhấn để chuyển sang mint');
  api.translateElementAttrs(uiButton);
  assert.equal(uiButton.getAttribute('title'), '主题：old · 点击切换至 mint');

  uiButtonText.nodeValue = 'Đang lưu…';
  api.translateTextNode(uiButtonText);
  assert.equal(uiButtonText.nodeValue, '正在保存…');

  // Switch back to Vietnamese
  api.setAppLang('vi');
  assert.equal(api.getAppLang(), 'vi');
  assert.equal(store.get(api.APP_LANG_KEY), 'vi');
  assert.equal(docRoot.lang, 'vi');
  assert.equal(documentStub.title, 'Truyền thừa tông môn');
  assert.equal(toastLog.at(-1), 'Đã chuyển giao diện sang Tiếng Việt');

  api.applyAppLanguage(mainContainer);
  assert.equal(uiButtonText.nodeValue, 'Đang lưu…');
  assert.equal(uiButton.getAttribute('title'), 'Giao diện old · nhấn để chuyển sang mint');
  assert.equal(searchInput.getAttribute('placeholder'), 'Tìm tên, chùa, tịnh thất, quê quán, quốc gia…');
  assert.equal(userProfileText.nodeValue, 'Thích Minh Tâm');
}

// 3. Generation parser accepts Vietnamese, English, and Chinese formats
{
  const genRegex = /^(?:(?:đời\s*(?:thứ\s*)?)|(?:gen(?:eration)?\s*)|(?:第\s*))?(\d+)(?:\s*[世代])?$/i;
  assert.equal('Đời thứ 3'.match(genRegex)?.[1], '3');
  assert.equal('đời 5'.match(genRegex)?.[1], '5');
  assert.equal('Gen 4'.match(genRegex)?.[1], '4');
  assert.equal('Generation 12'.match(genRegex)?.[1], '12');
  assert.equal('第3世'.match(genRegex)?.[1], '3');
  assert.equal('第 12 代'.match(genRegex)?.[1], '12');
  assert.equal('5世'.match(genRegex)?.[1], '5');
  assert.equal('7'.match(genRegex)?.[1], '7');
  assert.equal('không hợp lệ'.match(genRegex), null);
}

console.log('✓ All i18n settings & language toggle tests passed');
