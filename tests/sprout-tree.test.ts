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

interface AggregateGroupFixture {
  id: string;
  parentId: string;
  gender: string;
  children: Array<{ id: string; name: string }>;
  selectedId: string;
  d: number;
  w: number;
  isAggregate: boolean;
}

interface LayoutBox {
  x: number;
  y: number;
  w: number;
  h: number;
  cx: number;
  cy: number;
  ri: number;
  stemTopX: number;
  stemTopY: number;
  stemBotX: number;
  stemBotY: number;
  avCx: number;
  avCy: number;
  metrics: {
    tier: number;
    outerR: number;
    isRoot?: boolean;
    isAggregate?: boolean;
  };
}

interface SproutLayoutResult {
  geometry: Map<string, LayoutBox>;
  rowY: number[];
  rowH: number[];
  svgW: number;
  svgH: number;
  profile: {
    bucket: string;
    density: string;
    tiers: Array<{ avR: number; outerR: number; textW: number }>;
    stemWidths: number[];
  };
}

interface SproutExports {
  sproutDeviceProfile: (viewportW: number, density?: string) => SproutLayoutResult['profile'];
  sproutThemeInfo: () => { kind: string; stem: string; leaf: string; pillDarkInk: string; palette: string[] };
  computeSproutTreeLayout: (opts?: { viewportW?: number; density?: string }) => SproutLayoutResult;
  buildSproutStemPath: (x1: number, y1: number, x2: number, y2: number) => string;
  renderSproutLeafCluster: (x1: number, y1: number, x2: number, y2: number, color?: string, scale?: number, classes?: string) => string;
  renderSproutRootBase: (cx: number, bottomY: number, color: string, profile: SproutLayoutResult['profile'], dim?: boolean) => string;
  renderAlternateTree: (n: number) => void;
}

interface CanvasElementStub {
  innerHTML: string;
  style: { overflow: string };
  classList: {
    classes: Set<string>;
    toggle: (cls: string, force?: boolean) => void;
    contains: (cls: string) => boolean;
  };
  scrollTo: () => void;
}

function loadSproutEnv() {
  const html = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
  const match = html.match(/<script type="text\/plain" id="tt-main">([\s\S]*?)<\/script>/);
  assert.ok(match && match[1], 'Không tìm thấy #tt-main trong index.html');
  const src = match[1];

  assert.doesNotThrow(() => new Function(src), '#tt-main phải biên dịch JS sạch không lỗi cú pháp');

  const layoutSlice = extractSlice(
    src,
    'function horizontalDeviceBucket(',
    '\nfunction draw(){',
  );

  const cvEl: CanvasElementStub = {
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
  };

  const stEl = { textContent: '' };

  let people: PersonFixture[] = [];
  let byMap = new Map<string, PersonFixture>();
  let genMap = new Map<string, number>();

  const ctx = vm.createContext({
    window: { innerWidth: 1360 },
    document: {
      body: { classList: { contains: () => false } },
      documentElement: { dataset: { theme: 'light' } },
    },
    EMPTY_SET: new Set<string>(),
    EMPTY_ARRAY: [] as unknown[],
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
    aggregateGroups: [] as AggregateGroupFixture[],
    aggregateGroupById: new Map<string, AggregateGroupFixture>(),
    aggregateGroupsByParent: new Map<string, AggregateGroupFixture[]>(),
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
    visualizationMode: 'sprout',
    treeColorMode: 'branch',
    treeEdgeStyle: 'ortho',
    $: (s: string) => (s === '#cv' ? cvEl : s === '#st' ? stEl : null),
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
    match: (p: PersonFixture) => p.name.toLowerCase().includes(String(ctx.q || '').trim().toLowerCase()),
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
    `${layoutSlice}\nthis.__exports = { sproutDeviceProfile, sproutThemeInfo, computeSproutTreeLayout, buildSproutStemPath, renderSproutLeafCluster, renderSproutRootBase, renderAlternateTree };`,
    ctx,
  );

  return { html, src, ctx, cvEl, exp: ctx.__exports as SproutExports };
}

function setupSampleTree(
  ctx: vm.Context,
  peopleList: PersonFixture[],
  options: { collapsed?: string[]; aggregateGroups?: AggregateGroupFixture[] } = {},
) {
  ctx.P = peopleList;
  const maxGen = Math.max(0, ...peopleList.map((p) => ctx.gen(p) as number));
  ctx.displayRows = Array.from({ length: maxGen + 1 }, (_, i) => ({ from: i, to: i, label: `Đời ${i + 1}` }));
  ctx.col = new Set(options.collapsed || []);
  const aggs = options.aggregateGroups || [];
  const aggHidden = new Set<string>();
  aggs.forEach((g) => g.children.forEach((c) => aggHidden.add(c.id)));

  ctx.shownPeople = peopleList.filter((p) => !aggHidden.has(p.id));
  ctx.aggregateGroups = aggs;
  ctx.aggregateGroupById = new Map(aggs.map((g) => [g.id, g]));
  const byParent = new Map<string, AggregateGroupFixture[]>();
  aggs.forEach((g) => {
    const arr = byParent.get(g.parentId) || [];
    arr.push(g);
    byParent.set(g.parentId, arr);
  });
  ctx.aggregateGroupsByParent = byParent;

  const kids = new Map<string, PersonFixture[]>();
  const parents = new Map<string, string>();
  (ctx.shownPeople as PersonFixture[]).forEach((p) => {
    const pid = p.teacher || '';
    parents.set(p.id, pid);
    const list = kids.get(pid) || [];
    list.push(p);
    kids.set(pid, list);
  });
  ctx.visualKidsMap = kids;
  ctx.visualParentMap = parents;

  const pos: Record<string, { cx: number; w: number; d: number }> = {};
  const colHidden = new Set<string>();
  (ctx.col as Set<string>).forEach((cid) => {
    (ctx.displayDescSet(cid) as Set<string>).forEach((d) => colHidden.add(d));
  });
  (ctx.shownPeople as PersonFixture[]).forEach((p, idx) => {
    if (!colHidden.has(p.id)) pos[p.id] = { cx: idx * 200, w: 180, d: ctx.gen(p) as number };
  });
  aggs.forEach((g, idx) => {
    if (!colHidden.has(g.parentId) && !(ctx.col as Set<string>).has(g.parentId)) {
      pos[g.id] = { cx: ((ctx.shownPeople as PersonFixture[]).length + idx) * 200, w: 200, d: g.d };
    }
  });
  ctx.pos = pos;
}

function assertNoHorizontalOverlapInRows(geometry: Map<string, LayoutBox>) {
  const byRow = new Map<number, Array<{ id: string; x0: number; x1: number; y0: number; y1: number }>>();
  geometry.forEach((g, id) => {
    const list = byRow.get(g.ri) || [];
    list.push({ id, x0: g.x, x1: g.x + g.w, y0: g.y, y1: g.y + g.h });
    byRow.set(g.ri, list);
  });
  byRow.forEach((items, ri) => {
    items.sort((a, b) => a.x0 - b.x0);
    for (let i = 1; i < items.length; i++) {
      const prev = items[i - 1];
      const cur = items[i];
      assert.ok(
        cur.x0 >= prev.x1 - 0.01,
        `Các thẻ ở hàng đời ${ri + 1} bị chồng chéo ngang (${prev.id}: ${prev.x1.toFixed(1)} > ${cur.id}: ${cur.x0.toFixed(1)})`,
      );
    }
  });
}

function runTests() {
  const { html, src, ctx, cvEl, exp } = loadSproutEnv();

  // 1. Sidebar menu, persistence, i18n & export CSS checks
  assert.ok(
    /<details class="tool-submenu" data-sb-submenu="vizStyle">[\s\S]*?<button[^>]*data-a="vizMode"[^>]*data-mode="sprout"[^>]*>[\s\S]*?Đâm chồi[\s\S]*?<\/button>/.test(html),
    'Menu sidebar Trực quan -> Dạng cây phải có nút "Đâm chồi" (data-mode="sprout")',
  );
  assert.ok(src.includes("'Đâm chồi':'Sprout tree'"), 'Từ điển tiếng Anh phải ánh xạ "Đâm chồi"');
  assert.ok(
    src.includes("['tree','horizontal','sprout','fan'") || src.includes("'sprout'"),
    'Mode "sprout" phải được đăng ký hợp lệ trong trình quản lý chế độ xem',
  );

  for (const selector of [
    '#cv.is-sprout-tree',
    '.sprout-stem',
    '.sprout-leaf-blade',
    '.sprout-leaf-vein',
    '.sprout-root-arc',
    '.sprout-root-soil',
    '.node.snode .snode-bg',
    '.sibling-group.ssibling-group',
  ]) {
    assert.ok(html.includes(selector), `Thiếu CSS rule cho ${selector}`);
  }

  const exportFnSlice = extractSlice(html, 'function svgForExport(){', 'async function svgToCanvas(');
  for (const selector of [
    '.node.snode .snode-bg',
    '.sprout-stem',
    '.sprout-leaf-blade',
    '.sprout-root-arc',
    '.sibling-group.ssibling-group',
  ]) {
    assert.ok(exportFnSlice.includes(selector), `svgForExport() phải giữ CSS rule cho ${selector}`);
  }

  // 2. Responsive device profiles across xs / sm / md / lg & densities
  const xsP = exp.sproutDeviceProfile(375, 'photo');
  const smP = exp.sproutDeviceProfile(600, 'photo');
  const mdP = exp.sproutDeviceProfile(900, 'photo');
  const lgP = exp.sproutDeviceProfile(1360, 'photo');
  assert.equal(xsP.bucket, 'xs');
  assert.equal(smP.bucket, 'sm');
  assert.equal(mdP.bucket, 'md');
  assert.equal(lgP.bucket, 'lg');
  assert.ok(xsP.tiers[0].avR < smP.tiers[0].avR && smP.tiers[0].avR < mdP.tiers[0].avR && mdP.tiers[0].avR < lgP.tiers[0].avR);
  assert.ok(lgP.tiers[0].avR > lgP.tiers[1].avR && lgP.tiers[1].avR > lgP.tiers[2].avR);

  const compactP = exp.sproutDeviceProfile(1360, 'compact');
  const detailP = exp.sproutDeviceProfile(1360, 'detail');
  assert.ok(compactP.tiers[0].avR < lgP.tiers[0].avR && lgP.tiers[0].avR <= detailP.tiers[0].avR);

  // 3. Ascending botanical layout (bottom root -> upward branches) across every viewport tier
  const sampleTree: PersonFixture[] = [
    { id: 'r1', name: 'Thiền Sư Nguyên Thiều', rank: 'Tổ', role: 'Khai sơn Tổ đình', born: '1648', died: '1728', place: 'Huế', gender: 'Tăng', leadDisciple: 'c1' },
    { id: 'c1', name: 'Thích Minh Hoằng', teacher: 'r1', role: 'Đại đệ tử', born: '1690', died: '1750', place: 'Chùa Từ Đàm', gender: 'Tăng' },
    { id: 'c2', name: 'Thích Minh Hải', teacher: 'r1', role: 'Khai sơn Chúc Thánh', born: '1670', died: '1746', place: 'Hội An', gender: 'Tăng' },
    { id: 'c3', name: 'Thích Minh Lượng', teacher: 'r1', role: 'Hoằng pháp', born: '1695', died: '1760', place: 'Gia Định', gender: 'Tăng' },
    { id: 'g1', name: 'Thích Thiệt Thành', teacher: 'c1', born: '1720', place: 'Huế', gender: 'Tăng' },
    { id: 'g2', name: 'Thích Thiệt Diệu', teacher: 'c1', born: '1724', place: 'Huế', gender: 'Ni' },
    { id: 'g3', name: 'Thích Thiệt Vinh', teacher: 'c2', born: '1715', place: 'Quảng Nam', gender: 'Tăng' },
    { id: 'g4', name: 'Thích Thiệt Pháp', teacher: 'c3', born: '1735', place: 'Gia Định', gender: 'Tăng' },
  ];
  setupSampleTree(ctx, sampleTree);
  ctx.visualizationMode = 'sprout';

  for (const vw of [375, 600, 900, 1360]) {
    const layout = exp.computeSproutTreeLayout({ viewportW: vw });
    assertNoHorizontalOverlapInRows(layout.geometry);

    const r1 = layout.geometry.get('r1')!;
    const c1 = layout.geometry.get('c1')!;
    const c2 = layout.geometry.get('c2')!;
    const c3 = layout.geometry.get('c3')!;
    const g1 = layout.geometry.get('g1')!;

    // Bottom-to-top ascending generation order
    assert.ok(layout.rowY[0] > layout.rowY[1] && layout.rowY[1] > layout.rowY[2], `Thứ tự hàng Đời phải đi từ dưới lên (${vw}px)`);
    assert.ok(r1.cy > c1.cy && c1.cy > g1.cy, `Thế hệ con cháu phải mọc lên trên sư phụ (${vw}px)`);
    assert.ok(Math.abs(c1.cy - c2.cy) < 1 && Math.abs(c2.cy - c3.cy) < 1, 'Các vị cùng đời phải nằm ngang hàng');

    // Root horizontally balanced above/below its first & last child stems
    const expectedMid = (c1.cx + c3.cx) / 2;
    assert.ok(Math.abs(r1.cx - expectedMid) < 1, `Thân gốc phải cân đối giữa nhánh trái-phải (${vw}px)`);

    // Render SVG at this viewport width
    ctx.window.innerWidth = vw;
    exp.renderAlternateTree(1000);
    const svgOut = cvEl.innerHTML;
    assert.ok(cvEl.classList.contains('is-sprout-tree'), '#cv phải gắn class is-sprout-tree');
    assert.ok(svgOut.includes('aria-label="Cây đâm chồi"'), 'SVG phải có aria-label Cây đâm chồi');
    assert.ok(svgOut.includes('class="sprout-root'), 'Phải dựng cụm rễ cho vị tổ gốc');
    assert.ok(svgOut.includes('class="edge sprout-stem'), 'Phải dựng cành nối hữu cơ sprout-stem');
    assert.ok(svgOut.includes('class="sprout-leaf'), 'Phải dựng lá non mọc dọc cành');
    assert.ok(svgOut.includes('class="sprout-tip"'), 'Các nhánh ngọn không có đệ tử phải có cặp chồi non');
    assert.ok(svgOut.includes('class="tg-hit"'), 'Phải có vùng chạm lớn cho nút thu/mở nhánh');
    assert.ok(svgOut.includes('class="node hnode snode stier-0'), 'Phải gắn class snode cho thẻ');
  }

  // 4. Multi-root + aggregate group + folded branch + gap edge check
  const forestPeople: PersonFixture[] = [
    { id: 'a0', name: 'Tổ Sư A', gender: 'Tăng' },
    { id: 'a1', name: 'Đệ Tử A1', teacher: 'a0', gender: 'Tăng' },
    { id: 'a2', name: 'Đệ Tử A2', teacher: 'a1', gender: 'Tăng' },
    { id: 'a3', name: 'Đệ Tử A3 (Ẩn)', teacher: 'a2', gender: 'Tăng' },
    { id: 'b0', name: 'Tổ Sư B', gender: 'Ni' },
    { id: 'b1', name: 'Đệ Tử B1', teacher: 'b0', gender: 'Ni' },
  ];
  const aggGroup: AggregateGroupFixture = {
    id: '__sibling_group__a1_Tăng',
    parentId: 'a1',
    gender: 'Tăng',
    children: [{ id: 'x1', name: 'X1' }, { id: 'x2', name: 'X2' }, { id: 'x3', name: 'X3' }],
    selectedId: '',
    d: 2,
    w: 200,
    isAggregate: true,
  };
  setupSampleTree(ctx, forestPeople, { collapsed: ['a2'], aggregateGroups: [aggGroup] });
  const forestLayout = exp.computeSproutTreeLayout({ viewportW: 390, density: 'compact' });
  assertNoHorizontalOverlapInRows(forestLayout.geometry);
  assert.ok(forestLayout.geometry.has(aggGroup.id), 'Nhóm đệ tử gom phải được bố trí trong cây đâm chồi');
  assert.equal(forestLayout.geometry.has('a3'), false, 'Đệ tử trong nhánh thu gọn phải được ẩn');

  ctx.window.innerWidth = 390;
  exp.renderAlternateTree(1200);
  const forestSvg = cvEl.innerHTML;
  assert.ok(forestSvg.includes('ssibling-group'), 'Phải dựng thẻ nhóm đệ tử ssibling-group');
  assert.ok(forestSvg.includes('class="tg is-folded'), 'Nút thu gọn nhánh phải hiển thị trạng thái is-folded');
  assert.equal(forestSvg.match(/<g class="sprout-root/g)?.length, 2, 'Mỗi vị tổ đầu dòng phải có một cụm rễ riêng');

  // 5. Empty state check
  setupSampleTree(ctx, []);
  exp.renderAlternateTree(0);
  assert.ok(cvEl.innerHTML.includes('Dòng này chưa có thành viên'));

  console.log('✓ Tất cả kiểm thử Cây Đâm Chồi (Đâm chồi) trên mọi thiết bị đều đạt.');
}

runTests();
