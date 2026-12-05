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

interface SearchTestEnv {
  src: string;
  html: string;
  setQuery: (value: string) => void;
  setVisualizationMode: (mode: string) => void;
  searchResultGroups: () => {
    direct: Array<Record<string, unknown>>;
    otherMatches: Array<Record<string, unknown>>;
    related: Array<Record<string, unknown>>;
    temples: Array<{ place: Record<string, unknown>; kind: string; kindLabel: string; monkCount: number; abbotCount: number }>;
    hermitages: Array<{ place: Record<string, unknown>; kind: string; kindLabel: string; monkCount: number; abbotCount: number }>;
    hometowns: Array<{ label: string; displayLabel: string; oldAddresses: string[]; people: Array<Record<string, unknown>> }>;
    countries: Array<{ name: string; code: string; memberCount: number; placeCount: number; hometownCount: number; sampleProvinces: string[] }>;
    entityTotal: number;
    peopleTotal: number;
    total: number;
  };
  updateSearchHighlights: (options?: { hideResults?: boolean }) => void;
  personMatchesAdmin: (person: Record<string, unknown>, admin: string) => boolean;
  getSearchResultsEl: () => { hidden: boolean; innerHTML: string };
  getSearchInputEl: () => { placeholder: string };
  getStatusText: () => string;
}

function createSearchTestEnv(): SearchTestEnv {
  const html = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
  const match = html.match(/<script type="text\/plain" id="tt-main">([\s\S]*?)<\/script>/);
  assert.ok(match && match[1], 'Không tìm thấy #tt-main trong index.html');
  const src = match[1];

  const searchCoreSlice = extractSlice(
    src,
    'const nz=s=>',
    'const ADV_BUILTIN_PRESETS=',
  );
  const personMatchSlice = extractSlice(
    src,
    'function personMatchesAdmin(p,admin)',
    'function personMatchesCompleteness(p,mode)',
  );
  const templeSlice = extractSlice(
    src,
    'function lineTemples(',
    'function renderTempleNav(',
  );
  const helpersSlice = extractSlice(
    src,
    'function stripLatinDiacritics(value)',
    'function renderHometownDirectoryView()',
  );
  const panelLegacySlice = extractSlice(
    src,
    'function hasRecordedDeath(person)',
    'function groupTempleStays(',
  );
  const adminCountrySlice = extractSlice(
    src,
    'function resolveAdminUnitItemName(',
    'function renderCountryChoices(',
  );
  const updateHighlightsSlice = extractSlice(
    src,
    'function updateSearchHighlights(',
    'function showSearchPerson(',
  );

  const searchResultsEl = { hidden: true, innerHTML: '', style: {} as Record<string, string> };
  const searchInputEl = { placeholder: '' };
  const statusEl = { textContent: '' };

  const people = [
    {
      id: 'p1',
      lin: 'l1',
      name: 'Thích Trừng Giác',
      secular: 'Nguyễn Văn A',
      hao: 'Tâm Hòa',
      place: 'Chùa Linh Phong',
      country: 'vn',
      countryName: 'Việt Nam',
      adminPath: [{ name: 'Khánh Hòa' }, { name: 'Xã Hòa Thắng' }],
      born: '1944',
      died: '2023',
      templeStays: [{ temple: 'Chùa Linh Phong', role: 'Trụ trì', from: '1980', to: '2023' }],
      hometownStays: [
        {
          id: 'hs-1',
          detail: 'Thôn Mỹ Phú',
          country: 'vn',
          countryName: 'Việt Nam',
          adminPath: [{ name: 'Khánh Hòa' }, { name: 'Xã Hòa Thắng' }],
          oldAddresses: ['Hòa Thắng, Phú Khánh'],
        },
      ],
    },
    {
      id: 'p2',
      lin: 'l1',
      name: 'Thích Tâm Đức',
      teacher: 'p1',
      place: 'Chùa Linh Phong',
      country: 'vn',
      countryName: 'Việt Nam',
      adminPath: [{ name: 'Khánh Hòa' }, { name: 'Phường Lộc Thọ' }],
      born: '1987',
      templeStays: [
        { temple: 'Chùa Linh Phong', role: 'Trụ trì', from: '2023', to: '' },
        { temple: 'Tịnh thất Bửu Sơn', role: 'Tu học', from: '2010', to: '2015' },
      ],
    },
    {
      id: 'p3',
      lin: 'l1',
      name: 'Thích Minh Không',
      teacher: 'p1',
      place: 'Chùa Bát Nhã',
      country: 'us',
      countryName: 'Hoa Kỳ',
      adminPath: [{ name: 'California' }],
      born: '1975',
      templeStays: [{ temple: 'Niệm Phật Đường Liên Hoa', role: 'Trụ trì', from: '2018', to: '' }],
    },
  ];

  const lines = [
    {
      id: 'l1',
      name: 'Tổ Đình Linh Phong',
      temples: [
        {
          id: 't1',
          kind: 'temple',
          name: 'Chùa Linh Phong',
          address: 'Xã Hòa Thắng, Khánh Hòa, Việt Nam',
          foundedYear: '1920',
          branch: 'Lâm Tế',
          founder: 'Tổ Khai Sơn',
        },
        {
          id: 't2',
          kind: 'temple',
          name: 'Chùa Bát Nhã',
          address: 'California, Hoa Kỳ',
          foundedYear: '1998',
        },
      ],
      hermitages: [
        {
          id: 'h1',
          kind: 'hermitage',
          name: 'Tịnh thất Bửu Sơn',
          address: 'Nha Trang, Khánh Hòa, Việt Nam',
        },
        {
          id: 'h2',
          kind: 'hermitage',
          name: 'Niệm Phật Đường Liên Hoa',
          address: 'San Jose, California, Hoa Kỳ',
        },
      ],
      hometowns: [
        {
          id: 'hm1',
          name: 'Xã Hòa Thắng · Khánh Hòa · Việt Nam',
          oldAddresses: ['Hòa Thắng, Phú Khánh'],
          notes: 'Vùng ven biển Khánh Hòa',
        },
      ],
    },
  ];

  const byMap = new Map(people.map((p) => [p.id, p]));
  const genMap = new Map<string, number>([
    ['p1', 0],
    ['p2', 1],
    ['p3', 1],
  ]);

  const ctx = vm.createContext({
    P: people,
    ALL: people,
    LN: lines,
    cur: 'l1',
    q: '',
    sel: null,
    _queryCache: null,
    _searchIndex: new Map(),
    visualizationMode: 'tree',
    miniMapVisible: false,
    aggregateGroups: [],
    col: new Set(),
    SAMPLE_TEMPLES: [],
    EMPTY_ARRAY: [],
    adminCountries: [
      { code: 'vn', name: 'Việt Nam', en: 'Vietnam', local: 'Việt Nam', aliases: ['Vietnam', 'Viet Nam', 'VN'] },
      { code: 'us', name: 'Hoa Kỳ', en: 'United States', local: 'United States', aliases: ['USA', 'Mỹ', 'United States'] },
    ],
    adminCountryData: {},
    localStorage: { getItem: () => null, setItem: () => {} },
    Intl,
    $: (selector: string) => {
      if (selector === '#searchResults') return searchResultsEl;
      if (selector === '#q') return searchInputEl;
      if (selector === '#st') return statusEl;
      if (selector === '.app-header') return { getBoundingClientRect: () => ({ bottom: 56 }) };
      return null;
    },
    esc: (s: unknown) =>
      String(s ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;'),
    by: (id: string) => byMap.get(String(id)) || null,
    gen: (p: { id: string }) => genMap.get(String(p.id)) ?? 0,
    kids: (id: string) => people.filter((p) => p.teacher === id),
    full: (p: { born?: string; died?: string }) => [p.born, p.died].filter(Boolean).join(' – '),
    rankPrefix: () => '',
    profileProgressMarkup: () => '',
    structuredDateText: (v: unknown) => String(v || ''),
    monasticEventSummary: () => '',
    normalizedMonasticEvents: () => [],
    contribEventSummary: () => '',
    personDisplayRelations: () => [],
    exportTreeCompare: (a: { name?: string }, b: { name?: string }) => String(a.name || '').localeCompare(String(b.name || ''), 'vi'),
    compareDiscipleTreeOrder: () => 0,
    templeStayStartSortKey: () => 0,
    yearFromEntry: (v: unknown) => {
      const m = String(v || '').match(/\d{4}/);
      return m ? Number(m[0]) : null;
    },
    getIndex: () => ({ maxGen: 1 }),
    hasAdvancedFilter: () => false,
    matchesAdvanced: () => true,
    renderVisualizationPanel: () => {},
    syncGraph3DHighlight: () => {},
    displayDescSet: () => new Set(),
    invalidateIndex: () => {},
    save: () => {},
    pushUndo: () => {},
    toast: () => {},
    isLineLocked: () => false,
    requireLineUnlocked: () => true,
    recordRecentEdit: () => {},
    ensureAdminDataForCurrentData: () => {},
    updateStorageUsage: () => {},
  });

  const code = [
    helpersSlice,
    adminCountrySlice,
    templeSlice,
    panelLegacySlice,
    searchCoreSlice,
    personMatchSlice,
    updateHighlightsSlice,
    `
    this.__exports = {
      setQuery: (value) => { q = String(value || ''); _queryCache = null; },
      setVisualizationMode: (mode) => { visualizationMode = mode; },
      searchResultGroups,
      updateSearchHighlights,
      personMatchesAdmin,
    };
    `,
  ].join('\n');

  vm.runInContext(code, ctx);
  const exp = ctx.__exports as {
    setQuery: (v: string) => void;
    setVisualizationMode: (m: string) => void;
    searchResultGroups: SearchTestEnv['searchResultGroups'];
    updateSearchHighlights: SearchTestEnv['updateSearchHighlights'];
    personMatchesAdmin: SearchTestEnv['personMatchesAdmin'];
  };

  return {
    src,
    html,
    ...exp,
    getSearchResultsEl: () => searchResultsEl,
    getSearchInputEl: () => searchInputEl,
    getStatusText: () => statusEl.textContent,
  };
}

function runTests(): void {
  const env = createSearchTestEnv();
  const norm = <T>(v: T): T => JSON.parse(JSON.stringify(v));
  let passed = 0;
  const test = (name: string, fn: () => void) => {
    fn();
    console.log(`PASS: ${name}`);
    passed += 1;
  };

  test('1. Toàn bộ script #tt-main biên dịch hợp lệ sau khi nâng cấp tìm kiếm đa đối tượng', () => {
    assert.doesNotThrow(() => new Function(env.src));
  });

  test('2. Tìm kiếm chùa trả về đúng cơ sở Chùa / Tổ đình và hiển thị thẻ cơ sở trong modal', () => {
    env.setVisualizationMode('tree');
    env.setQuery('chùa linh phong');
    const groups = env.searchResultGroups();
    assert.equal(groups.direct.length, 0);
    assert.ok(groups.temples.length >= 1, 'Phải tìm thấy Chùa Linh Phong');
    assert.equal(groups.temples[0].place.name, 'Chùa Linh Phong');
    assert.equal(groups.temples[0].monkCount, 2);
    assert.equal(groups.temples[0].abbotCount, 2);
    assert.equal(groups.hermitages.length, 0);

    env.updateSearchHighlights();
    const sr = env.getSearchResultsEl();
    assert.equal(sr.hidden, false);
    assert.ok(sr.innerHTML.includes('Cơ sở Chùa / Tổ đình'));
    assert.ok(sr.innerHTML.includes('Chùa Linh Phong'));
    assert.ok(sr.innerHTML.includes('data-search-temple-history="t1"'));
    assert.ok(sr.innerHTML.includes('data-search-temple-abbots="t1"'));
    assert.ok(sr.innerHTML.includes('data-search-temple-filter="Chùa Linh Phong"'));
    assert.ok(sr.innerHTML.includes('Thành viên liên quan / Khớp khác'));
  });

  test('3. Tìm kiếm từ khóa chung "chùa", "tịnh thất", "niệm phật đường" phân tách đúng từng loại cơ sở', () => {
    env.setQuery('chùa');
    const chuaRes = env.searchResultGroups();
    assert.deepEqual(
      norm(chuaRes.temples.map((x) => x.place.name).sort()),
      ['Chùa Bát Nhã', 'Chùa Linh Phong'],
    );
    assert.equal(chuaRes.hermitages.length, 0);

    env.setQuery('tịnh thất');
    const ttRes = env.searchResultGroups();
    assert.equal(ttRes.temples.length, 0);
    assert.deepEqual(
      norm(ttRes.hermitages.map((x) => x.place.name)),
      ['Tịnh thất Bửu Sơn'],
    );
    assert.equal(ttRes.hermitages[0].kindLabel, 'Tịnh thất');

    env.setQuery('niệm phật đường');
    const npdRes = env.searchResultGroups();
    assert.equal(npdRes.temples.length, 0);
    assert.deepEqual(
      norm(npdRes.hermitages.map((x) => x.place.name)),
      ['Niệm Phật Đường Liên Hoa'],
    );
    assert.equal(npdRes.hermitages[0].kindLabel, 'Niệm Phật Đường');
  });

  test('4. Tìm kiếm quê quán (từ khóa "quê quán", tên địa danh hoặc địa chỉ cũ) hiển thị đúng mục Quê quán', () => {
    env.setQuery('quê quán');
    const qgRes = env.searchResultGroups();
    assert.ok(qgRes.hometowns.length >= 2, 'Từ khóa chung "quê quán" phải liệt kê các quê quán');

    env.setQuery('Phú Khánh');
    const oldRes = env.searchResultGroups();
    assert.ok(oldRes.hometowns.some((h) => h.displayLabel.includes('Hòa Thắng')));

    env.updateSearchHighlights();
    const sr = env.getSearchResultsEl();
    assert.ok(sr.innerHTML.includes('Quê quán'));
    assert.ok(sr.innerHTML.includes('data-search-hometown-open='));
    assert.ok(sr.innerHTML.includes('data-search-hometown-filter='));
  });

  test('5. Tìm kiếm quốc gia (từ khóa "quốc gia" hoặc tên nước/alias) hiển thị đúng thẻ Quốc gia', () => {
    env.setQuery('quốc gia');
    const allCountries = env.searchResultGroups();
    assert.deepEqual(
      norm(allCountries.countries.map((c) => c.name)),
      ['Việt Nam', 'Hoa Kỳ'],
    );

    env.setQuery('mỹ');
    const usRes = env.searchResultGroups();
    assert.equal(usRes.countries.length, 1);
    assert.equal(usRes.countries[0].name, 'Hoa Kỳ');
    assert.equal(usRes.countries[0].memberCount, 1);
    assert.equal(usRes.countries[0].placeCount, 2);

    env.updateSearchHighlights();
    const sr = env.getSearchResultsEl();
    assert.ok(sr.innerHTML.includes('Quốc gia'));
    assert.ok(sr.innerHTML.includes('data-search-country-filter="Hoa Kỳ"'));
    assert.ok(sr.innerHTML.includes('data-search-country-hometowns="Hoa Kỳ"'));
    assert.ok(sr.innerHTML.includes('data-search-country-map="Hoa Kỳ"'));
  });

  test('6. Tìm kiếm tên thành viên vẫn giữ nguyên kết quả trực tiếp và các vị liên quan', () => {
    env.setQuery('Thích Trừng Giác');
    const res = env.searchResultGroups();
    assert.equal(res.direct.length, 1);
    assert.equal((res.direct[0] as { id: string }).id, 'p1');
    assert.equal(res.related.length, 2);
  });

  test('7. updateSearchHighlights({ hideResults: true }) ẩn modal khi chuyển chế độ xem & personMatchesAdmin hỗ trợ tên quê quán gộp', () => {
    env.setQuery('chùa linh phong');
    env.updateSearchHighlights({ hideResults: true });
    assert.equal(env.getSearchResultsEl().hidden, true);
    assert.equal(env.getSearchResultsEl().innerHTML, '');

    const p1 = {
      adminPath: [{ name: 'Khánh Hòa' }, { name: 'Xã Hòa Thắng' }],
      country: 'vn',
      countryName: 'Việt Nam',
    };
    assert.equal(env.personMatchesAdmin(p1, 'Xã Hòa Thắng · Khánh Hòa · Việt Nam'), true);
  });

  console.log(`\nTất cả ${passed} test tìm kiếm cơ sở/địa danh đều ĐẠT.`);
}

runTests();
