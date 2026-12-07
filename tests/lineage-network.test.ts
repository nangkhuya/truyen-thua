import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { buildLineageNetworkData, canonicalTempleKey, type NetworkLineInput } from '../src/lineageNetwork.ts';

const ROOT = process.cwd();
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const swSrc = fs.readFileSync(path.join(ROOT, 'public/sw.js'), 'utf8');
const bundlePath = path.join(ROOT, 'public/lineage-network.js');

function extractMainScript(sourceHtml: string): string {
  const m = sourceHtml.match(/<script\b[^>]*id="tt-main"[^>]*>([\s\S]*?)<\/script>/);
  assert.ok(m && m[1], 'Missing <script id="tt-main"> in index.html');
  return m[1];
}

const mainSrc = extractMainScript(html);

function runTests(): void {
  let passed = 0;
  const test = (name: string, fn: () => void) => {
    fn();
    console.log(`PASS: ${name}`);
    passed += 1;
  };

  test('1. Script #tt-main biên dịch hợp lệ, không chứa </script> thô', () => {
    assert.doesNotThrow(() => new Function(mainSrc));
    assert.equal(mainSrc.includes('</script>'), false);
  });

  test('2. Bundle /public/lineage-network.js tồn tại, biên dịch IIFE hợp lệ và có trong Service Worker', () => {
    assert.ok(fs.existsSync(bundlePath), 'Thiếu public/lineage-network.js');
    const bundleSrc = fs.readFileSync(bundlePath, 'utf8');
    assert.ok(bundleSrc.length > 5000, 'Bundle quá nhỏ, có thể build thiếu D3');
    const sandbox: Record<string, unknown> = {
      window: {},
      self: {},
      console,
      Math,
      Date,
      Set,
      Map,
      Array,
      Object,
      Number,
      String,
    };
    (sandbox.window as Record<string, unknown>) = sandbox;
    (sandbox.self as Record<string, unknown>) = sandbox;
    assert.doesNotThrow(() => vm.runInNewContext(bundleSrc, sandbox));
    const api = (sandbox as any).TTLineageNetwork;
    assert.ok(api && typeof api.buildData === 'function' && typeof api.mount === 'function');
    assert.ok(swSrc.includes("'/lineage-network.js'"), 'Service worker chưa khai báo /lineage-network.js');
  });

  test('3. Sidebar & index.html đã đăng ký mode lineage-network, lazy loader, lifecycle và i18n', () => {
    const paneStart = html.indexOf('id="sbPaneViz"');
    const paneEnd = html.indexOf('</section>', paneStart);
    assert.ok(paneStart >= 0 && paneEnd > paneStart);
    const paneHtml = html.slice(paneStart, paneEnd);

    const pos3d = paneHtml.indexOf('data-mode="graph3d"');
    const posNet = paneHtml.indexOf('data-mode="lineage-network"');
    const posTableSub = paneHtml.indexOf('data-sb-submenu="vizTable"');
    assert.ok(pos3d >= 0 && posNet > pos3d && posNet < posTableSub, 'Nút Mạng lưới Truyền thừa phải nằm ngay sau 3D và trên menu Bảng');
    assert.match(paneHtml, /data-mode="lineage-network"[\s\S]*?<span class="sb-item-lbl">Mạng lưới Truyền thừa<\/span>/);

    assert.match(mainSrc, /VISUALIZATION_KEY[\s\S]{0,260}'graph3d','lineage-network'/);
    assert.match(mainSrc, /clearIntermediateCaches[\s\S]*'graph3d','lineage-network'/);
    assert.match(mainSrc, /function ensureLineageNetworkAddon\(/);
    assert.match(mainSrc, /function destroyLineageNetwork\(/);
    assert.match(mainSrc, /function renderLineageNetworkView\(/);
    assert.match(mainSrc, /visualizationMode==='lineage-network'[\s\S]*renderLineageNetworkView\(\)/);
    assert.match(mainSrc, /function setVisualizationMode\(mode\)\{if\(!\[[^\]]*'lineage-network'/);
    assert.match(mainSrc, /function draw\(\)\{[\s\S]{0,300}'lineage-network'/);
    assert.match(mainSrc, /function ensureAdminDataForCurrentData\(\)\{[\s\S]{0,520}'lineage-network'/);

    const netI18n = mainSrc.match(/'Mạng lưới Truyền thừa':'[^']+'/g) || [];
    assert.ok(netI18n.length >= 3, 'Từ điển i18n phải có Mạng lưới Truyền thừa cho cả 3 ngôn ngữ');
  });

  const sampleLines: NetworkLineInput[] = [
    {
      id: 'line-a',
      name: 'Thiền phái Liễu Quán',
      places: [
        { id: 'pl-1', name: 'Chùa Từ Hiếu', kind: 'temple', address: 'Huế' },
        { id: 'pl-2', name: 'Tịnh thất Trúc Lâm', kind: 'hermitage', address: 'Đà Lạt' },
      ],
      people: [
        { id: 'a1', name: 'Tổ Thiệt Diệu', generation: 1, place: 'Chùa Từ Hiếu', role: 'Khai sơn' },
        {
          id: 'a2',
          name: 'HT. Tánh Thiên',
          teacher: 'a1',
          generation: 2,
          templeStays: [{ temple: 'Chùa Từ Hiếu', role: 'Trụ trì', isAbbot: true }],
        },
        {
          id: 'a3',
          name: 'HT. Chân Trí',
          teacher: 'a1',
          generation: 2,
          place: 'Tịnh thất Trúc Lâm',
          monasticEvents: [{ type: 'An cư', temple: 'Chùa Bảo Quang' }],
        },
        {
          id: 'a4',
          name: 'TT. Minh Tâm',
          teacher: 'a3',
          generation: 3,
          place: 'Chùa Bảo Quang',
        },
      ],
    },
    {
      id: 'line-b',
      name: 'Thiền phái Nguyên Thiều',
      places: [{ id: 'pl-3', name: 'Chùa Bảo Quang', kind: 'temple', address: 'Quy Nhơn' }],
      people: [
        { id: 'b1', name: 'HT. Siêu Bạch', generation: 1, place: 'Chùa Bảo Quang', role: 'Trụ trì' },
        {
          id: 'b2',
          name: 'HT. Minh Hoằng',
          teacher: 'b1',
          generation: 2,
          templeStays: [{ temple: 'Tu Hieu', role: 'Cộng trú' }],
        },
      ],
    },
  ];

  test('4. canonicalTempleKey chuẩn hóa tên tự viện bất kể dấu & tiền tố "Chùa"', () => {
    assert.equal(canonicalTempleKey('Chùa Từ Hiếu'), canonicalTempleKey('Tu Hieu'));
    assert.equal(canonicalTempleKey('Tổ đình Bảo Quang'), canonicalTempleKey('Chùa Bảo Quang'));
  });

  test('5. buildLineageNetworkData (auto / all-lines) tính mật độ, điểm giao thoa, ma trận và tuyến giữa chùa', () => {
    const ds = buildLineageNetworkData(sampleLines, { scope: 'auto', activeLineId: 'line-a' });
    assert.equal(ds.resolvedScope, 'all-lines');
    assert.equal(ds.lineages.length, 2);
    assert.equal(ds.temples.length, 3);

    const tuHieu = ds.temples.find((t) => t.key === 'tu hieu');
    const baoQuang = ds.temples.find((t) => t.key === 'bao quang');
    const trucLam = ds.temples.find((t) => t.key === 'truc lam');
    assert.ok(tuHieu && baoQuang && trucLam);
    assert.equal(tuHieu.isHub, true, 'Từ Hiếu liên kết cả 2 dòng phải là điểm giao thoa');
    assert.equal(baoQuang.isHub, true, 'Bảo Quang liên kết cả 2 dòng phải là điểm giao thoa');
    assert.equal(trucLam.kind, 'hermitage');
    assert.equal(trucLam.isHub, false);
    assert.equal(ds.stats.hubCount, 2);
    assert.equal(ds.stats.edgeCount, 5); // Line A -> 3 temples, Line B -> 2 temples
    assert.ok(ds.stats.densityPct > 80 && ds.stats.densityPct <= 100);
    assert.ok(ds.templeBridges.length >= 1, 'Phải phát hiện tuyến truyền thừa thầy-trò giữa các chùa');
    assert.equal(ds.matrix.rows.length, 2);
    assert.equal(ds.matrix.cols.length, 3);
    assert.equal(ds.matrix.cells['line:line-a::temple:tu hieu']?.memberCount, 2);
  });

  test('6. buildLineageNetworkData hỗ trợ chế độ nhánh (branches) và bộ lọc mật độ / loại / tìm kiếm', () => {
    const brDs = buildLineageNetworkData(sampleLines, { scope: 'branches', activeLineId: 'line-a' });
    assert.equal(brDs.resolvedScope, 'branches');
    assert.ok(brDs.lineages.length >= 2, 'Chế độ nhánh phải tách nhánh con dưới Tổ khai sơn');

    const hubsOnly = buildLineageNetworkData(sampleLines, {
      scope: 'all-lines',
      activeLineId: 'line-a',
      densityFilter: 'hubs-only',
    });
    assert.equal(hubsOnly.temples.length, 2);
    assert.ok(hubsOnly.temples.every((t) => t.isHub));

    const hermOnly = buildLineageNetworkData(sampleLines, {
      scope: 'all-lines',
      activeLineId: 'line-a',
      kindFilter: 'hermitage',
    });
    assert.equal(hermOnly.temples.length, 1);
    assert.equal(hermOnly.temples[0].kind, 'hermitage');

    const searchDs = buildLineageNetworkData(sampleLines, {
      scope: 'all-lines',
      activeLineId: 'line-a',
      query: 'bao quang',
    });
    assert.equal(searchDs.temples.length, 1);
    assert.equal(searchDs.temples[0].key, 'bao quang');
  });

  console.log(`\nTất cả ${passed} kiểm thử Mạng lưới Truyền thừa (D3) đều ĐẠT.`);
}

runTests();
