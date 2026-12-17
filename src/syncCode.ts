// =============================================================================
// CLIENT-SIDE LINEAGE SYNC CODE (GZIP + BASE64URL + CHECKSUM)
// Pure client-side — zero server or Firestore dependency.
// =============================================================================

export const SYNC_CODE_PREFIX_GZIP = 'TRUYENTHUA-SYNC-V1:';
export const SYNC_CODE_PREFIX_RAW = 'TRUYENTHUA-SYNC-V1-RAW:';
export const SYNC_CODE_WARN_BYTES = 35 * 1024; // ~35 KB (in 30–50 KB warning band)
export const SYNC_CODE_HIGH_BYTES = 50 * 1024; // 50 KB strong warning

export interface SyncEnvelope {
  format: 'truyen-thua-sync';
  version: 1;
  exportedAt: string;
  checksum: string;
  line: Record<string, unknown>;
  people: Array<Record<string, unknown>>;
}

export interface EncodedSyncResult {
  code: string;
  compressed: boolean;
  codeBytes: number;
  rawBytes: number;
  checksum: string;
  memberCount: number;
  lineName: string;
  warnLevel: 'none' | 'warn' | 'high';
}

interface AppGlobals {
  LN?: Array<Record<string, unknown>>;
  ALL?: Array<Record<string, unknown>>;
  cur?: string | null;
  openLine?: (id: string) => void;
  save?: () => void;
  homeDraw?: () => void;
  toast?: (msg: string, kind?: string) => void;
}

function getAppGlobals(): AppGlobals {
  return window as unknown as AppGlobals;
}

function notifyToast(msg: string, kind?: string): void {
  const g = getAppGlobals();
  if (typeof g.toast === 'function') g.toast(msg, kind);
}

function escapeHtml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatKb(bytes: number): string {
  return `${(bytes / 1024).toFixed(1)} KB`;
}

function utf8ByteLength(str: string): number {
  return new TextEncoder().encode(str).length;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(base64Url: string): Uint8Array {
  const clean = base64Url.replace(/\s+/g, '');
  if (!/^[A-Za-z0-9\-_]+$/.test(clean)) {
    throw new Error('Chuỗi mã đồng bộ chứa ký tự không hợp lệ.');
  }
  const padded = clean.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  const base64 = padded + '='.repeat(padLen);
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function computeSyncChecksum(input: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < input.length; i += 1) {
    const ch = input.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const partA = (h1 >>> 0).toString(16).padStart(8, '0');
  const partB = (h2 >>> 0).toString(16).padStart(8, '0');
  return `v1-${partA}${partB}`;
}

function canonicalChecksumPayload(
  line: Record<string, unknown>,
  people: Array<Record<string, unknown>>,
  exportedAt: string
): string {
  return `${JSON.stringify(line)}|${JSON.stringify(people)}|${exportedAt}`;
}

async function gzipCompress(bytes: Uint8Array): Promise<Uint8Array | null> {
  if (typeof CompressionStream === 'undefined') return null;
  try {
    const stream = new CompressionStream('gzip');
    const writer = stream.writable.getWriter();
    await writer.write(bytes as unknown as BufferSource);
    await writer.close();
    const buf = await new Response(stream.readable).arrayBuffer();
    return new Uint8Array(buf);
  } catch {
    return null;
  }
}

async function gzipDecompress(bytes: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('Trình duyệt này chưa hỗ trợ giải nén gzip. Hãy dùng file .json để nhập dữ liệu.');
  }
  try {
    const stream = new DecompressionStream('gzip');
    const writer = stream.writable.getWriter();
    await writer.write(bytes as unknown as BufferSource);
    await writer.close();
    const buf = await new Response(stream.readable).arrayBuffer();
    return new Uint8Array(buf);
  } catch {
    throw new Error('Mã đồng bộ bị hỏng hoặc bị cắt bớt khi sao chép (lỗi giải nén). Hãy thử lại hoặc dùng file .json.');
  }
}

export async function encodeLineToSyncCode(
  line: Record<string, unknown>,
  people: Array<Record<string, unknown>>
): Promise<EncodedSyncResult> {
  const exportedAt = new Date().toISOString();
  const safeLine = { ...line };
  const safePeople = Array.isArray(people) ? people : [];
  const checksum = computeSyncChecksum(canonicalChecksumPayload(safeLine, safePeople, exportedAt));
  const envelope: SyncEnvelope = {
    format: 'truyen-thua-sync',
    version: 1,
    exportedAt,
    checksum,
    line: safeLine,
    people: safePeople
  };
  const jsonText = JSON.stringify(envelope);
  const rawBytes = new TextEncoder().encode(jsonText);
  const compressedBytes = await gzipCompress(rawBytes);

  let code: string;
  let compressed: boolean;
  if (compressedBytes && compressedBytes.length < rawBytes.length) {
    code = SYNC_CODE_PREFIX_GZIP + bytesToBase64Url(compressedBytes);
    compressed = true;
  } else {
    code = SYNC_CODE_PREFIX_RAW + bytesToBase64Url(rawBytes);
    compressed = false;
  }

  const codeBytes = utf8ByteLength(code);
  const warnLevel: 'none' | 'warn' | 'high' =
    codeBytes > SYNC_CODE_HIGH_BYTES ? 'high' : codeBytes > SYNC_CODE_WARN_BYTES ? 'warn' : 'none';

  return {
    code,
    compressed,
    codeBytes,
    rawBytes: rawBytes.length,
    checksum,
    memberCount: safePeople.length,
    lineName: String(safeLine.name || safeLine.id || 'Dòng truyền thừa'),
    warnLevel
  };
}

export async function decodeSyncCode(rawInput: string): Promise<SyncEnvelope> {
  const trimmed = String(rawInput || '').trim().replace(/\s+/g, '');
  if (!trimmed) {
    throw new Error('Bạn chưa dán mã đồng bộ.');
  }

  let jsonBytes: Uint8Array;
  if (trimmed.startsWith(SYNC_CODE_PREFIX_GZIP)) {
    const encoded = trimmed.slice(SYNC_CODE_PREFIX_GZIP.length);
    if (!encoded) throw new Error('Mã đồng bộ bị trống sau tiền tố.');
    const compressedBytes = base64UrlToBytes(encoded);
    jsonBytes = await gzipDecompress(compressedBytes);
  } else if (trimmed.startsWith(SYNC_CODE_PREFIX_RAW)) {
    const encoded = trimmed.slice(SYNC_CODE_PREFIX_RAW.length);
    if (!encoded) throw new Error('Mã đồng bộ bị trống sau tiền tố.');
    jsonBytes = base64UrlToBytes(encoded);
  } else {
    throw new Error('Định dạng mã đồng bộ không đúng (cần bắt đầu bằng TRUYENTHUA-SYNC-V1:).');
  }

  let parsed: unknown;
  try {
    const text = new TextDecoder().decode(jsonBytes);
    parsed = JSON.parse(text);
  } catch {
    throw new Error('Không thể đọc dữ liệu bên trong mã đồng bộ (JSON hỏng hoặc bị cắt).');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Dữ liệu mã đồng bộ không hợp lệ.');
  }
  const env = parsed as Partial<SyncEnvelope>;
  if (env.format !== 'truyen-thua-sync' || env.version !== 1) {
    throw new Error('Phiên bản mã đồng bộ không được hỗ trợ.');
  }
  if (!env.line || typeof env.line !== 'object' || !env.line.id) {
    throw new Error('Thiếu thông tin dòng truyền thừa trong mã đồng bộ.');
  }
  if (!Array.isArray(env.people)) {
    throw new Error('Thiếu danh sách hồ sơ thành viên trong mã đồng bộ.');
  }
  if (typeof env.checksum !== 'string' || typeof env.exportedAt !== 'string') {
    throw new Error('Thiếu mã kiểm tra (checksum) trong mã đồng bộ.');
  }

  const expectedChecksum = computeSyncChecksum(
    canonicalChecksumPayload(env.line, env.people, env.exportedAt)
  );
  if (env.checksum !== expectedChecksum) {
    throw new Error(
      'Kiểm tra checksum thất bại — mã có thể bị cắt, dư ký tự hoặc bị chỉnh sửa. Hãy sao chép lại đầy đủ hoặc chuyển sang dùng file .json.'
    );
  }

  return env as SyncEnvelope;
}

function downloadLineJsonFallback(
  line: Record<string, unknown>,
  people: Array<Record<string, unknown>>
): void {
  const slug = String(line.name || line.id || 'dong-truyen-thua')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'dong-truyen-thua';
  const payload = JSON.stringify({ line, people, exportedAt: new Date().toISOString() }, null, 2);
  const blob = new Blob([payload], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${slug}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  notifyToast(`Đã tải file ${slug}.json`);
}

function makeUniqueLineId(existingIds: Set<string>, baseId: string): string {
  const clean = String(baseId || 'line').replace(/[^a-zA-Z0-9_-]/g, '-');
  if (!existingIds.has(clean)) return clean;
  let n = 2;
  while (existingIds.has(`${clean}-copy-${n}`)) n += 1;
  return `${clean}-copy-${n}`;
}

function importEnvelopeToApp(env: SyncEnvelope, mode: 'replace' | 'copy'): string {
  const g = getAppGlobals();
  if (!Array.isArray(g.LN) || !Array.isArray(g.ALL)) {
    throw new Error('Ứng dụng chưa sẵn sàng, vui lòng thử lại sau vài giây.');
  }

  const incomingId = String(env.line.id);
  const existingIds = new Set(g.LN.map((x) => String(x.id)));
  const targetId =
    mode === 'copy' ? makeUniqueLineId(existingIds, incomingId) : incomingId;

  const lineCopy: Record<string, unknown> = {
    ...env.line,
    id: targetId
  };
  if (mode === 'copy' && existingIds.has(incomingId)) {
    lineCopy.name = `${String(env.line.name || 'Dòng truyền thừa')} (Bản sao)`;
  }

  const peopleCopy = env.people.map((p) => ({
    ...p,
    lin: targetId
  }));

  const existingIdx = g.LN.findIndex((x) => String(x.id) === targetId);
  if (existingIdx >= 0 && mode === 'replace') {
    g.LN[existingIdx] = lineCopy;
  } else {
    g.LN.push(lineCopy);
  }

  const others = g.ALL.filter((p) => String(p.lin) !== targetId);
  g.ALL.splice(0, g.ALL.length, ...others, ...peopleCopy);

  if (typeof g.save === 'function') g.save();
  if (typeof g.homeDraw === 'function') g.homeDraw();
  if (typeof g.openLine === 'function') g.openLine(targetId);

  const label = String(lineCopy.name || targetId);
  notifyToast(`Đã nhập “${label}” (${peopleCopy.length} vị) từ mã đồng bộ`);
  return targetId;
}

// =============================================================================
// MODAL UI
// =============================================================================
const MODAL_ID = 'ttSyncCodeModal';
const STYLE_ID = 'ttSyncCodeStyles';
let lastEncoded: EncodedSyncResult | null = null;
let lastLinePair: { line: Record<string, unknown>; people: Array<Record<string, unknown>> } | null = null;
let lastDecoded: SyncEnvelope | null = null;
let currentTab: 'export' | 'import' = 'export';

function ensureStyles(): void {
  if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
    #${MODAL_ID} {
      position: fixed;
      inset: 0;
      z-index: 9950;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 16px;
      background: rgba(15, 23, 20, 0.56);
      backdrop-filter: blur(4px);
      font-family: system-ui, -apple-system, sans-serif;
    }
    #${MODAL_ID}[hidden] { display: none !important; }
    .tt-sync-card {
      width: min(560px, 100%);
      max-height: 90vh;
      overflow: auto;
      background: #fffdfa;
      color: #1f2a2e;
      border-radius: 16px;
      border: 1px solid rgba(63, 98, 72, 0.24);
      box-shadow: 0 24px 60px rgba(0, 0, 0, 0.26);
      padding: 18px 20px;
    }
    .tt-sync-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      margin-bottom: 12px;
    }
    .tt-sync-title { margin: 0; font-size: 17px; font-weight: 700; color: #1f2a2e; }
    .tt-sync-close {
      border: none;
      background: transparent;
      font-size: 22px;
      line-height: 1;
      cursor: pointer;
      color: #57534e;
      padding: 2px 6px;
      border-radius: 8px;
    }
    .tt-sync-close:hover { background: rgba(0, 0, 0, 0.06); }
    .tt-sync-tabs {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 6px;
      padding: 4px;
      background: #f1efe9;
      border-radius: 10px;
      margin-bottom: 14px;
    }
    .tt-sync-tab {
      border: none;
      background: transparent;
      padding: 8px 10px;
      border-radius: 8px;
      font-size: 13px;
      font-weight: 600;
      color: #57534e;
      cursor: pointer;
    }
    .tt-sync-tab.is-active {
      background: #ffffff;
      color: #2c4a35;
      box-shadow: 0 1px 4px rgba(0, 0, 0, 0.08);
    }
    .tt-sync-label {
      display: block;
      font-size: 12px;
      font-weight: 600;
      color: #44403c;
      margin-bottom: 6px;
    }
    .tt-sync-select, .tt-sync-textarea {
      width: 100%;
      box-sizing: border-box;
      border: 1px solid #d6d3d1;
      border-radius: 10px;
      background: #fff;
      color: #1f2a2e;
      padding: 9px 11px;
      font-size: 13px;
    }
    .tt-sync-textarea {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 11.5px;
      line-height: 1.45;
      resize: vertical;
      min-height: 110px;
      word-break: break-all;
    }
    .tt-sync-meta {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin-top: 10px;
      font-size: 12px;
      color: #57534e;
    }
    .tt-sync-pill {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 3px 8px;
      border-radius: 999px;
      background: #f1efe9;
      color: #292524;
      font-size: 11.5px;
      font-weight: 600;
    }
    .tt-sync-pill.is-ok { background: #ecfdf5; color: #065f46; border: 1px solid #a7f3d0; }
    .tt-sync-pill.is-warn { background: #fef3c7; color: #92400e; border: 1px solid #fcd34d; }
    .tt-sync-pill.is-high { background: #fee2e2; color: #991b1b; border: 1px solid #fca5a5; }
    .tt-sync-alert {
      margin-top: 10px;
      padding: 9px 11px;
      border-radius: 10px;
      font-size: 12.5px;
      line-height: 1.45;
    }
    .tt-sync-alert.is-warn { background: #fef3c7; border: 1px solid #fcd34d; color: #92400e; }
    .tt-sync-alert.is-high { background: #fef2f2; border: 1px solid #fca5a5; color: #991b1b; }
    .tt-sync-alert.is-ok { background: #ecfdf5; border: 1px solid #a7f3d0; color: #065f46; }
    .tt-sync-actions {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin-top: 14px;
      justify-content: flex-end;
    }
    .tt-sync-btn {
      padding: 8px 13px;
      border-radius: 9px;
      border: 1px solid #d6d3d1;
      background: #fff;
      color: #1f2a2e;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
    }
    .tt-sync-btn:hover:not(:disabled) { background: #f5f5f4; }
    .tt-sync-btn:disabled { opacity: 0.55; cursor: not-allowed; }
    .tt-sync-btn-pri {
      background: #3f6248;
      border-color: #3f6248;
      color: #fff;
    }
    .tt-sync-btn-pri:hover:not(:disabled) { background: #314f39; }
    .tt-sync-hint {
      margin-top: 8px;
      font-size: 12px;
      color: #78716c;
      line-height: 1.45;
    }
  `;
  document.head.appendChild(style);
}

function getModalEl(): HTMLDivElement {
  ensureStyles();
  let el = document.getElementById(MODAL_ID) as HTMLDivElement | null;
  if (el) return el;

  el = document.createElement('div');
  el.id = MODAL_ID;
  el.hidden = true;
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-modal', 'true');
  el.setAttribute('aria-label', 'Sao chép hoặc dán mã đồng bộ dòng truyền thừa');
  el.addEventListener('click', (ev) => {
    if (ev.target === el) closeSyncCodeModal();
  });
  document.body.appendChild(el);
  return el;
}

async function generateForSelectedLine(lineId: string): Promise<void> {
  const g = getAppGlobals();
  const lines = Array.isArray(g.LN) ? g.LN : [];
  const allPeople = Array.isArray(g.ALL) ? g.ALL : [];
  const line = lines.find((x) => String(x.id) === String(lineId));
  if (!line) {
    lastEncoded = null;
    lastLinePair = null;
    return;
  }
  const people = allPeople.filter((p) => String(p.lin) === String(lineId));
  lastLinePair = { line, people };
  lastEncoded = await encodeLineToSyncCode(line, people);
}

function renderModal(statusMsg = '', statusKind: 'ok' | 'warn' | 'high' = 'ok'): void {
  const modal = getModalEl();
  const g = getAppGlobals();
  const lines = Array.isArray(g.LN) ? g.LN : [];
  const selectedId =
    (lastLinePair?.line?.id && String(lastLinePair.line.id)) ||
    (g.cur && String(g.cur)) ||
    (lines[0] && String(lines[0].id)) ||
    '';

  const statusHtml = statusMsg
    ? `<div class="tt-sync-alert is-${statusKind}">${escapeHtml(statusMsg)}</div>`
    : '';

  let bodyHtml = '';
  if (currentTab === 'export') {
    if (!lines.length) {
      bodyHtml = `
        <div class="tt-sync-hint">
          Chưa có dòng truyền thừa nào để tạo mã đồng bộ. Hãy chuyển sang tab <strong>Dán mã đồng bộ</strong> hoặc tạo dòng mới.
        </div>
      `;
    } else {
      const optionsHtml = lines
        .map((l) => {
          const id = String(l.id);
          const cnt = Array.isArray(g.ALL) ? g.ALL.filter((p) => String(p.lin) === id).length : 0;
          return `<option value="${escapeHtml(id)}"${id === selectedId ? ' selected' : ''}>${escapeHtml(String(l.name || id))} (${cnt} vị)</option>`;
        })
        .join('');

      const enc = lastEncoded;
      const warnBox =
        enc && enc.warnLevel === 'high'
          ? `<div class="tt-sync-alert is-high">
               <strong>Cảnh báo kích thước lớn (${formatKb(enc.codeBytes)}):</strong> Mã vượt 50 KB, rất dễ bị cắt khi gửi qua Zalo/Messenger hoặc dán trên điện thoại. Khuyên bạn nên bấm <strong>Tải file .json thay thế</strong> để đồng bộ chắc chắn hơn.
             </div>`
          : enc && enc.warnLevel === 'warn'
          ? `<div class="tt-sync-alert is-warn">
               <strong>Lưu ý kích thước (${formatKb(enc.codeBytes)}):</strong> Mã đã vượt ngưỡng 35 KB. Một số ứng dụng nhắn tin có thể cắt bớt khi dán — nếu gặp lỗi, hãy chuyển sang dùng <strong>file .json</strong>.
             </div>`
          : '';

      const metaHtml = enc
        ? `<div class="tt-sync-meta">
             <span class="tt-sync-pill ${enc.warnLevel === 'high' ? 'is-high' : enc.warnLevel === 'warn' ? 'is-warn' : 'is-ok'}">
               Dung lượng mã: ${formatKb(enc.codeBytes)}
             </span>
             <span class="tt-sync-pill">Gốc JSON: ${formatKb(enc.rawBytes)}</span>
             <span class="tt-sync-pill">${enc.compressed ? 'Nén gzip' : 'Không nén'}</span>
             <span class="tt-sync-pill">Checksum: ${escapeHtml(enc.checksum)}</span>
           </div>`
        : '';

      bodyHtml = `
        <label class="tt-sync-label" for="ttSyncLineSelect">Chọn dòng truyền thừa để tạo mã</label>
        <select id="ttSyncLineSelect" class="tt-sync-select">${optionsHtml}</select>
        ${metaHtml}
        ${warnBox}
        <label class="tt-sync-label" for="ttSyncOutput" style="margin-top:12px;">Mã đồng bộ</label>
        <textarea id="ttSyncOutput" class="tt-sync-textarea" readonly>${escapeHtml(enc?.code || '')}</textarea>
        <div class="tt-sync-hint">
          Mã được xử lý hoàn toàn trên máy của bạn (không gửi lên máy chủ). Dùng để chuyển nhanh một dòng truyền thừa giữa hai thiết bị.
        </div>
        ${statusHtml}
        <div class="tt-sync-actions">
          <button type="button" class="tt-sync-btn" data-tt-sync-download-json="1"${enc ? '' : ' disabled'}>Tải file .json thay thế</button>
          <button type="button" class="tt-sync-btn tt-sync-btn-pri" data-tt-sync-copy="1"${enc ? '' : ' disabled'}>Sao chép mã đồng bộ</button>
        </div>
      `;
    }
  } else {
    const existingLine =
      lastDecoded && Array.isArray(g.LN)
        ? g.LN.find((x) => String(x.id) === String(lastDecoded?.line.id))
        : null;

    const previewHtml = lastDecoded
      ? `<div class="tt-sync-alert is-ok">
           <div><strong>✓ Checksum hợp lệ</strong> (<code>${escapeHtml(lastDecoded.checksum)}</code>)</div>
           <div style="margin-top:4px;">
             Dòng: <strong>${escapeHtml(String(lastDecoded.line.name || lastDecoded.line.id))}</strong>
             · ${lastDecoded.people.length} vị
             · xuất lúc ${escapeHtml(new Date(lastDecoded.exportedAt).toLocaleString('vi-VN'))}
           </div>
           ${
             existingLine
               ? `<div style="margin-top:4px;color:#92400e;">Lưu ý: Trên máy đã có dòng cùng mã ID (<strong>${escapeHtml(String(existingLine.name || existingLine.id))}</strong>). Chọn <strong>Ghi đè</strong> để cập nhật hoặc <strong>Nhập thành bản sao</strong> để giữ cả hai.</div>`
               : ''
           }
         </div>`
      : '';

    const importBtns = lastDecoded
      ? existingLine
        ? `<button type="button" class="tt-sync-btn" data-tt-sync-import="copy">Nhập thành bản sao</button>
           <button type="button" class="tt-sync-btn tt-sync-btn-pri" data-tt-sync-import="replace">Ghi đè dòng hiện có</button>`
        : `<button type="button" class="tt-sync-btn tt-sync-btn-pri" data-tt-sync-import="replace">Nhập dòng này</button>`
      : `<button type="button" class="tt-sync-btn tt-sync-btn-pri" data-tt-sync-verify="1">Kiểm tra mã</button>`;

    bodyHtml = `
      <label class="tt-sync-label" for="ttSyncPasteInput">Dán mã đồng bộ (bắt đầu bằng TRUYENTHUA-SYNC-V1:...)</label>
      <textarea id="ttSyncPasteInput" class="tt-sync-textarea" placeholder="Dán toàn bộ mã đồng bộ vào đây..."></textarea>
      <div class="tt-sync-hint">
        Hệ thống sẽ tự động kiểm tra checksum trước khi nhập. Nếu mã lớn hơn ~35–50 KB hoặc bị cắt khi nhắn tin, hãy dùng nút <strong>Upload JSON</strong>.
      </div>
      ${previewHtml}
      ${statusHtml}
      <div class="tt-sync-actions">
        <button type="button" class="tt-sync-btn" data-tt-sync-close="1">Đóng</button>
        ${importBtns}
      </div>
    `;
  }

  modal.innerHTML = `
    <div class="tt-sync-card">
      <div class="tt-sync-head">
        <h3 class="tt-sync-title">Mã đồng bộ dòng truyền thừa</h3>
        <button type="button" class="tt-sync-close" data-tt-sync-close="1" aria-label="Đóng">&times;</button>
      </div>
      <div class="tt-sync-tabs" role="tablist">
        <button type="button" class="tt-sync-tab${currentTab === 'export' ? ' is-active' : ''}" data-tt-sync-tab="export" role="tab">Sao chép mã đồng bộ</button>
        <button type="button" class="tt-sync-tab${currentTab === 'import' ? ' is-active' : ''}" data-tt-sync-tab="import" role="tab">Dán mã đồng bộ</button>
      </div>
      ${bodyHtml}
    </div>
  `;

  bindModalEvents(modal);
}

function bindModalEvents(modal: HTMLDivElement): void {
  modal.querySelectorAll('[data-tt-sync-close]').forEach((el) => {
    el.addEventListener('click', () => closeSyncCodeModal());
  });

  modal.querySelectorAll('[data-tt-sync-tab]').forEach((el) => {
    el.addEventListener('click', async () => {
      const tab = (el as HTMLElement).dataset.ttSyncTab as 'export' | 'import';
      if (tab === currentTab) return;
      currentTab = tab;
      lastDecoded = null;
      if (tab === 'export' && !lastEncoded) {
        const g = getAppGlobals();
        const firstId = (g.cur && String(g.cur)) || (g.LN?.[0]?.id && String(g.LN[0].id)) || '';
        if (firstId) await generateForSelectedLine(firstId);
      }
      renderModal();
    });
  });

  const sel = modal.querySelector('#ttSyncLineSelect') as HTMLSelectElement | null;
  if (sel) {
    sel.addEventListener('change', async () => {
      await generateForSelectedLine(sel.value);
      renderModal();
    });
  }

  const copyBtn = modal.querySelector('[data-tt-sync-copy]') as HTMLButtonElement | null;
  if (copyBtn && lastEncoded) {
    copyBtn.addEventListener('click', async () => {
      const code = lastEncoded!.code;
      try {
        await navigator.clipboard.writeText(code);
        notifyToast(`Đã sao chép mã đồng bộ (${formatKb(lastEncoded!.codeBytes)})`);
        renderModal(
          `Đã sao chép mã (${formatKb(lastEncoded!.codeBytes)}). Checksum: ${lastEncoded!.checksum}`,
          lastEncoded!.warnLevel === 'high' ? 'high' : lastEncoded!.warnLevel === 'warn' ? 'warn' : 'ok'
        );
      } catch {
        const ta = modal.querySelector('#ttSyncOutput') as HTMLTextAreaElement | null;
        if (ta) {
          ta.focus();
          ta.select();
          try {
            document.execCommand('copy');
            notifyToast(`Đã sao chép mã đồng bộ (${formatKb(lastEncoded!.codeBytes)})`);
          } catch {
            renderModal('Không tự sao chép được — hãy chọn toàn bộ ô mã rồi bấm Ctrl/Cmd+C.', 'warn');
          }
        }
      }
    });
  }

  const dlBtn = modal.querySelector('[data-tt-sync-download-json]') as HTMLButtonElement | null;
  if (dlBtn && lastLinePair) {
    dlBtn.addEventListener('click', () => {
      downloadLineJsonFallback(lastLinePair!.line, lastLinePair!.people);
    });
  }

  const pasteInput = modal.querySelector('#ttSyncPasteInput') as HTMLTextAreaElement | null;
  const verifyBtn = modal.querySelector('[data-tt-sync-verify]') as HTMLButtonElement | null;
  if (verifyBtn && pasteInput) {
    verifyBtn.addEventListener('click', async () => {
      const raw = pasteInput.value;
      try {
        const decoded = await decodeSyncCode(raw);
        lastDecoded = decoded;
        renderModal();
        const ta = modal.querySelector('#ttSyncPasteInput') as HTMLTextAreaElement | null;
        if (ta) ta.value = raw.trim();
      } catch (err) {
        lastDecoded = null;
        const msg = err instanceof Error ? err.message : 'Mã đồng bộ không hợp lệ.';
        renderModal(msg, 'high');
        const ta = modal.querySelector('#ttSyncPasteInput') as HTMLTextAreaElement | null;
        if (ta) ta.value = raw;
      }
    });
  }

  if (pasteInput && lastDecoded) {
    pasteInput.addEventListener('input', () => {
      lastDecoded = null;
      renderModal();
    });
  }

  modal.querySelectorAll('[data-tt-sync-import]').forEach((el) => {
    el.addEventListener('click', () => {
      if (!lastDecoded) return;
      const mode = (el as HTMLElement).dataset.ttSyncImport === 'copy' ? 'copy' : 'replace';
      try {
        importEnvelopeToApp(lastDecoded, mode);
        closeSyncCodeModal();
      } catch (err) {
        renderModal(err instanceof Error ? err.message : 'Không thể nhập dữ liệu.', 'high');
      }
    });
  });
}

export async function openSyncCodeModal(initialTab: 'export' | 'import' = 'export', lineId?: string): Promise<void> {
  currentTab = initialTab;
  lastDecoded = null;
  const g = getAppGlobals();
  const targetId =
    lineId ||
    (g.cur && String(g.cur)) ||
    (Array.isArray(g.LN) && g.LN[0]?.id ? String(g.LN[0].id) : '');

  if (initialTab === 'export' && targetId) {
    await generateForSelectedLine(targetId);
  }
  const modal = getModalEl();
  modal.hidden = false;
  renderModal();
}

export function closeSyncCodeModal(): void {
  const modal = document.getElementById(MODAL_ID);
  if (modal) modal.hidden = true;
}

// =============================================================================
// INJECT BUTTONS ALONGSIDE EXISTING JSON ACTIONS (NO GIANT index.html EDIT)
// =============================================================================
const SYNC_ICON_SVG =
  '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<rect x="9" y="9" width="13" height="13" rx="2" ry="2"/>' +
  '<path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>' +
  '</svg>';

function injectSyncButtons(): void {
  if (typeof document === 'undefined') return;

  // 1) Next to "Sao lưu JSON" inside #hmOverviewCard .hm-overview-actions-group
  const overviewGroup = document.querySelector('#hmOverviewCard .hm-overview-actions-group');
  if (overviewGroup && !overviewGroup.querySelector('[data-tt-sync-trigger="overview"]')) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'hm-overview-btn-sec';
    btn.dataset.ttSyncTrigger = 'overview';
    btn.title = 'Sao chép hoặc dán mã đồng bộ nhanh giữa hai thiết bị';
    btn.setAttribute('aria-label', 'Sao chép mã đồng bộ');
    btn.innerHTML = `${SYNC_ICON_SVG}<span>Sao chép mã đồng bộ</span>`;
    btn.addEventListener('click', () => {
      void openSyncCodeModal('export');
    });
    const bkBtn = overviewGroup.querySelector('button[data-a="bk"]');
    if (bkBtn && bkBtn.nextSibling) {
      overviewGroup.insertBefore(btn, bkBtn.nextSibling);
    } else {
      overviewGroup.appendChild(btn);
    }
  }

  // 2) Next to "Upload JSON" inside .card-new .card-new-actions
  const cardActions = document.querySelector('.card-new .card-new-actions');
  if (cardActions && !cardActions.querySelector('[data-tt-sync-trigger="card"]')) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'card-new-btn card-new-btn-sec';
    btn.dataset.ttSyncTrigger = 'card';
    btn.title = 'Dán mã đồng bộ nhanh để nhập dòng truyền thừa';
    btn.setAttribute('aria-label', 'Dán mã đồng bộ');
    btn.innerHTML = `${SYNC_ICON_SVG}<span>Dán mã</span>`;
    btn.addEventListener('click', () => {
      void openSyncCodeModal('import');
    });
    cardActions.appendChild(btn);
  }
}

let injectScheduled = false;
function scheduleInject(): void {
  if (injectScheduled) return;
  injectScheduled = true;
  requestAnimationFrame(() => {
    injectScheduled = false;
    injectSyncButtons();
  });
}

export function initSyncCode(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const start = () => {
    injectSyncButtons();
    const observer = new MutationObserver(() => scheduleInject());
    observer.observe(document.body, { childList: true, subtree: true });
  };
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start, { once: true });
  } else {
    start();
  }
}

declare global {
  interface Window {
    TTSyncCode?: {
      WARN_BYTES: number;
      HIGH_BYTES: number;
      computeChecksum: typeof computeSyncChecksum;
      encodeLine: typeof encodeLineToSyncCode;
      decodeCode: typeof decodeSyncCode;
      openModal: typeof openSyncCodeModal;
      closeModal: typeof closeSyncCodeModal;
    };
  }
}

if (typeof window !== 'undefined') {
  window.TTSyncCode = {
    WARN_BYTES: SYNC_CODE_WARN_BYTES,
    HIGH_BYTES: SYNC_CODE_HIGH_BYTES,
    computeChecksum: computeSyncChecksum,
    encodeLine: encodeLineToSyncCode,
    decodeCode: decodeSyncCode,
    openModal: openSyncCodeModal,
    closeModal: closeSyncCodeModal
  };
}
