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

  test('1. Script #tt-main biên dịch hợp lệ sau khi bổ sung menu Bảng (Nhánh & Hệ phả)', () => {
    assert.doesNotThrow(() => new Function(src));
  });

  test('2. Cấu trúc #sbPaneViz có menu con "Bảng" nằm trên "Danh mục", chứa "Bảng thành viên", "Nhánh", "Hệ phả"', () => {
    const paneStart = html.indexOf('id="sbPaneViz"');
    const paneEnd = html.indexOf('</section>', paneStart);
    assert.ok(paneStart >= 0 && paneEnd > paneStart, 'Không tìm thấy #sbPaneViz');
    const paneHtml = html.slice(paneStart, paneEnd);

    const tableSubStart = paneHtml.indexOf('data-sb-submenu="vizTable"');
    const catalogSubStart = paneHtml.indexOf('data-sb-submenu="vizCatalog"');
    assert.ok(tableSubStart >= 0, 'Thiếu submenu data-sb-submenu="vizTable"');
    assert.ok(catalogSubStart > tableSubStart, 'Submenu "Bảng" phải nằm phía trên "Danh mục"');

    const tableSubSlice = paneHtml.slice(tableSubStart, catalogSubStart);
    const catalogSubSlice = paneHtml.slice(catalogSubStart);

    assert.match(tableSubSlice, /<span class="sb-item-lbl">Bảng<\/span>/);

    const posMember = tableSubSlice.indexOf('data-mode="table"');
    const posBranch = tableSubSlice.indexOf('data-mode="branch-report"');
    const posBook = tableSubSlice.indexOf('data-mode="lineage-book"');
    assert.ok(posMember >= 0, 'Thiếu nút "Bảng thành viên" (data-mode="table") trong menu Bảng');
    assert.ok(posBranch > posMember, 'Nút "Nhánh" phải nằm sau nút "Bảng thành viên" trong menu Bảng');
    assert.ok(posBook > posBranch, 'Nút "Hệ phả" phải nằm sau nút "Nhánh" trong menu Bảng');

    const posAudit = tableSubSlice.indexOf('data-a="audit"');
    const posResearch = tableSubSlice.indexOf('data-mode="research"');
    assert.ok(posAudit > posBook, 'Nút "Kiểm tra & duyệt hồ sơ" phải nằm trong menu Bảng');
    assert.ok(posResearch > posAudit, 'Nút "Thống kê & Nghiên cứu" phải nằm trong menu Bảng');

    assert.match(tableSubSlice, /data-mode="table"[\s\S]*?<span class="sb-item-lbl">Bảng thành viên<\/span>/);
    assert.match(tableSubSlice, /data-mode="branch-report"[\s\S]*?<span class="sb-item-lbl">Nhánh<\/span>/);
    assert.match(tableSubSlice, /data-mode="lineage-book"[\s\S]*?<span class="sb-item-lbl">Hệ phả<\/span>/);
    assert.match(tableSubSlice, /data-a="audit"[\s\S]*?<span class="sb-item-lbl">Kiểm tra &amp; duyệt hồ sơ<\/span>/);
    assert.match(tableSubSlice, /data-mode="research"[\s\S]*?<span class="sb-item-lbl">Thống kê &amp; Nghiên cứu<\/span>/);

    assert.equal(catalogSubSlice.includes('data-mode="table"'), false, 'Không còn nút "Bảng thành viên" trong menu Danh mục');
    assert.equal(catalogSubSlice.includes('data-mode="research"'), false, 'Không còn nút "Thống kê & Nghiên cứu" rời bên ngoài menu Bảng');

    const lookupStart = html.indexOf('id="sbPaneLookup"');
    const lookupEnd = html.indexOf('</section>', lookupStart);
    const lookupHtml = html.slice(lookupStart, lookupEnd);
    assert.equal(lookupHtml.includes('data-a="audit"'), false, 'Đã chuyển "Kiểm tra & duyệt hồ sơ" ra khỏi tab Tra cứu');
    assert.equal(lookupHtml.includes('data-mode="research"'), false, 'Đã chuyển "Thống kê & Nghiên cứu" ra khỏi tab Tra cứu');
  });

  test('3. Đã đăng ký mode branch-report & lineage-book ở persistence, i18n, draw(), setVisualizationMode() và click handler', () => {
    assert.match(src, /VISUALIZATION_KEY[\s\S]{0,220}'branch-report','lineage-book'/);
    assert.match(src, /function renderVisualizationPanel\(\)\{[\s\S]*visualizationMode==='branch-report'[\s\S]*renderBranchReportView\(\)[\s\S]*visualizationMode==='lineage-book'[\s\S]*renderLineageBookView\(\)/);
    assert.match(src, /function setVisualizationMode\(mode\)\{if\(!\[[^\]]*'branch-report','lineage-book'/);
    assert.match(src, /function draw\(\)\{[\s\S]{0,260}'branch-report','lineage-book'/);
    assert.match(src, /function ensureAdminDataForCurrentData\(\)\{[\s\S]{0,500}'branch-report','lineage-book'/);
    assert.match(src, /#visualizationPanel \.viz-book-sheet a\[href\^="#viz-book-"\]/);
    assert.match(src, /\[data-a=vizDocPrint\],\[data-a=vizDocHtml\],\[data-a=vizDocMd\]/);

    // Kiểm tra từ điển i18n đã có Bảng, Nhánh, Hệ phả
    const tableMatches = src.match(/'Bảng':'[^']+'/g) || [];
    const branchMatches = src.match(/'Nhánh':'[^']+'/g) || [];
    const bookMatches = src.match(/'Hệ phả':'[^']+'/g) || [];
    assert.ok(tableMatches.length >= 3, 'Từ điển dịch phải có mục "Bảng" cho cả 3 ngôn ngữ');
    assert.ok(branchMatches.length >= 3, 'Từ điển dịch phải có mục "Nhánh" cho cả 3 ngôn ngữ');
    assert.ok(bookMatches.length >= 3, 'Từ điển dịch phải có mục "Hệ phả" cho cả 3 ngôn ngữ');
  });

  test('4. renderBranchReportView & renderLineageBookView tạo đủ nội dung Hình 1, Hình 2 và xuất Print/HTML/MD', () => {
    const docSlice = extractSlice(src, 'function getCurrentVizDocumentScope(){', '\nfunction svgForExport(){');

    const root = {
      id: 'p1',
      name: 'Tổ Lâm Tế Nghĩa Huyền',
      generation: 1,
      gender: 'Tăng',
      born: '',
      died: '866',
      sect: 'Dòng Lâm Tế',
      country: 'Trung Hoa (Tống)',
      notes: 'Đệ tử xuất sắc của Thiền sư Hoàng Bá Hy Vận.',
    };
    const disc1 = {
      id: 'p2',
      name: 'Tổ Hưng Hóa Tồn Tưởng',
      teacher: 'p1',
      generation: 2,
      gender: 'Tăng',
      born: '830',
      died: '888',
      sect: 'Dòng Lâm Tế',
      country: 'Trung Quốc',
      contrib: 'Sưu tập Lâm Tế Ngữ Lục',
      secular: 'Khổng',
    };
    const disc2 = {
      id: 'p3',
      name: 'Thích Minh An',
      teacher: 'p2',
      generation: 3,
      gender: 'Tăng',
      born: '860',
      died: '925',
      lineageStatus: 'former',
      lineageDepartReason: 'transfer',
      lineageDepartDate: '902',
    };
    const people = [root, disc1, disc2];
    const line = {
      id: 'l1',
      name: 'Tổ Đình Linh Phong',
      desc: 'Phả hệ truyền thừa qua các đời.',
      infoHtml: '<p>Thông tin sử liệu dòng truyền thừa.</p>',
      sources: [],
    };

    const classSet = new Set<string>();
    const panelEl: any = {
      innerHTML: '',
      classList: {
        add: (c: string) => classSet.add(c),
        remove: (...cs: string[]) => cs.forEach(c => classSet.delete(c)),
        contains: (c: string) => classSet.has(c),
      },
    };

    let previewCalls: Array<{ html: string; filename: string; title: string; markdown: string }> = [];
    let noteDownloads: Array<{ filename: string; text: string }> = [];
    let mdDownloads: Array<{ filename: string; markdown: string }> = [];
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
      visualizationMode: 'branch-report',
      $: (s: string) => (s === '#visualizationPanel' ? panelEl : null),
      by: (id: string) => people.find(x => String(x.id) === String(id)) || null,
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
      exportSectResidenceCountry: (p: any) => [p.sect, p.country].filter(Boolean).join(' · '),
      structuredDateText: (d: string) => d || '',
      formatDateCalSupHtml: (s: string) => String(s || ''),
      discipleRoleMarkup: () => '',
      normalizedParents: () => ({ father: {}, mother: {} }),
      monasticEventSummary: () => '',
      contribEventSummary: () => '',
      personDisplayRelations: () => [],
      evidenceExportMarkup: () => '',
      evidenceIndexMarkup: () => '',
      sanitize: (s: string) => String(s || ''),
      resolveDiscipleLineageState: (p: any) =>
        p.lineageStatus === 'former'
          ? { isFormer: true, edgeLabel: 'Chuyển chùa', reasonLabel: 'Chuyển chùa', summary: 'Đã rời nhánh (Chuyển chùa · 902)' }
          : { isFormer: false },
      exportBranchGroups: (list: any[]) => [
        { root, people: [root, disc1], isRoot: true, marked: false },
        { root: disc1, people: [disc1, disc2], isRoot: false, marked: false },
      ],
      exportDiscipleGroups: (g: any) =>
        g.root.id === 'p1'
          ? [{ key: 'tang', label: 'Đệ tử Tăng', people: [disc1] }]
          : [{ key: 'former', label: 'Đệ tử đã rời nhánh · lịch sử', people: [disc2] }],
      exportTreeCompare: (a: any, b: any) => String(a.id).localeCompare(String(b.id)),
      memberReportMarkdown: () => '# Bảng kê Markdown',
      lineageBookMarkdown: () => '# Tộc phả Markdown',
      scopeFileName: (scope: any, ext: string) => `${scope.title.replace(/\s+/g, '-').toLowerCase()}.${ext}`,
      renderBackToTreeButton: () => '<button data-a="vizMode" data-mode="tree">Về cây</button>',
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
        '\nthis.api = { setMode: (m)=>{ visualizationMode=m; }, setPeople: (arr)=>{ filteredVizPeople=()=>arr; }, renderBranchReportView, renderLineageBookView, handleVizDocumentExport };',
      ctx
    );

    const api = ctx.api as any;

    // A. Chế độ "Nhánh" (Hình 1)
    api.renderBranchReportView();
    const reportHtml: string = panelEl.innerHTML;
    assert.ok(reportHtml.includes('class="viz-report-sheet"'), 'Phải render .viz-report-sheet');
    assert.ok(reportHtml.includes('<h1>Tổ Đình Linh Phong</h1>'), 'Phải có tên dòng truyền thừa');
    for (const col of [
      'STT đệ tử',
      'Giới phẩm / Pháp danh / thế danh',
      'Đời',
      'Bổn sư',
      'Sinh – viên tịch',
      'Học vị',
      'Tông phái/ Trú xứ / Quốc gia',
      'Nguồn cũ / chưa phân loại',
    ]) {
      assert.ok(reportHtml.includes(`<th>${col}</th>`), `Thiếu cột bảng: ${col}`);
    }
    assert.ok(reportHtml.includes('class="branch-heading"'), 'Phải có tiêu đề nhóm nhánh');
    assert.ok(reportHtml.includes('class="branch-subheading"'), 'Phải có tiêu đề nhóm đệ tử');
    assert.ok(reportHtml.includes('class="detail"'), 'Phải có dòng chi tiết ghi chú / cống hiến');
    assert.ok(reportHtml.includes('class="viz-doc-person-btn" data-a="vizOpen" data-id="p2"'), 'Tên thành viên phải bấm mở hồ sơ được');
    assert.ok(reportHtml.includes('data-a="vizDocPrint"') && reportHtml.includes('data-a="vizDocHtml"') && reportHtml.includes('data-a="vizDocMd"'));

    // Kiểm tra nút xuất ở chế độ Nhánh
    api.handleVizDocumentExport('vizDocPrint');
    api.handleVizDocumentExport('vizDocHtml');
    api.handleVizDocumentExport('vizDocMd');
    assert.equal(previewCalls.length, 1);
    assert.equal(previewCalls[0].title, 'Bảng kê tiểu sử / tư liệu');
    assert.equal(noteDownloads.length, 1);
    assert.ok(noteDownloads[0].text.includes('<!doctype html>'));
    assert.equal(mdDownloads.length, 1);
    assert.equal(mdDownloads[0].markdown, '# Bảng kê Markdown');

    // B. Chế độ "Hệ phả" (Hình 2)
    api.setMode('lineage-book');
    api.renderLineageBookView();
    const bookHtml: string = panelEl.innerHTML;
    assert.ok(bookHtml.includes('class="viz-book-sheet-wrap"') && bookHtml.includes('class="viz-book-sheet"'));
    assert.ok(bookHtml.includes('class="cover"'), 'Phải có bìa tộc phả');
    assert.equal(bookHtml.includes('Thông tin dòng truyền thừa'), false, 'Không hiển thị mục Thông tin dòng truyền thừa trong Tộc phả dạng sách');
    assert.equal(bookHtml.includes('Thông tin sử liệu dòng truyền thừa'), false, 'Không hiển thị nội dung infoHtml trong Tộc phả dạng sách');
    assert.ok(bookHtml.includes('Mục lục theo đời'), 'Phải có Mục lục theo đời');
    assert.ok(bookHtml.includes('Mục lục theo nhánh'), 'Phải có Mục lục theo nhánh');
    assert.ok(bookHtml.includes('href="#viz-book-person-p1"'), 'Mục lục phải dùng neo #viz-book-* an toàn');
    assert.ok(bookHtml.includes('href="#viz-book-branch-1"'), 'Mục lục nhánh phải dùng neo #viz-book-branch-*');
    assert.ok(bookHtml.includes('class="viz-book-person-btn" data-a="vizOpen" data-id="p2"'), 'Tên vị trong sách phải bấm mở hồ sơ được');
    assert.ok(bookHtml.includes('Đệ tử đã rời nhánh · lịch sử'), 'Phải giữ nhóm đệ tử rời nhánh');

    // Kiểm tra nút xuất ở chế độ Hệ phả
    api.handleVizDocumentExport('vizDocPrint');
    assert.equal(previewCalls.length, 2);
    assert.equal(previewCalls[1].title, 'Tộc phả dạng sách');
    assert.equal(previewCalls[1].html.includes('Thông tin dòng truyền thừa'), false, 'Bản xuất HTML Tộc phả dạng sách cũng bỏ Thông tin dòng truyền thừa');
    assert.equal(src.includes('function lineageBookMarkdown') && src.slice(src.indexOf('function lineageBookMarkdown'), src.indexOf('function getCurrentVizDocumentScope')).includes('Thông tin dòng truyền thừa'), false, 'Markdown Tộc phả dạng sách cũng bỏ Thông tin dòng truyền thừa');

    // C. Trạng thái rỗng khi bộ lọc không khớp ai
    api.setPeople([]);
    api.renderBranchReportView();
    assert.ok(panelEl.innerHTML.includes('disabled'), 'Nút xuất phải disabled khi không có dữ liệu');
    assert.ok(panelEl.innerHTML.includes('Chưa có hồ sơ trong phạm vi hiển thị'));
    api.renderLineageBookView();
    assert.ok(panelEl.innerHTML.includes('disabled'));
    assert.ok(panelEl.innerHTML.includes('Chưa có hồ sơ trong phạm vi hiển thị'));
    assert.ok(toasts.length >= 2);
  });

  console.log(`\nTất cả ${passed} kiểm thử menu Bảng (Nhánh & Hệ phả) đều ĐẠT.`);
}

runTests();
