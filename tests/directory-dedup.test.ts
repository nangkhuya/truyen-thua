import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';

function extractSlice(src: string, startMarker: string, endMarker: string): string {
  const start = src.indexOf(startMarker);
  assert.ok(start >= 0, `Không tìm thấy marker bắt đầu: ${startMarker}`);
  const end = src.indexOf(endMarker, start);
  assert.ok(end > start, `Không tìm thấy marker kết thúc: ${endMarker}`);
  return src.slice(start, end);
}

interface PlaceRecord {
  id: string;
  kind?: string;
  name: string;
  address?: string;
  area?: string;
  lat?: number | null;
  lon?: number | null;
  foundedYear?: string;
  branch?: string;
  founder?: string;
  notes?: string;
}

interface PersonRecord {
  id: string;
  lin?: string;
  name?: string;
  gen?: number;
  place?: string;
  hometown?: string;
  country?: string;
  countryName?: string;
  adminPath?: Array<{ name: string; level?: string; key?: string; id?: string }>;
  templeStays?: Array<Record<string, unknown>>;
  monasticEvents?: Array<Record<string, unknown>>;
  hometownStays?: Array<Record<string, unknown>>;
}

interface LineRecord {
  id: string;
  name: string;
  temples: PlaceRecord[];
  hermitages: PlaceRecord[];
  hometowns: Array<{
    id: string;
    name: string;
    oldAddresses: string[];
    notes?: string;
    country?: string;
    adminPath?: Array<Record<string, unknown>>;
  }>;
  ignoredDuplicates?: string[];
}

function createDedupTestEnv(options: { readOnly?: boolean } = {}) {
  const html = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
  const match = html.match(/<script type="text\/plain" id="tt-main">([\s\S]*?)<\/script>/);
  assert.ok(match && match[1], 'Không tìm thấy #tt-main trong index.html');
  const src = match[1];

  // Ensure #tt-main compiles cleanly as a whole script
  new vm.Script(src);

  const helpersSlice = extractSlice(
    src,
    'function stripLatinDiacritics(value)',
    'function renderHometownDirectoryView()',
  );
  const directoryCoreSlice = extractSlice(
    src,
    'function lineTemples(line=LN.find(x=>x.id===cur))',
    'function renderTempleNav(',
  );
  const dedupSlice = extractSlice(
    src,
    'let dirDedupCollapsed=false;',
    'const GRAPH3D_DARK_PALETTE=',
  );
  const countrySlice = extractSlice(
    src,
    'const ADMIN_API=',
    'function countrySearchMatches(',
  );
  const adminRowsSlice = extractSlice(
    src,
    'function adminRows(data,key)',
    'function renderAdminLevelMenu(',
  );

  let undoCount = 0;
  let saveCount = 0;
  let renderCount = 0;
  const toasts: Array<{ msg: string; kind?: string }> = [];
  const state: {
    P: PersonRecord[];
    ALL: PersonRecord[];
    LN: LineRecord[];
    cur: string;
    selectedTempleId: string | null;
    readOnly: boolean;
  } = {
    P: [],
    ALL: [],
    LN: [
      {
        id: 'line-1',
        name: 'Tông môn thử nghiệm',
        temples: [],
        hermitages: [],
        hometowns: [],
      },
    ],
    cur: 'line-1',
    selectedTempleId: null,
    readOnly: !!options.readOnly,
  };

  const sandbox: Record<string, unknown> = {
    SAMPLE_TEMPLES: [],
    adminCountries: [
      { code: 'vn', name: 'Việt Nam', en: 'Vietnam', local: 'Việt Nam', aliases: ['Vietnam', 'VN'] },
    ],
    adminCountryData: {},
    localStorage: { getItem: () => null, setItem: () => {} },
    esc: (s: unknown) =>
      String(s ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;'),
    q: '',
    yearFromEntry: (v: unknown) => {
      const m = String(v || '').match(/\b(1\d{3}|20\d{2})\b/);
      return m ? Number(m[1]) : null;
    },
    structuredDateText: (v: unknown) => String(v || ''),
    normalizedMonasticEvents: (p: PersonRecord) =>
      Array.isArray(p?.monasticEvents) ? p.monasticEvents : [],
    gen: (p: PersonRecord) => Number(p?.gen || 0),
    compareDiscipleTreeOrder: () => 0,
    templeStayStartSortKey: () => 99990101,
    isLineLocked: () => false,
    requireLineUnlocked: () => true,
    isPublicReadOnlyMode: () => state.readOnly,
    pushUndo: () => {
      undoCount++;
    },
    invalidateIndex: () => {},
    save: () => {
      saveCount++;
      state.ALL = state.ALL.filter((p) => p.lin !== state.cur).concat(state.P);
    },
    ensureAdminDataForCurrentData: () => {},
    recordRecentEdit: () => {},
    renderVisualizationPanel: () => {
      renderCount++;
    },
    toast: (msg: string, kind?: string) => {
      toasts.push({ msg, kind });
    },
    legacyHometown: (p: PersonRecord) => String(p?.hometown || '').trim(),
    adminPathLabel: (pathArr: Array<{ name?: string }> = []) =>
      Array.isArray(pathArr)
        ? pathArr
            .map((x) => x?.name)
            .filter(Boolean)
            .reverse()
            .join(', ')
        : '',
    hometownStayLocationLabel: (stay: Record<string, unknown>) =>
      String(stay?.location || stay?.detail || '').trim(),
    hasActiveVizScopeFilter: () => false,
    filteredVizPeople: () => state.P,
    countrySearchNorm: (v: unknown) =>
      String(v || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[đĐ]/g, 'd')
        .toLowerCase()
        .trim(),
  };

  Object.defineProperty(sandbox, 'P', {
    get: () => state.P,
    set: (v: PersonRecord[]) => {
      state.P = v;
    },
    enumerable: true,
  });
  Object.defineProperty(sandbox, 'ALL', {
    get: () => state.ALL,
    set: (v: PersonRecord[]) => {
      state.ALL = v;
    },
    enumerable: true,
  });
  Object.defineProperty(sandbox, 'LN', {
    get: () => state.LN,
    set: (v: LineRecord[]) => {
      state.LN = v;
    },
    enumerable: true,
  });
  Object.defineProperty(sandbox, 'cur', {
    get: () => state.cur,
    set: (v: string) => {
      state.cur = v;
    },
    enumerable: true,
  });
  Object.defineProperty(sandbox, 'selectedTempleId', {
    get: () => state.selectedTempleId,
    set: (v: string | null) => {
      state.selectedTempleId = v;
    },
    enumerable: true,
  });

  const ctx = vm.createContext(sandbox);
  vm.runInContext(
    [countrySlice, adminRowsSlice, directoryCoreSlice, helpersSlice, dedupSlice].join('\n'),
    ctx,
  );

  return {
    html,
    src,
    state,
    ctx: ctx as unknown as Record<string, (...args: unknown[]) => unknown>,
    getCounts: () => ({ undoCount, saveCount, renderCount }),
    toasts,
  };
}

function makeMockClusterEl(opts: {
  kind: string;
  ids?: string[];
  labels?: string[];
  chosenId: string;
  nameInput: string;
  addrInput?: string;
}) {
  const nameInp = { value: opts.nameInput };
  const addrInp = { value: opts.addrInput ?? '' };
  const splitBtn = { hidden: false };
  const checkedRadio = { value: opts.chosenId };
  return {
    dataset: {
      dedupKind: opts.kind,
      dedupIds: JSON.stringify(opts.ids || []),
      dedupLabels: JSON.stringify(opts.labels || []),
    },
    nameInp,
    addrInp,
    splitBtn,
    querySelector: (sel: string) => {
      if (sel === '[data-dedup-radio]:checked') return checkedRadio;
      if (sel === '[data-dedup-name-input]') return nameInp;
      if (sel === '[data-dedup-addr-input]') return addrInp;
      if (sel === '[data-a="splitDedupFacilityName"]') return splitBtn;
      return null;
    },
  };
}

test('1. Cấu trúc CSS, DOM và tích hợp dedup trong #tt-main hợp lệ và không chứa thẻ script trần', () => {
  const { html, src } = createDedupTestEnv();
  assert.ok(!src.includes('</script'), 'Không được có thẻ </script trong #tt-main');
  assert.ok(html.includes('.dir-dedup-panel'), 'Phải có CSS cho .dir-dedup-panel');
  assert.ok(html.includes('renderFacilityDedupPanel(mode,places,pool)'), 'Trang Chùa/Tịnh thất phải gọi renderFacilityDedupPanel');
  assert.ok(html.includes('renderHometownDedupPanel(matches)'), 'Trang Quê quán phải gọi renderHometownDedupPanel');
  assert.ok(html.includes('data-a="mergeDuplicateCluster"'), 'Phải có nút Gộp lại');
  assert.ok(html.includes('data-a="keepDuplicateSeparate"'), 'Phải có nút Vẫn giữ nguyên');
  assert.ok(html.includes('data-a="restoreDuplicateHints"'), 'Phải có nút Xem lại gợi ý gộp');
});

test('2. Gom 5 biến thể Chùa Linh Phong thành 1 nhóm gợi ý trùng và tách tên/địa chỉ chuẩn', () => {
  const env = createDedupTestEnv();
  const places: PlaceRecord[] = [
    { id: 't1', kind: 'temple', name: 'Chùa Linh Phong, Tiên Du, Hòa Thắng, Khánh Hòa.' },
    { id: 't2', kind: 'temple', name: 'Chùa Linh Phong, TDP Tiên Du, phường Hòa Thắng, tỉnh Khánh Hòa.' },
    { id: 't3', kind: 'temple', name: 'Chùa Linh Phong, Hòa Thắng, Khánh Hòa.' },
    { id: 't4', kind: 'temple', name: 'Chùa Linh Phong, Khánh Hòa.' },
    { id: 't5', kind: 'temple', name: 'Chùa Linh Phong, Hòa Thắng.' },
  ];
  env.state.LN[0].temples = places;

  const res = env.ctx.facilityDuplicateClusters('temple', places, env.state.P, env.state.LN[0]) as {
    dismissedCount: number;
    clusters: Array<{
      items: Array<{ place: PlaceRecord }>;
      defaultTargetId: string;
      defaultTargetName: string;
      defaultAddress: string;
    }>;
  };

  assert.equal(res.clusters.length, 1, 'Tất cả 5 biến thể Chùa Linh Phong phải gom vào đúng 1 nhóm');
  assert.equal(res.clusters[0].items.length, 5, 'Nhóm phải chứa đủ cả 5 mục');
  assert.equal(res.clusters[0].defaultTargetId, 't2', 'Ưu tiên chọn mục có tiền tố hành chính đầy đủ nhất');
  assert.match(res.clusters[0].defaultAddress, /TDP Tiên Du/i);
  assert.match(res.clusters[0].defaultAddress, /Hòa Thắng/i);
  assert.match(res.clusters[0].defaultAddress, /Khánh Hòa/i);

  const mockCommaEl = makeMockClusterEl({
    kind: 'temple',
    ids: places.map((p) => p.id),
    chosenId: 't2',
    nameInput: 'Chùa Linh Phong, TDP Tiên Du, phường Hòa Thắng, tỉnh Khánh Hòa.',
    addrInput: '',
  });
  env.ctx.splitDedupFacilityName(mockCommaEl);
  assert.equal(mockCommaEl.nameInp.value, 'Chùa Linh Phong');
  assert.match(mockCommaEl.addrInp.value, /TDP Tiên Du.*Hòa Thắng.*Khánh Hòa/i);
  assert.equal(mockCommaEl.splitBtn.hidden, true);

  const mockDashEl = makeMockClusterEl({
    kind: 'temple',
    ids: ['t1', 't2'],
    chosenId: 't1',
    nameInput: 'Chùa Linh Phong - phường Hòa Thắng, tỉnh Khánh Hòa',
    addrInput: '',
  });
  env.ctx.splitDedupFacilityName(mockDashEl);
  assert.equal(mockDashEl.nameInp.value, 'Chùa Linh Phong');
  assert.match(mockDashEl.addrInp.value, /Phường Hòa Thắng, Tỉnh Khánh Hòa/i);
});

test('3. Không gộp nhầm các cơ sở cùng tên ở khác địa phương hoặc khác tọa độ', () => {
  const env = createDedupTestEnv();
  const places: PlaceRecord[] = [
    { id: 'a1', kind: 'temple', name: 'Chùa Linh Sơn', address: 'Đà Lạt, Lâm Đồng' },
    { id: 'a2', kind: 'temple', name: 'Chùa Linh Sơn', address: 'Nha Trang, Khánh Hòa' },
    { id: 'b1', kind: 'temple', name: 'Chùa Linh Phong, Cam Ranh, Khánh Hòa' },
    { id: 'b2', kind: 'temple', name: 'Chùa Linh Phong, Nha Trang, Khánh Hòa' },
    { id: 'b3', kind: 'temple', name: 'Chùa Linh Phong, Khánh Hòa' },
    { id: 'c1', kind: 'temple', name: 'Chùa Thiên Ân', lat: 12.24, lon: 109.19 },
    { id: 'c2', kind: 'temple', name: 'Chùa Thiên Ân', lat: 16.46, lon: 107.59 },
  ];

  const res = env.ctx.facilityDuplicateClusters('temple', places, env.state.P, env.state.LN[0]) as {
    clusters: Array<{ items: Array<{ place: PlaceRecord }> }>;
  };

  // Linh Sơn Lâm Đồng vs Khánh Hòa must not cluster; Thiên Ân distant coords must not cluster;
  // Cam Ranh & Nha Trang must NEVER be placed in the same cluster.
  for (const cluster of res.clusters) {
    const ids = new Set(cluster.items.map((x) => x.place.id));
    assert.ok(!(ids.has('a1') && ids.has('a2')), 'Không được gộp Chùa Linh Sơn Lâm Đồng và Khánh Hòa');
    assert.ok(!(ids.has('b1') && ids.has('b2')), 'Không được gộp Chùa Linh Phong Cam Ranh và Nha Trang');
    assert.ok(!(ids.has('c1') && ids.has('c2')), 'Không được gộp hai chùa cách nhau >5km');
  }
});

test('4. Phát hiện và gộp Tịnh thất / Niệm Phật Đường và cập nhật đầy đủ hồ sơ cộng trú + trụ trì', () => {
  const env = createDedupTestEnv();
  const hermitages: PlaceRecord[] = [
    { id: 'h1', kind: 'hermitage', name: 'NPĐ Hải Hội', notes: 'Ghi chú cũ' },
    {
      id: 'h2',
      kind: 'hermitage',
      name: 'Niệm Phật Đường Hải Hội, Hòa Thắng, Khánh Hòa',
      foundedYear: '1972',
    },
  ];
  env.state.LN[0].hermitages = hermitages;
  env.state.P = [
    {
      id: 'p1',
      lin: 'line-1',
      name: 'Thích Minh Tâm',
      place: 'NPĐ Hải Hội',
      templeStays: [
        { id: 's1', templeId: 'h1', temple: 'NPĐ Hải Hội', role: 'Trụ trì', from: '1980', to: '2000', notes: 'Giai đoạn 1' },
        { id: 's2', templeId: 'h2', temple: 'Niệm Phật Đường Hải Hội, Hòa Thắng, Khánh Hòa', role: 'Trụ trì', from: '1980', to: '2000', notes: 'Bổ sung' },
      ],
      monasticEvents: [
        { id: 'e1', type: 'Trụ trì', templeId: 'h1', temple: 'NPĐ Hải Hội', from: '1980', to: '2000' },
      ],
    },
  ];
  env.state.ALL = [...env.state.P];

  const detected = env.ctx.facilityDuplicateClusters('hermitage', hermitages, env.state.P, env.state.LN[0]) as {
    clusters: Array<{ items: Array<{ place: PlaceRecord }> }>;
  };
  assert.equal(detected.clusters.length, 1);

  const mockEl = makeMockClusterEl({
    kind: 'hermitage',
    ids: ['h1', 'h2'],
    chosenId: 'h2',
    nameInput: 'Niệm Phật Đường Hải Hội',
    addrInput: 'Phường Hòa Thắng, Tỉnh Khánh Hòa',
  });
  env.ctx.mergeFacilityCluster('hermitage', mockEl);

  assert.equal(env.state.LN[0].hermitages.length, 1);
  assert.equal(env.state.LN[0].hermitages[0].name, 'Niệm Phật Đường Hải Hội');
  assert.equal(env.state.LN[0].hermitages[0].address, 'Phường Hòa Thắng, Tỉnh Khánh Hòa');
  assert.equal(env.state.LN[0].hermitages[0].foundedYear, '1972');
  assert.equal(env.state.LN[0].hermitages[0].notes, 'Ghi chú cũ');

  const p1 = env.state.P[0];
  assert.equal(p1.place, 'Niệm Phật Đường Hải Hội');
  assert.equal(p1.templeStays?.length, 1, 'Các dòng cộng trú trùng vai trò & thời gian sau khi gộp phải được hợp nhất');
  assert.equal(p1.templeStays?.[0].temple, 'Niệm Phật Đường Hải Hội');
  assert.match(String(p1.templeStays?.[0].notes || ''), /Giai đoạn 1.*Bổ sung/);
  assert.equal(p1.monasticEvents?.[0].temple, 'Niệm Phật Đường Hải Hội');
  assert.equal(env.getCounts().undoCount, 1);
  assert.equal(env.getCounts().saveCount, 1);
});

test('5. Quê quán: phát hiện 3 biến thể Nhỉ Sự / Hòa Trí / Khánh Hòa và gộp an toàn không gộp nhầm thôn khác', () => {
  const env = createDedupTestEnv();
  env.state.P = [
    { id: 'p1', lin: 'line-1', name: 'Vị 1', hometown: 'Thôn Nhỉ Sự, phường Hòa Trí, Khánh Hòa.' },
    { id: 'p2', lin: 'line-1', name: 'Vị 2', hometown: 'Nhỉ Sự, Hòa Trí, Khánh Hòa.' },
    { id: 'p3', lin: 'line-1', name: 'Vị 3', hometown: 'Hòa Trí, Khánh Hòa.' },
    { id: 'p4', lin: 'line-1', name: 'Vị 4', hometown: 'Thôn Tân Đức, phường Hòa Trí, Khánh Hòa.' },
  ];
  env.state.ALL = [...env.state.P];

  const groupsBefore = env.ctx.hometownDirectoryGroups(env.state.P, true) as Array<{
    label: string;
    people: PersonRecord[];
  }>;
  // Thôn Nhỉ Sự, Nhỉ Sự, Hòa Trí, and Thôn Tân Đức start as 4 separate groups
  assert.equal(groupsBefore.length, 4);

  const dedupRes = env.ctx.hometownDuplicateClusters(groupsBefore, env.state.LN[0]) as {
    clusters: Array<{
      items: Array<{ id: string; group: { label: string } }>;
      defaultTargetName: string;
    }>;
  };
  assert.equal(dedupRes.clusters.length, 1, 'Chỉ gợi ý 1 nhóm trùng (3 biến thể Nhỉ Sự + Hòa Trí), không gộp nhầm Thôn Tân Đức');
  assert.equal(dedupRes.clusters[0].items.length, 3, 'Nhóm gợi ý phải chứa đủ cả 3 cách ghi Nhỉ Sự / Hòa Trí');
  const clusterLabels = dedupRes.clusters[0].items.map((it) => it.group.label);
  assert.ok(clusterLabels.some((l) => /Thôn Nhỉ Sự/i.test(l)));
  assert.ok(clusterLabels.some((l) => /^Nhỉ Sự/i.test(l)));
  assert.ok(clusterLabels.some((l) => /^Hòa Trí/i.test(l)));
  assert.ok(!clusterLabels.some((l) => /Tân Đức/i.test(l)));

  const mockEl = makeMockClusterEl({
    kind: 'hometown',
    ids: dedupRes.clusters[0].items.map((it) => it.id),
    labels: clusterLabels,
    chosenId: dedupRes.clusters[0].items[0].id,
    nameInput: 'Thôn Nhỉ Sự, Phường Hòa Trí, Khánh Hòa',
  });
  env.ctx.mergeHometownCluster(mockEl);

  assert.equal(env.state.LN[0].hometowns.length, 1);
  assert.equal(env.state.LN[0].hometowns[0].name, 'Thôn Nhỉ Sự, Phường Hòa Trí, Khánh Hòa');
  assert.ok(
    env.state.LN[0].hometowns[0].oldAddresses.some((a) => /Hòa Trí/i.test(a)),
    'Tên rút gọn cũ phải được lưu trong oldAddresses',
  );

  const groupsAfter = env.ctx.hometownDirectoryGroups(env.state.P, true) as Array<{
    label: string;
    people: PersonRecord[];
  }>;
  assert.equal(groupsAfter.length, 2, 'Sau khi gộp chỉ còn 2 mục Quê quán: Nhỉ Sự (3 vị) và Tân Đức (1 vị)');
  const nhiSuGroup = groupsAfter.find((g) => /Nhỉ Sự/i.test(g.label));
  assert.equal(nhiSuGroup?.people.length, 3);

  // After merging Hòa Trí into Thôn Nhỉ Sự, Nhỉ Sự must NOT subsequently be suggested to merge with Thôn Tân Đức!
  const dedupAfter = env.ctx.hometownDuplicateClusters(groupsAfter, env.state.LN[0]) as {
    clusters: Array<unknown>;
  };
  assert.equal(dedupAfter.clusters.length, 0, 'Sau khi gộp Hòa Trí vào Nhỉ Sự không được gợi ý gộp nhầm với Thôn Tân Đức');
});

test('6. Vẫn giữ nguyên, Xem lại gợi ý gộp, và ẩn trong chế độ chỉ xem công khai', () => {
  const env = createDedupTestEnv();
  const places: PlaceRecord[] = [
    { id: 't1', kind: 'temple', name: 'Chùa Linh Phong, Hòa Thắng, Khánh Hòa' },
    { id: 't2', kind: 'temple', name: 'Chùa Linh Phong, Khánh Hòa' },
  ];
  env.state.LN[0].temples = places;

  const mockEl = makeMockClusterEl({
    kind: 'temple',
    ids: ['t1', 't2'],
    chosenId: 't1',
    nameInput: places[0].name,
  });
  env.ctx.keepDuplicateSeparate('temple', mockEl);
  assert.equal(env.state.LN[0].ignoredDuplicates?.length, 1);

  const afterKeep = env.ctx.facilityDuplicateClusters('temple', places, env.state.P, env.state.LN[0]) as {
    dismissedCount: number;
    clusters: Array<unknown>;
  };
  assert.equal(afterKeep.clusters.length, 0);
  assert.equal(afterKeep.dismissedCount, 1);

  const htmlBar = env.ctx.renderFacilityDedupPanel('temple', places, env.state.P) as string;
  assert.match(htmlBar, /Xem lại gợi ý gộp/);

  env.ctx.restoreDuplicateHints('temple');
  const afterRestore = env.ctx.facilityDuplicateClusters('temple', places, env.state.P, env.state.LN[0]) as {
    dismissedCount: number;
    clusters: Array<unknown>;
  };
  assert.equal(afterRestore.clusters.length, 1);
  assert.equal(afterRestore.dismissedCount, 0);

  const readOnlyEnv = createDedupTestEnv({ readOnly: true });
  readOnlyEnv.state.LN[0].temples = places;
  const readOnlyMarkup = readOnlyEnv.ctx.renderFacilityDedupPanel('temple', places, readOnlyEnv.state.P) as string;
  assert.equal(readOnlyMarkup, '', 'Chế độ chỉ xem công khai không được hiển thị bảng gợi ý chỉnh sửa/gộp');
});
