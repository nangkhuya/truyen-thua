import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

function loadEncryptionModules() {
  const html = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
  const match = html.match(/<script type="text\/plain" id="tt-main">([\s\S]*?)<\/script>/);
  assert.ok(match && match[1], 'Không tìm thấy #tt-main trong index.html');
  const src = match[1];

  const start = src.indexOf('let unlockedLineIds=new Set(),lineLockMode=\'\',lineLockTarget=\'\';');
  const end = src.indexOf('function closeLineLockDialog(', start);
  assert.ok(start >= 0 && end > start, 'Không tìm thấy khối hàm khóa và mã hóa JSON trong #tt-main');

  const elements = new Map<string, any>();
  const makeEl = (id: string) => {
    const classes = new Set<string>();
    const attrs = new Map<string, string>();
    const el = {
      id,
      hidden: false,
      disabled: false,
      value: '',
      textContent: '',
      innerHTML: '',
      title: '',
      dataset: {} as Record<string, string>,
      classList: {
        add: (c: string) => classes.add(c),
        remove: (c: string) => classes.delete(c),
        contains: (c: string) => classes.has(c)
      },
      setAttribute: (k: string, v: string) => attrs.set(k, v),
      getAttribute: (k: string) => attrs.get(k) ?? null,
      focus: () => {},
      select: () => {}
    };
    elements.set(id, el);
    return el;
  };

  for (const id of [
    '#viewOnlyStatus',
    '#lockChoiceModal',
    '#lockChoiceDescription',
    '#lockChoiceAppDesc',
    '#lockChoiceManageBtn',
    '#lockChoiceAppBtn',
    '#encryptJsonModal',
    '#encryptJsonScopeWrap',
    '#encryptJsonScope',
    '#encryptJsonPassword',
    '#encryptJsonConfirm',
    '#encryptJsonError',
    '#encryptJsonSubmitBtn',
    '#decryptJsonModal',
    '#decryptJsonDescription',
    '#decryptJsonPassword',
    '#decryptJsonError',
    '#decryptJsonSubmitBtn',
    '#lockm'
  ]) {
    makeEl(id);
  }

  const toasts: Array<{ msg: string; kind?: string }> = [];
  const ctx = vm.createContext({
    crypto: webcrypto,
    TextEncoder,
    TextDecoder,
    Uint8Array,
    Array,
    Set,
    Map,
    JSON,
    Math,
    Date,
    Promise,
    Error,
    Number,
    String,
    atob: (b64: string) => Buffer.from(b64, 'base64').toString('binary'),
    btoa: (bin: string) => Buffer.from(bin, 'binary').toString('base64'),
    setTimeout,
    clearTimeout,
    document: {
      querySelectorAll: () => []
    },
    $: (sel: string) => elements.get(sel) || null,
    esc: (s: string) => String(s || '').replace(/[<>&"]/g, ''),
    toast: (msg: string, kind?: string) => toasts.push({ msg, kind }),
    save: () => {},
    cur: 'l1',
    ed: null,
    JSON_EXPORT_NOTES: { version: 2 },
    LN: [
      { id: 'l1', name: 'Dòng Linh Sơn' },
      { id: 'l2', name: 'Dòng Bảo Quang' }
    ],
    ALL: [
      { id: 'p1', lin: 'l1', name: 'Thích Minh Tâm' },
      { id: 'p2', lin: 'l1', name: 'Thích Tuệ Quang' },
      { id: 'p3', lin: 'l2', name: 'Thích Diệu Pháp' }
    ],
    lineViewState: (id: string) => ({ zoom: 1, lineId: id }),
    allViewStates: () => ({ l1: { zoom: 1 }, l2: { zoom: 0.9 } })
  });

  const snippet = [
    src.slice(start, end),
    'this.api = {',
    '  ENCRYPTED_JSON_FORMAT, ENCRYPTED_JSON_ITERATIONS,',
    '  isEncryptedJsonPayload, encryptJsonData, decryptJsonEnvelope,',
    '  buildJsonExportPayload, openPasswordMenu, closePasswordMenu,',
    '  openEncryptJsonDialog, closeEncryptJsonDialog,',
    '  promptDecryptJsonObject, cancelDecryptJsonModal, submitDecryptJson,',
    '  syncCurrentLineLockUI, lineHasPassword, isLineLocked,',
    '  LN, unlockedLineIds,',
    '  setCur: (v) => { cur = v; }',
    '};'
  ].join('\n');

  vm.runInContext(snippet, ctx);
  return { html, src, elements, toasts, api: ctx.api as any };
}

async function runTests(): Promise<void> {
  const { html, src, elements, api } = loadEncryptionModules();
  let passed = 0;
  const test = async (name: string, fn: () => void | Promise<void>) => {
    await fn();
    console.log(`PASS: ${name}`);
    passed += 1;
  };

  await test('1. Toàn bộ script #tt-main biên dịch hợp lệ sau khi thêm lựa chọn mật khẩu & mã hóa JSON', () => {
    assert.doesNotThrow(() => new Function(src));
  });

  await test('2. Nút mật khẩu trên thanh công cụ & thẻ Home đều mở menu 2 tùy chọn "Khoá trên app" và "Khóa dữ liệu"', () => {
    assert.equal(html.includes('id="viewOnlyStatus" class="view-only-status" data-a="openPasswordMenu"'), true);
    assert.equal(src.includes('data-a="openPasswordMenu"'), true);

    const choiceStart = html.indexOf('<div id="lockChoiceModal"');
    const choiceEnd = html.indexOf('<div id="encryptJsonModal"', choiceStart);
    assert.ok(choiceStart >= 0 && choiceEnd > choiceStart);
    const choiceHtml = html.slice(choiceStart, choiceEnd);
    assert.equal(choiceHtml.includes('Khoá trên app'), true);
    assert.equal(choiceHtml.includes('Khóa dữ liệu'), true);
    assert.equal(choiceHtml.includes('data-a="chooseAppLock"'), true);
    assert.equal(choiceHtml.includes('data-a="chooseDataLock"'), true);
    assert.equal(choiceHtml.includes('data-a="chooseAppLockManage"'), true);

    assert.equal(html.includes('id="encryptJsonModal"'), true);
    assert.equal(html.includes('id="decryptJsonModal"'), true);
    assert.equal(html.includes('data-a="openEncryptJson"'), true);
  });

  await test('3. Tất cả luồng nạp / khôi phục / gộp JSON và Google Drive đều hỗ trợ giải mã tệp mã hóa', () => {
    assert.equal(src.includes("['decryptJsonModal',()=>cancelDecryptJsonModal()]"), true);
    assert.equal(src.includes("['encryptJsonModal',()=>closeEncryptJsonDialog()]"), true);
    assert.equal(src.includes("['lockChoiceModal',()=>closePasswordMenu()]"), true);

    const decryptCalls = src.match(/promptDecryptJsonObject\(/g) || [];
    assert.ok(decryptCalls.length >= 4, 'Phải có ít nhất 4 điểm gọi giải mã (importLineJSONFile, applyImport, diffJson, gdDownloadFileJson)');
    assert.equal(src.includes('await gdDownloadFileJson(file.id,{decrypt:true})'), true);
  });

  await test('4. encryptJsonData & decryptJsonEnvelope mã hóa/giải mã đúng vòng đời cho phạm vi dòng và toàn bộ dữ liệu', async () => {
    const linePayload = api.buildJsonExportPayload('line', 'l1');
    assert.equal(linePayload.lineages.length, 1);
    assert.equal(linePayload.people.length, 2);

    const envelope = await api.encryptJsonData(linePayload, 'matkhau-123', { scope: 'line' });
    assert.equal(envelope.format, 'truyenthua-encrypted-json');
    assert.equal(envelope.cipher, 'AES-GCM');
    assert.equal(envelope.scope, 'line');
    assert.equal(api.isEncryptedJsonPayload(envelope), true);
    assert.equal(api.isEncryptedJsonPayload(linePayload), false);
    assert.equal(api.isEncryptedJsonPayload({ format: 'truyenthua-encrypted-json' }), false);

    const norm = <T>(v: T): T => JSON.parse(JSON.stringify(v));
    const decrypted = await api.decryptJsonEnvelope(envelope, 'matkhau-123');
    assert.deepEqual(norm(decrypted), norm(linePayload));

    const allPayload = api.buildJsonExportPayload('all');
    assert.equal(allPayload.lineages.length, 2);
    assert.equal(allPayload.people.length, 3);
    const allEnvelope = await api.encryptJsonData(allPayload, 'zen-lineage-2026', { scope: 'all' });
    const allDecrypted = await api.decryptJsonEnvelope(allEnvelope, 'zen-lineage-2026');
    assert.deepEqual(norm(allDecrypted), norm(allPayload));
  });

  await test('5. Kiểm tra mật khẩu ngắn, sai mật khẩu và dữ liệu bị chỉnh sửa đều bị từ chối', async () => {
    const payload = api.buildJsonExportPayload('all');
    await assert.rejects(() => api.encryptJsonData(payload, '12345'), /6 ký tự/);

    const envelope = await api.encryptJsonData(payload, 'secret-pass', { scope: 'all' });
    await assert.rejects(() => api.decryptJsonEnvelope(envelope, 'wrong-pass'), /chưa đúng|thay đổi/);

    const tampered = { ...envelope, payload: envelope.payload.slice(0, -4) + 'AAAA' };
    await assert.rejects(() => api.decryptJsonEnvelope(tampered, 'secret-pass'), /chưa đúng|thay đổi/);
  });

  await test('6. syncCurrentLineLockUI và openPasswordMenu cập nhật đúng trạng thái unset / locked / unlocked', () => {
    // 1. Chưa đặt mật khẩu
    delete api.LN[0].passwordHash;
    delete api.LN[0].passwordSalt;
    api.unlockedLineIds.clear();
    api.syncCurrentLineLockUI();
    assert.equal(elements.get('#viewOnlyStatus').dataset.a, 'openPasswordMenu');
    assert.equal(elements.get('#viewOnlyStatus').dataset.lockState, 'unset');

    api.openPasswordMenu('l1');
    assert.equal(elements.get('#lockChoiceModal').classList.contains('open'), true);
    assert.equal(elements.get('#lockChoiceManageBtn').hidden, true);
    assert.match(elements.get('#lockChoiceDescription').textContent, /Chưa đặt mật khẩu trên app/);

    // 2. Đã đặt mật khẩu & đang khóa
    api.LN[0].passwordHash = 'hash';
    api.LN[0].passwordSalt = 'salt';
    api.syncCurrentLineLockUI();
    assert.equal(elements.get('#viewOnlyStatus').dataset.lockState, 'locked');
    api.openPasswordMenu('l1');
    assert.equal(elements.get('#lockChoiceManageBtn').hidden, true);
    assert.match(elements.get('#lockChoiceDescription').textContent, /Đang khóa trên app/);

    // 3. Đã mở khóa
    api.unlockedLineIds.add('l1');
    api.syncCurrentLineLockUI();
    assert.equal(elements.get('#viewOnlyStatus').dataset.lockState, 'unlocked');
    api.openPasswordMenu('l1');
    assert.equal(elements.get('#lockChoiceManageBtn').hidden, false);
    assert.match(elements.get('#lockChoiceDescription').textContent, /Đang mở khóa trên app/);
  });

  await test('7. promptDecryptJsonObject giải mã qua submitDecryptJson và trả về null khi hủy', async () => {
    const raw = api.buildJsonExportPayload('line', 'l1');
    const envelope = await api.encryptJsonData(raw, 'pass-999', { scope: 'line' });

    const pendingWrong = api.promptDecryptJsonObject(envelope, 'test-locked.json');
    assert.equal(elements.get('#decryptJsonModal').classList.contains('open'), true);
    elements.get('#decryptJsonPassword').value = 'wrong-pass';
    await api.submitDecryptJson();
    assert.equal(elements.get('#decryptJsonModal').classList.contains('open'), true);
    assert.equal(elements.get('#decryptJsonError').hidden, false);

    elements.get('#decryptJsonPassword').value = 'pass-999';
    await api.submitDecryptJson();
    const res = await pendingWrong;
    assert.deepEqual(JSON.parse(JSON.stringify(res)), JSON.parse(JSON.stringify(raw)));
    assert.equal(elements.get('#decryptJsonModal').classList.contains('open'), false);

    const pendingCancel = api.promptDecryptJsonObject(envelope, 'cancel.json');
    api.cancelDecryptJsonModal();
    const cancelled = await pendingCancel;
    assert.equal(cancelled, null);
    assert.equal(elements.get('#decryptJsonModal').classList.contains('open'), false);
  });

  console.log(`\nTất cả ${passed} test mã hóa JSON & menu mật khẩu đều ĐẠT.`);
}

runTests();
