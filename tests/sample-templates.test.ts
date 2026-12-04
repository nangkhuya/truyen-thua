import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

function extractSlice(src: string, startMarker: string, endMarker: string): string {
  const start = src.indexOf(startMarker);
  assert.ok(start >= 0, `Không tìm thấy marker bắt đầu: ${startMarker}`);
  const end = src.indexOf(endMarker, start);
  assert.ok(end > start, `Không tìm thấy marker kết thúc: ${endMarker}`);
  return src.slice(start, end);
}

interface TemplateDescriptor {
  id: string;
  filename: string;
  title: string;
  style: string;
  description: string;
  learningFocus: string[];
}

interface BuiltPayload {
  version: number;
  exportNotes?: Record<string, string>;
  templateMeta?: {
    id: string;
    title: string;
    style: string;
    description: string;
    learningFocus: string[];
  };
  lineages: Array<Record<string, unknown>>;
  people: Array<Record<string, unknown>>;
}

function createSampleTemplateTestEnv() {
  const html = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
  const match = html.match(/<script type="text\/plain" id="tt-main">([\s\S]*?)<\/script>/);
  assert.ok(match && match[1], 'Không tìm thấy #tt-main trong index.html');
  const src = match[1];

  const integritySlice = extractSlice(
    src,
    'function analyzeDataIntegrity(people,opts={})',
    'function activeIntegrityPeopleSnapshot()',
  );
  const templateSlice = extractSlice(
    src,
    'const JSON_EXPORT_NOTES=',
    'function getPrintEvidenceOptions()',
  );

  // Extract canonical enums directly from #tt-main so tests stay synced with app schema
  const monSlice = extractSlice(
    src,
    'const MONASTIC_EVENT_TYPES=',
    'const DATE_CALENDARS=',
  );
  const calSlice = extractSlice(
    src,
    'const DATE_CALENDARS=',
    'function stripDateCalendarMarkers(',
  );
  const rkSlice = extractSlice(
    src,
    'const RK=',
    'const rankOpts=',
  );
  const evSlice = extractSlice(
    src,
    'const EVIDENCE_STATES=',
    'const EVIDENCE_STATE_LABEL=',
  );

  const selectEl = {
    value: '',
    options: [] as Array<{ value: string; text: string }>,
    _innerHTML: '',
    set innerHTML(markup: string) {
      this._innerHTML = markup;
      const matches = [...markup.matchAll(/<option value="([^"]*)">([^<]*)<\/option>/g)];
      this.options = matches.map((m) => ({ value: m[1], text: m[2] }));
      if (!this.value && this.options.length) {
        this.value = this.options[0].value;
      }
    },
    get innerHTML() {
      return this._innerHTML;
    },
  };
  const summaryEl = { innerHTML: '' };
  const btEl = { value: '' };
  const bmEl = { textContent: '' };

  const toasts: Array<{ msg: string; type?: string }> = [];
  const downloads: Array<{ filename: string; content: string; mime: string }> = [];
  const createdUrls = new Map<string, string>();
  const revokedUrls: string[] = [];

  class FakeBlob {
    content: string;
    type: string;
    constructor(parts: unknown[], opts: { type?: string } = {}) {
      this.content = parts.map((p) => String(p)).join('');
      this.type = opts.type || '';
    }
  }

  const elements: Record<string, unknown> = {
    '#mdTemplateSelect': selectEl,
    '#mdTemplateSummary': summaryEl,
    '#bt': btEl,
    '#bm': bmEl,
  };

  const ctx = vm.createContext({
    $: (sel: string) => elements[sel] || null,
    esc: (s: unknown) =>
      String(s ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;'),
    toast: (msg: string, type?: string) => {
      toasts.push({ msg, type });
    },
    dataIntegrityReport: null as unknown,
    integritySelectedKeys: new Set<string>(),
    notifyDataIntegrityIssues: () => {},
    Blob: FakeBlob,
    URL: {
      createObjectURL: (blob: FakeBlob) => {
        const url = `blob:mock/${createdUrls.size + 1}`;
        createdUrls.set(url, blob.content);
        return url;
      },
      revokeObjectURL: (url: string) => {
        revokedUrls.push(url);
      },
    },
    document: {
      createElement: () => ({
        href: '',
        download: '',
        click() {
          downloads.push({
            filename: this.download,
            content: createdUrls.get(this.href) || '',
            mime: 'application/json',
          });
        },
        remove() {},
      }),
      body: {
        appendChild() {},
      },
    },
    setTimeout: (fn: () => void) => {
      fn();
      return 1;
    },
  });

  vm.runInContext(
    [
      monSlice,
      calSlice,
      rkSlice,
      evSlice,
      integritySlice,
      templateSlice,
      `this.__exports = {
        LINEAGE_SAMPLE_TEMPLATES,
        JSON_EXPORT_NOTES,
        MONASTIC_EVENT_TYPES,
        DATE_CALENDARS,
        DATE_CERTAINTIES,
        RK,
        DEG,
        EVIDENCE_STATES,
        SOURCE_TYPES,
        SOURCE_RELIABILITY,
        getLineageSampleTemplate,
        buildLineageSampleTemplatePayload,
        formatLineageSampleSummaryHtml,
        syncMdSampleTemplateUI,
        downloadLineageSampleTemplate,
        previewLineageSampleTemplate,
        analyzeDataIntegrity,
        validate
      };`,
    ].join('\n'),
    ctx,
  );

  const exp = ctx.__exports as {
    LINEAGE_SAMPLE_TEMPLATES: TemplateDescriptor[];
    JSON_EXPORT_NOTES: Record<string, string>;
    MONASTIC_EVENT_TYPES: string[];
    DATE_CALENDARS: Array<[string, string]>;
    DATE_CERTAINTIES: Array<[string, string]>;
    RK: Record<string, Array<[string, string]>>;
    DEG: Array<[string, string]>;
    EVIDENCE_STATES: Array<[string, string]>;
    SOURCE_TYPES: Record<string, string>;
    SOURCE_RELIABILITY: Record<string, string>;
    getLineageSampleTemplate: (id?: string) => TemplateDescriptor;
    buildLineageSampleTemplatePayload: (id?: string) => BuiltPayload;
    formatLineageSampleSummaryHtml: (id?: string) => string;
    syncMdSampleTemplateUI: () => void;
    downloadLineageSampleTemplate: (id?: string) => BuiltPayload;
    previewLineageSampleTemplate: (id?: string) => BuiltPayload;
    analyzeDataIntegrity: (
      people: unknown[],
      opts?: Record<string, unknown>,
    ) => { objects: unknown[]; report: { issues: unknown[]; nonObjectCount: number } };
    validate: (people: unknown[], opts?: Record<string, unknown>) => unknown[];
  };

  return {
    html,
    selectEl,
    summaryEl,
    btEl,
    bmEl,
    toasts,
    downloads,
    revokedUrls,
    ...exp,
  };
}

function runTests() {
  const env = createSampleTemplateTestEnv();

  // 1. Verify Data Management modal HTML contains template selector, summary, download & preview actions
  assert.ok(env.html.includes('id="mdTemplateSelect"'), 'Phải có select chọn mẫu tông môn trong #md');
  assert.ok(env.html.includes('id="mdTemplateSummary"'), 'Phải có vùng mô tả tóm tắt mẫu trong #md');
  assert.ok(env.html.includes('data-a="dlSampleTemplate"'), 'Phải có nút tải mẫu .json');
  assert.ok(env.html.includes('data-a="previewSampleTemplate"'), 'Phải có nút xem JSON mẫu');

  // 2. Verify catalog of 4 popular lineage styles
  const expectedIds = ['thien-to-dinh', 'ni-bo-tinh-that', 'khat-si-tinh-xa', 'toi-gian-co-ban'];
  assert.equal(env.LINEAGE_SAMPLE_TEMPLATES.length, expectedIds.length);
  assert.deepEqual(
    [...env.LINEAGE_SAMPLE_TEMPLATES.map((t) => t.id)],
    expectedIds,
  );
  assert.equal(env.getLineageSampleTemplate('unknown-id').id, expectedIds[0], 'ID không hợp lệ phải fallback về mẫu đầu tiên');

  const validCalendars = new Set(env.DATE_CALENDARS.map(([k]) => k));
  const validCertainties = new Set(env.DATE_CERTAINTIES.map(([k]) => k));
  const validEvents = new Set(env.MONASTIC_EVENT_TYPES);
  const validDegrees = new Set(env.DEG.map(([k]) => k));
  const validEvStates = new Set(env.EVIDENCE_STATES.map(([k]) => k));
  const validSourceTypes = new Set(Object.keys(env.SOURCE_TYPES));
  const validReliabilities = new Set(Object.keys(env.SOURCE_RELIABILITY));

  // 3. Validate schema, canonical enums, internal references, and analyzeDataIntegrity for every template
  for (const tpl of env.LINEAGE_SAMPLE_TEMPLATES) {
    assert.ok(tpl.filename.endsWith('.json'), `Tên file mẫu ${tpl.id} phải kết thúc bằng .json`);
    assert.ok(tpl.learningFocus.length >= 3, `Mẫu ${tpl.id} phải có ít nhất 3 điểm học nhập liệu`);

    const payload = env.buildLineageSampleTemplatePayload(tpl.id);
    assert.equal(payload.version, 2, `Mẫu ${tpl.id} phải dùng JSON version 2`);
    assert.equal(
      payload.exportNotes?.structuredEvidence,
      env.JSON_EXPORT_NOTES.structuredEvidence,
    );
    assert.equal(payload.templateMeta?.id, tpl.id);
    assert.equal(payload.lineages.length, 1, `Mẫu ${tpl.id} phải gồm đúng 1 dòng truyền thừa để tương thích Nhập dòng JSON`);

    const line = payload.lineages[0];
    const lineId = String(line.id || '');
    assert.ok(lineId.startsWith('tpl-') && lineId !== 'l1', `ID dòng mẫu ${tpl.id} không được trùng 'l1'`);

    const sourceIds = new Set(
      (Array.isArray(line.sources) ? line.sources : []).map((s: Record<string, unknown>) => {
        assert.ok(validSourceTypes.has(String(s.type)), `source.type không hợp lệ trong ${tpl.id}: ${s.type}`);
        if (s.reliability) {
          assert.ok(validReliabilities.has(String(s.reliability)), `source.reliability không hợp lệ trong ${tpl.id}`);
        }
        return String(s.id);
      }),
    );

    const people = payload.people;
    assert.ok(people.length >= 4, `Mẫu ${tpl.id} phải có ít nhất 4 thành viên`);
    const ids = new Set<string>();
    for (const p of people) {
      const pid = String(p.id || '').trim();
      assert.ok(pid.length > 0, `Hồ sơ trong ${tpl.id} thiếu ID`);
      assert.equal(ids.has(pid), false, `Trùng ID ${pid} trong ${tpl.id}`);
      ids.add(pid);
      assert.equal(p.lin, lineId, `Hồ sơ ${pid} phải trỏ đúng lin=${lineId}`);
      assert.ok(String(p.name || '').trim().length > 0, `Hồ sơ ${pid} thiếu pháp danh`);
      assert.ok(Array.isArray(p.links), `Hồ sơ ${pid} phải có mảng links`);

      const gender = String(p.gender || '');
      assert.ok(gender === 'Tăng' || gender === 'Ni', `Giới tính không hợp lệ tại ${pid}: ${gender}`);
      if (p.rank) {
        const validRanks = new Set(env.RK[gender].map(([k]) => k));
        assert.ok(validRanks.has(String(p.rank)), `Giáo phẩm ${p.rank} không hợp lệ cho ${gender} tại ${pid}`);
      }
      if (p.degree) {
        assert.ok(validDegrees.has(String(p.degree)), `Học vị ${p.degree} không hợp lệ tại ${pid}`);
      }
      if (p.status) {
        assert.ok(['ok', 'legend'].includes(String(p.status)), `status không hợp lệ tại ${pid}`);
      }

      if (p.dateDetails && typeof p.dateDetails === 'object') {
        for (const meta of Object.values(p.dateDetails as Record<string, Record<string, unknown>>)) {
          if (meta.calendar) assert.ok(validCalendars.has(String(meta.calendar)));
          if (meta.certainty) assert.ok(validCertainties.has(String(meta.certainty)));
          if (meta.sourceId) assert.ok(sourceIds.has(String(meta.sourceId)), `sourceId ${meta.sourceId} chưa khai báo`);
        }
      }
      if (Array.isArray(p.monasticEvents)) {
        for (const ev of p.monasticEvents as Array<Record<string, unknown>>) {
          assert.ok(validEvents.has(String(ev.type)), `monasticEvents.type không hợp lệ: ${ev.type}`);
          if (ev.calendar) assert.ok(validCalendars.has(String(ev.calendar)));
          if (ev.certainty) assert.ok(validCertainties.has(String(ev.certainty)));
          if (ev.sourceId) assert.ok(sourceIds.has(String(ev.sourceId)));
        }
      }
      if (Array.isArray(p.evidence)) {
        for (const item of p.evidence as Array<Record<string, unknown>>) {
          if (item.status) assert.ok(validEvStates.has(String(item.status)));
          if (item.sourceId) assert.ok(sourceIds.has(String(item.sourceId)));
        }
      }
    }

    if (Array.isArray(line.milestones)) {
      for (const ms of line.milestones as Array<Record<string, unknown>>) {
        if (ms.personId) assert.ok(ids.has(String(ms.personId)), `milestone.personId ${ms.personId} không tồn tại`);
      }
    }

    // Run real analyzeDataIntegrity & validate from #tt-main
    const integrity = env.analyzeDataIntegrity(people, { scope: 'line', sourceLabel: tpl.title });
    assert.equal(integrity.report.nonObjectCount, 0, `Mẫu ${tpl.id} không được chứa phần tử lỗi`);
    assert.equal(
      integrity.report.issues.length,
      0,
      `Mẫu ${tpl.id} phải đạt 0 lỗi toàn vẹn dữ liệu, phát hiện: ${JSON.stringify(integrity.report.issues)}`,
    );

    const validated = env.validate(people, { deferPrompt: true });
    assert.equal(validated.length, people.length);
  }

  // 4. Verify deep-clone isolation
  const p1 = env.buildLineageSampleTemplatePayload('thien-to-dinh');
  p1.people[0].name = 'Đã sửa tên';
  const p2 = env.buildLineageSampleTemplatePayload('thien-to-dinh');
  assert.equal(p2.people[0].name, 'Thích Hải Tịnh', 'Payload trả về phải được clone độc lập');

  // 5. Verify UI sync, switching styles, previewing JSON, and downloading .json file
  env.syncMdSampleTemplateUI();
  assert.equal(env.selectEl.options.length, 4, 'Select phải có đủ 4 phong cách mẫu');
  assert.equal(env.selectEl.value, 'thien-to-dinh');
  assert.ok(env.summaryEl.innerHTML.includes('Tổ đình truyền thống'));
  assert.ok(env.summaryEl.innerHTML.includes('6 hồ sơ mẫu'));
  assert.ok(env.summaryEl.innerHTML.includes('Nhập dòng JSON'));

  env.selectEl.value = 'ni-bo-tinh-that';
  env.syncMdSampleTemplateUI();
  assert.ok(env.summaryEl.innerHTML.includes('Ni giới &amp; Tịnh thất'));
  assert.ok(env.summaryEl.innerHTML.includes('5 hồ sơ mẫu'));

  // Preview currently selected template ('ni-bo-tinh-that')
  const previewed = env.previewLineageSampleTemplate();
  assert.equal(previewed.templateMeta?.id, 'ni-bo-tinh-that');
  const parsedBt = JSON.parse(env.btEl.value) as BuiltPayload;
  assert.equal(parsedBt.lineages[0].id, 'tpl-ni-bo-tinh-that');
  assert.equal(parsedBt.people.some((p) => p.yishiPlacement === 'yishi'), true);
  assert.ok(env.bmEl.textContent.includes('Ni bộ – Chùa Ni & Tịnh thất'));

  // Download selected template ('toi-gian-co-ban')
  env.selectEl.value = 'toi-gian-co-ban';
  env.downloadLineageSampleTemplate();
  assert.equal(env.downloads.length, 1);
  assert.equal(env.downloads[0].filename, 'mau-tong-mon-co-ban-toi-gian.json');
  const downloadedJson = JSON.parse(env.downloads[0].content) as BuiltPayload;
  assert.equal(downloadedJson.lineages[0].id, 'tpl-toi-gian-co-ban');
  assert.equal(downloadedJson.people.length, 4);
  assert.equal(env.revokedUrls.length, 1);
  assert.ok(env.bmEl.textContent.includes('mau-tong-mon-co-ban-toi-gian.json'));
  assert.ok(env.toasts[env.toasts.length - 1]?.msg.includes('mau-tong-mon-co-ban-toi-gian.json'));

  console.log('✓ Tất cả kiểm thử mẫu dữ liệu tông môn đều đạt (4 phong cách, toàn vẹn dữ liệu, tải & xem JSON).');
}

runTests();
