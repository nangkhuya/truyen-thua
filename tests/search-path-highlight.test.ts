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

class ClassListStub {
  private set = new Set<string>();
  constructor(initial = '') {
    initial
      .split(/\s+/)
      .filter(Boolean)
      .forEach((cls) => this.set.add(cls));
  }
  add(...tokens: string[]): void {
    tokens.forEach((t) => this.set.add(t));
  }
  remove(...tokens: string[]): void {
    tokens.forEach((t) => this.set.delete(t));
  }
  contains(token: string): boolean {
    return this.set.has(token);
  }
  toggle(token: string, force?: boolean): boolean {
    const next = typeof force === 'boolean' ? force : !this.set.has(token);
    if (next) this.set.add(token);
    else this.set.delete(token);
    return next;
  }
}

interface ElementStub {
  dataset: Record<string, string>;
  classList: ClassListStub;
  previousElementSibling: ElementStub | null;
  scrolled: boolean;
  scrollIntoView: () => void;
}

function makeEl(classes: string, dataset: Record<string, string>, prev: ElementStub | null = null): ElementStub {
  return {
    dataset,
    classList: new ClassListStub(classes),
    previousElementSibling: prev,
    scrolled: false,
    scrollIntoView() {
      this.scrolled = true;
    },
  };
}

function runTests(): void {
  const html = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
  const match = html.match(/<script type="text\/plain" id="tt-main">([\s\S]*?)<\/script>/);
  assert.ok(match && match[1], 'Không tìm thấy #tt-main trong index.html');
  const src = match[1];

  const people = [
    { id: 'p1', name: 'Tổ Khai Sơn', place: 'Tổ Đình A', gen: 0 },
    { id: 'p2', name: 'Sư Ông Minh Đức', teacher: 'p1', place: 'Chùa B', gen: 1 },
    { id: 'p3', name: 'Thầy Tâm An', teacher: 'p2', place: 'Chùa C', gen: 2 },
    { id: 'p4', name: 'Sư Huynh Tịnh Độ', teacher: 'p2', place: 'Chùa D', gen: 2 },
  ];
  const byMap = new Map(people.map((p) => [p.id, p]));

  let passed = 0;
  const test = (name: string, fn: () => void) => {
    fn();
    console.log(`PASS: ${name}`);
    passed += 1;
  };

  test('1. #tt-main biên dịch hợp lệ và CSS/3D/tìm kiếm có đầy đủ quy tắc .route', () => {
    assert.doesNotThrow(() => new Function(src));
    assert.match(html, /\.node\.route rect/);
    assert.match(html, /\.node\.sel\.route rect/);
    assert.match(html, /\.node\.search-dim:not\(\.sel\):not\(\.hit\):not\(\.route\)/);
    assert.match(html, /\.edge\.route\{/);
    assert.match(html, /\.edge\.search-dim:not\(\.route\)/);
    assert.match(html, /\.node\.hnode\.route \.hnode-bg/);
    assert.match(html, /\.sprout-stem\.route[^{]*\{/);
    assert.match(html, /\.sprout-leaf\.route \.sprout-leaf-blade/);
    assert.match(html, /\.sprout-root\.route[^{]*\{/);
    assert.match(html, /#navSvg \.nav-node\.route/);
    assert.match(html, /#navSvg \.nav-edge\.route/);
    assert.match(html, /body\.old-mode \.node\.route rect/);
    assert.match(html, /body\.mint-mode \.node\.route rect/);
    assert.match(html, /body\.clean-mode \.node\.route rect/);
    assert.match(src, /data-search-person=/);
    assert.match(src, /routeIds=\(typeof pathMode!=='undefined'&&pathMode&&sel&&typeof lineageRoute==='function'\)\?lineageRoute\(sel\):null/);
  });

  test('2. showSearchPerson & openSearchProfile bật pathMode, mở nhánh tổ tiên bị thu gọn và giữ mạch truyền không bị search-dim', () => {
    const lineageRouteSlice = extractSlice(src, 'function lineageRoute(id)', 'function advancedVisibleIds()');
    const searchSlice = extractSlice(src, 'function updateSearchHighlights(options={})', 'function updateNavViewport()');
    const applyRelSlice = extractSlice(src, 'function applyRelationHighlight()', 'function updateNavViewport()');
    const navMapSlice = extractSlice(src, 'function updateNavMap(rebuild=true)', 'const clip=');

    const nodes: ElementStub[] = [];
    const edges: ElementStub[] = [];
    const leaves: ElementStub[] = [];
    const roots: ElementStub[] = [];
    const navNodes: ElementStub[] = [];
    const navEdges: ElementStub[] = [];

    const rebuildDomFromState = (ctxObj: Record<string, unknown>) => {
      const selId = ctxObj.sel ? String(ctxObj.sel) : '';
      const activePath = Boolean(ctxObj.pathMode && selId);
      const route = activePath ? (ctxObj.lineageRoute as (id: string) => Set<string>)(selId) : new Set<string>();
      const query = String(ctxObj.q || '').trim();
      const hits = new Set(query ? people.filter((p) => (ctxObj.match as (x: typeof p) => boolean)(p)).map((p) => p.id) : []);

      nodes.length = 0;
      edges.length = 0;
      leaves.length = 0;
      roots.length = 0;
      for (const p of people) {
        const onRoute = route.has(p.id);
        const isHit = hits.has(p.id);
        const dim = Boolean(query && !isHit && !onRoute && p.id !== selId);
        nodes.push(
          makeEl(
            `node ${p.id === selId ? 'sel' : ''} ${onRoute ? 'route' : ''} ${isHit ? 'hit' : ''} ${dim ? 'search-dim' : ''}`,
            { id: p.id },
          ),
        );
        if (p.teacher) {
          const edgeRoute = onRoute && route.has(p.teacher);
          const edgeMatch = Boolean(query && isHit && hits.has(p.teacher));
          const edgeDim = Boolean(query && !edgeMatch && !edgeRoute);
          edges.push(
            makeEl(
              `edge ${edgeRoute ? 'route' : ''} ${edgeDim ? 'search-dim' : ''}`,
              { parentId: p.teacher, childId: p.id },
            ),
          );
          leaves.push(
            makeEl(
              `sprout-leaf ${edgeRoute ? 'route' : ''} ${edgeDim ? 'search-dim' : ''}`,
              { parentId: p.teacher, childId: p.id },
            ),
          );
        } else {
          roots.push(makeEl(`sprout-root ${onRoute ? 'route' : ''} ${dim ? 'search-dim' : ''}`, { rootId: p.id }));
        }
      }
    };

    const parseNavMarkup = (htmlStr: string) => {
      navNodes.length = 0;
      navEdges.length = 0;
      for (const m of htmlStr.matchAll(/<line class="([^"]+)" data-parent-id="([^"]*)" data-child-id="([^"]*)"/g)) {
        navEdges.push(makeEl(m[1], { parentId: m[2], childId: m[3] }));
      }
      for (const m of htmlStr.matchAll(/<rect class="([^"]+)" data-id="([^"]*)"/g)) {
        navNodes.push(makeEl(m[1], { id: m[2] }));
      }
    };

    const searchResultsEl = { hidden: true, innerHTML: '', style: {} as Record<string, string> };
    const statusEl = { textContent: '' };
    const searchInputEl = { placeholder: '' };
    const navMapPanel = { hidden: true, style: {} as Record<string, string> };
    let navSvgInner = '';

    const cvEl = {
      scrollLeft: 0,
      scrollTop: 0,
      clientWidth: 1000,
      clientHeight: 700,
      scrollCalls: 0,
      scrollTo() {
        this.scrollCalls += 1;
      },
      querySelector(selStr: string) {
        if (selStr === 'svg') return { viewBox: { baseVal: { width: 1000, height: 800 } } };
        const nodeMatch = selStr.match(/^\.node\[data-id="([^"]+)"\]$/);
        if (nodeMatch) return nodes.find((n) => n.dataset.id === nodeMatch[1]) || null;
        return null;
      },
      querySelectorAll(selStr: string) {
        if (selStr === '.node') return nodes;
        if (selStr === '.edge[data-child-id]') return edges;
        if (selStr === '.sprout-leaf[data-child-id]') return leaves;
        if (selStr === '.sprout-root[data-root-id]') return roots;
        if (selStr === '#cv .node') return nodes;
        if (selStr === '#cv .node.sel') return nodes.filter((n) => n.classList.contains('sel'));
        return [];
      },
    };

    const navEl = {
      viewBox: { baseVal: { width: 1000, height: 800 } },
      setAttribute: () => {},
      querySelector: () => null,
      querySelectorAll(selStr: string) {
        if (selStr === '.nav-node') return navNodes;
        if (selStr === '.nav-edge') return navEdges;
        return [];
      },
      set innerHTML(val: string) {
        navSvgInner = val;
        parseNavMarkup(val);
      },
      get innerHTML() {
        return navSvgInner;
      },
    };

    const pnEl = { classList: new ClassListStub(), getBoundingClientRect: () => ({ width: 320 }) };

    let drawCalls = 0;
    let panelCalls = 0;
    let pathBtnCalls = 0;
    let vizChanges: string[] = [];

    const ctx = vm.createContext({
      P: people,
      cur: 'l1',
      q: 'tâm an',
      sel: null,
      ed: null,
      photo: null,
      pathMode: false,
      visualizationMode: 'table',
      miniMapVisible: true,
      innerWidth: 1280,
      zoom: 1,
      L: 40,
      H: 60,
      GY: 50,
      col: new Set(['p1', 'p2']),
      foldRanges: [[2, 2]],
      peerFolds: { 2: 'p4' } as Record<number, string>,
      expandedGroupedChild: {} as Record<string, string>,
      siblingGroupThreshold: 2,
      groupHoanTucBranches: false,
      aggregateGroups: [],
      shownPeople: people,
      pos: {
        p1: { d: 0, cx: 200, w: 120 },
        p2: { d: 1, cx: 200, w: 120 },
        p3: { d: 2, cx: 140, w: 120 },
        p4: { d: 2, cx: 280, w: 120 },
      },
      rowOfGen: new Map([
        [0, 0],
        [1, 1],
        [2, 2],
      ]),
      visualParentMap: new Map([
        ['p2', 'p1'],
        ['p3', 'p2'],
        ['p4', 'p2'],
      ]),
      advFilter: { old: true },
      generationWindow: { from: '1', to: '2' },
      branchWindowId: 'p4',
      EMPTY_SET: new Set<string>(),
      EMPTY_ARRAY: [] as unknown[],
      CSS: { escape: (s: string) => s },
      displayParentId: (p: { teacher?: string }) => p.teacher || '',
      displayKidsRef: (id: string) => people.filter((p) => p.teacher === id),
      gen: (p: { gen: number }) => p.gen,
      by: (id: string) => byMap.get(String(id)) || null,
      match: (p: { id: string; name: string }) => {
        const query = String((ctx as { q: string }).q || '').trim().toLowerCase();
        return query ? p.name.toLowerCase().includes(query) : false;
      },
      searchResultGroups: () => ({
        direct: [people[2]],
        otherMatches: [],
        relatedGroups: { teachers: [], fellows: [], disciples: [], other: [] },
        related: [],
        temples: [],
        hermitages: [],
        hometowns: [],
        countries: [],
        entityTotal: 0,
        peopleTotal: 1,
        total: 1,
      }),
      selectedRelationContext: (id: string | null) => ({
        ids: id ? new Set([id]) : new Set(),
        primaryEdges: new Set(),
        secondaryEdges: new Set(),
      }),
      createEmptyAdvFilter: () => ({}),
      hasAdvancedFilter: () => false,
      matchesAdvanced: () => true,
      getIndex: () => ({ maxGen: 2 }),
      visualNodeColor: () => '#733814',
      rowIdxOfGen: (d: number) => d,
      isYishiTreePlacement: () => false,
      resolveDiscipleLineageState: () => ({ isFormer: false }),
      rankPrefix: () => '',
      profileProgressMarkup: () => '',
      full: () => '',
      esc: (s: unknown) => String(s ?? ''),
      saveFoldState: () => {},
      savePeerFoldState: () => {},
      displayDescSet: () => new Set(),
      renderVisualizationPanel: () => {},
      syncGraph3DHighlight: () => {},
      focusGraph3DNode: () => {},
      panel: () => {
        panelCalls += 1;
      },
      updatePathButton: () => {
        pathBtnCalls += 1;
      },
      updateNavViewport: () => {},
      setVisualizationMode: (m: string) => {
        vizChanges.push(m);
        (ctx as { visualizationMode: string }).visualizationMode = m;
        rebuildDomFromState(ctx);
      },
      draw: () => {
        drawCalls += 1;
        rebuildDomFromState(ctx);
      },
      open: (id: string) => {
        (ctx as { sel: string }).sel = id;
        (ctx as { ed: unknown }).ed = null;
        (ctx as { photo: unknown }).photo = null;
        (ctx as { draw: () => void }).draw();
        (ctx as { panel: () => void }).panel();
        (ctx as { updatePathButton: () => void }).updatePathButton();
        (ctx as { updateNavMap: (rebuild?: boolean) => void }).updateNavMap(false);
      },
      $: (selStr: string) => {
        if (selStr === '#cv') return cvEl;
        if (selStr === '#searchResults') return searchResultsEl;
        if (selStr === '#q') return searchInputEl;
        if (selStr === '#st') return statusEl;
        if (selStr === '#navMap') return navMapPanel;
        if (selStr === '#navSvg') return navEl;
        if (selStr === '#pn') return pnEl;
        if (selStr === '.app-header') return { getBoundingClientRect: () => ({ bottom: 56 }) };
        return null;
      },
      document: {
        querySelectorAll(selStr: string) {
          if (selStr === '#cv .node') return nodes;
          if (selStr === '#cv .node.sel') return nodes.filter((n) => n.classList.contains('sel'));
          if (selStr === '#cv .edge[data-child-id]') return edges;
          if (selStr === '#cv .sprout-leaf[data-child-id]') return leaves;
          if (selStr === '#cv .sprout-root[data-root-id]') return roots;
          if (selStr === '#cv .xl[data-rel-from]') return [];
          if (selStr === '#cv .rel-label') return [];
          return [];
        },
      },
    });

    vm.runInContext(
      `${lineageRouteSlice}\n${searchSlice}\n${navMapSlice}\nthis.exports = { showSearchPerson, openSearchProfile, updateSearchHighlights, applyRelationHighlight, updateNavMap, lineageRoute };`,
      ctx,
    );

    const exp = ctx.exports as {
      showSearchPerson: (id: string) => void;
      openSearchProfile: (id: string) => void;
      updateSearchHighlights: (opts?: { hideResults?: boolean }) => void;
      applyRelationHighlight: () => void;
      updateNavMap: (rebuild?: boolean) => void;
      lineageRoute: (id: string) => Set<string>;
    };

    // Action 1: Click search result while in 'table' mode and with collapsed ancestors / folds
    exp.showSearchPerson('p3');

    assert.equal(ctx.pathMode, true, 'pathMode phải tự bật khi bấm kết quả tìm kiếm');
    assert.equal(ctx.sel, 'p3');
    assert.deepEqual(vizChanges, ['tree'], 'Chế độ bảng phải tự chuyển về cây sơ đồ');
    assert.equal(ctx.col.size, 0, 'Các tổ tiên thu gọn dọc đường truyền phải được mở');
    assert.equal(ctx.foldRanges.length, 0, 'Khoảng đời thu gọn chứa đường truyền phải được mở');
    assert.equal(ctx.peerFolds[2], undefined, 'Thu gọn cùng đời trên đường truyền phải được mở');

    // Verify search result cards include data-search-person attribute for card clicks
    assert.ok(searchResultsEl.innerHTML.includes('data-search-person="p3"'));

    // Verify nodes on route (p1, p2, p3) have .route and NOT .search-dim while search query is active
    const nodeById = (id: string) => nodes.find((n) => n.dataset.id === id)!;
    assert.equal(nodeById('p1').classList.contains('route'), true);
    assert.equal(nodeById('p1').classList.contains('search-dim'), false);
    assert.equal(nodeById('p2').classList.contains('route'), true);
    assert.equal(nodeById('p2').classList.contains('search-dim'), false);
    assert.equal(nodeById('p3').classList.contains('route'), true);
    assert.equal(nodeById('p3').classList.contains('sel'), true);
    assert.equal(nodeById('p3').classList.contains('search-dim'), false);
    // Sibling p4 is NOT on route and NOT a search hit -> dimmed
    assert.equal(nodeById('p4').classList.contains('route'), false);
    assert.equal(nodeById('p4').classList.contains('search-dim'), true);

    // Verify edges & sprout leaves along ancestor route (p1->p2, p2->p3) are .route and NOT .search-dim
    const edgeByChild = (cid: string) => edges.find((e) => e.dataset.childId === cid)!;
    assert.equal(edgeByChild('p2').classList.contains('route'), true);
    assert.equal(edgeByChild('p2').classList.contains('search-dim'), false);
    assert.equal(edgeByChild('p3').classList.contains('route'), true);
    assert.equal(edgeByChild('p3').classList.contains('search-dim'), false);
    assert.equal(edgeByChild('p4').classList.contains('route'), false);
    assert.equal(edgeByChild('p4').classList.contains('search-dim'), true);

    const leafByChild = (cid: string) => leaves.find((l) => l.dataset.childId === cid)!;
    assert.equal(leafByChild('p2').classList.contains('route'), true);
    assert.equal(leafByChild('p2').classList.contains('search-dim'), false);
    assert.equal(leafByChild('p3').classList.contains('route'), true);
    assert.equal(leafByChild('p3').classList.contains('search-dim'), false);
    assert.equal(roots[0].classList.contains('route'), true);
    assert.equal(roots[0].classList.contains('search-dim'), false);

    // Verify minimap highlights route without search-dim
    const navNodeById = (id: string) => navNodes.find((n) => n.dataset.id === id)!;
    const navEdgeByChild = (cid: string) => navEdges.find((e) => e.dataset.childId === cid)!;
    assert.equal(navNodeById('p1').classList.contains('route'), true);
    assert.equal(navNodeById('p1').classList.contains('search-dim'), false);
    assert.equal(navEdgeByChild('p2').classList.contains('route'), true);
    assert.equal(navEdgeByChild('p2').classList.contains('search-dim'), false);
    assert.equal(navEdgeByChild('p3').classList.contains('route'), true);
    assert.equal(navEdgeByChild('p3').classList.contains('search-dim'), false);
    assert.equal(navEdgeByChild('p4').classList.contains('route'), false);
    assert.equal(navEdgeByChild('p4').classList.contains('search-dim'), true);

    // Action 2: Click "Mở hồ sơ" (openSearchProfile) for p4 while pathMode was turned off and p2 re-collapsed
    ctx.pathMode = false;
    ctx.col.add('p2');
    exp.openSearchProfile('p4');
    assert.equal(ctx.pathMode, true, 'openSearchProfile phải bật pathMode');
    assert.equal(ctx.sel, 'p4');
    assert.equal(ctx.col.has('p2'), false, 'openSearchProfile phải mở tổ tiên bị thu gọn');
    assert.equal(nodeById('p1').classList.contains('route'), true);
    assert.equal(nodeById('p2').classList.contains('route'), true);
    assert.equal(nodeById('p4').classList.contains('route'), true);
    assert.equal(nodeById('p4').classList.contains('search-dim'), false);
    assert.equal(edgeByChild('p4').classList.contains('route'), true);
    assert.equal(edgeByChild('p4').classList.contains('search-dim'), false);
    assert.ok(panelCalls >= 2);
    assert.ok(pathBtnCalls >= 2);
    assert.ok(drawCalls >= 2);

    // Action 3: Deselect on empty canvas clears .route cleanly and restores search-dim for non-hits
    ctx.sel = null;
    exp.applyRelationHighlight();
    assert.equal(nodeById('p1').classList.contains('route'), false);
    assert.equal(nodeById('p1').classList.contains('search-dim'), true);
    assert.equal(edgeByChild('p4').classList.contains('route'), false);
    assert.equal(edgeByChild('p4').classList.contains('search-dim'), true);
    assert.equal(leafByChild('p2').classList.contains('route'), false);
    assert.equal(roots[0].classList.contains('route'), false);

    // Silence unused slice assertion warnings
    assert.ok(applyRelSlice.length > 0);
  });

  console.log(`\nTất cả ${passed} test làm nổi đường truyền từ kết quả tìm kiếm đều ĐẠT.`);
}

runTests();
