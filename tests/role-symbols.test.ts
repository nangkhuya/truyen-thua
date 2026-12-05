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
  status?: string;
  leadDisciple?: string;
  successorDisciple?: string;
  dharmaExpansionDisciples?: string[];
  links?: Array<{ t: string; to: string }>;
}

function relLuminance(hex: string): number {
  const clean = hex.replace('#', '');
  const [r, g, b] = [0, 2, 4].map((i) => {
    const v = parseInt(clean.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(hexA: string, hexB: string): number {
  const la = relLuminance(hexA);
  const lb = relLuminance(hexB);
  const hi = Math.max(la, lb);
  const lo = Math.min(la, lb);
  return (hi + 0.05) / (lo + 0.05);
}

function circlesOverlap(
  ax: number,
  ay: number,
  ar: number,
  bx: number,
  by: number,
  br: number,
  minGap = 0.5,
): boolean {
  return Math.hypot(ax - bx, ay - by) < ar + br + minGap;
}

function circleIntersectsBox(
  cx: number,
  cy: number,
  r: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
): boolean {
  const nearX = Math.max(x0, Math.min(cx, x1));
  const nearY = Math.max(y0, Math.min(cy, y1));
  return Math.hypot(cx - nearX, cy - nearY) < r - 0.1;
}

function loadSymbolEnv() {
  const html = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
  const match = html.match(/<script type="text\/plain" id="tt-main">([\s\S]*?)<\/script>/);
  assert.ok(match && match[1], 'Không tìm thấy #tt-main trong index.html');
  const src = match[1];
  assert.doesNotThrow(() => new Function(src), '#tt-main phải biên dịch JS sạch không lỗi cú pháp');

  const layoutSlice = extractSlice(src, 'function horizontalDeviceBucket(', '\nfunction draw(){');
  const nwSlice = extractSlice(src, 'function nw(p){', '\n/* === TREE LAYOUT:');
  const renderVizSlice = extractSlice(src, 'function renderVizNode(', '\nfunction filteredVizPeople(){');
  const roleDefsSlice = extractSlice(src, 'const LOTUS=w=>', '\nlet _genCtrlIdxRef=');
  const exportSlice = extractSlice(src, 'function svgForExport(){', '\nasync function svgToCanvas(');

  let people: PersonFixture[] = [];
  let byMap = new Map<string, PersonFixture>();
  let genMap = new Map<string, number>();

  const cvEl = {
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

  const ctx = vm.createContext({
    window: { innerWidth: 1280 },
    document: {
      body: { classList: { contains: () => false } },
      documentElement: { dataset: { theme: 'light' } },
    },
    EMPTY_SET: new Set<string>(),
    EMPTY_ARRAY: [] as unknown[],
    GC: ['#733814', '#C47760', '#E4AE77', '#2f7a57', '#2b6cb0'],
    _widthCache: new Map<string, number>(),
    _peopleById: null as Map<string, PersonFixture> | null,
    get P() {
      return people;
    },
    set P(next: PersonFixture[]) {
      people = next;
      ctx._peopleById = null;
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
    aggregateGroups: [] as unknown[],
    aggregateGroupById: new Map(),
    aggregateGroupsByParent: new Map(),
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
    $: (s: string) => (s === '#cv' ? cvEl : s === '#st' ? { textContent: '' } : null),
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
    match: () => false,
    selectedRelationContext: () => ({ ids: new Set(), primaryEdges: new Set(), secondaryEdges: new Set() }),
    lineageRoute: () => new Set(),
    displayDescSet: () => new Set<string>(),
    visualNodeColor: (_p: PersonFixture, d: number) => (d === 0 ? '' : ['#2f7a57', '#2b6cb0', '#b86b11'][d % 3]),
    vizDisplayName: (p: PersonFixture) => (p.rank ? `${p.rank}. ${p.name}` : p.name),
    rankPrefix: (p: PersonFixture) => (p.rank ? `${p.rank}. ` : ''),
    rankTxt: (p: PersonFixture) => p.rank || '',
    yrs: (p: PersonFixture) => [p.born, p.died].filter(Boolean).join(' – '),
    nodeResidence: (p: PersonFixture) => p.place || '',
    computeBranchAssignment: () => ({ branchByKey: new Map(), personBranchKey: new Map() }),
    profileCompletion: () => ({ pct: 80, tier: 'high', title: '80%' }),
    inverseRelationLabel: (t: string) => t,
    getIndex: () => ({ maxGen: Math.max(0, ...Array.from(genMap.values())) }),
    updateZoom: () => {},
    updateUndoBtns: () => {},
    updatePathButton: () => {},
    updateNavMap: () => {},
    updateGenerationRail: () => {},
    updateGenerationWindowControls: () => {},
    updateSiblingGroupThresholdControl: () => {},
  });

  vm.runInContext(
    `${roleDefsSlice}\n${nwSlice}\n${renderVizSlice}\n${layoutSlice}\nthis.__exports = { LOTUS, roleBadge, roleSlotIcon, roleSlotBadge, nw, renderVizNode, computeHorizontalTreeLayout, renderHorizontalNode, computeSproutTreeLayout, renderSproutNode, renderAlternateTree };`,
    ctx,
  );

  return { html, src, exportSlice, ctx, cvEl, exp: ctx.__exports as Record<string, any> };
}

function setupTree(ctx: vm.Context, peopleList: PersonFixture[]) {
  ctx.P = peopleList;
  const maxGen = Math.max(0, ...peopleList.map((p) => ctx.gen(p) as number));
  ctx.displayRows = Array.from({ length: maxGen + 1 }, (_, i) => ({ from: i, to: i, label: `Đời ${i + 1}` }));
  ctx.shownPeople = peopleList;
  const kids = new Map<string, PersonFixture[]>();
  const parents = new Map<string, string>();
  peopleList.forEach((p) => {
    const pid = p.teacher || '';
    parents.set(p.id, pid);
    const list = kids.get(pid) || [];
    list.push(p);
    kids.set(pid, list);
  });
  ctx.visualKidsMap = kids;
  ctx.visualParentMap = parents;
  const pos: Record<string, { cx: number; w: number; d: number }> = {};
  peopleList.forEach((p, idx) => {
    pos[p.id] = { cx: idx * 220, w: 190, d: ctx.gen(p) as number };
  });
  ctx.pos = pos;
}

function parseBadgesAndLotus(svgStr: string) {
  const badges: Array<{ cx: number; cy: number; r: number }> = [];
  const badgeRe = /class="(?:lead-badge|role-badge)"[^>]*transform="translate\(([^,]+),([^)]+)\)(?:\s*scale\(([^)]+)\))?"/g;
  let m: RegExpExecArray | null;
  while ((m = badgeRe.exec(svgStr)) !== null) {
    const scale = m[3] ? Number(m[3]) : 1;
    badges.push({ cx: Number(m[1]), cy: Number(m[2]), r: 9 * scale });
  }
  const lotusRe = /class="hnode-lotus" transform="translate\(([^,]+),([^)]+)\)\s*scale\(([^)]+)\)"/;
  const lm = lotusRe.exec(svgStr);
  const lotus = lm
    ? { cx: Number(lm[1]), cy: Number(lm[2]), rx: 13 * Number(lm[3]), topOffset: 23 * Number(lm[3]) }
    : null;
  return { badges, lotus };
}

function runTests() {
  const { html, src, exportSlice, ctx, cvEl, exp } = loadSymbolEnv();

  // 1. Bright unified palette & WCAG AAA contrast on light & dark surfaces
  assert.ok(contrastRatio('#FDE047', '#422006') >= 10, 'Huy hiệu Đại đệ tử (#FDE047 / #422006) phải đạt độ tương phản >= 10:1');
  assert.ok(contrastRatio('#6EE7B7', '#064E3B') >= 4.5, 'Huy hiệu Đệ tử kế thế (#6EE7B7 / #064E3B) phải đạt độ tương phản >= 4.5:1');
  assert.ok(contrastRatio('#7DD3FC', '#0C4A6E') >= 4.5, 'Huy hiệu Mở rộng Pháp mạch (#7DD3FC / #0C4A6E) phải đạt độ tương phản >= 4.5:1');

  // 2. Synchronization across Legend, #pn Panel, Tree CSS & SVG Export
  assert.equal(html.includes('🏆'), false, 'Không còn emoji cúp 🏆 thiếu đồng bộ trong chú giải hay panel');
  assert.ok(html.includes('id="legendSuccessorIcon" class="legend-badge successor"'), 'Chú giải phải dùng #legendSuccessorIcon đồng bộ SVG');
  assert.ok(html.includes('id="legendExpansionIcon" class="legend-badge expansion"'), 'Chú giải phải dùng #legendExpansionIcon đồng bộ SVG');
  assert.ok(src.includes("roleSlotBadge('lead')"), 'Vùng thả Đại đệ tử phải dùng roleSlotBadge("lead")');
  assert.ok(src.includes("roleSlotBadge('successor')"), 'Vùng thả Đệ tử kế thế phải dùng roleSlotBadge("successor")');
  assert.ok(src.includes("roleSlotBadge('expansion')"), 'Vùng thả Mở rộng Pháp mạch phải dùng roleSlotBadge("expansion")');
  assert.ok(src.includes("roleSlotIcon('successor')"), 'Thẻ đệ tử trong #pn và chú giải phải dùng chung roleSlotIcon("successor")');
  assert.ok(src.includes("roleSlotIcon('expansion')"), 'Thẻ đệ tử trong #pn và chú giải phải dùng chung roleSlotIcon("expansion")');

  for (const needle of [
    '.lead-badge circle{fill:#FDE047;stroke:var(--card);stroke-width:2.1}',
    '.role-badge[data-kind="successor"] circle{fill:#6EE7B7}',
    '.role-badge[data-kind="expansion"] circle{fill:#7DD3FC}',
    '.legend-badge.lead{background:#FDE047;color:#422006',
    '.legend-badge.successor{background:#6EE7B7;color:#064E3B',
    '.legend-badge.expansion{background:#7DD3FC;color:#0C4A6E',
    'aside#pn .pn-role-tag{display:inline-flex;align-items:center;justify-content:center;width:19px;height:19px;flex:none;border-radius:50%;font-size:10.5px;font-weight:800;line-height:1;background:#FDE047;color:#422006',
    'aside#pn .pn-role-tag.is-succ{background:#6EE7B7;color:#064E3B',
    'aside#pn .pn-role-tag.is-exp{background:#7DD3FC;color:#0C4A6E',
  ]) {
    assert.ok(html.includes(needle), `Thiếu CSS đồng bộ màu sáng cho ${needle}`);
  }
  for (const expNeedle of [
    '.lead-badge circle{fill:#FDE047;stroke:${card};stroke-width:2.1}',
    '.role-badge[data-kind="successor"] circle{fill:#6EE7B7}',
    '.role-badge[data-kind="expansion"] circle{fill:#7DD3FC}',
    '.node.hnode .lead-badge circle{fill:#FDE047;stroke:${card};stroke-width:2.1}',
    '.node.hnode .role-badge[data-kind="successor"] circle{fill:#6EE7B7}',
    '.node.hnode .role-badge[data-kind="expansion"] circle{fill:#7DD3FC}',
  ]) {
    assert.ok(exportSlice.includes(expNeedle), `svgForExport() phải giữ style đồng bộ: ${expNeedle}`);
  }

  // Test fixture tree covering short & long names, 1/2/3 simultaneous badges + deceased lotus + children vs terminal tip
  const testTree: PersonFixture[] = [
    {
      id: 't0',
      name: 'Tổ Khai Sơn',
      rank: 'HT',
      born: '1880',
      died: '1950',
      gender: 'Tăng',
      leadDisciple: 'c3',
      successorDisciple: 'c3',
      dharmaExpansionDisciples: ['c3', 'c2'],
    },
    { id: 'c1', name: 'An', teacher: 't0', born: '1910', died: '1980', gender: 'Tăng', leadDisciple: 'g1', successorDisciple: 'g1', dharmaExpansionDisciples: ['g1'] },
    { id: 'c2', name: 'Thích Minh Hải', teacher: 't0', born: '1912', died: '1988', gender: 'Tăng' },
    { id: 'c3', name: 'Thích Trừng Giác', rank: 'HT', teacher: 't0', born: '1944', died: '2023', place: 'Chùa Linh Phong', gender: 'Tăng', leadDisciple: 'g2', successorDisciple: 'g2', dharmaExpansionDisciples: ['g2'] },
    { id: 'g1', name: 'Bình', teacher: 'c1', born: '1940', died: '2010', gender: 'Tăng' },
    { id: 'g2', name: 'Thích Quảng Độ Viện Chủ Tổ Đình', teacher: 'c3', born: '1970', died: '2024', place: 'Chùa Giác Nguyên', gender: 'Ni' },
  ];
  setupTree(ctx, testTree);

  // 3. Sprout tree: zero overlap between badges, avatar, .tg, .sprout-tip, name text, and deceased lotus across all buckets & densities
  for (const vw of [375, 600, 900, 1360]) {
    for (const density of ['compact', 'photo', 'detail']) {
      ctx.window.innerWidth = vw;
      ctx.activeCardDensity = density;
      ctx.visualizationMode = 'sprout';
      const layout = exp.computeSproutTreeLayout({ viewportW: vw, density, showProgress: true });
      for (const p of testTree) {
        const g = layout.geometry.get(p.id)!;
        const m = g.metrics;
        const hasKids = (ctx.visualKidsMap.get(p.id)?.length || 0) > 0;
        const svg = exp.renderSproutNode(p, ctx.pos[p.id], g, { density, showProg: true, isTerminalTip: !hasKids });
        const { badges, lotus } = parseBadgesAndLotus(svg);

        // Badges must not overlap each other, avatar outer rim, .tg / .sprout-tip, or name top
        for (let i = 0; i < badges.length; i++) {
          const b = badges[i];
          if (i > 0) {
            assert.equal(circlesOverlap(badges[i - 1].cx, badges[i - 1].cy, badges[i - 1].r, b.cx, b.cy, b.r, 0.2), false, `Sprout badges chồng nhau (${vw}/${density}/${p.id})`);
          }
          assert.equal(
            circlesOverlap(b.cx, b.cy, b.r, m.avCx, m.avCy, m.outerR, 1.5),
            false,
            `Sprout badge đè vòng avatar (${vw}/${density}/${p.id})`,
          );
          // .tg is centered at (avCx, 5) with r=9.5; .sprout-tip spans x=[avCx-8.2, avCx+8.2], y=[1.8, 9]
          if (hasKids) {
            assert.equal(
              circlesOverlap(b.cx, b.cy, b.r, m.avCx, 5, 9.5, 1.0),
              false,
              `Sprout badge đè nút thu gọn .tg (${vw}/${density}/${p.id})`,
            );
          } else {
            assert.equal(
              circleIntersectsBox(b.cx, b.cy, b.r, m.avCx - 8.2, 1.8, m.avCx + 8.2, 9),
              false,
              `Sprout badge đè chồi non ngọn (${vw}/${density}/${p.id})`,
            );
          }
          assert.ok(b.cy + b.r < m.nameTop - m.spec.nameSize * 0.8, `Sprout badge đè chữ tên (${vw}/${density}/${p.id})`);
        }
        if (lotus) {
          assert.equal(
            circlesOverlap(lotus.cx, lotus.cy, 9.5, m.avCx, m.avCy, m.outerR, 1.0),
            false,
            `Sprout hoa sen viên tịch đè vòng avatar (${vw}/${density}/${p.id})`,
          );
          if (hasKids) {
            assert.equal(
              circlesOverlap(lotus.cx, lotus.cy, 9.5, m.avCx, 5, 9.5, 1.0),
              false,
              `Sprout hoa sen viên tịch đè nút .tg (${vw}/${density}/${p.id})`,
            );
          }
          assert.ok(lotus.cy + 8.5 < m.nameTop - m.spec.nameSize * 0.8, `Sprout hoa sen đè tên (${vw}/${density}/${p.id})`);
        }
      }
    }
  }

  // 4. Horizontal tree: zero overlap in Tier 0 (top avatar) and Tier 1/2 (inline badge header above nameLines + lotus top-right)
  for (const vw of [375, 600, 900, 1360]) {
    for (const density of ['compact', 'photo', 'detail']) {
      ctx.window.innerWidth = vw;
      ctx.activeCardDensity = density;
      ctx.visualizationMode = 'horizontal';
      const layout = exp.computeHorizontalTreeLayout({ viewportW: vw, density, showProgress: true });
      for (const p of testTree) {
        const g = layout.geometry.get(p.id)!;
        const m = g.metrics;
        const svg = exp.renderHorizontalNode(p, ctx.pos[p.id], g, { density, showProg: true });
        const { badges, lotus } = parseBadgesAndLotus(svg);

        for (let i = 0; i < badges.length; i++) {
          const b = badges[i];
          if (i > 0) {
            assert.equal(circlesOverlap(badges[i - 1].cx, badges[i - 1].cy, badges[i - 1].r, b.cx, b.cy, b.r, 0.2), false, `Horizontal badges chồng nhau (${vw}/${density}/${p.id})`);
          }
          assert.equal(
            circlesOverlap(b.cx, b.cy, b.r, m.avCx, m.avCy, m.outerR, 1.0),
            false,
            `Horizontal badge đè vòng avatar (${vw}/${density}/${p.id})`,
          );
          assert.ok(b.cy + b.r <= m.nameTop - m.spec.nameSize * 0.65, `Horizontal badge đè tên (${vw}/${density}/${p.id})`);
          if (lotus && m.tier > 0) {
            assert.ok(b.cx + b.r < lotus.cx - lotus.rx + 0.5, `Horizontal tier ${m.tier} badge chạm hoa sen (${vw}/${density}/${p.id})`);
          }
        }
        if (lotus) {
          assert.equal(
            circlesOverlap(lotus.cx, lotus.cy, 9.5, m.avCx, m.avCy, m.outerR, 0.5),
            false,
            `Horizontal hoa sen đè vòng avatar (${vw}/${density}/${p.id})`,
          );
        }
      }
    }
  }

  // 5. Vertical / Fan tree cards (renderVizNode): standard (H=94) & compact (H=60)
  for (const density of ['compact', 'photo', 'detail']) {
    ctx.activeCardDensity = density;
    ctx.H = density === 'compact' ? 60 : 94;
    ctx.showProgress = true;
    ctx._widthCache.clear();
    for (const p of testTree) {
      const w = exp.nw(p);
      const isCompact = density === 'compact';
      const svg = exp.renderVizNode(p, { cx: 0, w, d: ctx.gen(p) }, 0, 0, w, ctx.H, {});
      const { badges } = parseBadgesAndLotus(svg);
      const avCx = isCompact ? 20 : 30;
      const avCy = isCompact ? ctx.H / 2 + 3 : 46;
      const avR = isCompact ? 12 : 19;
      const nameYMatch = svg.match(/class="nm" x="([^"]+)" y="([^"]+)"/);
      assert.ok(nameYMatch, 'renderVizNode phải xuất tên');
      const textX = Number(nameYMatch[1]);
      const nameY = Number(nameYMatch[2]);

      for (let i = 0; i < badges.length; i++) {
        const b = badges[i];
        if (i > 0) {
          assert.equal(circlesOverlap(badges[i - 1].cx, badges[i - 1].cy, badges[i - 1].r, b.cx, b.cy, b.r, 0.2), false, `Tree badge chồng nhau (${density}/${p.id})`);
        }
        assert.equal(circlesOverlap(b.cx, b.cy, b.r, avCx, avCy, avR, 1.0), false, `Tree badge đè avatar (${density}/${p.id})`);
        if (isCompact) {
          assert.ok(b.cx + b.r < textX - 0.5, `Tree compact badge đè tên (${p.id}: badge right=${b.cx + b.r}, textX=${textX})`);
        } else {
          assert.ok(b.cy + b.r < nameY - 10, `Tree standard badge đè tên (${p.id}: badge bottom=${b.cy + b.r}, nameTop~=${nameY - 10})`);
        }
      }
      if (p.died) {
        const lotusMatch = svg.match(/transform="translate\(([^,]+),34\)"><title>Đã viên tịch/);
        assert.ok(lotusMatch, `Vị đã viên tịch ${p.id} phải có LOTUS`);
        const lotusLeft = Number(lotusMatch[1]) - 13;
        assert.ok(lotusLeft >= textX + 20, `LOTUS không được che mất vùng tên (${density}/${p.id})`);
      }
    }
  }

  // Render full SVG smoke check
  ctx.visualizationMode = 'sprout';
  ctx.activeCardDensity = 'photo';
  ctx.window.innerWidth = 1280;
  exp.renderAlternateTree(1000);
  assert.ok(cvEl.innerHTML.includes('class="lead-badge"'));
  assert.ok(cvEl.innerHTML.includes('data-kind="successor"'));
  assert.ok(cvEl.innerHTML.includes('data-kind="expansion"'));

  console.log('✓ Tất cả kiểm thử đồng bộ ký hiệu sáng & không che khuất trên mọi sơ đồ đều đạt.');
}

runTests();
