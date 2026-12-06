import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

function loadHomeButtonHarness() {
  const html = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
  const match = html.match(/<script type="text\/plain" id="tt-main">([\s\S]*?)<\/script>/);
  assert.ok(match && match[1], 'Không tìm thấy #tt-main trong index.html');
  const src = match[1];

  // Verify full #tt-main parses cleanly as JS
  new Function(src);

  const i18nStart = src.indexOf("const APP_LANG_KEY='truyenthua-app-lang';");
  const i18nEnd = src.indexOf('function presentationLifeText(', i18nStart);
  assert.ok(i18nStart >= 0 && i18nEnd > i18nStart, 'Không tìm thấy khối i18n trong #tt-main');

  const createStubButton = (initialAttrs: Record<string, string>) => {
    const attrs = new Map<string, string>(Object.entries(initialAttrs));
    const node = {
      nodeType: 1,
      tagName: 'BUTTON',
      className: 'header-home-btn',
      dataset: { a: 'home' },
      parentElement: null as unknown,
      classList: {
        contains: () => false
      },
      hasAttribute: (k: string) => attrs.has(k),
      getAttribute: (k: string) => (attrs.has(k) ? attrs.get(k)! : null),
      setAttribute: (k: string, v: string) => {
        attrs.set(k, String(v));
      },
      closest: () => null
    };
    return node;
  };

  const store = new Map<string, string>();
  const ctx = vm.createContext({
    console,
    WeakMap,
    Map,
    Set,
    localStorage: {
      getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
      setItem: (k: string, v: string) => store.set(k, String(v)),
      removeItem: (k: string) => store.delete(k)
    },
    document: {
      documentElement: { lang: 'vi', classList: { toggle: () => {} } },
      body: null
    }
  });

  const code = [
    src.slice(i18nStart, i18nEnd),
    'this.api = { UI_I18N_EN, UI_I18N_ZH_HANT, UI_I18N_ZH_HANS, translateElementAttrs, setAppLang: v => { appLang = v; } };'
  ].join('\n');

  vm.runInContext(code, ctx);
  return {
    html,
    src,
    createStubButton,
    api: ctx.api as {
      UI_I18N_EN: Record<string, string>;
      UI_I18N_ZH_HANT: Record<string, string>;
      UI_I18N_ZH_HANS: Record<string, string>;
      translateElementAttrs: (el: ReturnType<typeof createStubButton>) => void;
      setAppLang: (v: string) => void;
    }
  };
}

const { html, src, createStubButton, api } = loadHomeButtonHarness();

// 1. #headerHomeBtn exists inside .header-primary strictly after #quickCreateWrap
const headerPrimaryMatch = html.match(/<div class="header-primary">([\s\S]*?)<\/div>\s*<\/div>\s*<div class="header-tail">/);
assert.ok(headerPrimaryMatch, 'Không tìm thấy khối .header-primary trước .header-tail');
const headerPrimaryHtml = headerPrimaryMatch[1];

const quickWrapIdx = headerPrimaryHtml.indexOf('id="quickCreateWrap"');
assert.ok(quickWrapIdx >= 0, 'Không tìm thấy #quickCreateWrap trong .header-primary');

const homeBtnMatch = headerPrimaryHtml.match(
  /<button\b([^>]*\bid="headerHomeBtn"[^>]*)>([\s\S]*?)<\/button>/
);
assert.ok(homeBtnMatch, 'Không tìm thấy #headerHomeBtn trong .header-primary');
const homeBtnIdx = headerPrimaryHtml.indexOf(homeBtnMatch[0]);

// #quickCreateWrap closes with </div></div> before #headerHomeBtn
const betweenQuickAndHome = headerPrimaryHtml.slice(quickWrapIdx, homeBtnIdx);
assert.ok(
  betweenQuickAndHome.includes('id="quickCreateMenu"') && betweenQuickAndHome.trimEnd().endsWith('</div>'),
  '#headerHomeBtn phải nằm ngay sau phần tử #quickCreateWrap đã đóng'
);

// 2. Icon-only and no title attribute
const homeAttrs = homeBtnMatch[1];
const homeInner = homeBtnMatch[2];
assert.match(homeAttrs, /\bdata-a="home"/, '#headerHomeBtn phải có data-a="home"');
assert.ok(!/\btitle\s*=/.test(homeAttrs), '#headerHomeBtn không được có thuộc tính title');
assert.ok(homeInner.includes('<svg'), '#headerHomeBtn phải có icon SVG');
const strippedText = homeInner.replace(/<[^>]*>/g, '').trim();
assert.equal(strippedText, '', '#headerHomeBtn chỉ có icon, không có chữ hiển thị');

// 3. All other Home buttons are removed across HTML, CSS, and JS
assert.equal(
  (html.match(/data-a=(?:"home"|home\b)/g) || []).length,
  1,
  'Chỉ được phép tồn tại duy nhất 1 nút data-a="home" (#headerHomeBtn) trong toàn app'
);
assert.ok(!html.includes('header-back-btn'), 'Không được còn class .header-back-btn');
assert.ok(!html.includes('viz-back-btn'), 'Không được còn class .viz-back-btn');
assert.ok(!src.includes('renderBackToTreeButton'), 'Không được còn hàm hoặc lời gọi renderBackToTreeButton');

// 4. i18n dictionary coverage and no title attribute added during translation
assert.equal(api.UI_I18N_EN['Trang chủ'], 'Home');
assert.equal(api.UI_I18N_ZH_HANT['Trang chủ'], '首頁');
assert.equal(api.UI_I18N_ZH_HANS['Trang chủ'], '首页');

const btnNode = createStubButton({
  id: 'headerHomeBtn',
  class: 'header-home-btn',
  'data-a': 'home',
  'aria-label': 'Trang chủ'
});
api.setAppLang('en');
api.translateElementAttrs(btnNode);
assert.equal(btnNode.getAttribute('aria-label'), 'Home');
assert.equal(btnNode.hasAttribute('title'), false, 'translateElementAttrs không được tự thêm thuộc tính title');

// 5. Clicking data-a="home" calls goTreeHome() to return to the tree diagram page
assert.match(src, /function goTreeHome\(\)\{[\s\S]*setVisualizationMode\('tree'\)/, 'goTreeHome() phải chuyển về chế độ sơ đồ cây ("tree")');
assert.match(src, /else if\(a==='home'\)goTreeHome\(\);/, 'Click nút data-a="home" phải gọi goTreeHome()');
assert.ok(
  !html.includes('body.public-readonly.public-is-static .header-home-btn'),
  'Không ẩn nút home trên chế độ chỉ xem tĩnh để người dùng quay lại sơ đồ cây'
);

console.log('✓ header-home-button.test.ts passed');
