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

function createAddrNormTestEnv(options: { readOnly?: boolean; locked?: boolean; withModalDom?: boolean } = {}) {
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

  const makeModalEl = () => ({
    innerHTML: '',
    textContent: '',
    value: '',
    disabled: false,
    classList: {
      classes: new Set<string>(),
      add(c: string) {
        this.classes.add(c);
      },
      remove(c: string) {
        this.classes.delete(c);
      },
      contains(c: string) {
        return this.classes.has(c);
      },
    },
  });
  const modalEls: Record<string, ReturnType<typeof makeModalEl>> | null = options.withModalDom
    ? {
        '#addrNormm': makeModalEl(),
        '#addrNormList': makeModalEl(),
        '#addrNormSummary': makeModalEl(),
        '#addrNormCatalogStatus': makeModalEl(),
        '#addrNormProvinceFilter': makeModalEl(),
        '#addrNormSelectedCount': makeModalEl(),
        '#addrNormApplyBtn': makeModalEl(),
      }
    : null;

  const sandbox: Record<string, unknown> = {
    SAMPLE_TEMPLES: [],
    adminCountries: [
      { code: 'vn', name: 'Việt Nam', en: 'Vietnam', local: 'Việt Nam', aliases: ['Vietnam', 'VN'] },
      { code: 'us', name: 'Hoa Kỳ', en: 'United States', local: 'United States', aliases: ['USA', 'US', 'America', 'Mỹ'] },
      { code: 'jp', name: 'Nhật Bản', en: 'Japan', local: '日本', aliases: ['Japan', 'JP'] },
      { code: 'tw', name: 'Đài Loan', en: 'Taiwan', local: '臺灣', aliases: ['Taiwan', 'TW'] },
      { code: 'fr', name: 'Pháp', en: 'France', local: 'France', aliases: ['France', 'FR'] },
      { code: 'th', name: 'Thái Lan', en: 'Thailand', local: 'ประเทศไทย', aliases: ['Thailand', 'TH'] },
    ],
    localStorage: { getItem: () => null, setItem: () => {} },
    document: { querySelectorAll: () => [], querySelector: () => null },
    modalEls,
    $: (sel: string) => (modalEls ? modalEls[sel] || null : null),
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

function makeMockVnPostMerger2LevelCatalog() {
  return {
    meta: {
      levels: [
        { key: 'province', name_local: 'Tỉnh / Thành phố', name_en: 'Province' },
        { key: 'ward', name_local: 'Phường / Xã / Đặc khu', name_en: 'Ward' },
      ],
    },
    data: {
      province: [
        { id: 'kh', parent_id: null, name_local: 'Tỉnh Khánh Hòa', name_en: 'Khanh Hoa', aliases: ['KH'] },
        {
          id: 'hcm',
          parent_id: null,
          name_local: 'Thành phố Hồ Chí Minh',
          name_en: 'Ho Chi Minh City',
          aliases: ['TP. Hồ Chí Minh', 'HCM'],
        },
        { id: 'dn', parent_id: null, name_local: 'Thành phố Đà Nẵng', name_en: 'Da Nang' },
        { id: 'hue', parent_id: null, name_local: 'Thành phố Huế', name_en: 'Hue' },
        { id: 'ag', parent_id: null, name_local: 'Tỉnh An Giang', name_en: 'An Giang' },
      ],
      ward: [
        { id: 'ht', parent_id: 'kh', name_local: 'Phường Hòa Thắng', name_en: 'Hoa Thang' },
        { id: 'vl', parent_id: 'kh', name_local: 'Phường Bắc Nha Trang', name_en: 'Bac Nha Trang' },
        { id: 'pr', parent_id: 'kh', name_local: 'Phường Phan Rang', name_en: 'Phan Rang' },
        { id: 'th', parent_id: 'hcm', name_local: 'Phường Tân Hải', name_en: 'Tan Hai' },
        { id: 'bn', parent_id: 'hcm', name_local: 'Phường Sài Gòn', name_en: 'Sai Gon' },
        { id: 'tdm', parent_id: 'hcm', name_local: 'Phường Thủ Dầu Một', name_en: 'Thu Dau Mot' },
        { id: 'pq', parent_id: 'ag', name_local: 'Đặc khu Phú Quốc', name_en: 'Phu Quoc' },
        { id: 'ha', parent_id: 'dn', name_local: 'Phường Hội An', name_en: 'Hoi An' },
        { id: 'thua', parent_id: 'hue', name_local: 'Phường Thuận Hóa', name_en: 'Thuan Hoa' },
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
  assert.ok(env.html.includes('sau sáp nhập'));

  const templeNav = env.ctx.renderTempleNav('temple', null) as string;
  assert.match(templeNav, /data-a="openAddressNormalize"/);
  assert.match(templeNav, /Chuẩn hóa địa chỉ/);
  assert.match(templeNav, /quy chuẩn từng quốc gia/);

  const hermitageNav = env.ctx.renderTempleNav('hermitage', null) as string;
  assert.match(hermitageNav, /data-a="openAddressNormalize"/);

  const hometownNav = env.ctx.renderTempleNav('hometown', null) as string;
  assert.doesNotMatch(hometownNav, /data-a="openAddressNormalize"/);

  const historyNav = env.ctx.renderTempleNav('temple-history', null) as string;
  assert.doesNotMatch(historyNav, /data-a="openAddressNormalize"/);

  const readOnlyEnv = createAddrNormTestEnv({ readOnly: true });
  assert.doesNotMatch(readOnlyEnv.ctx.renderTempleNav('temple', null) as string, /data-a="openAddressNormalize"/);
});

test('2. Việt Nam sau sáp nhập (2 cấp địa phương → lớn hơn, ánh xạ tỉnh cũ → tỉnh mới, bỏ cấp huyện cũ)', () => {
  const env = createAddrNormTestEnv();
  env.state.adminCountryData = { vn: makeMockVnPostMerger2LevelCatalog() };

  const mergedFromBrvt = env.ctx.standardizeFacilityAddress({
    id: 't1',
    name: 'Chùa Tân Hải',
    address: 'Phường Tân Hải, Thị xã Phú Mỹ, Tỉnh Bà Rịa - Vũng Tàu',
  }) as { changed: boolean; after: string; catalogMatched: boolean; migrationNote: string; adminPath: Array<{ name: string }> };
  assert.equal(mergedFromBrvt.changed, true);
  assert.equal(mergedFromBrvt.catalogMatched, true);
  assert.equal(mergedFromBrvt.after, 'Phường Tân Hải, Thành phố Hồ Chí Minh');
  assert.equal(mergedFromBrvt.adminPath.length, 2);
  assert.match(mergedFromBrvt.migrationNote, /Sáp nhập: Tỉnh Bà Rịa - Vũng Tàu → Thành phố Hồ Chí Minh/);
  assert.match(mergedFromBrvt.migrationNote, /Bỏ cấp huyện cũ: Thị xã Phú Mỹ/);

  const mergedNinhThuan = env.ctx.standardizeFacilityAddress({
    id: 't2',
    name: 'Chùa Phan Rang',
    address: 'Phan Rang, Ninh Thuận',
  }) as { changed: boolean; after: string; migrationNote: string };
  assert.equal(mergedNinhThuan.changed, true);
  assert.equal(mergedNinhThuan.after, 'Phường Phan Rang, Tỉnh Khánh Hòa');
  assert.match(mergedNinhThuan.migrationNote, /Ninh Thuận → Tỉnh Khánh Hòa/);

  const reversedLargeToSmall = env.ctx.standardizeFacilityAddress({
    id: 't3',
    name: 'Chùa Linh Phong',
    address: 'Tỉnh Khánh Hòa, Thị xã Ninh Hòa, Phường Hòa Thắng, TDP Tiên Du',
  }) as { changed: boolean; after: string; migrationNote: string };
  assert.equal(reversedLargeToSmall.changed, true);
  assert.equal(reversedLargeToSmall.after, 'TDP Tiên Du, Phường Hòa Thắng, Tỉnh Khánh Hòa');
  assert.match(reversedLargeToSmall.migrationNote, /Bỏ cấp huyện cũ: Thị xã Ninh Hòa/);

  const specialZone = env.ctx.standardizeFacilityAddress({
    id: 't4',
    name: 'Chùa Phú Quốc',
    address: 'ĐK Phú Quốc, Kiên Giang',
  }) as { changed: boolean; after: string; migrationNote: string };
  assert.equal(specialZone.changed, true);
  assert.equal(specialZone.after, 'Đặc khu Phú Quốc, Tỉnh An Giang');
  assert.match(specialZone.migrationNote, /Kiên Giang → Tỉnh An Giang/);

  const hueMerger = env.ctx.standardizeFacilityAddress({
    id: 't5',
    name: 'Chùa Thuận Hóa',
    address: 'P. Thuận Hóa, TP. Huế, Thừa Thiên Huế',
  }) as { changed: boolean; after: string };
  assert.equal(hueMerger.changed, true);
  assert.equal(hueMerger.after, 'Phường Thuận Hóa, Thành phố Huế');

  const alreadyStd = env.ctx.standardizeFacilityAddress({
    id: 't6',
    name: 'Chùa Chuẩn',
    address: 'TDP Tiên Du, Phường Hòa Thắng, Tỉnh Khánh Hòa',
  }) as { changed: boolean; after: string };
  assert.equal(alreadyStd.changed, false);
});

test('3. Hỗ trợ ngoại tuyến Việt Nam và cơ chế quy chuẩn riêng theo từng quốc gia (Mỹ, Nhật, Đài Loan, Pháp, Thái)', () => {
  const offlineEnv = createAddrNormTestEnv();

  const offLocalToLarge = offlineEnv.ctx.standardizeFacilityAddress({
    id: 't-off1',
    name: 'Chùa Tiên Du',
    address: 'Tiên Du, Hòa Thắng, Khánh Hòa.',
  }) as { changed: boolean; after: string; hasFullCatalog: boolean };
  assert.equal(offLocalToLarge.hasFullCatalog, false);
  assert.equal(offLocalToLarge.changed, true);
  assert.equal(offLocalToLarge.after, 'Tiên Du, Hòa Thắng, Tỉnh Khánh Hòa');

  const offDistrictOnly = offlineEnv.ctx.standardizeFacilityAddress({
    id: 't-off2',
    name: 'Tịnh thất Q1',
    address: 'Q. 1, TP.HCM',
  }) as { changed: boolean; after: string };
  assert.equal(offDistrictOnly.changed, true);
  assert.equal(offDistrictOnly.after, 'Quận 1, Thành phố Hồ Chí Minh');

  const offWithWardDropsDistrict = offlineEnv.ctx.standardizeFacilityAddress({
    id: 't-off3',
    name: 'Chùa Bến Nghé',
    address: 'Thành phố Hồ Chí Minh, Quận 1, Phường Bến Nghé',
  }) as { changed: boolean; after: string; migrationNote: string };
  assert.equal(offWithWardDropsDistrict.changed, true);
  assert.equal(offWithWardDropsDistrict.after, 'Phường Bến Nghé, Thành phố Hồ Chí Minh');
  assert.match(offWithWardDropsDistrict.migrationNote, /Bỏ cấp huyện cũ: Quận 1/);

  const usZip = offlineEnv.ctx.standardizeFacilityAddress({
    id: 't-us1',
    name: 'Chùa Bảo Quang',
    country: 'us',
    address: '123 Bolsa Ave, Westminster, CA 92683, USA',
  }) as { changed: boolean; after: string; countryCode: string };
  assert.equal(usZip.countryCode, 'us');
  assert.equal(usZip.changed, true);
  assert.equal(usZip.after, '123 Bolsa Ave, Westminster, California 92683, Hoa Kỳ');

  const usReversed = offlineEnv.ctx.standardizeFacilityAddress({
    id: 't-us2',
    name: 'Chùa Điều Ngự',
    country: 'us',
    address: 'California, Orange County, Westminster, 14452 Chestnut St',
  }) as { changed: boolean; after: string };
  assert.equal(usReversed.changed, true);
  assert.equal(usReversed.after, '14452 Chestnut St, Westminster, Orange County, California');

  const jpSmallToLarge = offlineEnv.ctx.standardizeFacilityAddress({
    id: 't-jp1',
    name: 'Chùa Tokyo',
    country: 'jp',
    address: '代々木, 渋谷区, 東京都',
  }) as { changed: boolean; after: string; countryCode: string };
  assert.equal(jpSmallToLarge.countryCode, 'jp');
  assert.equal(jpSmallToLarge.changed, true);
  assert.equal(jpSmallToLarge.after, '東京都, 渋谷区, 代々木');

  const twSmallToLarge = offlineEnv.ctx.standardizeFacilityAddress({
    id: 't-tw1',
    name: 'Tịnh xá Đài Bắc',
    country: 'tw',
    address: '大安區, 臺北市',
  }) as { changed: boolean; after: string; countryCode: string };
  assert.equal(twSmallToLarge.countryCode, 'tw');
  assert.equal(twSmallToLarge.changed, true);
  assert.equal(twSmallToLarge.after, '臺北市, 大安區');

  const frReversed = offlineEnv.ctx.standardizeFacilityAddress({
    id: 't-fr1',
    name: 'Chùa Paris',
    country: 'fr',
    address: 'Île-de-France, Paris, 12 rue de la paix',
  }) as { changed: boolean; after: string; countryCode: string };
  assert.equal(frReversed.countryCode, 'fr');
  assert.equal(frReversed.changed, true);
  assert.equal(frReversed.after, '12 Rue de la Paix, Paris, Île-de-France');

  const thReversed = offlineEnv.ctx.standardizeFacilityAddress({
    id: 't-th1',
    name: 'Wat Phra Singh',
    country: 'th',
    address: 'Chiang Mai, Mueang Chiang Mai District, Phra Sing',
  }) as { changed: boolean; after: string; countryCode: string };
  assert.equal(thReversed.countryCode, 'th');
  assert.equal(thReversed.changed, true);
  assert.equal(thReversed.after, 'Phra Sing, Mueang Chiang Mai District, เชียงใหม่');
});

test('4. Lập kế hoạch và áp dụng chuẩn hóa hàng loạt (tách từ tên, sáp nhập tỉnh, undo & nhóm đúng Tỉnh/TP mới)', () => {
  const env = createAddrNormTestEnv();
  env.state.adminCountryData = { vn: makeMockVnPostMerger2LevelCatalog() };
  env.state.LN[0].temples = [
    { id: 'tpl1', kind: 'temple', name: 'Chùa Linh Phong, Hòa Thắng, Khánh Hòa.' },
    { id: 'tpl2', kind: 'temple', name: 'Chùa Đã Chuẩn', address: 'Phường Hòa Thắng, Tỉnh Khánh Hòa' },
  ];
  env.state.LN[0].hermitages = [
    { id: 'her1', kind: 'hermitage', name: 'Tịnh thất An Lạc', address: 'Phường Tân Hải, Thị xã Phú Mỹ, Bà Rịa - Vũng Tàu' },
    { id: 'her2', kind: 'hermitage', name: 'NPĐ Hoa Kỳ', country: 'us', address: 'California, Westminster, 123 Bolsa Ave' },
  ];

  const plan = env.ctx.planFacilityAddressNormalization(env.state.LN[0]) as {
    totalPlaces: number;
    hasFullCatalog: boolean;
    items: Array<{ id: string; kind: string; after: string; usedEmbedded: boolean; countryCode: string; migrationNote: string }>;
  };
  assert.equal(plan.totalPlaces, 4);
  assert.equal(plan.hasFullCatalog, true);
  assert.equal(plan.items.length, 3, 'Chỉ liệt kê 3 cơ sở cần chuẩn hóa, bỏ qua mục đã chuẩn');

  const embeddedItem = plan.items.find((x) => x.id === 'tpl1');
  assert.ok(embeddedItem);
  assert.equal(embeddedItem.usedEmbedded, true);
  assert.equal(embeddedItem.after, 'Phường Hòa Thắng, Tỉnh Khánh Hòa');

  const mergedItem = plan.items.find((x) => x.id === 'her1');
  assert.ok(mergedItem);
  assert.equal(mergedItem.after, 'Phường Tân Hải, Thành phố Hồ Chí Minh');
  assert.match(mergedItem.migrationNote, /Sáp nhập/);

  const usItem = plan.items.find((x) => x.id === 'her2');
  assert.ok(usItem);
  assert.equal(usItem.countryCode, 'us');
  assert.equal(usItem.after, '123 Bolsa Ave, Westminster, California');

  env.ctx.renderAddressNormalizeModal(plan);
  const selected = new Set(['tpl1', 'her1']);
  const customAfter = {
    tpl1: 'TDP Tiên Du, Phường Hòa Thắng, Tỉnh Khánh Hòa',
    her1: 'Phường Tân Hải, Thành phố Hồ Chí Minh',
  };

  const updated = env.ctx.applyFacilityAddressNormalization(env.state.LN[0], selected, customAfter);
  assert.equal(updated, 2);
  assert.equal(env.state.LN[0].temples[0].address, 'TDP Tiên Du, Phường Hòa Thắng, Tỉnh Khánh Hòa');
  assert.equal(env.state.LN[0].temples[0].name, 'Chùa Linh Phong, Hòa Thắng, Khánh Hòa.', 'Không tự sửa tên cơ sở');
  assert.equal(env.state.LN[0].hermitages[0].address, 'Phường Tân Hải, Thành phố Hồ Chí Minh');
  assert.equal(env.state.LN[0].hermitages[1].address, 'California, Westminster, 123 Bolsa Ave', 'Mục không chọn phải giữ nguyên');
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

test('5. Bộ lọc theo tỉnh/thành phố bên trong #addrNormm .integrity-toolbar hoạt động chính xác', () => {
  const env = createAddrNormTestEnv({ withModalDom: true });
  env.state.adminCountryData = { vn: makeMockVnPostMerger2LevelCatalog() };
  assert.match(env.html, /<div id="addrNormm"[\s\S]*<div class="integrity-toolbar">[\s\S]*id="addrNormProvinceFilter"[\s\S]*<\/div><ul id="addrNormList"/);

  env.state.LN[0].temples = [
    { id: 't-kh1', kind: 'temple', name: 'Chùa Linh Phong', address: 'TDP Tiên Du, Phường Hòa Thắng, Thị xã Ninh Hòa, Khánh Hòa' },
    { id: 't-kh2', kind: 'temple', name: 'Chùa Bắc Nha Trang', address: 'Phường Bắc Nha Trang, TP. Nha Trang, Khánh Hòa' },
  ];
  env.state.LN[0].hermitages = [
    { id: 'h-hcm1', kind: 'hermitage', name: 'Tịnh thất Tân Hải', address: 'Phường Tân Hải, Thị xã Phú Mỹ, Bà Rịa - Vũng Tàu' },
    { id: 'h-us1', kind: 'hermitage', name: 'NPĐ California', country: 'us', address: 'California, Westminster, 123 Bolsa Ave' },
  ];

  const plan = env.ctx.planFacilityAddressNormalization(env.state.LN[0]) as {
    items: Array<{ id: string; provinceKey: string; provinceLabel: string }>;
  };
  assert.equal(plan.items.length, 4);
  env.ctx.renderAddressNormalizeModal(plan);

  const modalEls = (env.ctx as unknown as { modalEls: Record<string, { innerHTML: string; textContent: string; value: string }> }).modalEls;
  assert.match(modalEls['#addrNormProvinceFilter'].innerHTML, /Tất cả tỉnh\/thành \(4\)/);
  assert.match(modalEls['#addrNormProvinceFilter'].innerHTML, /Khánh Hòa \(2\)/);
  assert.match(modalEls['#addrNormProvinceFilter'].innerHTML, /TP\. Hồ Chí Minh \(1\)/);
  assert.match(modalEls['#addrNormProvinceFilter'].innerHTML, /California \(Hoa Kỳ\) \(1\)/);
  assert.ok(modalEls['#addrNormm'] && (modalEls['#addrNormm'] as unknown as { classList: { contains: (c: string) => boolean } }).classList.contains('open'));

  const khItem = plan.items.find((x) => x.id === 't-kh1');
  assert.ok(khItem);
  env.ctx.setAddressNormalizeProvinceFilter(khItem.provinceKey);
  assert.match(modalEls['#addrNormSummary'].textContent, /Đang lọc 2\/4 cơ sở cần chuẩn hóa thuộc Khánh Hòa/);
  assert.match(modalEls['#addrNormSelectedCount'].textContent, /Đã chọn 4 mục \(2\/2 đang lọc\)/);
  assert.match(modalEls['#addrNormList'].innerHTML, /Chùa Linh Phong/);
  assert.doesNotMatch(modalEls['#addrNormList'].innerHTML, /Tịnh thất Tân Hải/);

  const visibleFiltered = env.ctx.getFilteredAddressNormalizeItems() as Array<{ id: string }>;
  assert.deepEqual(
    Array.from(visibleFiltered, (x) => x.id),
    ['t-kh1', 't-kh2'],
  );

  env.ctx.setAddressNormalizeProvinceFilter('');
  assert.match(modalEls['#addrNormSummary'].textContent, /Tìm thấy 4\/4 cơ sở/);
  assert.equal(modalEls['#addrNormSelectedCount'].textContent, 'Đã chọn 4 mục');
  assert.match(modalEls['#addrNormList'].innerHTML, /Tịnh thất Tân Hải/);
});
