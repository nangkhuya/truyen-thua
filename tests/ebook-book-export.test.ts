import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const ROOT = process.cwd();
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');

function extractMainScript(sourceHtml: string): string {
  const m = sourceHtml.match(/<script\b[^>]*id="tt-main"[^>]*>([\s\S]*?)<\/script>/);
  assert.ok(m && m[1], 'Missing <script id="tt-main"> in index.html');
  return m[1];
}

function extractSlice(src: string, startMarker: string, endMarker: string): string {
  const start = src.indexOf(startMarker);
  assert.ok(start >= 0, `Missing start marker: ${startMarker}`);
  const end = src.indexOf(endMarker, start);
  assert.ok(end > start, `Missing end marker: ${endMarker}`);
  return src.slice(start, end);
}

const src = extractMainScript(html);

function runTests(): void {
  let passed = 0;
  const test = (name: string, fn: () => void) => {
    fn();
    console.log(`PASS: ${name}`);
    passed += 1;
  };

  test('1. Script #tt-main biên dịch hợp lệ và không chứa thẻ đóng </script> thô', () => {
    assert.doesNotThrow(() => new Function(src));
    assert.equal(src.includes('</script>'), false, 'Không được chứa literal </script> bên trong #tt-main');
  });

  test('2. Nút Ebook nằm ngay dưới nút Hệ phả và trên Kiểm tra & duyệt hồ sơ trong menu Bảng', () => {
    const paneStart = html.indexOf('id="sbPaneViz"');
    const paneEnd = html.indexOf('</section>', paneStart);
    const paneHtml = html.slice(paneStart, paneEnd);
    const tableSubStart = paneHtml.indexOf('data-sb-submenu="vizTable"');
    const catalogSubStart = paneHtml.indexOf('data-sb-submenu="vizCatalog"');
    const tableSubSlice = paneHtml.slice(tableSubStart, catalogSubStart);

    const posBook = tableSubSlice.indexOf('data-mode="lineage-book"');
    const posEbook = tableSubSlice.indexOf('data-mode="ebook"');
    const posAudit = tableSubSlice.indexOf('data-a="audit"');
    assert.ok(posBook >= 0, 'Thiếu nút Hệ phả');
    assert.ok(posEbook > posBook, 'Nút Ebook phải nằm ngay dưới Hệ phả');
    assert.ok(posAudit > posEbook, 'Nút Ebook phải nằm phía trên Kiểm tra & duyệt hồ sơ');
    assert.match(tableSubSlice, /data-mode="ebook"[\s\S]*?<span class="sb-item-lbl">Ebook<\/span>/);
  });

  test('3. Đã đăng ký mode ebook, đóng mở bìa, lật trang (< >), chạm trang & phím mũi tên', () => {
    assert.match(src, /VISUALIZATION_KEY[\s\S]{0,240}'lineage-book','ebook'/);
    assert.match(src, /clearIntermediateCaches[\s\S]*'lineage-book','ebook'/);
    assert.match(src, /function renderVisualizationPanel\(\)\{[\s\S]*visualizationMode==='ebook'[\s\S]*renderEbookView\(\)/);
    assert.match(src, /function setVisualizationMode\(mode\)\{if\(!\[[^\]]*'lineage-book','ebook'/);
    assert.match(src, /function draw\(\)\{[\s\S]{0,280}'lineage-book','ebook'/);
    assert.match(src, /function ensureAdminDataForCurrentData\(\)\{[\s\S]{0,500}'lineage-book','ebook'/);
    assert.match(src, /#visualizationPanel \.ebook-sheet a\[href\^="#viz-ebook-"\]/);
    assert.match(src, /ea==='ebookCoverOpen'[\s\S]*goToEbookSpread\(1,'next',0\)/);
    assert.match(src, /ea==='ebookFlipPrev'[\s\S]*stepEbookReader\(-1\)/);
    assert.match(src, /ea==='ebookFlipNext'[\s\S]*stepEbookReader\(1\)/);
    assert.match(src, /visualizationMode==='ebook'&&\(e\.key==='ArrowLeft'\|\|e\.key==='ArrowRight'\)/);
    assert.match(src, /#visualizationPanel \.ebook-page, #visualizationPanel \.ebook-page-full/);
    const ebookI18n = src.match(/'Ebook':'[^']+'/g) || [];
    assert.ok(ebookI18n.length >= 3, 'Từ điển i18n phải có mục Ebook cho cả 3 ngôn ngữ');
  });

  test('4. Closed Cover, Flipbook đồng bộ kích thước trang, ngắt trang thông minh & xuất HTML/PDF/MD', () => {
    const docSlice = extractSlice(src, 'function getCurrentVizDocumentScope(){', '\nfunction svgForExport(){');

    const root = {
      id: 'p1',
      name: 'Thích Tịnh Quang',
      secular: 'Nguyễn Văn A',
      generation: 1,
      born: '1920',
      died: '1992',
      place: 'Chùa Linh Sơn',
      role: 'Tổ khai sơn',
      contrib: 'Khai sơn đạo tràng và truyền bá giới luật.',
      photo: 'https://example.org/p1.jpg',
    };
    const disc1 = {
      id: 'p2',
      name: 'Thích Diệu Minh',
      teacher: 'p1',
      generation: 2,
      born: '1945',
      died: '2018',
      place: 'Chùa Linh Sơn',
      role: 'Trụ trì đời 2',
      contrib: 'Mở rộng trường hạ và biên tập kinh sách.',
      founding: '1972',
      monasticEvents: [{ id: 'e1', type: 'Xuất gia', from: '1960', temple: 'Chùa Linh Sơn' }],
      templeStays: [{ temple: 'Chùa Linh Sơn', role: 'Trụ trì đời 2', from: '1992', to: '2018', isAbbot: true }],
    };
    const disc2 = {
      id: 'p3',
      name: 'Thích Huệ Đăng',
      teacher: 'p2',
      generation: 3,
      born: '1970',
      place: 'Tịnh thất An Lạc',
      role: 'Tri sự',
      monasticEvents: [{ id: 'e2', type: 'Thọ cụ túc', from: '1994', temple: 'Chùa Linh Sơn' }],
    };
    const extraDisciples = Array.from({ length: 14 }, (_, idx) => ({
      id: `px${idx + 1}`,
      name: `Thích Đạo Hạnh ${idx + 1}`,
      teacher: 'p2',
      generation: 3 + (idx % 2),
      born: String(1971 + idx),
      place: idx % 2 === 0 ? 'Chùa Linh Sơn' : 'Tịnh thất An Lạc',
      role: 'Hành đạo & hoằng pháp',
      contrib: 'Tham gia giảng dạy giáo lý, trùng tu tự viện và tiếp tăng độ chúng tại địa phương.',
    }));
    const people = [root, disc1, disc2, ...extraDisciples];
    const extraTemples = Array.from({ length: 14 }, (_, idx) => ({
      id: `tx${idx + 1}`,
      name: `Chùa Phổ Quang ${idx + 1}`,
      address: `Khánh Hòa (${idx + 1})`,
      kind: idx % 3 === 0 ? 'hermitage' : 'temple',
    }));
    const line = {
      id: 'l1',
      name: 'Tổ Đình Linh Sơn',
      desc: 'Tài liệu lưu trữ truyền thừa qua các thế hệ.',
      sources: [{ id: 's1', title: 'Kỷ yếu Tổ đình 2010', creator: 'Ban Biên Tập' }],
      temples: [{ id: 't1', name: 'Chùa Linh Sơn', address: 'Nha Trang, Khánh Hòa', kind: 'temple' }, ...extraTemples],
      hermitages: [{ id: 'h1', name: 'Tịnh thất An Lạc', address: 'Diên Khánh, Khánh Hòa', kind: 'hermitage' }],
    };

    const classSet = new Set<string>();
    const panelEl: any = {
      innerHTML: '',
      classList: {
        add: (c: string) => classSet.add(c),
        remove: (...cs: string[]) => cs.forEach((c) => classSet.delete(c)),
      },
    };
    const previewCalls: Array<{ html: string; filename: string; title: string; markdown: string }> = [];
    const noteDownloads: Array<{ filename: string; text: string }> = [];
    const mdDownloads: Array<{ filename: string; markdown: string }> = [];
    const toasts: string[] = [];

    const ctx = vm.createContext({
      cur: 'l1',
      LN: [line],
      P: people,
      sel: 'p2',
      showEvidence: false,
      branchWindowId: '',
      generationWindow: { from: '', to: '' },
      formerLineageViewMode: 'dashed',
      visualizationMode: 'ebook',
      $: (s: string) => (s === '#visualizationPanel' ? panelEl : null),
      by: (id: string) => people.find((x) => String(x.id) === String(id)) || null,
      filteredVizPeople: () => people.slice(),
      generationWindowBounds: () => ({ from: 1, to: 10 }),
      hasAdvancedFilter: () => false,
      esc: (v: unknown) =>
        String(v ?? '')
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;'),
      gen: (p: any) => Math.max(0, Number(p.generation || 1) - 1),
      rankPrefix: () => '',
      degTxt: () => '',
      exportSectResidenceCountry: (p: any) => p.place || '',
      structuredDateText: (d: string) => d || '',
      formatDateCalSupHtml: (s: string) => String(s || ''),
      discipleRoleMarkup: () => '',
      discipleRoleLabels: () => [],
      normalizedParents: () => ({ father: {}, mother: {} }),
      normalizedMonasticEvents: (p: any) => p.monasticEvents || [],
      allLinePlaces: (l: any) => [...(l.temples || []), ...(l.hermitages || [])],
      getPersonTempleStays: (p: any) => p.templeStays || (p.place ? [{ temple: p.place, role: p.role || 'Trú xứ', isAbbot: false }] : []),
      monasticEventSummary: () => '',
      contribEventSummary: () => '',
      personDisplayRelations: () => [],
      evidenceExportMarkup: (p: any) => (p.id === 'p1' ? '<div class="ev">Kỷ yếu Tổ đình 2010</div>' : ''),
      evidenceIndexMarkup: () => '<section class="evidence-index"><h2>Bảng Index dẫn chứng</h2></section>',
      evidenceIndexMarkdown: () => '## Bảng Index dẫn chứng',
      sanitize: (s: string) => String(s || ''),
      resolveDiscipleLineageState: () => ({ isFormer: false }),
      exportBranchGroups: (list: any[]) => [{ root, people: list, isRoot: true, marked: false }],
      exportDiscipleGroups: () => [{ key: 'tang', label: 'Đệ tử Tăng', people: [disc1, disc2, ...extraDisciples] }],
      exportTreeCompare: (a: any, b: any) => String(a.id).localeCompare(String(b.id)),
      buildTreeOutlineMarkdown: () => '- Thích Tịnh Quang',
      personBiographyMarkdown: (p: any) => `### ${p.name}`,
      htmlToMarkdown: (s: string) => s,
      memberReportMarkdown: () => '# Report',
      lineageBookMarkdown: () => '# Book',
      scopeFileName: (scope: any, ext: string) => `${scope.title.replace(/\s+/g, '-').toLowerCase()}.${ext}`,
      openExportPreview: (docHtml: string, filename: string, title: string, markdown: string) => {
        previewCalls.push({ html: docHtml, filename, title, markdown });
      },
      downloadNoteFile: (blob: any, filename: string) => {
        noteDownloads.push({ filename, text: String(blob.parts?.join('') || '') });
      },
      downloadMarkdownFile: (markdown: string, filename: string) => {
        mdDownloads.push({ filename, markdown });
      },
      Blob: class MockBlob {
        parts: any[];
        constructor(parts: any[]) {
          this.parts = parts;
        }
      },
      toast: (msg: string) => toasts.push(msg),
      DOMParser: class MockDOMParser {
        parseFromString(str: string) {
          return { body: { textContent: str.replace(/<[^>]+>/g, '') } };
        }
      },
    });

    vm.runInContext(
      docSlice +
        '\nthis.api = { ebookPrefs, ebookReaderState, renderEbookView, buildEbookDocument, handleVizDocumentExport, getCurrentVizDocumentScope, setPeople: (arr)=>{ filteredVizPeople=()=>arr; } };',
      ctx
    );

    const api = ctx.api as any;
    api.renderEbookView();
    const viewHtml: string = panelEl.innerHTML;
    assert.ok(viewHtml.includes('class="ebook-studio-bar"'), 'Phải có Studio Toolbar');
    assert.ok(viewHtml.includes('class="ebook-sheet is-flip-mode" data-ebook-palette="emerald-gold"'), 'Phải bật chế độ lật trang Flipbook mặc định');
    assert.ok(viewHtml.includes('id="viz-ebook-cover-front"'), 'Phải có trang bìa đóng (Closed Cover)');
    assert.ok(viewHtml.includes('data-a="ebookCoverOpen"'), 'Trang bìa phải có nút chạm để mở Ebook');
    assert.ok(viewHtml.includes('data-spread-index="0" class="ebook-spread is-cover-spread is-active"'), 'Khi mở Ebook phải bắt đầu từ bìa sách đóng');
    assert.ok(viewHtml.includes('data-a="ebookFlipPrev"') && viewHtml.includes('data-a="ebookFlipNext"'), 'Phải có nút mũi tên lật trang < >');
    assert.ok(viewHtml.includes('class="ebook-pager-bar"'), 'Phải có thanh trạng thái & điều hướng trang');
    assert.ok(viewHtml.includes('class="ebook-spread ebook-chronicle"'), 'Phải có trang đôi Chronicle spread');
    assert.ok(viewHtml.includes('class="ebook-horizon-svg"'), 'Phải có minh họa SVG dòng chảy thời gian');
    assert.ok(viewHtml.includes('class="ebook-strip-grid"'), 'Phải có dải niên biểu cột mốc');
    assert.ok(viewHtml.includes('class="ebook-bio-stack"'), 'Phải dùng từng stack thẻ rời chống ngắt nửa chừng');
    assert.ok(viewHtml.includes('id="viz-ebook-temples"'), 'Phải có phụ lục Tự viện & Trú xứ');
    assert.ok(viewHtml.includes('id="viz-ebook-colophon"'), 'Phải có trang Hậu ký');
    assert.ok(viewHtml.includes('referrerpolicy="no-referrer"'), 'Ảnh chân dung phải dùng referrerpolicy="no-referrer"');

    // Kiểm tra ngắt trang thông minh: không dồn 17 tiểu sử hoặc 16 tự viện vào 1 trang kéo dài lê thê
    const scope = api.getCurrentVizDocumentScope();
    const spreadDoc = api.buildEbookDocument(scope, { detail: 'sources', placement: 'none' }, { interactive: true });
    const bioStacks = spreadDoc.bodyHtml.match(/<div class="ebook-bio-stack">[\s\S]*?<\/div>\s*<\/div>/g) || [];
    assert.ok(bioStacks.length >= 6, `17 hồ sơ phải được tách thành nhiều trang cân đối (hiện có ${bioStacks.length} trang tiểu sử)`);
    bioStacks.forEach((stackHtml: string) => {
      const cardCount = (stackHtml.match(/class="ebook-bio"/g) || []).length;
      assert.ok(cardCount >= 1 && cardCount <= 3, `Mỗi trang tiểu sử chỉ chứa 1–3 thẻ hoàn chỉnh, thực tế ${cardCount}`);
    });
    const templeTables = spreadDoc.bodyHtml.match(/<table class="ebook-appendix-table">[\s\S]*?<\/table>/g) || [];
    assert.ok(templeTables.length >= 3, `16 tự viện phải được phân thành nhiều trang phụ lục (hiện có ${templeTables.length})`);

    // Kiểm tra đổi nhóm chương, màu sắc, khổ giấy in & bản HTML flipbook độc lập
    const genDoc = api.buildEbookDocument(scope, { detail: 'details', placement: 'index' }, {
      interactive: false,
      prefs: {
        palette: 'zen-parchment',
        groupBy: 'generation',
        paper: 'b5-book',
        layout: 'single',
        titleOverride: 'Ấn bản Kỷ Yếu Tông Môn',
        authorOverride: 'Ban Biên Tập Chùa Linh Sơn',
      },
    });
    assert.ok(genDoc.bodyHtml.includes('data-ebook-palette="zen-parchment"'));
    assert.ok(genDoc.bodyHtml.includes('data-ebook-layout="single"'));
    assert.ok(genDoc.bodyHtml.includes('ĐỜI 01'));
    assert.ok(genDoc.bodyHtml.includes('Ấn bản Kỷ Yếu Tông Môn'));
    assert.ok(genDoc.bodyHtml.includes('Ban Biên Tập Chùa Linh Sơn'));
    assert.ok(genDoc.bodyHtml.includes('id="viz-ebook-evidence"'));
    assert.ok(genDoc.fullHtml.includes('@page{size:176mm 250mm;margin:13mm}'), 'Khổ in B5 phải sinh @page 176mm 250mm');
    assert.ok(genDoc.fullHtml.includes('function ebStep('), 'Bản HTML xuất ra phải có chế độ lật trang');
    assert.ok(genDoc.fullHtml.includes('.ebook-sheet.is-flip-mode .ebook-spread{display:grid!important'), 'Khi In / PDF phải mở toàn bộ các trang để in thành sách');
    assert.ok(genDoc.fullHtml.includes('window.print()'), 'Bản HTML độc lập phải có nút in thành sách');
    assert.ok(genDoc.fullHtml.includes('</script>'), 'Bản HTML xuất ra phải đóng script hợp lệ');

    const branchDoc = api.buildEbookDocument(scope, { detail: 'sources', placement: 'none' }, {
      prefs: { palette: 'museum-ink', groupBy: 'branch', paper: 'a4-portrait' },
    });
    assert.ok(branchDoc.bodyHtml.includes('data-ebook-palette="museum-ink"'));
    assert.ok(branchDoc.fullHtml.includes('@page{size:A4 portrait;margin:14mm}'));
    assert.ok(branchDoc.markdown.includes('# Tổ Đình Linh Sơn'));

    // Kiểm tra nút xuất Print / HTML / MD trong mode ebook
    api.handleVizDocumentExport('vizDocPrint');
    api.handleVizDocumentExport('vizDocHtml');
    api.handleVizDocumentExport('vizDocMd');
    assert.equal(previewCalls.length, 1);
    assert.equal(previewCalls[0].title, 'Ebook Tộc phả · Ấn bản in sách');
    assert.equal(noteDownloads.length, 1);
    assert.ok(noteDownloads[0].text.includes('<!doctype html>'));
    assert.equal(mdDownloads.length, 1);
    assert.ok(mdDownloads[0].markdown.includes('## Mục lục'));

    // Trạng thái rỗng
    api.setPeople([]);
    api.renderEbookView();
    assert.ok(panelEl.innerHTML.includes('disabled'));
    assert.ok(panelEl.innerHTML.includes('Chưa có hồ sơ trong phạm vi hiển thị để biên soạn Ebook'));
  });

  test('5. Bảo vệ gáy sách (gutter) trang đôi A4 & bố cục 2 tầng Phả hệ không co cụm chữ', () => {
    const docSlice = extractSlice(src, 'function getCurrentVizDocumentScope(){', '\nfunction svgForExport(){');

    const longPeople = Array.from({ length: 11 }, (_, i) => ({
      id: `gt${i + 1}`,
      name: `HT. Thích Tâm Phương Đời Thứ ${i + 1}`,
      teacher: i === 0 ? '' : `gt${i}`,
      generation: 36 + i,
      born: '1932 (Nhâm Thân)',
      died: '2021 (Tân Sửu)',
      place: 'Chùa Linh Sơn Tân Long, Xã Cam Thành Bắc, Huyện Cam Lâm, Khánh Hòa',
      role: 'Trụ trì đời thứ ' + (i + 1),
      contrib: 'Hoằng dương Phật pháp và trùng tu chốn Tổ.',
    }));
    const line = {
      id: 'l-gutter',
      name: 'Tổ Đình Linh Sơn Tân Long',
      desc: 'Kiểm tra gáy sách và bố cục Sơ đồ truyền thừa.',
      sources: [],
      temples: [{ id: 't1', name: 'Chùa Linh Sơn Tân Long', address: 'Cam Lâm, Khánh Hòa', kind: 'temple' }],
      hermitages: [],
    };
    const panelEl: any = { innerHTML: '', classList: { add() {}, remove() {} } };

    const ctx = vm.createContext({
      cur: 'l-gutter',
      LN: [line],
      P: longPeople,
      sel: 'gt1',
      showEvidence: false,
      branchWindowId: '',
      generationWindow: { from: '', to: '' },
      formerLineageViewMode: 'dashed',
      visualizationMode: 'ebook',
      $: (s: string) => (s === '#visualizationPanel' ? panelEl : null),
      by: (id: string) => longPeople.find((x) => x.id === id) || null,
      filteredVizPeople: () => longPeople.slice(),
      generationWindowBounds: () => ({ from: 36, to: 46 }),
      hasAdvancedFilter: () => false,
      esc: (v: unknown) =>
        String(v ?? '')
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;'),
      gen: (p: any) => Math.max(0, Number(p.generation || 1) - 1),
      rankPrefix: () => '',
      degTxt: () => '',
      exportSectResidenceCountry: (p: any) => p.place || '',
      structuredDateText: (d: string) => d || '',
      formatDateCalSupHtml: (s: string) => String(s || ''),
      discipleRoleMarkup: () => '',
      discipleRoleLabels: () => [],
      normalizedParents: () => ({ father: {}, mother: {} }),
      normalizedMonasticEvents: () => [],
      allLinePlaces: (l: any) => [...(l.temples || [])],
      getPersonTempleStays: (p: any) => [{ temple: p.place, role: p.role, isAbbot: true }],
      monasticEventSummary: () => '',
      contribEventSummary: () => '',
      personDisplayRelations: () => [],
      evidenceExportMarkup: () => '',
      evidenceIndexMarkup: () => '',
      evidenceIndexMarkdown: () => '',
      sanitize: (s: string) => String(s || ''),
      resolveDiscipleLineageState: () => ({ isFormer: false }),
      exportBranchGroups: (list: any[]) => [{ root: longPeople[0], people: list, isRoot: true, marked: false }],
      exportDiscipleGroups: () => [],
      exportTreeCompare: (a: any, b: any) => a.generation - b.generation,
      buildTreeOutlineMarkdown: () => '- HT. Thích Tâm Phương',
      personBiographyMarkdown: (p: any) => `### ${p.name}`,
      htmlToMarkdown: (s: string) => s,
      memberReportMarkdown: () => '',
      lineageBookMarkdown: () => '',
      scopeFileName: () => 'test.html',
      openExportPreview() {},
      downloadNoteFile() {},
      downloadMarkdownFile() {},
      Blob: class MockBlob { constructor(public parts: any[]) {} },
      toast() {},
      DOMParser: class MockDOMParser { parseFromString(str: string) { return { body: { textContent: str } }; } },
    });

    vm.runInContext(
      docSlice + '\nthis.api = { buildEbookDocument, getCurrentVizDocumentScope };',
      ctx
    );

    const api = ctx.api as any;
    const scope = api.getCurrentVizDocumentScope();
    const doc = api.buildEbookDocument(scope, { detail: 'sources', placement: 'none' }, { interactive: true });

    // 1. Lề bất đối xứng bảo vệ gáy sách trong CSS chính & bản xuất HTML
    for (const cssHost of [html, doc.fullHtml]) {
      assert.ok(cssHost.includes('--eb-m-gutter:'), 'Thiếu biến lề gáy sách --eb-m-gutter');
      assert.ok(cssHost.includes('--eb-m-outer:'), 'Thiếu biến lề ngoài --eb-m-outer');
      assert.ok(cssHost.includes('.ebook-chronicle-page'), 'Chronicle phải dùng từng .ebook-page độc lập tách rời qua gáy sách');
      assert.ok(cssHost.includes('.ebook-seal-kicker') && cssHost.includes('.ebook-seal-roman'), 'Con dấu Chương phải tách 2 dòng để không đụng viền tròn');
      const datesCssMatch = cssHost.match(/\.ebook-tree-dates\{[^}]*\}/);
      assert.ok(datesCssMatch && !datesCssMatch[0].includes('white-space:nowrap'), '.ebook-tree-dates không được ép nowrap làm nát cột tên');
      assert.ok(cssHost.includes('.ebook-tree-place{'), 'Phải có style riêng cho dòng địa danh .ebook-tree-place');
      assert.ok(cssHost.includes('.ebook-prose-lbl{'), 'Phải tách nhãn .ebook-prose-lbl để dropcap không xé đôi chữ CỐNG HIẾN');
    }

    // 2. Mọi trang đôi Chronicle tách sạch thành 2 nửa .ebook-page-left + .ebook-page, tuyệt đối không dùng .ebook-page-full
    assert.ok(doc.bodyHtml.includes('data-ebook-paper="a4-spread"'), 'Phải gắn data-ebook-paper lên .ebook-sheet');
    assert.equal(doc.bodyHtml.includes('ebook-page-full'), false, 'Không được dùng .ebook-page-full bắc cầu qua gáy sách');
    assert.ok(doc.bodyHtml.includes('ebook-chronicle-page-l') && doc.bodyHtml.includes('ebook-chronicle-page-r'), 'Trang đôi Chronicle phải tách 2 trang trái/phải độc lập');
    assert.ok(doc.bodyHtml.includes('viewBox="0 0 560 260"') && doc.bodyHtml.includes('viewBox="560 0 560 260"'), 'SVG dòng chảy phải cắt đôi sạch theo viewBox từng trang');
    assert.ok(doc.bodyHtml.includes('class="ebook-seal-kicker"') && doc.bodyHtml.includes('class="ebook-seal-roman"'), 'Markup con dấu phải dùng .ebook-seal-kicker + .ebook-seal-roman');

    // 3. Sơ đồ truyền thừa dùng cấu trúc 2 tầng và phân trang <= 8 mục/trang
    const treeOutlines = doc.bodyHtml.match(/<ul class="ebook-tree-outline">[\s\S]*?<\/ul>/g) || [];
    assert.ok(treeOutlines.length >= 2, `11 nhân vật phả hệ phải chia ít nhất 2 trang (hiện có ${treeOutlines.length})`);
    treeOutlines.forEach((ulHtml: string) => {
      const nodeCount = (ulHtml.match(/class="ebook-tree-node"/g) || []).length;
      assert.ok(nodeCount >= 1 && nodeCount <= 8, `Mỗi trang phả hệ chỉ chứa <= 8 dòng để nằm gọn trên trang, thực tế ${nodeCount}`);
    });
    assert.ok(doc.bodyHtml.includes('class="ebook-tree-row"') && doc.bodyHtml.includes('class="ebook-tree-place"'), 'Mục phả hệ phải dùng bố cục 2 tầng .ebook-tree-row và .ebook-tree-place');
  });

  test('6. Gom giai đoạn thưa, ghép chương 1-2 vị thành 1 trang đôi gọn gàng & sửa Dropcap Cống hiến', () => {
    const docSlice = extractSlice(src, 'function getCurrentVizDocumentScope(){', '\nfunction svgForExport(){');
    const ancientPeople = [
      { id: 'a1', name: 'Tổ Hưng Hóa', born: '820', contrib: '- có công sưu tập và biên soạn bộ Lâm Tế Ngữ Lục.' },
      { id: 'a2', name: 'Tổ Nghĩa Huyền', teacher: 'a1', born: '860', contrib: 'Khai sáng tông phong Lâm Tế.' },
      { id: 'm1', name: 'Tổ Đạo Minh', teacher: 'a2', born: '1725', contrib: 'Truyền thừa tại Việt Nam.' },
    ];
    const line = { id: 'l-sparse', name: 'Tổ Đình Linh Phong', desc: '', sources: [], temples: [], hermitages: [] };
    const ctx = vm.createContext({
      cur: 'l-sparse', LN: [line], P: ancientPeople, sel: 'a1', showEvidence: false,
      branchWindowId: '', generationWindow: { from: '', to: '' }, formerLineageViewMode: 'dashed', visualizationMode: 'ebook',
      $: () => null,
      by: (id: string) => ancientPeople.find((x) => x.id === id) || null,
      filteredVizPeople: () => ancientPeople.slice(),
      generationWindowBounds: () => ({ from: 1, to: 10 }),
      hasAdvancedFilter: () => false,
      esc: (v: unknown) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'),
      gen: (p: any) => (p.id === 'a1' ? 0 : p.id === 'a2' ? 1 : 2),
      rankPrefix: () => '', degTxt: () => '', exportSectResidenceCountry: () => 'Việt Nam',
      structuredDateText: (d: string) => d || '', formatDateCalSupHtml: (s: string) => String(s || ''),
      discipleRoleMarkup: () => '', discipleRoleLabels: () => [],
      normalizedParents: () => ({ father: {}, mother: {} }), normalizedMonasticEvents: () => [],
      allLinePlaces: () => [], getPersonTempleStays: () => [], monasticEventSummary: () => '', contribEventSummary: () => '',
      personDisplayRelations: () => [], evidenceExportMarkup: () => '', evidenceIndexMarkup: () => '', evidenceIndexMarkdown: () => '',
      sanitize: (s: string) => String(s || ''), resolveDiscipleLineageState: () => ({ isFormer: false }),
      exportBranchGroups: (list: any[]) => [{ root: ancientPeople[0], people: list, isRoot: true, marked: false }],
      exportDiscipleGroups: () => [], exportTreeCompare: () => 0,
      buildTreeOutlineMarkdown: () => '', personBiographyMarkdown: () => '', htmlToMarkdown: (s: string) => s,
      memberReportMarkdown: () => '', lineageBookMarkdown: () => '', scopeFileName: () => 'sparse.html',
      openExportPreview() {}, downloadNoteFile() {}, downloadMarkdownFile() {},
      Blob: class MockBlob { constructor(public parts: any[]) {} }, toast() {},
      DOMParser: class MockDOMParser { parseFromString(str: string) { return { body: { textContent: str } }; } },
    });
    vm.runInContext(docSlice + '\nthis.api = { buildEbookDocument, getCurrentVizDocumentScope };', ctx);
    const api = ctx.api as any;
    const doc = api.buildEbookDocument(api.getCurrentVizDocumentScope(), { detail: 'sources', placement: 'none' }, { interactive: true });

    assert.equal(doc.chapters.length, 2, `820 và 860 thưa phải gom thành 1 chương (tổng 2 chương, thực tế ${doc.chapters.length})`);
    assert.ok(doc.chapters[0].titleStrong.includes('820 – 879'), 'Chương gom phải hiển thị đúng khoảng niên đại 820 – 879');
    assert.equal(doc.bodyHtml.includes('Tiết lục CHƯƠNG'), false, 'Chương ngắn 1–2 vị ghép trực tiếp Chronicle+Bio không sinh trang Tiết lục trống');
    assert.equal(doc.bodyHtml.includes('ebook-dropcap"><b>'), false, 'Dropcap không được đặt lên thẻ <b>Cống hiến:</b>');
    assert.ok(doc.bodyHtml.includes('<div class="ebook-prose-lbl">Cống hiến</div><p class="ebook-prose ebook-dropcap">có công sưu tập'), 'Dropcap phải áp dụng lên chữ đầu nội dung và lọc bỏ gạch đầu dòng');
  });

  console.log(`\nTất cả ${passed} kiểm thử tính năng Ebook đều ĐẠT.`);
}

runTests();
