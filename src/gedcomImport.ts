/* Advanced GEDCOM (.ged / .gedcom) Parser, Field Inspector, Mapping Engine & Interactive Modal */

export interface GedcomNode {
  level: number;
  xref: string;
  tag: string;
  value: string;
  lineNo: number;
  children: GedcomNode[];
}

export interface GedcomHeaderInfo {
  version: string;
  form: string;
  charset: string;
  sourceId: string;
  sourceName: string;
  sourceVersion: string;
  lang: string;
  date: string;
  fileTitle: string;
  submitterName: string;
  encodingWarning: string;
}

export interface GedcomSourceRecord {
  xref: string;
  title: string;
  abbr: string;
  author: string;
  publisher: string;
  text: string;
  note: string;
  url: string;
}

export interface GedcomFamilyRecord {
  xref: string;
  husb: string;
  wife: string;
  chil: string[];
  marrDate: string;
  marrPlac: string;
  notes: string[];
}

export interface GedcomMediaRecord {
  xref: string;
  file: string;
  title: string;
  form: string;
}

export interface GedcomDocument {
  header: GedcomHeaderInfo;
  individuals: Map<string, GedcomNode>;
  families: Map<string, GedcomFamilyRecord>;
  notes: Map<string, string>;
  sources: Map<string, GedcomSourceRecord>;
  media: Map<string, GedcomMediaRecord>;
  submitters: Map<string, string>;
  totalLines: number;
  skippedLines: number;
  warnings: string[];
}

export interface GedcomExtractedEntry {
  text: string;
  rawValue?: string;
  date?: string;
  place?: string;
  type?: string;
  note?: string;
  targetXref?: string;
  relation?: string;
  sourceRef?: string;
}

export type GedcomFieldKind =
  | 'name'
  | 'sex'
  | 'date'
  | 'place'
  | 'event'
  | 'assoc'
  | 'text'
  | 'source'
  | 'media'
  | 'number';

export interface GedcomFieldDescriptor {
  key: string;
  tag: string;
  subTag: string;
  qualifier: string;
  label: string;
  hint: string;
  isCustom: boolean;
  kind: GedcomFieldKind;
  recordCount: number;
  totalOccurrences: number;
  maxPerRecord: number;
  samples: string[];
}

export interface GedcomInspection {
  doc: GedcomDocument;
  totalIndividuals: number;
  totalFamilies: number;
  totalSources: number;
  totalNotes: number;
  fields: GedcomFieldDescriptor[];
  entriesByIndi: Map<string, Map<string, GedcomExtractedEntry[]>>;
  suggestedLineName: string;
  isTruyenThuaExport: boolean;
}

export type AppTargetField =
  | 'ignore'
  | 'name'
  | 'hao'
  | 'secular'
  | 'gender'
  | 'generation'
  | 'rank'
  | 'degree'
  | 'role'
  | 'sect'
  | 'born'
  | 'died'
  | 'founding'
  | 'place'
  | 'templeStays'
  | 'hometownStays'
  | 'countryName'
  | 'monasticEvents'
  | 'monasticEvent:Xuất gia'
  | 'monasticEvent:Thọ Sa di'
  | 'monasticEvent:Thọ cụ túc'
  | 'monasticEvent:Tấn phong'
  | 'monasticEvent:Trụ trì'
  | 'monasticEvent:Chuyển chùa'
  | 'monasticEvent:An cư'
  | 'monasticEvent:Hoàn tục'
  | 'contrib'
  | 'father.name'
  | 'father.years'
  | 'father.hometown'
  | 'mother.name'
  | 'mother.years'
  | 'mother.hometown'
  | 'source'
  | 'notes'
  | 'notesLabeled'
  | 'reviewNote'
  | 'status'
  | 'links';

export type FieldMergeMode =
  | 'first'
  | 'overwrite'
  | 'append_sep'
  | 'append_newline'
  | 'all_items';

export type FieldTransform =
  | 'auto'
  | 'none'
  | 'strip_slashes'
  | 'surname_first'
  | 'given_first'
  | 'gedcom_date_vi'
  | 'year_only'
  | 'normalize_rank'
  | 'normalize_degree'
  | 'extract_number';

export interface FieldMappingRule {
  sourceKey: string;
  target: AppTargetField;
  mergeMode: FieldMergeMode;
  transform: FieldTransform;
  eventTypeOverride?: string;
}

export type FamilyRelationMode =
  | 'teacher_auto'
  | 'teacher_wife_first'
  | 'parents_only'
  | 'both_teacher_and_parents'
  | 'none';

export type NameFormatMode = 'strip_slashes' | 'surname_first' | 'given_first';
export type DateFormatMode = 'vi_dmy' | 'raw' | 'year_only';
export type ImportTargetMode = 'new_line' | 'merge_current' | 'replace_all';
export type DuplicateStrategy = 'skip' | 'update_empty' | 'create_new';
export type GenderOutput = 'Tăng' | 'Ni' | '';

export interface GedcomImportOptions {
  presetId: string;
  familyRelationMode: FamilyRelationMode;
  sexMapping: { M: GenderOutput; F: GenderOutput; U: GenderOutput };
  dateFormat: DateFormatMode;
  nameFormat: NameFormatMode;
  importTargetMode: ImportTargetMode;
  lineName: string;
  duplicateStrategy: DuplicateStrategy;
  autoAddResiToStays: boolean;
  autoImportSources: boolean;
  keepUnmappedInNotes: boolean;
}

export interface TargetFieldMeta {
  value: AppTargetField;
  label: string;
  group: string;
  isMulti?: boolean;
  isDate?: boolean;
  description?: string;
}

export interface SavedMappingPreset {
  id: string;
  name: string;
  createdAt: number;
  rules: Record<string, Omit<FieldMappingRule, 'sourceKey'>>;
  options: Partial<
    Pick<
      GedcomImportOptions,
      | 'familyRelationMode'
      | 'sexMapping'
      | 'dateFormat'
      | 'nameFormat'
      | 'autoAddResiToStays'
      | 'autoImportSources'
      | 'keepUnmappedInNotes'
    >
  >;
}

export interface ParsedDateResult {
  text: string;
  calendar: 'solar' | 'lunar' | 'unknown';
  leap: boolean;
  certainty: 'exact' | 'approx' | 'unknown';
  year: number | null;
  end?: string;
}

export interface MappedPersonRecord {
  id: string;
  lin: string;
  name: string;
  hao: string;
  secular: string;
  gender: GenderOutput;
  rank?: string;
  degree?: string;
  sect: string;
  role: string;
  generation?: number;
  born: string;
  died: string;
  founding: string;
  dateDetails?: Record<
    string,
    { calendar: string; leap: boolean; certainty: string; end?: string; sourceId?: string; sourceNote?: string }
  >;
  place: string;
  countryName?: string;
  teacher: string;
  links: Array<{ t: string; to: string }>;
  father?: { name: string; years: string; hometown: string };
  mother?: { name: string; years: string; hometown: string };
  status: 'ok' | 'legend' | 'unknown';
  reviewNote?: string;
  source: string;
  contrib?: string;
  notes: string;
  monasticEvents: Array<{
    id: string;
    type: string;
    temple: string;
    from: string;
    to: string;
    calendar: string;
    leap?: boolean;
    certainty?: string;
    sourceNote?: string;
  }>;
  templeStays: Array<{
    id: string;
    temple: string;
    role: string;
    from: string;
    to: string;
    notes: string;
  }>;
  hometownStays: Array<{
    id: string;
    location: string;
    country: string;
    countryName: string;
    notes: string;
  }>;
}

export interface ConvertedPreviewRow {
  xref: string;
  person: MappedPersonRecord;
  teacherName: string;
  unmappedFields: Array<{ key: string; value: string }>;
  rawFields: Array<{ key: string; label: string; values: string[] }>;
  warnings: string[];
  duplicateOfName?: string;
}

export interface ConversionStats {
  totalIndi: number;
  mappedPeople: number;
  mappedFieldCount: number;
  totalFieldCount: number;
  unmappedFieldCount: number;
  linkedTeachers: number;
  linkedFathers: number;
  linkedMothers: number;
  linkedAssoc: number;
  totalEvents: number;
  totalTempleStays: number;
  totalHometownStays: number;
  totalSources: number;
  missingNameCount: number;
  dateLunarCount: number;
  duplicateMatches: number;
}

export interface ConvertedLineageResult {
  line: {
    id: string;
    name: string;
    desc: string;
    createdAt: number;
    sources: Array<{
      id: string;
      type: string;
      title: string;
      creator: string;
      publisher: string;
      issued: string;
      identifier: string;
      url: string;
      language: string;
      reliability: string;
      note: string;
    }>;
    milestones: any[];
    temples: any[];
    hermitages: any[];
    hometowns: any[];
  };
  people: MappedPersonRecord[];
  records: ConvertedPreviewRow[];
  stats: ConversionStats;
  warnings: string[];
  idByXref: Map<string, string>;
}

export interface MergeResult {
  mergedPeople: any[];
  addedCount: number;
  updatedCount: number;
  skippedCount: number;
  addedSourcesCount: number;
}

export const PRESET_STORAGE_KEY = 'tt-gedcom-mapping-presets-v1';

export const BUILTIN_PRESETS: Array<{ id: string; name: string; desc: string }> = [
  {
    id: 'monastic',
    name: 'Truyền thừa Phật giáo (mặc định)',
    desc: 'Tự nhận diện thẻ Truyền thừa, sự kiện đời tu, trú xứ và gắn HUSB/WIFE → Bổn Sư.'
  },
  {
    id: 'genealogy',
    name: 'Gia phả chuẩn (GEDCOM 5.5.1 / 7.0)',
    desc: 'Phù hợp file từ Ancestry, MyHeritage, Gramps, FamilySearch; giữ cả cây và Thân Phụ / Thân Mẫu.'
  },
  {
    id: 'dharma_split',
    name: 'Tách Pháp danh (NICK/AKA) & Thế danh (NAME)',
    desc: 'Ánh xạ NAME làm Thế danh và biệt danh / tên tôn giáo làm Pháp danh chính.'
  },
  {
    id: 'minimal',
    name: 'Tối giản (chỉ trường cốt lõi)',
    desc: 'Chỉ giữ Tên, Giới tính, Sinh, Mất, Trú xứ, Nguồn và Ghi chú để bạn tự chọn phần còn lại.'
  }
];

export const APP_TARGET_FIELDS: TargetFieldMeta[] = [
  { value: 'ignore', label: '— Bỏ qua (không nhập) —', group: 'Bỏ qua' },

  { value: 'name', label: 'Pháp danh / Tên chính (name) *', group: 'Định danh & xưng gọi' },
  { value: 'hao', label: 'Pháp Tự – Pháp Hiệu (hao)', group: 'Định danh & xưng gọi' },
  { value: 'secular', label: 'Thế danh (secular)', group: 'Định danh & xưng gọi' },
  { value: 'gender', label: 'Giới tính xuất gia (gender)', group: 'Định danh & xưng gọi' },
  { value: 'generation', label: 'Đời thứ (generation)', group: 'Định danh & xưng gọi' },

  { value: 'rank', label: 'Giới phẩm (rank: HT/TT/ĐĐ/NT/NS/SC…)', group: 'Giáo phẩm, học vị & tông phái' },
  { value: 'degree', label: 'Học vị (degree: TS/ThS/CN/TC)', group: 'Giáo phẩm, học vị & tông phái' },
  { value: 'role', label: 'Vai trò / Chức vụ (role)', group: 'Giáo phẩm, học vị & tông phái' },
  { value: 'sect', label: 'Tông phái / Hệ phái (sect)', group: 'Giáo phẩm, học vị & tông phái' },

  { value: 'born', label: 'Ngày / năm sinh (born)', group: 'Niên đại', isDate: true },
  { value: 'died', label: 'Ngày / năm viên tịch / mất (died)', group: 'Niên đại', isDate: true },
  { value: 'founding', label: 'Năm khai sơn / lập chùa (founding)', group: 'Niên đại', isDate: true },

  { value: 'place', label: 'Trú xứ / tự viện chính (place)', group: 'Trú xứ & quê quán' },
  { value: 'templeStays', label: 'Lịch sử trụ xứ (templeStays[])', group: 'Trú xứ & quê quán', isMulti: true },
  { value: 'hometownStays', label: 'Quê quán (hometownStays[])', group: 'Trú xứ & quê quán', isMulti: true },
  { value: 'countryName', label: 'Quốc gia (countryName)', group: 'Trú xứ & quê quán' },

  { value: 'monasticEvents', label: 'Sự kiện đời tu (monasticEvents[])', group: 'Đời tu & hành trạng', isMulti: true },
  { value: 'monasticEvent:Xuất gia', label: 'Sự kiện: Xuất gia', group: 'Đời tu & hành trạng', isMulti: true },
  { value: 'monasticEvent:Thọ Sa di', label: 'Sự kiện: Thọ Sa di', group: 'Đời tu & hành trạng', isMulti: true },
  { value: 'monasticEvent:Thọ cụ túc', label: 'Sự kiện: Thọ cụ túc', group: 'Đời tu & hành trạng', isMulti: true },
  { value: 'monasticEvent:Tấn phong', label: 'Sự kiện: Tấn phong', group: 'Đời tu & hành trạng', isMulti: true },
  { value: 'monasticEvent:Trụ trì', label: 'Sự kiện: Trụ trì', group: 'Đời tu & hành trạng', isMulti: true },
  { value: 'monasticEvent:Chuyển chùa', label: 'Sự kiện: Chuyển chùa', group: 'Đời tu & hành trạng', isMulti: true },
  { value: 'monasticEvent:An cư', label: 'Sự kiện: An cư', group: 'Đời tu & hành trạng', isMulti: true },
  { value: 'monasticEvent:Hoàn tục', label: 'Sự kiện: Hoàn tục', group: 'Đời tu & hành trạng', isMulti: true },
  { value: 'contrib', label: 'Hành trạng / Cống hiến (contrib)', group: 'Đời tu & hành trạng' },

  { value: 'father.name', label: 'Họ tên Thân Phụ (father.name)', group: 'Thân Phụ & Thân Mẫu' },
  { value: 'father.years', label: 'Năm sinh/mất Thân Phụ (father.years)', group: 'Thân Phụ & Thân Mẫu' },
  { value: 'father.hometown', label: 'Quê quán Thân Phụ (father.hometown)', group: 'Thân Phụ & Thân Mẫu' },
  { value: 'mother.name', label: 'Họ tên Thân Mẫu (mother.name)', group: 'Thân Phụ & Thân Mẫu' },
  { value: 'mother.years', label: 'Năm sinh/mất Thân Mẫu (mother.years)', group: 'Thân Phụ & Thân Mẫu' },
  { value: 'mother.hometown', label: 'Quê quán Thân Mẫu (mother.hometown)', group: 'Thân Phụ & Thân Mẫu' },

  { value: 'source', label: 'Nguồn tư liệu (source)', group: 'Tư liệu, quan hệ & ghi chú' },
  { value: 'notes', label: 'Tiểu sử / Ghi chú (notes)', group: 'Tư liệu, quan hệ & ghi chú' },
  { value: 'notesLabeled', label: 'Nối vào Ghi chú kèm nhãn thẻ', group: 'Tư liệu, quan hệ & ghi chú' },
  { value: 'reviewNote', label: 'Ghi chú kiểm chứng (reviewNote)', group: 'Tư liệu, quan hệ & ghi chú' },
  { value: 'status', label: 'Độ tin cậy tư liệu (status)', group: 'Tư liệu, quan hệ & ghi chú' },
  { value: 'links', label: 'Quan hệ phụ (links[] · dùng cho ASSO)', group: 'Tư liệu, quan hệ & ghi chú', isMulti: true }
];

const TARGET_META_MAP = new Map<AppTargetField, TargetFieldMeta>(
  APP_TARGET_FIELDS.map((item) => [item.value, item])
);

const GEDCOM_TAG_LABELS: Record<string, { label: string; hint: string; kind?: GedcomFieldKind }> = {
  NAME: { label: 'Họ tên chính', hint: 'Tên cá nhân chuẩn GEDCOM (có thể chứa /Họ/)', kind: 'name' },
  'NAME.GIVN': { label: 'Tên gọi (Given name)', hint: 'Phần tên tách riêng trong NAME', kind: 'name' },
  'NAME.SURN': { label: 'Họ (Surname)', hint: 'Phần họ tách riêng trong NAME', kind: 'name' },
  'NAME.NICK': { label: 'Biệt danh / Thế danh / Tự hiệu', hint: 'Truyền thừa xuất Thế danh vào 2 NICK', kind: 'name' },
  'NAME.NPFX': { label: 'Tiền tố xưng hô / Pháp phẩm', hint: 'Ví dụ: HT., TT., ĐĐ., Thầy…', kind: 'text' },
  'NAME.NSFX': { label: 'Hậu tố tên', hint: 'Ví dụ: Jr., Đời 42…', kind: 'text' },
  'NAME.SPFX': { label: 'Tiền tố họ', hint: 'Tiền tố trước họ', kind: 'text' },
  'NAME.ROMN': { label: 'Phiên âm Latinh', hint: 'Tên phiên âm chữ Quốc ngữ / Latinh', kind: 'name' },
  'NAME.FONE': { label: 'Phiên âm ngữ âm', hint: 'Biến thể phiên âm của tên', kind: 'name' },
  SEX: { label: 'Giới tính', hint: 'M (Nam/Tăng), F (Nữ/Ni), X/U (Chưa rõ)', kind: 'sex' },
  'BIRT.DATE': { label: 'Ngày / năm sinh', hint: 'Tự nhận diện Dương lịch & Âm lịch', kind: 'date' },
  'BIRT.PLAC': { label: 'Nơi sinh / nguyên quán', hint: 'Thường ánh xạ sang Quê quán', kind: 'place' },
  'BIRT.NOTE': { label: 'Ghi chú ngày sinh', hint: 'Chi tiết bổ sung cho sự kiện sinh', kind: 'text' },
  'DEAT.DATE': { label: 'Ngày / năm viên tịch (mất)', hint: 'Tự nhận diện Dương lịch & Âm lịch', kind: 'date' },
  'DEAT.PLAC': { label: 'Nơi viên tịch (mất)', hint: 'Chùa hoặc địa điểm viên tịch', kind: 'place' },
  'DEAT.CAUS': { label: 'Nguyên nhân mất / viên tịch', hint: 'Thẻ CAUS trong DEAT', kind: 'text' },
  'DEAT.NOTE': { label: 'Ghi chú viên tịch', hint: 'Chi tiết bổ sung khi viên tịch', kind: 'text' },
  'BURI.DATE': { label: 'Ngày nhập tháp / an táng', hint: 'Thẻ BURI.DATE', kind: 'date' },
  'BURI.PLAC': { label: 'Bảo tháp / nơi an táng', hint: 'Thẻ BURI.PLAC', kind: 'place' },
  'CREM.DATE': { label: 'Ngày trà tỳ / hỏa táng', hint: 'Thẻ CREM.DATE', kind: 'date' },
  'CREM.PLAC': { label: 'Nơi trà tỳ / hỏa táng', hint: 'Thẻ CREM.PLAC', kind: 'place' },
  'CHR.DATE': { label: 'Ngày lễ rửa tội / quy y', hint: 'Thẻ CHR.DATE', kind: 'date' },
  'CHR.PLAC': { label: 'Nơi làm lễ CHR', hint: 'Thẻ CHR.PLAC', kind: 'place' },
  'BAPM.DATE': { label: 'Ngày lễ quy y / nhập đạo', hint: 'Thẻ BAPM.DATE', kind: 'date' },
  'BAPM.PLAC': { label: 'Nơi làm lễ BAPM', hint: 'Thẻ BAPM.PLAC', kind: 'place' },
  TITL: { label: 'Danh hiệu / Chức vị', hint: 'Giáo phẩm, chức vụ hoặc tôn hiệu', kind: 'text' },
  OCCU: { label: 'Nghề nghiệp / Vai trò', hint: 'Vai trò, công tác, chức sự', kind: 'text' },
  EDUC: { label: 'Học vấn / Học vị', hint: 'Trình độ Phật học hoặc thế học', kind: 'text' },
  RELI: { label: 'Tôn giáo / Tông phái', hint: 'Pháp phái, tông phong, hệ phái', kind: 'text' },
  NATI: { label: 'Quốc tịch / Quốc gia', hint: 'Quốc gia gốc', kind: 'place' },
  CAST: { label: 'Phẩm trật / Giai tầng', hint: 'Thẻ CAST chuẩn GEDCOM', kind: 'text' },
  DSCR: { label: 'Đặc điểm nhận dạng / mô tả', hint: 'Thẻ DSCR', kind: 'text' },
  'RESI.PLAC': { label: 'Nơi cư trú / Trú xứ', hint: 'Giữ kèm thời gian DATE khi đưa vào Lịch sử trụ xứ', kind: 'place' },
  'RESI.ADDR': { label: 'Địa chỉ cư trú', hint: 'Địa chỉ chi tiết trong RESI', kind: 'place' },
  'RESI.NOTE': { label: 'Ghi chú cư trú', hint: 'Ghi chú gắn với RESI', kind: 'text' },
  'RESI.DATE': { label: 'Thời gian cư trú', hint: 'Tự đính kèm khi RESI.PLAC → templeStays', kind: 'date' },
  ADDR: { label: 'Địa chỉ liên hệ', hint: 'Thẻ ADDR trực tiếp', kind: 'place' },
  EMAIL: { label: 'Email', hint: 'Địa chỉ thư điện tử', kind: 'text' },
  PHON: { label: 'Số điện thoại', hint: 'Liên hệ điện thoại', kind: 'text' },
  WWW: { label: 'Trang web / Liên kết', hint: 'URL tham khảo', kind: 'text' },
  REFN: { label: 'Mã tham chiếu (REFN)', hint: 'Mã hồ sơ từ hệ thống cũ', kind: 'text' },
  IDNO: { label: 'Số định danh (IDNO)', hint: 'Mã số cá nhân', kind: 'text' },
  UID: { label: 'Mã định danh toàn cầu (UID)', hint: 'Chuẩn GEDCOM 7.0', kind: 'text' },
  _UID: { label: 'Mã định danh (_UID)', hint: 'Thẻ tùy biến của phần mềm gia phả', kind: 'text' },
  NOTE: { label: 'Ghi chú / Tiểu sử', hint: 'Đã tự giải tham chiếu @N...@', kind: 'text' },
  SOUR: { label: 'Nguồn tư liệu trích dẫn', hint: 'Đã tự giải tham chiếu @S...@', kind: 'source' },
  'OBJE.FILE': { label: 'Đường dẫn tệp media', hint: 'Ảnh / tài liệu đính kèm trong GEDCOM', kind: 'media' },
  'OBJE.TITL': { label: 'Tiêu đề media', hint: 'Chú thích tệp media', kind: 'media' },
  ORDN: { label: 'Lễ thọ giới / phong chức (ORDN)', hint: 'Sự kiện thụ phong chuẩn GEDCOM', kind: 'event' },
  ORDI: { label: 'Lễ nghi / thọ giới (ORDI)', hint: 'Sự kiện lễ nghi', kind: 'event' },
  GRAD: { label: 'Tốt nghiệp (GRAD)', hint: 'Bằng cấp / năm tốt nghiệp', kind: 'event' },
  RETI: { label: 'Hưu trí / thoái vị (RETI)', hint: 'Sự kiện thoái viện / nghỉ hưu', kind: 'event' },
  EMIG: { label: 'Di cư / xuất dương (EMIG)', hint: 'Rời nơi cũ đi hành đạo / định cư', kind: 'event' },
  IMMI: { label: 'Nhập cư / định cư (IMMI)', hint: 'Đến quốc gia mới', kind: 'event' },
  CENS: { label: 'Kiểm tra / thống kê (CENS)', hint: 'Ghi nhận dân số / tăng sự', kind: 'event' },
  EVEN: { label: 'Sự kiện (EVEN)', hint: 'Sự kiện chung kèm ngày & địa điểm', kind: 'event' },
  FACT: { label: 'Dữ kiện / Hành trạng (FACT)', hint: 'Dữ kiện cá nhân chuẩn GEDCOM', kind: 'event' },
  ASSO: { label: 'Quan hệ liên kết (ASSO)', hint: 'Liên kết tới cá nhân khác trong tệp', kind: 'assoc' },
  _TTHAO: { label: 'Pháp Tự – Pháp Hiệu (Truyền thừa)', hint: 'Thẻ xuất từ Truyền thừa tông môn', kind: 'name' },
  _TTSECT: { label: 'Tông phái (Truyền thừa)', hint: 'Thẻ xuất từ Truyền thừa tông môn', kind: 'text' },
  _TTGEN: { label: 'Đời thứ (Truyền thừa)', hint: 'Thẻ xuất từ Truyền thừa tông môn', kind: 'number' },
  _TTLINE: { label: 'Tên dòng gốc (Truyền thừa)', hint: 'Tự dùng gợi ý tên dòng truyền thừa', kind: 'text' },
  _DHARMA: { label: 'Pháp danh (_DHARMA)', hint: 'Thẻ tùy biến tên xuất gia', kind: 'name' },
  _SECULAR: { label: 'Thế danh (_SECULAR)', hint: 'Thẻ tùy biến họ tên đời thường', kind: 'name' },
  _HAO: { label: 'Pháp hiệu (_HAO)', hint: 'Thẻ tùy biến tự / hiệu', kind: 'name' },
  _RANK: { label: 'Giới phẩm (_RANK)', hint: 'Thẻ tùy biến giới phẩm', kind: 'text' },
  _DEGREE: { label: 'Học vị (_DEGREE)', hint: 'Thẻ tùy biến học vị', kind: 'text' },
  _SECT: { label: 'Tông phái (_SECT)', hint: 'Thẻ tùy biến tông phái', kind: 'text' },
  _GEN: { label: 'Đời thứ (_GEN)', hint: 'Thẻ tùy biến số đời', kind: 'number' },
  _CONTRIB: { label: 'Cống hiến (_CONTRIB)', hint: 'Thẻ tùy biến hành trạng / cống hiến', kind: 'text' },
  _HOMETOWN: { label: 'Quê quán (_HOMETOWN)', hint: 'Thẻ tùy biến quê quán', kind: 'place' },
  _TEMPLE: { label: 'Chùa / Trú xứ (_TEMPLE)', hint: 'Thẻ tùy biến tự viện', kind: 'place' }
};

const GEDCOM_MONTHS: Record<string, string> = {
  JAN: '01',
  FEB: '02',
  MAR: '03',
  APR: '04',
  MAY: '05',
  JUN: '06',
  JUL: '07',
  AUG: '08',
  SEP: '09',
  OCT: '10',
  NOV: '11',
  DEC: '12'
};

const SKIP_INDI_TOP_TAGS = new Set(['FAMC', 'FAMS', 'CHAN', 'CREA', 'RIN', 'SUBM', 'ANCI', 'DESI', 'RFN', 'AFN', 'EXID']);
const EVENT_GROUP_TAGS = new Set(['EVEN', 'FACT', 'ORDN', 'ORDI', 'GRAD', 'RETI', 'EMIG', 'IMMI', 'CENS', 'CONF', 'BLES', 'NATU', 'PROB', 'WILL']);
const VITAL_DATE_PLAC_TAGS = new Set(['BIRT', 'DEAT', 'BURI', 'CREM', 'CHR', 'BAPM', 'ADOP']);

export function escHtml(s: unknown): string {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function isGedcomText(text: unknown): boolean {
  const s = String(text ?? '').replace(/^\ufeff/, '').trim();
  if (!s) return false;
  return (
    /^0\s+HEAD\b/m.test(s) &&
    (/\bINDI\b/m.test(s) || /\b1\s+GEDC\b/m.test(s) || /\b0\s+TRLR\b/m.test(s))
  );
}

function unescapeGedcomValue(val: string, isV7: boolean): string {
  if (!isV7) return val;
  // GEDCOM 7.0 escapes literal leading '@' as '@@'
  return val.startsWith('@@') ? val.slice(1) : val;
}

function getChildValue(node: GedcomNode | undefined, tag: string): string {
  if (!node) return '';
  const hit = node.children.find((c) => c.tag === tag);
  return hit ? hit.value.trim() : '';
}

function getChildrenByTag(node: GedcomNode | undefined, tag: string): GedcomNode[] {
  if (!node) return [];
  return node.children.filter((c) => c.tag === tag);
}

function isXrefPointer(v: string): boolean {
  const t = v.trim();
  return t.length >= 3 && t.startsWith('@') && t.endsWith('@') && !t.startsWith('@#') && !/\s/.test(t);
}

function normalizeSearchKey(s: string): string {
  return String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function parseGedcomDocument(text: string): GedcomDocument {
  const cleaned = String(text ?? '').replace(/^\ufeff/, '');
  const lines = cleaned.replace(/\r\n?/g, '\n').split('\n');
  const roots: GedcomNode[] = [];
  const stack: GedcomNode[] = [];
  let skippedLines = 0;

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    if (!raw || !raw.trim()) continue;
    const m = raw.match(/^\s*(\d+)\s+(?:(@[^@\s]+@)\s+)?([A-Za-z0-9_]+)(?: (.*))?$/);
    if (!m) {
      skippedLines++;
      continue;
    }
    const level = Number(m[1]);
    const xref = m[2] || '';
    const tag = m[3].toUpperCase();
    const rawVal = m[4] !== undefined ? m[4] : '';

    if ((tag === 'CONT' || tag === 'CONC') && stack.length > 0) {
      // Attach directly to parent at level - 1 (or top of stack)
      while (stack.length > 0 && stack[stack.length - 1].level >= level) {
        stack.pop();
      }
      const parent = stack[stack.length - 1];
      if (parent) {
        parent.value += (tag === 'CONT' ? '\n' : '') + rawVal;
        continue;
      }
    }

    const node: GedcomNode = {
      level,
      xref,
      tag,
      value: rawVal,
      lineNo: i + 1,
      children: []
    };

    if (level === 0) {
      roots.push(node);
      stack.length = 0;
      stack.push(node);
    } else {
      while (stack.length > 0 && stack[stack.length - 1].level >= level) {
        stack.pop();
      }
      if (stack.length > 0) {
        stack[stack.length - 1].children.push(node);
        stack.push(node);
      } else {
        roots.push(node);
        stack.push(node);
      }
    }
  }

  const headNode = roots.find((r) => r.tag === 'HEAD');
  const gedcNode = headNode?.children.find((c) => c.tag === 'GEDC');
  const sourNode = headNode?.children.find((c) => c.tag === 'SOUR');
  const version = getChildValue(gedcNode, 'VERS') || '';
  const isV7 = /^7(\.|$)/.test(version);

  if (isV7) {
    const walk = (n: GedcomNode) => {
      n.value = unescapeGedcomValue(n.value, true);
      n.children.forEach(walk);
    };
    roots.forEach(walk);
  }

  const charset = getChildValue(headNode, 'CHAR') || (isV7 ? 'UTF-8' : '');
  const warnings: string[] = [];
  let encodingWarning = '';
  if (charset && !/^(UTF-?8|UNICODE|ASCII)$/i.test(charset)) {
    encodingWarning = `Tệp khai báo bảng mã ${charset}. Nếu thấy lỗi dấu tiếng Việt, hãy chuyển tệp sang UTF-8 trước khi nhập.`;
    warnings.push(encodingWarning);
  } else if (cleaned.includes('\uFFFD')) {
    encodingWarning = 'Phát hiện ký tự lỗi mã hóa (). Hãy lưu lại tệp .ged với chuẩn UTF-8 để giữ nguyên dấu tiếng Việt.';
    warnings.push(encodingWarning);
  }

  const individuals = new Map<string, GedcomNode>();
  const families = new Map<string, GedcomFamilyRecord>();
  const notes = new Map<string, string>();
  const sources = new Map<string, GedcomSourceRecord>();
  const media = new Map<string, GedcomMediaRecord>();
  const submitters = new Map<string, string>();

  let autoIndiIdx = 1;
  let autoFamIdx = 1;

  for (const r of roots) {
    if (r.tag === 'INDI') {
      const xref = r.xref || `@I_AUTO_${autoIndiIdx++}@`;
      individuals.set(xref, r);
    } else if (r.tag === 'FAM') {
      const xref = r.xref || `@F_AUTO_${autoFamIdx++}@`;
      const marr = r.children.find((c) => c.tag === 'MARR');
      families.set(xref, {
        xref,
        husb: getChildValue(r, 'HUSB'),
        wife: getChildValue(r, 'WIFE'),
        chil: getChildrenByTag(r, 'CHIL').map((c) => c.value.trim()).filter(Boolean),
        marrDate: getChildValue(marr, 'DATE'),
        marrPlac: getChildValue(marr, 'PLAC'),
        notes: getChildrenByTag(r, 'NOTE').map((c) => c.value.trim()).filter(Boolean)
      });
    } else if (r.tag === 'NOTE' && r.xref) {
      notes.set(r.xref, r.value.trim());
    } else if (r.tag === 'SOUR' && r.xref) {
      sources.set(r.xref, {
        xref: r.xref,
        title: getChildValue(r, 'TITL') || r.value.trim(),
        abbr: getChildValue(r, 'ABBR'),
        author: getChildValue(r, 'AUTH'),
        publisher: getChildValue(r, 'PUBL'),
        text: getChildValue(r, 'TEXT'),
        note: getChildValue(r, 'NOTE'),
        url: getChildValue(r, 'WWW')
      });
    } else if (r.tag === 'OBJE' && r.xref) {
      const fileNode = r.children.find((c) => c.tag === 'FILE');
      media.set(r.xref, {
        xref: r.xref,
        file: fileNode ? fileNode.value.trim() : '',
        title: getChildValue(r, 'TITL') || getChildValue(fileNode, 'TITL'),
        form: getChildValue(fileNode, 'FORM') || getChildValue(r, 'FORM')
      });
    } else if (r.tag === 'SUBM' && r.xref) {
      submitters.set(r.xref, getChildValue(r, 'NAME') || r.value.trim());
    }
  }

  const submPtr = getChildValue(headNode, 'SUBM');
  const submitterName = (submPtr && submitters.get(submPtr)) || '';

  const header: GedcomHeaderInfo = {
    version: version || '5.5.1',
    form: getChildValue(gedcNode, 'FORM'),
    charset: charset || 'UTF-8',
    sourceId: sourNode ? sourNode.value.trim() : '',
    sourceName: getChildValue(sourNode, 'NAME'),
    sourceVersion: getChildValue(sourNode, 'VERS'),
    lang: getChildValue(headNode, 'LANG'),
    date: getChildValue(headNode, 'DATE'),
    fileTitle: getChildValue(headNode, 'FILE'),
    submitterName,
    encodingWarning
  };

  if (!individuals.size) {
    throw new Error('Tệp GEDCOM không có bản ghi cá nhân (@I...@ INDI) nào.');
  }

  return {
    header,
    individuals,
    families,
    notes,
    sources,
    media,
    submitters,
    totalLines: lines.length,
    skippedLines,
    warnings
  };
}

function resolveNoteText(node: GedcomNode, doc: GedcomDocument): string {
  const raw = node.value.trim();
  if (isXrefPointer(raw) && doc.notes.has(raw)) {
    return doc.notes.get(raw) || '';
  }
  return raw;
}

function resolveSourceText(node: GedcomNode, doc: GedcomDocument): { text: string; sourceRef?: string } {
  const raw = node.value.trim();
  const page = getChildValue(node, 'PAGE');
  const dataNode = node.children.find((c) => c.tag === 'DATA');
  const dataText = getChildValue(dataNode, 'TEXT');
  if (isXrefPointer(raw) && doc.sources.has(raw)) {
    const rec = doc.sources.get(raw)!;
    const base = [rec.title || rec.abbr || raw, rec.author].filter(Boolean).join(' — ');
    const extras = [page ? `vị trí: ${page}` : '', dataText].filter(Boolean).join(' · ');
    return {
      text: [base, extras ? `(${extras})` : ''].filter(Boolean).join(' '),
      sourceRef: raw
    };
  }
  const combined = [raw, page ? `(${page})` : '', dataText].filter(Boolean).join(' ');
  return { text: combined };
}

function formatIndiRawName(node: GedcomNode | undefined): string {
  if (!node) return '';
  const nm = node.children.find((c) => c.tag === 'NAME');
  if (!nm) return '';
  return nm.value.replace(/\//g, ' ').replace(/\s+/g, ' ').trim();
}

function truncateSample(s: string, max = 64): string {
  const oneLine = String(s || '').replace(/\s+/g, ' ').trim();
  if (oneLine.length <= max) return oneLine;
  return oneLine.slice(0, max - 1).trimEnd() + '…';
}

function describeFieldKey(key: string): {
  tag: string;
  subTag: string;
  qualifier: string;
  label: string;
  hint: string;
  isCustom: boolean;
  kind: GedcomFieldKind;
} {
  const qMatch = key.match(/^([A-Z0-9_]+)\[(.+)\](?:\.([A-Z0-9_]+))?$/);
  const dotMatch = !qMatch ? key.match(/^([A-Z0-9_]+)\.([A-Z0-9_]+)$/) : null;
  const tag = qMatch ? qMatch[1] : dotMatch ? dotMatch[1] : key;
  const qualifier = qMatch ? qMatch[2] : '';
  const subTag = qMatch ? qMatch[3] || '' : dotMatch ? dotMatch[2] : '';
  const isCustom = tag.startsWith('_') || subTag.startsWith('_');

  const direct = GEDCOM_TAG_LABELS[key];
  if (direct) {
    return {
      tag,
      subTag,
      qualifier,
      label: direct.label,
      hint: direct.hint,
      isCustom,
      kind: direct.kind || 'text'
    };
  }

  if (tag === 'NAME' && qualifier) {
    const qLow = qualifier.toLowerCase();
    const mapLabel: Record<string, string> = {
      birth: 'Tên khai sinh (NAME[birth])',
      aka: 'Tên khác / Biệt hiệu (NAME[aka])',
      religious: 'Pháp danh / Tên tôn giáo (NAME[religious])',
      maiden: 'Tên trước kết hôn (NAME[maiden])',
      married: 'Tên sau kết hôn (NAME[married])',
      immigrant: 'Tên nhập cư (NAME[immigrant])',
      professional: 'Danh xưng hành đạo (NAME[professional])'
    };
    return {
      tag,
      subTag,
      qualifier,
      label: mapLabel[qLow] || `Tên phụ: ${qualifier}`,
      hint: `Thẻ NAME có 2 TYPE ${qualifier}`,
      isCustom,
      kind: 'name'
    };
  }

  if (EVENT_GROUP_TAGS.has(tag) && qualifier) {
    return {
      tag,
      subTag,
      qualifier,
      label: `Sự kiện: ${qualifier}`,
      hint: `Thẻ ${tag} (TYPE ${qualifier}) · giữ ngày, địa điểm & ghi chú`,
      isCustom,
      kind: 'event'
    };
  }

  if (tag === 'ASSO' && qualifier) {
    return {
      tag,
      subTag,
      qualifier,
      label: `Liên kết: ${qualifier}`,
      hint: `Quan hệ ASSO (RELA ${qualifier}) tới cá nhân khác`,
      isCustom,
      kind: 'assoc'
    };
  }

  if (isCustom) {
    return {
      tag,
      subTag,
      qualifier,
      label: `Thẻ tùy biến ${key}`,
      hint: 'Thẻ mở rộng riêng trong tệp GEDCOM',
      isCustom: true,
      kind: subTag === 'DATE' ? 'date' : subTag === 'PLAC' ? 'place' : 'text'
    };
  }

  return {
    tag,
    subTag,
    qualifier,
    label: subTag ? `Thẻ ${tag} › ${subTag}` : `Thẻ ${tag}`,
    hint: 'Thẻ GEDCOM phát hiện trong tệp',
    isCustom: false,
    kind: subTag === 'DATE' ? 'date' : subTag === 'PLAC' ? 'place' : 'text'
  };
}

export function inspectGedcomIndividuals(
  textOrDoc: string | GedcomDocument,
  filename = ''
): GedcomInspection {
  const doc = typeof textOrDoc === 'string' ? parseGedcomDocument(textOrDoc) : textOrDoc;
  const entriesByIndi = new Map<string, Map<string, GedcomExtractedEntry[]>>();

  interface FieldAcc {
    recordSet: Set<string>;
    totalOccurrences: number;
    maxPerRecord: number;
    samples: string[];
    sampleSet: Set<string>;
    firstOrder: number;
  }
  const accMap = new Map<string, FieldAcc>();
  let orderCounter = 0;

  const pushEntry = (
    indiMap: Map<string, GedcomExtractedEntry[]>,
    xref: string,
    key: string,
    entry: GedcomExtractedEntry
  ) => {
    const cleanText = String(entry.text || '').trim();
    if (!cleanText && !entry.date && !entry.place && !entry.targetXref) return;
    let arr = indiMap.get(key);
    if (!arr) {
      arr = [];
      indiMap.set(key, arr);
    }
    arr.push({ ...entry, text: cleanText });

    let acc = accMap.get(key);
    if (!acc) {
      acc = {
        recordSet: new Set(),
        totalOccurrences: 0,
        maxPerRecord: 0,
        samples: [],
        sampleSet: new Set(),
        firstOrder: orderCounter++
      };
      accMap.set(key, acc);
    }
    acc.recordSet.add(xref);
    acc.totalOccurrences += 1;
    if (arr.length > acc.maxPerRecord) acc.maxPerRecord = arr.length;
    const sampleStr = truncateSample(cleanText || [entry.date, entry.place].filter(Boolean).join(' · '));
    if (sampleStr && acc.samples.length < 4 && !acc.sampleSet.has(sampleStr)) {
      acc.sampleSet.add(sampleStr);
      acc.samples.push(sampleStr);
    }
  };

  let firstTTLine = '';

  for (const [xref, indi] of doc.individuals.entries()) {
    const indiMap = new Map<string, GedcomExtractedEntry[]>();
    entriesByIndi.set(xref, indiMap);

    for (const child of indi.children) {
      const tag = child.tag;
      if (SKIP_INDI_TOP_TAGS.has(tag)) continue;

      if (tag === 'NAME') {
        const nameType = getChildValue(child, 'TYPE');
        const nameKey = nameType ? `NAME[${nameType}]` : 'NAME';
        if (child.value.trim()) {
          pushEntry(indiMap, xref, nameKey, {
            text: child.value.trim(),
            rawValue: child.value.trim(),
            type: nameType
          });
        }
        for (const sub of child.children) {
          if (sub.tag === 'TYPE' || sub.tag === 'SOUR' || sub.tag === 'NOTE') {
            if (sub.tag === 'NOTE') {
              const nt = resolveNoteText(sub, doc);
              if (nt) pushEntry(indiMap, xref, 'NAME.NOTE', { text: nt });
            }
            continue;
          }
          if (sub.value.trim()) {
            pushEntry(indiMap, xref, `NAME.${sub.tag}`, { text: sub.value.trim() });
          }
        }
        continue;
      }

      if (tag === 'NOTE') {
        const nt = resolveNoteText(child, doc);
        if (nt) pushEntry(indiMap, xref, 'NOTE', { text: nt });
        continue;
      }

      if (tag === 'SOUR') {
        const resolved = resolveSourceText(child, doc);
        if (resolved.text) {
          pushEntry(indiMap, xref, 'SOUR', { text: resolved.text, sourceRef: resolved.sourceRef });
        }
        continue;
      }

      if (tag === 'OBJE') {
        const raw = child.value.trim();
        if (isXrefPointer(raw) && doc.media.has(raw)) {
          const m = doc.media.get(raw)!;
          if (m.file) pushEntry(indiMap, xref, 'OBJE.FILE', { text: m.file });
          if (m.title) pushEntry(indiMap, xref, 'OBJE.TITL', { text: m.title });
        } else {
          const fileNode = child.children.find((c) => c.tag === 'FILE');
          const fileVal = fileNode ? fileNode.value.trim() : '';
          const titlVal = getChildValue(child, 'TITL') || getChildValue(fileNode, 'TITL');
          if (fileVal) pushEntry(indiMap, xref, 'OBJE.FILE', { text: fileVal });
          if (titlVal) pushEntry(indiMap, xref, 'OBJE.TITL', { text: titlVal });
        }
        continue;
      }

      if (tag === 'ASSO') {
        const targetPtr = child.value.trim();
        const rela = getChildValue(child, 'RELA');
        const targetNode = isXrefPointer(targetPtr) ? doc.individuals.get(targetPtr) : undefined;
        const targetLabel = targetNode ? formatIndiRawName(targetNode) || targetPtr : targetPtr;
        const key = rela ? `ASSO[${rela}]` : 'ASSO';
        if (targetLabel) {
          pushEntry(indiMap, xref, key, {
            text: rela ? `${rela}: ${targetLabel}` : targetLabel,
            targetXref: isXrefPointer(targetPtr) ? targetPtr : undefined,
            relation: rela || 'Liên kết'
          });
        }
        continue;
      }

      if (tag === 'RESI') {
        const plac = getChildValue(child, 'PLAC');
        const date = getChildValue(child, 'DATE');
        const addr = getChildValue(child, 'ADDR');
        const noteNodes = getChildrenByTag(child, 'NOTE').map((n) => resolveNoteText(n, doc)).filter(Boolean);
        const note = noteNodes.join('; ');
        const directVal = child.value.trim();
        const mainPlace = plac || (directVal && directVal.toUpperCase() !== 'Y' ? directVal : '') || addr;
        if (mainPlace) {
          const targetKey = plac || directVal ? 'RESI.PLAC' : 'RESI.ADDR';
          pushEntry(indiMap, xref, targetKey, {
            text: mainPlace,
            place: mainPlace,
            date,
            note
          });
        }
        if (addr && plac) {
          pushEntry(indiMap, xref, 'RESI.ADDR', { text: addr, date, place: addr });
        }
        if (date && !mainPlace) {
          pushEntry(indiMap, xref, 'RESI.DATE', { text: date, date });
        }
        if (note) {
          pushEntry(indiMap, xref, 'RESI.NOTE', { text: note });
        }
        continue;
      }

      if (VITAL_DATE_PLAC_TAGS.has(tag)) {
        let hadSub = false;
        for (const sub of child.children) {
          if (sub.tag === 'SOUR') {
            const rs = resolveSourceText(sub, doc);
            if (rs.text) pushEntry(indiMap, xref, `${tag}.SOUR`, { text: rs.text, sourceRef: rs.sourceRef });
            hadSub = true;
            continue;
          }
          if (sub.tag === 'NOTE') {
            const nt = resolveNoteText(sub, doc);
            if (nt) pushEntry(indiMap, xref, `${tag}.NOTE`, { text: nt });
            hadSub = true;
            continue;
          }
          const sv = sub.value.trim();
          if (sv) {
            pushEntry(indiMap, xref, `${tag}.${sub.tag}`, {
              text: sv,
              date: sub.tag === 'DATE' ? sv : undefined,
              place: sub.tag === 'PLAC' ? sv : undefined
            });
            hadSub = true;
          }
        }
        const v = child.value.trim();
        if (!hadSub && v && v.toUpperCase() !== 'Y') {
          pushEntry(indiMap, xref, tag, { text: v });
        }
        continue;
      }

      if (EVENT_GROUP_TAGS.has(tag)) {
        const evType = getChildValue(child, 'TYPE');
        const date = getChildValue(child, 'DATE');
        const plac = getChildValue(child, 'PLAC');
        const note = getChildrenByTag(child, 'NOTE').map((n) => resolveNoteText(n, doc)).filter(Boolean).join('; ');
        const direct = child.value.trim();
        const cleanDirect = direct.toUpperCase() === 'Y' ? '' : direct;
        const summary = [cleanDirect, date, plac, note].filter(Boolean).join(' · ');
        const key = evType ? `${tag}[${evType}]` : tag;
        if (summary || evType) {
          pushEntry(indiMap, xref, key, {
            text: summary || evType,
            rawValue: cleanDirect,
            type: evType || defaultEventLabelForTag(tag),
            date,
            place: plac,
            note
          });
        }
        continue;
      }

      // Generic attribute tags (SEX, TITL, OCCU, EDUC, RELI, NATI, _TTHAO, custom tags...)
      const val = child.value.trim();
      if (tag === '_TTLINE' && val && !firstTTLine) firstTTLine = val;
      const subDate = getChildValue(child, 'DATE');
      const subPlac = getChildValue(child, 'PLAC');
      const subType = getChildValue(child, 'TYPE');
      if (val) {
        pushEntry(indiMap, xref, tag, {
          text: val,
          date: subDate || undefined,
          place: subPlac || undefined,
          type: subType || undefined
        });
      }
      for (const sub of child.children) {
        if (sub.tag === 'SOUR') continue;
        if (sub.tag === 'NOTE') {
          const nt = resolveNoteText(sub, doc);
          if (nt) pushEntry(indiMap, xref, `${tag}.NOTE`, { text: nt });
          continue;
        }
        if ((sub.tag === 'DATE' || sub.tag === 'PLAC') && val) {
          // Expose only if non-empty and meaningful as separate optional mapping
          const sv = sub.value.trim();
          if (sv && !['SEX', '_TTHAO', '_TTSECT', '_TTGEN', '_TTLINE'].includes(tag)) {
            pushEntry(indiMap, xref, `${tag}.${sub.tag}`, {
              text: sv,
              date: sub.tag === 'DATE' ? sv : undefined,
              place: sub.tag === 'PLAC' ? sv : undefined
            });
          }
          continue;
        }
        const sv = sub.value.trim();
        if (sv && !val) {
          pushEntry(indiMap, xref, `${tag}.${sub.tag}`, { text: sv });
        }
      }
    }
  }

  const priorityOrder = [
    'NAME',
    'NAME[religious]',
    'NAME[birth]',
    'NAME[aka]',
    'NAME.NICK',
    '_TTHAO',
    '_HAO',
    '_DHARMA',
    '_SECULAR',
    'NAME.NPFX',
    'NAME.SURN',
    'NAME.GIVN',
    'SEX',
    '_TTGEN',
    'TITL',
    '_RANK',
    'EDUC',
    '_DEGREE',
    'OCCU',
    'RELI',
    '_TTSECT',
    'BIRT.DATE',
    'BIRT.PLAC',
    'DEAT.DATE',
    'DEAT.PLAC',
    'BURI.DATE',
    'BURI.PLAC',
    'RESI.PLAC',
    'RESI.ADDR',
    'NATI',
    'SOUR',
    'NOTE'
  ];
  const prioIndex = (k: string) => {
    const i = priorityOrder.indexOf(k);
    if (i >= 0) return i;
    if (k.startsWith('EVEN[') || k.startsWith('ORD')) return 40;
    if (k.startsWith('ASSO')) return 50;
    if (k.startsWith('_')) return 60;
    return 55;
  };

  const fields: GedcomFieldDescriptor[] = [...accMap.entries()]
    .map(([key, acc]) => {
      const meta = describeFieldKey(key);
      return {
        key,
        ...meta,
        recordCount: acc.recordSet.size,
        totalOccurrences: acc.totalOccurrences,
        maxPerRecord: acc.maxPerRecord,
        samples: acc.samples
      };
    })
    .sort((a, b) => {
      const pa = prioIndex(a.key);
      const pb = prioIndex(b.key);
      if (pa !== pb) return pa - pb;
      if (b.recordCount !== a.recordCount) return b.recordCount - a.recordCount;
      return a.key.localeCompare(b.key);
    });

  const isTruyenThuaExport =
    doc.header.sourceId.toUpperCase() === 'TRUYENTHUA' ||
    fields.some((f) => ['_TTHAO', '_TTSECT', '_TTGEN', '_TTLINE'].includes(f.key));

  const cleanFileName = String(filename || '')
    .replace(/\.(ged|gedcom)$/i, '')
    .trim();
  const rawSuggested =
    firstTTLine ||
    (isTruyenThuaExport && doc.header.submitterName ? doc.header.submitterName : '') ||
    (cleanFileName && cleanFileName !== 'gedcom-pasted' ? cleanFileName : '') ||
    doc.header.submitterName ||
    doc.header.fileTitle.replace(/\.(ged|gedcom)$/i, '').trim() ||
    'Dòng nhập từ GEDCOM';

  return {
    doc,
    totalIndividuals: doc.individuals.size,
    totalFamilies: doc.families.size,
    totalSources: doc.sources.size,
    totalNotes: doc.notes.size,
    fields,
    entriesByIndi,
    suggestedLineName: rawSuggested,
    isTruyenThuaExport
  };
}

function defaultEventLabelForTag(tag: string): string {
  const map: Record<string, string> = {
    ORDN: 'Thọ cụ túc',
    ORDI: 'Xuất gia',
    GRAD: 'Tốt nghiệp',
    RETI: 'Thoái viện',
    EMIG: 'Xuất dương / di cư',
    IMMI: 'Định cư',
    CENS: 'Thống kê tăng sự',
    CONF: 'Thọ giới',
    BLES: 'Quy y',
    EVEN: 'Sự kiện',
    FACT: 'Hành trạng'
  };
  return map[tag] || tag;
}

export function buildDefaultOptions(
  inspection: GedcomInspection,
  presetId = 'monastic',
  importTargetMode: ImportTargetMode = 'new_line'
): GedcomImportOptions {
  if (presetId === 'genealogy') {
    return {
      presetId: 'genealogy',
      familyRelationMode: 'both_teacher_and_parents',
      sexMapping: { M: 'Tăng', F: 'Ni', U: '' },
      dateFormat: 'vi_dmy',
      nameFormat: 'surname_first',
      importTargetMode,
      lineName: inspection.suggestedLineName,
      duplicateStrategy: 'update_empty',
      autoAddResiToStays: true,
      autoImportSources: inspection.totalSources > 0,
      keepUnmappedInNotes: false
    };
  }
  return {
    presetId,
    familyRelationMode: 'teacher_auto',
    sexMapping: { M: 'Tăng', F: 'Ni', U: '' },
    dateFormat: 'vi_dmy',
    nameFormat: 'strip_slashes',
    importTargetMode,
    lineName: inspection.suggestedLineName,
    duplicateStrategy: 'update_empty',
    autoAddResiToStays: true,
    autoImportSources: inspection.totalSources > 0,
    keepUnmappedInNotes: false
  };
}

export function buildDefaultMapping(
  inspection: GedcomInspection,
  presetId = 'monastic'
): FieldMappingRule[] {
  const fieldKeys = new Set(inspection.fields.map((f) => f.key));
  const hasDharmaAlt =
    fieldKeys.has('_DHARMA') ||
    fieldKeys.has('NAME[religious]') ||
    fieldKeys.has('NAME[aka]') ||
    fieldKeys.has('NAME.NICK');

  return inspection.fields.map((field): FieldMappingRule => {
    const k = field.key;
    const base: FieldMappingRule = {
      sourceKey: k,
      target: 'ignore',
      mergeMode: 'first',
      transform: 'auto'
    };

    if (presetId === 'minimal') {
      if (k === 'NAME') return { ...base, target: 'name', transform: 'strip_slashes' };
      if (k === 'SEX') return { ...base, target: 'gender' };
      if (k === 'BIRT.DATE') return { ...base, target: 'born', transform: 'gedcom_date_vi' };
      if (k === 'DEAT.DATE') return { ...base, target: 'died', transform: 'gedcom_date_vi' };
      if (k === 'RESI.PLAC') return { ...base, target: 'place' };
      if (k === 'SOUR') return { ...base, target: 'source', mergeMode: 'append_newline' };
      if (k === 'NOTE') return { ...base, target: 'notes', mergeMode: 'append_newline' };
      return base;
    }

    if (presetId === 'dharma_split') {
      if (k === 'NAME') {
        return {
          ...base,
          target: hasDharmaAlt ? 'secular' : 'name',
          transform: 'strip_slashes'
        };
      }
      if (k === '_DHARMA' || k === 'NAME[religious]') {
        return { ...base, target: 'name', mergeMode: 'overwrite', transform: 'strip_slashes' };
      }
      if (k === 'NAME.NICK' || k === 'NAME[aka]') {
        return { ...base, target: 'name', mergeMode: 'first', transform: 'strip_slashes' };
      }
    }

    if (presetId === 'genealogy') {
      if (k === 'NAME') return { ...base, target: 'name', transform: 'surname_first' };
      if (k === 'NAME.NICK' || k === 'NAME[aka]') return { ...base, target: 'hao', mergeMode: 'append_sep' };
      if (k === 'NAME[birth]' || k === 'NAME[maiden]') return { ...base, target: 'secular', mergeMode: 'first' };
      if (k === 'SEX') return { ...base, target: 'gender' };
      if (k === 'BIRT.DATE') return { ...base, target: 'born', transform: 'gedcom_date_vi' };
      if (k === 'BIRT.PLAC') return { ...base, target: 'hometownStays', mergeMode: 'all_items' };
      if (k === 'DEAT.DATE') return { ...base, target: 'died', transform: 'gedcom_date_vi' };
      if (k === 'DEAT.PLAC') return { ...base, target: 'place', mergeMode: 'first' };
      if (k === 'BURI.PLAC' || k === 'BURI.DATE') return { ...base, target: 'notesLabeled', mergeMode: 'append_newline' };
      if (k === 'RESI.PLAC') return { ...base, target: 'templeStays', mergeMode: 'all_items' };
      if (k === 'NATI') return { ...base, target: 'countryName', mergeMode: 'first' };
      if (k === 'TITL' || k === 'OCCU') return { ...base, target: 'role', mergeMode: 'append_sep' };
      if (k === 'EDUC') return { ...base, target: 'degree', transform: 'normalize_degree' };
      if (k === 'RELI') return { ...base, target: 'sect', mergeMode: 'first' };
      if (k === 'SOUR') return { ...base, target: 'source', mergeMode: 'append_newline' };
      if (k === 'NOTE') return { ...base, target: 'notes', mergeMode: 'append_newline' };
      if (k.startsWith('EVEN[') || k === 'EVEN' || k === 'FACT' || k === 'ORDN' || k === 'ORDI') {
        return {
          ...base,
          target: 'monasticEvents',
          mergeMode: 'all_items',
          eventTypeOverride: field.qualifier || undefined
        };
      }
      if (k.startsWith('ASSO')) return { ...base, target: 'links', mergeMode: 'all_items' };
      return base;
    }

    // Default: 'monastic' (Truyền thừa Phật giáo)
    if (k === 'NAME') return { ...base, target: 'name', mergeMode: 'first', transform: 'strip_slashes' };
    if (k === 'NAME[religious]' || k === '_DHARMA') return { ...base, target: 'name', mergeMode: 'overwrite', transform: 'strip_slashes' };
    if (k === 'NAME.NICK' || k === 'NAME[birth]' || k === '_SECULAR') return { ...base, target: 'secular', mergeMode: 'first', transform: 'strip_slashes' };
    if (k === 'NAME[aka]') return { ...base, target: 'hao', mergeMode: 'append_sep', transform: 'strip_slashes' };
    if (k === '_TTHAO' || k === '_HAO') return { ...base, target: 'hao', mergeMode: 'first' };
    if (k === 'NAME.NPFX' || k === '_RANK') return { ...base, target: 'rank', mergeMode: 'first', transform: 'normalize_rank' };
    if (k === 'SEX') return { ...base, target: 'gender' };
    if (k === '_TTGEN' || k === '_GEN') return { ...base, target: 'generation', transform: 'extract_number' };
    if (k === '_TTSECT' || k === '_SECT' || k === 'RELI') return { ...base, target: 'sect', mergeMode: 'first' };
    if (k === 'TITL') return { ...base, target: 'role', mergeMode: 'first' };
    if (k === 'OCCU') return { ...base, target: 'role', mergeMode: 'append_sep' };
    if (k === 'EDUC' || k === '_DEGREE') return { ...base, target: 'degree', mergeMode: 'first', transform: 'normalize_degree' };
    if (k === 'BIRT.DATE') return { ...base, target: 'born', transform: 'gedcom_date_vi' };
    if (k === 'BIRT.PLAC' || k === '_HOMETOWN') return { ...base, target: 'hometownStays', mergeMode: 'all_items' };
    if (k === 'DEAT.DATE') return { ...base, target: 'died', transform: 'gedcom_date_vi' };
    if (k === 'DEAT.PLAC') return { ...base, target: 'place', mergeMode: 'first' };
    if (k === 'RESI.PLAC' || k === '_TEMPLE') {
      // TruyenThua exports primary place in 1st RESI and hometown in 2nd RESI; keep templeStays & place smartly
      return {
        ...base,
        target: field.maxPerRecord > 1 && !inspection.isTruyenThuaExport ? 'templeStays' : 'place',
        mergeMode: field.maxPerRecord > 1 && !inspection.isTruyenThuaExport ? 'all_items' : 'first'
      };
    }
    if (k === 'NATI') return { ...base, target: 'countryName', mergeMode: 'first' };
    if (k === '_CONTRIB') return { ...base, target: 'contrib', mergeMode: 'append_newline' };
    if (k === 'SOUR') return { ...base, target: 'source', mergeMode: 'append_newline' };
    if (k === 'NOTE') return { ...base, target: 'notes', mergeMode: 'append_newline' };
    if (k.startsWith('ASSO')) return { ...base, target: 'links', mergeMode: 'all_items' };
    if (k === 'EVEN[Khai sơn]' || /khai\s*s[ơo]n/i.test(field.qualifier)) {
      return { ...base, target: 'founding', transform: 'gedcom_date_vi' };
    }
    if (
      EVENT_GROUP_TAGS.has(field.tag) &&
      !field.subTag
    ) {
      return {
        ...base,
        target: 'monasticEvents',
        mergeMode: 'all_items',
        eventTypeOverride: field.qualifier || undefined
      };
    }
    if (k === '_TTLINE') return { ...base, target: 'ignore' };

    return base;
  });
}

export function formatGedcomName(raw: string, mode: NameFormatMode = 'strip_slashes'): string {
  const s = String(raw || '').trim();
  if (!s) return '';
  const slashMatch = s.match(/^([^/]*)\/([^/]*)\/(.*)$/);
  if (!slashMatch) {
    return s.replace(/\//g, ' ').replace(/\s+/g, ' ').trim();
  }
  const before = slashMatch[1].trim();
  const surname = slashMatch[2].trim();
  const after = slashMatch[3].trim();
  if (mode === 'surname_first') {
    return [surname, before, after].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
  }
  if (mode === 'given_first') {
    return [before, after, surname].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
  }
  // strip_slashes keeps original order
  return [before, surname, after].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
}

export function formatGedcomDate(raw: string, mode: DateFormatMode = 'vi_dmy'): ParsedDateResult {
  let s = String(raw || '').trim();
  if (!s) return { text: '', calendar: 'unknown', leap: false, certainty: 'unknown', year: null };

  let calendar: 'solar' | 'lunar' | 'unknown' = 'unknown';
  let leap = false;
  let certainty: 'exact' | 'approx' | 'unknown' = 'exact';

  // Detect GEDCOM calendar escapes (@#DCHINESE@, @#DLUNAR@, @#DHEBREW@, @#DJULIAN@, @#DGREGORIAN@)
  const calEsc = s.match(/@#D([A-Z0-9 _-]+)@/i);
  if (calEsc) {
    const calName = calEsc[1].toUpperCase();
    if (/CHINESE|LUNAR|VIET|AM/.test(calName)) calendar = 'lunar';
    else if (/GREGORIAN|JULIAN/.test(calName)) calendar = 'solar';
    s = s.replace(/@#D[A-Z0-9 _-]+@/gi, '').trim();
  }

  if (/\((?:AL|ÂL|AM LICH|ÂM LỊCH)\)|\/(?:AL|ÂL)\b|\b(?:ÂL|âm lịch)\b/i.test(s)) {
    calendar = 'lunar';
    s = s.replace(/\s*\((?:AL|ÂL|âm lịch)\)\s*/gi, ' ').replace(/\/(?:AL|ÂL)\b/gi, '').trim();
  } else if (/\((?:DL|DƯƠNG LỊCH)\)|\/DL\b/i.test(s)) {
    calendar = 'solar';
    s = s.replace(/\s*\((?:DL|dương lịch)\)\s*/gi, ' ').replace(/\/DL\b/gi, '').trim();
  }

  if (/\b(?:nhu[aậà]n|leap)\b/i.test(s)) {
    leap = true;
  }

  const approxMatch = s.match(/^(ABT|CAL|EST|BEF|AFT|INT|FROM|TO)\s+/i);
  if (approxMatch) {
    certainty = 'approx';
    if (mode !== 'raw') {
      const kw = approxMatch[1].toUpperCase();
      s = s.slice(approxMatch[0].length).trim();
      if (kw === 'BEF' || kw === 'AFT') {
        const prefix = kw === 'BEF' ? 'trước ' : 'sau ';
        const inner = formatGedcomDate(s, mode);
        return {
          text: mode === 'year_only' ? (inner.year ? String(inner.year) : inner.text) : prefix + inner.text,
          calendar: calendar !== 'unknown' ? calendar : inner.calendar,
          leap: leap || inner.leap,
          certainty: 'approx',
          year: inner.year
        };
      }
    }
  }

  // Handle BET x AND y
  const betMatch = s.match(/^BET\s+(.+?)\s+AND\s+(.+)$/i);
  if (betMatch && mode !== 'raw') {
    const a = formatGedcomDate(betMatch[1], mode);
    const b = formatGedcomDate(betMatch[2], mode);
    return {
      text: mode === 'year_only' ? (a.year ? String(a.year) : a.text) : `${a.text} – ${b.text}`,
      calendar: calendar !== 'unknown' ? calendar : a.calendar,
      leap: leap || a.leap,
      certainty: 'approx',
      year: a.year,
      end: b.text
    };
  }

  const yearHit = s.match(/(?:^|[^\d])(\d{3,4})(?:$|[^\d])/);
  const year = yearHit ? Number(yearHit[1]) : null;

  if (mode === 'raw') {
    return { text: s, calendar, leap, certainty, year };
  }
  if (mode === 'year_only') {
    return { text: year ? String(year) : s, calendar, leap, certainty, year };
  }

  // Standard GEDCOM: DD MMM YYYY (e.g., 15 FEB 1852)
  const dmy = s.match(/^(\d{1,2})\s+([A-Za-z]{3})\s+(\d{3,4})$/);
  if (dmy) {
    const mm = GEDCOM_MONTHS[dmy[2].toUpperCase()];
    if (mm) {
      const dd = dmy[1].padStart(2, '0');
      return {
        text: `${dd}/${mm}/${dmy[3]}`,
        calendar: calendar === 'unknown' ? 'solar' : calendar,
        leap,
        certainty,
        year: Number(dmy[3])
      };
    }
  }

  // MMM YYYY (e.g., FEB 1852)
  const my = s.match(/^([A-Za-z]{3})\s+(\d{3,4})$/);
  if (my) {
    const mm = GEDCOM_MONTHS[my[1].toUpperCase()];
    if (mm) {
      return {
        text: `${mm}/${my[2]}`,
        calendar: calendar === 'unknown' ? 'solar' : calendar,
        leap,
        certainty,
        year: Number(my[2])
      };
    }
  }

  // ISO YYYY-MM-DD
  const iso = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (iso) {
    return {
      text: `${iso[3].padStart(2, '0')}/${iso[2].padStart(2, '0')}/${iso[1]}`,
      calendar: calendar === 'unknown' ? 'solar' : calendar,
      leap,
      certainty,
      year: Number(iso[1])
    };
  }

  return { text: s, calendar, leap, certainty, year };
}

export function normalizeRankValue(raw: string, gender: GenderOutput = ''): string {
  const s = String(raw || '').trim();
  if (!s) return '';
  const n = normalizeSearchKey(s).replace(/[.]/g, '');
  if (n === 'ht' || n.includes('hoa thuong')) return 'HT';
  if (n === 'tt' || n.includes('thuong toa')) return 'TT';
  if (n === 'dd' || n.includes('dai duc')) return 'ĐĐ';
  if (n === 'nt' || n.includes('ni truong')) return 'NT';
  if (n === 'ns' || n.includes('ni su')) return 'NS';
  if (n === 'sc' || n.includes('su co')) return 'SC';
  if (n === 'txmn' || n.includes('thuc xoa')) return 'TXMN';
  if (n === 'sd' || n === 'sdn' || n.includes('sa di')) return 'SD';
  if (n === 'cm' || n.includes('chung minh')) return gender === 'Ni' ? 'NT' : 'HT';
  return s;
}

export function normalizeDegreeValue(raw: string): string {
  const s = String(raw || '').trim();
  if (!s) return '';
  const n = normalizeSearchKey(s).replace(/[.]/g, '');
  if (n === 'ts' || n.includes('tien si') || n.includes('phd') || n.includes('doctor')) return 'TS';
  if (n === 'ths' || n.includes('thac si') || n.includes('master') || n === 'ma' || n === 'msc') return 'ThS';
  if (n === 'cn' || n.includes('cu nhan') || n.includes('bachelor') || n === 'ba' || n === 'bsc') return 'CN';
  if (n === 'tc' || n.includes('trung cap')) return 'TC';
  return s;
}

function normalizeStatusValue(raw: string): 'ok' | 'legend' | 'unknown' {
  const n = normalizeSearchKey(raw);
  if (!n) return 'unknown';
  if (n === 'ok' || n.includes('xac thuc') || n.includes('verified') || n.includes('chinh xac')) return 'ok';
  if (n === 'legend' || n.includes('truyen thuyet') || n.includes('chua kiem chung')) return 'legend';
  return 'unknown';
}

function normalizeAssocRelation(rela: string): string {
  const n = normalizeSearchKey(rela);
  if (n.includes('y chi')) return 'Y Chỉ Sư';
  if (n.includes('giao tho')) return 'Giáo thọ sư';
  if (n.includes('truyen phap')) return 'Truyền pháp';
  if (n.includes('an kha')) return 'Ấn khả';
  if (n.includes('huynh de') || n.includes('dong su') || n.includes('sibling')) return 'Pháp huynh đệ';
  if (n.includes('khai son')) return 'Khai sơn nhánh';
  return rela.trim() || 'Pháp huynh đệ';
}

function splitDateRange(raw: string, mode: DateFormatMode): {
  from: string;
  to: string;
  calendar: 'solar' | 'lunar' | 'unknown';
  leap: boolean;
  certainty: 'exact' | 'approx' | 'unknown';
} {
  const s = String(raw || '').trim();
  if (!s) return { from: '', to: '', calendar: 'unknown', leap: false, certainty: 'unknown' };
  const fromTo = s.match(/^FROM\s+(.+?)\s+TO\s+(.+)$/i);
  if (fromTo) {
    const a = formatGedcomDate(fromTo[1], mode);
    const b = formatGedcomDate(fromTo[2], mode);
    return {
      from: a.text,
      to: b.text,
      calendar: a.calendar !== 'unknown' ? a.calendar : b.calendar,
      leap: a.leap || b.leap,
      certainty: a.certainty
    };
  }
  const betAnd = s.match(/^BET\s+(.+?)\s+AND\s+(.+)$/i);
  if (betAnd) {
    const a = formatGedcomDate(betAnd[1], mode);
    const b = formatGedcomDate(betAnd[2], mode);
    return {
      from: a.text,
      to: b.text,
      calendar: a.calendar !== 'unknown' ? a.calendar : b.calendar,
      leap: a.leap || b.leap,
      certainty: 'approx'
    };
  }
  const dashParts = s.split(/\s+[-–—]\s+/);
  if (dashParts.length === 2) {
    const hasLunar = /\((?:AL|ÂL)\)|ÂL/i.test(s);
    const a = formatGedcomDate(dashParts[0], mode);
    const b = formatGedcomDate(dashParts[1], mode);
    return {
      from: a.text,
      to: b.text,
      calendar: hasLunar ? 'lunar' : a.calendar !== 'unknown' ? a.calendar : b.calendar,
      leap: a.leap || b.leap,
      certainty: a.certainty
    };
  }
  const single = formatGedcomDate(s, mode);
  return {
    from: single.text,
    to: single.end || '',
    calendar: single.calendar,
    leap: single.leap,
    certainty: single.certainty
  };
}

function applyTextTransform(
  val: string,
  transform: FieldTransform,
  target: AppTargetField,
  options: GedcomImportOptions,
  gender: GenderOutput
): string {
  const t = String(val || '').trim();
  if (!t) return '';
  if (transform === 'none') return t;
  if (transform === 'strip_slashes') return formatGedcomName(t, 'strip_slashes');
  if (transform === 'surname_first') return formatGedcomName(t, 'surname_first');
  if (transform === 'given_first') return formatGedcomName(t, 'given_first');
  if (transform === 'gedcom_date_vi') return formatGedcomDate(t, options.dateFormat).text;
  if (transform === 'year_only') return formatGedcomDate(t, 'year_only').text;
  if (transform === 'normalize_rank') return normalizeRankValue(t, gender);
  if (transform === 'normalize_degree') return normalizeDegreeValue(t);
  if (transform === 'extract_number') {
    const m = t.match(/\d+/);
    return m ? m[0] : '';
  }
  // 'auto'
  if (target === 'name' || target === 'secular' || target === 'hao' || target === 'father.name' || target === 'mother.name') {
    return formatGedcomName(t, options.nameFormat);
  }
  if (target === 'born' || target === 'died' || target === 'founding') {
    return formatGedcomDate(t, options.dateFormat).text;
  }
  if (target === 'rank') return normalizeRankValue(t, gender);
  if (target === 'degree') return normalizeDegreeValue(t);
  if (target === 'generation') {
    const m = t.match(/\d+/);
    return m ? m[0] : '';
  }
  return t;
}

function mergeScalar(current: string, incoming: string, mode: FieldMergeMode): string {
  const inc = String(incoming || '').trim();
  if (!inc) return current;
  const cur = String(current || '').trim();
  if (!cur) return inc;
  if (mode === 'first') return cur;
  if (mode === 'overwrite') return inc;
  if (cur === inc) return cur;
  if (mode === 'append_newline') return cur + '\n' + inc;
  return cur + ' · ' + inc;
}

function makeUniqueLineName(desired: string, existingLineNames: string[]): string {
  const base = String(desired || '').trim() || 'Dòng nhập từ GEDCOM';
  const taken = new Set(existingLineNames.map((n) => String(n || '').trim()));
  if (!taken.has(base)) return base;
  let suffix = 2;
  while (taken.has(`${base} (${suffix})`)) suffix++;
  return `${base} (${suffix})`;
}

export function extractBirthYear(born: string): number | null {
  const m = String(born || '').match(/(?:^|[^\d])(\d{3,4})(?:$|[^\d])/);
  return m ? Number(m[1]) : null;
}

export function convertGedcomWithMapping(
  inspection: GedcomInspection,
  rules: FieldMappingRule[],
  options: GedcomImportOptions,
  context: {
    existingLineIds?: string[];
    existingLineNames?: string[];
    existingPersonIds?: string[];
    currentLinePeople?: Array<{ id: string; name?: string; born?: string; secular?: string }>;
    targetLineId?: string;
    stamp?: string;
  } = {}
): ConvertedLineageResult {
  const doc = inspection.doc;
  const stamp = context.stamp || Date.now().toString(36);
  const usedLineIds = new Set((context.existingLineIds || []).map(String));
  let lineId = context.targetLineId || 'lg' + stamp;
  if (!context.targetLineId) {
    while (usedLineIds.has(lineId)) lineId += 'x';
  }
  const lineName =
    options.importTargetMode === 'new_line'
      ? makeUniqueLineName(options.lineName || inspection.suggestedLineName, context.existingLineNames || [])
      : String(options.lineName || inspection.suggestedLineName || 'Dòng nhập từ GEDCOM').trim();

  const usedIds = new Set((context.existingPersonIds || []).map(String));
  const idByXref = new Map<string, string>();
  let pIdx = 0;
  for (const xref of doc.individuals.keys()) {
    let pid = `pg${stamp}-${pIdx++}`;
    while (usedIds.has(pid)) pid += 'x';
    usedIds.add(pid);
    idByXref.set(xref, pid);
  }

  const ruleByKey = new Map<string, FieldMappingRule>();
  rules.forEach((r) => ruleByKey.set(r.sourceKey, r));
  const fieldMetaByKey = new Map<string, GedcomFieldDescriptor>();
  inspection.fields.forEach((f) => fieldMetaByKey.set(f.key, f));

  const warnings: string[] = [...doc.warnings];
  const hasNameRule = rules.some((r) => r.target === 'name');
  if (!hasNameRule) {
    warnings.push('Chưa có thẻ nào được ánh xạ sang “Pháp danh / Tên chính (name)”. Hệ thống sẽ tự lấy thẻ NAME gốc làm tên dự phòng.');
  }

  // Import top-level @S...@ sources into lineage sources library if enabled
  const importedSources: ConvertedLineageResult['line']['sources'] = [];
  if (options.autoImportSources && doc.sources.size > 0) {
    let sIdx = 1;
    for (const s of doc.sources.values()) {
      importedSources.push({
        id: `sg${stamp}-${sIdx++}`,
        type: 'other',
        title: s.title || s.abbr || s.xref,
        creator: s.author || '',
        publisher: s.publisher || '',
        issued: '',
        identifier: s.xref,
        url: s.url || '',
        language: doc.header.lang || '',
        reliability: 'unknown',
        note: [s.text, s.note].filter(Boolean).join('\n')
      });
    }
  }

  // Pre-build parent lookup from FAM records
  const famParentsByChild = new Map<string, { husb: string; wife: string; famXref: string }>();
  let orphanFamLinks = 0;
  for (const fam of doc.families.values()) {
    const validHusb = fam.husb && doc.individuals.has(fam.husb) ? fam.husb : '';
    const validWife = fam.wife && doc.individuals.has(fam.wife) ? fam.wife : '';
    if ((fam.husb && !validHusb) || (fam.wife && !validWife)) orphanFamLinks++;
    for (const cx of fam.chil) {
      if (!doc.individuals.has(cx)) {
        orphanFamLinks++;
        continue;
      }
      if (!famParentsByChild.has(cx)) {
        famParentsByChild.set(cx, { husb: validHusb, wife: validWife, famXref: fam.xref });
      }
    }
  }
  if (orphanFamLinks > 0) {
    warnings.push(`Có ${orphanFamLinks} tham chiếu cá nhân trong FAM không tồn tại trong tệp (đã tự bỏ qua).`);
  }

  // Also check 1 FAMC fallback on INDI
  for (const [xref, indi] of doc.individuals.entries()) {
    if (famParentsByChild.has(xref)) continue;
    const famc = getChildValue(indi, 'FAMC');
    if (famc && doc.families.has(famc)) {
      const f = doc.families.get(famc)!;
      famParentsByChild.set(xref, {
        husb: f.husb && doc.individuals.has(f.husb) ? f.husb : '',
        wife: f.wife && doc.individuals.has(f.wife) ? f.wife : '',
        famXref: famc
      });
    }
  }

  // Duplicate matcher index when merging into current lineage
  const existingByName = new Map<string, Array<{ id: string; name: string; bornYear: number | null }>>();
  if (options.importTargetMode === 'merge_current' && Array.isArray(context.currentLinePeople)) {
    for (const ep of context.currentLinePeople) {
      const nk = normalizeSearchKey(ep.name || '');
      if (!nk) continue;
      const arr = existingByName.get(nk) || [];
      arr.push({ id: String(ep.id), name: String(ep.name || ''), bornYear: extractBirthYear(ep.born || '') });
      existingByName.set(nk, arr);
    }
  }

  const peopleByXref = new Map<string, MappedPersonRecord>();
  const records: ConvertedPreviewRow[] = [];
  let missingNameCount = 0;
  let dateLunarCount = 0;
  let linkedTeachers = 0;
  let linkedFathers = 0;
  let linkedMothers = 0;
  let linkedAssoc = 0;
  let totalEvents = 0;
  let totalTempleStays = 0;
  let totalHometownStays = 0;
  let duplicateMatches = 0;

  let order = 0;
  for (const [xref, indiNode] of doc.individuals.entries()) {
    order++;
    const pid = idByXref.get(xref)!;
    const indiEntries = inspection.entriesByIndi.get(xref) || new Map<string, GedcomExtractedEntry[]>();

    // Pass 1: resolve gender first so rank normalization can use it
    let gender: GenderOutput = '';
    for (const rule of rules) {
      if (rule.target !== 'gender') continue;
      const entries = indiEntries.get(rule.sourceKey);
      if (!entries || !entries.length) continue;
      const rawSex = entries[0].text.trim().toUpperCase();
      if (rawSex === 'M' || rawSex === 'MALE' || rawSex === 'NAM' || rawSex === 'TĂNG') {
        gender = options.sexMapping.M;
      } else if (rawSex === 'F' || rawSex === 'FEMALE' || rawSex === 'NỮ' || rawSex === 'NU' || rawSex === 'NI') {
        gender = options.sexMapping.F;
      } else {
        gender = options.sexMapping.U;
      }
      if (gender && rule.mergeMode === 'first') break;
    }

    const person: MappedPersonRecord = {
      id: pid,
      lin: lineId,
      name: '',
      hao: '',
      secular: '',
      gender,
      sect: '',
      role: '',
      born: '',
      died: '',
      founding: '',
      place: '',
      teacher: '',
      links: [],
      status: 'unknown',
      source: '',
      notes: '',
      monasticEvents: [],
      templeStays: [],
      hometownStays: []
    };

    const dateDetails: Record<string, { calendar: string; leap: boolean; certainty: string; end?: string }> = {};
    const fatherObj = { name: '', years: '', hometown: '' };
    const motherObj = { name: '', years: '', hometown: '' };
    const unmappedFields: Array<{ key: string; value: string }> = [];
    const rawFields: Array<{ key: string; label: string; values: string[] }> = [];
    const rowWarnings: string[] = [];

    for (const [k, entries] of indiEntries.entries()) {
      const fMeta = fieldMetaByKey.get(k);
      rawFields.push({
        key: k,
        label: fMeta?.label || k,
        values: entries.map((e) => e.text).filter(Boolean)
      });
    }

    // Apply rules in order
    for (const rule of rules) {
      const entries = indiEntries.get(rule.sourceKey);
      if (!entries || !entries.length) continue;
      const fMeta = fieldMetaByKey.get(rule.sourceKey);

      if (rule.target === 'ignore') {
        if (rule.sourceKey !== '_TTLINE') {
          const joined = entries.map((e) => e.text).filter(Boolean).join('; ');
          if (joined) unmappedFields.push({ key: rule.sourceKey, value: joined });
        }
        continue;
      }

      if (rule.target === 'gender') continue;

      if (rule.target === 'born' || rule.target === 'died' || rule.target === 'founding') {
        const firstEntry = entries[0];
        const dateSrc = firstEntry.date || firstEntry.text;
        const dMode: DateFormatMode =
          rule.transform === 'year_only'
            ? 'year_only'
            : rule.transform === 'none'
              ? 'raw'
              : options.dateFormat;
        const parsed = formatGedcomDate(dateSrc, dMode);
        if (!parsed.text) continue;
        if (!person[rule.target] || rule.mergeMode === 'overwrite') {
          person[rule.target] = parsed.text;
          if (parsed.calendar === 'lunar' || parsed.leap || parsed.certainty === 'approx' || parsed.end) {
            dateDetails[rule.target] = {
              calendar: parsed.calendar,
              leap: parsed.leap,
              certainty: parsed.certainty,
              ...(parsed.end ? { end: parsed.end } : {})
            };
          }
          if (parsed.calendar === 'lunar') dateLunarCount++;
        }
        continue;
      }

      if (rule.target === 'monasticEvents' || rule.target.startsWith('monasticEvent:')) {
        const fixedType = rule.target.startsWith('monasticEvent:')
          ? rule.target.slice('monasticEvent:'.length)
          : '';
        for (const ev of entries) {
          const evType =
            fixedType ||
            rule.eventTypeOverride?.trim() ||
            ev.type ||
            fMeta?.qualifier ||
            fMeta?.label ||
            'Sự kiện';
          const range = splitDateRange(ev.date || (fMeta?.kind === 'date' ? ev.text : ''), options.dateFormat);
          const temple = ev.place || (fMeta?.kind === 'place' ? ev.text : '');
          const noteBits = [
            ev.rawValue && ev.rawValue !== evType && ev.rawValue !== temple ? ev.rawValue : '',
            ev.note || '',
            !ev.date && !ev.place && fMeta?.kind !== 'date' && fMeta?.kind !== 'place' && ev.text !== evType
              ? ev.text
              : ''
          ].filter(Boolean);
          if (range.calendar === 'lunar') dateLunarCount++;
          person.monasticEvents.push({
            id: `me-${pid}-${person.monasticEvents.length}`,
            type: evType,
            temple,
            from: range.from,
            to: range.to,
            calendar: range.calendar === 'unknown' ? 'solar' : range.calendar,
            ...(range.leap ? { leap: true } : {}),
            ...(range.certainty !== 'unknown' ? { certainty: range.certainty } : {}),
            ...(noteBits.length ? { sourceNote: noteBits.join(' · ') } : {})
          });
        }
        continue;
      }

      if (rule.target === 'templeStays') {
        for (const e of entries) {
          const temple = (e.place || e.text || '').trim();
          if (!temple) continue;
          const range = splitDateRange(e.date || '', options.dateFormat);
          const exists = person.templeStays.some(
            (s) => s.temple === temple && s.from === range.from && s.to === range.to
          );
          if (!exists) {
            person.templeStays.push({
              id: `ts-${pid}-${person.templeStays.length}`,
              temple,
              role: '',
              from: range.from,
              to: range.to,
              notes: e.note || ''
            });
          }
          if (!person.place) person.place = temple;
        }
        continue;
      }

      if (rule.target === 'hometownStays') {
        for (const e of entries) {
          const loc = (e.place || e.text || '').trim();
          if (!loc) continue;
          if (!person.hometownStays.some((h) => h.location === loc)) {
            person.hometownStays.push({
              id: `hs-${pid}-${person.hometownStays.length}`,
              location: loc,
              country: '',
              countryName: '',
              notes: e.note || ''
            });
          }
        }
        continue;
      }

      if (rule.target === 'links') {
        for (const e of entries) {
          if (!e.targetXref || e.targetXref === xref) continue;
          const targetId = idByXref.get(e.targetXref);
          if (!targetId) continue;
          const relLabel = normalizeAssocRelation(e.relation || fMeta?.qualifier || '');
          if (!person.links.some((l) => l.to === targetId && l.t === relLabel)) {
            person.links.push({ t: relLabel, to: targetId });
            linkedAssoc++;
          }
        }
        continue;
      }

      // TruyenThua round-trip helper: if RESI.PLAC mapped to `place` and file is TruyenThua export with 2 RESI entries, put 2nd in hometownStays if empty
      if (
        rule.sourceKey === 'RESI.PLAC' &&
        rule.target === 'place' &&
        inspection.isTruyenThuaExport &&
        entries.length >= 2
      ) {
        const firstP = entries[0].text.trim();
        const secondP = entries[1].text.trim();
        if (firstP) person.place = mergeScalar(person.place, firstP, rule.mergeMode);
        if (secondP && !person.hometownStays.some((h) => h.location === secondP)) {
          person.hometownStays.push({
            id: `hs-${pid}-${person.hometownStays.length}`,
            location: secondP,
            country: '',
            countryName: '',
            notes: ''
          });
        }
        continue;
      }

      const values = entries
        .map((e) => applyTextTransform(e.text, rule.transform, rule.target, options, gender))
        .filter(Boolean);
      if (!values.length) continue;

      const joinedVal =
        rule.mergeMode === 'append_newline'
          ? values.join('\n')
          : rule.mergeMode === 'append_sep'
            ? values.join(' · ')
            : rule.mergeMode === 'overwrite'
              ? values[values.length - 1]
              : values[0];

      if (rule.target === 'generation') {
        const num = Number.parseInt(joinedVal, 10);
        if (Number.isFinite(num) && num > 0) {
          if (!person.generation || rule.mergeMode === 'overwrite') person.generation = num;
        }
      } else if (rule.target === 'status') {
        person.status = normalizeStatusValue(joinedVal);
      } else if (rule.target === 'notesLabeled') {
        const lbl = fMeta?.label || rule.sourceKey;
        const line = `${lbl}: ${values.join('; ')}`;
        person.notes = mergeScalar(person.notes, line, 'append_newline');
      } else if (rule.target === 'father.name') {
        fatherObj.name = mergeScalar(fatherObj.name, joinedVal, rule.mergeMode);
      } else if (rule.target === 'father.years') {
        fatherObj.years = mergeScalar(fatherObj.years, joinedVal, rule.mergeMode);
      } else if (rule.target === 'father.hometown') {
        fatherObj.hometown = mergeScalar(fatherObj.hometown, joinedVal, rule.mergeMode);
      } else if (rule.target === 'mother.name') {
        motherObj.name = mergeScalar(motherObj.name, joinedVal, rule.mergeMode);
      } else if (rule.target === 'mother.years') {
        motherObj.years = mergeScalar(motherObj.years, joinedVal, rule.mergeMode);
      } else if (rule.target === 'mother.hometown') {
        motherObj.hometown = mergeScalar(motherObj.hometown, joinedVal, rule.mergeMode);
      } else if (rule.target === 'rank') {
        person.rank = mergeScalar(person.rank || '', joinedVal, rule.mergeMode);
      } else if (rule.target === 'degree') {
        person.degree = mergeScalar(person.degree || '', joinedVal, rule.mergeMode);
      } else if (rule.target === 'countryName') {
        person.countryName = mergeScalar(person.countryName || '', joinedVal, rule.mergeMode);
      } else if (rule.target === 'contrib') {
        person.contrib = mergeScalar(person.contrib || '', joinedVal, rule.mergeMode);
      } else if (rule.target === 'reviewNote') {
        person.reviewNote = mergeScalar(person.reviewNote || '', joinedVal, rule.mergeMode);
      } else {
        // name, hao, secular, sect, role, place, source, notes
        (person as any)[rule.target] = mergeScalar((person as any)[rule.target] || '', joinedVal, rule.mergeMode);
      }
    }

    // Fallback name so no record is blank
    if (!person.name) {
      const rawFallback = formatGedcomName(formatIndiRawName(indiNode), options.nameFormat);
      if (rawFallback) {
        person.name = rawFallback;
        if (hasNameRule) {
          rowWarnings.push('Thiếu giá trị ở thẻ ánh xạ sang Tên chính; đã dùng tạm thẻ NAME gốc.');
        }
      } else if (person.secular) {
        person.name = person.secular;
        rowWarnings.push('Đã dùng tạm Thế danh làm Tên chính.');
      } else {
        person.name = `Thành viên ${order}`;
        missingNameCount++;
        rowWarnings.push('Không tìm thấy tên trong GEDCOM; đã đặt tên tạm.');
      }
    }

    // Optionally append unmapped fields to notes so zero data is lost
    if (options.keepUnmappedInNotes && unmappedFields.length) {
      const block = unmappedFields.map((u) => `[${u.key}] ${u.value}`).join('\n');
      person.notes = mergeScalar(person.notes, block, 'append_newline');
    }

    // Auto-sync primary place to templeStays[0] if requested
    if (options.autoAddResiToStays && person.place && !person.templeStays.length) {
      person.templeStays.push({
        id: `ts-${pid}-0`,
        temple: person.place,
        role: person.role || '',
        from: '',
        to: '',
        notes: ''
      });
    } else if (!person.place && person.templeStays.length) {
      person.place = person.templeStays[0].temple;
    }

    if (Object.keys(dateDetails).length) person.dateDetails = dateDetails;
    if (fatherObj.name || fatherObj.years || fatherObj.hometown) person.father = fatherObj;
    if (motherObj.name || motherObj.years || motherObj.hometown) person.mother = motherObj;

    // Clean empty optional fields
    if (!person.rank) delete person.rank;
    if (!person.degree) delete person.degree;
    if (!person.countryName) delete person.countryName;
    if (!person.contrib) delete person.contrib;
    if (!person.reviewNote) delete person.reviewNote;

    peopleByXref.set(xref, person);
    records.push({
      xref,
      person,
      teacherName: '',
      unmappedFields,
      rawFields,
      warnings: rowWarnings
    });
  }

  // Pass 2: link FAM relations (teacher and/or father/mother)
  const yearsSummary = (p: MappedPersonRecord | undefined): string => {
    if (!p) return '';
    const b = extractBirthYear(p.born);
    const d = extractBirthYear(p.died);
    if (b && d) return `${b} – ${d}`;
    if (b) return `${b} –`;
    if (d) return `? – ${d}`;
    return [p.born, p.died].filter(Boolean).join(' – ');
  };

  for (const row of records) {
    const famInfo = famParentsByChild.get(row.xref);
    if (famInfo && options.familyRelationMode !== 'none') {
      const husbPerson = famInfo.husb ? peopleByXref.get(famInfo.husb) : undefined;
      const wifePerson = famInfo.wife ? peopleByXref.get(famInfo.wife) : undefined;

      if (
        options.familyRelationMode === 'teacher_auto' ||
        options.familyRelationMode === 'both_teacher_and_parents'
      ) {
        const tXref = famInfo.husb || famInfo.wife;
        if (tXref && tXref !== row.xref) {
          row.person.teacher = idByXref.get(tXref) || '';
          row.teacherName = peopleByXref.get(tXref)?.name || '';
          if (row.person.teacher) linkedTeachers++;
        }
      } else if (options.familyRelationMode === 'teacher_wife_first') {
        const tXref = famInfo.wife || famInfo.husb;
        if (tXref && tXref !== row.xref) {
          row.person.teacher = idByXref.get(tXref) || '';
          row.teacherName = peopleByXref.get(tXref)?.name || '';
          if (row.person.teacher) linkedTeachers++;
        }
      }

      if (
        options.familyRelationMode === 'parents_only' ||
        options.familyRelationMode === 'both_teacher_and_parents'
      ) {
        if (husbPerson && famInfo.husb !== row.xref) {
          const f = row.person.father || { name: '', years: '', hometown: '' };
          if (!f.name) f.name = husbPerson.secular || husbPerson.name;
          if (!f.years) f.years = yearsSummary(husbPerson);
          if (!f.hometown) f.hometown = husbPerson.hometownStays[0]?.location || '';
          if (f.name || f.years || f.hometown) {
            row.person.father = f;
            linkedFathers++;
          }
        }
        if (wifePerson && famInfo.wife !== row.xref) {
          const m = row.person.mother || { name: '', years: '', hometown: '' };
          if (!m.name) m.name = wifePerson.secular || wifePerson.name;
          if (!m.years) m.years = yearsSummary(wifePerson);
          if (!m.hometown) m.hometown = wifePerson.hometownStays[0]?.location || '';
          if (m.name || m.years || m.hometown) {
            row.person.mother = m;
            linkedMothers++;
          }
        }
      }
    } else {
      if (row.person.father?.name) linkedFathers++;
      if (row.person.mother?.name) linkedMothers++;
    }

    // Duplicate hint when merging
    if (options.importTargetMode === 'merge_current' && existingByName.size) {
      const nk = normalizeSearchKey(row.person.name);
      const candidates = existingByName.get(nk);
      if (candidates && candidates.length) {
        const myYear = extractBirthYear(row.person.born);
        const match =
          candidates.find((c) => myYear && c.bornYear && c.bornYear === myYear) ||
          candidates.find((c) => !myYear || !c.bornYear);
        if (match) {
          row.duplicateOfName = match.name;
          duplicateMatches++;
        }
      }
    }

    totalEvents += row.person.monasticEvents.length;
    totalTempleStays += row.person.templeStays.length;
    totalHometownStays += row.person.hometownStays.length;
  }

  const mappedFieldCount = rules.filter((r) => r.target !== 'ignore').length;
  const unmappedFieldCount = inspection.fields.filter((f) => {
    const r = ruleByKey.get(f.key);
    return f.key !== '_TTLINE' && (!r || r.target === 'ignore');
  }).length;

  if (unmappedFieldCount > 0 && !options.keepUnmappedInNotes) {
    warnings.push(
      `Có ${unmappedFieldCount} thẻ GEDCOM đang ở trạng thái “Bỏ qua”. Bật tùy chọn “Nối trường chưa ánh xạ vào Ghi chú” nếu muốn giữ toàn bộ dữ liệu gốc.`
    );
  }
  if (missingNameCount > 0) {
    warnings.push(`Có ${missingNameCount} hồ sơ không có tên, đã tạm đặt “Thành viên #”.`);
  }

  const line = {
    id: lineId,
    name: lineName,
    desc: `Nhập từ tệp GEDCOM ${doc.header.version}${doc.header.sourceName ? ' · ' + doc.header.sourceName : ''}`,
    createdAt: Date.now(),
    sources: importedSources,
    milestones: [],
    temples: [],
    hermitages: [],
    hometowns: []
  };

  return {
    line,
    people: records.map((r) => r.person),
    records,
    stats: {
      totalIndi: doc.individuals.size,
      mappedPeople: records.length,
      mappedFieldCount,
      totalFieldCount: inspection.fields.length,
      unmappedFieldCount,
      linkedTeachers,
      linkedFathers,
      linkedMothers,
      linkedAssoc,
      totalEvents,
      totalTempleStays,
      totalHometownStays,
      totalSources: importedSources.length,
      missingNameCount,
      dateLunarCount,
      duplicateMatches
    },
    warnings,
    idByXref
  };
}

export function mergeIntoExistingLineage(
  existingPeople: any[],
  incomingPeople: MappedPersonRecord[],
  targetLineId: string,
  strategy: DuplicateStrategy
): MergeResult {
  const result = existingPeople.map((p) => ({
    ...p,
    monasticEvents: Array.isArray(p.monasticEvents) ? p.monasticEvents.map((e: any) => ({ ...e })) : [],
    templeStays: Array.isArray(p.templeStays) ? p.templeStays.map((s: any) => ({ ...s })) : [],
    hometownStays: Array.isArray(p.hometownStays) ? p.hometownStays.map((h: any) => ({ ...h })) : [],
    links: Array.isArray(p.links) ? p.links.map((l: any) => ({ ...l })) : []
  }));

  if (strategy === 'create_new') {
    const appended = incomingPeople.map((p) => ({ ...p, lin: targetLineId }));
    return {
      mergedPeople: result.concat(appended),
      addedCount: appended.length,
      updatedCount: 0,
      skippedCount: 0,
      addedSourcesCount: 0
    };
  }

  const existingIndex = new Map<string, number[]>();
  result.forEach((p, idx) => {
    const nk = normalizeSearchKey(p.name || '');
    if (!nk) return;
    const arr = existingIndex.get(nk) || [];
    arr.push(idx);
    existingIndex.set(nk, arr);
  });

  const remapId = new Map<string, string>();
  const toAdd: MappedPersonRecord[] = [];
  let updatedCount = 0;
  let skippedCount = 0;

  for (const inc of incomingPeople) {
    const nk = normalizeSearchKey(inc.name || '');
    const candidates = existingIndex.get(nk) || [];
    const incYear = extractBirthYear(inc.born || '');
    let matchIdx = -1;
    for (const idx of candidates) {
      const exYear = extractBirthYear(result[idx].born || '');
      if (incYear && exYear && incYear === exYear) {
        matchIdx = idx;
        break;
      }
      if (matchIdx < 0 && (!incYear || !exYear)) {
        matchIdx = idx;
      }
    }

    if (matchIdx >= 0) {
      const target = result[matchIdx];
      remapId.set(inc.id, String(target.id));
      if (strategy === 'skip') {
        skippedCount++;
        continue;
      }
      // update_empty: fill only missing fields
      let touched = false;
      const scalarKeys = [
        'hao',
        'secular',
        'gender',
        'rank',
        'degree',
        'sect',
        'role',
        'born',
        'died',
        'founding',
        'place',
        'countryName',
        'source',
        'contrib',
        'notes',
        'reviewNote'
      ] as const;
      for (const sk of scalarKeys) {
        const incVal = (inc as any)[sk];
        if (!target[sk] && incVal) {
          target[sk] = incVal;
          touched = true;
        }
      }
      if (!target.generation && inc.generation) {
        target.generation = inc.generation;
        touched = true;
      }
      if (!target.father && inc.father) {
        target.father = { ...inc.father };
        touched = true;
      }
      if (!target.mother && inc.mother) {
        target.mother = { ...inc.mother };
        touched = true;
      }
      if (inc.dateDetails) {
        target.dateDetails = { ...(target.dateDetails || {}) };
        for (const [dk, dv] of Object.entries(inc.dateDetails)) {
          if (!target.dateDetails[dk]) {
            target.dateDetails[dk] = dv;
            touched = true;
          }
        }
      }
      for (const ev of inc.monasticEvents || []) {
        const dup = target.monasticEvents.some(
          (e: any) => e.type === ev.type && e.from === ev.from && e.temple === ev.temple
        );
        if (!dup) {
          target.monasticEvents.push({ ...ev });
          touched = true;
        }
      }
      for (const st of inc.templeStays || []) {
        const dup = target.templeStays.some(
          (s: any) => s.temple === st.temple && s.from === st.from && s.to === st.to
        );
        if (!dup) {
          target.templeStays.push({ ...st });
          touched = true;
        }
      }
      for (const ht of inc.hometownStays || []) {
        const dup = target.hometownStays.some((h: any) => h.location === ht.location);
        if (!dup) {
          target.hometownStays.push({ ...ht });
          touched = true;
        }
      }
      if (touched) updatedCount++;
      else skippedCount++;
    } else {
      remapId.set(inc.id, inc.id);
      toAdd.push({ ...inc, lin: targetLineId });
    }
  }

  // Remap teacher & links pointers for newly added records
  for (const p of toAdd) {
    if (p.teacher && remapId.has(p.teacher)) {
      const nextT = remapId.get(p.teacher)!;
      p.teacher = nextT === p.id ? '' : nextT;
    }
    p.links = (p.links || [])
      .map((l) => ({ ...l, to: remapId.get(l.to) || l.to }))
      .filter((l) => l.to && l.to !== p.id);
  }

  return {
    mergedPeople: result.concat(toAdd),
    addedCount: toAdd.length,
    updatedCount,
    skippedCount,
    addedSourcesCount: 0
  };
}

export function loadUserPresets(storage?: Pick<Storage, 'getItem'>): SavedMappingPreset[] {
  try {
    const store = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
    if (!store) return [];
    const raw = store.getItem(PRESET_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (p) => p && typeof p.id === 'string' && typeof p.name === 'string' && p.rules && typeof p.rules === 'object'
    );
  } catch {
    return [];
  }
}

export function saveUserPreset(
  name: string,
  rules: FieldMappingRule[],
  options: GedcomImportOptions,
  storage?: Pick<Storage, 'getItem' | 'setItem'>
): SavedMappingPreset {
  const cleanName = String(name || '').trim();
  if (!cleanName) throw new Error('Vui lòng nhập tên mẫu ánh xạ.');
  const store = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
  const existing = loadUserPresets(store || undefined);
  const rulesMap: SavedMappingPreset['rules'] = {};
  for (const r of rules) {
    rulesMap[r.sourceKey] = {
      target: r.target,
      mergeMode: r.mergeMode,
      transform: r.transform,
      ...(r.eventTypeOverride ? { eventTypeOverride: r.eventTypeOverride } : {})
    };
  }
  const preset: SavedMappingPreset = {
    id: 'user-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6),
    name: cleanName,
    createdAt: Date.now(),
    rules: rulesMap,
    options: {
      familyRelationMode: options.familyRelationMode,
      sexMapping: { ...options.sexMapping },
      dateFormat: options.dateFormat,
      nameFormat: options.nameFormat,
      autoAddResiToStays: options.autoAddResiToStays,
      autoImportSources: options.autoImportSources,
      keepUnmappedInNotes: options.keepUnmappedInNotes
    }
  };
  const next = existing.filter((p) => p.name.toLowerCase() !== cleanName.toLowerCase());
  next.unshift(preset);
  if (store) {
    store.setItem(PRESET_STORAGE_KEY, JSON.stringify(next.slice(0, 20)));
  }
  return preset;
}

export function deleteUserPreset(
  id: string,
  storage?: Pick<Storage, 'getItem' | 'setItem'>
): SavedMappingPreset[] {
  const store = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
  const next = loadUserPresets(store || undefined).filter((p) => p.id !== id);
  if (store) {
    store.setItem(PRESET_STORAGE_KEY, JSON.stringify(next));
  }
  return next;
}

export function applySavedPreset(
  inspection: GedcomInspection,
  preset: SavedMappingPreset,
  baseOptions: GedcomImportOptions
): { rules: FieldMappingRule[]; options: GedcomImportOptions; matchedCount: number } {
  const fallback = buildDefaultMapping(inspection, 'monastic');
  let matchedCount = 0;
  const rules = fallback.map((r) => {
    const saved = preset.rules[r.sourceKey];
    if (!saved) return r;
    matchedCount++;
    return {
      sourceKey: r.sourceKey,
      target: TARGET_META_MAP.has(saved.target) ? saved.target : 'ignore',
      mergeMode: saved.mergeMode || 'first',
      transform: saved.transform || 'auto',
      ...(saved.eventTypeOverride ? { eventTypeOverride: saved.eventTypeOverride } : {})
    };
  });
  const options: GedcomImportOptions = {
    ...baseOptions,
    presetId: preset.id,
    ...(preset.options.familyRelationMode ? { familyRelationMode: preset.options.familyRelationMode } : {}),
    ...(preset.options.sexMapping ? { sexMapping: { ...preset.options.sexMapping } } : {}),
    ...(preset.options.dateFormat ? { dateFormat: preset.options.dateFormat } : {}),
    ...(preset.options.nameFormat ? { nameFormat: preset.options.nameFormat } : {}),
    ...(typeof preset.options.autoAddResiToStays === 'boolean'
      ? { autoAddResiToStays: preset.options.autoAddResiToStays }
      : {}),
    ...(typeof preset.options.autoImportSources === 'boolean'
      ? { autoImportSources: preset.options.autoImportSources }
      : {}),
    ...(typeof preset.options.keepUnmappedInNotes === 'boolean'
      ? { keepUnmappedInNotes: preset.options.keepUnmappedInNotes }
      : {})
  };
  return { rules, options, matchedCount };
}

/* ============ INTERACTIVE MODAL CONTROLLER ============ */

export interface GedcomModalBridge {
  container: HTMLElement;
  getAppContext: () => {
    currentLineId: string | null;
    currentLineName: string;
    currentLineLocked: boolean;
    currentLinePeople: Array<{ id: string; name?: string; born?: string; secular?: string }>;
    existingLineIds: string[];
    existingLineNames: string[];
    existingPersonIds: string[];
    readOnly: boolean;
  };
  onCommit: (payload: {
    mode: ImportTargetMode;
    result: ConvertedLineageResult;
    options: GedcomImportOptions;
    filename: string;
  }) => Promise<boolean> | boolean;
  onClose: () => void;
  toast: (msg: string, kind?: string) => void;
}

export interface GedcomModalOpenParams {
  text?: string;
  filename?: string;
  defaultMode?: ImportTargetMode;
}

const TARGET_GROUPS_ORDER = [
  'Bỏ qua',
  'Định danh & xưng gọi',
  'Giáo phẩm, học vị & tông phái',
  'Niên đại',
  'Trú xứ & quê quán',
  'Đời tu & hành trạng',
  'Thân Phụ & Thân Mẫu',
  'Tư liệu, quan hệ & ghi chú'
];

function buildTargetSelectOptionsHtml(selected: AppTargetField): string {
  const byGroup = new Map<string, TargetFieldMeta[]>();
  for (const g of TARGET_GROUPS_ORDER) byGroup.set(g, []);
  for (const f of APP_TARGET_FIELDS) {
    const arr = byGroup.get(f.group) || [];
    arr.push(f);
    byGroup.set(f.group, arr);
  }
  const chunks: string[] = [];
  for (const g of TARGET_GROUPS_ORDER) {
    const items = byGroup.get(g) || [];
    if (!items.length) continue;
    if (g === 'Bỏ qua') {
      items.forEach((i) => {
        chunks.push(`<option value="${escHtml(i.value)}"${i.value === selected ? ' selected' : ''}>${escHtml(i.label)}</option>`);
      });
    } else {
      chunks.push(
        `<optgroup label="${escHtml(g)}">${items
          .map(
            (i) =>
              `<option value="${escHtml(i.value)}"${i.value === selected ? ' selected' : ''}>${escHtml(i.label)}</option>`
          )
          .join('')}</optgroup>`
      );
    }
  }
  return chunks.join('');
}

function buildMergeSelectHtml(selected: FieldMergeMode, target: AppTargetField): string {
  const meta = TARGET_META_MAP.get(target);
  const opts: Array<[FieldMergeMode, string]> = meta?.isMulti
    ? [['all_items', 'Tạo từng mục']]
    : [
        ['first', 'Giữ đầu tiên'],
        ['overwrite', 'Ghi đè'],
        ['append_sep', 'Nối ( · )'],
        ['append_newline', 'Nối xuống dòng']
      ];
  const active = meta?.isMulti ? 'all_items' : selected === 'all_items' ? 'first' : selected;
  return opts
    .map(([v, l]) => `<option value="${v}"${v === active ? ' selected' : ''}>${escHtml(l)}</option>`)
    .join('');
}

function buildTransformSelectHtml(selected: FieldTransform): string {
  const opts: Array<[FieldTransform, string]> = [
    ['auto', 'Tự động'],
    ['none', 'Giữ nguyên'],
    ['strip_slashes', 'Bỏ dấu /'],
    ['surname_first', 'Họ trước Tên sau'],
    ['given_first', 'Tên trước Họ sau'],
    ['gedcom_date_vi', 'Ngày DD/MM/YYYY'],
    ['year_only', 'Chỉ lấy năm'],
    ['normalize_rank', 'Chuẩn hóa Giới phẩm'],
    ['normalize_degree', 'Chuẩn hóa Học vị'],
    ['extract_number', 'Trích số']
  ];
  return opts
    .map(([v, l]) => `<option value="${v}"${v === selected ? ' selected' : ''}>${escHtml(l)}</option>`)
    .join('');
}

export function createGedcomImportController(bridge: GedcomModalBridge) {
  let rawText = '';
  let filename = '';
  let pendingDefaultMode: ImportTargetMode = 'new_line';
  let inspection: GedcomInspection | null = null;
  let rules: FieldMappingRule[] = [];
  let options: GedcomImportOptions | null = null;
  let activeTab: 'fields' | 'rules' | 'preview' = 'fields';
  let fieldFilter: 'all' | 'mapped' | 'unmapped' | 'custom' = 'all';
  let fieldQuery = '';
  let previewQuery = '';
  let previewPage = 0;
  let expandedXref = '';
  let loadError = '';
  let pasteDraft = '';
  let presetSaveOpen = false;
  let presetSaveName = '';
  let busy = false;
  let cachedConversion: ConvertedLineageResult | null = null;
  let conversionDirty = true;

  const PAGE_SIZE = 20;

  const invalidateConversion = () => {
    conversionDirty = true;
    cachedConversion = null;
  };

  const getConversion = (): ConvertedLineageResult | null => {
    if (!inspection || !options) return null;
    if (!conversionDirty && cachedConversion) return cachedConversion;
    const ctx = bridge.getAppContext();
    cachedConversion = convertGedcomWithMapping(inspection, rules, options, {
      existingLineIds: ctx.existingLineIds,
      existingLineNames: ctx.existingLineNames,
      existingPersonIds: ctx.existingPersonIds,
      currentLinePeople: ctx.currentLinePeople,
      targetLineId: options.importTargetMode === 'merge_current' && ctx.currentLineId ? ctx.currentLineId : undefined,
      stamp: 'preview'
    });
    conversionDirty = false;
    return cachedConversion;
  };

  const loadGedcomSource = (text: string, name: string, preferredMode?: ImportTargetMode) => {
    loadError = '';
    const trimmed = String(text || '').replace(/^\ufeff/, '').trim();
    if (!trimmed) {
      loadError = 'Vui lòng chọn tệp .ged / .gedcom hoặc dán nội dung GEDCOM.';
      render();
      return false;
    }
    try {
      const parsed = inspectGedcomIndividuals(trimmed, name);
      rawText = trimmed;
      filename = name || 'gedcom-pasted.ged';
      inspection = parsed;
      const ctx = bridge.getAppContext();
      let mode: ImportTargetMode = preferredMode || options?.importTargetMode || pendingDefaultMode || 'new_line';
      if (mode === 'merge_current' && (!ctx.currentLineId || ctx.currentLineLocked)) {
        mode = 'new_line';
      }
      const presetId = 'monastic';
      options = buildDefaultOptions(parsed, presetId, mode);
      rules = buildDefaultMapping(parsed, presetId);
      activeTab = 'fields';
      fieldFilter = 'all';
      fieldQuery = '';
      previewQuery = '';
      previewPage = 0;
      expandedXref = '';
      presetSaveOpen = false;
      invalidateConversion();
      render();
      return true;
    } catch (err: any) {
      loadError = err?.message || 'Không thể phân tích tệp GEDCOM. Vui lòng kiểm tra định dạng chuẩn (.ged).';
      render();
      return false;
    }
  };

  const resetSource = () => {
    rawText = '';
    filename = '';
    inspection = null;
    rules = [];
    options = null;
    loadError = '';
    pasteDraft = '';
    expandedXref = '';
    presetSaveOpen = false;
    invalidateConversion();
    render();
  };

  const readFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      loadGedcomSource(String(reader.result || ''), file.name || 'imported.ged');
    };
    reader.onerror = () => {
      loadError = 'Không đọc được tệp từ thiết bị.';
      render();
    };
    reader.readAsText(file, 'utf-8');
  };

  const renderEmptyView = (): string => {
    return `
      <div class="ged-empty">
        <div class="ged-dropzone" data-ged-dropzone>
          <div class="ged-drop-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="12" cy="5" r="2.5"/><circle cx="6" cy="19" r="2.5"/><circle cx="18" cy="19" r="2.5"/>
              <path d="M12 7.5v4M12 11.5H6v5M12 11.5h6v5"/>
            </svg>
          </div>
          <div class="ged-drop-copy">
            <strong>Chọn tệp GEDCOM (.ged, .gedcom) hoặc kéo thả vào đây</strong>
            <span>Hỗ trợ chuẩn GEDCOM 5.5, 5.5.1 và 7.0 (từ Gramps, Ancestry, MyHeritage, FamilySearch, Webtrees hoặc Truyền thừa).</span>
          </div>
          <button type="button" class="pri" data-ged-action="pickFile">Chọn tệp .ged…</button>
        </div>
        ${loadError ? `<div class="ged-alert is-err" role="alert">${escHtml(loadError)}</div>` : ''}
        <div class="ged-paste-box">
          <label for="gedPasteTextarea">Hoặc dán trực tiếp nội dung văn bản GEDCOM</label>
          <textarea id="gedPasteTextarea" rows="7" placeholder="0 HEAD&#10;1 GEDC&#10;2 VERS 5.5.1&#10;1 CHAR UTF-8&#10;0 @I1@ INDI&#10;1 NAME Thích /Hải Tịnh/&#10;2 NICK Lê Văn Minh&#10;1 SEX M&#10;1 BIRT&#10;2 DATE 15 FEB 1852&#10;2 PLAC Thừa Thiên Huế&#10;0 TRLR">${escHtml(pasteDraft)}</textarea>
          <div class="ged-paste-actions">
            <button type="button" class="pri" data-ged-action="parsePaste">Phân tích &amp; Ánh xạ trường</button>
            ${pasteDraft ? `<button type="button" data-ged-action="clearPaste">Xóa nội dung</button>` : ''}
          </div>
        </div>
      </div>`;
  };

  const renderFieldsTab = (insp: GedcomInspection, opts: GedcomImportOptions, conv: ConvertedLineageResult): string => {
    const userPresets = loadUserPresets();
    const isUserPreset = userPresets.some((p) => p.id === opts.presetId);

    // Count duplicate scalar targets to show gentle inline merge reminder
    const targetCounts = new Map<AppTargetField, number>();
    for (const r of rules) {
      if (r.target === 'ignore') continue;
      const meta = TARGET_META_MAP.get(r.target);
      if (meta?.isMulti || r.target === 'notesLabeled') continue;
      targetCounts.set(r.target, (targetCounts.get(r.target) || 0) + 1);
    }

    const qNorm = normalizeSearchKey(fieldQuery);
    const visibleFields = insp.fields.filter((f) => {
      const rule = rules.find((r) => r.sourceKey === f.key);
      const isMapped = !!rule && rule.target !== 'ignore';
      if (fieldFilter === 'mapped' && !isMapped) return false;
      if (fieldFilter === 'unmapped' && isMapped) return false;
      if (fieldFilter === 'custom' && !f.isCustom) return false;
      if (qNorm) {
        const hay = normalizeSearchKey(
          `${f.key} ${f.label} ${f.samples.join(' ')} ${rule?.target || ''}`
        );
        if (!hay.includes(qNorm)) return false;
      }
      return true;
    });

    const mappedCnt = rules.filter((r) => r.target !== 'ignore').length;
    const unmappedCnt = insp.fields.length - mappedCnt;
    const customCnt = insp.fields.filter((f) => f.isCustom).length;

    const rowsHtml = visibleFields.length
      ? visibleFields
          .map((f) => {
            const r = rules.find((x) => x.sourceKey === f.key) || {
              sourceKey: f.key,
              target: 'ignore' as AppTargetField,
              mergeMode: 'first' as FieldMergeMode,
              transform: 'auto' as FieldTransform
            };
            const isMapped = r.target !== 'ignore';
            const isShared = isMapped && (targetCounts.get(r.target) || 0) > 1;
            const pct = insp.totalIndividuals ? Math.round((f.recordCount / insp.totalIndividuals) * 100) : 0;
            const samplesHtml = f.samples.length
              ? f.samples.map((s) => `<span class="ged-sample" title="${escHtml(s)}">${escHtml(s)}</span>`).join('')
              : '<span class="ged-sample is-empty">(trống)</span>';
            const showEventType = r.target === 'monasticEvents';
            const meta = TARGET_META_MAP.get(r.target);
            const hideTransform =
              !isMapped ||
              r.target === 'gender' ||
              r.target === 'links' ||
              r.target === 'status' ||
              meta?.isMulti;

            return `<tr class="ged-row ${isMapped ? 'is-mapped' : 'is-ignored'}${f.isCustom ? ' is-custom' : ''}${isShared ? ' is-shared' : ''}" data-ged-row="${escHtml(f.key)}">
              <td class="ged-col-tag" data-label="Thẻ GEDCOM">
                <div class="ged-tag-line">
                  <code class="ged-tag-code">${escHtml(f.key)}</code>
                  ${f.isCustom ? '<span class="ged-tag-mark">Tùy biến</span>' : ''}
                  ${f.maxPerRecord > 1 ? `<span class="ged-tag-mark">×${f.maxPerRecord}</span>` : ''}
                </div>
                <div class="ged-tag-lbl">${escHtml(f.label)}</div>
                <div class="ged-tag-hint">${escHtml(f.hint)}</div>
              </td>
              <td class="ged-col-sample" data-label="Độ phủ & mẫu">
                <div class="ged-cov-row">
                  <span class="ged-cov-text">${f.recordCount}/${insp.totalIndividuals} vị (${pct}%)</span>
                  <span class="ged-cov-bar"><i style="width:${pct}%"></i></span>
                </div>
                <div class="ged-samples">${samplesHtml}</div>
              </td>
              <td class="ged-col-target" data-label="Trường ứng dụng">
                <select class="ged-select ged-target-select" data-ged-field="target" data-ged-key="${escHtml(f.key)}" aria-label="Ánh xạ cho ${escHtml(f.key)}">
                  ${buildTargetSelectOptionsHtml(r.target)}
                </select>
                ${
                  showEventType
                    ? `<input type="text" class="ged-evtype-input" data-ged-field="eventTypeOverride" data-ged-key="${escHtml(f.key)}" value="${escHtml(r.eventTypeOverride || f.qualifier || '')}" placeholder="Tên loại sự kiện (vd: Xuất gia, Trụ trì…)" aria-label="Tên loại sự kiện cho ${escHtml(f.key)}">`
                    : ''
                }
                ${
                  isShared
                    ? `<div class="ged-shared-hint">Nhiều thẻ cùng trỏ vào trường này — kiểm tra cách gộp bên cạnh.</div>`
                    : ''
                }
              </td>
              <td class="ged-col-opts" data-label="Gộp & biến đổi">
                ${
                  isMapped
                    ? `<div class="ged-opt-stack">
                        <select class="ged-select ged-mini-select" data-ged-field="mergeMode" data-ged-key="${escHtml(f.key)}" aria-label="Cách gộp cho ${escHtml(f.key)}" ${meta?.isMulti ? 'disabled' : ''}>
                          ${buildMergeSelectHtml(r.mergeMode, r.target)}
                        </select>
                        ${
                          !hideTransform
                            ? `<select class="ged-select ged-mini-select" data-ged-field="transform" data-ged-key="${escHtml(f.key)}" aria-label="Biến đổi cho ${escHtml(f.key)}">
                                ${buildTransformSelectHtml(r.transform)}
                              </select>`
                            : ''
                        }
                      </div>`
                    : '<span class="ged-muted">—</span>'
                }
              </td>
            </tr>`;
          })
          .join('')
      : `<tr><td colspan="4" class="ged-table-empty">Không có thẻ GEDCOM nào khớp bộ lọc hiện tại.</td></tr>`;

    return `
      <div class="ged-toolbar">
        <div class="ged-preset-bar">
          <label for="gedPresetSelect">Mẫu ánh xạ:</label>
          <select id="gedPresetSelect" class="ged-select">
            <optgroup label="Mẫu dựng sẵn">
              ${BUILTIN_PRESETS.map(
                (p) =>
                  `<option value="${escHtml(p.id)}"${opts.presetId === p.id ? ' selected' : ''}>${escHtml(p.name)}</option>`
              ).join('')}
            </optgroup>
            ${
              userPresets.length
                ? `<optgroup label="Mẫu đã lưu của bạn">
                    ${userPresets
                      .map(
                        (p) =>
                          `<option value="${escHtml(p.id)}"${opts.presetId === p.id ? ' selected' : ''}>${escHtml(p.name)}</option>`
                      )
                      .join('')}
                  </optgroup>`
                : ''
            }
            ${opts.presetId === 'custom' ? '<option value="custom" selected>Tùy chỉnh (chưa lưu)</option>' : ''}
          </select>
          <button type="button" data-ged-action="autoMap" title="Tự động nhận diện ánh xạ theo chuẩn Truyền thừa">Tự nhận diện</button>
          <button type="button" data-ged-action="clearAllMap" title="Đặt tất cả trường về Bỏ qua (trừ NAME)">Bỏ chọn phụ</button>
          <button type="button" data-ged-action="toggleSavePreset">Lưu mẫu…</button>
          ${isUserPreset ? `<button type="button" class="dng" data-ged-action="deletePreset" title="Xóa mẫu đang chọn">Xóa mẫu</button>` : ''}
        </div>
        ${
          presetSaveOpen
            ? `<div class="ged-save-preset-row">
                <input type="text" id="gedPresetNameInput" value="${escHtml(presetSaveName)}" placeholder="Đặt tên mẫu ánh xạ (vd: FamilySearch Việt Nam)…">
                <button type="button" class="pri" data-ged-action="confirmSavePreset">Lưu</button>
                <button type="button" data-ged-action="toggleSavePreset">Hủy</button>
              </div>`
            : ''
        }
        <div class="ged-filter-bar">
          <div class="ged-seg" role="group" aria-label="Lọc thẻ GEDCOM">
            <button type="button" class="${fieldFilter === 'all' ? 'is-active' : ''}" data-ged-filter="all">Tất cả (${insp.fields.length})</button>
            <button type="button" class="${fieldFilter === 'mapped' ? 'is-active' : ''}" data-ged-filter="mapped">Đã ánh xạ (${mappedCnt})</button>
            <button type="button" class="${fieldFilter === 'unmapped' ? 'is-active' : ''}" data-ged-filter="unmapped">Bỏ qua (${unmappedCnt})</button>
            ${customCnt ? `<button type="button" class="${fieldFilter === 'custom' ? 'is-active' : ''}" data-ged-filter="custom">Thẻ _ (${customCnt})</button>` : ''}
          </div>
          <input type="search" id="gedFieldSearch" class="ged-search" value="${escHtml(fieldQuery)}" placeholder="Tìm thẻ, nhãn hoặc ví dụ…" aria-label="Tìm thẻ GEDCOM">
        </div>
      </div>
      ${
        !rules.some((r) => r.target === 'name')
          ? '<div class="ged-alert is-warn">Chưa ánh xạ thẻ nào sang <b>Pháp danh / Tên chính (name)</b>. Hệ thống sẽ dùng tạm thẻ <code>NAME</code> gốc khi nhập.</div>'
          : ''
      }
      <div class="ged-table-wrap">
        <table class="ged-table">
          <thead>
            <tr>
              <th style="width:27%">Thẻ GEDCOM</th>
              <th style="width:29%">Độ phủ &amp; giá trị mẫu</th>
              <th style="width:27%">Trường trong Truyền thừa</th>
              <th style="width:17%">Gộp / Biến đổi</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
      <div class="ged-below-table">
        <label class="ged-check">
          <input type="checkbox" id="gedKeepUnmapped" ${opts.keepUnmappedInNotes ? 'checked' : ''}>
          <span>Tự động nối <b>${conv.stats.unmappedFieldCount}</b> thẻ chưa ánh xạ vào cuối trường <b>Ghi chú (notes)</b> để không thất lạc dữ liệu</span>
        </label>
      </div>`;
  };

  const renderRulesTab = (insp: GedcomInspection, opts: GedcomImportOptions): string => {
    const ctx = bridge.getAppContext();
    const canMerge = Boolean(ctx.currentLineId) && !ctx.currentLineLocked;
    const genderOptions = (val: GenderOutput) =>
      `<option value="Tăng"${val === 'Tăng' ? ' selected' : ''}>Tăng</option>
       <option value="Ni"${val === 'Ni' ? ' selected' : ''}>Ni</option>
       <option value=""${val === '' ? ' selected' : ''}>Để trống</option>`;

    return `
      <div class="ged-rules-grid">
        <section class="ged-rule-card">
          <h4>1. Đích nhập dữ liệu</h4>
          <div class="ged-radio-list">
            <label class="ged-radio">
              <input type="radio" name="gedTargetMode" value="new_line" ${opts.importTargetMode === 'new_line' ? 'checked' : ''}>
              <span><b>Tạo dòng truyền thừa mới</b><small>Giữ nguyên tất cả các dòng hiện có (an toàn nhất).</small></span>
            </label>
            <label class="ged-radio ${canMerge ? '' : 'is-disabled'}">
              <input type="radio" name="gedTargetMode" value="merge_current" ${opts.importTargetMode === 'merge_current' ? 'checked' : ''} ${canMerge ? '' : 'disabled'}>
              <span><b>Thêm / gộp vào dòng đang mở${ctx.currentLineName ? ` (“${escHtml(ctx.currentLineName)}”)` : ''}</b><small>${!ctx.currentLineId ? 'Hãy mở một dòng truyền thừa trước để dùng chế độ gộp.' : ctx.currentLineLocked ? 'Dòng đang khóa mật khẩu — mở khóa để gộp.' : 'Hỗ trợ Hoàn tác (Ctrl+Z) và nhận diện trùng tên + năm sinh.'}</small></span>
            </label>
            <label class="ged-radio">
              <input type="radio" name="gedTargetMode" value="replace_all" ${opts.importTargetMode === 'replace_all' ? 'checked' : ''}>
              <span><b>Thay thế toàn bộ dữ liệu</b><small>Tự động tạo điểm khôi phục trước khi thay thế.</small></span>
            </label>
          </div>
          ${
            opts.importTargetMode !== 'merge_current'
              ? `<div class="ged-field-group">
                  <label for="gedLineNameInput">Tên dòng truyền thừa</label>
                  <input type="text" id="gedLineNameInput" value="${escHtml(opts.lineName)}" placeholder="Nhập tên dòng…">
                </div>`
              : `<div class="ged-field-group">
                  <label for="gedDupStrategy">Khi phát hiện hồ sơ trùng (cùng tên &amp; năm sinh)</label>
                  <select id="gedDupStrategy" class="ged-select">
                    <option value="update_empty"${opts.duplicateStrategy === 'update_empty' ? ' selected' : ''}>Bổ sung các trường còn trống (không ghi đè dữ liệu cũ)</option>
                    <option value="skip"${opts.duplicateStrategy === 'skip' ? ' selected' : ''}>Bỏ qua hồ sơ trùng (vẫn nối đệ tử mới vào vị cũ)</option>
                    <option value="create_new"${opts.duplicateStrategy === 'create_new' ? ' selected' : ''}>Tạo hồ sơ mới riêng biệt (không gộp)</option>
                  </select>
                </div>`
          }
        </section>

        <section class="ged-rule-card">
          <h4>2. Ánh xạ quan hệ gia đình (FAM · ${insp.totalFamilies} nhóm)</h4>
          <p class="ged-card-note">Chuẩn GEDCOM lưu quan hệ cha–mẹ–con qua thẻ <code>FAM</code> (<code>HUSB</code>/<code>WIFE</code> → <code>CHIL</code>). Chọn cách chuyển sang sơ đồ Truyền thừa:</p>
          <div class="ged-field-group">
            <label for="gedFamMode">Cách ánh xạ FAM</label>
            <select id="gedFamMode" class="ged-select">
              <option value="teacher_auto"${opts.familyRelationMode === 'teacher_auto' ? ' selected' : ''}>HUSB (ưu tiên) / WIFE → Bổn Sư (teacher)</option>
              <option value="teacher_wife_first"${opts.familyRelationMode === 'teacher_wife_first' ? ' selected' : ''}>WIFE (ưu tiên · dòng Ni) / HUSB → Bổn Sư (teacher)</option>
              <option value="both_teacher_and_parents"${opts.familyRelationMode === 'both_teacher_and_parents' ? ' selected' : ''}>Gắn cả Bổn Sư (dựng cây) lẫn Thân Phụ / Thân Mẫu</option>
              <option value="parents_only"${opts.familyRelationMode === 'parents_only' ? ' selected' : ''}>Chỉ điền Thân Phụ (HUSB) &amp; Thân Mẫu (WIFE), không gắn Bổn Sư</option>
              <option value="none"${opts.familyRelationMode === 'none' ? ' selected' : ''}>Bỏ qua tất cả liên kết FAM</option>
            </select>
          </div>
          <div class="ged-field-group">
            <label>Ánh xạ giới tính (<code>SEX</code>)</label>
            <div class="ged-sex-grid">
              <div><span>M (Nam)</span><select class="ged-select" data-ged-sex="M">${genderOptions(opts.sexMapping.M)}</select></div>
              <div><span>F (Nữ)</span><select class="ged-select" data-ged-sex="F">${genderOptions(opts.sexMapping.F)}</select></div>
              <div><span>U / X (Khác)</span><select class="ged-select" data-ged-sex="U">${genderOptions(opts.sexMapping.U)}</select></div>
            </div>
          </div>
        </section>

        <section class="ged-rule-card">
          <h4>3. Chuẩn hóa tên &amp; niên đại</h4>
          <div class="ged-field-group">
            <label for="gedNameFormat">Định dạng tên <code>NAME</code> (mặc định khi biến đổi = Tự động)</label>
            <select id="gedNameFormat" class="ged-select">
              <option value="strip_slashes"${opts.nameFormat === 'strip_slashes' ? ' selected' : ''}>Giữ nguyên thứ tự, bỏ dấu / (vd: Thích /Hải Tịnh/ → Thích Hải Tịnh)</option>
              <option value="surname_first"${opts.nameFormat === 'surname_first' ? ' selected' : ''}>Đảo Họ lên trước (vd: Văn An /Nguyễn/ → Nguyễn Văn An)</option>
              <option value="given_first"${opts.nameFormat === 'given_first' ? ' selected' : ''}>Tên trước, Họ sau (vd: An /Nguyễn/ → An Nguyễn)</option>
            </select>
          </div>
          <div class="ged-field-group">
            <label for="gedDateFormat">Định dạng ngày tháng GEDCOM</label>
            <select id="gedDateFormat" class="ged-select">
              <option value="vi_dmy"${opts.dateFormat === 'vi_dmy' ? ' selected' : ''}>Chuẩn Việt Nam DD/MM/YYYY + nhận diện Âm lịch (khuyên dùng)</option>
              <option value="year_only"${opts.dateFormat === 'year_only' ? ' selected' : ''}>Chỉ trích năm (YYYY)</option>
              <option value="raw"${opts.dateFormat === 'raw' ? ' selected' : ''}>Giữ nguyên chuỗi ngày gốc trong tệp</option>
            </select>
          </div>
        </section>

        <section class="ged-rule-card">
          <h4>4. Tùy chọn bổ sung</h4>
          <label class="ged-check">
            <input type="checkbox" id="gedAutoStays" ${opts.autoAddResiToStays ? 'checked' : ''}>
            <span>Tự động tạo dòng đầu trong <b>Lịch sử trụ xứ (templeStays)</b> từ trường <b>Trú xứ chính (place)</b></span>
          </label>
          <label class="ged-check">
            <input type="checkbox" id="gedAutoSources" ${opts.autoImportSources ? 'checked' : ''} ${insp.totalSources ? '' : 'disabled'}>
            <span>Nạp <b>${insp.totalSources}</b> bản ghi nguồn <code>@S...@ SOUR</code> vào Thư viện tư liệu của dòng</span>
          </label>
          <label class="ged-check">
            <input type="checkbox" id="gedKeepUnmappedRules" ${opts.keepUnmappedInNotes ? 'checked' : ''}>
            <span>Nối các thẻ GEDCOM chưa ánh xạ vào cuối <b>Ghi chú (notes)</b></span>
          </label>
        </section>
      </div>`;
  };

  const renderPreviewTab = (opts: GedcomImportOptions, conv: ConvertedLineageResult): string => {
    const qNorm = normalizeSearchKey(previewQuery);
    const filtered = conv.records.filter((row) => {
      if (!qNorm) return true;
      const p = row.person;
      const hay = normalizeSearchKey(
        `${row.xref} ${p.name} ${p.secular} ${p.hao} ${p.place} ${row.teacherName} ${p.born} ${p.died}`
      );
      return hay.includes(qNorm);
    });
    const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    if (previewPage >= totalPages) previewPage = totalPages - 1;
    const slice = filtered.slice(previewPage * PAGE_SIZE, (previewPage + 1) * PAGE_SIZE);

    const kpis = [
      ['Hồ sơ cá nhân', String(conv.stats.mappedPeople)],
      ['Liên kết Bổn sư', String(conv.stats.linkedTeachers)],
      ['Thân Phụ / Mẫu', `${conv.stats.linkedFathers}/${conv.stats.linkedMothers}`],
      ['Sự kiện đời tu', String(conv.stats.totalEvents)],
      ['Mốc trú xứ', String(conv.stats.totalTempleStays)],
      ['Ngày Âm lịch', String(conv.stats.dateLunarCount)]
    ];
    if (opts.importTargetMode === 'merge_current') {
      kpis.push(['Trùng hồ sơ hiện có', String(conv.stats.duplicateMatches)]);
    }

    const rowsHtml = slice.length
      ? slice
          .map((row) => {
            const p = row.person;
            const isOpen = expandedXref === row.xref;
            const bornStr = p.born
              ? `${p.born}${p.dateDetails?.born?.calendar === 'lunar' ? ' (ÂL)' : ''}`
              : '';
            const diedStr = p.died
              ? `${p.died}${p.dateDetails?.died?.calendar === 'lunar' ? ' (ÂL)' : ''}`
              : '';
            const dates = [bornStr, diedStr].filter(Boolean).join(' – ') || '—';
            const metaBits = [p.gender, p.rank, p.degree, p.sect].filter(Boolean).join(' · ');
            const hometown = p.hometownStays.map((h) => h.location).filter(Boolean).join('; ');
            const counts = [
              p.monasticEvents.length ? `${p.monasticEvents.length} sự kiện` : '',
              p.templeStays.length ? `${p.templeStays.length} trụ xứ` : '',
              p.links.length ? `${p.links.length} liên kết` : ''
            ]
              .filter(Boolean)
              .join(' · ');

            const detailRow = isOpen
              ? `<tr class="ged-detail-row"><td colspan="6">
                  <div class="ged-diff-grid">
                    <div>
                      <div class="ged-diff-title">Dữ liệu gốc trong GEDCOM (${escHtml(row.xref)})</div>
                      <dl class="ged-kv">
                        ${row.rawFields
                          .map(
                            (rf) =>
                              `<dt><code>${escHtml(rf.key)}</code></dt><dd>${escHtml(rf.values.join(' | '))}</dd>`
                          )
                          .join('')}
                      </dl>
                    </div>
                    <div>
                      <div class="ged-diff-title">Kết quả sau ánh xạ (Truyền thừa)</div>
                      <dl class="ged-kv">
                        <dt>Pháp danh</dt><dd><b>${escHtml(p.name)}</b></dd>
                        ${p.hao ? `<dt>Tự – Hiệu</dt><dd>${escHtml(p.hao)}</dd>` : ''}
                        ${p.secular ? `<dt>Thế danh</dt><dd>${escHtml(p.secular)}</dd>` : ''}
                        ${p.gender ? `<dt>Giới tính</dt><dd>${escHtml(p.gender)}</dd>` : ''}
                        ${p.rank ? `<dt>Giới phẩm</dt><dd>${escHtml(p.rank)}</dd>` : ''}
                        ${p.degree ? `<dt>Học vị</dt><dd>${escHtml(p.degree)}</dd>` : ''}
                        ${p.role ? `<dt>Vai trò</dt><dd>${escHtml(p.role)}</dd>` : ''}
                        ${p.sect ? `<dt>Tông phái</dt><dd>${escHtml(p.sect)}</dd>` : ''}
                        ${p.generation ? `<dt>Đời thứ</dt><dd>${p.generation}</dd>` : ''}
                        ${row.teacherName ? `<dt>Bổn sư</dt><dd>${escHtml(row.teacherName)}</dd>` : ''}
                        ${p.father?.name ? `<dt>Thân Phụ</dt><dd>${escHtml([p.father.name, p.father.years, p.father.hometown].filter(Boolean).join(' · '))}</dd>` : ''}
                        ${p.mother?.name ? `<dt>Thân Mẫu</dt><dd>${escHtml([p.mother.name, p.mother.years, p.mother.hometown].filter(Boolean).join(' · '))}</dd>` : ''}
                        ${bornStr ? `<dt>Sinh</dt><dd>${escHtml(bornStr)}</dd>` : ''}
                        ${diedStr ? `<dt>Viên tịch</dt><dd>${escHtml(diedStr)}</dd>` : ''}
                        ${p.founding ? `<dt>Khai sơn</dt><dd>${escHtml(p.founding)}</dd>` : ''}
                        ${p.place ? `<dt>Trú xứ chính</dt><dd>${escHtml(p.place)}</dd>` : ''}
                        ${hometown ? `<dt>Quê quán</dt><dd>${escHtml(hometown)}</dd>` : ''}
                        ${p.monasticEvents.length ? `<dt>Sự kiện đời tu</dt><dd>${p.monasticEvents.map((ev) => escHtml([ev.type, [ev.from, ev.to].filter(Boolean).join('–'), ev.temple].filter(Boolean).join(' · '))).join('<br>')}</dd>` : ''}
                        ${p.contrib ? `<dt>Cống hiến</dt><dd>${escHtml(p.contrib)}</dd>` : ''}
                        ${p.source ? `<dt>Nguồn tư liệu</dt><dd>${escHtml(p.source)}</dd>` : ''}
                        ${p.notes ? `<dt>Ghi chú</dt><dd style="white-space:pre-wrap">${escHtml(p.notes)}</dd>` : ''}
                      </dl>
                    </div>
                  </div>
                </td></tr>`
              : '';

            return `<tr class="ged-prev-row ${isOpen ? 'is-open' : ''}" data-ged-inspect="${escHtml(row.xref)}" tabindex="0">
              <td><code>${escHtml(row.xref)}</code></td>
              <td>
                <div class="ged-prev-name">${escHtml(p.name)}${row.duplicateOfName ? ' <span class="ged-dup-mark">Trùng</span>' : ''}</div>
                ${p.secular || p.hao ? `<div class="ged-prev-sub">${escHtml([p.hao, p.secular].filter(Boolean).join(' · '))}</div>` : ''}
                ${row.warnings.length ? `<div class="ged-prev-warn">${escHtml(row.warnings[0])}</div>` : ''}
              </td>
              <td>${escHtml(metaBits || '—')}</td>
              <td class="ged-nowrap">${escHtml(dates)}</td>
              <td>${escHtml(row.teacherName || (p.father?.name ? `Cha: ${p.father.name}` : '—'))}</td>
              <td>
                <div>${escHtml(p.place || hometown || '—')}</div>
                ${counts ? `<div class="ged-prev-sub">${escHtml(counts)}</div>` : ''}
              </td>
            </tr>${detailRow}`;
          })
          .join('')
      : `<tr><td colspan="6" class="ged-table-empty">Không tìm thấy hồ sơ phù hợp.</td></tr>`;

    return `
      <div class="ged-kpi-strip">
        ${kpis.map(([lbl, val]) => `<div class="ged-kpi"><span>${escHtml(lbl)}</span><b>${escHtml(val)}</b></div>`).join('')}
      </div>
      ${
        conv.warnings.length
          ? `<div class="ged-alert is-warn"><b>Lưu ý (${conv.warnings.length}):</b><ul>${conv.warnings.map((w) => `<li>${escHtml(w)}</li>`).join('')}</ul></div>`
          : ''
      }
      <div class="ged-prev-bar">
        <span class="ged-prev-hint">Nhấn vào một dòng để đối chiếu dữ liệu GEDCOM gốc và hồ sơ sau ánh xạ.</span>
        <input type="search" id="gedPreviewSearch" class="ged-search" value="${escHtml(previewQuery)}" placeholder="Tìm thành viên xem trước…" aria-label="Tìm trong bản xem trước">
      </div>
      <div class="ged-table-wrap">
        <table class="ged-table ged-prev-table">
          <thead>
            <tr>
              <th style="width:9%">Mã</th>
              <th style="width:26%">Pháp danh / Tự hiệu / Thế danh</th>
              <th style="width:15%">Xưng gọi</th>
              <th style="width:16%">Sinh – Tịch</th>
              <th style="width:16%">Bổn sư / Thân phụ</th>
              <th style="width:18%">Trú xứ / Quê quán</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
      ${
        totalPages > 1
          ? `<div class="ged-pager">
              <button type="button" data-ged-page="${previewPage - 1}" ${previewPage <= 0 ? 'disabled' : ''}>← Trước</button>
              <span>Trang ${previewPage + 1} / ${totalPages} (${filtered.length} vị)</span>
              <button type="button" data-ged-page="${previewPage + 1}" ${previewPage >= totalPages - 1 ? 'disabled' : ''}>Sau →</button>
            </div>`
          : ''
      }`;
  };

  const render = () => {
    const el = bridge.container;
    const conv = getConversion();

    if (!inspection || !options || !conv) {
      el.innerHTML = `
        <div class="ged-head">
          <div>
            <b id="gedcomImportTitle" class="serif ged-title">Nhập GEDCOM (.ged) nâng cao</b>
            <p class="ged-sub">Ánh xạ trực tiếp từng thẻ cá nhân từ chuẩn GEDCOM sang cấu trúc hồ sơ của Truyền thừa tông môn.</p>
          </div>
          <button type="button" class="modal-close-x is-inline" data-ged-action="close" aria-label="Đóng" title="Đóng (Esc)">×</button>
        </div>
        <div class="ged-body">${renderEmptyView()}</div>
        <div class="ged-foot">
          <span class="ged-foot-meta">Chưa nạp tệp GEDCOM</span>
          <div class="ged-foot-actions">
            <button type="button" data-ged-action="close">Đóng</button>
          </div>
        </div>
        <input type="file" id="gedHiddenFileInput" accept=".ged,.gedcom,text/plain" hidden>`;
      return;
    }

    const modeBadge =
      options.importTargetMode === 'merge_current'
        ? 'Gộp vào dòng đang mở'
        : options.importTargetMode === 'replace_all'
          ? 'Thay thế toàn bộ'
          : 'Tạo dòng mới';

    const tabContent =
      activeTab === 'fields'
        ? renderFieldsTab(inspection, options, conv)
        : activeTab === 'rules'
          ? renderRulesTab(inspection, options)
          : renderPreviewTab(options, conv);

    el.innerHTML = `
      <div class="ged-head">
        <div>
          <b id="gedcomImportTitle" class="serif ged-title">Nhập GEDCOM (.ged) nâng cao</b>
          <div class="ged-file-strip">
            <span class="ged-file-name" title="${escHtml(filename)}">${escHtml(filename)}</span>
            <span class="ged-meta-sep">·</span>
            <span>GEDCOM ${escHtml(inspection.doc.header.version)} (${escHtml(inspection.doc.header.charset)})</span>
            <span class="ged-meta-sep">·</span>
            <span><b>${inspection.totalIndividuals}</b> cá nhân</span>
            <span class="ged-meta-sep">·</span>
            <span><b>${inspection.totalFamilies}</b> FAM</span>
            <span class="ged-meta-sep">·</span>
            <span><b>${inspection.fields.length}</b> thẻ</span>
            <button type="button" class="ged-link-btn" data-ged-action="changeFile">Đổi tệp</button>
          </div>
        </div>
        <button type="button" class="modal-close-x is-inline" data-ged-action="close" aria-label="Đóng" title="Đóng (Esc)">×</button>
      </div>
      <div class="ged-tabs" role="tablist" aria-label="Các bước nhập GEDCOM">
        <button type="button" role="tab" class="${activeTab === 'fields' ? 'is-active' : ''}" aria-selected="${activeTab === 'fields'}" data-ged-tab="fields">1. Ánh xạ trường (${conv.stats.mappedFieldCount}/${conv.stats.totalFieldCount})</button>
        <button type="button" role="tab" class="${activeTab === 'rules' ? 'is-active' : ''}" aria-selected="${activeTab === 'rules'}" data-ged-tab="rules">2. Quan hệ &amp; Đích nhập</button>
        <button type="button" role="tab" class="${activeTab === 'preview' ? 'is-active' : ''}" aria-selected="${activeTab === 'preview'}" data-ged-tab="preview">3. Xem trước (${conv.stats.mappedPeople} vị)</button>
      </div>
      <div class="ged-body">${tabContent}</div>
      <div class="ged-foot">
        <span class="ged-foot-meta">${escHtml(modeBadge)} · <b>${conv.stats.mappedPeople}</b> vị · <b>${conv.stats.mappedFieldCount}/${conv.stats.totalFieldCount}</b> thẻ đã ánh xạ${conv.warnings.length ? ` · ${conv.warnings.length} lưu ý` : ''}</span>
        <div class="ged-foot-actions">
          <button type="button" data-ged-action="close" ${busy ? 'disabled' : ''}>Hủy</button>
          ${
            activeTab !== 'preview'
              ? `<button type="button" data-ged-tab="preview" ${busy ? 'disabled' : ''}>Xem trước…</button>`
              : ''
          }
          <button type="button" class="pri" data-ged-action="commit" ${busy ? 'disabled' : ''}>${busy ? 'Đang nhập…' : 'Áp dụng ánh xạ & Nhập'}</button>
        </div>
      </div>
      <input type="file" id="gedHiddenFileInput" accept=".ged,.gedcom,text/plain" hidden>`;
  };

  const commitImport = async () => {
    if (!inspection || !options || busy) return;
    const ctx = bridge.getAppContext();
    if (ctx.readOnly) {
      bridge.toast('Đang ở chế độ chỉ xem, không thể nhập dữ liệu', 'err');
      return;
    }
    if (options.importTargetMode === 'merge_current' && (!ctx.currentLineId || ctx.currentLineLocked)) {
      bridge.toast('Dòng hiện tại đang khóa hoặc chưa mở', 'err');
      return;
    }
    busy = true;
    render();
    try {
      const freshResult = convertGedcomWithMapping(inspection, rules, options, {
        existingLineIds: ctx.existingLineIds,
        existingLineNames: ctx.existingLineNames,
        existingPersonIds: ctx.existingPersonIds,
        currentLinePeople: ctx.currentLinePeople,
        targetLineId:
          options.importTargetMode === 'merge_current' && ctx.currentLineId ? ctx.currentLineId : undefined
      });
      const ok = await bridge.onCommit({
        mode: options.importTargetMode,
        result: freshResult,
        options: { ...options },
        filename
      });
      busy = false;
      if (ok) {
        bridge.onClose();
      } else {
        render();
      }
    } catch (err: any) {
      busy = false;
      bridge.toast(err?.message || 'Không thể nhập dữ liệu GEDCOM', 'err');
      render();
    }
  };

  // Delegated event listeners attached once to container
  const onClick = (e: Event) => {
    const target = e.target as HTMLElement | null;
    if (!target) return;

    const tabBtn = target.closest('[data-ged-tab]') as HTMLElement | null;
    if (tabBtn) {
      const next = tabBtn.dataset.gedTab as 'fields' | 'rules' | 'preview';
      if (next && ['fields', 'rules', 'preview'].includes(next)) {
        activeTab = next;
        render();
      }
      return;
    }

    const filterBtn = target.closest('[data-ged-filter]') as HTMLElement | null;
    if (filterBtn) {
      const next = filterBtn.dataset.gedFilter as typeof fieldFilter;
      if (next) {
        fieldFilter = next;
        render();
      }
      return;
    }

    const pageBtn = target.closest('[data-ged-page]') as HTMLElement | null;
    if (pageBtn && !(pageBtn as HTMLButtonElement).disabled) {
      previewPage = Math.max(0, Number(pageBtn.dataset.gedPage) || 0);
      render();
      return;
    }

    const actionBtn = target.closest('[data-ged-action]') as HTMLElement | null;
    if (actionBtn) {
      const act = actionBtn.dataset.gedAction;
      if (act === 'close') {
        if (!busy) bridge.onClose();
      } else if (act === 'pickFile') {
        const input = bridge.container.querySelector('#gedHiddenFileInput') as HTMLInputElement | null;
        input?.click();
      } else if (act === 'changeFile') {
        resetSource();
      } else if (act === 'parsePaste') {
        const ta = bridge.container.querySelector('#gedPasteTextarea') as HTMLTextAreaElement | null;
        pasteDraft = ta?.value || '';
        loadGedcomSource(pasteDraft, 'gedcom-pasted.ged');
      } else if (act === 'clearPaste') {
        pasteDraft = '';
        loadError = '';
        render();
      } else if (act === 'autoMap' && inspection && options) {
        rules = buildDefaultMapping(inspection, 'monastic');
        options.presetId = 'monastic';
        invalidateConversion();
        render();
        bridge.toast('Đã tự động nhận diện ánh xạ trường GEDCOM');
      } else if (act === 'clearAllMap' && inspection && options) {
        rules = inspection.fields.map((f) => ({
          sourceKey: f.key,
          target: f.key === 'NAME' ? 'name' : 'ignore',
          mergeMode: 'first',
          transform: 'auto'
        }));
        options.presetId = 'custom';
        invalidateConversion();
        render();
      } else if (act === 'toggleSavePreset') {
        presetSaveOpen = !presetSaveOpen;
        if (!presetSaveOpen) presetSaveName = '';
        render();
        if (presetSaveOpen) {
          const inp = bridge.container.querySelector('#gedPresetNameInput') as HTMLInputElement | null;
          inp?.focus();
        }
      } else if (act === 'confirmSavePreset' && options) {
        const inp = bridge.container.querySelector('#gedPresetNameInput') as HTMLInputElement | null;
        const name = (inp?.value || presetSaveName || '').trim();
        if (!name) {
          bridge.toast('Hãy nhập tên mẫu ánh xạ trước khi lưu', 'err');
          inp?.focus();
          return;
        }
        try {
          const saved = saveUserPreset(name, rules, options);
          options.presetId = saved.id;
          presetSaveOpen = false;
          presetSaveName = '';
          render();
          bridge.toast(`Đã lưu mẫu ánh xạ “${saved.name}”`);
        } catch (err: any) {
          bridge.toast(err?.message || 'Không lưu được mẫu ánh xạ', 'err');
        }
      } else if (act === 'deletePreset' && options) {
        deleteUserPreset(options.presetId);
        options.presetId = 'custom';
        render();
        bridge.toast('Đã xóa mẫu ánh xạ');
      } else if (act === 'commit') {
        void commitImport();
      }
      return;
    }

    const inspectRow = target.closest('[data-ged-inspect]') as HTMLElement | null;
    if (inspectRow) {
      const xr = inspectRow.dataset.gedInspect || '';
      expandedXref = expandedXref === xr ? '' : xr;
      render();
    }
  };

  const onChange = (e: Event) => {
    const t = e.target as HTMLInputElement | HTMLSelectElement | null;
    if (!t) return;

    if (t.id === 'gedHiddenFileInput') {
      const f = (t as HTMLInputElement).files?.[0];
      if (f) readFile(f);
      (t as HTMLInputElement).value = '';
      return;
    }

    if (!inspection || !options) return;

    if (t.id === 'gedPresetSelect') {
      const pid = t.value;
      if (BUILTIN_PRESETS.some((p) => p.id === pid)) {
        const prevMode = options.importTargetMode;
        const prevLineName = options.lineName;
        options = buildDefaultOptions(inspection, pid, prevMode);
        options.lineName = prevLineName;
        rules = buildDefaultMapping(inspection, pid);
        invalidateConversion();
        render();
      } else {
        const found = loadUserPresets().find((p) => p.id === pid);
        if (found) {
          const applied = applySavedPreset(inspection, found, options);
          rules = applied.rules;
          options = applied.options;
          invalidateConversion();
          render();
          bridge.toast(`Đã áp dụng mẫu “${found.name}” (${applied.matchedCount} thẻ khớp)`);
        }
      }
      return;
    }

    const ruleField = t.dataset.gedField;
    const ruleKey = t.dataset.gedKey;
    if (ruleField && ruleKey) {
      const rule = rules.find((r) => r.sourceKey === ruleKey);
      if (rule) {
        if (ruleField === 'target') {
          const nextTarget = t.value as AppTargetField;
          rule.target = nextTarget;
          const meta = TARGET_META_MAP.get(nextTarget);
          if (meta?.isMulti) rule.mergeMode = 'all_items';
          else if (rule.mergeMode === 'all_items') rule.mergeMode = 'first';
          else if (nextTarget === 'notes' || nextTarget === 'source' || nextTarget === 'notesLabeled' || nextTarget === 'contrib') {
            rule.mergeMode = 'append_newline';
          }
          if (nextTarget === 'monasticEvents' && !rule.eventTypeOverride) {
            const fm = inspection.fields.find((x) => x.key === ruleKey);
            if (fm?.qualifier) rule.eventTypeOverride = fm.qualifier;
          }
        } else if (ruleField === 'mergeMode') {
          rule.mergeMode = t.value as FieldMergeMode;
        } else if (ruleField === 'transform') {
          rule.transform = t.value as FieldTransform;
        } else if (ruleField === 'eventTypeOverride') {
          rule.eventTypeOverride = t.value.trim();
        }
        options.presetId = 'custom';
        invalidateConversion();
        render();
      }
      return;
    }

    if (t.id === 'gedKeepUnmapped' || t.id === 'gedKeepUnmappedRules') {
      options.keepUnmappedInNotes = (t as HTMLInputElement).checked;
      invalidateConversion();
      render();
      return;
    }
    if (t.id === 'gedAutoStays') {
      options.autoAddResiToStays = (t as HTMLInputElement).checked;
      invalidateConversion();
      render();
      return;
    }
    if (t.id === 'gedAutoSources') {
      options.autoImportSources = (t as HTMLInputElement).checked;
      invalidateConversion();
      render();
      return;
    }
    if (t.name === 'gedTargetMode') {
      options.importTargetMode = t.value as ImportTargetMode;
      invalidateConversion();
      render();
      return;
    }
    if (t.id === 'gedDupStrategy') {
      options.duplicateStrategy = t.value as DuplicateStrategy;
      invalidateConversion();
      render();
      return;
    }
    if (t.id === 'gedFamMode') {
      options.familyRelationMode = t.value as FamilyRelationMode;
      options.presetId = 'custom';
      invalidateConversion();
      render();
      return;
    }
    if (t.id === 'gedNameFormat') {
      options.nameFormat = t.value as NameFormatMode;
      options.presetId = 'custom';
      invalidateConversion();
      render();
      return;
    }
    if (t.id === 'gedDateFormat') {
      options.dateFormat = t.value as DateFormatMode;
      options.presetId = 'custom';
      invalidateConversion();
      render();
      return;
    }
    if (t.dataset.gedSex) {
      const k = t.dataset.gedSex as 'M' | 'F' | 'U';
      options.sexMapping[k] = t.value as GenderOutput;
      options.presetId = 'custom';
      invalidateConversion();
      render();
    }
  };

  const onInput = (e: Event) => {
    const t = e.target as HTMLInputElement | HTMLTextAreaElement | null;
    if (!t) return;
    if (t.id === 'gedPasteTextarea') {
      pasteDraft = t.value;
      return;
    }
    if (t.id === 'gedPresetNameInput') {
      presetSaveName = t.value;
      return;
    }
    if (t.id === 'gedLineNameInput' && options) {
      options.lineName = t.value;
      invalidateConversion();
      return;
    }
    if (t.dataset.gedField === 'eventTypeOverride' && t.dataset.gedKey) {
      const rule = rules.find((r) => r.sourceKey === t.dataset.gedKey);
      if (rule) {
        rule.eventTypeOverride = t.value.trim();
        invalidateConversion();
      }
      return;
    }
    if (t.id === 'gedFieldSearch') {
      const pos = t.selectionStart;
      fieldQuery = t.value;
      render();
      const next = bridge.container.querySelector('#gedFieldSearch') as HTMLInputElement | null;
      if (next) {
        next.focus();
        if (pos !== null) next.setSelectionRange(pos, pos);
      }
      return;
    }
    if (t.id === 'gedPreviewSearch') {
      const pos = t.selectionStart;
      previewQuery = t.value;
      previewPage = 0;
      render();
      const next = bridge.container.querySelector('#gedPreviewSearch') as HTMLInputElement | null;
      if (next) {
        next.focus();
        if (pos !== null) next.setSelectionRange(pos, pos);
      }
    }
  };

  const onKeyDown = (e: KeyboardEvent) => {
    const t = e.target as HTMLElement | null;
    if (!t) return;
    if (t.id === 'gedPresetNameInput' && e.key === 'Enter') {
      e.preventDefault();
      const btn = bridge.container.querySelector('[data-ged-action="confirmSavePreset"]') as HTMLButtonElement | null;
      btn?.click();
      return;
    }
    if (t.matches('[data-ged-inspect]') && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      const xr = t.dataset.gedInspect || '';
      expandedXref = expandedXref === xr ? '' : xr;
      render();
    }
  };

  const onDragOver = (e: DragEvent) => {
    const dz = (e.target as HTMLElement | null)?.closest('[data-ged-dropzone]');
    if (!dz) return;
    e.preventDefault();
    dz.classList.add('is-dragover');
  };

  const onDragLeave = (e: DragEvent) => {
    const dz = (e.target as HTMLElement | null)?.closest('[data-ged-dropzone]');
    if (!dz) return;
    dz.classList.remove('is-dragover');
  };

  const onDrop = (e: DragEvent) => {
    const dz = (e.target as HTMLElement | null)?.closest('[data-ged-dropzone]');
    if (!dz) return;
    e.preventDefault();
    dz.classList.remove('is-dragover');
    const f = e.dataTransfer?.files?.[0];
    if (f) readFile(f);
  };

  bridge.container.addEventListener('click', onClick);
  bridge.container.addEventListener('change', onChange);
  bridge.container.addEventListener('input', onInput);
  bridge.container.addEventListener('keydown', onKeyDown);
  bridge.container.addEventListener('dragover', onDragOver);
  bridge.container.addEventListener('dragleave', onDragLeave);
  bridge.container.addEventListener('drop', onDrop);

  return {
    open(params: GedcomModalOpenParams = {}) {
      pendingDefaultMode = params.defaultMode || 'new_line';
      if (params.text && params.text.trim()) {
        loadGedcomSource(params.text, params.filename || 'imported.ged', pendingDefaultMode);
      } else {
        resetSource();
      }
    },
    isBusy: () => busy,
    destroy() {
      bridge.container.removeEventListener('click', onClick);
      bridge.container.removeEventListener('change', onChange);
      bridge.container.removeEventListener('input', onInput);
      bridge.container.removeEventListener('keydown', onKeyDown);
      bridge.container.removeEventListener('dragover', onDragOver);
      bridge.container.removeEventListener('dragleave', onDragLeave);
      bridge.container.removeEventListener('drop', onDrop);
    }
  };
}

export const TTGedcomImport = {
  isGedcomText,
  parseGedcomDocument,
  inspectGedcomIndividuals,
  buildDefaultOptions,
  buildDefaultMapping,
  formatGedcomName,
  formatGedcomDate,
  normalizeRankValue,
  normalizeDegreeValue,
  convertGedcomWithMapping,
  mergeIntoExistingLineage,
  loadUserPresets,
  saveUserPreset,
  deleteUserPreset,
  applySavedPreset,
  createGedcomImportController,
  APP_TARGET_FIELDS,
  BUILTIN_PRESETS,
  PRESET_STORAGE_KEY
};

if (typeof window !== 'undefined') {
  (window as any).TTGedcomImport = TTGedcomImport;
}
