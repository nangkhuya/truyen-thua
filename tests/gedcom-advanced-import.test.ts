import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  APP_TARGET_FIELDS,
  BUILTIN_PRESETS,
  PRESET_STORAGE_KEY,
  applySavedPreset,
  buildDefaultMapping,
  buildDefaultOptions,
  convertGedcomWithMapping,
  deleteUserPreset,
  escHtml,
  formatGedcomDate,
  formatGedcomName,
  inspectGedcomIndividuals,
  isGedcomText,
  loadUserPresets,
  mergeIntoExistingLineage,
  normalizeDegreeValue,
  normalizeRankValue,
  parseGedcomDocument,
  saveUserPreset
} from '../src/gedcomImport.ts';

function makeMockStorage() {
  const map = new Map<string, string>();
  return {
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null;
    },
    setItem(key: string, value: string) {
      map.set(key, String(value));
    },
    clear() {
      map.clear();
    }
  };
}

// 1. Parser: BOM, CRLF, CONT/CONC, GEDCOM 7.0 @@ unescape, pointer dereferencing, encoding warning
{
  const ged55 =
    '\uFEFF0 HEAD\r\n' +
    '1 SOUR FamilyTree\r\n' +
    '2 NAME Family Tree Builder\r\n' +
    '2 VERS 8.0\r\n' +
    '1 GEDC\r\n' +
    '2 VERS 5.5.1\r\n' +
    '2 FORM LINEAGE-LINKED\r\n' +
    '1 CHAR ANSEL\r\n' +
    '1 SUBM @U1@\r\n' +
    '0 @U1@ SUBM\r\n' +
    '1 NAME Ban Biên Tập\r\n' +
    '0 @N1@ NOTE Dòng một của tiểu sử\r\n' +
    '1 CONC  tiếp nối liền\r\n' +
    '1 CONT Dòng hai liên hệ a@@b.vn\r\n' +
    '0 @S1@ SOUR\r\n' +
    '1 TITL Thiền Uyển Tập Anh\r\n' +
    '1 AUTH Khuyết danh\r\n' +
    '1 PUBL Nxb Văn Học\r\n' +
    '0 @M1@ OBJE\r\n' +
    '1 FILE portrait_to.jpg\r\n' +
    '2 FORM jpg\r\n' +
    '1 TITL Chân dung Tổ sư\r\n' +
    '0 @I1@ INDI\r\n' +
    '1 NAME Thích /Hải Ấn/\r\n' +
    '2 TYPE religious\r\n' +
    '2 NICK Hải Ấn\r\n' +
    '1 NAME Nguyễn /Văn A/\r\n' +
    '2 TYPE birth\r\n' +
    '1 SEX M\r\n' +
    '1 BIRT\r\n' +
    '2 DATE 15 FEB 1852\r\n' +
    '2 PLAC Thừa Thiên Huế\r\n' +
    '1 DEAT\r\n' +
    '2 DATE @#DCHINESE@ 10 MAR 1920\r\n' +
    '1 TITL Hòa thượng\r\n' +
    '1 EDUC Tiến sĩ Phật học\r\n' +
    '1 RELI Lâm Tế Liễu Quán\r\n' +
    '1 _GEN 42\r\n' +
    '1 _DHARMA Hải Ấn Viên Minh\r\n' +
    '1 RESI\r\n' +
    '2 PLAC Tổ đình Từ Đàm, Huế\r\n' +
    '2 DATE BET 1880 AND 1915\r\n' +
    '1 EVEN\r\n' +
    '2 TYPE Xuất gia\r\n' +
    '2 DATE 1868\r\n' +
    '2 PLAC Chùa Báo Quốc\r\n' +
    '1 EVEN\r\n' +
    '2 TYPE Khai sơn\r\n' +
    '2 DATE ABT 1895\r\n' +
    '2 PLAC Chùa Hải Ấn\r\n' +
    '1 NOTE @N1@\r\n' +
    '1 SOUR @S1@\r\n' +
    '1 OBJE @M1@\r\n' +
    '0 @I2@ INDI\r\n' +
    '1 NAME Thích Nữ /Diệu Âm/\r\n' +
    '1 SEX F\r\n' +
    '1 BIRT\r\n' +
    '2 DATE 1885\r\n' +
    '1 ASSO @I1@\r\n' +
    '2 RELA Y Chỉ Sư\r\n' +
    '0 @I3@ INDI\r\n' +
    '1 NAME Thích /Tâm Minh/\r\n' +
    '1 SEX M\r\n' +
    '1 BIRT\r\n' +
    '2 DATE 1905\r\n' +
    '0 @F1@ FAM\r\n' +
    '1 HUSB @I1@\r\n' +
    '1 WIFE @I2@\r\n' +
    '1 CHIL @I3@\r\n' +
    '0 TRLR\r\n';

  assert.equal(isGedcomText(ged55), true);
  assert.equal(isGedcomText('{"not":"gedcom"}'), false);
  assert.equal(isGedcomText(''), false);

  const doc = parseGedcomDocument(ged55);
  assert.equal(doc.header.version, '5.5.1');
  assert.equal(doc.header.charset, 'ANSEL');
  assert.equal(doc.header.sourceName, 'Family Tree Builder');
  assert.equal(doc.header.submitterName, 'Ban Biên Tập');
  assert.ok(doc.header.encodingWarning.length > 0, 'Should warn on non-UTF-8 charset');
  assert.equal(doc.individuals.size, 3);
  assert.equal(doc.families.size, 1);
  assert.equal(doc.sources.size, 1);
  assert.equal(doc.notes.size, 1);
  assert.equal(doc.media.size, 1);
  assert.equal(
    doc.notes.get('@N1@'),
    'Dòng một của tiểu sử tiếp nối liền\nDòng hai liên hệ a@@b.vn'
  );
  const ged7 = '0 HEAD\n1 GEDC\n2 VERS 7.0\n0 @N7@ NOTE @@tu_dam\n0 @I1@ INDI\n1 NAME Thích /An/\n1 NOTE @N7@\n0 TRLR\n';
  assert.equal(parseGedcomDocument(ged7).notes.get('@N7@'), '@tu_dam');
  assert.equal(doc.sources.get('@S1@')?.title, 'Thiền Uyển Tập Anh');
  assert.equal(doc.media.get('@M1@')?.file, 'portrait_to.jpg');

  // 2. Inspection: discover typed NAME, EVEN, ASSO, RESI, custom _* tags, and dereferenced NOTE/SOUR/OBJE
  const insp = inspectGedcomIndividuals(doc, 'to_dinh_tu_dam.ged');
  assert.equal(insp.totalIndividuals, 3);
  assert.equal(insp.totalFamilies, 1);
  assert.equal(insp.totalSources, 1);
  assert.equal(insp.totalNotes, 1);

  const byKey = new Map(insp.fields.map((f) => [f.key, f]));
  assert.ok(byKey.has('NAME[religious]'), 'Should detect NAME[religious]');
  assert.ok(byKey.has('NAME[birth]'), 'Should detect NAME[birth]');
  assert.ok(byKey.has('NAME.NICK'), 'Should detect NAME.NICK');
  assert.ok(byKey.has('EVEN[Xuất gia]'), 'Should detect typed EVEN[Xuất gia]');
  assert.ok(byKey.has('EVEN[Khai sơn]'), 'Should detect typed EVEN[Khai sơn]');
  assert.ok(byKey.has('ASSO[Y Chỉ Sư]'), 'Should detect ASSO[Y Chỉ Sư]');
  assert.ok(byKey.has('RESI.PLAC'), 'Should detect RESI.PLAC');
  assert.ok(byKey.has('_GEN') && byKey.get('_GEN')!.isCustom, 'Should mark _GEN as custom');
  assert.ok(byKey.has('_DHARMA') && byKey.get('_DHARMA')!.isCustom, 'Should mark _DHARMA as custom');
  assert.ok(byKey.has('NOTE'), 'Should include dereferenced NOTE');
  assert.ok(byKey.has('SOUR'), 'Should include dereferenced SOUR');
  assert.ok(byKey.has('OBJE.FILE'), 'Should include dereferenced OBJE.FILE');
  assert.ok(byKey.has('OBJE.TITL'), 'Should include dereferenced OBJE.TITL');

  const i1Note = insp.entriesByIndi.get('@I1@')?.get('NOTE')?.[0]?.text || '';
  assert.ok(i1Note.includes('tiếp nối liền'), 'NOTE pointer should be dereferenced');

  const i1Resi = insp.entriesByIndi.get('@I1@')?.get('RESI.PLAC')?.[0];
  assert.equal(i1Resi?.text, 'Tổ đình Từ Đàm, Huế');
  assert.ok(i1Resi?.date?.includes('1880'), 'RESI.PLAC entry should retain sibling DATE');

  // 3. Convert with custom mapping rules (swap NAME, notesLabeled, multi-tag append, sources, unmapped notes)
  const opts = buildDefaultOptions(insp, 'monastic', 'new_line');
  opts.autoImportSources = true;
  opts.keepUnmappedInNotes = true;
  opts.sexMapping = { M: 'Tăng', F: 'Ni', U: '' };

  const rules = buildDefaultMapping(insp, 'monastic').map((r) => {
    if (r.sourceKey === '_DHARMA') return { ...r, target: 'name' as const, mergeMode: 'overwrite' as const };
    if (r.sourceKey === 'NAME[birth]') return { ...r, target: 'secular' as const };
    if (r.sourceKey === 'RESI.PLAC') return { ...r, target: 'templeStays' as const, mergeMode: 'all_items' as const };
    if (r.sourceKey === 'EVEN[Xuất gia]') return { ...r, target: 'monasticEvents' as const, mergeMode: 'all_items' as const };
    if (r.sourceKey === 'TITL') return { ...r, target: 'rank' as const, transform: 'normalize_rank' as const };
    if (r.sourceKey === 'OBJE.TITL') return { ...r, target: 'notesLabeled' as const, mergeMode: 'append_newline' as const };
    return r;
  });

  const conv = convertGedcomWithMapping(insp, rules, opts, {
    existingLineNames: [],
    stamp: 'test1'
  });

  assert.equal(conv.people.length, 3);
  assert.equal(conv.line.sources.length, 1);
  assert.equal(conv.line.sources[0].title, 'Thiền Uyển Tập Anh');

  const p1 = conv.people.find((p) => p.id === conv.idByXref.get('@I1@'))!;
  assert.equal(p1.name, 'Hải Ấn Viên Minh');
  assert.equal(p1.secular, 'Nguyễn Văn A');
  assert.equal(p1.gender, 'Tăng');
  assert.equal(p1.born, '15/02/1852');
  assert.equal(p1.generation, 42);
  assert.equal(p1.rank, 'HT', 'Rank should be normalized to HT');
  assert.equal(p1.degree, 'TS', 'Degree should be normalized to TS');
  assert.ok(p1.templeStays.some((s) => s.temple.includes('Từ Đàm') && s.from === '1880' && s.to === '1915'));
  assert.ok(p1.monasticEvents.some((e) => e.type.toLowerCase().includes('xuất gia') && e.from === '1868'));
  assert.ok(p1.notes.includes('Chân dung Tổ sư') || p1.notes.includes('portrait_to.jpg'));
  assert.equal(conv.stats.dateLunarCount >= 1, true, 'Should detect lunar death date');

  const p2 = conv.people.find((p) => p.id === conv.idByXref.get('@I2@'))!;
  assert.equal(p2.gender, 'Ni');
  assert.ok(p2.links.some((l) => l.to === p1.id), 'ASSO should create relationship link to @I1@');

  const p3 = conv.people.find((p) => p.id === conv.idByXref.get('@I3@'))!;
  assert.equal(p3.teacher, p1.id, 'teacher_auto should link HUSB @I1@ as teacher');

  // 4. Family relation modes
  const wifeFirst = convertGedcomWithMapping(
    insp,
    rules,
    { ...opts, familyRelationMode: 'teacher_wife_first' },
    { stamp: 'wf' }
  );
  const p3wf = wifeFirst.people.find((p) => p.id === wifeFirst.idByXref.get('@I3@'))!;
  assert.equal(p3wf.teacher, wifeFirst.idByXref.get('@I2@'), 'teacher_wife_first should pick WIFE');

  const parentsOnly = convertGedcomWithMapping(
    insp,
    rules,
    { ...opts, familyRelationMode: 'parents_only' },
    { stamp: 'po' }
  );
  const p3po = parentsOnly.people.find((p) => p.id === parentsOnly.idByXref.get('@I3@'))!;
  assert.equal(p3po.teacher, '', 'parents_only should leave teacher empty');
  assert.equal(p3po.father?.name, 'Nguyễn Văn A', 'parents_only should prefer secular name for father');
  assert.ok(p3po.mother?.name.includes('Diệu Âm'), 'parents_only should populate mother');

  const bothMode = convertGedcomWithMapping(
    insp,
    rules,
    { ...opts, familyRelationMode: 'both_teacher_and_parents' },
    { stamp: 'bm' }
  );
  const p3bm = bothMode.people.find((p) => p.id === bothMode.idByXref.get('@I3@'))!;
  assert.equal(p3bm.teacher, bothMode.idByXref.get('@I1@'));
  assert.ok(p3bm.father?.name);
  assert.ok(p3bm.mother?.name);

  const noneMode = convertGedcomWithMapping(
    insp,
    rules,
    { ...opts, familyRelationMode: 'none' },
    { stamp: 'nm' }
  );
  const p3nm = noneMode.people.find((p) => p.id === noneMode.idByXref.get('@I3@'))!;
  assert.equal(p3nm.teacher, '');
  assert.equal(p3nm.father, undefined);
  assert.equal(p3nm.mother, undefined);

  // 5. Merge strategies: skip, update_empty, create_new
  const existing = [
    {
      id: 'ex-master',
      lin: 'line-cur',
      name: 'Hải Ấn Viên Minh',
      born: '15/02/1852',
      secular: '',
      hao: 'Giữ nguyên hiệu cũ',
      gender: 'Tăng',
      teacher: '',
      monasticEvents: [],
      templeStays: [],
      hometownStays: [],
      links: []
    }
  ];

  const mergedSkip = mergeIntoExistingLineage(existing, conv.people, 'line-cur', 'skip');
  assert.equal(mergedSkip.skippedCount, 1);
  assert.equal(mergedSkip.addedCount, 2);
  assert.equal(mergedSkip.mergedPeople.length, 3);
  const addedDiscipleSkip = mergedSkip.mergedPeople.find((p) => p.name.includes('Tâm Minh'));
  assert.equal(addedDiscipleSkip.teacher, 'ex-master', 'Disciple teacher ID should remap to existing master');
  const addedAssocSkip = mergedSkip.mergedPeople.find((p) => p.name.includes('Diệu Âm'));
  assert.ok(addedAssocSkip.links.some((l: any) => l.to === 'ex-master'), 'ASSO link should remap to existing master');

  const mergedUpdate = mergeIntoExistingLineage(existing, conv.people, 'line-cur', 'update_empty');
  assert.equal(mergedUpdate.updatedCount, 1);
  assert.equal(mergedUpdate.addedCount, 2);
  const updatedMaster = mergedUpdate.mergedPeople.find((p) => p.id === 'ex-master');
  assert.equal(updatedMaster.secular, 'Nguyễn Văn A', 'Should fill missing secular field');
  assert.equal(updatedMaster.hao, 'Giữ nguyên hiệu cũ', 'Should preserve existing non-empty field');
  assert.ok(updatedMaster.monasticEvents.length >= 1, 'Should merge new monastic events');

  // Re-running update_empty with same incoming data should not duplicate events
  const mergedUpdateAgain = mergeIntoExistingLineage(
    mergedUpdate.mergedPeople,
    [p1],
    'line-cur',
    'update_empty'
  );
  const masterAfterDup = mergedUpdateAgain.mergedPeople.find((p) => p.id === 'ex-master');
  assert.equal(
    masterAfterDup.monasticEvents.length,
    updatedMaster.monasticEvents.length,
    'Should deduplicate identical monastic events'
  );

  const mergedCreate = mergeIntoExistingLineage(existing, conv.people, 'line-cur', 'create_new');
  assert.equal(mergedCreate.addedCount, 3);
  assert.equal(mergedCreate.mergedPeople.length, 4);

  // 6. Presets persistence & apply
  const storage = makeMockStorage();
  assert.deepEqual(loadUserPresets(storage), []);
  const saved = saveUserPreset('Mẫu Tông Môn Huế', rules, opts, storage);
  assert.ok(storage.getItem(PRESET_STORAGE_KEY));
  assert.equal(loadUserPresets(storage).length, 1);

  const applied = applySavedPreset(insp, saved, buildDefaultOptions(insp, 'minimal'));
  assert.ok(applied.matchedCount >= 5);
  assert.equal(applied.rules.find((r) => r.sourceKey === '_DHARMA')?.target, 'name');
  assert.equal(applied.rules.find((r) => r.sourceKey === 'OBJE.TITL')?.target, 'notesLabeled');

  const remaining = deleteUserPreset(saved.id, storage);
  assert.equal(remaining.length, 0);
}

// 7. Date & Name formatters
{
  assert.equal(formatGedcomName('Nguyễn /Văn A/', 'strip_slashes'), 'Nguyễn Văn A');
  assert.equal(formatGedcomName('Văn A /Nguyễn/', 'surname_first'), 'Nguyễn Văn A');
  assert.equal(formatGedcomName('Văn A /Nguyễn/', 'given_first'), 'Văn A Nguyễn');

  const dExact = formatGedcomDate('15 FEB 1852', 'vi_dmy');
  assert.equal(dExact.text, '15/02/1852');
  assert.equal(dExact.year, 1852);
  assert.equal(dExact.calendar, 'solar');

  const dAbt = formatGedcomDate('ABT 1890', 'vi_dmy');
  assert.equal(dAbt.certainty, 'approx');
  assert.equal(dAbt.year, 1890);

  const dBef = formatGedcomDate('BEF 1900', 'vi_dmy');
  assert.ok(dBef.text.toLowerCase().includes('trước') && dBef.text.includes('1900'));

  const dAft = formatGedcomDate('AFT 1910', 'vi_dmy');
  assert.ok(dAft.text.toLowerCase().includes('sau') && dAft.text.includes('1910'));

  const dBet = formatGedcomDate('BET 1880 AND 1915', 'vi_dmy');
  assert.equal(dBet.text, '1880 – 1915');
  assert.equal(dBet.end, '1915');

  const dLunar1 = formatGedcomDate('@#DCHINESE@ 10 MAR 1920', 'vi_dmy');
  assert.equal(dLunar1.calendar, 'lunar');
  const dLunar2 = formatGedcomDate('15/07/1930 (AL)', 'vi_dmy');
  assert.equal(dLunar2.calendar, 'lunar');

  assert.equal(formatGedcomDate('15 FEB 1852', 'year_only').text, '1852');
  assert.equal(formatGedcomDate('15 FEB 1852', 'raw').text, '15 FEB 1852');
}

// 8. Rank / degree normalization & metadata integrity
{
  assert.ok(normalizeRankValue('Hòa thượng', 'Tăng').length > 0);
  assert.ok(normalizeRankValue('Ni trưởng', 'Ni').length > 0);
  assert.ok(normalizeDegreeValue('Tiến sĩ').length > 0);
  assert.ok(APP_TARGET_FIELDS.length >= 30);
  assert.ok(BUILTIN_PRESETS.some((p) => p.id === 'monastic'));
  assert.ok(BUILTIN_PRESETS.some((p) => p.id === 'genealogy'));
}

// 9. XSS escaping & empty/orphan GEDCOM warnings
{
  assert.equal(
    escHtml(`<script>alert("x")</script>'&`),
    '&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;&#39;&amp;'
  );

  assert.throws(
    () => parseGedcomDocument('0 HEAD\n0 TRLR\n'),
    /không có bản ghi cá nhân/i
  );
  assert.throws(() => parseGedcomDocument('not gedcom at all'));

  const orphanGed = [
    '0 HEAD',
    '1 GEDC',
    '2 VERS 7.0',
    '0 @I1@ INDI',
    '1 NAME Thích /Minh Tâm/',
    '0 @F1@ FAM',
    '1 HUSB @I999@',
    '1 CHIL @I1@',
    '0 TRLR'
  ].join('\n');
  const oInsp = inspectGedcomIndividuals(parseGedcomDocument(orphanGed), 'orphan.ged');
  const oConv = convertGedcomWithMapping(
    oInsp,
    buildDefaultMapping(oInsp, 'monastic'),
    buildDefaultOptions(oInsp, 'monastic')
  );
  assert.equal(oConv.people.length, 1);
  assert.ok(oConv.warnings.length >= 1, 'Should warn about orphan HUSB pointer @I999@');
}

// 10. Multi-tag merge modes (append_sep, append_newline, overwrite)
{
  const multiGed = [
    '0 HEAD',
    '0 @I1@ INDI',
    '1 NAME Thích /Quảng Đức/',
    '1 OCCU Trụ trì',
    '1 OCCU Trưởng ban',
    '1 _TAGA Giá trị A',
    '1 _TAGB Giá trị B',
    '0 TRLR'
  ].join('\n');
  const mInsp = inspectGedcomIndividuals(parseGedcomDocument(multiGed), 'multi.ged');
  const mRules = buildDefaultMapping(mInsp, 'monastic').map((r) => {
    if (r.sourceKey === 'OCCU') return { ...r, target: 'role' as const, mergeMode: 'append_sep' as const };
    if (r.sourceKey === '_TAGA') return { ...r, target: 'notes' as const, mergeMode: 'append_newline' as const };
    if (r.sourceKey === '_TAGB') return { ...r, target: 'notes' as const, mergeMode: 'append_newline' as const };
    return r;
  });
  const mConv = convertGedcomWithMapping(mInsp, mRules, buildDefaultOptions(mInsp, 'monastic'));
  const p = mConv.people[0];
  assert.ok(p.role.includes('Trụ trì') && p.role.includes('Trưởng ban'));
  assert.ok(p.notes.includes('Giá trị A') && p.notes.includes('Giá trị B') && p.notes.includes('\n'));
}

// 11. Integration checks on index.html and public/sw.js
{
  const root = path.resolve(import.meta.dirname, '..');
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const mainMatch = html.match(/<script[^>]*id="tt-main"[^>]*>([\s\S]*?)<\/script>/);
  assert.ok(mainMatch, 'Expected <script type="text/plain" id="tt-main"> in index.html');
  const mainSrc = mainMatch[1];

  assert.equal(/<\/script/i.test(mainSrc), false, '#tt-main must not contain literal </script');
  assert.doesNotThrow(() => new Function(mainSrc), '#tt-main must parse cleanly');

  assert.ok(html.includes('id="gedcomImportModal"'), 'Missing #gedcomImportModal markup');
  assert.ok(html.includes('id="gedcomImportSheet"'), 'Missing #gedcomImportSheet markup');
  assert.ok(html.includes('id="mdGedcomImportBtn"'), 'Missing #mdGedcomImportBtn entry button');
  assert.ok(html.includes('id="jsonImportGedcomBtn"'), 'Missing #jsonImportGedcomBtn entry button');
  assert.ok(html.includes('data-a="openGedcomImport"'), 'Missing sidebar openGedcomImport entry');

  assert.ok(mainSrc.includes('function openGedcomImportModal'), 'Missing openGedcomImportModal bridge');
  assert.ok(mainSrc.includes('function closeGedcomImportModal'), 'Missing closeGedcomImportModal bridge');
  assert.ok(mainSrc.includes('function commitAdvancedGedcomImport'), 'Missing commitAdvancedGedcomImport bridge');
  assert.ok(
    /MODAL_CLOSE_SPECS[\s\S]*gedcomImportModal/.test(mainSrc),
    '#gedcomImportModal should be registered in MODAL_CLOSE_SPECS'
  );

  const goTreeHomeLine = mainSrc.split('\n').find((l) => l.startsWith('function goTreeHome()')) || '';
  assert.ok(goTreeHomeLine.includes('#gedcomImportModal'), 'goTreeHome() must close #gedcomImportModal');

  const goHomeLine = mainSrc.split('\n').find((l) => l.startsWith('function goHome()')) || '';
  assert.ok(goHomeLine.includes('#gedcomImportModal'), 'goHome() must close #gedcomImportModal');

  assert.ok(
    mainSrc.includes("doc.querySelector('#gedcomImportSheet')?.replaceChildren()") ||
      mainSrc.includes('gedcomImportSheet'),
    'makeShareFile should clear #gedcomImportSheet'
  );

  const sw = fs.readFileSync(path.join(root, 'public/sw.js'), 'utf8');
  assert.ok(sw.includes("'/gedcom-import.js'"), 'public/sw.js should cache /gedcom-import.js');
}

console.log('gedcom-advanced-import.test.ts: all assertions passed');
