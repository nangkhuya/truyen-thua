import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

function loadProfileFormatters(): {
  formatVietnameseProperName: (value: string) => string;
  formatHaoSubtitle: (raw: string) => string;
  html: string;
} {
  const html = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
  const match = html.match(/<script type="text\/plain" id="tt-main">([\s\S]*?)<\/script>/);
  assert.ok(match && match[1], 'Không tìm thấy #tt-main trong index.html');
  const src = match[1];

  const startIdx = src.indexOf('function formatVietnameseProperName(');
  const endIdx = src.indexOf('function pnBioSummaryText(', startIdx);
  assert.ok(startIdx >= 0 && endIdx > startIdx, 'Không tìm thấy hàm formatHaoSubtitle trong index.html');

  const ctx = vm.createContext({});
  vm.runInContext(`${src.slice(startIdx, endIdx)}\nthis.exports = { formatVietnameseProperName, formatHaoSubtitle };`, ctx);
  return { ...(ctx.exports as { formatVietnameseProperName: (v: string) => string; formatHaoSubtitle: (r: string) => string }), html };
}

function runTests(): void {
  const { formatHaoSubtitle, html } = loadProfileFormatters();
  let passed = 0;
  const test = (name: string, fn: () => void) => {
    fn();
    console.log(`PASS: ${name}`);
    passed += 1;
  };

  test('1. Định dạng cặp Pháp tự - Pháp hiệu viết thường', () => {
    assert.equal(formatHaoSubtitle('như quang - tế minh'), 'tự Như Quang - hiệu Tế Minh');
    assert.equal(formatHaoSubtitle('  như   quang – tế   minh '), 'tự Như Quang - hiệu Tế Minh');
    assert.equal(formatHaoSubtitle('Như Quang - Tế Minh'), 'tự Như Quang - hiệu Tế Minh');
    assert.equal(formatHaoSubtitle('như quang / tế minh'), 'tự Như Quang - hiệu Tế Minh');
  });

  test('2. Không nhân đôi tiền tố khi người dùng đã nhập tự / hiệu', () => {
    assert.equal(formatHaoSubtitle('tự như quang - hiệu tế minh'), 'tự Như Quang - hiệu Tế Minh');
    assert.equal(formatHaoSubtitle('Pháp tự Như Quang, Pháp hiệu Tế Minh'), 'tự Như Quang - hiệu Tế Minh');
    assert.equal(formatHaoSubtitle('tự: đức nhuận - hiệu: minh hoàng'), 'tự Đức Nhuận - hiệu Minh Hoàng');
    assert.equal(formatHaoSubtitle('tự như quang hiệu tế minh'), 'tự Như Quang - hiệu Tế Minh');
  });

  test('3. Giữ nguyên từ chứa "tự" bên trong tên riêng khi có dấu phân cách', () => {
    assert.equal(formatHaoSubtitle('đại tự quang - tế minh'), 'tự Đại Tự Quang - hiệu Tế Minh');
  });

  test('4. Trường hợp chỉ nhập 1 phần hoặc chuỗi rỗng', () => {
    assert.equal(formatHaoSubtitle('tế minh'), 'hiệu Tế Minh');
    assert.equal(formatHaoSubtitle('tự đức nhuận'), 'tự Đức Nhuận');
    assert.equal(formatHaoSubtitle(''), '');
  });

  test('5. CSS .pn-hero không bị kế thừa flex từ header và .pn-stat-strip có layout responsive', () => {
    assert.match(html, /aside#pn \.pn-hero\{[^}]*display:block;[^}]*width:100%/);
    assert.match(html, /aside#pn \.pn-stat-strip\{[^}]*display:grid;width:100%/);
    assert.match(html, /@media \(max-width:760px\)\{aside#pn \.pn-hero\{/);
    assert.match(html, /@media \(max-width:340px\)\{aside#pn \.pn-stat-strip\{grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
  });

  test('6. Toàn bộ script #tt-main biên dịch không lỗi cú pháp', () => {
    const match = html.match(/<script type="text\/plain" id="tt-main">([\s\S]*?)<\/script>/);
    assert.ok(match && match[1]);
    assert.doesNotThrow(() => new Function(match[1]));
  });

  test('7. Niên biểu đổi "Đản sanh" thành "Ra đời" và hiển thị HT truyền giới / Tại Giới đàn', () => {
    const match = html.match(/<script type="text\/plain" id="tt-main">([\s\S]*?)<\/script>/);
    assert.ok(match && match[1]);
    const src = match[1];
    const startIdx = src.indexOf('function pnDateSortScore(');
    const endIdx = src.indexOf('function pnPeerContext(', startIdx);
    assert.ok(startIdx >= 0 && endIdx > startIdx);

    const ctx = vm.createContext({
      showEvidence: false,
      computePersonAgeDetails: () => null,
      yearFromEntry: (v: string) => {
        const m = String(v || '').match(/\d{4}/);
        return m ? Number(m[0]) : null;
      },
      monasticEventYear: () => null,
      estimatedHala: () => null,
      formatDateCalSupHtml: (s: string) => s,
      structuredDateText: (s: string) => String(s || ''),
      legacyHometown: () => 'Quảng Nam',
      normalizedMonasticEvents: (p: { monasticEvents?: Array<Record<string, unknown>> }) => p.monasticEvents || [],
      monasticEventDate: (ev: { from?: string }) => String(ev.from || ''),
      monasticEventLabel: (ev: { type?: string }) => String(ev.type || ''),
      lineSources: () => [],
      getPersonTempleStays: () => [],
      groupTempleStays: () => [],
      hasRecordedDeath: () => false,
      nz: (v: string) => String(v || '').toLowerCase()
    });
    vm.runInContext(`${src.slice(startIdx, endIdx)}\nthis.pnChronologyData = pnChronologyData;`, ctx);

    const chrono = (ctx.pnChronologyData as (p: unknown) => { items: Array<{ kind: string; title: string; sub: string }> })({
      born: '1930',
      monasticEvents: [
        { type: 'Thọ Sa di', from: '1945', preceptor: 'HT Giác Nguyên', ordainArena: 'Giới đàn Ấn Quang' },
        { type: 'Thọ cụ túc', from: '1950', preceptor: 'HT Thiện Hoa', ordainArena: 'Đại Giới đàn Hải Đức' }
      ]
    });

    const birthItem = chrono.items.find((x) => x.kind === 'birth');
    assert.ok(birthItem, 'Phải có mốc sinh trong niên biểu');
    assert.equal(birthItem.title, 'Ra đời');

    const sadiItem = chrono.items.find((x) => x.title === 'Thọ Sa di');
    assert.ok(sadiItem);
    assert.match(sadiItem.sub, /HT truyền giới: HT Giác Nguyên/);
    assert.match(sadiItem.sub, /Tại Giới đàn: Giới đàn Ấn Quang/);

    const cutucItem = chrono.items.find((x) => x.title === 'Thọ cụ túc');
    assert.ok(cutucItem);
    assert.match(cutucItem.sub, /HT truyền giới: HT Thiện Hoa/);
    assert.match(cutucItem.sub, /Tại Giới đàn: Đại Giới đàn Hải Đức/);
  });

  test('8. Form sự kiện chỉ hiện HT truyền giới và Tại Giới đàn cho Thọ Sa di / Thọ cụ túc', () => {
    const match = html.match(/<script type="text\/plain" id="tt-main">([\s\S]*?)<\/script>/);
    assert.ok(match && match[1]);
    const src = match[1];
    const rowStart = src.indexOf('function monasticSourceOptions(');
    const rowEnd = src.indexOf('function readDateDetails(', rowStart);
    const syncStart = src.indexOf('function syncEventExtras(');
    const syncEnd = src.indexOf('const F1=', syncStart);
    assert.ok(rowStart >= 0 && rowEnd > rowStart && syncStart >= 0 && syncEnd > syncStart);

    const ctx = vm.createContext({
      MONASTIC_EVENT_TYPES: ['Xuất gia', 'Thọ Sa di', 'Thọ cụ túc', 'Tấn phong', 'Trụ trì'],
      DATE_CALENDARS: [['unknown', 'Không rõ']],
      DATE_CERTAINTIES: [['unknown', 'Không rõ']],
      lineSources: () => [],
      esc: (v: unknown) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
    });
    vm.runInContext(
      `${src.slice(rowStart, rowEnd)}\n${src.slice(syncStart, syncEnd)}\nthis.monasticEventRow = monasticEventRow;\nthis.syncEventExtras = syncEventExtras;`,
      ctx
    );

    const monasticEventRow = ctx.monasticEventRow as (ev: Record<string, unknown>, idx: number) => string;
    const syncEventExtras = ctx.syncEventExtras as (row: unknown) => void;

    const xgHtml = monasticEventRow({ type: 'Xuất gia', from: '1960' }, 0);
    assert.match(xgHtml, /class="event-extra event-preceptor" hidden/);
    assert.match(xgHtml, /class="event-extra event-arena" hidden/);

    const sadiHtml = monasticEventRow({ type: 'Thọ Sa di', from: '1962', preceptor: 'HT Minh Đức', ordainArena: 'Giới đàn Từ Đàm' }, 0);
    assert.match(sadiHtml, /class="event-extra event-preceptor" >/);
    assert.match(sadiHtml, /class="event-extra event-arena" >/);
    assert.match(sadiHtml, /HT Minh Đức/);
    assert.match(sadiHtml, /Giới đàn Từ Đàm/);

    const fakeRow = (eventType: string) => {
      const els: Record<string, { value?: string; hidden: boolean }> = {
        '[data-event-field="type"]': { value: eventType, hidden: false },
        '.event-rank': { hidden: false },
        '.event-temple': { hidden: false },
        '.event-preceptor': { hidden: true },
        '.event-arena': { hidden: true }
      };
      return {
        els,
        querySelector: (sel: string) => els[sel] || null
      };
    };

    const rCutuc = fakeRow('Thọ cụ túc');
    syncEventExtras(rCutuc);
    assert.equal(rCutuc.els['.event-preceptor'].hidden, false);
    assert.equal(rCutuc.els['.event-arena'].hidden, false);

    const rTanPhong = fakeRow('Tấn phong');
    syncEventExtras(rTanPhong);
    assert.equal(rTanPhong.els['.event-preceptor'].hidden, true);
    assert.equal(rTanPhong.els['.event-arena'].hidden, true);
    assert.equal(rTanPhong.els['.event-rank'].hidden, false);
  });

  test('9. Thân Phụ / Thân Mẫu và Cống hiến đa mục hoạt động và đặt đúng vị trí sau Quê quán', () => {
    const match = html.match(/<script type="text\/plain" id="tt-main">([\s\S]*?)<\/script>/);
    assert.ok(match && match[1]);
    const src = match[1];
    const helperStart = src.indexOf('function normalizedParentEntry(');
    const helperEnd = src.indexOf('function setPnEditTab(', helperStart);
    assert.ok(helperStart >= 0 && helperEnd > helperStart);

    const ctx = vm.createContext({
      P: [],
      esc: (v: unknown) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
    });
    vm.runInContext(
      `${src.slice(helperStart, helperEnd)}\nthis.api = { parentsEditor, panelParentsMarkup, contribEventEditor, panelContribEventsMarkup, contribEventSummary, normalizedContributions, normalizedParents };`,
      ctx
    );

    const api = ctx.api as {
      parentsEditor: (p: unknown) => string;
      panelParentsMarkup: (p: unknown) => string;
      contribEventEditor: (p: unknown) => string;
      panelContribEventsMarkup: (p: unknown) => string;
      contribEventSummary: (p: unknown) => string;
    };

    const samplePerson = {
      father: { name: 'Nguyễn Văn An', years: '1910 – 1988', hometown: 'Thừa Thiên Huế' },
      mother: { name: 'Trần Thị Bình', years: '1915 – 1996', hometown: 'Quảng Trị' },
      contributions: [
        { id: 'ce-1', type: 'Phiên dịch kinh tạng', time: '1975 – 1985', title: 'Dịch bộ Kinh Hoa Nghiêm', note: 'Tại Tu viện Quảng Đức' }
      ]
    };

    const parentsEditHtml = api.parentsEditor(samplePerson);
    assert.match(parentsEditHtml, /Thân Phụ/);
    assert.match(parentsEditHtml, /Thân Mẫu/);
    assert.match(parentsEditHtml, /Nguyễn Văn An/);
    assert.match(parentsEditHtml, /Trần Thị Bình/);

    const parentsViewHtml = api.panelParentsMarkup(samplePerson);
    assert.match(parentsViewHtml, /Thân Phụ/);
    assert.match(parentsViewHtml, /1910 – 1988 · Thừa Thiên Huế/);
    assert.match(parentsViewHtml, /Thân Mẫu/);
    assert.match(parentsViewHtml, /1915 – 1996 · Quảng Trị/);

    const contribEditHtml = api.contribEventEditor(samplePerson);
    assert.match(contribEditHtml, /contribEventAdd/);
    assert.match(contribEditHtml, /Phiên dịch kinh tạng/);
    assert.match(contribEditHtml, /Dịch bộ Kinh Hoa Nghiêm/);

    const contribViewHtml = api.panelContribEventsMarkup(samplePerson);
    assert.match(contribViewHtml, /Phiên dịch kinh tạng/);
    assert.match(contribViewHtml, /1975 – 1985/);
    assert.match(contribViewHtml, /Dịch bộ Kinh Hoa Nghiêm/);
    assert.match(api.contribEventSummary(samplePerson), /Phiên dịch kinh tạng · 1975 – 1985: Dịch bộ Kinh Hoa Nghiêm — Tại Tu viện Quảng Đức/);

    // Verify order in panel() and form(): parents immediately follow hometown
    assert.match(src, /\$\{panelHometownStaysMarkup\(p\)\}\s*\$\{panelParentsMarkup\(p\)\}/);
    assert.match(src, /\$\{hometownStayEditor\(p\)\}\$\{parentsEditor\(p\)\}/);
  });

  console.log(`\nTất cả ${passed} test hiển thị hồ sơ đều ĐẠT.`);
}

runTests();

