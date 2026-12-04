import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

interface AgeDetails {
  deceased: boolean;
  yearAge: number;
  exactAge: number | null;
  nominalAge: number | null;
  canChi: string;
  bornSolar: { day: number; month: number; year: number } | null;
  bornLunar: { day: number; month: number; year: number; leap?: number } | null;
  bornInputIsLunar: boolean;
  bornSolarYear: number | null;
  bornLunarYear: number | null;
  endSolar: { day: number; month: number; year: number } | null;
  endSolarYear: number | null;
  endLunarYear: number | null;
  shiftedSolarYear: boolean;
}

interface AgeHarness {
  computePersonAgeDetails: (person: Record<string, unknown>, opts?: { todayDate?: Date }) => AgeDetails | null;
  bioAgeSummary: (person: Record<string, unknown>, displayedBornText?: string) => string;
  pnChronologyData: (person: Record<string, unknown>) => { lifeYears: number | null };
  chronologySummary: (person: Record<string, unknown>) => string;
  estimatedHala: (person: Record<string, unknown>) => number | null;
}

function createAgeHarness(fixedTodayIso: string): AgeHarness {
  const html = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
  const match = html.match(/<script type="text\/plain" id="tt-main">([\s\S]*?)<\/script>/);
  assert.ok(match && match[1], 'Không tìm thấy #tt-main trong index.html');
  const src = match[1];

  const sliceBetween = (startToken: string, endToken: string): string => {
    const startIdx = src.indexOf(startToken);
    assert.ok(startIdx >= 0, `Không tìm thấy đoạn bắt đầu: ${startToken}`);
    const endIdx = src.indexOf(endToken, startIdx);
    assert.ok(endIdx > startIdx, `Không tìm thấy đoạn kết thúc: ${endToken}`);
    return src.slice(startIdx, endIdx);
  };

  const FixedDate = class extends Date {
    constructor(...args: [string | number | Date] | []) {
      if (args.length === 0) {
        super(fixedTodayIso);
      } else {
        super(args[0]);
      }
    }
    static now(): number {
      return new Date(fixedTodayIso).getTime();
    }
  };

  const code = `
    const nz = s => String(s || '').normalize('NFD').replace(/[\\u0300-\\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().trim();
    const esc = s => String(s ?? '');
    let showEvidence = false;
    const lineSources = () => [];
    const legacyHometown = () => '';
    const getPersonTempleStays = () => [];
    const groupTempleStays = () => [];
    const formatDateCalSupHtml = s => s;
    ${sliceBetween('function parseDeathDate(', 'const KD_WEEKDAYS=')}
    ${sliceBetween('function kdAnalyzeRawEntry(', 'let refCalMode=')}
    ${sliceBetween('function hasRecordedDeath(', 'function legacyHometown(')}
    ${sliceBetween('function pnDateSortScore(', 'function pnPeerContext(')}
    ${sliceBetween('const MONASTIC_EVENT_TYPES=', 'function formatDateCalSupHtml(')}
    ${sliceBetween('function normalizedMonasticEvents(', 'function monasticSourceOptions(')}
    ${sliceBetween('function yearFromEntry(', 'const ADMIN_API=')}
    this.exports = { computePersonAgeDetails, bioAgeSummary, pnChronologyData, chronologySummary, estimatedHala };
  `;

  const sandbox: Record<string, unknown> = {
    Date: FixedDate,
    document: { querySelectorAll: () => [], querySelector: () => null, getElementById: () => null },
    window: {},
    $: () => null,
    P: [],
    LN: [],
    cur: '',
    by: () => null,
    kids: () => [],
    gen: () => 0,
  };

  const ctx = vm.createContext(sandbox);
  vm.runInContext(code, ctx);
  return ctx.exports as AgeHarness;
}

function runTests(): void {
  let passed = 0;
  const test = (name: string, fn: () => void) => {
    try {
      fn();
      console.log(`PASS: ${name}`);
      passed += 1;
    } catch (err) {
      console.error(`FAIL: ${name}`);
      throw err;
    }
  };

  // Mốc ngày hiện tại chuẩn: 04/12/2026 (26/10/2026 Âm lịch, năm Bính Ngọ)
  const h = createAgeHarness('2026-12-04T12:00:00');

  test('1. Chỉ ghi năm sinh (1983) -> 43 tuổi, Quý Hợi, 44 tuổi mụ', () => {
    const p = { born: '1983', died: '' };
    const d = h.computePersonAgeDetails(p);
    assert.ok(d);
    assert.equal(d.yearAge, 43);
    assert.equal(d.exactAge, null);
    assert.equal(d.nominalAge, 44);
    assert.equal(d.canChi, 'Quý Hợi');
    assert.equal(h.bioAgeSummary(p, '1983 (Quý Hợi)'), '43 tuổi (44 tuổi mụ)');
    assert.equal(h.pnChronologyData(p).lifeYears, 43);
    assert.ok(h.chronologySummary(p).includes('43 tuổi (44 tuổi mụ)'));
  });

  test('2. Sinh đầu năm Dương lịch trước Tết (20/01/1983 DL = 07/12/1982 ÂL Nhâm Tuất)', () => {
    const p = { born: '20/01/1983', died: '' };
    const d = h.computePersonAgeDetails(p);
    assert.ok(d);
    assert.equal(d.bornSolarYear, 1983);
    assert.equal(d.bornLunarYear, 1982);
    assert.equal(d.yearAge, 43);
    assert.equal(d.exactAge, 43);
    assert.equal(d.nominalAge, 45);
    assert.equal(d.canChi, 'Nhâm Tuất');
    assert.equal(h.bioAgeSummary(p, '20/01/1983'), '43 tuổi (Nhâm Tuất - 45 tuổi mụ)');
  });

  test('3. Sinh đúng ngày hiện tại (04/12/1983 khi hôm nay là 04/12/2026)', () => {
    const p = { born: '04/12/1983', died: '' };
    const d = h.computePersonAgeDetails(p);
    assert.ok(d);
    assert.equal(d.yearAge, 43);
    assert.equal(d.exactAge, 43);
    assert.equal(d.nominalAge, 44);
    assert.equal(h.bioAgeSummary(p, '04/12/1983'), '43 tuổi (Quý Hợi - 44 tuổi mụ)');
  });

  test('4. Sinh cuối năm Dương lịch chưa qua sinh nhật (10/12/1983 & 31/12/1983)', () => {
    for (const born of ['10/12/1983', '31/12/1983', '1983-12-25']) {
      const p = { born, died: '' };
      const d = h.computePersonAgeDetails(p);
      assert.ok(d);
      assert.equal(d.yearAge, 43);
      assert.equal(d.exactAge, 42);
      assert.equal(d.nominalAge, 44);
      assert.equal(h.bioAgeSummary(p, born), '43 tuổi (42 tuổi tròn · Quý Hợi - 44 tuổi mụ)');
      assert.equal(h.pnChronologyData(p).lifeYears, 43);
    }
  });

  test('5. Sinh tháng 11 Âm lịch (15/11/1983 ÂL = 18/12/1983 DL) quy đổi chuẩn Âm–Dương', () => {
    const p = { born: '15/11/1983', dateDetails: { born: { calendar: 'lunar' } }, died: '' };
    const d = h.computePersonAgeDetails(p);
    assert.ok(d);
    assert.deepEqual({ ...d.bornSolar }, { day: 18, month: 12, year: 1983 });
    assert.equal(d.yearAge, 43);
    assert.equal(d.exactAge, 42);
    assert.equal(d.nominalAge, 44);
    assert.equal(h.bioAgeSummary(p, '15/11/1983 (ÂL)'), '43 tuổi (42 tuổi tròn · Quý Hợi - 44 tuổi mụ)');
  });

  test('6. Sinh tháng Chạp Âm lịch vắt sang năm DL kế tiếp (15/12/1983 ÂL = 17/01/1984 DL)', () => {
    const p = { born: '15/12/1983', dateDetails: { born: { calendar: 'lunar' } }, died: '' };
    const d = h.computePersonAgeDetails(p);
    assert.ok(d);
    assert.deepEqual({ ...d.bornSolar }, { day: 17, month: 1, year: 1984 });
    assert.equal(d.bornSolarYear, 1984);
    assert.equal(d.bornLunarYear, 1983);
    assert.equal(d.yearAge, 42);
    assert.equal(d.exactAge, 42);
    assert.equal(d.nominalAge, 44);
    assert.equal(h.bioAgeSummary(p, '15/12/1983 (ÂL)'), '42 tuổi (sinh 17/01/1984 DL · Quý Hợi - 44 tuổi mụ)');
    assert.equal(h.pnChronologyData(p).lifeYears, 42);
  });

  test('7. Ngày hiện tại đầu năm Dương lịch trước Tết (15/01/2027 = năm 2026 ÂL)', () => {
    const preTet = createAgeHarness('2027-01-15T12:00:00');
    const p = { born: '1983', died: '' };
    const d = preTet.computePersonAgeDetails(p);
    assert.ok(d);
    assert.equal(d.yearAge, 44);
    assert.equal(d.nominalAge, 44);
    assert.equal(preTet.bioAgeSummary(p, '1983 (Quý Hợi)'), '44 tuổi (44 tuổi mụ)');
  });

  test('8. Hồ sơ đã viên tịch: tính đúng tuổi thọ và không cộng tuổi khi chưa rõ năm mất', () => {
    const pKnown = { born: '10/12/1920', died: '05/06/1990' };
    const d = h.computePersonAgeDetails(pKnown);
    assert.ok(d);
    assert.equal(d.deceased, true);
    assert.equal(d.yearAge, 70);
    assert.equal(d.exactAge, 69);
    assert.equal(d.nominalAge, 71);
    assert.equal(h.bioAgeSummary(pKnown, '10/12/1920'), '70 tuổi (69 tuổi tròn · Canh Thân - 71 tuổi mụ)');

    const pUnknownDeath = { born: '1940', died: 'Đã viên tịch', tg: '1960' };
    assert.equal(h.computePersonAgeDetails(pUnknownDeath), null);
    assert.equal(h.bioAgeSummary(pUnknownDeath), '');
    assert.equal(h.estimatedHala(pUnknownDeath), null);
  });

  console.log(`\nTất cả ${passed} test tính tuổi đều ĐẠT.`);
}

runTests();
