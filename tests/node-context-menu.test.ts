import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

interface PersonStub {
  id: string;
  name: string;
  secular?: string;
  teacher?: string;
  place?: string;
  yishiPlacement?: 'yishi';
  yishiPlacementTargetId?: string;
  links?: Array<{ t: string; to: string }>;
  genZeroBased?: number;
}

interface NodeCtxHelpers {
  getTeacherDescendantIds: (personId: string) => Set<string>;
  wouldDisplayParentLoop: (personId: string, candidateParentId: string) => boolean;
  computeNodeCtxPosition: (
    anchorX: number,
    anchorY: number,
    menuW: number,
    menuH: number,
    viewportW: number,
    viewportH: number,
  ) => { left: number; top: number; origin: string };
  filterNodeCtxCandidates: (personId: string, queryText: string, mode: string) => PersonStub[];
  ensureLineageRouteVisible: (personId: string) => boolean;
  col: Set<string>;
  html: string;
  src: string;
  moduleBlock: string;
}

function stripDiacritics(input: string): string {
  return String(input || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
}

function loadNodeCtxHelpers(): NodeCtxHelpers {
  const html = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
  const match = html.match(/<script type="text\/plain" id="tt-main">([\s\S]*?)<\/script>/);
  assert.ok(match && match[1], 'Không tìm thấy #tt-main trong index.html');
  const src = match[1];

  const startMarker = '/* ============ NODE CONTEXT MENU (LONG-PRESS & RIGHT-CLICK) ============ */';
  const endMarker = '/* ============ /NODE CONTEXT MENU ============ */';
  const startIdx = src.indexOf(startMarker);
  const endIdx = src.indexOf(endMarker, startIdx);
  assert.ok(startIdx >= 0 && endIdx > startIdx, 'Không tìm thấy module NODE CONTEXT MENU');
  const moduleBlock = src.slice(startIdx, endIdx + endMarker.length);

  const P: PersonStub[] = [
    { id: 'n1', name: 'Thích Minh Không', secular: 'Nguyễn Văn A', teacher: '', place: 'Tổ đình A', genZeroBased: 0 },
    { id: 'n2', name: 'Thích Pháp Bảo', secular: 'Trần Văn B', teacher: 'n1', place: 'Chùa B', genZeroBased: 1 },
    { id: 'n3', name: 'Thích Huệ Đăng', secular: 'Lê Văn C', teacher: 'n2', place: 'Chùa C', genZeroBased: 2 },
    {
      id: 'n4',
      name: 'Thích Tịnh Tâm',
      secular: 'Phạm Văn D',
      teacher: 'n1',
      place: 'Tịnh thất D',
      yishiPlacement: 'yishi',
      yishiPlacementTargetId: 'n3',
      links: [{ t: 'Y Chỉ Sư', to: 'n3' }],
      genZeroBased: 3,
    },
    { id: 'n5', name: 'Thích Quảng Đức', secular: 'Hoàng Văn E', teacher: 'n4', place: 'Chùa E', genZeroBased: 4 },
  ];

  const col = new Set<string>(['n1', 'n2']);
  const by = (id: unknown) => P.find((x) => x.id === String(id || '')) || null;
  const kids = (id: unknown) => P.filter((x) => String(x.teacher || '') === String(id || ''));
  const displayParentId = (p: PersonStub) =>
    p.yishiPlacement === 'yishi' && p.yishiPlacementTargetId ? p.yishiPlacementTargetId : p.teacher || '';

  const helpersSliceEnd = moduleBlock.indexOf('function ctxUi(');
  const routeFnStart = moduleBlock.indexOf('function ensureLineageRouteVisible(');
  const routeFnEnd = moduleBlock.indexOf('function handleNodeCtxAction(', routeFnStart);
  assert.ok(helpersSliceEnd > 0 && routeFnStart > 0 && routeFnEnd > routeFnStart);

  const ctx = vm.createContext({
    P,
    col,
    by,
    kids,
    displayParentId,
    peopleByGeneration: (arr: PersonStub[]) => arr.slice().sort((a, b) => (a.genZeroBased || 0) - (b.genZeroBased || 0)),
    gen: (p: PersonStub) => p.genZeroBased || 0,
    rankPrefix: () => '',
    nz: stripDiacritics,
    performance: { now: () => 0 },
  });

  const codeToRun = `
    ${moduleBlock.slice(0, helpersSliceEnd)}
    ${moduleBlock.slice(routeFnStart, routeFnEnd)}
    this.exports = {
      getTeacherDescendantIds,
      wouldDisplayParentLoop,
      computeNodeCtxPosition,
      filterNodeCtxCandidates,
      ensureLineageRouteVisible,
    };
  `;
  vm.runInContext(codeToRun, ctx);

  return {
    ...(ctx.exports as Pick<
      NodeCtxHelpers,
      | 'getTeacherDescendantIds'
      | 'wouldDisplayParentLoop'
      | 'computeNodeCtxPosition'
      | 'filterNodeCtxCandidates'
      | 'ensureLineageRouteVisible'
    >),
    col,
    html,
    src,
    moduleBlock,
  };
}

function runTests(): void {
  const {
    getTeacherDescendantIds,
    wouldDisplayParentLoop,
    computeNodeCtxPosition,
    filterNodeCtxCandidates,
    ensureLineageRouteVisible,
    col,
    html,
    src,
    moduleBlock,
  } = loadNodeCtxHelpers();

  let passed = 0;
  const test = (name: string, fn: () => void) => {
    fn();
    console.log(`PASS: ${name}`);
    passed += 1;
  };

  test('1. #tt-main syntax is valid after integrating node context menu', () => {
    assert.doesNotThrow(() => new vm.Script(src, { filename: 'tt-main.js' }));
  });

  test('2. DOM, CSS themes, mobile sheet, print, and cleanup hooks are wired', () => {
    assert.match(html, /id="nodeCtxBackdrop"/);
    assert.match(html, /id="nodeCtxMenu"/);
    assert.match(html, /id="nodeLpRing"/);
    assert.match(html, /#nodeCtxBackdrop,#nodeCtxMenu,#nodeLpRing\{display:none!important\}/);
    assert.match(html, /body\.old-mode \.node-ctx-menu/);
    assert.match(html, /body\.mint-mode \.node-ctx-menu/);
    assert.match(html, /body\.clean-mode \.node-ctx-menu/);
    assert.match(html, /@media\(max-width:600px\)[\s\S]*\.node-ctx-menu\{/);
    assert.match(html, /#nodeCtxMenu,#nodeCtxBackdrop/);
    assert.match(src, /function openLine\(id\)\{[^\n]*closeNodeCtxMenu\(true\)/);
    assert.match(src, /function goHome\(\)\{[^\n]*closeNodeCtxMenu\(true\)/);
    assert.match(src, /nodeCtxState\.open/);
    assert.match(src, /sharedCtxMenu/);
  });

  test('3. All core & connection context menu actions exist', () => {
    const expectedActions = [
      'addDisciple',
      'routePath',
      'foldSubtree',
      'openConnection',
      'filterBranch',
      'foldPeers',
      'expandAll',
      'switchTeacher',
      'switchYishi',
      'removeYishi',
      'openPickTeacher',
      'openAddYishi',
      'openProfile',
      'editProfile',
      'personCard',
      'centerNode',
      'deleteMember',
    ];
    for (const act of expectedActions) {
      assert.ok(moduleBlock.includes(`'${act}'`) || moduleBlock.includes(`"${act}"`), `Missing action ${act}`);
    }
    assert.ok(moduleBlock.includes('data-no-i18n'), 'Dharma names inside context menu should be wrapped in data-no-i18n');
    assert.ok(moduleBlock.includes('requireLineUnlocked()'), 'Protected edits should enforce line lock');
  });

  test('4. getTeacherDescendantIds and wouldDisplayParentLoop prevent lineage & Y Chỉ Sư cycles', () => {
    const descN1 = getTeacherDescendantIds('n1');
    assert.deepEqual([...descN1].sort(), ['n2', 'n3', 'n4', 'n5']);
    const descN2 = getTeacherDescendantIds('n2');
    assert.deepEqual([...descN2].sort(), ['n3']);

    // Self-loop and descendant-loop via Y Chỉ Sư placement
    assert.equal(wouldDisplayParentLoop('n3', 'n3'), true);
    // n4 displays under n3, so making n3's display parent n4 or n5 would create a cycle
    assert.equal(wouldDisplayParentLoop('n3', 'n4'), true);
    assert.equal(wouldDisplayParentLoop('n3', 'n5'), true);
    // Connecting n3 to n1 is valid
    assert.equal(wouldDisplayParentLoop('n3', 'n1'), false);
  });

  test('5. filterNodeCtxCandidates filters out self/descendants and matches Vietnamese accents', () => {
    const teacherCands = filterNodeCtxCandidates('n2', '', 'pick-teacher').map((p) => p.id);
    assert.equal(teacherCands.includes('n2'), false);
    assert.equal(teacherCands.includes('n3'), false);
    assert.equal(teacherCands.includes('n1'), true);

    const searchHits = filterNodeCtxCandidates('n5', 'hue dang', 'add-yishi').map((p) => p.id);
    assert.deepEqual(searchHits, ['n3']);

    const genHits = filterNodeCtxCandidates('n5', 'doi 2', 'add-yishi').map((p) => p.id);
    assert.deepEqual(genHits, ['n2']);
  });

  test('6. computeNodeCtxPosition flips cleanly near right/bottom viewport edges', () => {
    const normal = computeNodeCtxPosition(200, 180, 320, 420, 1280, 800);
    assert.equal(normal.left, 210);
    assert.equal(normal.top, 190);
    assert.equal(normal.origin, 'top left');

    const corner = computeNodeCtxPosition(1200, 740, 320, 420, 1280, 800);
    assert.equal(corner.left, 1200 - 320 - 10);
    assert.equal(corner.top, 740 - 420 - 10);
    assert.equal(corner.origin, 'bottom right');

    const tight = computeNodeCtxPosition(100, 100, 320, 420, 300, 360);
    assert.ok(tight.left >= 12);
    assert.ok(tight.top >= 12);
  });

  test('7. ensureLineageRouteVisible expands collapsed ancestors along displayParentId route', () => {
    assert.equal(col.has('n1'), true);
    assert.equal(col.has('n2'), true);
    const changed = ensureLineageRouteVisible('n3');
    assert.equal(changed, true);
    assert.equal(col.has('n1'), false);
    assert.equal(col.has('n2'), false);
  });

  console.log(`\nTất cả ${passed} test menu ngữ cảnh thẻ thành viên đều ĐẠT.`);
}

runTests();
