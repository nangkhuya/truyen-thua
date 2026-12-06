import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

function loadAuthAndExportModules() {
  const html = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
  const match = html.match(/<script type="text\/plain" id="tt-main">([\s\S]*?)<\/script>/);
  assert.ok(match && match[1], 'Không tìm thấy #tt-main trong index.html');
  const src = match[1];

  const schemaStart = src.indexOf("const TT_JSON_SCHEMA_VERSION='2.0';");
  const schemaEnd = src.indexOf('/* ============ EXPORT TREE (PNG / PDF / DOC / JSON) ============ */', schemaStart);
  assert.ok(schemaStart >= 0 && schemaEnd > schemaStart, 'Không tìm thấy khối Schema Doc / CSV / GEDCOM trong #tt-main');

  const authStart = src.indexOf("let authActiveTab='signin',authBridgeBound=false,authBridgePollCount=0;");
  const authEnd = src.indexOf('// Chặn mọi đường thao tác ghi dữ liệu khi dòng đang khóa', authStart);
  assert.ok(authStart >= 0 && authEnd > authStart, 'Không tìm thấy khối Auth UI trong #tt-main');

  const elements = new Map<string, any>();
  const makeEl = (id: string) => {
    const classes = new Set<string>();
    const attrs = new Map<string, string>();
    const el: any = {
      id,
      hidden: false,
      disabled: false,
      value: '',
      textContent: '',
      innerHTML: '',
      title: '',
      dataset: {} as Record<string, string>,
      classList: {
        add: (c: string) => classes.add(c),
        remove: (c: string) => classes.delete(c),
        toggle: (c: string, force?: boolean) => {
          if (force === undefined) {
            if (classes.has(c)) classes.delete(c);
            else classes.add(c);
          } else if (force) classes.add(c);
          else classes.delete(c);
        },
        contains: (c: string) => classes.has(c)
      },
      setAttribute: (k: string, v: string) => attrs.set(k, v),
      getAttribute: (k: string) => attrs.get(k) ?? null,
      addEventListener: () => {},
      focus: () => {}
    };
    elements.set(id, el);
    return el;
  };

  for (const id of [
    '#accountQuickBtn', '#accountAuthDot', '#authm', '#authForm',
    '#authSignedOutView', '#authSignedInView', '#authNameWrap', '#authPasswordWrap',
    '#authConfirmWrap', '#authForgotRow', '#authBackSignInBtn', '#authSubmitBtn',
    '#authDisplayName', '#authEmail', '#authPassword', '#authConfirmPassword',
    '#authError', '#authStatus', '#authSignedInError', '#authSignedInStatus',
    '#authGoogleBtn', '#authProfileName', '#authProfileEmail', '#authProfileBadges',
    '#authResendVerifyBtn', '#authRefreshUserBtn', '#authSendResetSelfBtn', '#authSignOutBtn',
    '#schemaDocm', '#schemaDocBody'
  ]) {
    makeEl(id);
  }

  const toasts: Array<{ msg: string; kind?: string }> = [];
  const sentResets: string[] = [];
  const tabButtons = ['signin', 'signup', 'forgot'].map((tab) => {
    const b = makeEl(`tab-${tab}`);
    b.dataset.authTab = tab;
    return b;
  });

  const mockWindow: any = {
    TTFirebaseAuth: {
      getAuthState: () => ({ ready: true, configured: true, signedIn: false, user: null, lastResetEmail: '', lastResetSentAt: 0 }),
      subscribeAuth: () => () => {},
      isValidEmailAddress: (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(e || '').trim()),
      sendForgotPasswordEmail: async (email: string) => {
        sentResets.push(email);
        return { email, sentAt: Date.now() };
      },
      signInWithEmail: async () => ({ uid: 'u1', email: 'a@b.com', displayName: 'Test', emailVerified: true, providerId: 'password' }),
      signUpWithEmail: async () => ({ uid: 'u1', email: 'a@b.com', displayName: 'Test', emailVerified: false, providerId: 'password' }),
      signInWithGoogle: async () => ({ uid: 'u2', email: 'g@b.com', displayName: 'Google', emailVerified: true, providerId: 'google.com' }),
      resendVerificationEmail: async () => {},
      refreshCurrentUser: async () => null,
      logout: async () => {}
    }
  };

  const ctx = vm.createContext({
    window: mockWindow,
    document: {
      querySelectorAll: (sel: string) => (sel === '#authm .auth-tab-btn' ? tabButtons : [])
    },
    DOMParser: class {
      parseFromString(s: string) {
        return { body: { textContent: String(s).replace(/<[^>]+>/g, ' ') } };
      }
    },
    Set, Map, Array, Object, String, Number, Boolean, Date, Math, JSON, Error, RegExp,
    setTimeout, clearTimeout,
    $: (sel: string) => elements.get(sel) || null,
    esc: (s: string) => String(s || '').replace(/[<>&"]/g, ''),
    toast: (msg: string, kind?: string) => toasts.push({ msg, kind }),
    cur: '',
    LN: [{ id: 'l1', name: 'Dòng Từ Lâm', desc: 'Tổ đình' }],
    ALL: [],
    unlockedLineIds: new Set<string>(),
    save: () => {},
    invalidateIndex: () => {},
    openLine: () => {},
    applyImportedData: () => {},
    createRecoveryPoint: async () => ({ id: 'rec1' }),
    downloadMarkdownFile: () => {},
    downloadNoteFile: () => {},
    validate: (ppl: any[]) => ppl,
    dataIntegrityReport: { issues: [] },
    notifyDataIntegrityIssues: () => {},
    refreshDataIntegrityReport: () => {},
    renderSettingsModal: () => {},
    fresh: false,
    col: new Set(),
    undoStack: [],
    redoStack: [],
    appLang: 'vi'
  });

  const snippet = [
    src.slice(authStart, authEnd),
    src.slice(schemaStart, schemaEnd),
    'this.api = {',
    '  openAuthModal, closeAuthModal, setAuthTab, submitAuthForm, getAuthStateSnapshot,',
    '  TT_JSON_SCHEMA_VERSION, TT_JSON_FIELD_DOCS, buildJsonSchemaDocSummary, buildJsonSchemaDocument, buildJsonSchemaMarkdown,',
    '  openSchemaDocModal, closeSchemaDocModal, buildPeopleCsv, buildGedcomExport, isGedcomText, parseGedcomToLineage',
    '};'
  ].join('\n');

  vm.runInContext(snippet, ctx);
  return { html, src, elements, sentResets, toasts, api: ctx.api as any };
}

async function runTests() {
  const { html, src, elements, sentResets, api } = loadAuthAndExportModules();
  let passed = 0;
  const test = async (name: string, fn: () => void | Promise<void>) => {
    await fn();
    console.log(`PASS: ${name}`);
    passed += 1;
  };

  await test('1. #tt-main biên dịch hợp lệ & bundle /public/firebase-auth.js đã được tạo', () => {
    assert.doesNotThrow(() => new Function(src));
    assert.equal(fs.existsSync(path.resolve(process.cwd(), 'public/firebase-auth.js')), true);
    assert.equal(html.includes('<script src="/firebase-auth.js" defer></script>'), true);
    assert.equal(html.includes('id="accountQuickBtn"'), true);
    assert.equal(html.includes('id="authm"'), true);
    assert.equal(html.includes('id="schemaDocm"'), true);
  });

  await test('2. Luồng Quên mật khẩu (Forgot Password) qua Firebase Auth hoạt động trên UI modal', async () => {
    api.openAuthModal('forgot');
    assert.equal(elements.get('#authm').classList.contains('open'), true);
    assert.equal(elements.get('#authPasswordWrap').hidden, true);
    assert.equal(elements.get('#authBackSignInBtn').hidden, false);

    elements.get('#authEmail').value = 'monk@linhson.vn';
    await api.submitAuthForm();
    assert.deepEqual(sentResets, ['monk@linhson.vn']);
    assert.equal(elements.get('#authStatus').hidden, false);
    assert.match(elements.get('#authStatus').textContent, /monk@linhson\.vn/);
  });

  await test('3. Tài liệu cấu trúc JSON (schemaDoc & Markdown) mô tả đầy đủ các trường', () => {
    const summary = api.buildJsonSchemaDocSummary();
    assert.equal(summary.schemaVersion, '2.0');
    assert.ok(summary.topLevelKeys.includes('lineages'));
    assert.ok(summary.topLevelKeys.includes('people'));
    assert.ok(summary.personFields.monasticEvents);
    assert.ok(summary.personFields.evidence);
    assert.ok(summary.lineageFields.sources);

    const md = api.buildJsonSchemaMarkdown();
    assert.match(md, /Tài liệu cấu trúc trường dữ liệu JSON/);
    assert.match(md, /GEDCOM/);

    api.openSchemaDocModal();
    assert.equal(elements.get('#schemaDocm').classList.contains('open'), true);
    assert.match(elements.get('#schemaDocBody').innerHTML, /monasticEvents/);
  });

  await test('4. Xuất CSV tạo đúng UTF-8 BOM, thoát ký tự đặc biệt và bảo vệ dòng đang khóa', () => {
    const lineages = [
      { id: 'l1', name: 'Dòng Từ Lâm' },
      { id: 'l2', name: 'Dòng Mật', passwordHash: 'abc', passwordSalt: 'xyz' }
    ];
    const people = [
      {
        id: 'p1', lin: 'l1', name: 'Thích Hải Tịnh', hao: 'Tự Nguyên Minh, Hiệu Thanh Tịnh',
        gender: 'Tăng', rank: 'HT', born: '15/02/1852', place: 'Tổ đình Từ Lâm',
        contrib: '<p>Khai sơn "Tổ đình"</p>', monasticEvents: [{ type: 'Xuất gia', from: '1866' }]
      },
      { id: 'p2', lin: 'l2', name: 'Vị bí mật' }
    ];
    const csv = api.buildPeopleCsv(lineages, people);
    assert.equal(csv.startsWith('\ufefflineage_id,lineage_name,id,name,'), true);
    assert.equal(csv.includes('"Tự Nguyên Minh, Hiệu Thanh Tịnh"'), true);
    assert.equal(csv.includes('"Khai sơn ""Tổ đình"""'), true);
    assert.equal(csv.includes('Vị bí mật'), false);
    assert.equal(csv.includes('Đang khóa bằng mật khẩu'), true);
  });

  await test('5. Xuất & nhập GEDCOM 5.5.1 giữ nguyên phả hệ Bổn sư – Đệ tử, lịch Âm và sự kiện đời tu', () => {
    const lineages = [{ id: 'l1', name: 'Dòng Từ Lâm' }];
    const people = [
      {
        id: 'p1', lin: 'l1', name: 'Thích Hải Tịnh', secular: 'Lê Văn Minh', hao: 'Tự Nguyên Minh',
        gender: 'Tăng', rank: 'HT', sect: 'Lâm Tế', born: '15/02/1852', died: '19/08/1926',
        place: 'Tổ đình Từ Lâm', source: 'Bia Tổ Từ Lâm', notes: 'Tổ khai sơn đời 1',
        dateDetails: { born: { calendar: 'lunar', leap: false, certainty: 'exact' } },
        monasticEvents: [{ type: 'Xuất gia', from: '1866', calendar: 'lunar', temple: 'Chùa Quốc Ân' }]
      },
      {
        id: 'p2', lin: 'l1', name: 'Thích Minh Trí', gender: 'Tăng', rank: 'HT',
        teacher: 'p1', born: '1882', place: 'Tổ đình Từ Lâm'
      }
    ];
    const exported = api.buildGedcomExport(lineages, people, 'Dòng Từ Lâm');
    assert.equal(exported.exportedCount, 2);
    assert.equal(api.isGedcomText(exported.gedcom), true);
    assert.match(exported.gedcom, /2 VERS 5\.5\.1/);
    assert.match(exported.gedcom, /1 CHAR UTF-8/);
    assert.match(exported.gedcom, /0 @F1@ FAM/);

    const imported = api.parseGedcomToLineage(exported.gedcom, 'tu-lam.ged');
    assert.equal(imported.line.name, 'Dòng Từ Lâm (2)');
    assert.equal(imported.people.length, 2);
    const root = imported.people.find((p: any) => p.name === 'Thích Hải Tịnh');
    const disciple = imported.people.find((p: any) => p.name === 'Thích Minh Trí');
    assert.ok(root && disciple);
    assert.equal(disciple.teacher, root.id);
    assert.equal(root.hao, 'Tự Nguyên Minh');
    assert.equal(root.secular, 'Lê Văn Minh');
    assert.equal(root.dateDetails?.born?.calendar, 'lunar');
    assert.equal(root.monasticEvents?.[0]?.type, 'Xuất gia');
    assert.equal(root.monasticEvents?.[0]?.temple, 'Chùa Quốc Ân');
    assert.match(root.source, /Bia Tổ Từ Lâm/);
  });

  console.log(`\nTất cả ${passed} test Auth, Schema Doc, CSV & GEDCOM đều ĐẠT.`);
}

runTests();
