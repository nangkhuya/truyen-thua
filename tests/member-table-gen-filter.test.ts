import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

interface PersonStub {
  id: string;
  name: string;
  genZeroBased: number;
}

interface TableGenFilterExports {
  parseVizTableGenValue: (raw: unknown) => string;
  normalizeVizTableGenRange: (fromRaw: unknown, toRaw: unknown, changedId?: string) => { from: string; to: string };
  vizPersonMatchesTableGenRange: (p: PersonStub, fromRaw: unknown, toRaw: unknown) => boolean;
  formatVizTableGenRangeLabel: (fromRaw: unknown, toRaw: unknown) => string;
  html: string;
  src: string;
}

function loadTableGenFilterHelpers(): TableGenFilterExports {
  const html = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
  const match = html.match(/<script type="text\/plain" id="tt-main">([\s\S]*?)<\/script>/);
  assert.ok(match && match[1], 'Không tìm thấy #tt-main trong index.html');
  const src = match[1];

  const startIdx = src.indexOf('function parseVizTableGenValue(');
  const endIdx = src.indexOf('function syncVizTableGenControls(', startIdx);
  assert.ok(startIdx >= 0 && endIdx > startIdx, 'Không tìm thấy các hàm lọc theo đời trong index.html');

  const ctx = vm.createContext({
    gen: (p: PersonStub) => p.genZeroBased,
  });
  vm.runInContext(
    `${src.slice(startIdx, endIdx)}\nthis.exports = { parseVizTableGenValue, normalizeVizTableGenRange, vizPersonMatchesTableGenRange, formatVizTableGenRangeLabel };`,
    ctx,
  );
  return {
    ...(ctx.exports as Omit<TableGenFilterExports, 'html' | 'src'>),
    html,
    src,
  };
}

function runTests(): void {
  const {
    parseVizTableGenValue,
    normalizeVizTableGenRange,
    vizPersonMatchesTableGenRange,
    formatVizTableGenRangeLabel,
    html,
    src,
  } = loadTableGenFilterHelpers();

  let passed = 0;
  const test = (name: string, fn: () => void) => {
    fn();
    console.log(`PASS: ${name}`);
    passed += 1;
  };

  test('1. Cú pháp JavaScript trong #tt-main hợp lệ', () => {
    assert.doesNotThrow(() => new vm.Script(src, { filename: 'tt-main.js' }));
  });

  test('2. Chuẩn hóa giá trị đời hợp lệ và loại giá trị sai', () => {
    assert.equal(parseVizTableGenValue('3'), '3');
    assert.equal(parseVizTableGenValue(' 5 '), '5');
    assert.equal(parseVizTableGenValue(1), '1');
    assert.equal(parseVizTableGenValue(''), '');
    assert.equal(parseVizTableGenValue('0'), '');
    assert.equal(parseVizTableGenValue('-2'), '');
    assert.equal(parseVizTableGenValue('abc'), '');
    assert.equal(parseVizTableGenValue(null), '');
  });

  test('3. Chuẩn hóa khoảng đời và tự động cân bằng khi nhập ngược', () => {
    assert.deepEqual({ ...normalizeVizTableGenRange('3', '5') }, { from: '3', to: '5' });
    assert.deepEqual({ ...normalizeVizTableGenRange('3', '') }, { from: '3', to: '' });
    assert.deepEqual({ ...normalizeVizTableGenRange('', '5') }, { from: '', to: '5' });
    assert.deepEqual({ ...normalizeVizTableGenRange('4', '4') }, { from: '4', to: '4' });
    assert.deepEqual({ ...normalizeVizTableGenRange('6', '3', 'vizTableGenFrom') }, { from: '6', to: '6' });
    assert.deepEqual({ ...normalizeVizTableGenRange('6', '3', 'vizTableGenTo') }, { from: '3', to: '3' });
    assert.deepEqual({ ...normalizeVizTableGenRange('6', '3') }, { from: '3', to: '6' });
  });

  test('4. Lọc thành viên từ đời 3 đến đời 5 và các mốc biên', () => {
    const members: PersonStub[] = [1, 2, 3, 4, 5, 6, 7].map((life) => ({
      id: `p${life}`,
      name: `Vị đời ${life}`,
      genZeroBased: life - 1,
    }));

    assert.deepEqual(
      members.filter((p) => vizPersonMatchesTableGenRange(p, '3', '5')).map((p) => p.id),
      ['p3', 'p4', 'p5'],
    );
    assert.deepEqual(
      members.filter((p) => vizPersonMatchesTableGenRange(p, '3', '3')).map((p) => p.id),
      ['p3'],
    );
    assert.deepEqual(
      members.filter((p) => vizPersonMatchesTableGenRange(p, '5', '')).map((p) => p.id),
      ['p5', 'p6', 'p7'],
    );
    assert.deepEqual(
      members.filter((p) => vizPersonMatchesTableGenRange(p, '', '2')).map((p) => p.id),
      ['p1', 'p2'],
    );
    assert.equal(
      members.filter((p) => vizPersonMatchesTableGenRange(p, '', '')).length,
      7,
    );
  });

  test('5. Định dạng nhãn khoảng đời hiển thị tiếng Việt', () => {
    assert.equal(formatVizTableGenRangeLabel('3', '5'), 'Đời 3–5');
    assert.equal(formatVizTableGenRangeLabel('3', '3'), 'Đời 3');
    assert.equal(formatVizTableGenRangeLabel('3', ''), 'Từ đời 3');
    assert.equal(formatVizTableGenRangeLabel('', '5'), 'Đến đời 5');
    assert.equal(formatVizTableGenRangeLabel('', ''), '');
  });

  test('6. Thành phần UI lọc theo đời có mặt trong Bảng thành viên và CSS responsive', () => {
    assert.match(html, /id="vizTableGenFilter"/);
    assert.match(html, /id="vizTableGenFrom"/);
    assert.match(html, /id="vizTableGenTo"/);
    assert.match(html, /id="vizTableGenClear"/);
    assert.match(html, /data-a="vizTableGenClear"/);
    assert.match(html, /data-a="vizTableClearAll"/);
    assert.match(html, /#visualizationPanel \.viz-table-gen-filter\.is-active\{/);
    assert.match(html, /@media\(max-width:639px\)\{\s*#visualizationPanel \.viz-table-search-controls\{/);
  });

  console.log(`\nTất cả ${passed} test lọc danh sách thành viên theo đời đều ĐẠT.`);
}

runTests();
