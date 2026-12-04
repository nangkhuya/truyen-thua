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

interface LocationTestEnv {
  hometownStayLocationLabel: (stay: Record<string, unknown>) => string;
  offlineAdminFallbackData: (code: string) => {
    meta?: { levels?: Array<{ key: string; name_local?: string; name_en?: string }> };
    data?: Record<string, Array<Record<string, unknown>>>;
    _isOfflineBuiltin?: boolean;
  } | null;
  matchAdminRow: (
    rows: Array<Record<string, unknown>>,
    target: Record<string, unknown>,
  ) => Record<string, unknown> | null;
  panelHometownStaysMarkup: (person: Record<string, unknown>) => string;
  hometownStayEditor: (person: Record<string, unknown>) => string;
  hometownStayRow: (stay?: Record<string, unknown>, index?: number) => string;
  getPersonTempleStays: (person: Record<string, unknown>) => Array<Record<string, unknown>>;
  templeStayEditor: (person: Record<string, unknown>) => string;
  readHometownStayFormFromRows: (rows: Array<Record<string, unknown>>) => Array<Record<string, unknown>>;
  syncHometownPlaceOnRow: (row: Record<string, unknown>) => void;
  detectAdminCountryCode: (address?: string, adminPath?: Array<Record<string, unknown>>, country?: string) => string;
  legacyHometown: (person: Record<string, unknown>) => string;
  primaryHometownStay: (stays: Array<Record<string, unknown>>) => Record<string, unknown> | null;
}

function createLocationTestEnv(): LocationTestEnv {
  const html = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
  const match = html.match(/<script type="text\/plain" id="tt-main">([\s\S]*?)<\/script>/);
  assert.ok(match && match[1], 'Không tìm thấy #tt-main trong index.html');
  const src = match[1];

  const templeSlice = extractSlice(
    src,
    'function getPersonTempleStays(person)',
    'function renderTempleNav(',
  );
  const helpersSlice = extractSlice(
    src,
    'function stripLatinDiacritics(value)',
    'function renderHometownDirectoryView()',
  );
  const panelSlice = extractSlice(
    src,
    'function hasRecordedDeath(person)',
    'let pnViewTab=',
  );
  const countrySlice = extractSlice(
    src,
    'const ADMIN_API=',
    'function countrySearchMatches(',
  );
  const countryHelpersSlice = extractSlice(
    src,
    'function countrySearchMatches(',
    'function renderCountryChoices(',
  );
  const adminSyncSlice = extractSlice(
    src,
    'function offlineAdminFallbackData(code)',
    'function syncStoredAdministrativeNames(',
  );
  const pickerHelpersSlice = extractSlice(
    src,
    'function adminRows(data,key)',
    'function renderAdminLevelMenu(',
  );
  const hometownSyncSlice = extractSlice(
    src,
    'function syncHometownPlace(row)',
    'async function initHometownPlacePicker(',
  );

  // Stub lightweight DOM document for readHometownStayForm
  const mockDocState: { rows: Array<Record<string, unknown>> } = { rows: [] };
  const ctx = vm.createContext({
    P: [],
    LN: [],
    cur: 'line-1',
    adminCountries: [
      { code: 'vn', name: 'Việt Nam', en: 'Vietnam', local: 'Việt Nam', aliases: ['Vietnam', 'VN'] },
      { code: 'us', name: 'Hoa Kỳ', en: 'United States', local: 'United States', aliases: ['USA', 'Mỹ'] },
    ],
    adminCountryData: {},
    localStorage: { getItem: () => null, setItem: () => {} },
    document: {
      querySelectorAll: (sel: string) => (sel === '[data-hometown-stay-row]' ? mockDocState.rows : []),
    },
    esc: (s: unknown) =>
      String(s ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;'),
    ensureLineTemples: () => [],
    normalizedMonasticEvents: () => [],
    yearFromEntry: (v: unknown) => {
      const m = String(v || '').match(/\b(1\d{3}|20\d{2})\b/);
      return m ? Number(m[1]) : null;
    },
    structuredDateText: (v: unknown) => String(v || ''),
    formatDateCalSupHtml: (v: unknown) => String(v || ''),
    roleBadgeMarkup: (r: unknown) => String(r || ''),
    isLineLocked: () => false,
    renderTempleNav: () => '',
    directorySearchText: () => '',
  });

  const code = [
    countrySlice,
    countryHelpersSlice,
    templeSlice,
    helpersSlice,
    panelSlice,
    adminSyncSlice,
    pickerHelpersSlice,
    hometownSyncSlice,
    `
    this.__exports = {
      hometownStayLocationLabel,
      offlineAdminFallbackData,
      matchAdminRow,
      panelHometownStaysMarkup,
      hometownStayEditor,
      hometownStayRow,
      getPersonTempleStays,
      templeStayEditor,
      readHometownStayForm,
      syncHometownPlace,
      detectAdminCountryCode,
      legacyHometown,
      primaryHometownStay,
    };
    `,
  ].join('\n');

  vm.runInContext(code, ctx);
  const exp = ctx.__exports as Omit<
    LocationTestEnv,
    'readHometownStayFormFromRows' | 'syncHometownPlaceOnRow'
  > & {
    readHometownStayForm: () => Array<Record<string, unknown>>;
    syncHometownPlace: (row: Record<string, unknown>) => void;
  };

  return {
    ...exp,
    readHometownStayFormFromRows: (rows) => {
      mockDocState.rows = rows;
      return exp.readHometownStayForm();
    },
    syncHometownPlaceOnRow: exp.syncHometownPlace,
  };
}

function makeMockRow(opts: {
  stayId?: string;
  country?: string;
  countryName?: string;
  countrySearch?: string;
  path?: Array<Record<string, unknown>>;
  builtinOnly?: boolean;
  preservePath?: boolean;
  detail?: string;
  location?: string;
  from?: string;
  to?: string;
  oldAddresses?: string[];
  notes?: string;
  levelSelects?: Array<{
    value: string;
    searchValue?: string;
    adminRows?: Array<Record<string, unknown>>;
    adminMeta?: { key: string; name_local?: string; name_en?: string };
  }>;
}) {
  const dataset: Record<string, string> = {
    hometownStayId: opts.stayId ?? 'hs-1',
    hometownCountry: opts.country ?? '',
    hometownCountryName: opts.countryName ?? '',
    hometownPath: JSON.stringify(opts.path ?? []),
    hometownBuiltinOnly: opts.builtinOnly ? '1' : '0',
    hometownPreservePath: opts.preservePath ? '1' : '0',
  };

  const detailInput = { value: opts.detail ?? '' };
  const locationInput = { value: opts.location ?? '' };
  const fromInput = { value: opts.from ?? '' };
  const toInput = { value: opts.to ?? '' };
  const notesInput = { value: opts.notes ?? '' };
  const countrySearchInput = { value: opts.countrySearch ?? '' };
  const countrySelect = { value: opts.country ?? '' };
  const quickVnBtn = { hidden: false };
  const oldAddrInputs = (opts.oldAddresses ?? []).map((a) => ({ value: a }));

  const levelSelectObjs = (opts.levelSelects ?? []).map((ls) => {
    const searchEl = { value: ls.searchValue ?? '' };
    return {
      value: ls.value,
      _adminRows: ls.adminRows ?? [],
      _adminMeta: ls.adminMeta,
      closest: (s: string) =>
        s === '.admin-level-picker'
          ? { querySelector: (q: string) => (q === '[data-hometown-admin-search]' ? searchEl : null) }
          : null,
    };
  });

  const adminBox = {
    querySelectorAll: (s: string) => (s === '[data-hometown-admin-level]' ? levelSelectObjs : []),
  };

  return {
    dataset,
    querySelector: (s: string) => {
      if (s === '[data-hometown-country]') return countrySelect;
      if (s === '[data-hometown-country-search]') return countrySearchInput;
      if (s === '[data-hometown-admin]') return adminBox;
      if (s === '[data-a="hometownQuickVn"]') return quickVnBtn;
      if (s === '[data-hometown-stay-field="detail"]') return detailInput;
      if (s === '[data-hometown-stay-field="location"]') return locationInput;
      if (s === '[data-hometown-stay-field="from"]') return fromInput;
      if (s === '[data-hometown-stay-field="to"]') return toInput;
      if (s === '[data-hometown-stay-field="notes"]') return notesInput;
      return null;
    },
    querySelectorAll: (s: string) => (s === '[data-hometown-address]' ? oldAddrInputs : []),
  };
}

function runTests(): void {
  const env = createLocationTestEnv();
  let passed = 0;
  const test = (name: string, fn: () => void) => {
    fn();
    console.log(`PASS: ${name}`);
    passed += 1;
  };

  test('1. hometownStayLocationLabel ghép chi tiết + địa giới + quốc gia và khử trùng lặp', () => {
    assert.equal(
      env.hometownStayLocationLabel({
        detail: 'Thôn Mỹ Phú',
        country: 'vn',
        countryName: 'Việt Nam',
        adminPath: [
          { name: 'Khánh Hòa' },
          { name: 'Xã An Hải' },
        ],
      }),
      'Thôn Mỹ Phú · Xã An Hải · Khánh Hòa · Việt Nam',
    );
    // Trùng tên tỉnh thì không lặp lại detail
    assert.equal(
      env.hometownStayLocationLabel({
        detail: 'Khánh Hòa',
        country: 'vn',
        countryName: 'Việt Nam',
        adminPath: [{ name: 'Khánh Hòa' }],
      }),
      'Khánh Hòa · Việt Nam',
    );
    // Chỉ nhập tự do không chọn quốc gia vẫn giữ nguyên
    assert.equal(
      env.hometownStayLocationLabel({ detail: 'làng An Hải, Tuy An, Phú Yên' }),
      'Làng An Hải, Tuy An, Phú Yên',
    );
  });

  test('2. offlineAdminFallbackData và matchAdminRow hoạt động ngoại tuyến cho Việt Nam', () => {
    const vnData = env.offlineAdminFallbackData('vn');
    assert.ok(vnData && vnData._isOfflineBuiltin);
    const rows = vnData?.data?.level_0 || [];
    assert.ok(rows.length >= 63, 'Phải có đầy đủ danh mục Tỉnh/TP ngoại tuyến');
    assert.ok(env.matchAdminRow(rows, { name: 'khanh hoa' }), 'Khớp không dấu Khánh Hòa');
    assert.ok(env.matchAdminRow(rows, { name: 'TP HCM' }), 'Khớp viết tắt TP. Hồ Chí Minh');
    assert.ok(env.matchAdminRow(rows, { name: 'Hue' }), 'Khớp Huế');
  });

  test('3. panelHometownStaysMarkup hiển thị đầy đủ từ hometownStays, adminPath/country hoặc legacyHometown', () => {
    const htmlFromStays = env.panelHometownStaysMarkup({
      hometownStays: [
        {
          id: 'hs-1',
          detail: 'Làng An Hải',
          country: 'vn',
          countryName: 'Việt Nam',
          adminPath: [{ name: 'Phú Yên' }],
          from: '1983',
          oldAddresses: ['Xã An Hải, huyện Tuy An, tỉnh Phú Khánh'],
          notes: 'Sinh quán',
        },
      ],
    });
    assert.ok(htmlFromStays.includes('Làng An Hải · Phú Yên · Việt Nam'));
    assert.ok(htmlFromStays.includes('Từ 1983'));
    assert.ok(htmlFromStays.includes('Địa chỉ cũ:'));
    assert.ok(htmlFromStays.includes('Sinh quán'));

    // Trường hợp hồ sơ chỉ có country + adminPath (không có hometownStays)
    const htmlFromRootFields = env.panelHometownStaysMarkup({
      country: 'vn',
      countryName: 'Việt Nam',
      adminPath: [{ name: 'Khánh Hòa' }, { name: 'Phường Lộc Thọ' }],
    });
    assert.ok(htmlFromRootFields.includes('Phường Lộc Thọ · Khánh Hòa · Việt Nam'));

    // Trường hợp dữ liệu cũ chỉ có person.hometown
    const htmlFromLegacy = env.panelHometownStaysMarkup({
      hometown: 'Xã Diên An, Diên Khánh, Khánh Hòa',
    });
    assert.ok(htmlFromLegacy.includes('Xã Diên An, Diên Khánh, Khánh Hòa'));
  });

  test('4. syncHometownPlace và readHometownStayForm không làm mất dữ liệu khi ngoại tuyến hoặc gõ tự do', () => {
    // 4a. Đang có path 2 cấp, nhưng offline chỉ load cấp Tỉnh/TP -> giữ nguyên cấp Xã/Phường đã lưu
    const rowOffline = makeMockRow({
      country: 'vn',
      countryName: 'Việt Nam',
      builtinOnly: true,
      path: [
        { id: '1', name: 'Khánh Hòa', level: 'Tỉnh', key: 'level_0' },
        { id: '2', name: 'Phường Lộc Thọ', level: 'Phường', key: 'level_1' },
      ],
      detail: 'Thôn Tây',
      levelSelects: [
        {
          value: 'builtin-vn-33',
          searchValue: 'Khánh Hòa',
          adminRows: [{ id: 'builtin-vn-33', name_local: 'Khánh Hòa', name_en: 'Khanh Hoa' }],
          adminMeta: { key: 'level_0', name_local: 'Tỉnh / Thành phố', name_en: 'Province' },
        },
      ],
    });
    env.syncHometownPlaceOnRow(rowOffline);
    const savedOffline = env.readHometownStayFormFromRows([rowOffline]);
    assert.equal(savedOffline.length, 1);
    assert.equal((savedOffline[0].adminPath as Array<Record<string, unknown>>).length, 2);
    assert.equal(savedOffline[0].location, 'Thôn Tây · Phường Lộc Thọ · Khánh Hòa · Việt Nam');

    // 4b. Khi danh mục trực tuyến hoàn toàn lỗi (không có select), vẫn giữ nguyên adminPath và country
    const rowNoApi = makeMockRow({
      country: 'zz',
      countryName: 'Quốc gia khác',
      preservePath: true,
      path: [{ id: '9', name: 'Vùng A' }],
      detail: 'Làng B',
    });
    env.syncHometownPlaceOnRow(rowNoApi);
    const savedNoApi = env.readHometownStayFormFromRows([rowNoApi]);
    assert.equal(savedNoApi.length, 1);
    assert.equal(savedNoApi[0].country, 'zz');
    assert.equal((savedNoApi[0].adminPath as Array<Record<string, unknown>>).length, 1);

    // 4c. Chỉ gõ tự do trong ô Chi tiết hoặc gõ tên quốc gia mà chưa bấm dropdown -> không bị xóa mất
    const rowFreeText = makeMockRow({
      countrySearch: 'Việt Nam',
      detail: 'Thôn Hòa Bình, Xã An Ninh',
      from: '1983',
    });
    const savedFree = env.readHometownStayFormFromRows([rowFreeText]);
    assert.equal(savedFree.length, 1);
    assert.equal(savedFree[0].country, 'vn');
    assert.equal(savedFree[0].detail, 'Thôn Hòa Bình, Xã An Ninh');
    assert.equal(savedFree[0].from, '1983');
    assert.equal(savedFree[0].location, 'Thôn Hòa Bình, Xã An Ninh · Việt Nam');
  });

  test('5. hometownStayEditor và templeStayEditor khôi phục dữ liệu cũ để chỉnh sửa an toàn', () => {
    const editorHtml = env.hometownStayEditor({
      hometown: 'Xã An Hải, Tuy An, Phú Yên',
    });
    assert.ok(editorHtml.includes('value="Xã An Hải, Tuy An, Phú Yên"'));
    assert.ok(editorHtml.includes('data-hometown-country="vn"'));

    const templeStays = env.getPersonTempleStays({
      place: 'Chùa Long Sơn',
      role: 'Trụ trì',
    });
    assert.equal(templeStays.length, 1);
    assert.equal(templeStays[0].temple, 'Chùa Long Sơn');
    assert.equal(templeStays[0].role, 'Trụ trì');

    const templeHtml = env.templeStayEditor({ place: 'Chùa Long Sơn', role: 'Trụ trì' });
    assert.ok(templeHtml.includes('value="Chùa Long Sơn"'));
  });

  console.log(`\nTất cả ${passed} test địa điểm & quê quán đều ĐẠT.`);
}

runTests();
