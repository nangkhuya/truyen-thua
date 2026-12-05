import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

function extractSlice(src: string, startMarker: string, endMarker: string): string {
  const start = src.indexOf(startMarker);
  assert.ok(start >= 0, `Không tìm thấy marker bắt đầu: ${startMarker}`);
  const end = src.indexOf(endMarker, start);
  assert.ok(end > start, `Không tìm thấy marker kết thúc: ${endMarker}`);
  return src.slice(start, end);
}

function createMemoryStorage(initial: Record<string, string> = {}) {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    get length() {
      return map.size;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    getItem(key: string) {
      return map.has(key) ? (map.get(key) as string) : null;
    },
    setItem(key: string, value: string) {
      map.set(key, String(value));
    },
    removeItem(key: string) {
      map.delete(key);
    },
    _dump() {
      return Object.fromEntries(map.entries());
    },
  };
}

interface CacheTestEnv {
  storage: ReturnType<typeof createMemoryStorage>;
  ctx: vm.Context;
  toasts: string[];
  calls: {
    draw: number;
    homeDraw: number;
    renderViz: number;
    updateStorageUsage: number;
    scheduleNotifBadgeRefresh: number;
    ttdFlushAuxOnly: number;
  };
  inspectIntermediateCache: () => {
    persistentKeys: number;
    persistentBytes: number;
    adminKeys: number;
    adminBytes: number;
    shareKeys: number;
    shareBytes: number;
    memoryItems: number;
    breakdown: {
      homeCards: number;
      treeLayoutAndSearch: number;
      calendar: number;
      adminCatalog: number;
      transientProps: number;
    };
  };
  clearIntermediateCaches: () => Promise<{
    freedBytes: number;
    clearedKeys: number;
    memoryItemsCleared: number;
    cacheStorageDeleted: number;
  }>;
  renderNotifMaintenance: () => void;
  renderSettingsModal: () => void;
  elements: Record<string, { innerHTML: string; textContent?: string; classList: { contains: (cls: string) => boolean; toggle: (cls: string, force?: boolean) => void } }>;
}

function createCacheTestEnv(initialStorage: Record<string, string> = {}): CacheTestEnv {
  const html = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
  const match = html.match(/<script type="text\/plain" id="tt-main">([\s\S]*?)<\/script>/);
  assert.ok(match && match[1], 'Không tìm thấy #tt-main trong index.html');
  const src = match[1];

  const storageBytesSlice = extractSlice(
    src,
    'function localStorageBytes()',
    'function projectedStorageBytes(',
  );
  const formatBytesSlice = extractSlice(
    src,
    'function formatBytes(n)',
    '/* === SAO LƯU LÊN GOOGLE DRIVE',
  );
  const cacheHelpersSlice = extractSlice(
    src,
    'function staleShareKeysInfo()',
    'function inspectDataFootprint()',
  );
  const settingsSlice = extractSlice(
    src,
    'function renderSettingsModal()',
    'function openSettingsModal()',
  );

  const storage = createMemoryStorage(initialStorage);
  const toasts: string[] = [];
  const calls = {
    draw: 0,
    homeDraw: 0,
    renderViz: 0,
    updateStorageUsage: 0,
    scheduleNotifBadgeRefresh: 0,
    ttdFlushAuxOnly: 0,
  };

  const elements: Record<string, { innerHTML: string; textContent?: string; classList: { contains: (cls: string) => boolean; toggle: (cls: string, force?: boolean) => void } }> = {
    '#settingBody': { innerHTML: '', classList: { contains: () => false, toggle: () => {} } },
    '#notifMaintenance': { innerHTML: '', classList: { contains: () => false, toggle: () => {} } },
    '#notifCacheStatus': { innerHTML: '', classList: { contains: () => false, toggle: () => {} } },
    '#notifCleanupSharesBtn': { innerHTML: '', textContent: '', classList: { contains: () => false, toggle: () => {} } },
    '#exportPreview': { innerHTML: '', classList: { contains: () => false, toggle: () => {} } },
    '#notifm': { innerHTML: '', classList: { contains: () => false, toggle: () => {} } },
  };

  const webCaches = new Map<string, boolean>([
    ['tt-svg-thumbs-v1', true],
    ['tt-static-cache-v1', true],
  ]);

  const ctx = vm.createContext({
    KEY: 'truyenthua-v1',
    LK: 'truyenthua-lines',
    localStorage: storage,
    caches: {
      keys: async () => Array.from(webCaches.keys()),
      delete: async (name: string) => webCaches.delete(name),
    },
    $: (sel: string) => elements[sel] || null,
    esc: (s: unknown) =>
      String(s ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;'),
    ALL: [],
    P: [],
    cur: null as string | null,
    visualizationMode: 'tree',
    photoMaxEdge: 160,
    appTheme: 'default',
    treeColorMode: 'branch',
    treeEdgeStyle: 'ortho',
    cardSizeMode: 'detail',
    siblingGroupThreshold: 4,
    pinGenerationLabels: true,
    treeLegendVisible: false,
    miniMapVisible: false,
    treeBottomBarOpen: false,
    advBottomBarOpen: false,
    showEvidence: false,
    BACKUP_WEEKDAYS: ['Chủ nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'],
    DRIVE_ICON_HTML: '',
    navigator: {},
    ttdS: { persisted: true, abLast: 0 },
    loadBackupPlan: () => ({ freq: 'weekly', weekday: 0, monthDay: 1, autoSnapshot: true, remindDownload: true, lastDownloadAt: 0, lastSnapshotAt: 0 }),
    abCfg: () => ({ on: true, min: 30 }),
    nextScheduledDate: () => null,
    isLineLocked: () => false,
    lineHasPassword: () => false,
    isNewLineGuideEnabled: () => true,
    recoveryDate: (ts: number) => String(ts),
    gdHasCloudServer: () => false,
    gdIsConnected: () => false,
    loadGDrivePrefs: () => ({}),
    gdStatusBadgeInfo: () => ({ label: '' }),
    _homeCardCache: new Map(),
    _homeDashCache: { key: '', model: null as unknown },
    homeDataRev: 1,
    bumpHomeDataRev: () => {
      ctx.homeDataRev += 1;
      ctx._homeDashCache.key = '';
    },
    cancelHomeMiniQueue: () => {},
    _idx: null as unknown,
    _peopleById: null as unknown,
    _searchIndex: new Map(),
    _widthCache: new Map(),
    _queryCache: null as unknown,
    _railItems: [] as unknown[],
    invalidateIndex: () => {
      ctx._idx = null;
      ctx._peopleById = null;
      ctx._searchIndex.clear();
      ctx._widthCache.clear();
      ctx._railItems = [];
    },
    _kdAnalysisCache: new Map(),
    adminTopCache: {} as Record<string, unknown>,
    adminCountryData: {} as Record<string, unknown>,
    adminCountries: null as unknown[] | null,
    adminCountriesPromise: null as unknown,
    syncedAdminCountries: new Set<string>(),
    adminCatalogCache: new Map(),
    adminCatalogVersion: 0,
    bumpAdminCatalogVersion: () => {
      ctx.adminCatalogVersion += 1;
      ctx.adminCatalogCache.clear();
    },
    exportPreviewHTML: '',
    exportPreviewMD: '',
    undoStack: [] as unknown[],
    redoStack: [] as unknown[],
    ttdOn: () => true,
    ttdFlush: (auxOnly: boolean) => {
      if (auxOnly) calls.ttdFlushAuxOnly++;
    },
    updateStorageUsage: () => {
      calls.updateStorageUsage++;
    },
    scheduleNotifBadgeRefresh: () => {
      calls.scheduleNotifBadgeRefresh++;
    },
    renderVisualizationPanel: () => {
      calls.renderViz++;
    },
    draw: () => {
      calls.draw++;
    },
    homeDraw: () => {
      calls.homeDraw++;
    },
    renderNotifModal: () => {},
    toast: (msg: string) => {
      toasts.push(msg);
    },
  });

  vm.runInContext(
    [
      storageBytesSlice,
      formatBytesSlice,
      cacheHelpersSlice,
      settingsSlice,
      `this.__exports = { inspectIntermediateCache, clearIntermediateCaches, renderNotifMaintenance, renderSettingsModal };`,
    ].join('\n'),
    ctx,
  );

  const exp = ctx.__exports as {
    inspectIntermediateCache: CacheTestEnv['inspectIntermediateCache'];
    clearIntermediateCaches: CacheTestEnv['clearIntermediateCaches'];
    renderNotifMaintenance: CacheTestEnv['renderNotifMaintenance'];
    renderSettingsModal: CacheTestEnv['renderSettingsModal'];
  };

  return {
    storage,
    ctx,
    toasts,
    calls,
    elements,
    inspectIntermediateCache: exp.inspectIntermediateCache,
    clearIntermediateCaches: exp.clearIntermediateCaches,
    renderNotifMaintenance: exp.renderNotifMaintenance,
    renderSettingsModal: exp.renderSettingsModal,
  };
}

async function runTests() {
  const now = Date.now();
  const twoDaysAgo = String(now - 48 * 60 * 60 * 1000);
  const recentLease = String(now - 5 * 60 * 1000);

  // Case 1: Mixed persistent caches, active share session, core user data, and in-memory caches
  {
    const env = createCacheTestEnv({
      'truyenthua-v1': JSON.stringify([{ id: 'p1', name: 'Thích Tâm Đạo', photo: 'data:image/jpeg;base64,ABC' }]),
      'truyenthua-lines': JSON.stringify([{ id: 'l1', name: 'Lâm Tế' }]),
      'truyenthua-colors': JSON.stringify({ 0: '#333' }),
      'truyenthua-folds': JSON.stringify({ l1: [] }),
      'truyenthua-peer-folds': JSON.stringify({ l1: {} }),
      'truyenthua-gdrive-prefs': JSON.stringify({ accountEmail: 'test@example.com' }),
      'truyenthua-backup-plan': JSON.stringify({ freq: 'weekly' }),
      'tt-last': 'l1',
      'tt-zoom': '1.2',
      'tt-admin-top-v1': JSON.stringify({ vn: { meta: { levels: [] }, data: {} } }),
      'tt-admin-countries': JSON.stringify([{ code: 'vn', name: 'Việt Nam' }]),
      'truyenthua-share-old1': JSON.stringify([{ id: 's1' }]),
      'truyenthua-share-lines-old1': JSON.stringify([{ id: 'sl1' }]),
      'truyenthua-share-active-old1': twoDaysAgo,
      'truyenthua-share-live1': JSON.stringify([{ id: 's2' }]),
      'truyenthua-share-active-live1': recentLease,
    });

    const person = { id: 'p1', name: 'Thích Tâm Đạo', photo: 'data:image/jpeg;base64,ABC', _srch: 'thich tam dao', _srt: 1 };
    env.ctx.ALL = [person];
    env.ctx.P = [person];
    env.ctx.undoStack = [{ action: 'edit' }];
    env.ctx.redoStack = [{ action: 'redo' }];
    env.ctx._homeCardCache.set('l1', { sig: 'abc', g: 3, rt: ['Tổ'], mn: '<svg/>' });
    env.ctx._homeDashCache = { key: 'k1', model: { summary: true } };
    env.ctx._idx = { kidsMap: new Map() };
    env.ctx._peopleById = new Map([['p1', person]]);
    env.ctx._searchIndex.set('p1', 'thich tam dao');
    env.ctx._widthCache.set('p1', 180);
    env.ctx._queryCache = { q: 'tam', hits: [person] };
    env.ctx._railItems = [{ gen: 0 }];
    env.ctx._kdAnalysisCache.set('1983', { year: 1983 });
    env.ctx.adminTopCache = { vn: { data: {} } };
    env.ctx.adminCountryData = { vn: { meta: {} } };
    env.ctx.adminCountries = [{ code: 'vn' }];
    env.ctx.syncedAdminCountries.add('vn');
    env.ctx.adminCatalogCache.set('vn:0', { top: new Map() });
    env.ctx.exportPreviewHTML = '<html>cached export</html>';
    env.ctx.exportPreviewMD = '# cached export';

    const before = env.inspectIntermediateCache();
    assert.equal(before.adminKeys, 2, 'Phải phát hiện 2 khóa cache địa giới (tt-admin-*)');
    assert.equal(before.shareKeys, 3, 'Chỉ tính 3 khóa share quá hạn, không tính phiên đang mở');
    assert.equal(before.persistentKeys, 5);
    assert.ok(before.persistentBytes > 0);
    assert.equal(before.breakdown.homeCards, 2);
    assert.equal(before.breakdown.treeLayoutAndSearch, 6);
    assert.equal(before.breakdown.calendar, 1);
    assert.equal(before.breakdown.adminCatalog, 4);
    assert.equal(before.breakdown.transientProps, 2);
    assert.equal(before.memoryItems, 15);

    // Settings modal no longer duplicates the two cleanup buttons; links to #notifm instead
    env.renderSettingsModal();
    const settingsHtml = env.elements['#settingBody'].innerHTML;
    assert.equal(settingsHtml.includes('data-a="settingClearCache"'), false, 'Nút Xóa cache trung gian đã được chuyển khỏi Cài đặt');
    assert.equal(settingsHtml.includes('data-a="notifCleanupShares"'), false, 'Nút Dọn dữ liệu share cũ đã được chuyển khỏi Cài đặt');
    assert.ok(settingsHtml.includes('data-a="openNotifs"'), 'Cài đặt vẫn có lối tắt mở modal Thông báo lưu trữ & sao lưu');

    // Notification modal renders both cleanup buttons and live cache status
    env.renderNotifMaintenance();
    const notifMaintHtml = env.elements['#notifMaintenance'].innerHTML;
    assert.ok(notifMaintHtml.includes('data-a="notifCleanupShares"'), 'Modal thông báo phải có nút data-a="notifCleanupShares"');
    assert.ok(notifMaintHtml.includes('Dọn dữ liệu share cũ (3)'), 'Nút phải hiển thị số lượng dữ liệu share cũ khi có mục quá hạn');
    assert.ok(notifMaintHtml.includes('data-a="settingClearCache"'), 'Modal thông báo phải có nút data-a="settingClearCache"');
    assert.ok(notifMaintHtml.includes('Xóa cache trung gian'), 'Nút phải hiển thị nhãn Xóa cache trung gian');
    assert.ok(notifMaintHtml.includes('id="notifCacheStatus"'), 'Phải có ghi chú trạng thái cache trung gian trong modal thông báo');
    assert.ok(notifMaintHtml.includes('15</b> mục đệm'), 'Ghi chú phải hiển thị đúng số mục đệm hiện có');

    const result = await env.clearIntermediateCaches();
    assert.equal(result.clearedKeys, 5, 'Phải xóa đúng 5 khóa cache trung gian');
    assert.equal(result.memoryItemsCleared, 15, 'Phải báo cáo đúng 15 mục đệm đã dọn');
    assert.equal(result.cacheStorageDeleted, 2, 'Phải xóa 2 kho Web Cache Storage nếu trình duyệt hỗ trợ');
    assert.ok(result.freedBytes > 0, 'Phải giải phóng được dung lượng localStorage');

    // Verify persistent user data & active share session remain intact
    const dump = env.storage._dump();
    assert.equal(dump['tt-admin-top-v1'], undefined);
    assert.equal(dump['tt-admin-countries'], undefined);
    assert.equal(dump['truyenthua-share-old1'], undefined);
    assert.equal(dump['truyenthua-share-lines-old1'], undefined);
    assert.equal(dump['truyenthua-share-active-old1'], undefined);

    assert.ok(dump['truyenthua-share-live1'], 'Phiên share đang hoạt động phải được giữ lại');
    assert.ok(dump['truyenthua-share-active-live1'], 'Lease của phiên share đang hoạt động phải được giữ lại');
    assert.ok(dump['truyenthua-v1'], 'Dữ liệu thành viên chính phải được giữ nguyên');
    assert.ok(dump['truyenthua-lines'], 'Danh sách dòng truyền thừa phải được giữ nguyên');
    assert.ok(dump['truyenthua-colors'], 'Bảng màu phải được giữ nguyên');
    assert.ok(dump['truyenthua-folds'], 'Trạng thái thu gọn nhánh phải được giữ nguyên');
    assert.ok(dump['truyenthua-peer-folds'], 'Trạng thái thu gọn ngang hàng phải được giữ nguyên');
    assert.ok(dump['truyenthua-gdrive-prefs'], 'Cấu hình Google Drive phải được giữ nguyên');
    assert.ok(dump['truyenthua-backup-plan'], 'Kế hoạch sao lưu phải được giữ nguyên');
    assert.equal(dump['tt-last'], 'l1', 'Dòng mở gần nhất phải được giữ nguyên');
    assert.equal(dump['tt-zoom'], '1.2', 'Mức zoom phải được giữ nguyên');

    // Verify in-memory caches cleared while photos & undo history preserved
    assert.equal(env.ctx._homeCardCache.size, 0);
    assert.equal(env.ctx._homeDashCache.model, null);
    assert.equal(env.ctx._idx, null);
    assert.equal(env.ctx._peopleById, null);
    assert.equal(env.ctx._searchIndex.size, 0);
    assert.equal(env.ctx._widthCache.size, 0);
    assert.equal(env.ctx._queryCache, null);
    assert.equal(env.ctx._kdAnalysisCache.size, 0);
    assert.equal(Object.keys(env.ctx.adminTopCache).length, 0);
    assert.equal(Object.keys(env.ctx.adminCountryData).length, 0);
    assert.equal(env.ctx.adminCountries, null);
    assert.equal(env.ctx.syncedAdminCountries.size, 0);
    assert.equal(env.ctx.adminCatalogCache.size, 0);
    assert.equal(env.ctx.exportPreviewHTML, '');
    assert.equal(env.ctx.exportPreviewMD, '');
    assert.equal('_srch' in person, false);
    assert.equal('_srt' in person, false);

    assert.equal(person.photo, 'data:image/jpeg;base64,ABC', 'Ảnh chân dung không được bị xóa');
    assert.equal(env.ctx.undoStack.length, 1, 'Lịch sử hoàn tác đang làm việc phải được giữ lại');
    assert.equal(env.ctx.redoStack.length, 1, 'Lịch sử làm lại phải được giữ lại');

    assert.equal(env.calls.homeDraw, 1, 'Trang chủ phải được vẽ lại khi đang ở ngoài trang chủ');
    assert.equal(env.calls.updateStorageUsage, 1);
    assert.equal(env.calls.scheduleNotifBadgeRefresh, 1);
    assert.equal(env.calls.ttdFlushAuxOnly, 1);
    assert.ok(env.elements['#notifCacheStatus'].innerHTML.includes('đang sạch'), 'Trạng thái cache trong modal thông báo phải cập nhật ngay');
    assert.equal(env.elements['#notifCleanupSharesBtn'].textContent, 'Dọn dữ liệu share cũ', 'Nhãn nút Dọn dữ liệu share cũ phải trở về mặc định khi đã sạch');
    assert.ok(env.toasts[0]?.includes('Đã xóa cache trung gian'));

    // Second run should be a clean no-op
    const after = env.inspectIntermediateCache();
    assert.equal(after.persistentKeys, 0);
    assert.equal(after.memoryItems, 0);
    const secondResult = await env.clearIntermediateCaches();
    assert.equal(secondResult.clearedKeys, 0);
    assert.equal(secondResult.memoryItemsCleared, 0);
    assert.equal(secondResult.freedBytes, 0);
    assert.ok(env.toasts[1]?.includes('đã sạch'));
  }

  // Case 2: Redraw behavior when viewing a lineage tree or visualization panel, plus open export preview protection
  {
    const env = createCacheTestEnv({});
    env.ctx.cur = 'l1';
    env.ctx.visualizationMode = 'tree';
    env.elements['#exportPreview'].classList = { contains: (cls: string) => cls === 'open', toggle: () => {} };
    env.ctx.exportPreviewHTML = '<html>active preview</html>';

    await env.clearIntermediateCaches();
    assert.equal(env.calls.draw, 1, 'Đang mở sơ đồ cây thì phải vẽ lại cây');
    assert.equal(env.ctx.exportPreviewHTML, '<html>active preview</html>', 'Không xóa preview xuất khi modal preview đang mở');

    env.ctx.visualizationMode = 'map';
    await env.clearIntermediateCaches();
    assert.equal(env.calls.renderViz, 1, 'Đang mở chế độ trực quan hóa khác thì phải vẽ lại visualization panel');
  }

  console.log('✓ Tất cả kiểm thử xóa cache trung gian đều đạt (2 kịch bản).');
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
