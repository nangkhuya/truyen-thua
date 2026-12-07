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
  country?: string;
  countryName?: string;
  adminPath?: Array<{ id?: string; name?: string; level?: string; key?: string }>;
}

interface LineRecord {
  id: string;
  name: string;
  temples: PlaceRecord[];
  hermitages: PlaceRecord[];
  hometowns: Array<Record<string, unknown>>;
}

function createAddrNormTestEnv(options: { readOnly?: boolean; locked?: boolean } = {}) {
  const html = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
  const match = html.match(/<script type="text\/plain" id="tt-main">([\s\S]*?)<\/script>/);
  assert.ok(match && match[1], 'Không tìm thấy #tt-main trong index.html');
  const src = match[1];

  new vm.Script(src);

  const directoryAndNavSlice = extractSlice(
    src,
    'function lineTemples(line=LN.find(x=>x.id===cur))',
    'function stripLatinDiacritics(value)',
  );
  const helpersSlice = extractSlice(
    src,
    'function stripLatinDiacritics(value)',
    'function renderHometownDirectoryView()',
  );
  const dedupAndNormSlice = extractSlice(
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
  const offlineSlice = extractSlice(
    src,
    'function offlineAdminFallbackData(code)',
    'function matchAdminRow(',
  );

  let undoCount = 0;
  let saveCount = 0;
  let invalidateCount = 0;
  let renderCount = 0;
  const toasts: Array<{ msg: string; kind?: string }> = [];

  const state: {
    P: Array<Record<string, unknown>>;
    ALL: Array<Record<string, unknown>>;
    LN: LineRecord[];
    cur: string;
    selectedTempleId: string | null;
    visualizationMode: string;
    readOnly: boolean;
    locked: boolean;
    adminCountryData: Record<string, unknown>;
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
    visualizationMode: 'temple',
    readOnly: !!options.readOnly,
    locked: !!options.locked,
    adminCountryData: {},
  };

  const sandbox: Record<string, unknown> = {
    SAMPLE_TEMPLES: [],
    adminCountries: [
      { code: 'vn', name: 'Việt Nam', en: 'Vietnam', local: 'Việt Nam', aliases: ['Vietnam', 'VN'] },
    ],
    localStorage: { getItem: () => null, setItem: () => {} },
    document: { querySelectorAll: () => [], querySelector: () => null },
    $: () => null,
    esc: (s: unknown) =>
      String(s ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;'),
    q: '',
    yearFromEntry: () => null,
    structuredDateText: (v: unknown) => String(v || ''),
    normalizedMonasticEvents: () => [],
    gen: () => 0,
    compareDiscipleTreeOrder: () => 0,
    templeStayStartSortKey: () => 99990101,
    isLineLocked: () => state.locked,
    requireLineUnlocked: () => !state.locked,
    isPublicReadOnlyMode: () => state.readOnly,
    pushUndo: () => {
      undoCount++;
    },
    invalidateIndex: () => {
      invalidateCount++;
    },
    save: () => {
      saveCount++;
    },
    ensureAdminDataForCurrentData: () => {},
    recordRecentEdit: () => {},
    renderVisualizationPanel: () => {
      renderCount++;
    },
    toast: (msg: string, kind?: string) => {
      toasts.push({ msg, kind });
    },
    legacyHometown: () => '',
    adminPathLabel: () => '',
    hometownStayLocationLabel: () => '',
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

  for (const prop of [
    'P',
    'ALL',
    'LN',
    'cur',
    'selectedTempleId',
    'visualizationMode',
    'adminCountryData',
  ] as const) {
    Object.defineProperty(sandbox, prop, {
      get: () => state[prop],
      set: (v) => {
        (state as Record<string, unknown>)[prop] = v;
      },
      enumerable: true,
    });
  }

  const ctx = vm.createContext(sandbox);
  vm.runInContext(
    [
      countrySlice,
      offlineSlice,
      adminRowsSlice,
      directoryAndNavSlice,
      helpersSlice,
      dedupAndNormSlice,
    ].join('\n'),
    ctx,
  );

  return {
    html,
    src,
    state,
    ctx: ctx as unknown as Record<string, (...args: unknown[]) => unknown>,
    getCounts: () => ({ undoCount, saveCount, invalidateCount, renderCount }),
    toasts,
  };
}

function makeMockVn3LevelCatalog() {
  return {
    meta: {
      levels: [
        { key: 'level_0', name_local: 'Tỉnh / Thành phố', name_en: 'Province' },
        { key: 'level_1', name_local: 'Quận / Huyện / Thị xã', name_en: 'District' },
        { key: 'level_2', name_local: 'Phường / Xã / Thị trấn', name_en: 'Ward' },
      ],
    },
    data: {
      level_0: [
        { id: 'kh', parent_id: null, name_local: 'Tỉnh Khánh Hòa', name_en: 'Khanh Hoa', aliases: ['KH'] },
        {
          id: 'brvt',
          parent_id: null,
          name_local: 'Tỉnh Bà Rịa - Vũng Tàu',
          name_en: 'Ba Ria - Vung Tau',
          aliases: ['BRVT'],
        },
        {
          id: 'hcm',
          parent_id: null,
          name_local: 'Thành phố Hồ Chí Minh',
          name_en: 'Ho Chi Minh City',
          aliases: ['TP. Hồ Chí Minh', 'HCM'],
        },
      ],
      level_1: [
        { id: 'nh', parent_id: 'kh', name_local: 'Thị xã Ninh Hòa', name_en: 'Ninh Hoa' },
        { id: 'nt', parent_id: 'kh', name_local: 'Thành phố Nha Trang', name_en: 'Nha Trang' },
        { id: 'pm', parent_id: 'brvt', name_local: 'Thị xã Phú Mỹ', name_en: 'Phu My' },
        { id: 'q1', parent_id: 'hcm', name_local: 'Quận 1', name_en: 'District 1' },
      ],
      level_2: [
        { id: 'ht', parent_id: 'nh', name_local: 'Phường Hòa Thắng', name_en: 'Hoa Thang' },
        { id: 'vl', parent_id: 'nt', name_local: 'Xã Vĩnh Lương', name_en: 'Vinh Luong' },
        { id: 'th', parent_id: 'pm', name_local: 'Xã Tân Hải', name_en: 'Tan Hai' },
        { id: 'bn', parent_id: 'q1', name_local: 'Phường Bến Nghé', name_en: 'Ben Nghe' },
      ],
    },
  };
}

test('1. HTML, CSS, modal #addrNormm và nút Chuẩn hóa địa chỉ trong renderTempleNav được tích hợp đầy đủ', () => {
  const env = createAddrNormTestEnv();
  assert.ok(!env.src.includes('</script'), 'Không được có thẻ đóng script trần trong #tt-main');
  assert.ok(env.html.includes('id="addrNormm"'), 'Phải có modal #addrNormm');
  assert.ok(env.html.includes('#addrNormm.open{display:flex}') || env.html.includes('#integritym.open,#addrNormm.open{display:flex}'));
  assert.ok(env.html.includes('.temple-norm-button'));
  assert.ok(env.html.includes("['addrNormm',()=>closeAddressNormalizeModal()]"));

  const templeNav = env.ctx.renderTempleNav('temple', null) as string;
  assert.match(templeNav, /data-a="openAddressNormalize"/);
  assert.match(templeNav, /Chuẩn hóa địa chỉ/);

  const hermitageNav = env.ctx.renderTempleNav('hermitage', null) as string;
  assert.match(hermitageNav, /data-a="openAddressNormalize"/);

  const hometownNav = env.ctx.renderTempleNav('hometown', null) as string;
  assert.doesNotMatch(hometownNav, /data-a="openAddressNormalize"/);

  const historyNav = env.ctx.renderTempleNav('temple-history', null) as string;
  assert.doesNotMatch(historyNav, /data-a="openAddressNormalize"/);

  const readOnlyEnv = createAddrNormTestEnv({ readOnly: true });
  assert.doesNotMatch(readOnlyEnv.ctx.renderTempleNav('temple', null) as string, /data-a="openAddressNormalize"/);
});

test('2. Chuẩn hóa địa chỉ theo danh mục 3 cấp (Tỉnh, Huyện, Xã) kèm tự suy luận Huyện và viết tắt', () => {
  const env = createAddrNormTestEnv();
  env.state.adminCountryData = { vn: makeMockVn3LevelCatalog() };

  const reversed = env.ctx.standardizeFacilityAddress({
    id: 't1',
    name: 'Chùa Tân Hải',
    address: 'Xã Tân Hải, Thị xã Phú Mỹ, Tỉnh Bà Rịa - Vũng Tàu',
  }) as { changed: boolean; after: string; catalogMatched: boolean; adminPath: Array<{ name: string }> };
  assert.equal(reversed.changed, true);
  assert.equal(reversed.catalogMatched, true);
  assert.equal(reversed.after, 'Tỉnh Bà Rịa - Vũng Tàu, Thị xã Phú Mỹ, Xã Tân Hải');
  assert.equal(reversed.adminPath.length, 3);

  const unprefixed = env.ctx.standardizeFacilityAddress({
    id: 't2',
    name: 'Tịnh thất Phước Hải',
    address: 'Tân Hải, Phú Mỹ, BRVT',
  }) as { changed: boolean; after: string };
  assert.equal(unprefixed.changed, true);
  assert.equal(unprefixed.after, 'Tỉnh Bà Rịa - Vũng Tàu, Thị xã Phú Mỹ, Xã Tân Hải');

  const shortPrefixes = env.ctx.standardizeFacilityAddress({
    id: 't3',
    name: 'Chùa Hòa Thắng',
    address: 'P. Hòa Thắng, TX. Ninh Hòa, KH',
  }) as { changed: boolean; after: string };
  assert.equal(shortPrefixes.changed, true);
  assert.equal(shortPrefixes.after, 'Tỉnh Khánh Hòa, Thị xã Ninh Hòa, Phường Hòa Thắng');

  const missingDistrict = env.ctx.standardizeFacilityAddress({
    id: 't4',
    name: 'Chùa Linh Phong',
    address: 'TDP Tiên Du, phường Hòa Thắng, tỉnh Khánh Hòa.',
  }) as { changed: boolean; after: string };
  assert.equal(missingDistrict.changed, true);
  assert.equal(
    missingDistrict.after,
    'Tỉnh Khánh Hòa, Thị xã Ninh Hòa, Phường Hòa Thắng, TDP Tiên Du',
  );

  const alreadyStd = env.ctx.standardizeFacilityAddress({
    id: 't5',
    name: 'Chùa Chuẩn',
    address: 'Tỉnh Khánh Hòa, Thị xã Ninh Hòa, Phường Hòa Thắng',
  }) as { changed: boolean; after: string };
  assert.equal(alreadyStd.changed, false);
});

test('3. Hỗ trợ danh mục 2 cấp (Tỉnh, Xã/Phường) và danh mục ngoại tuyến khi không có JSON đầy đủ', () => {
  const twoLevelEnv = createAddrNormTestEnv();
  twoLevelEnv.state.adminCountryData = {
    vn: {
      meta: {
        levels: [
          { key: 'level_0', name_local: 'Tỉnh / Thành phố', name_en: 'Province' },
          { key: 'level_1', name_local: 'Phường / Xã', name_en: 'Ward' },
        ],
      },
      data: {
        level_0: [{ id: 'kh', parent_id: null, name_local: 'Tỉnh Khánh Hòa', name_en: 'Khanh Hoa' }],
        level_1: [{ id: 'ht', parent_id: 'kh', name_local: 'Phường Hòa Thắng', name_en: 'Hoa Thang' }],
      },
    },
  };
  const twoLevelRes = twoLevelEnv.ctx.standardizeFacilityAddress({
    id: 't-2lv',
    name: 'Chùa A',
    address: 'Phường Hòa Thắng, Tỉnh Khánh Hòa',
  }) as { changed: boolean; after: string };
  assert.equal(twoLevelRes.changed, true);
  assert.equal(twoLevelRes.after, 'Tỉnh Khánh Hòa, Phường Hòa Thắng');

  const offlineEnv = createAddrNormTestEnv();
  const off1 = offlineEnv.ctx.standardizeFacilityAddress({
    id: 't-off1',
    name: 'Chùa Tiên Du',
    address: 'Tiên Du, Hòa Thắng, Khánh Hòa.',
  }) as { changed: boolean; after: string; hasFullCatalog: boolean };
  assert.equal(off1.hasFullCatalog, false);
  assert.equal(off1.changed, true);
  assert.equal(off1.after, 'Tỉnh Khánh Hòa, Hòa Thắng, Tiên Du');

  const off2 = offlineEnv.ctx.standardizeFacilityAddress({
    id: 't-off2',
    name: 'Tịnh thất B',
    address: 'Q. 1, TP.HCM',
  }) as { changed: boolean; after: string };
  assert.equal(off2.changed, true);
  assert.equal(off2.after, 'Thành phố Hồ Chí Minh, Quận 1');

  const offAlreadyFull = offlineEnv.ctx.standardizeFacilityAddress({
    id: 't-off3',
    name: 'Chùa C',
    address: 'Thành phố Hồ Chí Minh, Quận 1, Phường Bến Nghé',
  }) as { changed: boolean; after: string };
  assert.equal(offAlreadyFull.changed, false);
});

test('4. Lập kế hoạch và áp dụng chuẩn hóa hàng loạt cho cả Chùa & Tịnh thất (kèm tách từ tên, sửa tay, undo & giữ đúng nhóm Tỉnh)', () => {
  const env = createAddrNormTestEnv();
  env.state.adminCountryData = { vn: makeMockVn3LevelCatalog() };
  env.state.LN[0].temples = [
    { id: 'tpl1', kind: 'temple', name: 'Chùa Linh Phong, Hòa Thắng, Khánh Hòa.' },
    { id: 'tpl2', kind: 'temple', name: 'Chùa Đã Chuẩn', address: 'Tỉnh Khánh Hòa, Thị xã Ninh Hòa, Phường Hòa Thắng' },
  ];
  env.state.LN[0].hermitages = [
    { id: 'her1', kind: 'hermitage', name: 'Tịnh thất An Lạc', address: 'Phường Bến Nghé, Quận 1, TP.HCM' },
    { id: 'her2', kind: 'hermitage', name: 'NPĐ Từ Tâm', address: 'Xã Vĩnh Lương, TP. Nha Trang, Khánh Hòa' },
  ];

  const plan = env.ctx.planFacilityAddressNormalization(env.state.LN[0]) as {
    totalPlaces: number;
    hasFullCatalog: boolean;
    items: Array<{ id: string; kind: string; after: string; usedEmbedded: boolean }>;
  };
  assert.equal(plan.totalPlaces, 4);
  assert.equal(plan.hasFullCatalog, true);
  assert.equal(plan.items.length, 3, 'Chỉ liệt kê 3 cơ sở cần chuẩn hóa, bỏ qua mục đã chuẩn');

  const embeddedItem = plan.items.find((x) => x.id === 'tpl1');
  assert.ok(embeddedItem);
  assert.equal(embeddedItem.usedEmbedded, true);
  assert.equal(embeddedItem.after, 'Tỉnh Khánh Hòa, Thị xã Ninh Hòa, Phường Hòa Thắng');

  env.ctx.renderAddressNormalizeModal(plan);
  const selected = new Set(['tpl1', 'her1']);
  const customAfter = {
    tpl1: 'Tỉnh Khánh Hòa, Thị xã Ninh Hòa, Phường Hòa Thắng, TDP Tiên Du',
    her1: 'Thành phố Hồ Chí Minh, Quận 1, Phường Bến Nghé',
  };

  const updated = env.ctx.applyFacilityAddressNormalization(env.state.LN[0], selected, customAfter);
  assert.equal(updated, 2);
  assert.equal(env.state.LN[0].temples[0].address, 'Tỉnh Khánh Hòa, Thị xã Ninh Hòa, Phường Hòa Thắng, TDP Tiên Du');
  assert.equal(env.state.LN[0].temples[0].name, 'Chùa Linh Phong, Hòa Thắng, Khánh Hòa.', 'Không tự sửa tên cơ sở');
  assert.equal(env.state.LN[0].hermitages[0].address, 'Thành phố Hồ Chí Minh, Quận 1, Phường Bến Nghé');
  assert.equal(env.state.LN[0].hermitages[1].address, 'Xã Vĩnh Lương, TP. Nha Trang, Khánh Hòa', 'Mục không chọn phải giữ nguyên');
  assert.equal(env.getCounts().undoCount, 1);
  assert.equal(env.getCounts().saveCount, 1);
  assert.equal(env.getCounts().invalidateCount, 1);

  const provKh = env.ctx.directoryProvinceInfo(
    env.state.LN[0].temples[0].address,
    env.state.LN[0].temples[0].adminPath,
    'vn',
  ) as { name: string };
  assert.equal(provKh.name, 'Khánh Hòa');

  const provHcm = env.ctx.directoryProvinceInfo(
    env.state.LN[0].hermitages[0].address,
    env.state.LN[0].hermitages[0].adminPath,
    'vn',
  ) as { name: string };
  assert.equal(provHcm.name, 'TP. Hồ Chí Minh');
});
