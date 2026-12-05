import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { composeFromSyllables, lookupHanViet } from '../src/hanvietAddon.ts';

let passed = 0;

function runCase(name: string, fn: () => void): void {
  fn();
  passed += 1;
  console.log(`PASS: ${name}`);
}

runCase('1. Chữ Hán (Phồn / Giản) -> Hán cổ, Hán kim, Pinyin, Hán Việt', () => {
  const tradRes = lookupHanViet('釋明心');
  assert.equal(tradRes.detectedMode, 'hanzi');
  assert.equal(tradRes.traditional, '釋明心');
  assert.equal(tradRes.simplified, '释明心');
  assert.equal(tradRes.pinyinSymbol, 'shì míng xīn');
  assert.equal(tradRes.hanviet, 'thích minh tâm');
  assert.equal(tradRes.chars.length, 3);

  const simpRes = lookupHanViet('传承');
  assert.equal(simpRes.detectedMode, 'hanzi');
  assert.equal(simpRes.traditional, '傳承');
  assert.equal(simpRes.simplified, '传承');
  assert.equal(simpRes.pinyinSymbol, 'chuán chéng');
  assert.equal(simpRes.hanviet, 'truyền thừa');
});

runCase('2. Hán Việt -> Hán cổ, Hán kim, Pinyin (hỗ trợ cả dấu thanh cũ & mới)', () => {
  const res1 = lookupHanViet('Truyền thừa');
  assert.equal(res1.detectedMode, 'hanviet');
  assert.equal(res1.traditional, '傳承');
  assert.equal(res1.simplified, '传承');
  assert.equal(res1.pinyinSymbol, 'chuán chéng');

  const res2 = lookupHanViet('Hòa thượng');
  assert.equal(res2.detectedMode, 'hanviet');
  assert.equal(res2.traditional, '和尚');
  assert.equal(res2.simplified, '和尚');
  assert.equal(res2.pinyinSymbol, 'hé shàng');

  const res3 = lookupHanViet('Thích Minh Tâm');
  assert.equal(res3.traditional, '釋明心');
  assert.equal(res3.simplified, '释明心');
});

runCase('3. Pinyin (có dấu và dạng số) -> Hán cổ, Hán kim, Hán Việt', () => {
  const sym = lookupHanViet('chuán chéng');
  assert.equal(sym.detectedMode, 'pinyin');
  assert.equal(sym.traditional, '傳承');
  assert.equal(sym.simplified, '传承');
  assert.equal(sym.hanviet, 'truyền thừa');

  const num = lookupHanViet('chuan2 cheng2');
  assert.equal(num.detectedMode, 'pinyin');
  assert.equal(num.traditional, '傳承');

  const hanziPinyin = lookupHanViet('hàn zì');
  assert.equal(hanziPinyin.detectedMode, 'pinyin');
  assert.equal(hanziPinyin.traditional, '漢字');
  assert.equal(hanziPinyin.simplified, '汉字');
  assert.equal(hanziPinyin.hanviet, 'hán tự');
});

runCase('4. Xử lý âm ü / u: giữa pinyin-pro và hanvietData (nữ, lữ)', () => {
  const nu = lookupHanViet('女');
  assert.equal(nu.hanviet, 'nữ');
  const lu = lookupHanViet('僧侶');
  assert.equal(lu.hanviet, 'tăng lữ');
});

runCase('5. Đổi chữ ứng viên theo từng âm tiết bằng composeFromSyllables', () => {
  const base = lookupHanViet('truyền thừa', 'hanviet');
  assert.equal(base.syllables.length, 2);
  const altIdx = base.syllables[1].candidates.findIndex((c) => c.trad === '乘');
  assert.ok(altIdx >= 0, 'Phải có chữ 乘 trong ứng viên của "thừa"');
  const swapped = composeFromSyllables(base.syllables, [0, altIdx], 'hanviet', 'truyền thừa');
  assert.equal(swapped.traditional, '傳乘');
  assert.equal(swapped.simplified, '传乘');
});

runCase('6. Tích hợp UI lazy-load trong index.html không chặn tải ban đầu', () => {
  const html = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
  assert.equal(html.includes('id="hanvietm"'), true);
  assert.equal(html.includes('data-a="openHanViet"'), true);
  assert.equal(html.includes('data-a="openHanVietForField"'), true);
  // Đảm bảo không nhúng tĩnh script nặng vào <head>
  const headSection = html.slice(0, html.indexOf('</head>'));
  assert.equal(headSection.includes('hanviet-addon.js'), false);
  // Kiểm tra cú pháp #tt-main vẫn hợp lệ
  const match = html.match(/<script type="text\/plain" id="tt-main">([\s\S]*?)<\/script>/);
  assert.ok(match && match[1]);
  assert.doesNotThrow(() => new Function(match[1]));
});

console.log(`\nTất cả ${passed} test từ điển & chuyển đổi Hán Việt đều ĐẠT.`);
