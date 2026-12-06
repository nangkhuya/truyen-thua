import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const ROOT = process.cwd();
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');

function extractMainScript(sourceHtml: string): string {
  const m = sourceHtml.match(/<script\b[^>]*id="tt-main"[^>]*>([\s\S]*?)<\/script>/);
  assert.ok(m, 'Missing <script id="tt-main"> in index.html');
  return m[1];
}

function extractSlice(src: string, startMarker: string, endMarker: string): string {
  const start = src.indexOf(startMarker);
  assert.ok(start >= 0, `Missing start marker: ${startMarker}`);
  const end = src.indexOf(endMarker, start);
  assert.ok(end > start, `Missing end marker: ${endMarker}`);
  return src.slice(start, end);
}

const src = extractMainScript(html);

function runTests() {
  let passed = 0;
  const test = (name: string, fn: () => void) => {
    try {
      fn();
      passed += 1;
      console.log(`PASS: ${name}`);
    } catch (err) {
      console.error(`FAIL: ${name}`);
      throw err;
    }
  };

  test('1. Script #tt-main biên dịch hợp lệ và có đầy đủ UI & hằng số cho đệ tử rời nhánh', () => {
    assert.doesNotThrow(() => new Function(src), 'Script #tt-main phải biên dịch sạch không lỗi cú pháp');
    assert.match(src, /const MONASTIC_EVENT_TYPES=\[[^\]]*'Chuyển chùa'/);
    assert.match(html, /id="sbFormerLineageBtn"[^>]*data-a="cycleFormerLineageMode"/);
    assert.match(html, /id="treeLegendFormerBtn"[^>]*data-a="cycleFormerLineageMode"/);
    assert.match(html, /id="formerLineageModeSelect"/);
    assert.match(html, /id="advLineageStatus"/);
    assert.match(html, /id="exportLineageInclusion"/);
    assert.match(html, /<option value="event:Chuyển chùa">/);
    assert.match(html, /class="legend-line former"/);
  });

  test('2. resolveDiscipleLineageState và summarizeMasterDiscipleHistory phân loại chính thống & rời nhánh chính xác', () => {
    const normEventsSlice = extractSlice(src, 'function normalizedMonasticEvents(', '\nfunction monasticEventLabel(');
    const ordAndLineageSlice = extractSlice(src, 'function resolveMonasticOrdinationState(', '\nfunction syncPnLineageEditorPreview(');

    const people: any[] = [
      { id: 'A', name: 'Hòa thượng Bổn Sư', gender: 'Tăng' },
      {
        id: 'B1',
        name: 'Thích Minh Tâm',
        teacher: 'A',
        gender: 'Tăng',
        monasticEvents: [{ id: 'e1', type: 'Xuất gia', from: '1995' }],
      },
      {
        id: 'B2',
        name: 'Thích Minh Đức',
        teacher: 'A',
        gender: 'Tăng',
        monasticEvents: [
          { id: 'e2', type: 'Xuất gia', from: '1998' },
          { id: 'e3', type: 'Hoàn tục', from: '2006' },
        ],
      },
      {
        id: 'B3',
        name: 'Thích Minh An',
        teacher: 'A',
        gender: 'Tăng',
        monasticEvents: [
          { id: 'e4', type: 'Xuất gia', from: '2000' },
          { id: 'e5', type: 'Hoàn tục', from: '2005' },
          { id: 'e6', type: 'Xuất gia (lần 2)', from: '2012', temple: 'Chùa Giác Ngộ' },
        ],
      },
      {
        id: 'B4',
        name: 'Ni sư Diệu Hương',
        teacher: 'A',
        gender: 'Ni',
        monasticEvents: [
          { id: 'e7', type: 'Xuất gia', from: '2001' },
          { id: 'e8', type: 'Chuyển chùa', from: '2014', temple: 'Chùa Pháp Lâm' },
        ],
      },
      {
        id: 'B5',
        name: 'Thích Chánh Tín',
        teacher: 'A',
        gender: 'Tăng',
        lineageStatus: 'orthodox',
        monasticEvents: [
          { id: 'e9', type: 'Xuất gia', from: '1999' },
          { id: 'e10', type: 'Chuyển chùa', from: '2016', temple: 'Thiền viện Trúc Lâm' },
        ],
      },
      {
        id: 'B6',
        name: 'Thích Quảng Nghiêm',
        teacher: 'A',
        gender: 'Tăng',
        lineageStatus: 'former',
        lineageDepartReason: 'branch-split',
        lineageDepartDate: '2018',
        lineageDepartNote: 'Lập thất riêng tại Lâm Đồng',
      },
      {
        id: 'B7',
        name: 'Thích Y Chỉ',
        teacher: 'OTHER',
        gender: 'Tăng',
        yishiPlacement: 'yishi',
        links: [{ t: 'Y Chỉ Sư', to: 'A' }],
      },
    ];
    const byMap = new Map(people.map((p) => [p.id, p]));

    const ctx = vm.createContext({
      MONASTIC_EVENT_TYPES: ['Xuất gia', 'Hoàn tục', 'Thọ Sa di', 'Thọ cụ túc', 'Tấn phong', 'An cư', 'Trụ trì', 'Chuyển chùa'],
      by: (id: string) => byMap.get(id) || null,
      kids: (id: string) => people.filter((p) => p.teacher === id),
      isYishiTreePlacement: (p: any) => p.yishiPlacement === 'yishi',
      yearFromEntry: (v: unknown) => {
        const m = String(v || '').match(/\b(1[0-9]{3}|20[0-9]{2})\b/);
        return m ? Number(m[1]) : null;
      },
      pnDateSortScore: (raw: string) => {
        const m = String(raw || '').match(/\b(1[0-9]{3}|20[0-9]{2})\b/);
        return m ? { hasDate: true, sort: Number(m[1]) * 10000 } : { hasDate: false, sort: 0 };
      },
      monasticEventDate: (ev: any) => String(ev?.from || ev?.to || '').trim(),
    });

    vm.runInContext(
      `
      ${normEventsSlice}
      ${ordAndLineageSlice}
      this.resolveDiscipleLineageState = resolveDiscipleLineageState;
      this.summarizeMasterDiscipleHistory = summarizeMasterDiscipleHistory;
      `,
      ctx,
    );

    const resolve = ctx.resolveDiscipleLineageState as (p: any, parent?: any) => any;
    const summarize = ctx.summarizeMasterDiscipleHistory as (m: any) => any;

    const stB1 = resolve(byMap.get('B1'), byMap.get('A'));
    assert.equal(stB1.isFormer, false);

    const stB2 = resolve(byMap.get('B2'), byMap.get('A'));
    assert.equal(stB2.isFormer, true);
    assert.equal(stB2.isAuto, true);
    assert.equal(stB2.reasonCode, 'hoan-tuc');
    assert.equal(stB2.departDate, '2006');

    const stB3 = resolve(byMap.get('B3'), byMap.get('A'));
    assert.equal(stB3.isFormer, true);
    assert.equal(stB3.isAuto, true);
    assert.equal(stB3.reasonCode, 'reordained');
    assert.equal(stB3.departDate, '2012');
    assert.equal(stB3.eventTemple, 'Chùa Giác Ngộ');

    const stB4 = resolve(byMap.get('B4'), byMap.get('A'));
    assert.equal(stB4.isFormer, true);
    assert.equal(stB4.reasonCode, 'temple-transfer');
    assert.equal(stB4.departDate, '2014');
    assert.equal(stB4.eventTemple, 'Chùa Pháp Lâm');
    assert.match(stB4.edgeLabel, /Chuyển chùa/);

    const stB5 = resolve(byMap.get('B5'), byMap.get('A'));
    assert.equal(stB5.isFormer, false);
    assert.equal(stB5.overriddenOrthodox, true);
    assert.equal(stB5.autoDetected, true);
    assert.equal(stB5.autoReasonCode, 'temple-transfer');

    const stB6 = resolve(byMap.get('B6'), byMap.get('A'));
    assert.equal(stB6.isFormer, true);
    assert.equal(stB6.isAuto, false);
    assert.equal(stB6.reasonCode, 'branch-split');
    assert.equal(stB6.departDate, '2018');
    assert.equal(stB6.departNote, 'Lập thất riêng tại Lâm Đồng');

    const stB7 = resolve(byMap.get('B7'), byMap.get('A'));
    assert.equal(stB7.isYishiPlacement, true);
    assert.equal(stB7.isFormer, false);

    const history = summarize(byMap.get('A'));
    assert.equal(history.total, 6);
    assert.equal(history.orthodox.length, 2);
    assert.equal(history.former.length, 4);
  });

  test('3. toggleNodeFormerLineageStatus chuyển đổi trạng thái nhanh và ghi nhận lịch sử chỉnh sửa an toàn', () => {
    const normEventsSlice = extractSlice(src, 'function normalizedMonasticEvents(', '\nfunction monasticEventLabel(');
    const ordAndLineageSlice = extractSlice(src, 'function resolveMonasticOrdinationState(', '\nfunction syncPnLineageEditorPreview(');

    const P: any[] = [
      { id: 'A', name: 'Tổ A' },
      { id: 'B', name: 'Đệ tử B', teacher: 'A', monasticEvents: [{ id: 'e1', type: 'Chuyển chùa', from: '2019' }] },
    ];
    let undoCount = 0;
    let saveCount = 0;
    let drawCount = 0;
    let panelCount = 0;
    const recentEdits: any[] = [];
    const toasts: string[] = [];

    const ctx = vm.createContext({
      MONASTIC_EVENT_TYPES: ['Xuất gia', 'Hoàn tục', 'Thọ Sa di', 'Thọ cụ túc', 'Tấn phong', 'An cư', 'Trụ trì', 'Chuyển chùa'],
      P,
      ed: null,
      $: () => ({ classList: { contains: () => true } }),
      by: (id: string) => P.find((x) => x.id === id) || null,
      kids: () => [],
      requireLineUnlocked: () => true,
      pushUndo: () => { undoCount += 1; },
      invalidateIndex: () => {},
      save: () => { saveCount += 1; },
      refreshDataIntegrityReport: () => {},
      recordRecentEdit: (e: any) => { recentEdits.push(e); },
      draw: () => { drawCount += 1; },
      panel: () => { panelCount += 1; },
      updateNavMap: () => {},
      toast: (msg: string) => { toasts.push(msg); },
      yearFromEntry: (v: unknown) => {
        const m = String(v || '').match(/\b(1[0-9]{3}|20[0-9]{2})\b/);
        return m ? Number(m[1]) : null;
      },
      pnDateSortScore: () => ({ hasDate: false, sort: 0 }),
      monasticEventDate: (ev: any) => String(ev?.from || '').trim(),
    });

    vm.runInContext(
      `
      ${normEventsSlice}
      ${ordAndLineageSlice}
      this.toggleNodeFormerLineageStatus = toggleNodeFormerLineageStatus;
      this.resolveDiscipleLineageState = resolveDiscipleLineageState;
      `,
      ctx,
    );

    const ok1 = (ctx.toggleNodeFormerLineageStatus as (p: any) => boolean)(P[1]);
    assert.equal(ok1, true);
    assert.equal(P[1].lineageStatus, 'orthodox');
    assert.equal((ctx.resolveDiscipleLineageState as (p: any) => any)(P[1]).isFormer, false);
    assert.equal(undoCount, 1);
    assert.equal(saveCount, 1);
    assert.equal(drawCount, 1);
    assert.equal(panelCount, 1);
    assert.equal(recentEdits.length, 1);
    assert.equal(toasts.length, 1);

    const ok2 = (ctx.toggleNodeFormerLineageStatus as (p: any) => boolean)(P[1]);
    assert.equal(ok2, true);
    assert.equal(P[1].lineageStatus, 'former');
    assert.equal(P[1].lineageDepartReason, 'temple-transfer');
    assert.equal((ctx.resolveDiscipleLineageState as (p: any) => any)(P[1]).isFormer, true);
  });

  test('4. matchesWithFilter lọc chuẩn theo trạng thái nhánh (chính thống, rời nhánh, từng lý do, đánh dấu thủ công)', () => {
    const matchSlice = extractSlice(src, 'function matchesWithFilter(', '\nfunction matchesAdvanced(');

    const states = new Map<string, any>([
      ['p1', { isFormer: false, reasonCode: '' }],
      ['p2', { isFormer: true, reasonCode: 'hoan-tuc' }],
      ['p3', { isFormer: true, reasonCode: 'reordained' }],
      ['p4', { isFormer: true, reasonCode: 'temple-transfer' }],
      ['p5', { isFormer: true, reasonCode: 'branch-split' }],
    ]);
    const ctx = vm.createContext({
      dn: (s: string) => s.toLowerCase(),
      personMatchesKeyword: () => true,
      gen: () => 1,
      normalizedMonasticEvents: () => [],
      resolveDiscipleLineageState: (p: any) => states.get(p.id),
      personMatchesCompleteness: () => true,
      personMatchesMedia: () => true,
    });
    vm.runInContext(`${matchSlice}\nthis.matchesWithFilter = matchesWithFilter;`, ctx);
    const match = ctx.matchesWithFilter as (p: any, f: any) => boolean;

    const list = [
      { id: 'p1' },
      { id: 'p2' },
      { id: 'p3' },
      { id: 'p4' },
      { id: 'p5', lineageStatus: 'former' },
    ];

    assert.deepEqual(list.filter((p) => match(p, { lineageStatus: 'orthodox' })).map((p) => p.id), ['p1']);
    assert.deepEqual(list.filter((p) => match(p, { lineageStatus: 'former' })).map((p) => p.id), ['p2', 'p3', 'p4', 'p5']);
    assert.deepEqual(list.filter((p) => match(p, { lineageStatus: 'hoan-tuc' })).map((p) => p.id), ['p2']);
    assert.deepEqual(list.filter((p) => match(p, { lineageStatus: 'reordained' })).map((p) => p.id), ['p3']);
    assert.deepEqual(list.filter((p) => match(p, { lineageStatus: 'temple-transfer' })).map((p) => p.id), ['p4']);
    assert.deepEqual(list.filter((p) => match(p, { lineageStatus: 'manual-former' })).map((p) => p.id), ['p5']);
  });

  test('5. exportDiscipleGroups tách đệ tử rời nhánh và filterPeopleByLineageInclusion lọc phạm vi xuất chính xác', () => {
    const sortSlice = extractSlice(src, 'function sortDiscipleOrder(', '\nconst kids=');
    const normEventsSlice = extractSlice(src, 'function normalizedMonasticEvents(', '\nfunction monasticEventLabel(');
    const ordAndLineageSlice = extractSlice(src, 'function resolveMonasticOrdinationState(', '\nfunction syncPnLineageEditorPreview(');
    const exportHelperSlice = extractSlice(src, 'function getExportLineageInclusion(', '\nfunction updateExportScopeControls(');
    const groupSlice = extractSlice(src, 'function exportParentId(', '\nfunction exportBranchGroups(');

    const people: any[] = [
      { id: 'root', name: 'Tổ A', gender: 'Tăng' },
      { id: 'c1', name: 'Tăng Chính Thống', teacher: 'root', gender: 'Tăng', monasticEvents: [{ type: 'Xuất gia', from: '1999' }] },
      { id: 'c2', name: 'Hoàn Tục A', teacher: 'root', gender: 'Tăng', monasticEvents: [{ type: 'Xuất gia', from: '2000' }, { type: 'Hoàn tục', from: '2004' }] },
      { id: 'c3', name: 'Chuyển Chùa B', teacher: 'root', gender: 'Ni', monasticEvents: [{ type: 'Xuất gia', from: '2001' }, { type: 'Chuyển chùa', from: '2012', temple: 'Chùa Bồ Đề' }] },
      { id: 'c4', name: 'Tái Xuất Gia C', teacher: 'root', gender: 'Tăng', monasticEvents: [{ type: 'Xuất gia', from: '2002' }, { type: 'Hoàn tục', from: '2005' }, { type: 'Xuất gia (lần 2)', from: '2013' }] },
    ];
    const byMap = new Map(people.map((p) => [p.id, p]));

    const ctx = vm.createContext({
      MONASTIC_EVENT_TYPES: ['Xuất gia', 'Hoàn tục', 'Thọ Sa di', 'Thọ cụ túc', 'Tấn phong', 'An cư', 'Trụ trì', 'Chuyển chùa'],
      P: people,
      $: () => null,
      by: (id: string) => byMap.get(id) || null,
      kids: () => [],
      selectedYishiLink: () => null,
      yearFromEntry: (v: unknown) => {
        const m = String(v || '').match(/\b(1[0-9]{3}|20[0-9]{2})\b/);
        return m ? Number(m[1]) : null;
      },
      pnDateSortScore: (raw: string) => {
        const m = String(raw || '').match(/\b(1[0-9]{3}|20[0-9]{2})\b/);
        return m ? { hasDate: true, sort: Number(m[1]) * 10000 } : { hasDate: false, sort: 0 };
      },
      monasticEventDate: (ev: any) => String(ev?.from || '').trim(),
      getIndex: () => ({ indexOrder: new Map(people.map((p, idx) => [p.id, idx])) }),
    });

    vm.runInContext(
      `
      ${sortSlice}
      ${normEventsSlice}
      ${ordAndLineageSlice}
      ${exportHelperSlice}
      ${groupSlice}
      this.exportDiscipleGroups = exportDiscipleGroups;
      this.filterPeopleByLineageInclusion = filterPeopleByLineageInclusion;
      `,
      ctx,
    );

    const groups = (ctx.exportDiscipleGroups as (b: any) => any[])({ root: people[0], people });
    assert.deepEqual(groups.find((g) => g.key === 'tang')?.people.map((p: any) => p.id), ['c1']);
    assert.deepEqual(groups.find((g) => g.key === 'hoan-tuc')?.people.map((p: any) => p.id), ['c2']);
    assert.deepEqual(groups.find((g) => g.key === 'former')?.people.map((p: any) => p.id), ['c3', 'c4']);

    const filterFn = ctx.filterPeopleByLineageInclusion as (list: any[], mode: string) => any[];
    assert.deepEqual(filterFn(people, 'mark').map((p) => p.id), ['root', 'c1', 'c2', 'c3', 'c4']);
    assert.deepEqual(filterFn(people, 'orthodox').map((p) => p.id), ['root', 'c1']);
    assert.deepEqual(filterFn(people, 'former-only').map((p) => p.id), ['c2', 'c3', 'c4']);
  });

  test('6. Trình nhập hồ sơ nhận diện sự kiện Chuyển chùa từ văn bản có cấu trúc và tự do', () => {
    const stripSlice = extractSlice(src, 'function stripLatinDiacritics(', '\nfunction directorySearchText(');
    const importSlice = extractSlice(src, 'function normImportKey(', '\nfunction extractTableMemberRecords(');
    const parseSlice = extractSlice(src, 'function parseMemberText(', '\nfunction countFilledFields(');

    const ctx = vm.createContext({
      P: [],
      ed: null,
      canonicalCountryDisplay: () => '',
      detectAdminCountryCode: () => '',
      desc: () => new Set(),
    });
    vm.runInContext(
      `
      ${stripSlice}
      ${importSlice}
      ${parseSlice}
      this.parseMemberText = parseMemberText;
      `,
      ctx,
    );
    const parse = ctx.parseMemberText as (t: string) => any;

    const structured = parse([
      'Pháp danh: Thích Minh Quang',
      'Xuất gia: 2002 tại Tổ đình Từ Đàm',
      'Chuyển chùa: 2012 sang Chùa Pháp Lâm',
    ].join('\n'));
    assert.equal(structured.name, 'Thích Minh Quang');
    const cc1 = structured.monasticEvents.find((ev: any) => ev.type === 'Chuyển chùa');
    assert.ok(cc1, 'Phải tạo sự kiện Chuyển chùa từ dòng có cấu trúc');
    assert.equal(cc1.from, '2012');
    assert.equal(cc1.temple, 'Chùa Pháp Lâm');

    const prose = parse('Đại đức Minh Trí xuất gia năm 2004, chuyển chùa năm 2015 về Chùa Hoằng Pháp.');
    const cc2 = prose.monasticEvents.find((ev: any) => ev.type === 'Chuyển chùa');
    assert.ok(cc2, 'Phải nhận diện Chuyển chùa trong văn bản tự do');
    assert.equal(cc2.from, '2015');
    assert.equal(cc2.temple, 'Chùa Hoằng Pháp');
  });

  console.log(`\nTất cả ${passed} bộ kiểm thử đệ tử đã rời nhánh (lịch sử truyền thừa) đều ĐẠT.`);
}

runTests();
