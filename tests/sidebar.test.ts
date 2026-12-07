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

  const peekStart = src.indexOf('function shouldHoverPeekSidebarZone(');
  const peekEnd = src.indexOf('function clearSidebarPeekTimers(', peekStart);

  assert.ok(
    prefsStart >= 0 && prefsEnd > prefsStart && filterStart >= 0 && filterEnd > filterStart && peekStart >= 0 && peekEnd > peekStart,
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
    src.slice(peekStart, peekEnd),
    'this.api = { SIDEBAR_PREFS_KEY, SB_TAB_SPEC, createDefaultSidebarTabsState, loadSidebarPrefs, saveSidebarPrefs, sidebarPrefs, sbTabsState, computeSidebarFilterMatches, shouldHoverPeekSidebarZone, resolveBottomDockHoverTarget, resolvePeekPromotionTarget };'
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
      shouldHoverPeekSidebarZone: (state: {
        active: boolean;
        isDesktop: boolean;
        pinnedOpen: boolean;
        suppressed: boolean;
        inSidebar: boolean;
        inToggle: boolean;
        inEdgeZone: boolean;
        dragging: boolean;
        modalOpen: boolean;
      }) => 'show' | 'keep' | 'hide';
      resolveBottomDockHoverTarget: (state: {
        active: boolean;
        modalOpen?: boolean;
        dragging?: boolean;
        advOpen: boolean;
        advSuppressed: boolean;
        onBasicZone?: boolean;
        onBToggle?: boolean;
        onAToggle: boolean;
        inBBar?: boolean;
        inABar: boolean;
        inAdvProximity?: boolean;
      }) => 'none' | 'adv';
      resolvePeekPromotionTarget: (state: {
        sidebarPeek: boolean;
        sidebarOpen: boolean;
        isDesktop: boolean;
        bottomPeek?: boolean;
        bottomOpen?: boolean;
        advPeek: boolean;
        advOpen: boolean;
        hitSidebar: boolean;
        hitBottomBar?: boolean;
        hitAdvBar: boolean;
      }) => 'sidebar' | 'adv' | 'none';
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

  test('8. Hover auto-reveal / auto-hide chỉ áp dụng cho Sidebar trái và Lọc nâng cao (không áp dụng cho Bộ lọc)', () => {
    // CSS lớp phủ & không làm giật layout canvas (kể cả khi Bộ lọc đang mở sẵn)
    assert.equal(html.includes('.tree-left-sidebar.is-hover-peek'), true);
    assert.equal(html.includes('.tree-left-sidebar.is-hover-peek.is-peek-visible'), true);
    assert.equal(html.includes('.tree-bottom-dock.is-peek-overlay'), true);
    assert.equal(html.includes('.tree-bottom-bar-adv.is-hover-peek.is-peek-standalone'), true);
    assert.equal(src.includes('treeBottomBarPeek'), false, 'Không còn trạng thái hover-peek cho thanh Bộ lọc');

    const metricsStart = src.indexOf('function syncTreeBottomBarMetrics(');
    const metricsEnd = src.indexOf('function setTreeSidebarOpen(', metricsStart);
    const metricsSlice = src.slice(metricsStart, metricsEnd);
    assert.equal(metricsSlice.includes("!dock.classList.contains('is-peek-overlay')"), true);
    assert.equal(metricsSlice.includes("!sb.classList.contains('is-hover-peek')"), true);

    // Sidebar trái: hiện khi rê mép trái hoặc nút toggle ở desktop lúc chưa ghim
    const baseSb = {
      active: true,
      isDesktop: true,
      pinnedOpen: false,
      suppressed: false,
      inSidebar: false,
      inToggle: false,
      inEdgeZone: false,
      dragging: false,
      modalOpen: false
    };
    assert.equal(api.shouldHoverPeekSidebarZone({ ...baseSb, inEdgeZone: true }), 'show');
    assert.equal(api.shouldHoverPeekSidebarZone({ ...baseSb, inToggle: true }), 'show');
    assert.equal(api.shouldHoverPeekSidebarZone({ ...baseSb, inSidebar: true }), 'keep');
    assert.equal(api.shouldHoverPeekSidebarZone({ ...baseSb, inEdgeZone: true, suppressed: true }), 'hide');
    assert.equal(api.shouldHoverPeekSidebarZone({ ...baseSb, inEdgeZone: true, isDesktop: false }), 'hide');
    assert.equal(api.shouldHoverPeekSidebarZone({ ...baseSb, inEdgeZone: true, pinnedOpen: true }), 'hide');
    assert.equal(api.shouldHoverPeekSidebarZone({ ...baseSb, inEdgeZone: true, dragging: true }), 'hide');
    assert.equal(api.shouldHoverPeekSidebarZone({ ...baseSb, inEdgeZone: true, modalOpen: true }), 'hide');

    // Thanh lọc đáy: chỉ Lọc nâng cao phản hồi rê chuột; khu vực Bộ lọc luôn trả về 'none'
    const baseDock = {
      active: true,
      modalOpen: false,
      dragging: false,
      advOpen: false,
      advSuppressed: false,
      onBasicZone: false,
      onBToggle: false,
      onAToggle: false,
      inBBar: false,
      inABar: false,
      inAdvProximity: false
    };
    assert.equal(api.resolveBottomDockHoverTarget({ ...baseDock, onBToggle: true }), 'none');
    assert.equal(api.resolveBottomDockHoverTarget({ ...baseDock, inBBar: true }), 'none');
    assert.equal(api.resolveBottomDockHoverTarget({ ...baseDock, onBasicZone: true, inAdvProximity: true }), 'none');
    assert.equal(api.resolveBottomDockHoverTarget({ ...baseDock, onBasicZone: true, onAToggle: true }), 'none');
    assert.equal(api.resolveBottomDockHoverTarget({ ...baseDock, onAToggle: true }), 'adv');
    assert.equal(api.resolveBottomDockHoverTarget({ ...baseDock, inABar: true }), 'adv');
    assert.equal(api.resolveBottomDockHoverTarget({ ...baseDock, inAdvProximity: true }), 'adv');
    assert.equal(api.resolveBottomDockHoverTarget({ ...baseDock, onAToggle: true, advSuppressed: true }), 'none');
    assert.equal(api.resolveBottomDockHoverTarget({ ...baseDock, onAToggle: true, advOpen: true }), 'none');
    assert.equal(api.resolveBottomDockHoverTarget({ ...baseDock, onAToggle: true, modalOpen: true }), 'none');
    assert.equal(api.resolveBottomDockHoverTarget({ ...baseDock, onAToggle: true, dragging: true }), 'none');
  });

  test('9. Chuyển động mượt mà không nhảy layout và click vào vùng đang hiện sẽ chuyển sang trạng thái Đang mở', () => {
    // CSS mượt mà: visibility delay khi thu gọn, overlay giữ cố định khi đóng dần, opacity 0->1
    assert.equal(html.includes('.tree-bottom-dock.is-peek-overlay.is-peek-closing'), true);
    assert.equal(html.includes('.tree-bottom-bar-adv.is-hover-peek.is-peek-standalone.is-peek-closing'), true);
    assert.equal(html.includes('visibility 0s linear .26s'), true);
    assert.match(html, /\.tree-left-sidebar\.is-hover-peek\{[^}]*opacity:0/);
    assert.equal(html.includes('.tree-bottom-bar-adv .adv-bottom-inner{max-height:min(54dvh,430px)}'), true);

    // Đảm bảo lắng nghe click/change capture-phase để ghim mở khi người dùng thao tác bên trong
    assert.equal(src.includes("$('#treeLeftSidebar')?.addEventListener('click',e=>{promoteHoverPeekFromTarget(e.target)},true)"), true);
    assert.equal(src.includes("$('#treeBottomDock')?.addEventListener('click',e=>{promoteHoverPeekFromTarget(e.target)},true)"), true);
    assert.equal(src.includes('closeAllHoverPeeks(false)'), true);

    const basePromo = {
      sidebarPeek: false,
      sidebarOpen: false,
      isDesktop: true,
      bottomPeek: false,
      bottomOpen: false,
      advPeek: false,
      advOpen: false,
      hitSidebar: false,
      hitBottomBar: false,
      hitAdvBar: false
    };

    assert.equal(api.resolvePeekPromotionTarget({ ...basePromo, sidebarPeek: true, hitSidebar: true }), 'sidebar');
    assert.equal(api.resolvePeekPromotionTarget({ ...basePromo, sidebarPeek: true, sidebarOpen: true, hitSidebar: true }), 'none');
    assert.equal(api.resolvePeekPromotionTarget({ ...basePromo, sidebarPeek: true, isDesktop: false, hitSidebar: true }), 'none');
    assert.equal(api.resolvePeekPromotionTarget({ ...basePromo, bottomPeek: true, hitBottomBar: true }), 'none');
    assert.equal(api.resolvePeekPromotionTarget({ ...basePromo, advPeek: true, hitAdvBar: true }), 'adv');
    assert.equal(api.resolvePeekPromotionTarget({ ...basePromo, advPeek: true, advOpen: true, hitAdvBar: true }), 'none');
    assert.equal(api.resolvePeekPromotionTarget({ ...basePromo, advPeek: true, hitBottomBar: true }), 'none');
  });

  test('10. Nút Lưu (Tải file + Drive + Xuất/In) và nút Zoom vòng tròn trong Sidebar hoạt động đúng & tách biệt', () => {
    const hdrPrimaryStart = html.indexOf('<div class="header-primary">');
    const hdrPrimaryEnd = html.indexOf('<div class="header-tail">', hdrPrimaryStart);
    assert.ok(hdrPrimaryStart >= 0 && hdrPrimaryEnd > hdrPrimaryStart);
    const hdrPrimaryHtml = html.slice(hdrPrimaryStart, hdrPrimaryEnd);
    assert.equal(hdrPrimaryHtml.includes('id="headerExportBtn"'), false, 'Đã di chuyển nút Xuất cây khỏi góc phải header');

    const sbStart = html.indexOf('<aside id="treeLeftSidebar"');
    const sbEnd = html.indexOf('</aside>', sbStart);
    const sbHtml = html.slice(sbStart, sbEnd);

    // 1. Nút Lưu chỉ có icon (không có nhãn chữ) và chứa Tải file -> Drive -> Xuất/In theo đúng thứ tự
    const toolsBarStart = sbHtml.indexOf('<div class="header-canvas-tools">');
    const navGroupsStart = sbHtml.indexOf('<nav class="tool-groups sb-groups');
    assert.ok(toolsBarStart >= 0 && navGroupsStart > toolsBarStart, 'Thiếu .header-canvas-tools trước danh sách nhóm công cụ');
    const toolsBarSlice = sbHtml.slice(toolsBarStart, navGroupsStart);

    const saveWrapStart = toolsBarSlice.indexOf('id="sidebarSaveWrap"');
    const zoomWrapStart = toolsBarSlice.indexOf('id="sidebarZoomWrap"');
    const searchBoxStart = toolsBarSlice.indexOf('<div class="sb-tool-search">');
    assert.ok(saveWrapStart >= 0 && zoomWrapStart > saveWrapStart, 'Thứ tự Lưu trước Zoom trong .header-canvas-tools');
    assert.ok(searchBoxStart > zoomWrapStart, 'Thanh tìm kiếm .sb-tool-search phải nằm cùng hàng và ở cuối (bên phải) sau Lưu và Zoom');

    const saveSlice = toolsBarSlice.slice(saveWrapStart, zoomWrapStart);
    const saveBtnStart = saveSlice.indexOf('<button type="button" id="sidebarSaveBtn"');
    const saveBtnEnd = saveSlice.indexOf('</button>', saveBtnStart);
    const saveBtnMarkup = saveSlice.slice(saveBtnStart, saveBtnEnd);
    assert.equal(saveBtnMarkup.includes('<svg'), true);
    assert.equal(saveBtnMarkup.replace(/<[^>]+>/g, '').trim(), '', 'Nút Lưu chỉ có icon');

    const saveMenuStart = saveSlice.indexOf('id="sidebarSaveMenu"');
    const saveMenuSlice = saveSlice.slice(saveMenuStart);
    assert.equal(saveMenuSlice.includes('sb-zoom-radial sb-save-radial'), true);
    assert.equal(saveMenuSlice.includes('class="sb-zoom-ring sb-save-ring"'), true);
    const dlBtnStart = saveMenuSlice.indexOf('<button type="button" id="sidebarSaveJsonBtn"');
    const dlBtnEnd = saveMenuSlice.indexOf('</button>', dlBtnStart);
    const driveBtnStart = saveMenuSlice.indexOf('<button type="button" id="headerGDriveBtn"');
    const driveBtnEnd = saveMenuSlice.indexOf('</button>', driveBtnStart);
    const exportBtnStart = saveMenuSlice.indexOf('<button type="button" id="headerExportBtn"');
    const exportBtnEnd = saveMenuSlice.indexOf('</button>', exportBtnStart);
    assert.ok(dlBtnStart >= 0 && driveBtnStart > dlBtnStart && exportBtnStart > driveBtnStart, 'Trong nút Lưu phải có Tải file -> Drive -> Xuất/In');
    const dlBtnMarkup = saveMenuSlice.slice(dlBtnStart, dlBtnEnd);
    const driveBtnMarkup = saveMenuSlice.slice(driveBtnStart, driveBtnEnd);
    const exportBtnMarkup = saveMenuSlice.slice(exportBtnStart, exportBtnEnd);
    assert.equal(dlBtnMarkup.includes('sb-zoom-orbit'), true);
    assert.equal(dlBtnMarkup.includes('data-a="dl"'), true);
    assert.equal(dlBtnMarkup.includes('<svg'), true);
    assert.equal(dlBtnMarkup.replace(/<[^>]+>/g, '').trim(), '', 'Nút Tải file trong vòng tròn Lưu chỉ có icon');
    assert.equal(driveBtnMarkup.includes('sb-zoom-orbit'), true);
    assert.equal(driveBtnMarkup.includes('data-a="openGDriveBackup"'), true);
    assert.equal(driveBtnMarkup.includes('<svg'), true);
    assert.equal(driveBtnMarkup.replace(/<[^>]+>/g, '').trim(), '', 'Nút Drive trong vòng tròn Lưu chỉ có icon');
    assert.equal(exportBtnMarkup.includes('sb-zoom-orbit'), true);
    assert.equal(exportBtnMarkup.includes('sb-save-export'), true);
    assert.equal(exportBtnMarkup.includes('data-a="ex"'), true);
    assert.equal(exportBtnMarkup.includes('<svg'), true);
    assert.equal(exportBtnMarkup.includes('<rect'), true, 'Nút Xuất cây dùng icon print');
    assert.equal(exportBtnMarkup.replace(/<[^>]+>/g, '').trim(), '', 'Nút Xuất/In trong vòng tròn Lưu chỉ có icon');

    // 2. Nút Zoom chỉ có icon và vòng tròn chứa đủ Fit, +, %, −; thanh tìm kiếm ở cuối hàng
    const zoomSlice = toolsBarSlice.slice(zoomWrapStart, searchBoxStart);
    const zoomBtnStart = zoomSlice.indexOf('<button type="button" id="sidebarZoomBtn"');
    const zoomBtnMarkup = zoomSlice.slice(zoomBtnStart, zoomSlice.indexOf('</button>', zoomBtnStart));
    assert.equal(zoomBtnMarkup.includes('<svg'), true);
    assert.equal(zoomBtnMarkup.replace(/<[^>]+>/g, '').trim(), '', 'Nút Zoom chỉ có icon');

    const zoomMenuStart = zoomSlice.indexOf('id="sidebarZoomMenu"');
    const zoomMenuSlice = zoomSlice.slice(zoomMenuStart);
    assert.equal(zoomMenuSlice.includes('class="sb-zoom-ring"'), true);
    for (const token of ['data-a="zf"', 'data-a="zi"', 'id="zi"', 'data-a="zo"', '>Fit<', '>+<', '>100%<', '>−<']) {
      assert.equal(zoomMenuSlice.includes(token), true, `Thiếu điều khiển vòng tròn zoom: ${token}`);
    }

    const searchSlice = toolsBarSlice.slice(searchBoxStart);
    assert.equal(searchSlice.includes('id="sbToolFilter"'), true);
    assert.equal(searchSlice.includes('id="sbToolFilterClear"'), true);

    // 3. CSS vòng tròn, hàng công cụ flex + syncTreeToolsVisibility không kéo #headerGDriveBtn ra ngoài #sidebarSaveMenu
    assert.equal(html.includes('.sb-zoom-radial.is-open button.sb-zoom-orbit'), true);
    assert.equal(html.includes('.sb-save-radial.is-open button.sb-save-orbit'), true);
    assert.equal(html.includes('.tree-left-sidebar button.sb-save-export'), true);
    assert.equal(html.includes('.tree-left-sidebar .sb-tool-search{position:relative;flex:1 1 0;min-width:0'), true);
    assert.equal(html.includes('border-radius:50%'), true);
    assert.equal(src.includes("if(a==='ex'){setQuickCreateOpen(false,true);if(sidebarSaveOpen)setSidebarSaveOpen(false,true);"), true);
    const syncStart = src.indexOf('function syncTreeToolsVisibility(');
    const syncEnd = src.indexOf('function isTreeChromeActive(', syncStart);
    const syncSlice = src.slice(syncStart, syncEnd);
    assert.equal(syncSlice.includes('insertBefore(gdriveBtn'), false);
    assert.equal(syncSlice.includes('setSidebarSaveOpen(false,true)'), true);
    assert.equal(syncSlice.includes('setSidebarZoomOpen(false,true)'), true);

    // 4. Kiểm tra runtime đóng/mở loại trừ lẫn nhau trong VM
    const makeEl = () => {
      const classes = new Set<string>();
      const attrs = new Map<string, string>();
      return {
        hidden: true,
        title: '',
        classList: {
          toggle: (c: string, force?: boolean) => {
            if (force === undefined ? !classes.has(c) : force) classes.add(c);
            else classes.delete(c);
          },
          add: (c: string) => classes.add(c),
          remove: (c: string) => classes.delete(c),
          contains: (c: string) => classes.has(c)
        },
        setAttribute: (k: string, v: string) => attrs.set(k, v),
        getAttribute: (k: string) => attrs.get(k) ?? null
      };
    };
    const els: Record<string, ReturnType<typeof makeEl>> = {
      '#sidebarSaveWrap': makeEl(),
      '#sidebarSaveBtn': makeEl(),
      '#sidebarSaveMenu': makeEl(),
      '#sidebarZoomWrap': makeEl(),
      '#sidebarZoomBtn': makeEl(),
      '#sidebarZoomMenu': makeEl()
    };
    const fnStart = src.indexOf('let treeSidebarOpen=false');
    const fnEnd = src.indexOf('function isMobileSearchViewport(', fnStart);
    assert.ok(fnStart >= 0 && fnEnd > fnStart);
    const vmCtx = vm.createContext({
      cur: 'l1',
      presentationMode: false,
      document: { body: { classList: { contains: () => false } } },
      $: (sel: string) => els[sel] || null,
      clearTimeout,
      setTimeout,
      requestAnimationFrame: (cb: () => void) => cb()
    });
    vm.runInContext(
      `${src.slice(fnStart, fnEnd)}\nthis.ctrl = { toggleSidebarSave, toggleSidebarZoom, setSidebarSaveOpen, setSidebarZoomOpen, state: () => ({ sidebarSaveOpen, sidebarZoomOpen }) };`,
      vmCtx
    );
    const ctrl = vmCtx.ctrl as {
      toggleSidebarSave: () => void;
      toggleSidebarZoom: () => void;
      setSidebarSaveOpen: (open: boolean, immediate?: boolean) => void;
      setSidebarZoomOpen: (open: boolean, immediate?: boolean) => void;
      state: () => { sidebarSaveOpen: boolean; sidebarZoomOpen: boolean };
    };

    ctrl.toggleSidebarSave();
    assert.deepEqual(norm(ctrl.state()), { sidebarSaveOpen: true, sidebarZoomOpen: false });
    assert.equal(els['#sidebarSaveMenu'].hidden, false);
    assert.equal(els['#sidebarSaveBtn'].getAttribute('aria-expanded'), 'true');

    ctrl.toggleSidebarZoom();
    assert.deepEqual(norm(ctrl.state()), { sidebarSaveOpen: false, sidebarZoomOpen: true });
    assert.equal(els['#sidebarSaveMenu'].hidden, true);
    assert.equal(els['#sidebarZoomMenu'].hidden, false);
    assert.equal(els['#sidebarZoomBtn'].getAttribute('aria-expanded'), 'true');

    ctrl.setSidebarZoomOpen(false, true);
    assert.deepEqual(norm(ctrl.state()), { sidebarSaveOpen: false, sidebarZoomOpen: false });
    assert.equal(els['#sidebarZoomMenu'].hidden, true);
  });

  test('11. Sidebar auto-scroll, accordion độc lập, sticky tab và chỉ báo cuộn hoạt động chính xác', () => {
    const fnStart = src.indexOf('function computeSidebarAutoScrollTop(');
    const fnEnd = src.indexOf('let _sbScrollSyncRaf=0', fnStart);
    assert.ok(fnStart >= 0 && fnEnd > fnStart, 'Thiếu hàm computeSidebarAutoScrollTop');
    const sCtx = vm.createContext({});
    vm.runInContext(`${src.slice(fnStart, fnEnd)}\nthis.calc = computeSidebarAutoScrollTop;`, sCtx);
    const calc = sCtx.calc as (m: {
      containerTop: number;
      containerHeight: number;
      scrollTop: number;
      scrollHeight: number;
      targetTop: number;
      targetBottom: number;
      padTop?: number;
      padBottom?: number;
      stickyTopInset?: number;
    }) => number | null;

    // 1. Đã nằm gọn trong vùng nhìn -> không cuộn thừa
    assert.equal(
      calc({ containerTop: 0, containerHeight: 600, scrollTop: 0, scrollHeight: 800, targetTop: 100, targetBottom: 420 }),
      null
    );

    // 2. Bị cắt ở đáy nhưng vừa chiều cao sidebar -> cuộn vừa đủ lộ toàn bộ menu + padBottom
    assert.equal(
      calc({ containerTop: 0, containerHeight: 560, scrollTop: 0, scrollHeight: 740, targetTop: 220, targetBottom: 600, padBottom: 18 }),
      58
    );

    // 3. Menu cao hơn toàn bộ viewport sidebar -> neo đầu menu (tab bar) lên trên cùng để tối đa vùng quan sát
    assert.equal(
      calc({ containerTop: 0, containerHeight: 420, scrollTop: 0, scrollHeight: 900, targetTop: 210, targetBottom: 720, padTop: 8, padBottom: 18 }),
      202
    );

    // 4. Submenu bị che dưới sticky tab bar -> tính cả stickyTopInset khi cuộn lên
    assert.equal(
      calc({ containerTop: 0, containerHeight: 500, scrollTop: 180, scrollHeight: 850, targetTop: 15, targetBottom: 210, padTop: 8, stickyTopInset: 38 }),
      149
    );

    // 5. Không vượt quá maxScroll
    assert.equal(
      calc({ containerTop: 0, containerHeight: 500, scrollTop: 0, scrollHeight: 620, targetTop: 300, targetBottom: 615, padBottom: 18 }),
      120
    );

    // 6. Không tràn chiều cao -> không cuộn
    assert.equal(
      calc({ containerTop: 0, containerHeight: 700, scrollTop: 0, scrollHeight: 650, targetTop: 100, targetBottom: 500 }),
      null
    );

    // Kiểm tra markup, CSS và hook sự kiện
    assert.equal(html.includes('id="sbScrollMoreBtn"'), true);
    assert.equal(html.includes('sb-scroll-fade-top'), true);
    assert.equal(html.includes('sb-scroll-fade-bot'), true);
    assert.equal(html.includes('#treeLeftSidebar .sb-pair:not(.is-collapsed)>.sb-seg-tabs{position:sticky;top:0;z-index:6}'), true);
    assert.equal(src.includes("else if(a==='sbScrollMore')scrollSidebarMore();"), true);
    assert.equal(src.includes("scheduleSidebarAutoScroll(sec,{kind:'group'"), true);
    assert.equal(src.includes("scheduleSidebarAutoScroll(det,{kind:'submenu'"), true);
  });

  console.log(`\nTất cả ${passed} test Sidebar đều ĐẠT.`);
}

runTests();
