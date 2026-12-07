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

function loadDiscipleHarness() {
  const dateSlice = extractSlice(src, 'function pnDateSortScore(', '\nfunction pnChronologyData(');
  const discipleSlice = extractSlice(src, 'const PN_DISCIPLE_SORT_KEY=', '\nfunction panel(');

  const calls = { undo: 0, inv: 0, save: 0, draw: 0, panel: 0, recent: 0, toasts: [] as string[] };
  let lockedFlag = false;

  const master: any = {
    id: 'M0',
    name: 'HT Bổn Sư',
    lin: 'L1',
    leadDisciple: 'D3',
    successorDisciple: 'D2',
    dharmaExpansionDisciples: ['D5'],
  };

  const disciples: any[] = [
    {
      id: 'D1',
      teacher: 'M0',
      name: 'Thích Tâm An',
      hao: 'tự Minh An',
      born: '1970',
      died: '2020',
      degree: 'CN',
      role: 'Giáo thọ',
      monasticEvents: [
        { type: 'Xuất gia', from: '1988' },
        { type: 'Thọ Sa di', from: '1990' },
        { type: 'Thọ cụ túc', from: '1994' },
        { type: 'Tấn phong', rank: 'TT', from: '2014' },
      ],
    },
    {
      id: 'D2',
      teacher: 'M0',
      name: 'Thích Tâm Bình',
      born: '1965',
      degree: 'TS',
      monasticEvents: [
        { type: 'Xuất gia', from: '1982' },
        { type: 'Thọ Sa di', from: '1984' },
        { type: 'Thọ cụ túc', from: '1989' },
        { type: 'Tấn phong', rank: 'TT', from: '2008' },
        { type: 'Tấn phong', rank: 'HT', from: '2022' },
      ],
      templeStays: [{ temple: 'Chùa Linh Phong', role: 'Trụ trì', isAbbot: true }],
    },
    {
      id: 'D3',
      teacher: 'M0',
      name: 'Thích Tâm Toàn',
      born: '1958',
      died: '2015',
      degree: 'ThS',
      monasticEvents: [
        { type: 'Xuất gia', from: '1976' },
        { type: 'Thọ cụ túc', from: '1982' },
        { type: 'Tấn phong', rank: 'HT', from: '2010' },
      ],
    },
    {
      id: 'D4',
      teacher: 'M0',
      name: 'TN. Chơn Hạnh',
      born: '',
      degree: 'TC',
      monasticEvents: [
        { type: 'Xuất gia', from: '1995' },
        { type: 'Thọ Sa di', from: '1997' },
        { type: 'Chuyển chùa', from: '2016', temple: 'Chùa Phước Huệ' },
      ],
    },
    {
      id: 'D5',
      teacher: 'M0',
      name: 'Thích Tâm Đức',
      born: '1980',
      degree: '',
      monasticEvents: [{ type: 'Xuất gia', from: '2000' }],
    },
    {
      id: 'D6',
      teacher: 'M0',
      name: 'Thích Minh Chánh',
      born: '1975',
      degree: 'Hòa giải viên',
      monasticEvents: [],
    },
  ];

  const people: any[] = [master, ...disciples];

  const ctx: any = vm.createContext({
    localStorage: {
      _m: new Map<string, string>(),
      getItem(k: string) {
        return this._m.get(k) ?? null;
      },
      setItem(k: string, v: string) {
        this._m.set(k, String(v));
      },
    },
    P: people,
    cur: 'L1',
    sel: 'M0',
    formerLineageViewMode: 'dashed',
    document: { activeElement: null },
    $: () => null,
    esc: (v: unknown) =>
      String(v ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;'),
    nz: (v: unknown) =>
      String(v || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/g, 'd')
        .replace(/Đ/g, 'd')
        .toLowerCase(),
    yearFromEntry: (v: string) => {
      const m = String(v || '').match(/(?:^|[^\d])(1[0-9]{3}|20[0-9]{2})(?:$|[^\d])/);
      return m ? Number(m[1]) : null;
    },
    kdParseFlexibleDate: (raw: string) => {
      const s = String(raw || '').trim();
      const full = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
      if (full) return { precision: 'full', day: Number(full[1]), month: Number(full[2]), year: Number(full[3]) };
      const yr = s.match(/(\d{4})/);
      return yr ? { precision: 'year', year: Number(yr[1]) } : { precision: 'unknown', year: null };
    },
    normalizedMonasticEvents: (p: any) => (Array.isArray(p?.monasticEvents) ? p.monasticEvents : []),
    getPersonTempleStays: (p: any) => (Array.isArray(p?.templeStays) ? p.templeStays : []),
    degTxt: (p: any) => {
      const m: Record<string, string> = { TS: 'Tiến sĩ', ThS: 'Thạc sĩ', CN: 'Cử nhân', TC: 'Trung cấp' };
      return m[p?.degree] || p?.degree || '';
    },
    roleSlotIcon: (kind: string) => `[${kind}]`,
    roleSlotBadge: (kind: string) => `[badge:${kind}]`,
    summarizeMasterDiscipleHistory: (m: any) => {
      const list = people.filter((x) => x.teacher === m.id);
      const orthodox: any[] = [];
      const former: any[] = [];
      list.forEach((person) => {
        const hasMove = (person.monasticEvents || []).some((ev: any) => ev.type === 'Chuyển chùa');
        if (hasMove) {
          former.push({ person, state: { isFormer: true, reasonLabel: 'Chuyển chùa', edgeLabel: 'Chuyển chùa', summary: 'Chuyển chùa' } });
        } else {
          orthodox.push({ person, state: { isFormer: false } });
        }
      });
      return { total: list.length, orthodox, former };
    },
    kids: (id: string) => ctx.P.filter((x: any) => x.teacher === id),
    by: (id: string) => ctx.P.find((x: any) => x.id === id) || null,
    isLineLocked: () => lockedFlag,
    requireLineUnlocked: () => !lockedFlag,
    pushUndo: () => {
      calls.undo += 1;
    },
    reorder: (ids: string[]) => {
      const set = new Set(ids);
      const ix: number[] = [];
      const map: Record<string, any> = {};
      ctx.P.forEach((p: any, i: number) => {
        map[p.id] = p;
        if (set.has(p.id)) ix.push(i);
      });
      ix.forEach((i, j) => {
        ctx.P[i] = map[ids[j]];
      });
    },
    invalidateIndex: () => {
      calls.inv += 1;
    },
    save: () => {
      calls.save += 1;
    },
    recordRecentEdit: () => {
      calls.recent += 1;
    },
    draw: () => {
      calls.draw += 1;
    },
    panel: () => {
      calls.panel += 1;
    },
    toast: (msg: string) => {
      calls.toasts.push(msg);
    },
  });

  vm.runInContext(
    `${dateSlice}\n${discipleSlice}\nthis.__exports = {
      PN_DISCIPLE_SORT_OPTS,
      getOrder: () => pnDiscipleOrder,
      setOrder: (next) => { pnDiscipleOrder = { ...pnDiscipleOrder, ...next }; },
      computeDiscipleSortMetrics,
      sortAndFilterMasterDisciples,
      pnDiscipleFilterAllowsDrag,
      renderPnDiscipleBodyHtml,
      applyDiscipleFilterOrderToTree,
    };`,
    ctx
  );
  ctx.__exports.setLocked = (v: boolean) => {
    lockedFlag = !!v;
  };

  return {
    master,
    disciples,
    calls,
    ctx,
    api: ctx.__exports as {
      PN_DISCIPLE_SORT_OPTS: Array<[string, string, string]>;
      getOrder: () => any;
      setOrder: (next: Record<string, unknown>) => void;
      computeDiscipleSortMetrics: (p: any, m: any, sortBy: string, st: any) => any;
      sortAndFilterMasterDisciples: (m: any, children: any[], st: any) => any;
      pnDiscipleFilterAllowsDrag: () => boolean;
      renderPnDiscipleBodyHtml: (p: any, children: any[], locked: boolean) => string;
      applyDiscipleFilterOrderToTree: (p: any) => boolean;
      setLocked: (v: boolean) => void;
    },
  };
}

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

  test('1. Script #tt-main biên dịch hợp lệ và có đủ CSS/handler bộ lọc đệ tử', () => {
    assert.doesNotThrow(() => new Function(src), 'Script #tt-main phải biên dịch sạch');
    assert.match(html, /aside#pn \.pn-disciple-controls\{/);
    assert.match(html, /aside#pn \.pn-disciple-ordered-list\{/);
    assert.match(html, /body\.old-mode aside#pn \.pn-disciple-sort-btn\.is-active/);
    assert.match(html, /body\.mint-mode aside#pn \.pn-disciple-sort-btn\.is-active/);
    assert.match(html, /body\.clean-mode aside#pn \.pn-disciple-sort-btn\.is-active/);
    assert.match(html, /body\.public-readonly #pn \.pn-disciple-apply-bar/);
    assert.match(src, /else if\(a==='pnDiscipleSort'\)/);
    assert.match(src, /else if\(a==='pnDiscipleApplyOrder'\)/);
    assert.match(src, /if\(ok&&pnDiscipleFilterAllowsDrag\(\)\)/);
  });

  test('2. Sắp xếp theo Năm sinh / viên tịch và giữ vị thiếu dữ liệu ở cuối dù đảo chiều', () => {
    const { api, master, ctx } = loadDiscipleHarness();
    const children = ctx.kids(master.id);

    const asc = api.sortAndFilterMasterDisciples(master, children, { sortBy: 'born-died', dir: 'asc', birthSub: 'both' });
    assert.deepEqual(
      asc.rows.map((r: any) => r.person.id),
      ['D3', 'D2', 'D1', 'D6', 'D5', 'D4']
    );
    assert.equal(asc.rows[0].metrics.badge, '1958–2015');
    assert.equal(asc.rows[5].metrics.hasValue, false);

    const desc = api.sortAndFilterMasterDisciples(master, children, { sortBy: 'born-died', dir: 'desc', birthSub: 'both' });
    assert.deepEqual(
      desc.rows.map((r: any) => r.person.id),
      ['D5', 'D6', 'D1', 'D2', 'D3', 'D4']
    );

    const diedOnly = api.sortAndFilterMasterDisciples(master, children, { sortBy: 'born-died', dir: 'asc', birthSub: 'died' });
    assert.deepEqual(
      diedOnly.rows.slice(0, 2).map((r: any) => r.person.id),
      ['D3', 'D1']
    );
    assert.equal(diedOnly.rows[0].metrics.badge, 't. 2015');
    assert.equal(diedOnly.rows[2].metrics.hasValue, false);
  });

  test('3. Sắp xếp theo Năm xuất gia, Thọ Sa di, và Thọ cụ túc chính xác', () => {
    const { api, master, ctx } = loadDiscipleHarness();
    const children = ctx.kids(master.id);

    const xg = api.sortAndFilterMasterDisciples(master, children, { sortBy: 'xuat-gia', dir: 'asc' });
    assert.deepEqual(
      xg.rows.map((r: any) => r.person.id),
      ['D3', 'D2', 'D1', 'D4', 'D5', 'D6']
    );

    const sadi = api.sortAndFilterMasterDisciples(master, children, { sortBy: 'tho-sadi', dir: 'asc' });
    assert.deepEqual(
      sadi.rows.slice(0, 3).map((r: any) => r.person.id),
      ['D2', 'D1', 'D4']
    );
    assert.equal(sadi.rows[3].metrics.hasValue, false);

    const cutuc = api.sortAndFilterMasterDisciples(master, children, { sortBy: 'tho-cutuc', dir: 'asc' });
    assert.deepEqual(
      cutuc.rows.slice(0, 3).map((r: any) => r.person.id),
      ['D3', 'D2', 'D1']
    );
  });

  test('4. Sắp xếp & lọc con theo Năm tấn phong TT / HT hoạt động đúng cả khi có 2 mốc TT và HT', () => {
    const { api, master, ctx } = loadDiscipleHarness();
    const children = ctx.kids(master.id);

    const allTp = api.sortAndFilterMasterDisciples(master, children, { sortBy: 'tan-phong', dir: 'asc', tpSub: 'all' });
    assert.deepEqual(
      allTp.rows.slice(0, 3).map((r: any) => r.person.id),
      ['D2', 'D3', 'D1']
    );
    assert.equal(allTp.rows[0].metrics.badge, 'TT 2008 · HT 2022');

    const onlyHT = api.sortAndFilterMasterDisciples(master, children, { sortBy: 'tan-phong', dir: 'asc', tpSub: 'HT' });
    assert.deepEqual(
      onlyHT.rows.map((r: any) => r.person.id),
      ['D3', 'D2']
    );
    assert.equal(onlyHT.rows[0].metrics.badge, 'HT 2010');
    assert.equal(onlyHT.rows[1].metrics.badge, 'HT 2022');

    const onlyTT = api.sortAndFilterMasterDisciples(master, children, { sortBy: 'tan-phong', dir: 'desc', tpSub: 'TT' });
    assert.deepEqual(
      onlyTT.rows.map((r: any) => r.person.id),
      ['D1', 'D2']
    );
  });

  test('5. Sắp xếp & lọc theo Vai trò và Học vị đúng thứ bậc', () => {
    const { api, master, ctx } = loadDiscipleHarness();
    const children = ctx.kids(master.id);

    const roles = api.sortAndFilterMasterDisciples(master, children, { sortBy: 'role', dir: 'asc', roleSub: 'all' });
    assert.deepEqual(
      roles.rows.slice(0, 4).map((r: any) => r.person.id),
      ['D3', 'D2', 'D5', 'D1']
    );
    assert.equal(roles.rows[1].metrics.badge, 'Đệ tử kế thế · Trụ trì');

    const abbots = api.sortAndFilterMasterDisciples(master, children, { sortBy: 'role', dir: 'asc', roleSub: 'abbot' });
    assert.deepEqual(
      abbots.rows.map((r: any) => r.person.id),
      ['D2']
    );

    const degrees = api.sortAndFilterMasterDisciples(master, children, { sortBy: 'degree', dir: 'asc', degSub: 'all' });
    assert.deepEqual(
      degrees.rows.map((r: any) => r.person.id),
      ['D2', 'D3', 'D1', 'D4', 'D6', 'D5']
    );
    assert.equal(degrees.rows[0].metrics.badge, 'Tiến sĩ');
    assert.equal(degrees.rows[5].metrics.hasValue, false);

    const onlyTS = api.sortAndFilterMasterDisciples(master, children, { sortBy: 'degree', dir: 'asc', degSub: 'TS' });
    assert.deepEqual(
      onlyTS.rows.map((r: any) => r.person.id),
      ['D2']
    );
  });

  test('6. Tìm kiếm không dấu, nút Chỉ có dữ liệu, lọc nhánh rời và khóa kéo thả khi đang sắp xếp', () => {
    const { api, master, ctx } = loadDiscipleHarness();
    const children = ctx.kids(master.id);

    api.setOrder({ sortBy: 'manual', query: '', statusSub: 'all', onlyWithData: false });
    assert.equal(api.pnDiscipleFilterAllowsDrag(), true);

    api.setOrder({ sortBy: 'born-died', onlyWithData: true });
    assert.equal(api.pnDiscipleFilterAllowsDrag(), false);

    const filteredData = api.sortAndFilterMasterDisciples(master, children, { sortBy: 'born-died', dir: 'asc', birthSub: 'both', onlyWithData: true });
    assert.equal(filteredData.rows.some((r: any) => r.person.id === 'D4'), false);
    assert.equal(filteredData.rows.length, 5);

    const searched = api.sortAndFilterMasterDisciples(master, children, { sortBy: 'manual', query: 'chon hanh' });
    assert.deepEqual(
      searched.rows.map((r: any) => r.person.id),
      ['D4']
    );

    const onlyFormer = api.sortAndFilterMasterDisciples(master, children, { sortBy: 'manual', statusSub: 'former' });
    assert.deepEqual(
      onlyFormer.rows.map((r: any) => r.person.id),
      ['D4']
    );

    const htmlOut = api.renderPnDiscipleBodyHtml(master, children, false);
    assert.match(htmlOut, /id="pnDiscipleSearchInput"/);
    assert.match(htmlOut, /data-a="pnDiscipleApplyOrder"/);
    assert.match(htmlOut, /class="pn-disciple-row"/);

    const lockedHtml = api.renderPnDiscipleBodyHtml(master, children, true);
    assert.doesNotMatch(lockedHtml, /data-a="pnDiscipleApplyOrder"/);
  });

  test('7. applyDiscipleFilterOrderToTree lưu thứ tự mới lên sơ đồ với undo/save và chặn khi khóa dòng', () => {
    const { api, master, calls, ctx } = loadDiscipleHarness();
    api.setOrder({ sortBy: 'degree', dir: 'asc', degSub: 'all', onlyWithData: true, query: '' });

    api.setLocked(true);
    assert.equal(api.applyDiscipleFilterOrderToTree(master), false);
    assert.equal(calls.undo, 0);

    api.setLocked(false);
    assert.equal(api.applyDiscipleFilterOrderToTree(master), true);
    assert.equal(calls.undo, 1);
    assert.equal(calls.save, 1);
    assert.equal(calls.draw, 1);
    assert.deepEqual(
      ctx.kids(master.id).map((k: any) => k.id),
      ['D2', 'D3', 'D1', 'D4', 'D6', 'D5']
    );
    assert.equal(api.getOrder().sortBy, 'manual');
  });

  console.log(`\nPassed ${passed} disciple-filter-order test(s).`);
}

runTests();
