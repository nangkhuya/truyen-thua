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

function loadScriptSource(): { html: string; src: string } {
  const html = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
  const match = html.match(/<script type="text\/plain" id="tt-main">([\s\S]*?)<\/script>/);
  assert.ok(match && match[1], 'Không tìm thấy #tt-main trong index.html');
  return { html, src: match[1] };
}

function createMemoryStorage() {
  const store = new Map<string, string>();
  return {
    getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
    setItem: (k: string, v: string) => {
      store.set(k, String(v));
    },
    removeItem: (k: string) => {
      store.delete(k);
    },
    clear: () => store.clear(),
  };
}

function runTests(): void {
  const { html, src } = loadScriptSource();
  let passed = 0;
  const test = (name: string, fn: () => void) => {
    fn();
    console.log(`PASS: ${name}`);
    passed += 1;
  };

  test('1. Script #tt-main biên dịch không lỗi cú pháp và có Hoàn tục trong MONASTIC_EVENT_TYPES', () => {
    assert.doesNotThrow(() => new Function(src), '#tt-main phải biên dịch JS sạch');
    const typesSlice = extractSlice(src, 'const MONASTIC_EVENT_TYPES=', '\nconst DATE_CALENDARS=');
    const ctx = vm.createContext({});
    vm.runInContext(`${typesSlice}\nthis.MONASTIC_EVENT_TYPES = MONASTIC_EVENT_TYPES;`, ctx);
    const types = ctx.MONASTIC_EVENT_TYPES as string[];
    assert.ok(types.includes('Xuất gia'));
    assert.ok(types.includes('Hoàn tục'));
    assert.match(html, /<option value="event:Hoàn tục">Hoàn tục<\/option>/);
  });

  test('2. Tự thêm loại sự kiện đời tu lưu vào localStorage, lọc trùng, đồng bộ từ hồ sơ và xuất hiện ở lần sau', () => {
    const rowSlice = extractSlice(src, 'function monasticSourceOptions(', '\nfunction readDateDetails(');
    const syncSlice = extractSlice(src, 'function syncEventExtras(', '\nconst F1=');
    const normEventsSlice = extractSlice(src, 'function normalizedMonasticEvents(', '\nfunction monasticEventLabel(');

    const storage = createMemoryStorage();
    const fakeInputs: Record<string, any> = {};
    const fakeDoc = {
      getElementById: (id: string) => fakeInputs[id] || null,
      querySelectorAll: (sel: string) => {
        if (sel === '[data-event-row]' || sel === '#monasticEventList [data-event-row]') {
          return fakeInputs._rows || [];
        }
        return [];
      },
    };

    const ctx = vm.createContext({
      MONASTIC_EVENT_TYPES: ['Xuất gia', 'Thọ Sa di', 'Thọ cụ túc', 'Tấn phong', 'An cư', 'Trụ trì', 'Hoàn tục'],
      DATE_CALENDARS: [['unknown', 'Không rõ']],
      DATE_CERTAINTIES: [['unknown', 'Không rõ']],
      localStorage: storage,
      document: fakeDoc,
      lineSources: () => [],
      esc: (v: unknown) =>
        String(v ?? '')
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;'),
      toast: () => {},
      markPnFormDirty: () => {},
      evaluateFormLogicWarnings: () => {},
    });

    vm.runInContext(
      `
      ${normEventsSlice}
      ${rowSlice}
      ${syncSlice}
      this.api = {
        parseXuatGiaEventType,
        isHoanTucEventType,
        normalizeCustomMonasticType,
        loadCustomMonasticEventTypes,
        saveCustomMonasticEventTypes,
        addCustomMonasticEventType,
        removeCustomMonasticEventType,
        syncCustomMonasticEventTypesFromPeople,
        isCustomMonasticEventType,
        monasticTypeSelectOptionsHtml,
        monasticCustomTypeChipsHtml,
        commitMonasticCustomType,
        monasticEventRow,
        monasticEventEditor,
        readMonasticEventForm,
        syncEventExtras,
        MONASTIC_ORD_NTH_VALUE,
        MONASTIC_CUSTOM_ADD_VALUE,
      };
      `,
      ctx,
    );

    const api = ctx.api as any;

    assert.equal(api.normalizeCustomMonasticType('  Nhập   thất  '), 'Nhập thất');
    assert.equal(api.normalizeCustomMonasticType('Hoàn tục'), '');
    assert.equal(api.normalizeCustomMonasticType('Xuất gia (lần 2)'), '');
    assert.equal(api.normalizeCustomMonasticType('__custom_add'), '');

    assert.equal(api.addCustomMonasticEventType('Nhập thất'), 'Nhập thất');
    assert.equal(api.addCustomMonasticEventType('nhập   thất'), 'Nhập thất');
    assert.equal(api.addCustomMonasticEventType('Hành hương Ấn Độ'), 'Hành hương Ấn Độ');
    assert.deepEqual(Array.from(api.loadCustomMonasticEventTypes()), ['Nhập thất', 'Hành hương Ấn Độ']);

    const optsHtml = api.monasticTypeSelectOptionsHtml('Nhập thất');
    assert.match(optsHtml, /value="Hoàn tục"/);
    assert.match(optsHtml, /value="__xuat_gia_nth"[^>]*>Xuất gia \(lần …\)/);
    assert.match(optsHtml, /<optgroup label="Loại tự thêm đã lưu">/);
    assert.match(optsHtml, /<option value="Nhập thất" selected>Nhập thất<\/option>/);
    assert.match(optsHtml, /<option value="__custom_add"[^>]*>＋ Tự thêm loại sự kiện khác…<\/option>/);

    // Đồng bộ loại tự thêm từ dữ liệu hồ sơ người dùng khác / file nhập về
    storage.clear();
    api.syncCustomMonasticEventTypesFromPeople([
      {
        monasticEvents: [
          { type: 'Hoàn tục', from: '2005' },
          { type: 'Xuất gia (lần 2)', from: '2010' },
          { type: 'Du học Phật học', from: '2015' },
        ],
      },
    ]);
    assert.deepEqual(Array.from(api.loadCustomMonasticEventTypes()), ['Du học Phật học']);

    // Mô phỏng commitMonasticCustomType trên 1 dòng form
    const makeRow = (initialType: string, extra: Record<string, any> = {}) => {
      const fields: Record<string, any> = {
        '[data-event-field="type"]': { value: initialType, innerHTML: '' },
        '[data-event-field="ordTimes"]': { value: extra.ordTimes || '2' },
        '[data-event-field="customType"]': { value: extra.customType || '', focus: () => {} },
        '[data-event-field="from"]': { value: extra.from || '' },
        '[data-event-field="to"]': { value: '' },
        '[data-event-field="rank"]': { value: '' },
        '[data-event-field="temple"]': { value: '' },
        '[data-event-field="preceptor"]': { value: '' },
        '[data-event-field="ordainArena"]': { value: '' },
        '[data-event-field="calendar"]': { value: 'unknown' },
        '[data-event-field="certainty"]': { value: 'unknown' },
        '[data-event-field="sourceId"]': { value: '' },
        '[data-event-field="sourceNote"]': { value: '' },
        '.event-rank': { hidden: true },
        '.event-temple': { hidden: true },
        '.event-preceptor': { hidden: true },
        '.event-arena': { hidden: true },
        '.event-ord-times': { hidden: true },
        '.event-custom-add': { hidden: false },
      };
      return {
        dataset: { eventId: extra.id || '' },
        fields,
        querySelector: (sel: string) => fields[sel] || null,
      };
    };

    const chipBox = { innerHTML: '', hidden: true };
    fakeInputs['monasticCustomTypeChips'] = chipBox;
    const row1 = makeRow(api.MONASTIC_CUSTOM_ADD_VALUE, { customType: 'Cầu pháp Tây Tạng', from: '2018' });
    const row2 = makeRow('Xuất gia', { from: '2000' });
    fakeInputs._rows = [row1, row2];

    const savedType = api.commitMonasticCustomType(row1);
    assert.equal(savedType, 'Cầu pháp Tây Tạng');
    assert.equal(row1.fields['[data-event-field="type"]'].value, 'Cầu pháp Tây Tạng');
    assert.equal(row1.fields['.event-custom-add'].hidden, true);
    assert.match(row2.fields['[data-event-field="type"]'].innerHTML, /value="Cầu pháp Tây Tạng"/);
    assert.equal(chipBox.hidden, false);

    // Đọc form với Xuất gia (lần 3) & Hoàn tục không cần nhập năm vẫn giữ được sự kiện
    const rowOrd3 = makeRow(api.MONASTIC_ORD_NTH_VALUE, { ordTimes: '3', from: '2021' });
    const rowHT = makeRow('Hoàn tục', { from: '' });
    fakeInputs._rows = [rowHT, rowOrd3];
    const parsedEvents = api.readMonasticEventForm();
    assert.equal(parsedEvents.length, 2);
    assert.equal(parsedEvents[0].type, 'Hoàn tục');
    assert.equal(parsedEvents[1].type, 'Xuất gia (lần 3)');

    // Xóa gợi ý tùy chỉnh
    api.removeCustomMonasticEventType('Cầu pháp Tây Tạng');
    assert.ok(!api.loadCustomMonasticEventTypes().includes('Cầu pháp Tây Tạng'));
  });

  test('3. resolveMonasticOrdinationState xử lý chuẩn xác Hoàn tục và tái Xuất gia lần 2/3/4 theo dòng thời gian', () => {
    const normEventsSlice = extractSlice(src, 'function normalizedMonasticEvents(', '\nfunction monasticEventLabel(');
    const resolveSlice = extractSlice(src, 'function monasticEventYear(', '\nfunction estimatedHala(');

    const ctx = vm.createContext({
      yearFromEntry: (v: unknown) => {
        const m = String(v || '').match(/\b(1[0-9]{3}|20[0-9]{2})\b/);
        return m ? Number(m[1]) : null;
      },
      pnDateSortScore: (raw: string) => {
        const y = String(raw || '').match(/\b(1[0-9]{3}|20[0-9]{2})\b/);
        if (!y) return { hasDate: false, sort: 0 };
        const dmy = String(raw || '').match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/);
        if (dmy) {
          return { hasDate: true, sort: Number(dmy[3]) * 10000 + Number(dmy[2]) * 100 + Number(dmy[1]) };
        }
        return { hasDate: true, sort: Number(y[1]) * 10000 };
      },
    });
    vm.runInContext(`${normEventsSlice}\n${resolveSlice}\nthis.resolveMonasticOrdinationState = resolveMonasticOrdinationState;`, ctx);
    const resolve = ctx.resolveMonasticOrdinationState as (p: any) => any;

    assert.deepEqual(
      (() => {
        const s = resolve({ monasticEvents: [{ type: 'Xuất gia', from: '2000' }] });
        return { isDisrobed: s.isDisrobed, reordained: s.reordained, hasHoanTuc: s.hasHoanTuc };
      })(),
      { isDisrobed: false, reordained: false, hasHoanTuc: false },
    );

    assert.deepEqual(
      (() => {
        const s = resolve({
          monasticEvents: [
            { type: 'Xuất gia', from: '2000' },
            { type: 'Hoàn tục', from: '2005' },
          ],
        });
        return { isDisrobed: s.isDisrobed, reordained: s.reordained, hasHoanTuc: s.hasHoanTuc };
      })(),
      { isDisrobed: true, reordained: false, hasHoanTuc: true },
    );

    assert.deepEqual(
      (() => {
        const s = resolve({
          monasticEvents: [
            { type: 'Xuất gia', from: '2000' },
            { type: 'Hoàn tục', from: '2005' },
            { type: 'Xuất gia (lần 2)', from: '2010' },
          ],
        });
        return { isDisrobed: s.isDisrobed, reordained: s.reordained, maxOrdinal: s.maxOrdinal };
      })(),
      { isDisrobed: false, reordained: true, maxOrdinal: 2 },
    );

    // Sau tái xuất gia lần 2 lại hoàn tục lần nữa -> trở về nhóm Hoàn tục
    const reDisrobed = resolve({
      monasticEvents: [
        { type: 'Xuất gia', from: '2000' },
        { type: 'Hoàn tục', from: '2005' },
        { type: 'Xuất gia (lần 2)', from: '2010' },
        { type: 'Hoàn tục', from: '2016' },
      ],
    });
    assert.equal(reDisrobed.isDisrobed, true);
    assert.equal(reDisrobed.reordained, false);

    // Cùng năm 2010: nhập Hoàn tục và Xuất gia (lần 2) bất kể thứ tự nhập
    const sameYearTie = resolve({
      monasticEvents: [
        { type: 'Xuất gia (lần 2)', from: '2010' },
        { type: 'Hoàn tục', from: '2010' },
      ],
    });
    assert.equal(sameYearTie.isDisrobed, false);
    assert.equal(sameYearTie.reordained, true);

    // Không ghi năm: theo thứ tự khai báo
    const undatedReordained = resolve({
      monasticEvents: [
        { type: 'Xuất gia', from: '' },
        { type: 'Hoàn tục', from: '' },
        { type: 'Xuất gia (lần 2)', from: '' },
      ],
    });
    assert.equal(undatedReordained.isDisrobed, false);
    assert.equal(undatedReordained.reordained, true);
  });

  test('4. layout() gom Hoàn tục thành 1 nhóm riêng trong nhánh, tách khỏi Tăng/Ni và tự hoàn nguyên khi tái xuất gia', () => {
    const sortSlice = extractSlice(src, 'function sortDiscipleOrder(', '\nconst kids=');
    const layoutDepsSlice = extractSlice(src, 'let shownPeople=', '\nfunction updateSiblingGroupThresholdControl(');
    const resolveSlice = extractSlice(src, 'function monasticEventYear(', '\nfunction estimatedHala(');
    const normEventsSlice = extractSlice(src, 'function normalizedMonasticEvents(', '\nfunction monasticEventLabel(');
    const exportGroupsSlice = extractSlice(src, 'function exportDiscipleGroups(', '\nfunction exportBranchGroups(');

    let people: any[] = [];
    let byMap = new Map<string, any>();
    let kidsMap = new Map<string, any[]>();
    let genMap = new Map<string, number>();

    const rebuildIndexes = (list: any[]) => {
      people = list;
      byMap = new Map(list.map((p) => [p.id, p]));
      kidsMap = new Map();
      list.forEach((p) => {
        const pid = String(p.teacher || '');
        if (!kidsMap.has(pid)) kidsMap.set(pid, []);
        kidsMap.get(pid)!.push(p);
      });
      genMap = new Map();
      const depthOf = (id: string, seen = new Set<string>()): number => {
        if (genMap.has(id)) return genMap.get(id)!;
        const p = byMap.get(id);
        if (!p || !p.teacher || !byMap.has(p.teacher) || seen.has(id)) {
          genMap.set(id, 0);
          return 0;
        }
        seen.add(id);
        const d = depthOf(p.teacher, seen) + 1;
        genMap.set(id, d);
        return d;
      };
      list.forEach((p) => depthOf(p.id));
    };

    const ctx = vm.createContext({
      EMPTY_SET: new Set<string>(),
      EMPTY_ARRAY: [] as any[],
      GX: 24,
      GX_ROOT: 44,
      GY: 70,
      H: 94,
      L: 76,
      siblingGroupThreshold: 6,
      forceShowAllSiblings: false,
      expandedGroupedChild: {} as Record<string, string>,
      foldRanges: [] as any[],
      peerFolds: {} as Record<number, string>,
      col: new Set<string>(),
      pos: {} as Record<string, any>,
      aggregatePlans: new Map<string, any>(),
      aggregateGroups: [] as any[],
      aggregateGroupById: new Map<string, any>(),
      aggregateGroupsByParent: new Map<string, any[]>(),
      get P() {
        return people;
      },
      by: (id: string) => byMap.get(id) || null,
      gen: (p: any) => genMap.get(p.id) ?? 0,
      displayParentId: (p: any) => p.teacher || '',
      displayKidsRef: (id: string) => kidsMap.get(String(id)) || [],
      descSet: () => new Set<string>(),
      hasAdvancedFilter: () => false,
      advancedVisibleIds: () => null,
      generationWindowBounds: () => ({ from: 1, to: Infinity }),
      branchWindowIds: () => null,
      isFoldedGeneration: () => false,
      tw: (t: string) => String(t || '').length * 7,
      nw: () => 180,
      isExportYishiChild: () => false,
      exportParentId: (p: any, ids: Set<string>) => (p.teacher && ids.has(String(p.teacher)) ? String(p.teacher) : ''),
      yearFromEntry: (v: unknown) => {
        const m = String(v || '').match(/\b(1[0-9]{3}|20[0-9]{2})\b/);
        return m ? Number(m[1]) : null;
      },
      pnDateSortScore: (raw: string) => {
        const y = String(raw || '').match(/\b(1[0-9]{3}|20[0-9]{2})\b/);
        return y ? { hasDate: true, sort: Number(y[1]) * 10000 } : { hasDate: false, sort: 0 };
      },
    });

    vm.runInContext(
      `
      ${sortSlice}
      ${normEventsSlice}
      ${resolveSlice}
      ${layoutDepsSlice}
      ${exportGroupsSlice}
      this.getState = () => ({ shownPeople, aggregateGroups, aggregateGroupById, aggregateGroupsByParent, pos });
      this.layout = layout;
      this.exportDiscipleGroups = exportDiscipleGroups;
      `,
      ctx,
    );

    const makeBranchData = (reordainD4 = false) => [
      { id: 'master', name: 'Hòa thượng Bổn Sư', gender: 'Tăng' },
      { id: 'd1', name: 'Đệ tử Tăng 1', teacher: 'master', gender: 'Tăng', monasticEvents: [{ type: 'Xuất gia', from: '1998' }] },
      { id: 'd2', name: 'Đệ tử Ni 1', teacher: 'master', gender: 'Ni', monasticEvents: [{ type: 'Xuất gia', from: '1999' }] },
      {
        id: 'd3',
        name: 'Đệ tử Hoàn tục A',
        teacher: 'master',
        gender: 'Tăng',
        monasticEvents: [
          { type: 'Xuất gia', from: '2000' },
          { type: 'Hoàn tục', from: '2006' },
        ],
      },
      {
        id: 'd4',
        name: 'Đệ tử Hoàn tục B',
        teacher: 'master',
        gender: 'Ni',
        monasticEvents: reordainD4
          ? [
              { type: 'Xuất gia', from: '2001' },
              { type: 'Hoàn tục', from: '2007' },
              { type: 'Xuất gia (lần 2)', from: '2012' },
            ]
          : [
              { type: 'Xuất gia', from: '2001' },
              { type: 'Hoàn tục', from: '2007' },
            ],
      },
      // Thêm một đệ tử có con nối dõi cho d1 và d2 để tổng nhánh = 4 <= siblingGroupThreshold (6)
      { id: 'd1_sub', name: 'Cháu Pháp 1', teacher: 'd1', gender: 'Tăng' },
      { id: 'd2_sub', name: 'Cháu Pháp 2', teacher: 'd2', gender: 'Ni' },
    ];

    // Case 1: Nhánh có 4 đệ tử (dưới ngưỡng 6), trong đó d3 (Tăng) & d4 (Ni) Hoàn tục -> gom thành 1 nhóm Hoàn tục
    rebuildIndexes(makeBranchData(false));
    (ctx.layout as () => void)();
    let state = (ctx.getState as () => any)();
    let htGroup = state.aggregateGroups.find((g: any) => g.gender === 'Hoàn tục');
    assert.ok(htGroup, 'Phải tạo 1 nhóm Hoàn tục riêng cho nhánh dù tổng đệ tử <= ngưỡng gom nhóm');
    assert.equal(htGroup.id, '__sibling_group__master_Hoan_tuc');
    assert.equal(htGroup.isHoanTuc, true);
    assert.deepEqual(
      Array.from(htGroup.children, (c: any) => c.id),
      ['d3', 'd4'],
    );
    assert.equal(
      state.aggregateGroups.filter((g: any) => g.parentId === 'master' && (g.gender === 'Tăng' || g.gender === 'Ni')).length,
      0,
      'Các đệ tử Tăng/Ni bình thường không bị gộp nhầm khi dưới ngưỡng',
    );
    assert.ok(state.shownPeople.some((p: any) => p.id === 'd1'));
    assert.ok(state.shownPeople.some((p: any) => p.id === 'd2'));
    assert.ok(!state.shownPeople.some((p: any) => p.id === 'd3'));
    assert.ok(!state.shownPeople.some((p: any) => p.id === 'd4'));

    // Kiểm tra exportDiscipleGroups chia đúng nhóm
    const exportGroups1 = (ctx.exportDiscipleGroups as (b: any) => any[])({
      root: people[0],
      people: people.filter((p) => p.teacher === 'master' || p.id === 'master'),
    });
    const expHt = exportGroups1.find((g) => g.key === 'hoan-tuc');
    assert.ok(expHt);
    assert.deepEqual(
      Array.from(expHt.people, (p: any) => p.id),
      ['d3', 'd4'],
    );

    // Case 2: d4 có Xuất gia (lần 2) -> tự rời nhóm Hoàn tục trở về nhóm Xuất gia (Ni)
    rebuildIndexes(makeBranchData(true));
    // d4 không có con nên cho thêm 1 đệ tử con cho d4 để kiểm chứng hiển thị trực tiếp khi dưới ngưỡng
    people.push({ id: 'd4_sub', name: 'Đệ tử của D4', teacher: 'd4', gender: 'Ni' });
    rebuildIndexes(people);
    (ctx.layout as () => void)();
    state = (ctx.getState as () => any)();
    htGroup = state.aggregateGroups.find((g: any) => g.gender === 'Hoàn tục');
    assert.ok(htGroup, 'Vẫn còn d3 trong nhóm Hoàn tục');
    assert.deepEqual(
      Array.from(htGroup.children, (c: any) => c.id),
      ['d3'],
    );
    assert.ok(state.shownPeople.some((p: any) => p.id === 'd4'), 'd4 sau Xuất gia (lần 2) phải trở về nhánh Xuất gia');

    // Case 3: Nếu d3 cũng tái xuất gia (lần 3) -> nhóm Hoàn tục biến mất hoàn toàn
    people.find((p) => p.id === 'd3').monasticEvents.push({ type: 'Xuất gia (lần 3)', from: '2018' });
    (ctx.layout as () => void)();
    state = (ctx.getState as () => any)();
    assert.equal(state.aggregateGroups.some((g: any) => g.gender === 'Hoàn tục'), false);
  });

  test('5. Trình nhập hồ sơ nhận diện Hoàn tục và Xuất gia (lần 2/3/4) từ văn bản có cấu trúc và tự do', () => {
    const stripSlice = extractSlice(src, 'function stripLatinDiacritics(', '\nfunction directorySearchText(');
    const importSlice = extractSlice(src, 'function normImportKey(', '\nfunction extractTableMemberRecords(');
    const parseSlice = extractSlice(src, 'function parseMemberText(', '\nfunction countFilledFields(');

    const ctx = vm.createContext({
      P: [],
      ed: null,
      detectAdminCountryCode: () => '',
      canonicalCountryDisplay: () => '',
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

    const parseMemberText = ctx.parseMemberText as (text: string) => any;
    const structured = parseMemberText([
      'Pháp danh: Thích Minh Tịnh',
      'Xuất gia: 1995 tại Chùa Từ Đàm',
      'Hoàn tục: 2003',
      'Xuất gia (lần 2): 2011 tại Chùa Ấn Quang',
    ].join('\n'));
    assert.equal(structured.name, 'Thích Minh Tịnh');
    assert.equal(structured.monasticEvents.length, 3);
    assert.equal(structured.monasticEvents[0].type, 'Xuất gia');
    assert.equal(structured.monasticEvents[0].from, '1995');
    assert.equal(structured.monasticEvents[1].type, 'Hoàn tục');
    assert.equal(structured.monasticEvents[1].from, '2003');
    assert.equal(structured.monasticEvents[2].type, 'Xuất gia (lần 2)');
    assert.equal(structured.monasticEvents[2].from, '2011');
    assert.equal(structured.monasticEvents[2].temple, 'Chùa Ấn Quang');

    const prose = parseMemberText('Sư Minh An xuất gia năm 2000, hoàn tục năm 2005, tái xuất gia năm 2014 tại Chùa Giác Ngộ.');
    const types = prose.monasticEvents.map((e: any) => e.type);
    assert.ok(types.includes('Xuất gia'));
    assert.ok(types.includes('Hoàn tục'));
    assert.ok(types.includes('Xuất gia (lần 2)'));
  });

  test('6. Công tắc bật/tắt tự gom nhóm Hoàn tục đồng bộ UI, lưu localStorage và tách/nhập nhánh Xuất gia trong layout()', () => {
    assert.match(html, /id="sbGroupHoanTucBtn"[^>]*data-a="toggleGroupHoanTuc"/);
    assert.match(html, /id="treeLegendHoanTucBtn"[^>]*data-a="toggleGroupHoanTuc"/);
    assert.match(html, /id="settingGroupHoanTuc"/);
    assert.match(src, /const GROUP_HOAN_TUC_KEY='truyenthua-group-hoan-tuc'/);

    const sortSlice = extractSlice(src, 'function sortDiscipleOrder(', '\nconst kids=');
    const layoutDepsSlice = extractSlice(src, 'let shownPeople=', '\nfunction updateSiblingGroupThresholdControl(');
    const toggleSlice = extractSlice(src, 'function syncGroupHoanTucToggle(', '\nfunction closeSiblingGroup(');
    const resolveSlice = extractSlice(src, 'function monasticEventYear(', '\nfunction estimatedHala(');
    const normEventsSlice = extractSlice(src, 'function normalizedMonasticEvents(', '\nfunction monasticEventLabel(');

    const storage = createMemoryStorage();
    const sbLbl = { textContent: '' };
    const sbTrail = { textContent: '' };
    const sbAttrs: Record<string, string> = {};
    const sbBtn = {
      title: '',
      setAttribute: (k: string, v: string) => { sbAttrs[k] = v; },
      getAttribute: (k: string) => sbAttrs[k] ?? null,
      querySelector: (sel: string) => (sel === '.sb-item-lbl' ? sbLbl : sel === '.sb-item-trail' ? sbTrail : null),
    };
    const legAttrs: Record<string, string> = {};
    const legBtn = {
      textContent: '',
      title: '',
      setAttribute: (k: string, v: string) => { legAttrs[k] = v; },
      getAttribute: (k: string) => legAttrs[k] ?? null,
    };
    const legLbl = { innerHTML: '' };
    const setChk = { checked: true };
    const els: Record<string, any> = {
      '#sbGroupHoanTucBtn': sbBtn,
      '#treeLegendHoanTucBtn': legBtn,
      '#treeLegendHoanTucLabel': legLbl,
      '#settingGroupHoanTuc': setChk,
    };

    const people = [
      { id: 'master', name: 'Hòa thượng Bổn Sư', gender: 'Tăng' },
      { id: 'd1', name: 'Đệ tử Tăng 1', teacher: 'master', gender: 'Tăng', monasticEvents: [{ type: 'Xuất gia', from: '1998' }] },
      { id: 'd2', name: 'Đệ tử Ni 1', teacher: 'master', gender: 'Ni', monasticEvents: [{ type: 'Xuất gia', from: '1999' }] },
      {
        id: 'd3',
        name: 'Đệ tử Hoàn tục A',
        teacher: 'master',
        gender: 'Tăng',
        monasticEvents: [{ type: 'Xuất gia', from: '2000' }, { type: 'Hoàn tục', from: '2006' }],
      },
      {
        id: 'd4',
        name: 'Đệ tử Hoàn tục B',
        teacher: 'master',
        gender: 'Ni',
        monasticEvents: [{ type: 'Xuất gia', from: '2001' }, { type: 'Hoàn tục', from: '2007' }],
      },
      { id: 'd1_sub', name: 'Cháu Pháp 1', teacher: 'd1', gender: 'Tăng' },
      { id: 'd2_sub', name: 'Cháu Pháp 2', teacher: 'd2', gender: 'Ni' },
      { id: 'd3_sub', name: 'Đệ tử của D3', teacher: 'd3', gender: 'Tăng' },
      { id: 'd4_sub', name: 'Đệ tử của D4', teacher: 'd4', gender: 'Ni' },
    ];
    const byMap = new Map(people.map((p) => [p.id, p]));
    const kidsMap = new Map<string, any[]>();
    people.forEach((p) => {
      const pid = String(p.teacher || '');
      if (!kidsMap.has(pid)) kidsMap.set(pid, []);
      kidsMap.get(pid)!.push(p);
    });
    const genMap = new Map<string, number>([
      ['master', 0],
      ['d1', 1],
      ['d2', 1],
      ['d3', 1],
      ['d4', 1],
      ['d1_sub', 2],
      ['d2_sub', 2],
      ['d3_sub', 2],
      ['d4_sub', 2],
    ]);

    let drawCalls = 0;
    const toasts: string[] = [];

    const ctx = vm.createContext({
      GROUP_HOAN_TUC_KEY: 'truyenthua-group-hoan-tuc',
      groupHoanTucBranches: true,
      cur: 'tree_1',
      q: '',
      localStorage: storage,
      $: (sel: string) => els[sel] || null,
      EMPTY_SET: new Set<string>(),
      EMPTY_ARRAY: [] as any[],
      GX: 24,
      GX_ROOT: 44,
      GY: 70,
      H: 94,
      L: 76,
      siblingGroupThreshold: 6,
      forceShowAllSiblings: false,
      expandedGroupedChild: {} as Record<string, string>,
      foldRanges: [] as any[],
      peerFolds: {} as Record<number, string>,
      col: new Set<string>(),
      pos: {} as Record<string, any>,
      aggregatePlans: new Map<string, any>(),
      aggregateGroups: [] as any[],
      aggregateGroupById: new Map<string, any>(),
      aggregateGroupsByParent: new Map<string, any[]>(),
      P: people,
      by: (id: string) => byMap.get(id) || null,
      gen: (p: any) => genMap.get(p.id) ?? 0,
      displayParentId: (p: any) => p.teacher || '',
      displayKidsRef: (id: string) => kidsMap.get(String(id)) || [],
      descSet: () => new Set<string>(),
      hasAdvancedFilter: () => false,
      advancedVisibleIds: () => null,
      generationWindowBounds: () => ({ from: 1, to: Infinity }),
      branchWindowIds: () => null,
      isFoldedGeneration: () => false,
      tw: (t: string) => String(t || '').length * 7,
      nw: () => 180,
      yearFromEntry: (v: unknown) => {
        const m = String(v || '').match(/\b(1[0-9]{3}|20[0-9]{2})\b/);
        return m ? Number(m[1]) : null;
      },
      pnDateSortScore: (raw: string) => {
        const y = String(raw || '').match(/\b(1[0-9]{3}|20[0-9]{2})\b/);
        return y ? { hasDate: true, sort: Number(y[1]) * 10000 } : { hasDate: false, sort: 0 };
      },
      draw: () => {
        drawCalls += 1;
        (ctx.layout as () => void)();
      },
      toast: (msg: string) => {
        toasts.push(msg);
      },
    });

    vm.runInContext(
      `
      ${sortSlice}
      ${normEventsSlice}
      ${resolveSlice}
      ${layoutDepsSlice}
      ${toggleSlice}
      this.getState = () => ({ groupHoanTucBranches, shownPeople, aggregateGroups });
      this.layout = layout;
      this.setGroupHoanTucBranches = setGroupHoanTucBranches;
      `,
      ctx,
    );

    // Mặc định BẬT: Hoàn tục được tách thành node nhóm riêng
    (ctx.layout as () => void)();
    let state = (ctx.getState as () => any)();
    assert.equal(state.groupHoanTucBranches, true);
    assert.equal(sbBtn.getAttribute('aria-pressed'), 'true');
    assert.equal(sbTrail.textContent, 'Bật');
    assert.equal(legBtn.getAttribute('aria-pressed'), 'true');
    assert.equal(legBtn.textContent, 'Đang gom');
    assert.equal(setChk.checked, true);
    assert.ok(state.aggregateGroups.some((g: any) => g.id === '__sibling_group__master_Hoan_tuc'));
    assert.ok(!state.shownPeople.some((p: any) => p.id === 'd3' || p.id === 'd4'));

    // Tắt công tắc: lưu '0', gọi draw(), đồng bộ UI và hiển thị d3/d4 trở lại nhánh thường
    (ctx.setGroupHoanTucBranches as (v: boolean) => void)(false);
    state = (ctx.getState as () => any)();
    assert.equal(state.groupHoanTucBranches, false);
    assert.equal(storage.getItem('truyenthua-group-hoan-tuc'), '0');
    assert.equal(drawCalls, 1);
    assert.equal(sbBtn.getAttribute('aria-pressed'), 'false');
    assert.equal(sbTrail.textContent, 'Tắt');
    assert.equal(legBtn.getAttribute('aria-pressed'), 'false');
    assert.equal(legBtn.textContent, 'Tắt gom');
    assert.match(legLbl.innerHTML, /hiển thị cùng nhánh/);
    assert.equal(setChk.checked, false);
    assert.equal(state.aggregateGroups.some((g: any) => g.gender === 'Hoàn tục'), false);
    assert.ok(state.shownPeople.some((p: any) => p.id === 'd3'));
    assert.ok(state.shownPeople.some((p: any) => p.id === 'd4'));

    // Bật lại công tắc: lưu '1', gom nhóm Hoàn tục trở lại
    (ctx.setGroupHoanTucBranches as (v: boolean) => void)(true);
    state = (ctx.getState as () => any)();
    assert.equal(storage.getItem('truyenthua-group-hoan-tuc'), '1');
    assert.equal(drawCalls, 2);
    assert.equal(state.aggregateGroups.some((g: any) => g.id === '__sibling_group__master_Hoan_tuc'), true);
    assert.equal(toasts.length, 2);
  });

  test('7. Khởi động không gọi syncCustomMonasticEventTypesFromPeople trước khi khởi tạo các hằng số sự kiện (tránh lỗi TDZ)', () => {
    const earlyBoot = src.slice(0, src.indexOf('function applyImportedData('));
    assert.equal(earlyBoot.includes('syncCustomMonasticEventTypesFromPeople('), false, 'Không được gọi syncCustomMonasticEventTypesFromPeople trước khi khởi tạo các hằng số');
    const restoreCallIdx = src.indexOf('(function restore(){syncCustomMonasticEventTypesFromPeople(ALL)');
    assert.ok(restoreCallIdx >= 0, 'Phải có lời gọi syncCustomMonasticEventTypesFromPeople(ALL) trong restore()');
    const deps = [
      'const MONASTIC_EVENT_TYPES=',
      'const CUSTOM_MONASTIC_EVENTS_KEY=',
      'const MONASTIC_ORD_NTH_VALUE=',
      'const MONASTIC_CUSTOM_ADD_VALUE=',
    ];
    deps.forEach((marker) => {
      const idx = src.indexOf(marker);
      assert.ok(idx >= 0, `Thiếu hằng số ${marker}`);
      assert.ok(idx < restoreCallIdx, `${marker} phải được khởi tạo trước lời gọi syncCustomMonasticEventTypesFromPeople(ALL) trong restore()`);
    });
  });

  console.log(`\nTất cả ${passed} bộ kiểm thử sự kiện đời tu & gom nhóm Hoàn tục đều ĐẠT.`);
}

runTests();
