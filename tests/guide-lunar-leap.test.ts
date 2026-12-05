import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

function loadGuideLunarModule() {
  const html = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
  const match = html.match(/<script type="text\/plain" id="tt-main">([\s\S]*?)<\/script>/);
  assert.ok(match && match[1], 'Không tìm thấy #tt-main trong index.html');
  const src = match[1];

  const calStart = src.indexOf('/* Astronomical Vietnamese lunar calendar conversion');
  const calEnd = src.indexOf('function kdIsValidSolar(', calStart);
  const guideStart = src.indexOf('const GUIDE_SECTIONS=[');
  const guideEnd = src.indexOf('/* === HƯỚNG DẪN TƯƠNG TÁC', guideStart);

  assert.ok(calStart >= 0 && calEnd > calStart, 'Không tìm thấy khối lịch Âm-Dương');
  assert.ok(guideStart >= 0 && guideEnd > guideStart, 'Không tìm thấy khối Hướng dẫn');

  const nz = (s: unknown) =>
    String(s ?? '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D')
      .toLowerCase();
  const esc = (s: unknown) =>
    String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const lunarBox = { innerHTML: '', hidden: true, replaceChildren() { this.innerHTML = ''; } };
  const sectionsBox = { innerHTML: '', querySelectorAll: () => [] };
  const searchInput = { value: '', focus() {} };
  const guideModal = { classList: { add() {}, remove() {} }, addEventListener() {} };

  const ctx = vm.createContext({
    $: (sel: string) => {
      if (sel === '#guideLunarResult') return lunarBox;
      if (sel === '#guideSections') return sectionsBox;
      if (sel === '#guideSearchInput') return searchInput;
      if (sel === '#guidem') return guideModal;
      return null;
    },
    nz,
    esc,
    closeProfileSheetOnMobile: () => {},
    setTreeSidebarOpen: () => {},
    scheduleAZTourSync: () => {},
    requestAnimationFrame: (fn: () => void) => fn(),
    window: { innerWidth: 1280 },
    cur: 'l1',
    P: [
      { id: 'p1', name: 'HT. Thích Trừng Giác', born: '1944', died: '2023' },
      { id: 'p2', name: 'TT. Thích Minh Tâm', born: '1966', monasticEvents: [{ date: '2025' }] }
    ],
    yearFromEntry: (v: unknown) => {
      const m = String(v || '').match(/\b(1\d{3}|2\d{3})\b/);
      return m ? Number(m[1]) : null;
    }
  });

  const code = [
    src.slice(calStart, calEnd),
    src.slice(guideStart, guideEnd),
    'this.api = { solarToLunar, lunarToSolar, kdYearCanChi, kdInspectLunarYear, kdFindNearestLeapYears, kdFindCanChiYears, kdParseGuideLunarQuery, guideFmtSolarMonthSpan, renderGuideLunarLookup, renderGuideModal };'
  ].join('\n');

  vm.runInContext(code, ctx);
  return {
    html,
    src,
    lunarBox,
    sectionsBox,
    searchInput,
    api: ctx.api as {
      kdYearCanChi: (y: number) => string;
      kdInspectLunarYear: (y: number) => {
        year: number;
        canChi: string;
        hasLeap: boolean;
        leapMonth: number;
        monthCount: number;
        lunarDays: number;
        solarLeap: boolean;
        solarDays: number;
        tetSolar: { day: number; month: number; year: number };
        lastDaySolar: { day: number; month: number; year: number };
        leapMonthInfo: { month: number; days: number } | null;
        months: Array<{ month: number; leap: boolean; days: number }>;
      };
      kdFindNearestLeapYears: (y: number) => {
        prevLeap: { year: number; leapMonth: number } | null;
        nextLeap: { year: number; leapMonth: number } | null;
      };
      kdFindCanChiYears: (c: number, h: number, anchor?: number) => { defaultYear: number; years: number[] };
      kdParseGuideLunarQuery: (q: string, today?: Date) => Record<string, unknown> | null;
      guideFmtSolarMonthSpan: (
        start: { day: number; month: number; year: number },
        end: { day: number; month: number; year: number },
        opts?: { compact?: boolean; listAll?: boolean; suffix?: boolean },
      ) => string;
      renderGuideLunarLookup: (q: string) => boolean;
      renderGuideModal: (q: string) => void;
    }
  };
}

function runTests() {
  const { html, lunarBox, sectionsBox, api } = loadGuideLunarModule();
  let passed = 0;
  const test = (name: string, fn: () => void) => {
    fn();
    console.log(`PASS: ${name}`);
    passed += 1;
  };

  test('1. HTML #guidem & #guideLunarResult được gắn đúng vị trí và có CSS responsive', () => {
    assert.ok(html.includes('<div id="guideLunarResult" class="guide-lunar-wrap"'));
    assert.match(html, /\.guide-lunar-card\.is-leap/);
    assert.match(html, /\.guide-lunar-grid/);
  });

  test('2. kdInspectLunarYear tính chính xác các năm tiêu biểu (2020..2033, 1984, 1995, 1906)', () => {
    const cases: Array<[number, string, boolean, number, number]> = [
      [2020, 'Canh Tý', true, 4, 13],
      [2023, 'Quý Mão', true, 2, 13],
      [2024, 'Giáp Thìn', false, 0, 12],
      [2025, 'Ất Tỵ', true, 6, 13],
      [2026, 'Bính Ngọ', false, 0, 12],
      [2028, 'Mậu Thân', true, 5, 13],
      [2031, 'Tân Hợi', true, 3, 13],
      [2033, 'Quý Sửu', true, 11, 13],
      [1984, 'Giáp Tý', false, 0, 12],
      [1985, 'Ất Sửu', true, 2, 13],
      [1995, 'Ất Hợi', true, 8, 13],
      [1966, 'Bính Ngọ', true, 3, 13],
      [1906, 'Bính Ngọ', true, 4, 13]
    ];
    for (const [year, canChi, hasLeap, leapMonth, monthCount] of cases) {
      const info = api.kdInspectLunarYear(year);
      assert.equal(info.year, year);
      assert.equal(info.canChi, canChi);
      assert.equal(info.hasLeap, hasLeap);
      assert.equal(info.leapMonth, leapMonth);
      assert.equal(info.monthCount, monthCount);
      assert.equal(info.months.length, monthCount);
      assert.ok(info.lunarDays >= (hasLeap ? 383 : 353) && info.lunarDays <= (hasLeap ? 385 : 355));
    }
    const y2024 = api.kdInspectLunarYear(2024);
    assert.equal(y2024.solarLeap, true);
    assert.equal(y2024.hasLeap, false);
    const y2026 = api.kdInspectLunarYear(2026);
    assert.equal(y2026.tetSolar.day, 17);
    assert.equal(y2026.tetSolar.month, 2);
    assert.equal(y2026.tetSolar.year, 2026);
  });

  test('3. kdParseGuideLunarQuery nhận diện số năm, Can Chi (có/không dấu, Tý/Tỵ, Mão/Mẹo), tương đối & khoảng năm', () => {
    const fixedNow = new Date(2026, 11, 5);

    const p2026 = api.kdParseGuideLunarQuery('2026', fixedNow) as { kind: string; year: number };
    assert.equal(p2026.kind, 'year');
    assert.equal(p2026.year, 2026);

    const pBinhNgo = api.kdParseGuideLunarQuery('Bính Ngọ', fixedNow) as { kind: string; year: number; source: string };
    assert.equal(pBinhNgo.kind, 'year');
    assert.equal(pBinhNgo.year, 2026);
    assert.equal(pBinhNgo.source, 'canchi');

    const pNoAccent = api.kdParseGuideLunarQuery('at ty', fixedNow) as { kind: string; year: number };
    assert.equal(pNoAccent.kind, 'year');
    assert.equal(pNoAccent.year, 2025);

    const pBinTy = api.kdParseGuideLunarQuery('binh ty', fixedNow) as { kind: string; year: number };
    assert.equal(pBinTy.kind, 'year');
    assert.equal(pBinTy.year, 2056 > 2026 ? 1996 : 2056);
    assert.equal(api.kdYearCanChi(pBinTy.year), 'Bính Tý');

    const pQuyMeo = api.kdParseGuideLunarQuery('Quý Mẹo', fixedNow) as { kind: string; year: number };
    assert.equal(pQuyMeo.year, 2023);

    const pRel = api.kdParseGuideLunarQuery('năm sau', fixedNow) as { kind: string; year: number };
    assert.equal(pRel.year, 2027);

    const pRange = api.kdParseGuideLunarQuery('2020-2035', fixedNow) as { kind: string; startYear: number; endYear: number };
    assert.equal(pRange.kind, 'range');
    assert.equal(pRange.startYear, 2020);
    assert.equal(pRange.endYear, 2035);

    const pInvalid = api.kdParseGuideLunarQuery('Giáp Tỵ', fixedNow) as { kind: string; suggestions: unknown[] };
    assert.equal(pInvalid.kind, 'invalid-canchi');
    assert.equal(pInvalid.suggestions.length, 2);

    assert.equal(api.kdParseGuideLunarQuery('nhấn giữ thẻ', fixedNow), null);
    assert.equal(api.kdParseGuideLunarQuery('5 năm', fixedNow), null);
    assert.equal(api.kdParseGuideLunarQuery('Y Chỉ Sư', fixedNow), null);
  });

  test('4. renderGuideModal hiển thị card tra năm nhuận cho "2025", "Bính Ngọ" & không báo lỗi trống giả', () => {
    api.renderGuideModal('2025');
    assert.equal(lunarBox.hidden, false);
    assert.ok(lunarBox.innerHTML.includes('Năm 2025 · Ất Tỵ'));
    assert.ok(lunarBox.innerHTML.includes('Có tháng 6 nhuận (Âm lịch)'));
    assert.ok(lunarBox.innerHTML.includes('TT. Thích Minh Tâm'));
    assert.equal(sectionsBox.innerHTML.includes('Không tìm thấy mục hướng dẫn'), false);

    api.renderGuideModal('Bính Ngọ');
    assert.equal(lunarBox.hidden, false);
    assert.ok(lunarBox.innerHTML.includes('Năm 2026 · Bính Ngọ'));
    assert.ok(lunarBox.innerHTML.includes('Không có tháng nhuận (Âm lịch)'));
    assert.ok(lunarBox.innerHTML.includes('1906'));
    assert.ok(lunarBox.innerHTML.includes('1966'));

    api.renderGuideModal('');
    assert.equal(lunarBox.hidden, true);
    assert.equal(lunarBox.innerHTML, '');
  });

  test('5. kdParseGuideLunarQuery nhận diện truy vấn năm nhuần, 2 tháng âm lịch, khoảng năm nhuần & lọc tháng nhuần', () => {
    const fixedNow = new Date(2026, 11, 5);

    for (const q of [
      'năm nhuần',
      'năm có tháng nhuần',
      'xem các năm có tháng nhuần',
      'danh sách năm nhuận',
      '2 tháng âm lịch',
      'năm 13 tháng âm lịch',
      'leap year',
    ]) {
      const p = api.kdParseGuideLunarQuery(q, fixedNow) as { kind: string; leapOnly?: boolean };
      assert.equal(p?.kind, 'leap-overview', `Expected leap-overview for "${q}"`);
      assert.equal(p?.leapOnly, true);
    }

    const pLeapRange = api.kdParseGuideLunarQuery('nhuần 2000-2050', fixedNow) as {
      kind: string;
      startYear: number;
      endYear: number;
      leapOnly: boolean;
    };
    assert.equal(pLeapRange.kind, 'range');
    assert.equal(pLeapRange.startYear, 2000);
    assert.equal(pLeapRange.endYear, 2050);
    assert.equal(pLeapRange.leapOnly, true);

    const pMonth6 = api.kdParseGuideLunarQuery('tháng 6 nhuần 2010-2040', fixedNow) as {
      kind: string;
      leapMonth: number;
      startYear: number;
      endYear: number;
    };
    assert.equal(pMonth6.kind, 'leap-month');
    assert.equal(pMonth6.leapMonth, 6);
    assert.equal(pMonth6.startYear, 2010);
    assert.equal(pMonth6.endYear, 2040);

    const pGieng = api.kdParseGuideLunarQuery('nhuần tháng giêng', fixedNow) as { kind: string; leapMonth: number };
    assert.equal(pGieng.kind, 'leap-month');
    assert.equal(pGieng.leapMonth, 1);

    const pSingleYearMonth = api.kdParseGuideLunarQuery('tháng 6 nhuần 2025', fixedNow) as { kind: string; year: number };
    assert.equal(pSingleYearMonth.kind, 'year');
    assert.equal(pSingleYearMonth.year, 2025);

    assert.equal(api.kdParseGuideLunarQuery('tháng 6', fixedNow), null);
    assert.equal(api.kdParseGuideLunarQuery('ngày giỗ âm lịch', fixedNow), null);
    assert.equal(api.kdParseGuideLunarQuery('2 năm', fixedNow), null);
  });

  test('6. guideFmtSolarMonthSpan định dạng chính xác tháng Dương lịch (1 tháng, 2 tháng, 3 tháng, vắt qua năm sau)', () => {
    assert.equal(
      api.guideFmtSolarMonthSpan({ day: 1, month: 5, year: 2025 }, { day: 30, month: 5, year: 2025 }),
      'Tháng 5/2025 DL',
    );
    assert.equal(
      api.guideFmtSolarMonthSpan({ day: 25, month: 6, year: 2025 }, { day: 24, month: 7, year: 2025 }),
      'Tháng 6 – 7/2025 DL',
    );
    assert.equal(
      api.guideFmtSolarMonthSpan({ day: 25, month: 6, year: 2025 }, { day: 22, month: 8, year: 2025 }, { listAll: true }),
      'Tháng 6, 7, 8/2025 DL',
    );
    assert.equal(
      api.guideFmtSolarMonthSpan({ day: 31, month: 1, year: 2025 }, { day: 1, month: 3, year: 2025 }),
      'Tháng 1, 2, 3/2025 DL',
    );
    assert.equal(
      api.guideFmtSolarMonthSpan({ day: 22, month: 12, year: 2033 }, { day: 19, month: 1, year: 2034 }),
      'Tháng 12/2033 – 1/2034 DL',
    );
    assert.equal(
      api.guideFmtSolarMonthSpan({ day: 22, month: 11, year: 2033 }, { day: 19, month: 1, year: 2034 }, { listAll: true }),
      'Tháng 11, 12/2033 & 1/2034 DL',
    );
  });

  test('7. renderGuideModal hiển thị rõ 2 tháng Âm lịch và tháng Dương lịch tương ứng cho cả năm lẻ & danh sách', () => {
    api.renderGuideModal('2025');
    assert.equal(lunarBox.hidden, false);
    assert.ok(lunarBox.innerHTML.includes('2 tháng 6 Âm lịch'));
    assert.ok(lunarBox.innerHTML.includes('Tháng 6, 7, 8/2025 DL'));
    assert.ok(lunarBox.innerHTML.includes('Tháng 6 – 7/2025 DL'));
    assert.ok(lunarBox.innerHTML.includes('Tháng 7 – 8/2025 DL'));

    api.renderGuideModal('2033');
    assert.ok(lunarBox.innerHTML.includes('2 tháng 11 Âm lịch'));
    assert.ok(lunarBox.innerHTML.includes('Tháng 11, 12/2033 &amp; 1/2034 DL'));
    assert.ok(lunarBox.innerHTML.includes('Tháng 12/2033 – 1/2034 DL'));

    api.renderGuideModal('tháng 6 nhuần 2010-2040');
    assert.equal(lunarBox.hidden, false);
    assert.ok(lunarBox.innerHTML.includes('2017 · Đinh Dậu'));
    assert.ok(lunarBox.innerHTML.includes('2025 · Ất Tỵ'));
    assert.ok(lunarBox.innerHTML.includes('2036 · Bính Thìn'));
    assert.ok(lunarBox.innerHTML.includes('T.6 thường'));
    assert.ok(lunarBox.innerHTML.includes('T.6 nhuần'));
    assert.ok(lunarBox.innerHTML.includes('T.6–7/2025 DL'));
    assert.ok(lunarBox.innerHTML.includes('T.7–8/2025 DL'));

    api.renderGuideModal('nhuần 2020-2035');
    assert.ok(lunarBox.innerHTML.includes('Chỉ năm nhuần (6)'));
    assert.ok(lunarBox.innerHTML.includes('Tất cả năm (16)'));
    assert.ok(lunarBox.innerHTML.includes('2023 · Quý Mão'));
    assert.equal(lunarBox.innerHTML.includes('2024 · Giáp Thìn'), false);
    assert.ok(html.includes('data-guide-lunar-query="năm nhuần"'));
  });

  console.log(`\nTất cả ${passed} test tra cứu năm nhuận Âm lịch & Can Chi đều ĐẠT.`);
}

runTests();
