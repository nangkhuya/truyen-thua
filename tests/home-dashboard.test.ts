import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

function loadHomeDashboardModule() {
  const html = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
  const match = html.match(/<script type="text\/plain" id="tt-main">([\s\S]*?)<\/script>/);
  assert.ok(match && match[1], 'Không tìm thấy #tt-main trong index.html');
  const src = match[1];

  const prefsStart = src.indexOf('const HOME_PREFS_KEY=');
  const parseEnd = src.indexOf('function homeParseDateCached(', prefsStart);
  const fastStart = src.indexOf('function profileCompletionFast(', parseEnd);
  const withPStart = src.indexOf('function withP(', fastStart);

  const upcomingStart = src.indexOf('function upcomingMatchesKind(');
  const dashStart = src.indexOf('function getHomeDashboardModel(', upcomingStart);

  const sortStart = src.indexOf('function sortHomeLineages(');
  const barStart = src.indexOf('function renderHomeOverviewCard(', sortStart);

  assert.ok(
    prefsStart >= 0 &&
      parseEnd > prefsStart &&
      fastStart >= 0 &&
      withPStart > fastStart &&
      upcomingStart >= 0 &&
      dashStart > upcomingStart &&
      sortStart >= 0 &&
      barStart > sortStart,
    'Không tìm thấy đầy đủ khối hàm Dashboard trong #tt-main'
  );

  const store = new Map<string, string>();
  const ctx = vm.createContext({
    EMPTY_ARRAY: [],
    localStorage: {
      getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
      setItem: (k: string, v: string) => {
        store.set(k, String(v));
      },
      removeItem: (k: string) => {
        store.delete(k);
      }
    },
    hasRecordedDeath: (p: { died?: string }) => !!String(p?.died || '').trim(),
    legacyHometown: (p: { hometown?: string }) => String(p?.hometown || ''),
    normalizedMonasticEvents: (p: { monasticEvents?: Array<unknown> }) =>
      Array.isArray(p?.monasticEvents) ? p.monasticEvents : [],
    yearFromEntry: (v: string) => {
      const m = String(v || '').match(/\d{4}/);
      return m ? Number(m[0]) : null;
    },
    nz: (v: string) =>
      String(v || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/g, 'd')
        .replace(/Đ/g, 'D')
        .toLowerCase()
  });

  const code = [
    src.slice(prefsStart, parseEnd),
    src.slice(fastStart, withPStart),
    src.slice(upcomingStart, dashStart),
    src.slice(sortStart, barStart),
    'this.api = { HOME_PREFS_KEY, loadHomePrefs, saveHomePrefs, profileCompletionFast, computeHomeLineMeta, sliceHomeUpcoming, sortHomeLineages };'
  ].join('\n');

  vm.runInContext(code, ctx);
  return {
    html,
    src,
    store,
    api: ctx.api as {
      HOME_PREFS_KEY: string;
      loadHomePrefs: () => { rangeDays: number; upcomingKind: string; lineLayout: string; lineSort: string };
      saveHomePrefs: () => void;
      profileCompletionFast: (p: Record<string, unknown>) => { filled: number; total: number; pct: number };
      computeHomeLineMeta: (ps: Array<Record<string, unknown>>) => {
        g: number;
        rt: string[];
        dd: number;
        avgPct: number;
        missingCore: number;
      };
      sliceHomeUpcoming: (
        model: { upcomingAll30: Array<Record<string, unknown>> },
        rangeDays?: number,
        kind?: string
      ) => {
        rangeDays: number;
        upcomingKind: string;
        rangeTotal: number;
        kindCounts: { all: number; death: number; birthday: number; note: number };
        filteredTotal: number;
        items: Array<Record<string, unknown>>;
        breakdownText: string;
      };
      sortHomeLineages: (
        lines: Array<Record<string, unknown>>,
        model: Record<string, unknown>,
        sortKey?: string
      ) => Array<Record<string, unknown>>;
    }
  };
}

function runTests(): void {
  const { html, src, api } = loadHomeDashboardModule();
  let passed = 0;
  const test = (name: string, fn: () => void) => {
    fn();
    console.log(`PASS: ${name}`);
    passed += 1;
  };

  test('1. Toàn bộ script #tt-main biên dịch hợp lệ sau nâng cấp Dashboard', () => {
    assert.doesNotThrow(() => new Function(src));
  });

  test('2. CSS & markup Dashboard đạt chuẩn cấu hình mới (stage, không còn thanh search tổng, grid, content-visibility, SVG sạch)', () => {
    assert.match(html, /\.hm-stage\{width:min\(1340px,100%\)/);
    assert.equal(html.includes('hmGlobalBar'), false);
    assert.equal(html.includes('hmGlobalSearchInput'), false);
    assert.match(html, /\.hm-lineages-grid\{display:grid;grid-template-columns:repeat\(auto-fill,minmax\(min\(100%,292px\),1fr\)\)/);
    assert.match(html, /\.card\{[^}]*content-visibility:auto;contain-intrinsic-size:292px 270px/);
    assert.match(src, /function setAppTheme[^\n]*homeDraw\(\)/);
    assert.doesNotMatch(src, /class="card-created-at"[^>]*>🕒/);
    assert.doesNotMatch(html, /body\.(old|mint|clean)-mode \.line-lock-badge,/);
    const ovStart = src.indexOf('function renderHomeOverviewCard(');
    const ovEnd = src.indexOf('function renderHomeResumeCard(', ovStart);
    const ovSlice = src.slice(ovStart, ovEnd);
    assert.equal(ovSlice.includes('data-a="newl"'), false);
    assert.equal(ovSlice.includes('data-a="importLine"'), false);
    assert.equal(ovSlice.includes('data-a="bk"'), true);
  });

  const norm = <T>(v: T): T => JSON.parse(JSON.stringify(v));

  test('3. computeHomeLineMeta tính chính xác số đời, tổ đầu dòng, viên tịch, thiếu dữ liệu và độ đầy đủ mà không cần withP', () => {
    const empty = api.computeHomeLineMeta([]);
    assert.deepEqual(norm(empty), { g: 0, rt: [], dd: 0, avgPct: 0, missingCore: 0 });

    const meta = api.computeHomeLineMeta([
      {
        id: 'p1',
        name: 'Tổ Minh Hải',
        hao: 'Pháp Bảo',
        born: '1670',
        died: '1746',
        gender: 'Nam',
        sect: 'Lâm Tế',
        place: 'Chùa Chúc Thánh',
        country: 'Việt Nam',
        role: 'Khai sơn',
        contrib: 'Lập tổ đình Chúc Thánh',
        source: 'Tăng gia phả lục'
      },
      {
        id: 'p2',
        name: 'Thích Thiệt Thành',
        teacher: 'p1',
        born: '1710',
        place: 'Chùa Chúc Thánh'
      },
      {
        id: 'p3',
        name: 'Thích Pháp Chuyên',
        teacher: 'p2',
        generation: 4
      },
      {
        id: 'p4',
        name: 'Thích Minh Không'
      },
      {
        id: 'cycle',
        name: 'Thích Vòng Lặp',
        teacher: 'cycle'
      }
    ]);

    assert.equal(meta.g, 4);
    assert.deepEqual(norm(meta.rt), ['Tổ Minh Hải', 'Thích Minh Không']);
    assert.equal(meta.dd, 1);
    assert.equal(meta.missingCore, 4);
    assert.ok(meta.avgPct > 20 && meta.avgPct <= 100);
  });

  test('4. sliceHomeUpcoming cắt cửa sổ 7/14/30 ngày và lọc chính xác theo từng loại sự kiện', () => {
    const fakeModel = {
      upcomingAll30: [
        { diffDays: 0, kind: 'death', title: 'Húy kỵ Tổ A' },
        { diffDays: 3, kind: 'birthday', title: 'Sinh nhật Thầy B' },
        { diffDays: 6, kind: 'founding', title: 'Khai sơn Chùa C' },
        { diffDays: 10, kind: 'note', title: 'Nhắc ghi chú D' },
        { diffDays: 14, kind: 'milestone', title: 'Cột mốc E' },
        { diffDays: 21, kind: 'death', title: 'Húy kỵ F' },
        { diffDays: 29, kind: 'birthday', title: 'Sinh nhật G' }
      ]
    };

    const s7 = api.sliceHomeUpcoming(fakeModel, 7, 'all');
    assert.equal(s7.rangeTotal, 3);
    assert.deepEqual(norm(s7.kindCounts), { all: 3, death: 1, birthday: 2, note: 0 });
    assert.equal(s7.breakdownText, '1 húy kỵ · 2 sinh nhật');

    const s14Note = api.sliceHomeUpcoming(fakeModel, 14, 'note');
    assert.equal(s14Note.rangeTotal, 5);
    assert.equal(s14Note.filteredTotal, 2);
    assert.deepEqual(
      norm(s14Note.items.map((x) => x.title)),
      ['Nhắc ghi chú D', 'Cột mốc E']
    );

    const s30Birth = api.sliceHomeUpcoming(fakeModel, 30, 'birthday');
    assert.equal(s30Birth.rangeTotal, 7);
    assert.equal(s30Birth.filteredTotal, 3);
    assert.deepEqual(
      norm(s30Birth.items.map((x) => x.title)),
      ['Sinh nhật Thầy B', 'Khai sơn Chùa C', 'Sinh nhật G']
    );
  });

  test('5. sortHomeLineages hỗ trợ sắp xếp theo recent, members, name và health (đẩy dòng khóa xuống cuối)', () => {
    const lines = [
      { id: 'l1', name: 'Tổ đình Bảo Quốc' },
      { id: 'l2', name: 'An Quốc Tự' },
      { id: 'l3', name: 'Chùa Dược Sư' }
    ];
    const model = {
      peopleByLine: new Map([
        ['l1', new Array(5)],
        ['l2', new Array(2)],
        ['l3', new Array(12)]
      ]),
      issuesByLine: new Map([
        ['l1', 0],
        ['l2', 2],
        ['l3', 5]
      ]),
      lineMetaById: new Map([
        ['l1', { missingCore: 4 }],
        ['l2', { missingCore: 1 }],
        ['l3', { missingCore: 0 }]
      ]),
      lastActivityByLine: new Map([
        ['l1', 100],
        ['l2', 300],
        ['l3', 200]
      ]),
      lockedIds: new Set(['l3'])
    };

    assert.deepEqual(
      norm(api.sortHomeLineages(lines, model, 'recent').map((l) => l.id)),
      ['l2', 'l3', 'l1']
    );
    assert.deepEqual(
      norm(api.sortHomeLineages(lines, model, 'members').map((l) => l.id)),
      ['l3', 'l1', 'l2']
    );
    assert.deepEqual(
      norm(api.sortHomeLineages(lines, model, 'name').map((l) => l.id)),
      ['l2', 'l3', 'l1']
    );
    assert.deepEqual(
      norm(api.sortHomeLineages(lines, model, 'health').map((l) => l.id)),
      ['l2', 'l1', 'l3']
    );
  });

  test('6. Dashboard không còn thanh tìm kiếm tổng #hmGlobalBar và đặt khu vực Các dòng truyền thừa lên đầu .hm-stage', () => {
    const drawStart = src.indexOf('function homeDraw(');
    const drawEnd = src.indexOf('window.addEventListener(\'resize\',()=>{syncHomeCarouselNav()', drawStart);
    assert.ok(drawStart >= 0 && drawEnd > drawStart);
    const drawSlice = src.slice(drawStart, drawEnd);
    assert.equal(
      drawSlice.includes('<div class="hm-stage">${renderHomeLineagesSectionHtml(model,colorSig)}${renderHomeHeroGridHtml(model)}${renderHomeAttentionSection(model)}</div>'),
      true
    );
    assert.equal(src.includes('renderHomeGlobalSearchBar'), false);
    assert.equal(src.includes('searchHomeGlobal'), false);
    assert.equal(src.includes('globalSearchItems'), false);
  });

  test('7. Header Các dòng truyền thừa tách 2 dòng và ẩn ô Tiếp tục gần đây khi trống', () => {
    assert.match(html, /\.hm-head\{display:flex;flex-direction:column;align-items:stretch;gap:10px\}/);
    assert.match(html, /\.hm-head-tools\{display:flex;align-items:center;gap:8px;flex-wrap:wrap;width:100%;max-width:100%\}/);
    assert.match(html, /\.hm-carousel-nav\{display:inline-flex;align-items:center;gap:6px;flex:none;margin-left:auto\}/);
    assert.match(html, /\.hm-hero-grid\.is-single\{grid-template-columns:minmax\(0,1fr\)\}/);

    const resumeStart = src.indexOf('function renderHomeResumeCard(');
    const notesStart = src.indexOf('function renderHomeRecentNotesPane(', resumeStart);
    assert.ok(resumeStart >= 0 && notesStart > resumeStart);
    const resumeCtx = vm.createContext({
      esc: (v: unknown) => String(v ?? ''),
      renderHomeOverviewCard: () => '<section id="hmOverviewCard"></section>'
    });
    vm.runInContext(
      src.slice(resumeStart, notesStart) +
        '\nthis.resApi = { renderHomeResumeCard, renderHomeHeroGridHtml };',
      resumeCtx
    );
    const resApi = resumeCtx.resApi as {
      renderHomeResumeCard: (m: { recentItems: Array<Record<string, unknown>> }) => string;
      renderHomeHeroGridHtml: (m: { recentItems: Array<Record<string, unknown>> }) => string;
    };

    assert.equal(resApi.renderHomeResumeCard({ recentItems: [] }), '');
    const singleHero = resApi.renderHomeHeroGridHtml({ recentItems: [] });
    assert.equal(singleHero.includes('class="hm-hero-grid is-single"'), true);
    assert.equal(singleHero.includes('hmResumeCard'), false);

    const filledModel = {
      recentItems: [
        {
          lineId: 'l1',
          lineName: 'Tổ đình Bảo Quốc',
          verb: 'Sửa',
          entityType: 'person',
          entityId: 'p1',
          entityName: 'HT. Thích Trừng Giác',
          detail: 'Đời 42',
          placeName: 'Chùa Linh Phong',
          ageText: '5 phút trước'
        }
      ]
    };
    const resumeHtml = resApi.renderHomeResumeCard(filledModel);
    assert.equal(resumeHtml.includes('id="hmResumeCard"'), true);
    assert.equal(resumeHtml.includes('HT. Thích Trừng Giác'), true);
    const doubleHero = resApi.renderHomeHeroGridHtml(filledModel);
    assert.equal(doubleHero.includes('class="hm-hero-grid"'), true);
    assert.equal(doubleHero.includes('is-single'), false);
    assert.equal(doubleHero.includes('id="hmResumeCard"'), true);
  });

  console.log(`\nTất cả ${passed} test Home Dashboard đều ĐẠT.`);
}

runTests();
