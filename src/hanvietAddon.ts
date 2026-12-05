import { ConverterFactory } from 'opencc-js/core';
import fromCn from 'opencc-js/from/cn';
import toCn from 'opencc-js/to/cn';
import { convert as convertPinyin, pinyin as toPinyin } from 'pinyin-pro';
import { getAllHanvietsOfChar, getHanviet, hanvietData } from 'hanviet-pinyin-words';

export type LookupMode = 'auto' | 'hanzi' | 'hanviet' | 'pinyin';
export type ResolvedMode = 'hanzi' | 'hanviet' | 'pinyin';

export interface CharBreakdown {
  char: string;
  trad: string;
  simp: string;
  pinyinSymbol: string;
  pinyinNum: string;
  contextualHanviet: string;
  allHanviets: string[];
  allPinyins: string[];
  known: boolean;
}

export interface ReverseCandidate {
  trad: string;
  simp: string;
  pinyinSymbol: string;
  pinyinNum: string;
  matchedHanviet: string;
  allHanviets: string[];
  allPinyins: string[];
  exactMatch: boolean;
  score: number;
}

export interface SyllableMatchGroup {
  token: string;
  candidates: ReverseCandidate[];
}

export interface HanVietLookupResult {
  query: string;
  detectedMode: ResolvedMode;
  ambiguousAltMode: 'hanviet' | 'pinyin' | null;
  traditional: string;
  simplified: string;
  pinyinSymbol: string;
  pinyinNum: string;
  hanviet: string;
  chars: CharBreakdown[];
  syllables: SyllableMatchGroup[];
}

const cn2t = ConverterFactory(...(fromCn as Parameters<typeof ConverterFactory>));
const t2cn = ConverterFactory(...(toCn as Parameters<typeof ConverterFactory>));

const HANZI_CHAR_RE = /[\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF]/;
// Characters/diacritics that appear in Vietnamese but NOT in Mandarin Pinyin.
const VI_EXCLUSIVE_RE = /[ăâđêôơưĂÂĐÊÔƠƯảãạắằẳẵặấầẩẫậẻẽẹềếểễệỉĩịỏõọồốổỗộờớởỡợủũụừứửữựỷỹỵý]/i;
// Tone marks that appear in Mandarin Pinyin (macron, caron, umlaut) and NOT in Vietnamese.
const PINYIN_EXCLUSIVE_MARK_RE = /[āǎēěīǐōǒūǔǖǘǚǜü]/i;
const PINYIN_MARK_RE = /[āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜü]/i;
const PINYIN_NUM_TOKEN_RE = /\b[a-zvü:]+[1-5]\b/i;

// High-frequency characters across Buddhist lineage, temples, titles, and Vietnamese names.
const PRIORITY_CHARS =
  '釋明心傳承法佛禪道淨覺慧德智仁義禮信福壽安寧光廣普圓通空海山雲月日天地春秋冬夏林泉寺庵堂院宗祖師弟子和尚尼僧比丘大小上中下前後左右東西南北金木水火土一二三四五六七八九十百千萬億' +
  '元清妙蓮華嚴經律論戒定觀音地藏彌陀藥文殊普賢如來尊聖賢王陳阮黎黃范武潘張吳胡楊鄧丁杜周劉鄭謝蔡許曾蕭馬朱郭何高羅梁宋唐韓馮董程曹袁傅沈盧蔣蘇魏呂任姜姚譚廖陸汪田石熊白孟秦江邱侯邵尹段雷史龍賀陶毛顧龔洪余戴夏鍾方崔康葉錢湯薛易常賴韋喬殷麥莊' +
  '國文忠孝誠正修齊治平生老病死長住持開方丈居士沙彌優婆塞夷名號字諱俗世系派枝房脈代世祖考妣靈塔碑銘記錄志譜傳略行狀功德慈悲喜捨般若波羅蜜多菩提薩埵阿彌陀迦牟尼達摩祖庭寶殿講堂漢語音譯古今繁簡體典辭詞';

const PRIORITY_RANK = new Map<string, number>();
Array.from(PRIORITY_CHARS).forEach((ch, idx) => {
  if (!PRIORITY_RANK.has(ch)) PRIORITY_RANK.set(ch, idx);
});

const OLD_TO_NEW_VI_PAIRS: ReadonlyArray<readonly [RegExp, string]> = [
  [/oà/g, 'òa'],
  [/oá/g, 'óa'],
  [/oả/g, 'ỏa'],
  [/oã/g, 'õa'],
  [/oạ/g, 'ọa'],
  [/oè/g, 'òe'],
  [/oé/g, 'óe'],
  [/oẻ/g, 'ỏe'],
  [/oẽ/g, 'õe'],
  [/oẹ/g, 'ọe'],
  [/uỳ/g, 'ùy'],
  [/uý/g, 'úy'],
  [/uỷ/g, 'ủy'],
  [/uỹ/g, 'ũy'],
  [/uỵ/g, 'ụy'],
];

export function canonicalVi(input: string): string {
  let out = String(input || '').trim().normalize('NFC').toLowerCase();
  for (const [pattern, replacement] of OLD_TO_NEW_VI_PAIRS) {
    out = out.replace(pattern, replacement);
  }
  return out;
}

export function foldVi(input: string): string {
  return canonicalVi(input)
    .replace(/đ/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .normalize('NFC');
}

export function normalizePinyinNumKey(py: string): string {
  return String(py || '')
    .trim()
    .toLowerCase()
    .replace(/ü/g, 'u:')
    .replace(/v/g, 'u:');
}

export function foldPinyinKey(py: string): string {
  return String(py || '')
    .trim()
    .toLowerCase()
    .replace(/u:/g, 'u')
    .replace(/[üǖǘǚǜ]/g, 'u')
    .replace(/v/g, 'u')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[1-5]/g, '')
    .normalize('NFC');
}

function formatPinyinSymbolSafe(pyNum: string): string {
  if (!pyNum || pyNum === '*') return '';
  const withV = pyNum.replace(/u:/g, 'ü');
  try {
    return convertPinyin(withV);
  } catch {
    return withV;
  }
}

interface DictEntry {
  trad: string;
  simp: string;
  allHanviets: string[];
  allPinyinsNum: string[];
  allPinyinsSym: string[];
  basePriority: number;
}

interface ReverseIndices {
  entriesByTrad: Map<string, DictEntry>;
  hvExact: Map<string, Array<{ entry: DictEntry; hv: string; isPrimary: boolean }>>;
  hvFold: Map<string, Array<{ entry: DictEntry; hv: string; isPrimary: boolean }>>;
  pyNum: Map<string, Array<{ entry: DictEntry; pyNum: string; pySym: string }>>;
  pyFold: Map<string, Array<{ entry: DictEntry; pyNum: string; pySym: string }>>;
}

let cachedIndices: ReverseIndices | null = null;

function computeBasePriority(trad: string, simp: string, hvCount: number): number {
  const rank = PRIORITY_RANK.get(trad);
  let score = rank !== undefined ? 2000 - rank : 0;
  const cp = trad.codePointAt(0) || 0;
  if (cp >= 0x4e00 && cp <= 0x9fff) score += 200;
  if (cn2t(simp) === trad) score += 120;
  if (hvCount > 0) score += Math.max(0, 20 - hvCount * 3);
  return score;
}

function ensureIndices(): ReverseIndices {
  if (cachedIndices) return cachedIndices;

  const entriesByTrad = new Map<string, DictEntry>();
  const hvExact = new Map<string, Array<{ entry: DictEntry; hv: string; isPrimary: boolean }>>();
  const hvFold = new Map<string, Array<{ entry: DictEntry; hv: string; isPrimary: boolean }>>();
  const pyNum = new Map<string, Array<{ entry: DictEntry; pyNum: string; pySym: string }>>();
  const pyFold = new Map<string, Array<{ entry: DictEntry; pyNum: string; pySym: string }>>();

  for (const trad of Object.keys(hanvietData)) {
    const pyMap = hanvietData[trad];
    const simp = t2cn(trad);
    const hvSet: string[] = [];
    const pyNumList: string[] = [];
    const pySymList: string[] = [];

    const rawKeys = Object.keys(pyMap);
    for (const key of rawKeys) {
      const hvs = pyMap[key] || [];
      for (const hv of hvs) {
        if (hv && !hvSet.includes(hv)) hvSet.push(hv);
      }
      if (key === '*') {
        const autoNum = toPinyin(trad, { toneType: 'num', type: 'array' })[0] || '';
        const autoSym = toPinyin(trad, { toneType: 'symbol', type: 'array' })[0] || '';
        if (autoNum) pyNumList.push(normalizePinyinNumKey(autoNum));
        if (autoSym) pySymList.push(autoSym);
      } else if (hvs.length > 0) {
        pyNumList.push(key);
        pySymList.push(formatPinyinSymbolSafe(key));
      }
    }

    if (!hvSet.length) continue;

    const entry: DictEntry = {
      trad,
      simp,
      allHanviets: hvSet,
      allPinyinsNum: [...new Set(pyNumList)],
      allPinyinsSym: [...new Set(pySymList)],
      basePriority: computeBasePriority(trad, simp, hvSet.length),
    };
    entriesByTrad.set(trad, entry);

    hvSet.forEach((hv, idx) => {
      const isPrimary = idx === 0;
      const exactKey = canonicalVi(hv);
      if (exactKey) {
        const list = hvExact.get(exactKey) || [];
        list.push({ entry, hv, isPrimary });
        hvExact.set(exactKey, list);
      }
      const foldKey = foldVi(hv);
      if (foldKey) {
        const list = hvFold.get(foldKey) || [];
        list.push({ entry, hv, isPrimary });
        hvFold.set(foldKey, list);
      }
    });

    entry.allPinyinsNum.forEach((pNum, idx) => {
      const pSym = entry.allPinyinsSym[idx] || formatPinyinSymbolSafe(pNum);
      const exactPy = normalizePinyinNumKey(pNum);
      if (exactPy) {
        const list = pyNum.get(exactPy) || [];
        list.push({ entry, pyNum: pNum, pySym: pSym });
        pyNum.set(exactPy, list);
      }
      const foldPy = foldPinyinKey(pNum);
      if (foldPy) {
        const list = pyFold.get(foldPy) || [];
        list.push({ entry, pyNum: pNum, pySym: pSym });
        pyFold.set(foldPy, list);
      }
    });
  }

  cachedIndices = { entriesByTrad, hvExact, hvFold, pyNum, pyFold };
  return cachedIndices;
}

function getContextualHvForChar(tradChar: string, pinyinNum: string): string {
  const normPy = normalizePinyinNumKey(pinyinNum);
  if (Object.prototype.hasOwnProperty.call(hanvietData, tradChar)) {
    try {
      const hv = getHanviet(tradChar, [normPy || '']);
      if (hv && hv !== '_') return hv;
    } catch {
      // Fallback below if length or reading differs.
    }
    const all = getAllHanvietsOfChar(tradChar);
    if (all.length) return all.join(', ');
  }
  return '';
}

export function analyzeHanziText(rawInput: string): HanVietLookupResult {
  const idx = ensureIndices();
  const query = String(rawInput || '').trim();
  const traditional = cn2t(query);
  const simplified = t2cn(traditional);

  const tradChars = Array.from(traditional);
  const pySymArr = toPinyin(traditional, { toneType: 'symbol', type: 'array', nonZh: 'consecutive' });
  const pyNumArr = toPinyin(traditional, { toneType: 'num', type: 'array', nonZh: 'consecutive' });

  // Build per-character Pinyin aligned with tradChars using single-char fallback when nonZh groups occur.
  const alignedSym = tradChars.length === pySymArr.length
    ? pySymArr
    : tradChars.map((ch) => (HANZI_CHAR_RE.test(ch) ? toPinyin(ch, { toneType: 'symbol' }) : ch));
  const alignedNum = tradChars.length === pyNumArr.length
    ? pyNumArr
    : tradChars.map((ch) => (HANZI_CHAR_RE.test(ch) ? toPinyin(ch, { toneType: 'num' }) : ch));

  const simpChars = Array.from(simplified);
  const chars: CharBreakdown[] = [];
  const hvOutParts: string[] = [];
  const pySymParts: string[] = [];
  const pyNumParts: string[] = [];

  for (let i = 0; i < tradChars.length; i++) {
    const trad = tradChars[i];
    const simp = simpChars[i] ?? t2cn(trad);
    const isHan = HANZI_CHAR_RE.test(trad);
    const pSym = alignedSym[i] || '';
    const pNum = normalizePinyinNumKey(alignedNum[i] || '');

    if (!isHan) {
      if (trad.trim()) {
        hvOutParts.push(trad);
        pySymParts.push(trad);
        pyNumParts.push(trad);
      }
      continue;
    }

    const entry = idx.entriesByTrad.get(trad) || idx.entriesByTrad.get(simp);
    const contextual = getContextualHvForChar(trad, pNum);
    const primaryContextHv = contextual ? contextual.split(',')[0].trim() : '';
    const allHanviets = entry ? entry.allHanviets : getAllHanvietsOfChar(trad);
    const allPinyins = entry ? entry.allPinyinsSym : (pSym ? [pSym] : []);

    hvOutParts.push(primaryContextHv || allHanviets[0] || '?');
    pySymParts.push(pSym || allPinyins[0] || '');
    pyNumParts.push(pNum || '');

    chars.push({
      char: trad,
      trad,
      simp,
      pinyinSymbol: pSym,
      pinyinNum: pNum,
      contextualHanviet: contextual,
      allHanviets,
      allPinyins,
      known: !!(contextual || allHanviets.length),
    });
  }

  return {
    query,
    detectedMode: 'hanzi',
    ambiguousAltMode: null,
    traditional,
    simplified,
    pinyinSymbol: pySymParts.filter(Boolean).join(' ').replace(/\s+([,.;:!?])/g, '$1'),
    pinyinNum: pyNumParts.filter(Boolean).join(' ').replace(/\s+([,.;:!?])/g, '$1'),
    hanviet: hvOutParts.filter(Boolean).join(' ').replace(/\s+([,.;:!?])/g, '$1'),
    chars,
    syllables: [],
  };
}

function splitSyllableTokens(rawInput: string): string[] {
  return String(rawInput || '')
    .trim()
    .split(/[\s,.;:!?/\\|·•\-–—]+/)
    .map((t) => t.trim())
    .filter(Boolean);
}

function dedupeAndSortCandidates(raw: ReverseCandidate[]): ReverseCandidate[] {
  const bestByTrad = new Map<string, ReverseCandidate>();
  for (const item of raw) {
    const existing = bestByTrad.get(item.trad);
    if (!existing || item.score > existing.score) {
      bestByTrad.set(item.trad, item);
    }
  }
  return Array.from(bestByTrad.values())
    .sort((a, b) => b.score - a.score || a.trad.localeCompare(b.trad))
    .slice(0, 36);
}

function lookupHanVietTokens(tokens: string[]): SyllableMatchGroup[] {
  const idx = ensureIndices();
  return tokens.map((token) => {
    const exactKey = canonicalVi(token);
    const foldKey = foldVi(token);
    const exactMatches = idx.hvExact.get(exactKey) || [];
    const foldMatches = idx.hvFold.get(foldKey) || [];

    const combined: ReverseCandidate[] = [];
    for (const m of exactMatches) {
      combined.push({
        trad: m.entry.trad,
        simp: m.entry.simp,
        pinyinSymbol: m.entry.allPinyinsSym[0] || '',
        pinyinNum: m.entry.allPinyinsNum[0] || '',
        matchedHanviet: m.hv,
        allHanviets: m.entry.allHanviets,
        allPinyins: m.entry.allPinyinsSym,
        exactMatch: true,
        score: m.entry.basePriority + 10000 + (m.isPrimary ? 800 : 0),
      });
    }
    if (!exactMatches.length || exactKey === foldKey) {
      for (const m of foldMatches) {
        combined.push({
          trad: m.entry.trad,
          simp: m.entry.simp,
          pinyinSymbol: m.entry.allPinyinsSym[0] || '',
          pinyinNum: m.entry.allPinyinsNum[0] || '',
          matchedHanviet: m.hv,
          allHanviets: m.entry.allHanviets,
          allPinyins: m.entry.allPinyinsSym,
          exactMatch: false,
          score: m.entry.basePriority + 2000 + (m.isPrimary ? 400 : 0),
        });
      }
    }

    return {
      token,
      candidates: dedupeAndSortCandidates(combined),
    };
  });
}

function lookupPinyinTokens(tokens: string[]): SyllableMatchGroup[] {
  const idx = ensureIndices();
  return tokens.map((token) => {
    let numKey = '';
    if (/[1-5]$/.test(token)) {
      numKey = normalizePinyinNumKey(token);
    } else if (PINYIN_MARK_RE.test(token)) {
      try {
        numKey = normalizePinyinNumKey(convertPinyin(token, { format: 'symbolToNum' }));
      } catch {
        numKey = '';
      }
    }
    const foldKey = foldPinyinKey(token);
    const exactMatches = numKey ? idx.pyNum.get(numKey) || [] : [];
    const foldMatches = idx.pyFold.get(foldKey) || [];

    const combined: ReverseCandidate[] = [];
    for (const m of exactMatches) {
      combined.push({
        trad: m.entry.trad,
        simp: m.entry.simp,
        pinyinSymbol: m.pySym,
        pinyinNum: m.pyNum,
        matchedHanviet: m.entry.allHanviets[0] || '',
        allHanviets: m.entry.allHanviets,
        allPinyins: m.entry.allPinyinsSym,
        exactMatch: true,
        score: m.entry.basePriority + 10000,
      });
    }
    if (!exactMatches.length) {
      for (const m of foldMatches) {
        combined.push({
          trad: m.entry.trad,
          simp: m.entry.simp,
          pinyinSymbol: m.pySym,
          pinyinNum: m.pyNum,
          matchedHanviet: m.entry.allHanviets[0] || '',
          allHanviets: m.entry.allHanviets,
          allPinyins: m.entry.allPinyinsSym,
          exactMatch: false,
          score: m.entry.basePriority + 2000,
        });
      }
    }

    return {
      token,
      candidates: dedupeAndSortCandidates(combined),
    };
  });
}

export function composeFromSyllables(
  syllables: SyllableMatchGroup[],
  selectedIndices: number[] = [],
  detectedMode: ResolvedMode = 'hanviet',
  query = '',
  ambiguousAltMode: 'hanviet' | 'pinyin' | null = null,
): HanVietLookupResult {
  const composedTradChars: string[] = [];
  const fallbackHv: string[] = [];

  syllables.forEach((group, idx) => {
    const selIdx = selectedIndices[idx] ?? 0;
    const cand = group.candidates[selIdx] || group.candidates[0];
    if (cand) {
      composedTradChars.push(cand.trad);
      fallbackHv.push(cand.matchedHanviet || group.token);
    } else {
      composedTradChars.push(group.token);
      fallbackHv.push(group.token);
    }
  });

  const hasAnyHanzi = composedTradChars.some((ch) => HANZI_CHAR_RE.test(ch));
  if (!hasAnyHanzi) {
    return {
      query,
      detectedMode,
      ambiguousAltMode,
      traditional: '',
      simplified: '',
      pinyinSymbol: '',
      pinyinNum: '',
      hanviet: query,
      chars: [],
      syllables,
    };
  }

  const joinedTrad = composedTradChars.join('');
  const analyzed = analyzeHanziText(joinedTrad);
  return {
    ...analyzed,
    query,
    detectedMode,
    ambiguousAltMode,
    hanviet: detectedMode === 'hanviet' ? fallbackHv.join(' ') : analyzed.hanviet,
    syllables,
  };
}

export function detectLookupMode(rawInput: string, requestedMode: LookupMode = 'auto'): {
  mode: ResolvedMode;
  ambiguousAltMode: 'hanviet' | 'pinyin' | null;
} {
  if (requestedMode !== 'auto') {
    return { mode: requestedMode, ambiguousAltMode: null };
  }
  const text = String(rawInput || '').trim();
  if (!text) return { mode: 'hanviet', ambiguousAltMode: null };
  if (HANZI_CHAR_RE.test(text)) return { mode: 'hanzi', ambiguousAltMode: null };
  if (VI_EXCLUSIVE_RE.test(text)) return { mode: 'hanviet', ambiguousAltMode: null };
  if (PINYIN_EXCLUSIVE_MARK_RE.test(text) || PINYIN_NUM_TOKEN_RE.test(text)) {
    return { mode: 'pinyin', ambiguousAltMode: null };
  }

  // Shared acute/grave marks (á à é è í ì ó ò ú ù) or plain ASCII: score exact matches first, then folded hits.
  const tokens = splitSyllableTokens(text);
  const hvGroups = lookupHanVietTokens(tokens);
  const pyGroups = lookupPinyinTokens(tokens);
  const hvExactHits = hvGroups.filter((g) => g.candidates.some((c) => c.exactMatch)).length;
  const pyExactHits = pyGroups.filter((g) => g.candidates.some((c) => c.exactMatch)).length;
  const hvHits = hvGroups.filter((g) => g.candidates.length > 0).length;
  const pyHits = pyGroups.filter((g) => g.candidates.length > 0).length;

  if (PINYIN_MARK_RE.test(text)) {
    if (pyExactHits > hvExactHits || (pyHits > hvHits && pyExactHits >= hvExactHits)) {
      return { mode: 'pinyin', ambiguousAltMode: hvHits > 0 ? 'hanviet' : null };
    }
    if (hvExactHits > pyExactHits) {
      return { mode: 'hanviet', ambiguousAltMode: pyHits > 0 ? 'pinyin' : null };
    }
  }

  if (pyHits > hvHits) {
    return { mode: 'pinyin', ambiguousAltMode: hvHits > 0 ? 'hanviet' : null };
  }
  return { mode: 'hanviet', ambiguousAltMode: pyHits > 0 ? 'pinyin' : null };
}

export function lookupHanViet(
  rawInput: string,
  requestedMode: LookupMode = 'auto',
  selectedIndices: number[] = [],
): HanVietLookupResult {
  const query = String(rawInput || '').trim();
  if (!query) {
    return {
      query: '',
      detectedMode: requestedMode === 'auto' ? 'hanviet' : requestedMode,
      ambiguousAltMode: null,
      traditional: '',
      simplified: '',
      pinyinSymbol: '',
      pinyinNum: '',
      hanviet: '',
      chars: [],
      syllables: [],
    };
  }

  const { mode, ambiguousAltMode } = detectLookupMode(query, requestedMode);
  if (mode === 'hanzi') {
    return analyzeHanziText(query);
  }

  const tokens = splitSyllableTokens(query);
  const syllables = mode === 'pinyin' ? lookupPinyinTokens(tokens) : lookupHanVietTokens(tokens);
  return composeFromSyllables(syllables, selectedIndices, mode, query, ambiguousAltMode);
}

declare global {
  interface Window {
    TTHanViet?: {
      lookup: typeof lookupHanViet;
      compose: typeof composeFromSyllables;
      analyzeHanzi: typeof analyzeHanziText;
      getStats: () => { charCount: number };
    };
  }
}

if (typeof window !== 'undefined') {
  window.TTHanViet = {
    lookup: lookupHanViet,
    compose: composeFromSyllables,
    analyzeHanzi: analyzeHanziText,
    getStats: () => ({ charCount: ensureIndices().entriesByTrad.size }),
  };
}
