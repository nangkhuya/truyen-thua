import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

function loadSidebarModules() {
  const html = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
  const match = html.match(/<script type="text\/plain" id="tt-main">([\s\S]*?)<\/script>/);
  assert.ok(match && match[1], 'Không tìm thấy #tt-main trong index.html');
  const src = match[1];

  const prefsStart = src.indexOf("const SIDEBAR_PREFS_KEY='truyenthua-sidebar-prefs';");
  const prefsEnd = src.indexOf('let treeSidebarOpen=false', prefsStart);

  const filterStart = src.indexOf('function computeSidebarFilterMatches(');
  const filterEnd = src.indexOf('let _sbToolCache=null', filterStart);

  assert.ok(
    prefsStart >= 0 && prefsEnd > prefsStart && filterStart >= 0 && filterEnd > filterStart,
    'Không tìm thấy khối hàm Sidebar trong #tt-main'
  );

  const store = new Map<string, string>();
  const ctx = vm.createContext({
    localStorage: {
      getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
      setItem: (k: string, v: string) => {
        store.set(k, String(v));
      },
      removeItem: (k: string) => {
        store.delete(k);
      }
    },
    nz: (s: string) =>
      String(s || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[đĐ]/g, 'd')
        .toLocaleLowerCase('vi')
  });

  const code = [
    src.slice(prefsStart, prefsEnd),
    src.slice(filterStart, filterEnd),
    'this.api = { SIDEBAR_PREFS_KEY, SB_TAB_SPEC, createDefaultSidebarTabsState, loadSidebarPrefs, saveSidebarPrefs, sidebarPrefs, sbTabsState, computeSidebarFilterMatches };'
  ].join('\n');

  vm.runInContext(code, ctx);
  return {
    html,
    src,
    store,
    api: ctx.api as {
      SIDEBAR_PREFS_KEY: string;
      SB_TAB_SPEC: Record<string, string[]>;
      createDefaultSidebarTabsState: () => Record<string, { tab: string; collapsed: boolean }>;
      loadSidebarPrefs: () => {
        pinnedOpen: boolean;
        tabs: Record<string, { tab: string; collapsed: boolean }>;
        submenus: Record<string, boolean>;
      };
      saveSidebarPrefs: () => void;
      sidebarPrefs: {
        pinnedOpen: boolean;
        tabs: Record<string, { tab: string; collapsed: boolean }>;
        submenus: Record<string, boolean>;
      };
      sbTabsState: Record<string, { tab: string; collapsed: boolean }>;
      computeSidebarFilterMatches: (
        items: Array<{ label?: string; title?: string; keywords?: string; searchNorm?: string }>,
        rawQuery: string
      ) => { active: boolean; terms: string[]; matchedIndexes: Set<number> };
    }
  };
}

function runTests(): void {
  const { html, src, store, api } = loadSidebarModules();
  let passed = 0;
  const test = (name: string, fn: () => void) => {
    fn();
    console.log(`PASS: ${name}`);
    passed += 1;
  };
  const norm = <T>(v: T): T => JSON.parse(JSON.stringify(v));

  test('1. Toàn bộ script #tt-main biên dịch hợp lệ sau nâng cấp Sidebar', () => {
    assert.doesNotThrow(() => new Function(src));
  });

  test('2. Markup & CSS Sidebar sạch emoji, chuẩn đơn lớp hairline và bảo toàn #sbPaneNotes', () => {
    const sbStart = html.indexOf('<aside id="treeLeftSidebar"');
    const sbEnd = html.indexOf('</aside>', sbStart);
    assert.ok(sbStart >= 0 && sbEnd > sbStart);
    const sbHtml = html.slice(sbStart, sbEnd);

    // Không còn emoji và vạch đứt is-dashed trong sidebar
    for (const ch of ['☯', '🏛', '🪷', '📍', '📜', '👑', '▶']) {
      assert.equal(sbHtml.includes(ch), false, `Sidebar vẫn còn ký tự trang trí ${ch}`);
    }
    assert.equal(sbHtml.includes('is-dashed'), false);

    // Đã bỏ dòng thống kê vị/đời và nút < trong sidebar; giữ bộ lọc công cụ và dock ngữ cảnh
    assert.equal(sbHtml.includes('id="sbContextStats"'), false);
    assert.equal(sbHtml.includes('id="sbCloseBtn"'), false);
    assert.equal(sbHtml.includes('id="sbToolFilter"'), true);
    assert.equal(sbHtml.includes('id="sbToolEmpty"'), true);
    assert.equal(sbHtml.includes('id="sbContextSel"'), true);
    assert.equal(sbHtml.includes('class="sb-context-dock ln"'), true);

    // #sbPaneNotes không có div lồng để tương thích hanviet-addon.test.ts
    const notesStart = sbHtml.indexOf('id="sbPaneNotes"');
    const notesEnd = sbHtml.indexOf('</div>', notesStart);
    const notesSlice = sbHtml.slice(notesStart, notesEnd);
    assert.equal(notesSlice.includes('data-a="info"'), true);
    assert.equal(notesSlice.includes('data-a="notes"'), true);
    assert.equal(notesSlice.includes('openHanViet'), false);

    // CSS chuẩn contain + không còn border-left dày 2.5px/3px ở submenu/recent
    assert.match(html, /\.tree-left-sidebar\{[^}]*contain:layout style/);
    assert.match(html, /\.tree-sidebar-body\{[^}]*contain:layout style/);
    assert.equal(html.includes('.sb-context-stats'), false);
    assert.doesNotMatch(html, /#treeLeftSidebar \.tool-submenu-panel\{[^}]*border-left:2\.5px/);
    assert.doesNotMatch(html, /\.sidebar-recent-panel\{[^}]*border-left:3px/);
  });

  test('3. loadSidebarPrefs & saveSidebarPrefs khôi phục an toàn và chống dữ liệu hỏng', () => {
    assert.deepEqual(norm(api.loadSidebarPrefs()), {
      pinnedOpen: false,
      tabs: {
        notesLookup: { tab: 'notes', collapsed: true },
        treeViz: { tab: 'tree', collapsed: true },
        dataRecent: { tab: 'data', collapsed: true }
      },
      submenus: {}
    });

    store.set(api.SIDEBAR_PREFS_KEY, '{corrupt-json');
    assert.equal(api.loadSidebarPrefs().pinnedOpen, false);

    store.set(
      api.SIDEBAR_PREFS_KEY,
      JSON.stringify({
        pinnedOpen: true,
        tabs: {
          notesLookup: { tab: 'invalid', collapsed: false },
          treeViz: { tab: 'viz', collapsed: false }
        },
        submenus: { vizCatalog: true, badFlag: 'yes' }
      })
    );
    const loaded = api.loadSidebarPrefs();
    assert.equal(loaded.pinnedOpen, true);
    assert.deepEqual(norm(loaded.tabs.notesLookup), { tab: 'notes', collapsed: false });
    assert.deepEqual(norm(loaded.tabs.treeViz), { tab: 'viz', collapsed: false });
    assert.deepEqual(norm(loaded.submenus), { vizCatalog: true });

    api.sidebarPrefs.pinnedOpen = true;
    api.sbTabsState.dataRecent = { tab: 'recent', collapsed: false };
    api.sidebarPrefs.submenus.vizStyle = true;
    api.saveSidebarPrefs();
    const roundtrip = api.loadSidebarPrefs();
    assert.equal(roundtrip.pinnedOpen, true);
    assert.deepEqual(norm(roundtrip.tabs.dataRecent), { tab: 'recent', collapsed: false });
    assert.equal(roundtrip.submenus.vizStyle, true);
  });

  test('4. computeSidebarFilterMatches tìm không dấu đa từ khóa xuyên nhóm chính xác', () => {
    const items = [
      { label: 'Xuất cây', title: '', keywords: 'xuat png pdf svg doc markdown json sach' },
      { label: 'Danh sách trụ trì', title: '', keywords: 'danh sach tru tri vien chu' },
      { label: 'Tra quan hệ hai vị', title: '', keywords: 'quan he phap phai dong mon su do' },
      { label: 'Sao lưu Google Drive', title: '', keywords: 'google drive dam may dong bo' }
    ];

    const empty = api.computeSidebarFilterMatches(items, '   ');
    assert.equal(empty.active, false);
    assert.equal(empty.matchedIndexes.size, 4);

    const pdfHit = api.computeSidebarFilterMatches(items, 'xuat pdf');
    assert.equal(pdfHit.active, true);
    assert.deepEqual([...pdfHit.matchedIndexes], [0]);

    const abbotHit = api.computeSidebarFilterMatches(items, 'tru tri');
    assert.deepEqual([...abbotHit.matchedIndexes], [1]);

    const driveHit = api.computeSidebarFilterMatches(items, 'đám mây drive');
    assert.deepEqual([...driveHit.matchedIndexes], [3]);

    const miss = api.computeSidebarFilterMatches(items, 'khong ton tai xyz');
    assert.equal(miss.matchedIndexes.size, 0);
  });

  test('5. updatePathButton, syncProgressToggle, syncEvidenceToggle bảo toàn SVG qua .sb-item-lbl', () => {
    const upStart = src.indexOf('function updatePathButton(');
    const upEnd = src.indexOf('function readAdvancedForm(', upStart);
    const upSlice = src.slice(upStart, upEnd);
    assert.equal(upSlice.includes("querySelector('.sb-item-lbl')"), true);
    assert.equal(upSlice.includes('syncSidebarContextUI'), true);

    const progStart = src.indexOf('function syncProgressToggle(');
    const evEnd = src.indexOf('function evidenceCurrentValue(', progStart);
    const toggleSlice = src.slice(progStart, evEnd);
    assert.equal(toggleSlice.includes("querySelector('.sb-item-lbl')"), true);
  });

  test('6. renderRecentEditsSummary & syncSidebarContextUI dùng chữ ký cache tránh cập nhật DOM thừa', () => {
    const reStart = src.indexOf('function renderRecentEditsSummary(');
    const reEnd = src.indexOf('function collapseAllSidebarTabGroups(', reStart);
    const reSlice = src.slice(reStart, reEnd);
    assert.equal(reSlice.includes('body.dataset.renderedSig===sig'), true);

    const ctxStart = src.indexOf('function syncSidebarContextUI(');
    const ctxEnd = src.indexOf('function computeSidebarFilterMatches(', ctxStart);
    const ctxSlice = src.slice(ctxStart, ctxEnd);
    assert.equal(ctxSlice.includes('_lastSidebarCtxSig'), true);
    assert.equal(ctxSlice.includes('#sbContextStats'), false);
    assert.equal(ctxSlice.includes('#sbContextSel'), true);
  });

  test('7. Đã bỏ nút Nhắc ở sidebar và tích hợp modal Nhắc vào modal Ngày giỗ / Sinh nhật (#rm)', () => {
    const sbStart = html.indexOf('<aside id="treeLeftSidebar"');
    const sbEnd = html.indexOf('</aside>', sbStart);
    const sbHtml = html.slice(sbStart, sbEnd);
    assert.equal(sbHtml.includes('data-a="reminders"'), false);

    assert.equal(html.includes('id="remindm"'), false);
    assert.equal(html.includes('#remindm'), false);

    const rmStart = html.indexOf('<div id="rm"');
    const rmEnd = html.indexOf('<div id="tm"', rmStart);
    assert.ok(rmStart >= 0 && rmEnd > rmStart);
    const rmHtml = html.slice(rmStart, rmEnd);

    for (const id of ['annivBrowsePanel', 'annualReminderPanel', 'milestoneReminderPanel']) {
      assert.equal(rmHtml.includes(`id="${id}"`), true, `Thiếu panel #${id} trong #rm`);
    }
    for (const kind of ['death', 'birthday', 'annual', 'milestone']) {
      assert.equal(
        rmHtml.includes(`data-a="annivKind" data-kind="${kind}"`),
        true,
        `Thiếu tab ${kind} trong #rm`
      );
    }
    assert.match(src, /function openReminders\(tab='annual'\)\{return openAnniversaries\(tab==='milestone'\?'milestone':'annual'\)\}/);
  });

  console.log(`\nTất cả ${passed} test Sidebar đều ĐẠT.`);
}

runTests();
