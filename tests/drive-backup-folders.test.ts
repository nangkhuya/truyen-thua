import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

function extractFunction(src: string, signature: string): string {
  const idx = src.indexOf(signature);
  assert.ok(idx >= 0, `Không tìm thấy ${signature}`);
  const braceStart = src.indexOf('{', idx);
  assert.ok(braceStart >= 0, `Không thấy thân hàm ${signature}`);
  let depth = 0;
  let inSingle = false;
  let inDouble = false;
  let inTemplate = false;
  let escaped = false;
  for (let i = braceStart; i < src.length; i += 1) {
    const ch = src[i];
    if (escaped) {
      escaped = false;
      continue;
    }
    if (ch === '\\' && (inSingle || inDouble || inTemplate)) {
      escaped = true;
      continue;
    }
    if (!inDouble && !inTemplate && ch === "'") {
      inSingle = !inSingle;
      continue;
    }
    if (!inSingle && !inTemplate && ch === '"') {
      inDouble = !inDouble;
      continue;
    }
    if (!inSingle && !inDouble && ch === '`') {
      inTemplate = !inTemplate;
      continue;
    }
    if (inSingle || inDouble || inTemplate) continue;
    if (ch === '{') depth += 1;
    else if (ch === '}') {
      depth -= 1;
      if (depth === 0) return src.slice(idx, i + 1);
    }
  }
  throw new Error(`Không đóng được ngoặc hàm ${signature}`);
}

function createDriveTestHarness() {
  const html = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
  const match = html.match(/<script type="text\/plain" id="tt-main">([\s\S]*?)<\/script>/);
  assert.ok(match && match[1], 'Không tìm thấy #tt-main trong index.html');
  const src = match[1];

  const startMarker = '/* === SAO LƯU LÊN GOOGLE DRIVE (OAUTH PKCE HTTPONLY COOKIE + DRIVE FILE API + THƯ MỤC THEO DÒNG) === */';
  const endMarker = '/* === KẾ HOẠCH SAO LƯU ĐỊNH KỲ';
  const start = src.indexOf(startMarker);
  const end = src.indexOf(endMarker, start);
  assert.ok(start >= 0 && end > start, 'Không tìm thấy khối mã Google Drive trong #tt-main');

  const importTextFn = extractFunction(src, 'async function importLineJSONText(');

  const elements = new Map<string, any>();
  const makeEl = (id: string) => {
    const classes = new Set<string>();
    const el: any = {
      id,
      hidden: false,
      disabled: false,
      value: '',
      textContent: '',
      innerHTML: '',
      className: '',
      title: '',
      dataset: {},
      classList: {
        add: (c: string) => classes.add(c),
        remove: (c: string) => classes.delete(c),
        toggle: (c: string, force?: boolean) => (force === undefined ? (classes.has(c) ? classes.delete(c) : classes.add(c)) : (force ? classes.add(c) : classes.delete(c))),
        contains: (c: string) => classes.has(c),
      },
      addEventListener: () => {},
      focus: () => {},
      select: () => {},
    };
    elements.set(id, el);
    return el;
  };

  for (const id of [
    '#headerGDriveDot',
    '#headerGDriveBtn',
    '#sidebarSaveDot',
    '#sidebarGDriveBtn',
    '#mdDriveBtn',
    '#backupmDriveBtn',
    '#mdDriveImportBtn',
    '#diffBaseDriveBtn',
    '#diffEditDriveBtn',
    '#mdShareJsonBtn',
    '#gdriveAuthBox',
    '#gdriveFolderBox',
    '#gdriveAutoBox',
    '#gdrivePrimaryActions',
    '#gdriveBrowseBar',
    '#gdriveFileList',
    '#gdriveLegacyBox',
    '#gdriveRefreshBtn',
    '#gdriveStatus',
    '#gdriveListSection',
    '#gdrivePrivacyNote',
    '#gdrivem',
    '#gdriveConfirmTitle',
    '#gdriveConfirmBody',
    '#gdriveConfirmProceedBtn',
    '#gdriveConfirmModal',
    '#jsonImportm',
    '#jsonImportTitle',
    '#jsonImportDesc',
    '#jsonImportDeviceSec',
    '#jsonImportAuthBox',
    '#jsonImportModeWrap',
    '#jsonImportActionMode',
    '#jsonImportDriveControls',
    '#jsonImportFolderSelect',
    '#jsonImportRefreshBtn',
    '#jsonImportPickerBtn',
    '#jsonImportFileList',
    '#jsonImportLegacySection',
    '#jsonImportLegacyList',
    '#jsonImportStatus',
    '#md',
    '#jm',
    '#diffBaseFile',
    '#diffEditFile',
    '#diffBaseDriveLabel',
    '#diffEditDriveLabel',
    '#settingm',
    '#notifm',
  ]) {
    makeEl(id);
  }

  const ls = new Map<string, string>();
  const ss = new Map<string, string>();
  const toasts: Array<{ msg: string; kind?: string }> = [];
  const recoveryPoints: string[] = [];
  const signInCalls: any[] = [];
  const createdFolders: Array<{ name: string; appProperties: Record<string, string> }> = [];
  const driveFiles = new Map<string, any>();
  const apiLog: Array<{ method: string; url: string; body?: string }> = [];
  let folderSeq = 1;
  let fileSeq = 1;

  const seedDriveFile = (file: any) => {
    driveFiles.set(String(file.id), file);
  };

  let nextTokenError = '';
  let onlineState = true;
  let connectedState = true;
  let decryptResponse: any = '__AUTO__';
  let applyImportResult = true;
  const applyImportCalls: string[] = [];
  const appliedSingleRestores: any[] = [];
  const appliedImportedData: any[] = [];
  const showMergeCalls: number[] = [];

  const mockFetch = async (url: string, init: any = {}) => {
    const method = String(init.method || 'GET').toUpperCase();
    apiLog.push({ method, url, body: typeof init.body === 'string' ? init.body : undefined });

    if (url.startsWith('https://www.googleapis.com/drive/v3/about')) {
      return new Response(JSON.stringify({ user: { emailAddress: 'test@example.com', displayName: 'Test User' } }), { status: 200 });
    }

    if (url.startsWith('https://www.googleapis.com/upload/drive/v3/files')) {
      if (method === 'POST') {
        const body = String(init.body || '');
        const parts = body.split(/\r\n\r\n/);
        const metaRaw = parts[1]?.split(/\r\n--/)[0] || '{}';
        const contentRaw = parts[2]?.split(/\r\n--/)[0] || '{}';
        const meta = JSON.parse(metaRaw);
        const id = `drive-file-${fileSeq++}`;
        const rec = {
          id,
          name: meta.name,
          mimeType: meta.mimeType || 'application/json',
          parents: meta.parents || [],
          appProperties: meta.appProperties || {},
          size: String(Buffer.byteLength(contentRaw, 'utf8')),
          modifiedTime: new Date().toISOString(),
          webViewLink: `https://drive.google.com/file/d/${id}/view`,
          capabilities: { canEdit: true, canMoveItemWithinDrive: true },
          trashed: false,
          content: contentRaw,
        };
        driveFiles.set(id, rec);
        return new Response(JSON.stringify(rec), { status: 200 });
      }
    }

    const mediaMatch = url.match(/^https:\/\/www\.googleapis\.com\/drive\/v3\/files\/([^?]+)\?alt=media/);
    if (mediaMatch) {
      const id = decodeURIComponent(mediaMatch[1]);
      const rec = driveFiles.get(id);
      if (!rec) return new Response(JSON.stringify({ error: { message: 'Not found' } }), { status: 404 });
      if (rec.fetchError === 'network') throw new TypeError('Failed to fetch');
      if (rec.fetchStatus === 401) return new Response(JSON.stringify({ error: { message: 'Unauthorized' } }), { status: 401 });
      return new Response(String(rec.content || ''), { status: 200 });
    }

    const fileIdMatch = url.match(/^https:\/\/www\.googleapis\.com\/drive\/v3\/files\/([^?]+)\?(.+)$/);
    if (fileIdMatch) {
      const id = decodeURIComponent(fileIdMatch[1]);
      const params = new URLSearchParams(fileIdMatch[2]);
      const rec = driveFiles.get(id);
      if (!rec) return new Response(JSON.stringify({ error: { message: 'File not found' } }), { status: 404 });
      if (method === 'GET') {
        return new Response(JSON.stringify(rec), { status: 200 });
      }
      if (method === 'PATCH') {
        if (rec.forbidMove) return new Response(JSON.stringify({ error: { message: 'Forbidden' } }), { status: 403 });
        const body = JSON.parse(String(init.body || '{}'));
        if (body.name) rec.name = body.name;
        if (body.appProperties) rec.appProperties = { ...(rec.appProperties || {}), ...body.appProperties };
        const addParents = (params.get('addParents') || '').split(',').filter(Boolean);
        const removeParents = new Set((params.get('removeParents') || '').split(',').filter(Boolean));
        if (addParents.length || removeParents.size) {
          const nextParents = (Array.isArray(rec.parents) ? rec.parents : []).filter((p: string) => !removeParents.has(p));
          for (const p of addParents) if (!nextParents.includes(p)) nextParents.push(p);
          rec.parents = nextParents;
        }
        return new Response(JSON.stringify(rec), { status: 200 });
      }
      if (method === 'DELETE') {
        driveFiles.delete(id);
        return new Response('', { status: 204 });
      }
    }

    if (url.startsWith('https://www.googleapis.com/drive/v3/files?')) {
      const u = new URL(url);
      if (method === 'GET') {
        const q = u.searchParams.get('q') || '';
        const all = [...driveFiles.values()].filter((f) => !f.trashed);
        let filtered = all;
        if (q.includes("mimeType='application/vnd.google-apps.folder'")) {
          filtered = filtered.filter((f) => f.mimeType === 'application/vnd.google-apps.folder');
        }
        if (q.includes("key='app' and value='truyen-thua'")) {
          filtered = filtered.filter((f) => f.appProperties?.app === 'truyen-thua');
        }
        const lidMatch = q.match(/key='lineageId' and value='([^']+)'/);
        if (lidMatch) {
          const lid = lidMatch[1];
          filtered = filtered.filter((f) => f.appProperties?.lineageId === lid);
        }
        if (q.includes("key='truyenThuaBackup' and value='1'")) {
          filtered = filtered.filter((f) => f.mimeType === 'application/json' && f.appProperties?.truyenThuaBackup === '1');
        }
        return new Response(JSON.stringify({ files: filtered }), { status: 200 });
      }
      if (method === 'POST') {
        const body = JSON.parse(String(init.body || '{}'));
        const id = `drive-folder-${folderSeq++}`;
        const rec = {
          id,
          name: body.name,
          mimeType: body.mimeType,
          appProperties: body.appProperties || {},
          webViewLink: `https://drive.google.com/drive/folders/${id}`,
          trashed: false,
          modifiedTime: new Date().toISOString(),
        };
        createdFolders.push({ name: rec.name, appProperties: rec.appProperties });
        driveFiles.set(id, rec);
        return new Response(JSON.stringify(rec), { status: 200 });
      }
    }

    return new Response(JSON.stringify({ error: { message: 'Unhandled mock URL: ' + url } }), { status: 500 });
  };

  const scriptHead = { appended: [] as any[] };
  const mockPickerBuilds: any[] = [];
  let pickerActionToEmit: 'PICKED' | 'CANCEL' = 'PICKED';
  let pickerDocToEmit: { id: string; name: string } = { id: 'picked-1', name: 'picked.json' };

  const ctx: any = vm.createContext({
    JSON,
    Math,
    Date,
    Promise,
    Error,
    TypeError,
    Number,
    String,
    Array,
    Set,
    Map,
    RegExp,
    Headers,
    Blob,
    URL,
    Buffer,
    TextEncoder,
    TextDecoder,
    encodeURIComponent,
    decodeURIComponent,
    setTimeout,
    clearTimeout,
    setInterval: () => 1,
    clearInterval: () => {},
    fetch: mockFetch,
    navigator: {
      get onLine() {
        return onlineState;
      },
    },
    localStorage: {
      getItem: (k: string) => ls.get(k) ?? null,
      setItem: (k: string, v: string) => ls.set(k, String(v)),
      removeItem: (k: string) => ls.delete(k),
    },
    sessionStorage: {
      getItem: (k: string) => ss.get(k) ?? null,
      setItem: (k: string, v: string) => ss.set(k, String(v)),
      removeItem: (k: string) => ss.delete(k),
    },
    window: {
      innerWidth: 1200,
      location: {
        origin: 'https://app.example.com',
        pathname: '/',
        search: '',
        hash: '',
        href: 'https://app.example.com/',
        ancestorOrigins: ['https://aistudio.google.com'],
      },
      TTGDriveAuth: {
        getAuthState: () => ({
          ready: true,
          serverAvailable: true,
          configured: true,
          connected: connectedState,
          needsAuth: !connectedState,
          needsReauth: false,
          hasToken: connectedState,
          lastErrorCode: '',
          env: { isInAppBrowser: false, inAppBrowserName: '', isStandaloneIos: false, isFileOrShare: false, supportsAuthRedirect: true },
        }),
        checkStatus: async () => {
          const st = ctx.window.TTGDriveAuth.getAuthState();
          if (ctx.api?.gdriveState) ctx.api.gdriveState.auth = st;
          return st;
        },
        initAuth: () => () => {},
        getAccessToken: async (force = false) => {
          if (nextTokenError === '401' || !connectedState) return null;
          return force ? 'fresh-token' : 'access-token';
        },
        invalidateAccessToken: () => {},
        getLastError: () => (nextTokenError === '401' ? 'reauth_required' : ''),
        googleSignIn: (opts: any) => signInCalls.push(opts),
        logout: async () => {
          connectedState = false;
          if (ctx.api?.gdriveState) ctx.api.gdriveState.auth = ctx.window.TTGDriveAuth.getAuthState();
        },
        parseAuthParams: () => ({ drive: null, reason: '', cleanSearch: '' }),
      },
      gapi: {
        load: (_mod: string, opts: any) => opts?.callback?.(),
      },
      google: {
        picker: {
          ViewId: { DOCS: 'DOCS' },
          Action: { PICKED: 'picked', CANCEL: 'cancel' },
          DocsView: class {
            cfg: any = {};
            constructor(id: string) {
              this.cfg.id = id;
            }
            setIncludeFolders(v: boolean) {
              this.cfg.includeFolders = v;
              return this;
            }
            setMimeTypes(m: string) {
              this.cfg.mimeTypes = m;
              return this;
            }
          },
          PickerBuilder: class {
            cfg: any = {};
            addView(v: any) {
              this.cfg.view = v;
              return this;
            }
            setOAuthToken(t: string) {
              this.cfg.token = t;
              return this;
            }
            setOrigin(o: string) {
              this.cfg.origin = o;
              return this;
            }
            setTitle(t: string) {
              this.cfg.title = t;
              return this;
            }
            setCallback(cb: any) {
              this.cfg.cb = cb;
              return this;
            }
            build() {
              const b = {
                cfg: this.cfg,
                setVisible: (v: boolean) => {
                  b.cfg.visible = v;
                  if (v && b.cfg.cb) {
                    b.cfg.cb(
                      pickerActionToEmit === 'PICKED'
                        ? { action: 'picked', docs: [pickerDocToEmit] }
                        : { action: 'cancel' },
                    );
                  }
                },
              };
              mockPickerBuilds.push(b);
              return b;
            }
          },
        },
      },
    },
    document: {
      body: { appendChild: () => {} },
      head: { appendChild: (n: any) => scriptHead.appended.push(n) },
      createElement: (tag: string) => ({ tag, dataset: {}, setAttribute: () => {}, remove: () => {}, click: () => {} }),
      querySelector: () => null,
      addEventListener: () => {},
      visibilityState: 'visible',
    },
    $: (sel: string) => elements.get(sel) || null,
    readStoredJSON: (key: string, fb: any) => {
      const raw = ls.get(key);
      if (!raw) return fb;
      try {
        return JSON.parse(raw);
      } catch {
        return fb;
      }
    },
    esc: (s: string) => String(s || '').replace(/[<>&"]/g, ''),
    toast: (msg: string, kind?: string) => toasts.push({ msg, kind }),
    safeSourceHref: (u: string) => (/^https?:\/\//i.test(String(u || '')) ? u : ''),
    formatBytes: (b: number) => `${b} B`,
    recoveryDate: (ts: number) => new Date(ts).toISOString(),
    closeProfileSheetOnMobile: () => {},
    setTreeSidebarOpen: () => {},
    renderSettingsModal: () => {},
    renderNotifModal: () => {},
    infoSaveTimer: null,
    saveInfo: () => {},
    ttdOn: () => false,
    ttdFlush: async () => {},
    save: () => {},
    cur: 'l1',
    ed: null,
    fresh: false,
    APP_VERSION: '1.4.0',
    JSON_EXPORT_NOTES: { version: 2 },
    LN: [
      { id: 'l1', name: 'Dòng/Lâm\\Tế  Chánh Tông', desc: '' },
      { id: 'l2', name: 'Dòng Bảo Quang', desc: '' },
    ],
    ALL: [
      { id: 'p1', lin: 'l1', name: 'Thích Minh Tâm' },
      { id: 'p2', lin: 'l1', name: 'Thích Tuệ Quang', teacher: 'p1' },
      { id: 'p3', lin: 'l2', name: 'Thích Diệu Pháp' },
    ],
    FC: {},
    PF: {},
    FK: 'truyenthua-folds',
    PFK: 'truyenthua-peer-folds',
    col: new Set(),
    undoStack: [],
    redoStack: [],
    dataIntegrityReport: { issues: [] },
    validate: (people: any[]) => people,
    fixL: (lines: any[]) => lines,
    invalidateIndex: () => {},
    openLine: (id: string) => {
      ctx.cur = id;
    },
    notifyDataIntegrityIssues: () => {},
    refreshDataIntegrityReport: () => {},
    unlockedLineIds: new Set(['l1', 'l2']),
    lineHasPassword: (id: string) => Boolean(ctx.LN.find((l: any) => l.id === id)?.passwordHash),
    isLineLocked: (id: string) => {
      const l = ctx.LN.find((x: any) => x.id === id);
      return Boolean(l?.passwordHash && !ctx.unlockedLineIds.has(String(id)));
    },
    lineViewState: () => ({ foldRanges: [], peerFolds: {} }),
    allViewStates: () => ({ l1: { foldRanges: [], peerFolds: {} }, l2: { foldRanges: [], peerFolds: {} } }),
    captureRecoveryData: () => ({
      version: 2,
      lineages: ctx.LN.map((l: any) => ({ ...l })),
      people: ctx.ALL.map((p: any) => ({ ...p })),
      viewState: ctx.allViewStates(),
    }),
    isEncryptedJsonPayload: (d: any) => Boolean(d && d.format === 'truyenthua-encrypted-json'),
    promptDecryptJsonObject: async (env: any, _label: string) => {
      if (decryptResponse === '__CANCEL__') return null;
      if (decryptResponse !== '__AUTO__') return decryptResponse;
      return env.__decrypted;
    },
    createRecoveryPoint: async (reason: string) => {
      recoveryPoints.push(reason);
    },
    applyImportedData: (d: any) => {
      appliedImportedData.push(d);
    },
    applyImport: async (txt: string) => {
      applyImportCalls.push(txt);
      return applyImportResult;
    },
    diffBaseData: null,
    diffEditData: null,
    pendingJsonMerge: null,
    showJsonMergePlan: () => showMergeCalls.push(1),
  });

  const code = [
    src.slice(start, end),
    importTextFn,
    'this.api = {',
    '  gdriveState, jsonImportState,',
    '  loadGDrivePrefs, saveGDrivePrefs, gdSanitizeFolderName, gdBackupFileName,',
    '  gdEnsureLineageFolder, gdListBackupFiles, gdUploadBackup, gdTickAutoBackup,',
    '  gdFileBelongsToLineageForMigration, gdRequestMigrateLegacyFiles, gdProceedConfirmDialog,',
    '  gdOpenGooglePicker, gdHandleDriveImportSelection, openJsonImportModal, renderGDriveModal, renderJsonImportModal,',
    '  importLineJSONText, gdRequestRestoreFile',
    '};',
  ].join('\n');

  vm.runInContext(code, ctx);
  ctx.api.gdriveState.auth = ctx.window.TTGDriveAuth.getAuthState();
  const origApplySingle = ctx.applySingleLineageRestore;
  ctx.applySingleLineageRestore = (d: any) => {
    appliedSingleRestores.push(d);
    return origApplySingle(d);
  };

  return {
    html,
    src,
    ctx,
    api: ctx.api,
    elements,
    toasts,
    recoveryPoints,
    signInCalls,
    createdFolders,
    driveFiles,
    seedDriveFile,
    apiLog,
    mockPickerBuilds,
    applyImportCalls,
    appliedSingleRestores,
    appliedImportedData,
    showMergeCalls,
    setOnline: (v: boolean) => {
      onlineState = v;
    },
    setConnected: (v: boolean) => {
      connectedState = v;
      ctx.api.gdriveState.auth = ctx.window.TTGDriveAuth.getAuthState();
    },
    setNextTokenError: (v: string) => {
      nextTokenError = v;
    },
    setDecryptResponse: (v: any) => {
      decryptResponse = v;
    },
    setApplyImportResult: (v: boolean) => {
      applyImportResult = v;
    },
    setPickerEmit: (action: 'PICKED' | 'CANCEL', doc?: { id: string; name: string }) => {
      pickerActionToEmit = action;
      if (doc) pickerDocToEmit = doc;
    },
  };
}

async function runTests() {
  let passed = 0;
  const test = async (name: string, fn: () => Promise<void> | void) => {
    try {
      await fn();
      console.log(`PASS: ${name}`);
      passed += 1;
    } catch (err) {
      console.error(`FAIL: ${name}`);
      throw err;
    }
  };

  await test('1. Làm sạch tên thư mục và định dạng tên file sao lưu mới chuẩn yêu cầu', () => {
    const h = createDriveTestHarness();
    assert.equal(h.api.gdSanitizeFolderName('  Dòng/Lâm\\Tế \n\t Chánh   Tông  '), 'Dòng Lâm Tế Chánh Tông');
    assert.equal(h.api.gdSanitizeFolderName('  ///\\\u0007  '), 'Dòng truyền thừa chưa đặt tên');
    const longTitle = 'A'.repeat(130);
    assert.equal(h.api.gdSanitizeFolderName(longTitle).length, 100);

    const fixedDate = new Date(2026, 11, 7, 9, 5);
    assert.equal(
      h.api.gdBackupFileName('manual', 'Dòng/Lâm\\Tế', fixedDate),
      'Dòng Lâm Tế_2026-12-07_09-05_thủ công.json',
    );
    assert.equal(
      h.api.gdBackupFileName('auto', 'Dòng Bảo Quang', fixedDate),
      'Dòng Bảo Quang_2026-12-07_09-05_tự động.json',
    );
  });

  await test('2. Mỗi dòng tạo thư mục riêng theo appProperties, lưu cache, không tìm theo tên và không tự xóa bản cũ', async () => {
    const h = createDriveTestHarness();
    // Hai dòng trùng tên hoàn toàn vẫn có 2 thư mục riêng nhờ khác lineageId
    h.ctx.LN[0].name = 'Dòng Trùng Tên';
    h.ctx.LN[1].name = 'Dòng Trùng Tên';

    const up1 = await h.api.gdUploadBackup({ kind: 'manual', lineId: 'l1' });
    const up2 = await h.api.gdUploadBackup({ kind: 'auto', silent: true, lineId: 'l2' });
    assert.ok(up1 && up2);
    assert.equal(h.createdFolders.length, 2);
    assert.equal(h.createdFolders[0].appProperties.app, 'truyen-thua');
    assert.equal(h.createdFolders[0].appProperties.lineageId, 'l1');
    assert.equal(h.createdFolders[1].appProperties.lineageId, 'l2');
    assert.notEqual(up1.parents[0], up2.parents[0]);

    const prefs = h.api.loadGDrivePrefs();
    assert.equal(prefs.foldersByLineId.l1.folderId, up1.parents[0]);
    assert.equal(prefs.foldersByLineId.l2.folderId, up2.parents[0]);

    // Không tự thêm cơ chế xóa bản tự động khi tải thêm nhiều bản auto
    await h.api.gdUploadBackup({ kind: 'auto', silent: true, lineId: 'l2' });
    await h.api.gdUploadBackup({ kind: 'auto', silent: true, lineId: 'l2' });
    const deleteCalls = h.apiLog.filter((x) => x.method === 'DELETE');
    assert.equal(deleteCalls.length, 0, 'Tuyệt đối không tự xóa bản sao lưu tự động');

    // UI hộp thoại sao lưu hiển thị tên thư mục, nút Mở thư mục trên Drive và mốc gần nhất
    h.api.renderGDriveModal();
    const folderHtml = h.elements.get('#gdriveFolderBox').innerHTML;
    assert.equal(folderHtml.includes('Dòng Trùng Tên'), true);
    assert.equal(folderHtml.includes('Mở thư mục trên Drive'), true);
  });

  await test('3. Đổi tiêu đề dòng -> đổi tên thư mục cũ; Thư mục bị xóa/thùng rác -> tạo lại & thông báo rõ', async () => {
    const h = createDriveTestHarness();
    h.ctx.LN[0].name = 'Lâm Tế Nguyên Thủy';
    const first = await h.api.gdUploadBackup({ kind: 'manual', lineId: 'l1' });
    const folderId = first.parents[0];

    // Đổi tiêu đề dòng
    h.ctx.LN[0].name = 'Lâm Tế Chánh Tông Mới';
    h.toasts.length = 0;
    const second = await h.api.gdUploadBackup({ kind: 'manual', lineId: 'l1' });
    assert.equal(second.parents[0], folderId, 'Phải dùng lại đúng thư mục cũ khi đổi tiêu đề');
    assert.equal(h.driveFiles.get(folderId).name, 'Lâm Tế Chánh Tông Mới');
    assert.equal(h.toasts.some((t) => t.msg.includes('Đã đổi tên thư mục trên Drive')), true);

    // Đưa thư mục vào thùng rác trên Drive -> lần sao lưu kế (kể cả tự động silent) tạo lại và báo cho user
    h.driveFiles.get(folderId).trashed = true;
    h.toasts.length = 0;
    const third = await h.api.gdUploadBackup({ kind: 'auto', silent: true, lineId: 'l1' });
    assert.notEqual(third.parents[0], folderId);
    assert.equal(h.toasts.some((t) => t.msg.includes('thùng rác') || t.msg.includes('đã tạo lại')), true);
  });

  await test('4. Phân loại sao lưu cũ & chuyển an toàn khi xác nhận (bỏ qua đa dòng / không chắc / thiếu quyền)', async () => {
    const h = createDriveTestHarness();
    const f1 = await h.api.gdEnsureLineageFolder(h.ctx.LN[0]);

    // Bản trong thư mục dòng mới
    h.seedDriveFile({
      id: 'in-folder-1',
      name: 'Dòng Lâm Tế_2026-12-07_09-00_thủ công.json',
      mimeType: 'application/json',
      parents: [f1.folderId],
      appProperties: { truyenThuaBackup: '1', app: 'truyen-thua', lineageId: 'l1', kind: 'manual' },
      modifiedTime: '2026-12-07T09:00:00Z',
    });

    // Legacy 1: khớp chắc chắn bằng nội dung 1 dòng l1 (nằm ở thư mục cũ)
    h.seedDriveFile({
      id: 'leg-match-l1',
      name: 'truyenthua-sao-luu-2026-01-01.json',
      mimeType: 'application/json',
      parents: ['old-root-folder'],
      appProperties: { truyenThuaBackup: '1', kind: 'manual' },
      capabilities: { canEdit: true, canMoveItemWithinDrive: true },
      modifiedTime: '2026-01-01T00:00:00Z',
      content: JSON.stringify({ version: 2, lineages: [{ id: 'l1', name: 'L1' }], people: [{ id: 'p1', lin: 'l1', name: 'A' }] }),
    });

    // Legacy 2: bản sao lưu nhiều dòng -> không chắc chắn cho 1 dòng -> phải giữ nguyên
    h.seedDriveFile({
      id: 'leg-multi',
      name: 'truyenthua-sao-luu-full.json',
      mimeType: 'application/json',
      parents: ['old-root-folder'],
      appProperties: { truyenThuaBackup: '1', kind: 'manual', lineageCount: '2' },
      capabilities: { canEdit: true, canMoveItemWithinDrive: true },
      modifiedTime: '2026-01-02T00:00:00Z',
      content: JSON.stringify({ version: 2, lineages: [{ id: 'l1', name: 'L1' }, { id: 'l2', name: 'L2' }], people: [] }),
    });

    // Legacy 3: không đủ quyền di chuyển
    h.seedDriveFile({
      id: 'leg-noperm',
      name: 'shared-l1.json',
      mimeType: 'application/json',
      parents: ['old-root-folder'],
      appProperties: { truyenThuaBackup: '1', lineageId: 'l1' },
      capabilities: { canEdit: false, canMoveItemWithinDrive: false },
      modifiedTime: '2026-01-03T00:00:00Z',
    });

    // Legacy 4: mã hóa không có lineageId -> không chắc -> giữ nguyên
    h.seedDriveFile({
      id: 'leg-enc',
      name: 'secret-backup.json',
      mimeType: 'application/json',
      parents: ['old-root-folder'],
      appProperties: { truyenThuaBackup: '1' },
      capabilities: { canEdit: true, canMoveItemWithinDrive: true },
      modifiedTime: '2026-01-04T00:00:00Z',
      content: JSON.stringify({ format: 'truyenthua-encrypted-json', cipher: 'AES-GCM', payload: 'xxx' }),
    });

    await h.api.gdListBackupFiles(false);
    assert.equal(h.api.gdriveState.legacyFiles.length, 4, 'Không tự di chuyển bản cũ trước khi xác nhận');
    assert.equal(h.elements.get('#gdriveLegacyBox').innerHTML.includes('Sao lưu cũ (chưa trong thư mục dòng)'), true);

    // Bấm nút chuyển -> mở hộp thoại xác nhận, chưa chạy trước khi xác nhận
    h.api.gdRequestMigrateLegacyFiles('l1');
    assert.equal(h.elements.get('#gdriveConfirmModal').classList.contains('open'), true);
    assert.equal(h.api.gdriveState.legacyFiles.length, 4);

    // Xác nhận chuyển
    await h.api.gdProceedConfirmDialog();
    assert.deepEqual(h.driveFiles.get('leg-match-l1').parents, [f1.folderId]);
    assert.equal(h.driveFiles.get('leg-match-l1').appProperties.lineageId, 'l1');
    assert.deepEqual(h.driveFiles.get('leg-multi').parents, ['old-root-folder']);
    assert.deepEqual(h.driveFiles.get('leg-noperm').parents, ['old-root-folder']);
    assert.deepEqual(h.driveFiles.get('leg-enc').parents, ['old-root-folder']);
    assert.equal(h.api.gdriveState.legacyFiles.length, 3);
  });

  await test('5. Nạp JSON từ Drive: giữ tải từ thiết bị, Google Picker, giải mã mật khẩu và báo lỗi an toàn', async () => {
    const h = createDriveTestHarness();
    // Kiểm tra HTML giữ nguyên Tải từ thiết bị & thêm Chọn từ Google Drive
    assert.equal(h.html.includes('id="jsonImportDeviceBtn" data-a="jsonImportFromDevice"'), true);
    assert.equal(h.html.includes('id="mdDriveImportBtn"') && h.html.includes('data-a="openDriveImportForMd"'), true);
    assert.equal(h.html.includes('id="diffBaseDriveBtn"') && h.html.includes('data-a="pickDriveForDiff" data-diff-slot="base"'), true);
    assert.equal(h.html.includes('id="diffEditDriveBtn"') && h.html.includes('data-a="pickDriveForDiff" data-diff-slot="edit"'), true);

    const f1 = await h.api.gdEnsureLineageFolder(h.ctx.LN[0]);
    // File JSON hợp lệ 1 dòng
    h.seedDriveFile({
      id: 'imp-line-1',
      name: 'Dong-Moi_2026-12-07_10-00_thủ công.json',
      mimeType: 'application/json',
      parents: [f1.folderId],
      appProperties: { truyenThuaBackup: '1', lineageId: 'l1', kind: 'manual' },
      modifiedTime: '2026-12-07T10:00:00Z',
      content: JSON.stringify({
        version: 2,
        lineages: [{ id: 'lx', name: 'Dòng Từ Drive' }],
        people: [{ id: 'px1', lin: 'lx', name: 'Hòa thượng Từ Drive' }],
      }),
    });

    // File mã hóa
    h.seedDriveFile({
      id: 'imp-enc-1',
      name: 'Dong-Ma-Hoa.json',
      mimeType: 'application/json',
      parents: [f1.folderId],
      appProperties: { truyenThuaBackup: '1', lineageId: 'l1', kind: 'manual' },
      modifiedTime: '2026-12-07T11:00:00Z',
      content: JSON.stringify({
        format: 'truyenthua-encrypted-json',
        cipher: 'AES-GCM',
        payload: 'cipher',
        __decrypted: {
          version: 2,
          lineages: [{ id: 'lenc', name: 'Dòng Giải Mã Drive' }],
          people: [{ id: 'pe1', lin: 'lenc', name: 'Tổ Giải Mã' }],
        },
      }),
    });

    // File không phải JSON hợp lệ
    h.seedDriveFile({
      id: 'imp-bad-json',
      name: 'corrupt.json',
      mimeType: 'application/json',
      parents: [f1.folderId],
      content: '{not-valid-json',
    });

    // Mở hộp thoại nạp dòng -> danh sách mặc định lọc theo dòng đang mở
    await h.api.gdListBackupFiles(false);
    h.api.openJsonImportModal({ mode: 'line' });
    assert.equal(h.api.jsonImportState.selectedFolderId, '__current__');
    assert.equal(h.elements.get('#jsonImportFileList').innerHTML.includes('imp-enc-1'), true);

    // Thử nạp bản mã hóa nhưng người dùng HỦY nhập mật khẩu -> không đổi dữ liệu
    const beforeLineCount = h.ctx.LN.length;
    h.setDecryptResponse('__CANCEL__');
    await h.api.gdHandleDriveImportSelection('imp-enc-1', 'Dong-Ma-Hoa.json');
    assert.equal(h.ctx.LN.length, beforeLineCount);

    // Nhập đúng mật khẩu qua Google Picker -> tạo thành dòng mới
    h.setDecryptResponse('__AUTO__');
    h.setPickerEmit('PICKED', { id: 'imp-enc-1', name: 'Dong-Ma-Hoa.json' });
    await h.api.gdOpenGooglePicker();
    assert.equal(h.mockPickerBuilds.length, 1);
    assert.equal(h.mockPickerBuilds[0].cfg.token, 'access-token');
    assert.equal(h.mockPickerBuilds[0].cfg.origin, 'https://aistudio.google.com');
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(h.ctx.LN.some((l: any) => l.name === 'Dòng Giải Mã Drive'), true);

    // Chế độ md -> đưa vào applyImport()
    h.api.openJsonImportModal({ mode: 'md' });
    await h.api.gdHandleDriveImportSelection('imp-line-1', 'Dong-Moi.json');
    assert.equal(h.applyImportCalls.length, 1);

    // Chế độ diff -> nạp vào diffEditData + gọi showJsonMergePlan
    h.api.openJsonImportModal({ mode: 'diff-edit' });
    await h.api.gdHandleDriveImportSelection('imp-line-1', 'Dong-Moi.json');
    assert.ok(h.ctx.diffEditData);
    assert.equal(h.showMergeCalls.length, 1);

    // Lỗi JSON không hợp lệ -> báo lỗi tiếng Việt, không sửa dữ liệu
    const lnCountStable = h.ctx.LN.length;
    h.api.openJsonImportModal({ mode: 'line' });
    await h.api.gdHandleDriveImportSelection('imp-bad-json', 'corrupt.json');
    assert.equal(h.ctx.LN.length, lnCountStable);
    assert.match(h.api.jsonImportState.statusText, /không phải JSON hợp lệ/i);

    // Lỗi mất mạng -> báo lỗi rõ ràng tiếng Việt, không sửa dữ liệu
    h.setOnline(false);
    await h.api.gdHandleDriveImportSelection('imp-line-1', 'Dong-Moi.json');
    assert.equal(h.ctx.LN.length, lnCountStable);
    assert.match(h.api.jsonImportState.statusText, /mất kết nối mạng/i);

    // Chưa kết nối -> hiện đúng nút kết nối sẵn có (Sign in with Google)
    h.setOnline(true);
    h.setConnected(false);
    h.api.renderJsonImportModal();
    assert.equal(h.elements.get('#jsonImportAuthBox').innerHTML.includes('data-a="jsonImportSignIn"'), true);
  });

  console.log(`\nTất cả ${passed} test thư mục Drive & nạp JSON từ Drive đều ĐẠT.`);
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
