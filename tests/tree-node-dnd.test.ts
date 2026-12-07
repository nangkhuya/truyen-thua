import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

interface PersonStub {
  id: string;
  name: string;
  teacher?: string;
  teacherStatus?: string;
  generation?: number;
  leadDisciple?: string;
  successorDisciple?: string;
  dharmaExpansionDisciples?: string[];
  yishiPlacement?: string;
  yishiPlacementTargetId?: string;
  links?: Array<{ t: string; to: string }>;
}

const htmlPath = path.resolve('index.html');
const html = fs.readFileSync(htmlPath, 'utf8');
const scriptMatch = html.match(/<script type="text\/plain" id="tt-main">([\s\S]*?)<\/script>/);
assert.ok(scriptMatch && scriptMatch[1], 'Missing #tt-main script in index.html');
const src = scriptMatch[1];

const startMarker = '/* ============ TREE NODE DRAG & DROP ============ */';
const endMarker = '/* ============ /TREE NODE DRAG & DROP ============ */';
const startIdx = src.indexOf(startMarker);
const endIdx = src.indexOf(endMarker, startIdx);
assert.ok(startIdx >= 0 && endIdx > startIdx, 'Missing TREE NODE DRAG & DROP module block');
const moduleBlock = src.slice(startIdx, endIdx + endMarker.length);
const initIdx = moduleBlock.indexOf('(function initTreeNodeDragAndDrop()');
assert.ok(initIdx > 0, 'Missing initTreeNodeDragAndDrop IIFE inside module');
const pureBlock = moduleBlock.slice(0, initIdx);

function buildSandbox(initialPeople: PersonStub[], opts: { locked?: boolean; readOnly?: boolean; editing?: boolean } = {}) {
  const undoStack: string[] = [];
  const toasts: Array<{ msg: string; kind?: string }> = [];
  const recentEdits: any[] = [];
  const col = new Set<string>();
  const expandedGroupedChild: Record<string, string> = {};
  const aggregatePlans = new Map<string, any>();
  let drawCount = 0;
  let saveCount = 0;
  let invalidateCount = 0;
  let panelCount = 0;

  const sandbox: any = {
    P: initialPeople.map(p => ({ ...p, dharmaExpansionDisciples: p.dharmaExpansionDisciples ? [...p.dharmaExpansionDisciples] : undefined, links: p.links ? p.links.map(l => ({ ...l })) : undefined })),
    col,
    expandedGroupedChild,
    aggregatePlans,
    cur: 'l1',
    ed: opts.editing ? { id: 'n1', dirty: true } : null,
    presentationMode: false,
    visualizationMode: 'tree',
    localStorage: { getItem: () => null, setItem: () => {} },
    isLineLocked: () => !!opts.locked,
    isPublicReadOnlyMode: () => !!opts.readOnly,
    by: (id: string) => sandbox.P.find((x: PersonStub) => String(x.id) === String(id)) || null,
    isYishiTreePlacement: (p: PersonStub) => !!(p && p.yishiPlacement === 'yishi' && p.yishiPlacementTargetId),
    displayParentId: (p: PersonStub) => {
      if (!p) return '';
      if (p.yishiPlacement === 'yishi' && p.yishiPlacementTargetId) return String(p.yishiPlacementTargetId);
      return String(p.teacher || '');
    },
    getTeacherDescendantIds: (pid: string) => {
      const root = String(pid || '');
      const out = new Set<string>();
      const seen = new Set<string>([root]);
      const q = [root];
      while (q.length) {
        const curId = q.shift()!;
        for (const m of sandbox.P) {
          if (String(m.teacher || '') === curId && !seen.has(String(m.id))) {
            seen.add(String(m.id));
            out.add(String(m.id));
            q.push(String(m.id));
          }
        }
      }
      return out;
    },
    wouldDisplayParentLoop: (pid: string, cand: string) => {
      let curId = String(cand || '');
      const seen = new Set<string>([String(pid || '')]);
      let guard = 0;
      while (curId && guard++ <= sandbox.P.length + 4) {
        if (seen.has(curId)) return true;
        seen.add(curId);
        const parent = sandbox.by(curId);
        if (!parent) break;
        curId = String(sandbox.displayParentId(parent) || '');
      }
      return false;
    },
    pushUndo: () => {
      undoStack.push(JSON.stringify(sandbox.P));
    },
    undo: () => {
      const snap = undoStack.pop();
      if (snap) sandbox.P = JSON.parse(snap);
    },
    invalidateIndex: () => { invalidateCount++; },
    save: () => { saveCount++; },
    refreshDataIntegrityReport: () => {},
    recordRecentEdit: (entry: any) => { recentEdits.push(entry); },
    draw: () => { drawCount++; },
    panel: () => { panelCount++; },
    toast: (msg: string, kind?: string) => { toasts.push({ msg, kind }); },
    $: () => null,
    document: {
      body: { classList: { toggle: () => {}, add: () => {}, remove: () => {}, contains: () => false } },
      querySelector: () => null,
      querySelectorAll: () => [],
    },
    CSS: { escape: (s: string) => s },
    setTimeout,
    clearTimeout,
    requestAnimationFrame: () => 0,
    cancelAnimationFrame: () => {},
  };

  vm.runInNewContext(pureBlock, sandbox, { filename: 'tree-node-dnd.js' });
  return {
    sandbox,
    stats: () => ({ undoCount: undoStack.length, drawCount, saveCount, invalidateCount, panelCount, toasts, recentEdits }),
  };
}

let passed = 0;
function test(name: string, fn: () => void) {
  try {
    fn();
    passed++;
    console.log(`✓ ${name}`);
  } catch (err) {
    console.error(`✗ ${name}`);
    throw err;
  }
}

test('1. #tt-main compiles cleanly and contains zero literal </script tags', () => {
  assert.equal(src.includes('</script'), false, 'Found literal </script inside #tt-main');
  assert.doesNotThrow(() => new vm.Script(src, { filename: 'tt-main.js' }));
});

test('2. HTML, CSS, print, theme, i18n, and share-export cleanup hooks exist', () => {
  assert.match(html, /id="treeDndLayer"/);
  assert.match(html, /id="treeDndGhost"/);
  assert.match(html, /id="treeDndInsertBar"/);
  assert.match(html, /id="treeDndRootZone"/);
  assert.match(html, /id="treeDndPreviewPath"/);
  assert.match(html, /id="treeDndLive"[^>]*aria-live="polite"/);
  assert.match(html, /id="sbTreeDndBtn"[^>]*data-a="toggleTreeNodeDnd"/);
  assert.match(html, /#treeDndLayer,#treeDndLive\{display:none!important\}/);
  assert.match(html, /body\.old-mode \.tree-dnd-hud/);
  assert.match(html, /body\.mint-mode \.tree-dnd-hud/);
  assert.match(html, /body\.clean-mode \.tree-dnd-hud/);
  assert.match(html, /'Kéo thả nhánh':'Drag-and-drop branches'/);
  assert.match(html, /'Kéo thả nhánh':'拖曳調整支脈'/);
  assert.match(html, /'Kéo thả nhánh':'拖拽调整支脉'/);
  assert.match(src, /sharedDndLayer=page\.querySelector\('#treeDndLayer'\)/);
  assert.match(src, /dndL=page\.querySelector\('#treeDndLayer'\)/);
  assert.match(src, /function openLine\(id\)\{[^\n]*cancelTreeNodeDrag\(\)/);
  assert.match(src, /function goHome\(\)\{[^\n]*cancelTreeNodeDrag\(\)/);
  assert.match(src, /treeNodeDrag&&!!treeNodeDrag\.active/);
});

test('3. canReparentNode blocks self, missing, direct & deep cycles, and already-root', () => {
  const { sandbox } = buildSandbox([
    { id: 'r1', name: 'Tổ 1' },
    { id: 'a', name: 'Đệ tử A', teacher: 'r1' },
    { id: 'b', name: 'Đệ tử B', teacher: 'r1' },
    { id: 'a1', name: 'Cháu A1', teacher: 'a' },
    { id: 'a2', name: 'Chắt A2', teacher: 'a1' },
  ]);
  assert.equal(sandbox.canReparentNode('a', 'b').ok, true);
  assert.deepEqual({ ...sandbox.canReparentNode('a', 'a') }, { ok: false, reason: 'self' });
  assert.deepEqual({ ...sandbox.canReparentNode('a', 'a1') }, { ok: false, reason: 'cycle' });
  assert.deepEqual({ ...sandbox.canReparentNode('a', 'a2') }, { ok: false, reason: 'cycle' });
  assert.deepEqual({ ...sandbox.canReparentNode('r1', 'a2') }, { ok: false, reason: 'cycle' });
  assert.deepEqual({ ...sandbox.canReparentNode('r1', '') }, { ok: false, reason: 'already-root' });
  assert.deepEqual({ ...sandbox.canReparentNode('a', '') }, { ok: true, reason: '' });
  assert.deepEqual({ ...sandbox.canReparentNode('a', 'ghost') }, { ok: false, reason: 'missing' });
});

test('4. computeTreeDropIntent classifies vertical, horizontal, radial, root-zone, and sibling-group drops', () => {
  const { sandbox } = buildSandbox([
    { id: 'r1', name: 'Tổ 1' },
    { id: 'a', name: 'A', teacher: 'r1' },
    { id: 'b', name: 'B', teacher: 'r1' },
    { id: 'a1', name: 'A1', teacher: 'a' },
  ]);
  const vRect = { left: 100, top: 200, width: 180, height: 90 };
  assert.equal(sandbox.computeTreeDropIntent({ dragId: 'a', targetId: 'b', clientX: 112, clientY: 245, rect: vRect, orientation: 'vertical' }).mode, 'before');
  assert.equal(sandbox.computeTreeDropIntent({ dragId: 'a', targetId: 'b', clientX: 190, clientY: 245, rect: vRect, orientation: 'vertical' }).mode, 'child');
  assert.equal(sandbox.computeTreeDropIntent({ dragId: 'a', targetId: 'b', clientX: 270, clientY: 245, rect: vRect, orientation: 'vertical' }).mode, 'after');

  const hRect = { left: 100, top: 200, width: 180, height: 100 };
  assert.equal(sandbox.computeTreeDropIntent({ dragId: 'a', targetId: 'b', clientX: 190, clientY: 210, rect: hRect, orientation: 'horizontal' }).mode, 'before');
  assert.equal(sandbox.computeTreeDropIntent({ dragId: 'a', targetId: 'b', clientX: 190, clientY: 250, rect: hRect, orientation: 'horizontal' }).mode, 'child');
  assert.equal(sandbox.computeTreeDropIntent({ dragId: 'a', targetId: 'b', clientX: 190, clientY: 292, rect: hRect, orientation: 'horizontal' }).mode, 'after');

  // Radial (fan) always resolves to child reparent
  assert.equal(sandbox.computeTreeDropIntent({ dragId: 'a', targetId: 'b', clientX: 102, clientY: 202, rect: vRect, orientation: 'radial' }).mode, 'child');

  // Self returns null
  assert.equal(sandbox.computeTreeDropIntent({ dragId: 'a', targetId: 'a', clientX: 190, clientY: 245, rect: vRect, orientation: 'vertical' }), null);

  // Same direct parent in child mode flags same-parent
  const sameParent = sandbox.computeTreeDropIntent({ dragId: 'a', targetId: 'r1', clientX: 190, clientY: 245, rect: vRect, orientation: 'vertical' });
  assert.equal(sameParent.valid, false);
  assert.equal(sameParent.reason, 'same-parent');

  // Dropping next to own descendant is rejected as cycle
  const sibCycle = sandbox.computeTreeDropIntent({ dragId: 'a', targetId: 'a1', clientX: 108, clientY: 245, rect: vRect, orientation: 'vertical' });
  assert.equal(sibCycle.valid, false);
  assert.equal(sibCycle.reason, 'cycle');

  // Root zone valid for child, invalid for root
  assert.equal(sandbox.computeTreeDropIntent({ dragId: 'a', isRootZone: true }).valid, true);
  assert.equal(sandbox.computeTreeDropIntent({ dragId: 'r1', isRootZone: true }).valid, false);

  // Sibling-group aggregate card targets parentId
  const grp = sandbox.computeTreeDropIntent({ dragId: 'a1', targetId: 'b', targetKind: 'sibling-group' });
  assert.equal(grp.mode, 'child');
  assert.equal(grp.nextParentId, 'b');
  assert.equal(grp.valid, true);
});

test('5. applyTreeNodeDrop reparents across branches, cleans old teacher roles, expands folded target, and supports undo', () => {
  const { sandbox, stats } = buildSandbox([
    { id: 'r1', name: 'Tổ 1', leadDisciple: 'a', successorDisciple: 'a', dharmaExpansionDisciples: ['a', 'b'] },
    { id: 'a', name: 'Thích A', teacher: 'r1' },
    { id: 'b', name: 'Thích B', teacher: 'r1' },
    { id: 'a1', name: 'Thích A1', teacher: 'a' },
  ]);
  sandbox.col.add('b');

  const res = sandbox.applyTreeNodeDrop('a', { mode: 'child', targetId: 'b', nextParentId: 'b', valid: true });
  assert.equal(res.applied, true);
  assert.equal(res.parentChanged, true);
  assert.equal(sandbox.by('a').teacher, 'b');
  // Subtree follows 'a' automatically
  assert.equal(sandbox.by('a1').teacher, 'a');
  // Old teacher role references cleaned
  assert.equal(sandbox.by('r1').leadDisciple, undefined);
  assert.equal(sandbox.by('r1').successorDisciple, undefined);
  assert.deepEqual([...sandbox.by('r1').dharmaExpansionDisciples], ['b']);
  // Collapsed target expanded
  assert.equal(sandbox.col.has('b'), false);
  assert.equal(stats().undoCount, 1);
  assert.equal(stats().saveCount, 1);
  assert.equal(stats().drawCount, 1);

  // Undo restores previous teacher and roles
  sandbox.undo();
  assert.equal(sandbox.by('a').teacher, 'r1');
  assert.equal(sandbox.by('r1').leadDisciple, 'a');
  assert.deepEqual([...sandbox.by('r1').dharmaExpansionDisciples], ['a', 'b']);
});

test('6. applyTreeNodeDrop reorders siblings before/after and skips no-op without polluting undo', () => {
  const { sandbox, stats } = buildSandbox([
    { id: 'r1', name: 'Tổ 1' },
    { id: 'c1', name: 'C1', teacher: 'r1' },
    { id: 'c2', name: 'C2', teacher: 'r1' },
    { id: 'c3', name: 'C3', teacher: 'r1' },
  ]);

  // c1 is already directly before c2 -> no-op
  const noopRes = sandbox.applyTreeNodeDrop('c1', { mode: 'before', targetId: 'c2', nextParentId: 'r1', valid: true });
  assert.equal(noopRes.applied, false);
  assert.equal(noopRes.reason, 'noop');
  assert.equal(stats().undoCount, 0);

  // Move c3 before c1 -> [r1, c3, c1, c2]
  const moveRes = sandbox.applyTreeNodeDrop('c3', { mode: 'before', targetId: 'c1', nextParentId: 'r1', valid: true });
  assert.equal(moveRes.applied, true);
  assert.equal(moveRes.parentChanged, false);
  assert.equal(moveRes.orderChanged, true);
  assert.deepEqual(sandbox.P.map((x: PersonStub) => x.id), ['r1', 'c3', 'c1', 'c2']);
  assert.equal(stats().undoCount, 1);

  // Move c3 after c2 -> [r1, c1, c2, c3]
  const moveBack = sandbox.applyTreeNodeDrop('c3', { mode: 'after', targetId: 'c2', nextParentId: 'r1', valid: true });
  assert.equal(moveBack.applied, true);
  assert.deepEqual(sandbox.P.map((x: PersonStub) => x.id), ['r1', 'c1', 'c2', 'c3']);
});

test('7. Cross-branch before/after inserts at exact sibling slot and root drop detaches cleanly', () => {
  const { sandbox } = buildSandbox([
    { id: 'r1', name: 'Tổ 1' },
    { id: 'a', name: 'A', teacher: 'r1' },
    { id: 'b', name: 'B', teacher: 'r1' },
    { id: 'b1', name: 'B1', teacher: 'b' },
    { id: 'b2', name: 'B2', teacher: 'b' },
  ]);

  const res = sandbox.applyTreeNodeDrop('a', { mode: 'after', targetId: 'b1', nextParentId: 'b', valid: true });
  assert.equal(res.applied, true);
  assert.equal(sandbox.by('a').teacher, 'b');
  const bKids = sandbox.P.filter((x: PersonStub) => x.teacher === 'b').map((x: PersonStub) => x.id);
  assert.deepEqual(bKids, ['b1', 'a', 'b2']);

  // Detach 'a' to root
  const rootRes = sandbox.applyTreeNodeDrop('a', { mode: 'root', targetId: '', nextParentId: '', valid: true });
  assert.equal(rootRes.applied, true);
  assert.equal(sandbox.by('a').teacher, '');
});

test('8. Y Chỉ Sư same-branch reorder preserves Bổn sư, while moving away clears yishiPlacement', () => {
  const { sandbox } = buildSandbox([
    { id: 'r1', name: 'Bổn sư' },
    { id: 'y1', name: 'Y Chỉ Sư' },
    { id: 'd1', name: 'Đệ tử Y1', teacher: 'y1' },
    { id: 'm', name: 'Học tăng M', teacher: 'r1', yishiPlacement: 'yishi', yishiPlacementTargetId: 'y1' },
    { id: 'other', name: 'Nhánh khác' },
  ]);

  // Reorder m before d1 under y1 -> preserves m.teacher === 'r1' and yishiPlacement
  const sib = sandbox.applyTreeNodeDrop('m', { mode: 'before', targetId: 'd1', nextParentId: 'y1', valid: true });
  assert.equal(sib.applied, true);
  assert.equal(sib.parentChanged, false);
  assert.equal(sandbox.by('m').teacher, 'r1');
  assert.equal(sandbox.by('m').yishiPlacement, 'yishi');

  // Drop m onto 'other' -> updates teacher to 'other' and clears yishiPlacement
  const rep = sandbox.applyTreeNodeDrop('m', { mode: 'child', targetId: 'other', nextParentId: 'other', valid: true });
  assert.equal(rep.applied, true);
  assert.equal(rep.parentChanged, true);
  assert.equal(sandbox.by('m').teacher, 'other');
  assert.equal(sandbox.by('m').yishiPlacement, undefined);
  assert.equal(sandbox.by('m').yishiPlacementTargetId, undefined);
});

test('9. Blocks drops when lineage is locked, read-only, or actively editing', () => {
  const base = [{ id: 'r1', name: 'Tổ' }, { id: 'a', name: 'A', teacher: 'r1' }, { id: 'b', name: 'B', teacher: 'r1' }];
  const intent = { mode: 'child', targetId: 'b', nextParentId: 'b', valid: true };
  assert.equal(buildSandbox(base, { locked: true }).sandbox.applyTreeNodeDrop('a', intent).reason, 'locked');
  assert.equal(buildSandbox(base, { readOnly: true }).sandbox.applyTreeNodeDrop('a', intent).reason, 'readonly');
  assert.equal(buildSandbox(base, { editing: true }).sandbox.applyTreeNodeDrop('a', intent).reason, 'editing');
});

test('10. Reorders dharmaExpansionDisciples when both dragged and target share expansion role', () => {
  const { sandbox } = buildSandbox([
    { id: 'r1', name: 'Tổ', dharmaExpansionDisciples: ['c1', 'c2', 'c3'] },
    { id: 'c1', name: 'C1', teacher: 'r1' },
    { id: 'c2', name: 'C2', teacher: 'r1' },
    { id: 'c3', name: 'C3', teacher: 'r1' },
  ]);
  const res = sandbox.applyTreeNodeDrop('c3', { mode: 'before', targetId: 'c1', nextParentId: 'r1', valid: true });
  assert.equal(res.applied, true);
  assert.deepEqual([...sandbox.by('r1').dharmaExpansionDisciples], ['c3', 'c1', 'c2']);
});

console.log(`\nAll ${passed} tree-node-dnd tests passed.`);
