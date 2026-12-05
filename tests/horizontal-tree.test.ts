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

interface PersonFixture {
  id: string;
  name: string;
  teacher?: string;
  gender?: string;
  role?: string;
  born?: string;
  died?: string;
  place?: string;
  rank?: string;
  secular?: string;
  status?: string;
  photo?: string;
  leadDisciple?: string;
  successorDisciple?: string;
  dharmaExpansionDisciples?: string[];
  links?: Array<{ t: string; to: string }>;
}

function loadHorizontalEnv() {
  const html = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
  const match = html.match(/<script type="text\/plain" id="tt-main">([\s\S]*?)<\/script>/);
  assert.ok(match && match[1], 'Không tìm thấy #tt-main trong index.html');
  const src = match[1];

  // Verify the whole #tt-main script parses cleanly as JS
  assert.doesNotThrow(() => new Function(src), '#tt-main phải biên dịch JS sạch không lỗi cú pháp');

  const horizontalSlice = extractSlice(
    src,
    'function horizontalDeviceBucket(',
    '\nfunction draw(){',
  );
  const exportSlice = extractSlice(
    src,
    'function svgForExport(){',
    '\nasync function svgToCanvas(',
  );

  const elements: Record<string, any> = {
    '#cv': {
      innerHTML: '',
      style: { overflow: '' },
      classList: {
        classes: new Set<string>(),
        toggle(cls: string, force?: boolean) {
          if (force === undefined) {
            if (this.classes.has(cls)) this.classes.delete(cls);
            else this.classes.add(cls);
          } else if (force) this.classes.add(cls);
          else this.classes.delete(cls);
        },
        contains(cls: string) {
          return this.classes.has(cls);
        },
      },
      scrollTo() {},
    },
    '#st': { textContent: '' },
  };

  let people: PersonFixture[] = [];
  let byMap = new Map<string, PersonFixture>();
  let genMap = new Map<string, number>();

  const ctx = vm.createContext({
    window: { innerWidth: 1280 },
    document: {
      body: { classList: { contains: () => false } },
      documentElement: { dataset: { theme: 'light' } },
    },
    EMPTY_SET: new Set<string>(),
    EMPTY_ARRAY: [] as any[],
    GC: ['#733814', '#C47760', '#E4AE77', '#2f7a57', '#2b6cb0'],
    get P() {
      return people;
    },
    set P(next: PersonFixture[]) {
      people = next;
      byMap = new Map(next.map((p) => [p.id, p]));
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
      next.forEach((p) => depthOf(p.id));
    },
    pos: {} as Record<string, { cx: number; w: number; d: number }>,
    displayRows: [] as Array<{ from: number; to: number; label: string }>,
    shownPeople: [] as PersonFixture[],
    aggregateGroups: [] as any[],
    aggregateGroupById: new Map<string, any>(),
    aggregateGroupsByParent: new Map<string, any[]>(),
    visualKidsMap: new Map<string, PersonFixture[]>(),
    visualParentMap: new Map<string, string>(),
    col: new Set<string>(),
    sel: null as string | null,
    q: '',
    zoom: 1,
    H: 94,
    L: 90,
    pathMode: false,
    showProgress: false,
    activeCardDensity: 'photo',
    visualizationMode: 'horizontal',
    treeColorMode: 'branch',
    treeEdgeStyle: 'ortho',
    $: (s: string) => elements[s] || null,
    esc: (s: unknown) =>
      String(s ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;'),
    tw: (text: string, font: string) => {
      const m = String(font || '').match(/(\d+(?:\.\d+)?)px/);
      const px = m ? Number(m[1]) : 12;
      return String(text || '').length * px * 0.56;
    },
    fitSvgText: (text: string, font: string, maxW: number) => {
      const s = String(text || '').trim();
      const m = String(font || '').match(/(\d+(?:\.\d+)?)px/);
      const px = m ? Number(m[1]) : 12;
      const maxChars = Math.max(4, Math.floor(maxW / (px * 0.56)));
      return s.length > maxChars ? s.slice(0, maxChars - 1) + '…' : s;
    },
    by: (id: string) => byMap.get(id) || null,
    gen: (p: PersonFixture) => genMap.get(p?.id) ?? 0,
    rowIdxOfGen: (d: number) => d,
    displayParentId: (p: PersonFixture) => p.teacher || '',
    isYishiTreePlacement: () => false,
    isPrimaryTreeYishiLink: () => false,
    hasAdvancedFilter: () => false,
    matchesAdvanced: () => true,
    match: (p: PersonFixture) => p.name.toLowerCase().includes(ctx.q.trim().toLowerCase()),
    selectedRelationContext: () => ({ ids: new Set(), primaryEdges: new Set(), secondaryEdges: new Set() }),
    lineageRoute: () => new Set(),
    displayDescSet: (id: string) => {
      const res = new Set<string>();
      const walk = (pid: string) => {
        for (const p of people) {
          if (p.teacher === pid && !res.has(p.id)) {
            res.add(p.id);
            walk(p.id);
          }
        }
      };
      walk(id);
      return res;
    },
    visualNodeColor: (_p: PersonFixture, d: number) => (d === 0 ? '' : ['#2f7a57', '#2b6cb0', '#b86b11'][d % 3]),
    vizDisplayName: (p: PersonFixture) => (p.rank ? `${p.rank}. ${p.name}` : p.name),
    rankPrefix: (p: PersonFixture) => (p.rank ? `${p.rank}. ` : ''),
    rankTxt: (p: PersonFixture) => p.rank || '',
    yrs: (p: PersonFixture) => [p.born, p.died].filter(Boolean).join(' – '),
    nodeResidence: (p: PersonFixture) => p.place || '',
    computeBranchAssignment: () => ({ branchByKey: new Map(), personBranchKey: new Map() }),
    roleBadge: (kind: string, title: string) => `<g class="role-badge" data-kind="${kind}" transform="translate(29,10)"><circle r="9"/><title>${title}</title></g>`,
    LOTUS: (w: number) => `<g transform="translate(${w - 22},34)"><path d="M0 0"/></g>`,
    profileCompletion: () => ({ pct: 80, tier: 'high', title: '80%' }),
    inverseRelationLabel: (t: string) => t,
    getIndex: () => ({ maxGen: Math.max(0, ...Array.from(genMap.values())) }),
    renderVizNode: () => '<g class="node"/>',
    updateZoom: () => {},
    updateUndoBtns: () => {},
    updatePathButton: () => {},
    updateNavMap: () => {},
    updateGenerationRail: () => {},
    updateGenerationWindowControls: () => {},
    updateSiblingGroupThresholdControl: () => {},
  });

  vm.runInContext(
    `${horizontalSlice}\n${exportSlice}\nthis.__exports = { horizontalDeviceBucket, horizontalDeviceProfile, horizontalThemeInfo, horizontalContrastText, horizontalPillLabel, describeSvgArc, capsuleSvgPath, computeHorizontalTreeLayout, renderAlternateTree, buildHorizontalEdgePath };`,
    ctx,
  );

  return { html, src, ctx, elements, exp: ctx.__exports as Record<string, any> };
}

function setupSampleTree(ctx: vm.Context, peopleList: PersonFixture[], options: { collapsed?: string[]; aggregateGroups?: any[] } = {}) {
  ctx.P = peopleList;
  const maxGen = Math.max(0, ...peopleList.map((p) => ctx.gen(p)));
  ctx.displayRows = Array.from({ length: maxGen + 1 }, (_, i) => ({ from: i, to: i, label: `Đời ${i + 1}` }));
  ctx.col = new Set(options.collapsed || []);
  const hidden = new Set<string>();
  ctx.col.forEach((cid: string) => {
    ctx.displayDescSet(cid).forEach((d: string) => hidden.add(d));
  });
  const aggs = options.aggregateGroups || [];
  const aggHidden = new Set<string>();
  aggs.forEach((g) => g.children.forEach((c: PersonFixture) => aggHidden.add(c.id)));

  ctx.shownPeople = peopleList.filter((p) => !hidden.has(p.id) && !aggHidden.has(p.id));
  ctx.aggregateGroups = aggs;
  ctx.aggregateGroupById = new Map(aggs.map((g) => [g.id, g]));
  const byParent = new Map<string, any[]>();
  aggs.forEach((g) => {
    const arr = byParent.get(g.parentId) || [];
    arr.push(g);
    byParent.set(g.parentId, arr);
  });
  ctx.aggregateGroupsByParent = byParent;

  const kids = new Map<string, PersonFixture[]>();
  const parents = new Map<string, string>();
  ctx.shownPeople.forEach((p: PersonFixture) => {
    const pid = p.teacher || '';
    parents.set(p.id, pid);
    const list = kids.get(pid) || [];
    list.push(p);
    kids.set(pid, list);
  });
  ctx.visualKidsMap = kids;
  ctx.visualParentMap = parents;

  const pos: Record<string, { cx: number; w: number; d: number }> = {};
  ctx.shownPeople.forEach((p: PersonFixture, idx: number) => {
    pos[p.id] = { cx: idx * 200, w: 180, d: ctx.gen(p) };
  });
  aggs.forEach((g: any, idx: number) => {
    pos[g.id] = { cx: (ctx.shownPeople.length + idx) * 200, w: 200, d: g.d };
  });
  ctx.pos = pos;
}

function assertNoVerticalOverlapInColumns(geometry: Map<string, any>) {
  const byCol = new Map<number, Array<{ id: string; y0: number; y1: number; x0: number; x1: number }>>();
  geometry.forEach((g, id) => {
    const list = byCol.get(g.ri) || [];
    list.push({ id, y0: g.y, y1: g.y + g.h, x0: g.x, x1: g.x + g.w });
    byCol.set(g.ri, list);
  });
  byCol.forEach((items, ri) => {
    items.sort((a, b) => a.y0 - b.y0);
    for (let i = 1; i < items.length; i++) {
      const prev = items[i - 1], cur = items[i];
      assert.ok(
        cur.y0 >= prev.y1 - 0.01,
        `Các thẻ ở cột ${ri} bị chồng chéo dọc (${prev.id}: ${prev.y1} > ${cur.id}: ${cur.y0})`,
      );
    }
  });
}

function runTests() {
  const { html, exp, ctx, elements } = loadHorizontalEnv();

  // 1. CSS & Export SVG style coverage checks
  for (const selector of [
    '#cv.is-horizontal-tree',
    '.node.hnode .hnode-bg',
    '.node.hnode .hnode-ring',
    '.node.hnode .hnode-arc',
    '.node.hnode .hnode-pill',
    '.node.hnode .lead-badge circle{fill:#FDE047',
    '.node.hnode .role-badge[data-kind="successor"] circle{fill:#6EE7B7',
    '.node.hnode .role-badge[data-kind="expansion"] circle{fill:#7DD3FC',
    '.sibling-group.hsibling-group',
    '.tg .tg-hit',
  ]) {
    assert.ok(html.includes(selector), `Thiếu CSS rule cho ${selector}`);
  }
  const exportFnSlice = extractSlice(html, 'function svgForExport(){', 'async function svgToCanvas(');
  assert.ok(exportFnSlice.includes('.node.hnode .hnode-pill'), 'svgForExport() phải bao gồm style cho .hnode-pill');
  assert.ok(exportFnSlice.includes('.node.hnode .lead-badge circle{fill:#FDE047'), 'svgForExport() phải bao gồm màu sáng cho .lead-badge');
  assert.ok(exportFnSlice.includes('.node.hnode .role-badge[data-kind="successor"] circle{fill:#6EE7B7'), 'svgForExport() phải bao gồm màu sáng cho badge kế thế');
  assert.ok(exportFnSlice.includes('.node.hnode .role-badge[data-kind="expansion"] circle{fill:#7DD3FC'), 'svgForExport() phải bao gồm màu sáng cho badge mở rộng');
  assert.ok(exportFnSlice.includes('.tg .tg-hit'), 'svgForExport() phải bao gồm style cho .tg-hit');

  // 2. Device profiles scale cleanly across xs/sm/md/lg
  const xsP = exp.horizontalDeviceProfile(375, 'photo');
  const smP = exp.horizontalDeviceProfile(600, 'photo');
  const mdP = exp.horizontalDeviceProfile(840, 'photo');
  const lgP = exp.horizontalDeviceProfile(1440, 'photo');
  assert.equal(xsP.bucket, 'xs');
  assert.equal(smP.bucket, 'sm');
  assert.equal(mdP.bucket, 'md');
  assert.equal(lgP.bucket, 'lg');
  assert.ok(xsP.tiers[0].avR < smP.tiers[0].avR && smP.tiers[0].avR < mdP.tiers[0].avR && mdP.tiers[0].avR < lgP.tiers[0].avR);
  assert.ok(lgP.tiers[0].avR > lgP.tiers[1].avR && lgP.tiers[1].avR > lgP.tiers[2].avR, 'Kích thước vòng tròn phải giảm dần từ Tier 0 -> Tier 1 -> Tier 2');

  // Contrast helper
  assert.equal(exp.horizontalContrastText('#733814'), '#FFFFFF');
  assert.equal(exp.horizontalContrastText('#E4AE77', '#1F2A2E'), '#1F2A2E');

  // 3. Reference-style 3-tier tree layout across all viewport buckets
  const refTree: PersonFixture[] = [
    { id: 'r1', name: 'Thiền Sư Nguyên Thiều', rank: 'Tổ', role: 'Khai sơn Tổ đình', born: '1648', died: '1728', place: 'Chùa Quốc Ân · Huế', gender: 'Tăng' },
    { id: 'c1', name: 'Thích Minh Hoằng', teacher: 'r1', role: 'Trụ trì đời 2', born: '1690', died: '1750', place: 'Chùa Từ Đàm', gender: 'Tăng' },
    { id: 'c2', name: 'Thích Minh Hải', teacher: 'r1', role: 'Khai sơn Chúc Thánh', born: '1670', died: '1746', place: 'Chùa Chúc Thánh · Hội An', gender: 'Tăng' },
    { id: 'c3', name: 'Thích Minh Lượng', teacher: 'r1', role: 'Hoằng pháp phương Nam', born: '1695', died: '1760', place: 'Chùa Giác Lâm', gender: 'Tăng' },
    { id: 'g1', name: 'Thích Thiệt Thành', teacher: 'c1', born: '1720', place: 'Huế', gender: 'Tăng' },
    { id: 'g2', name: 'Thích Thiệt Diệu', teacher: 'c1', born: '1724', place: 'Huế', gender: 'Ni' },
    { id: 'g3', name: 'Thích Thiệt Vinh', teacher: 'c2', born: '1715', place: 'Quảng Nam', gender: 'Tăng' },
    { id: 'g4', name: 'Thích Thiệt Bửu', teacher: 'c2', born: '1719', place: 'Quảng Nam', gender: 'Tăng' },
    { id: 'g5', name: 'Thích Thiệt Đạt', teacher: 'c3', born: '1730', place: 'Gia Định', gender: 'Tăng' },
    { id: 'g6', name: 'Thích Thiệt Pháp', teacher: 'c3', born: '1735', place: 'Gia Định', gender: 'Tăng' },
  ];
  setupSampleTree(ctx, refTree);

  for (const vw of [360, 600, 840, 1440]) {
    const res = exp.computeHorizontalTreeLayout({ viewportW: vw });
    assertNoVerticalOverlapInColumns(res.geometry);

    const rootG = res.geometry.get('r1');
    const c1G = res.geometry.get('c1');
    const c2G = res.geometry.get('c2');
    const c3G = res.geometry.get('c3');
    assert.ok(rootG && c1G && c2G && c3G);
    assert.equal(rootG.metrics.tier, 0);
    assert.equal(c1G.metrics.tier, 1);
    assert.equal(res.geometry.get('g1').metrics.tier, 2);

    // Tier 0 hero portrait is on TOP (centered horizontally above text)
    assert.ok(Math.abs(rootG.avCx - rootG.w / 2) < 1, 'Tier 0 portrait phải căn giữa phía trên thẻ');
    assert.ok(rootG.metrics.nameTop > rootG.avCy + rootG.metrics.outerR, 'Tên Tier 0 phải nằm dưới vòng tròn chân dung');

    // Tier 0 stem aligns vertically midway between first & last child anchors
    const expectedRootAnchor = (c1G.cy + c3G.cy) / 2;
    assert.ok(Math.abs(rootG.cy - expectedRootAnchor) < 1, `Đường nối gốc phải căn giữa nhóm con (${vw}px)`);

    // All Tier 1 portrait centers align along exact vertical X axis
    assert.ok(Math.abs(c1G.cx - c2G.cx) < 0.5 && Math.abs(c2G.cx - c3G.cx) < 0.5, 'Các vòng tròn cùng cột phải thẳng trục dọc');

    // Render SVG check at this viewport
    ctx.window.innerWidth = vw;
    exp.renderAlternateTree(800);
    const svgOut = elements['#cv'].innerHTML as string;
    assert.ok(elements['#cv'].classList.contains('is-horizontal-tree'));
    assert.ok(svgOut.includes('tt-hav-clip-0') && svgOut.includes('tt-hav-clip-1') && svgOut.includes('tt-hav-clip-2'));
    assert.ok(svgOut.includes('class="node hnode htier-0'));
    assert.ok(svgOut.includes('class="hnode-pill"'));
    assert.ok(svgOut.includes('class="hnode-arc"'));
    assert.ok(svgOut.includes('class="tg-hit"'));
  }

  // 4. Deep 12-generation chain + multi-root + sibling aggregate group + folded node
  const deepPeople: PersonFixture[] = [
    { id: 'd0', name: 'Tổ Sư A', role: 'Đời 1', gender: 'Tăng' },
  ];
  for (let i = 1; i < 12; i++) {
    deepPeople.push({ id: `d${i}`, name: `Thiền Sư Đời ${i + 1}`, teacher: `d${i - 1}`, gender: i % 3 === 0 ? 'Ni' : 'Tăng' });
  }
  deepPeople.push({ id: 'b1', name: 'Nhánh Phụ B1', gender: 'Tăng' });
  deepPeople.push({ id: 'b2', name: 'Đệ Tử B2', teacher: 'b1', gender: 'Tăng' });
  const aggGroup = {
    id: '__sibling_group__d2_Tăng',
    parentId: 'd2',
    gender: 'Tăng',
    children: [{ id: 'x1', name: 'X1' }, { id: 'x2', name: 'X2' }, { id: 'x3', name: 'X3' }],
    selectedId: '',
    d: 3,
    w: 200,
    isAggregate: true,
  };
  setupSampleTree(ctx, deepPeople, { aggregateGroups: [aggGroup] });
  const deepLayout = exp.computeHorizontalTreeLayout({ viewportW: 390, density: 'compact' });
  assertNoVerticalOverlapInColumns(deepLayout.geometry);
  assert.equal(deepLayout.geometry.get('d11').metrics.tier, 2, 'Các đời >= 3 phải dùng compact Tier 2');
  assert.ok(deepLayout.geometry.has(aggGroup.id), 'Nhóm đệ tử gom phải được bố trí vị trí');

  ctx.window.innerWidth = 390;
  exp.renderAlternateTree(1200);
  const deepSvg = elements['#cv'].innerHTML as string;
  assert.ok(deepSvg.includes('hsibling-group'), 'Phải dựng thẻ nhóm đệ tử ngang hsibling-group');

  // 5. Role badges stay visible with bright styling while redundant role pills are omitted
  assert.equal(exp.horizontalPillLabel({ id: 'x', name: 'A', role: 'Đại đệ tử' }, 1, false), 'ĐỜI 2');
  assert.equal(exp.horizontalPillLabel({ id: 'x', name: 'A', role: 'Đệ tử kế thế' }, 1, false), 'ĐỜI 2');
  assert.equal(exp.horizontalPillLabel({ id: 'x', name: 'A', role: 'Kế thừa' }, 1, false), 'ĐỜI 2');
  assert.equal(exp.horizontalPillLabel({ id: 'x', name: 'A', role: 'Mở rộng Pháp mạch' }, 1, false), 'ĐỜI 2');
  assert.equal(exp.horizontalPillLabel({ id: 'x', name: 'A', role: 'Khai sơn Tổ đình' }, 0, true), 'KHAI SƠN TỔ ĐÌNH');

  const roleTree: PersonFixture[] = [
    {
      id: 'rt0',
      name: 'Tổ Khai Sơn',
      gender: 'Tăng',
      leadDisciple: 'rt1',
      successorDisciple: 'rt2',
      dharmaExpansionDisciples: ['rt3'],
    },
    { id: 'rt1', name: 'Đệ Tử Một', teacher: 'rt0', role: 'Đại đệ tử', gender: 'Tăng' },
    { id: 'rt2', name: 'Đệ Tử Hai', teacher: 'rt0', role: 'Đệ tử kế thế', gender: 'Tăng' },
    { id: 'rt3', name: 'Đệ Tử Ba', teacher: 'rt0', role: 'Mở rộng Pháp mạch', gender: 'Tăng' },
  ];
  setupSampleTree(ctx, roleTree);
  ctx.window.innerWidth = 1280;
  exp.renderAlternateTree(1200);
  const roleSvg = elements['#cv'].innerHTML as string;
  assert.ok(roleSvg.includes('class="lead-badge"'), 'Phải hiển thị icon Đại đệ tử');
  assert.ok(roleSvg.includes('data-kind="successor"'), 'Phải hiển thị icon Đệ tử kế thế');
  assert.ok(roleSvg.includes('data-kind="expansion"'), 'Phải hiển thị icon Mở rộng Pháp mạch');
  for (const redundant of ['ĐẠI ĐỆ TỬ', 'KẾ THẾ', 'KẾ THỪA', 'MỞ RỘNG']) {
    assert.equal(roleSvg.includes(`>${redundant}<`), false, `Không được hiển thị pill thừa ${redundant}`);
  }

  // 6. Empty state check
  setupSampleTree(ctx, []);
  exp.renderAlternateTree(0);
  assert.ok((elements['#cv'].innerHTML as string).includes('Dòng này chưa có thành viên'));

  console.log('✓ Tất cả kiểm thử sơ đồ ngang đáp ứng đa thiết bị đều đạt.');
}

runTests();
