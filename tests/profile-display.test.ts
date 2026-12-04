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

  console.log(`\nTất cả ${passed} test hiển thị hồ sơ đều ĐẠT.`);
}

runTests();
