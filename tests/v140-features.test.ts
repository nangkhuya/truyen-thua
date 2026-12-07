import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { APP_VERSION_META } from '../src/version.ts';
import { detectIsIOSFromUA, compareSemver } from '../src/pwaClient.ts';

const root = process.cwd();
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

function extractMainScript(source: string): string {
  const marker = '<script type="text/plain" id="tt-main">';
  const start = source.indexOf(marker);
  assert.ok(start >= 0, 'Missing #tt-main script');
  const end = source.indexOf('</script>', start + marker.length);
  assert.ok(end > start, 'Missing closing </script> for #tt-main');
  return source.slice(start + marker.length, end);
}

const mainJs = extractMainScript(html);

function sliceBetween(src: string, startMarker: string, endMarker: string): string {
  const s = src.indexOf(startMarker);
  assert.ok(s >= 0, `Missing start marker: ${startMarker}`);
  const e = src.indexOf(endMarker, s);
  assert.ok(e > s, `Missing end marker: ${endMarker}`);
  return src.slice(s, e);
}

async function run() {
  let passed = 0;
  const test = async (name: string, fn: () => void | Promise<void>) => {
    await fn();
    console.log(`PASS: ${name}`);
    passed += 1;
  };

  await test('1. Version 1.5.0 đồng bộ với package.json & giữ nguyên changelog v1.4.0', () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
    assert.equal(APP_VERSION_META.version, '1.5.0');
    assert.equal(pkg.version, APP_VERSION_META.version);
    assert.equal(APP_VERSION_META.changelog[0].version, '1.5.0');
    assert.ok(APP_VERSION_META.changelog[0].changes.length >= 4);
    const v140 = APP_VERSION_META.changelog.find((e) => e.version === '1.4.0');
    assert.ok(v140 && v140.changes.length >= 4, 'Phải giữ nguyên mục changelog v1.4.0');
  });

  await test('2. PWA manifest, 4 icon PNG, service worker & detectIsIOSFromUA', () => {
    const manifestPath = path.join(root, 'public/manifest.webmanifest');
    assert.ok(fs.existsSync(manifestPath));
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    assert.ok(manifest.short_name.length <= 12, `short_name too long: ${manifest.short_name}`);
    assert.equal(manifest.display, 'standalone');
    assert.equal(manifest.id, '/');
    const icons: Array<{ src: string; sizes: string; purpose?: string }> = manifest.icons || [];
    assert.ok(icons.some((i) => i.sizes === '192x192' && i.purpose === 'any'));
    assert.ok(icons.some((i) => i.sizes === '512x512' && i.purpose === 'any'));
    assert.ok(icons.some((i) => i.sizes === '512x512' && i.purpose === 'maskable'));
    for (const file of ['pwa-192x192.png', 'pwa-512x512.png', 'pwa-maskable-512x512.png', 'apple-touch-icon.png']) {
      const full = path.join(root, 'public', file);
      assert.ok(fs.existsSync(full), `Missing icon ${file}`);
      const buf = fs.readFileSync(full);
      assert.equal(buf.subarray(0, 4).toString('hex'), '89504e47', `${file} is not valid PNG`);
    }
    const sw = fs.readFileSync(path.join(root, 'public/sw.js'), 'utf8');
    assert.ok(sw.includes('__SW_VERSION__'));
    assert.ok(sw.includes('/api/'));
    assert.ok(sw.includes('SKIP_WAITING'));
    assert.ok(sw.includes('CORE_ASSET_SET.has(url.pathname)'), 'SW phải phục vụ core assets trực tiếp từ SHELL_CACHE khi ngoại tuyến');
    assert.ok(sw.includes('isValidAssetResponse'), 'SW phải kiểm tra content-type để tránh lưu nhầm HTML fallback vào cache asset');
    assert.ok(sw.includes('AbortController'), 'SW phải có timeout fallback cho điều hướng offline-first');
    assert.ok(sw.includes("request.headers.has('range')"), 'SW phải bỏ qua Range request');
    assert.ok(sw.includes('GET_CACHE_STATUS'), 'SW phải hỗ trợ truy vấn trạng thái bộ nhớ đệm');
    assert.ok(fs.existsSync(path.join(root, 'public/pwa-client.js')), 'Phải có bản build public/pwa-client.js');
    assert.ok(html.includes('<link rel="manifest" href="/manifest.webmanifest"'));
    assert.ok(html.includes('__TT_DEFERRED_INSTALL_PROMPT__'), 'index.html phải bắt sớm sự kiện beforeinstallprompt trước khi script defer chạy');
    assert.ok(html.includes('<script src="/pwa-client.js" defer></script>'));
    const pwaSrc = fs.readFileSync(path.join(root, 'src/pwaClient.ts'), 'utf8');
    assert.ok(pwaSrc.includes('consumeEarlyInstallPrompt'), 'pwaClient.ts phải tiếp nhận __TT_DEFERRED_INSTALL_PROMPT__');
    assert.ok(pwaSrc.includes('window-controls-overlay'), 'pwaClient.ts phải nhận diện display-mode window-controls-overlay');
    const serverSrc = fs.readFileSync(path.join(root, 'server.ts'), 'utf8');
    assert.ok(serverSrc.includes('STATIC_ASSET_EXT_RE'), 'server.ts phải trả 404 cho asset tĩnh bị thiếu thay vì 200 HTML');
    assert.equal(detectIsIOSFromUA('Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X)', 5), true);
    assert.equal(detectIsIOSFromUA('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 5), true);
    assert.equal(detectIsIOSFromUA('Mozilla/5.0 (X11; Linux x86_64) Chrome/125.0', 0), false);
    assert.equal(compareSemver('1.4.1', '1.4.0'), 1);
    assert.equal(compareSemver('1.4.0', '1.4.0'), 0);
    assert.equal(compareSemver('1.3.14', '1.4.0'), -1);
    assert.equal(compareSemver('v2.0.0', '1.9.9'), 1);
  });

  await test('3. Quy trình kiểm chứng tư liệu: helpers, schema & CSV export khớp cột', () => {
    const rvCode = sliceBetween(mainJs, "const REVIEW_LAST_REVIEWER_KEY=", 'function renderAudit()');
    const ctx: any = {
      esc: (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] || c)),
      P: [],
      publicReadOnlyState: { active: false, hideReview: false },
      isPublicReadOnlyMode: () => ctx.publicReadOnlyState.active,
    };
    vm.runInNewContext(
      `${rvCode}\nthis.api={normalizeReviewStatus,formatReviewDateDisplay,reviewBadgeMarkup,appendReviewHistoryEntry};`,
      ctx
    );
    assert.equal(ctx.api.normalizeReviewStatus('verified'), 'verified');
    assert.equal(ctx.api.normalizeReviewStatus('confirmed'), 'verified');
    assert.equal(ctx.api.normalizeReviewStatus('cross_checked'), 'cross_checked');
    assert.equal(ctx.api.normalizeReviewStatus(''), 'draft');
    assert.equal(ctx.api.normalizeReviewStatus('unknown'), 'draft');
    assert.equal(ctx.api.formatReviewDateDisplay('2026-12-06'), '06/12/2026');
    assert.equal(ctx.api.reviewBadgeMarkup({ reviewStatus: 'draft' }, { omitDraft: true }), '');
    const badgeFull = ctx.api.reviewBadgeMarkup({
      reviewStatus: 'verified',
      reviewer: 'TT. Minh Tâm',
      reviewedAt: '2026-12-06',
    });
    assert.ok(badgeFull.includes('is-verified') && badgeFull.includes('TT. Minh Tâm'));
    ctx.publicReadOnlyState = { active: true, hideReview: true };
    const badgeHidden = ctx.api.reviewBadgeMarkup({
      reviewStatus: 'verified',
      reviewer: 'TT. Minh Tâm',
      reviewedAt: '2026-12-06',
    });
    assert.ok(!badgeHidden.includes('TT. Minh Tâm'), 'hideReview phải ẩn tên người duyệt');

    const person: any = { id: 'p1' };
    for (let i = 0; i < 14; i++) {
      ctx.api.appendReviewHistoryEntry(person, 'draft', 'verified', `User ${i}`, '2026-12-06', `Note ${i}`);
    }
    assert.equal(person.reviewHistory.length, 10, 'reviewHistory giới hạn tối đa 10 mục');

    for (const field of ['reviewStatus', 'reviewer', 'reviewedAt', 'reviewNote', 'reviewHistory']) {
      assert.ok(mainJs.includes(`field:'${field}'`), `Thiếu field ${field} trong TT_JSON_FIELD_DOCS`);
    }
    for (const col of ['review_status', 'reviewer', 'reviewed_at', 'review_note']) {
      assert.ok(mainJs.includes(`'${col}'`), `Thiếu cột CSV ${col}`);
    }
  });

  await test('4. Thống kê & nghiên cứu: computeResearchStats & nhánh đứt quãng', () => {
    const rsCode = sliceBetween(
      mainJs,
      '/* ============ THỐNG KÊ & NGHIÊN CỨU TRUYỀN THỪA ============ */',
      'function renderVisualizationPanel()'
    );
    const yearFromEntry = (s?: string) => {
      const m = String(s || '').match(/\b(1\d{3}|20\d{2})\b/);
      return m ? Number(m[1]) : null;
    };
    const ctx: any = {
      esc: (s: unknown) => String(s ?? ''),
      yearFromEntry,
      hasRecordedDeath: (p: any) => !!String(p?.died || '').trim(),
      normalizeReviewStatus: (v: any) => (v === 'verified' || v === 'cross_checked' ? v : 'draft'),
      todayIsoDate: () => '2026-12-06',
      formatReviewDateDisplay: (s: string) => s,
      memberCoords: (p: any) => (Array.isArray(p.adminPath) && p.adminPath[0]?.lat ? [p.adminPath[0].lat, p.adminPath[0].lon] : null),
      getPersonTempleStays: (p: any) => (p.place ? [{ temple: p.place, role: p.role || 'Trụ trì', isAbbot: true }] : []),
      allLinePlaces: (l: any) => l?.temples || [],
      legacyHometown: () => '',
      profileCompletion: (p: any) => ({ pct: p.source || p.born ? 60 : 20 }),
      getTempleAbbotSuccession: (_t: any) => ({
        abbots: [],
        gaps: [{ fromYear: 1930, toYear: 1950, gapYears: 20 }],
      }),
      P: [],
      LN: [],
      cur: 'l1',
    };
    vm.runInNewContext(`${rsCode}\nthis.api={computeResearchStats,buildResearchMarkdownReport};`, ctx);

    const sampleLine = {
      id: 'l1',
      name: 'Tổ đình Linh Sơn',
      temples: [{ id: 't1', name: 'Chùa Linh Sơn', area: 'Huế', lat: 16.4637, lon: 107.5909 }],
    };
    const samplePeople = [
      { id: 'p1', lin: 'l1', name: 'Tổ Minh Hải', gender: 'Tăng', generation: 1, born: '1860', died: '1930', role: 'Tổ khai sơn', place: 'Chùa Linh Sơn', status: 'ok', reviewStatus: 'verified', source: 'Bia ký' },
      { id: 'p2', lin: 'l1', name: 'HT. Thanh Tịnh', teacher: 'p1', gender: 'Tăng', generation: 2, born: '1890', died: '1970', role: 'Trụ trì', place: 'Chùa Linh Sơn', status: 'ok', reviewStatus: 'cross_checked', source: 'Kỷ yếu' },
      { id: 'p3', lin: 'l1', name: 'NT. Diệu Hoa', teacher: 'p1', gender: 'Ni', generation: 2, born: '1895', died: '1955', role: 'Trụ trì', place: 'Chùa An Lạc', adminPath: [{ name: 'Đà Nẵng', lat: 16.0544, lon: 108.2022 }], status: 'ok', reviewStatus: 'verified', source: 'Kỷ yếu' },
      { id: 'p4', lin: 'l1', name: 'TT. Giác Ngộ', teacher: 'p2', gender: 'Tăng', generation: 4, born: '1965', role: 'Trụ trì', place: 'Chùa Linh Sơn', status: 'ok', reviewStatus: 'draft' },
      { id: 'p5', lin: 'l1', name: 'Vô Danh', teacherStatus: 'unknown', gender: 'Tăng', generation: 3, status: 'legend', reviewStatus: 'draft' },
    ];
    const stats = ctx.api.computeResearchStats(samplePeople, sampleLine);
    assert.equal(stats.total, 5);
    assert.equal(stats.tangCount, 4);
    assert.equal(stats.niCount, 1);
    assert.equal(stats.reviewCounts.verified, 2);
    assert.equal(stats.reviewCounts.cross_checked, 1);
    assert.equal(stats.reviewCounts.draft, 2);
    // Lifespans: 70 (p1), 80 (p2), 60 (p3) -> avg 70, median 70
    assert.equal(stats.lifespan.count, 3);
    assert.equal(stats.lifespan.avg, 70);
    assert.equal(stats.lifespan.median, 70);
    // Geo fallback from temple coords (p1, p2, p4) + memberCoords (p3)
    assert.equal(stats.geo.points.length, 4);
    assert.ok(stats.geo.edges.length >= 1, 'Phải có tuyến thầy-trò Huế -> Đà Nẵng');
    // Gaps detected across categories
    assert.ok(stats.gapCounts.byCat.orphan_root >= 1, 'Phải phát hiện mất dấu Bổn Sư (p5)');
    assert.ok(stats.gapCounts.byCat.gen_gap >= 1, 'Phải phát hiện nhảy bậc đời p2(Đ2)->p4(Đ4) & cách năm sinh 75 năm');
    assert.ok(stats.gapCounts.byCat.stalled_branch >= 1, 'Phải phát hiện nhánh dừng p3 (viên tịch 1955 chưa có đệ tử)');
    assert.ok(stats.gapCounts.byCat.abbot_gap >= 1, 'Phải phát hiện gián đoạn trụ trì 20 năm');
    assert.ok(stats.gapCounts.byCat.unverified_dark >= 1, 'Phải phát hiện hồ sơ truyền thuyết thiếu nguồn (p5)');
    const md = ctx.api.buildResearchMarkdownReport(stats, sampleLine.name);
    assert.ok(md.includes('Tổ đình Linh Sơn') && (md.includes('Nhánh đứt quãng') || md.includes('nhánh đứt quãng')));

    // Verify 'research' is registered in draw() and clearIntermediateCaches() panel mode arrays
    const drawSlice = sliceBetween(mainJs, 'function draw(){', 'if(visualizationMode===\'horizontal\'');
    assert.ok(drawSlice.includes("'research'"), "draw() phải bao gồm 'research' trong danh sách panel trực quan hóa");
    const clearCacheSlice = sliceBetween(mainJs, 'async function clearIntermediateCaches()', 'syncSettingsCacheStatus();');
    assert.ok(clearCacheSlice.includes("'research'"), "clearIntermediateCaches() phải bao gồm 'research'");
    assert.ok(clearCacheSlice.includes('tt-pwa-shell-'), 'clearIntermediateCaches() phải giữ lại cache shell PWA ngoại tuyến');

    // Verify renderResearchView renders all 4 tabs and empty state without throwing
    const fakePanel = { innerHTML: '', classList: { remove() {}, add() {}, toggle() {} } };
    ctx.$ = (sel: string) => (sel === '#visualizationPanel' ? fakePanel : null);
    ctx.filteredVizPeople = () => samplePeople;
    ctx.renderBackToTreeButton = () => '<button data-a="vizMode" data-mode="tree">Quay lại cây</button>';
    ctx.vizDisplayName = (p: any) => p.name;
    ctx.P = samplePeople;
    ctx.LN = [sampleLine];
    ctx.clearInterval = clearInterval;
    vm.runInNewContext('this.renderApi={renderResearchView,researchState};', ctx);
    for (const tab of ['overview', 'lifespan', 'map', 'gaps']) {
      ctx.renderApi.researchState.tab = tab;
      ctx.renderApi.renderResearchView();
      assert.ok(fakePanel.innerHTML.includes('Thống kê &amp; Nghiên cứu'), `Tab ${tab} phải render tiêu đề`);
      assert.ok(!fakePanel.innerHTML.includes('Đã xảy ra lỗi'), `Tab ${tab} không được rơi vào fallback lỗi`);
    }
    ctx.filteredVizPeople = () => [];
    ctx.P = [];
    ctx.renderApi.renderResearchView();
    assert.ok(fakePanel.innerHTML.includes('rs-empty'), 'Phạm vi rỗng phải hiển thị trạng thái trống hợp lệ');
  });

  await test('5. Chế độ chỉ xem công khai: lọc nhánh, xóa mật khẩu & mã hóa/giải mã URL hash', async () => {
    const psCode = sliceBetween(
      mainJs,
      '/* ============ CHẾ ĐỘ CHỈ XEM CÔNG KHAI & CHIA SẺ NHÁNH ============ */',
      'function getExportLineageInclusion()'
    );
    const ctx: any = {
      bytesToBase64: (b: Uint8Array) => Buffer.from(b).toString('base64'),
      base64ToBytes: (s: string) => new Uint8Array(Buffer.from(s, 'base64')),
      todayIsoDate: () => '2026-12-06',
      TextEncoder,
      TextDecoder,
      CompressionStream: (globalThis as any).CompressionStream,
      DecompressionStream: (globalThis as any).DecompressionStream,
      LN: [],
      ALL: [],
      GC: { 1: '#4f6b55' },
      cur: 'l1',
    };
    vm.runInNewContext(
      `${psCode}\nthis.api={buildPublicScopePayload,encodePublicShareHash,decodePublicShareHash};`,
      ctx
    );
    const lineObj = {
      id: 'l1',
      name: 'Dòng Linh Sơn',
      passwordHash: 'SECRET_HASH',
      passwordSalt: 'SECRET_SALT',
      notes: [{ id: 'n1', title: 'Sổ tay mật', html: 'secret' }],
      infoHtml: '<p>Nội bộ</p>',
      temples: [
        { id: 't1', name: 'Chùa A' },
        { id: 't2', name: 'Chùa B' },
      ],
    };
    const pool = [
      { id: 'r', lin: 'l1', name: 'Tổ gốc', place: 'Chùa A', generation: 1, notes: 'Mật', secular: 'Nguyễn A', reviewer: 'Ad', reviewedAt: '2026-01-01', reviewNote: 'OK', reviewHistory: [{ at: '2026-01-01', status: 'verified' }], photo: 'data:image/png;base64,AAA' },
      { id: 'b1', lin: 'l1', name: 'Nhánh 1', teacher: 'r', place: 'Chùa B', generation: 2, notes: 'Ghi chú riêng', secular: 'Trần B', father: { name: 'Ông B' }, mother: { name: 'Bà B' }, reviewer: 'TT. Tâm', reviewedAt: '2026-12-06', reviewNote: 'Chuẩn', reviewHistory: [{ at: '2026-12-06', status: 'verified' }], photo: 'data:image/png;base64,BBB', links: [{ t: 'Truyền pháp', to: 'r' }] },
      { id: 'b1c', lin: 'l1', name: 'Đệ tử 1A', teacher: 'b1', place: 'Chùa B', generation: 3, lineageStatus: 'former' },
      { id: 'b1d', lin: 'l1', name: 'Đệ tử 1B', teacher: 'b1', place: 'Chùa B', generation: 3 },
      { id: 'b2', lin: 'l1', name: 'Nhánh 2', teacher: 'r', place: 'Chùa A', generation: 2 },
    ];
    const payload = ctx.api.buildPublicScopePayload({
      lineObj,
      peoplePool: pool,
      scope: 'branch',
      rootId: 'b1',
      inclusion: 'orthodox',
      notice: 'Bản tăng đoàn',
      hideNotes: true,
      hideReview: true,
      hidePrivate: true,
      includePhotos: false,
    });
    assert.equal(payload.lineage.passwordHash, undefined, 'Phải luôn xóa passwordHash');
    assert.equal(payload.lineage.passwordSalt, undefined, 'Phải luôn xóa passwordSalt');
    assert.equal(payload.lineage.notes, undefined, 'hideNotes phải ẩn sổ tay dòng');
    assert.equal(payload.lineage.infoHtml, undefined, 'hideNotes phải ẩn infoHtml');
    assert.deepEqual(
      payload.people.map((x: any) => x.id).sort(),
      ['b1', 'b1d'],
      'Chỉ giữ nhánh b1 và lọc bỏ đệ tử đã rời nhánh khi inclusion=orthodox'
    );
    const b1 = payload.people.find((x: any) => x.id === 'b1');
    assert.equal(b1.teacher, undefined, 'Xóa teacher nằm ngoài nhánh');
    assert.equal(b1.links, undefined, 'Xóa link trỏ ra ngoài nhánh');
    assert.equal(b1.notes, undefined);
    assert.equal(b1.reviewer, undefined);
    assert.equal(b1.reviewHistory, undefined);
    assert.equal(b1.secular, undefined);
    assert.equal(b1.father, undefined);
    assert.equal(b1.mother, undefined);
    assert.equal(b1.photo, undefined);
    assert.equal(payload.lineage.temples.length, 1);
    assert.equal(payload.lineage.temples[0].name, 'Chùa B');

    const hash = await ctx.api.encodePublicShareHash(payload);
    assert.match(hash, /^#public=(gz|raw)\.[A-Za-z0-9_-]+$/);
    const decoded = await ctx.api.decodePublicShareHash(hash);
    assert.ok(decoded);
    assert.equal(decoded.title, payload.title);
    assert.equal(decoded.notice, 'Bản tăng đoàn');
    assert.equal(decoded.people.length, 2);
    assert.equal(await ctx.api.decodePublicShareHash('#public=gz.INVALID!!!'), null);
  });

  await test('6. An toàn script nhúng trong #tt-main (không chứa thẻ đóng script trần)', () => {
    assert.ok(!mainJs.includes('</script>'), '#tt-main không được chứa </script> thô');
    assert.ok(html.includes('id="publicSharem"') && html.includes('id="publicViewBar"'));
    assert.ok(!html.includes('id="pwaUpdateBanner"'), 'Chỉ giữ duy nhất 1 banner thông báo phiên bản (#dailyFeatureBanner), không tạo #pwaUpdateBanner trùng lặp');
    assert.ok(html.includes('id="dailyFeatureBanner"') && html.includes('id="pwaOfflineIndicator"') && html.includes('id="pwaIosModal"'));
  });

  console.log(`\nALL PASSED (${passed} tests)`);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
