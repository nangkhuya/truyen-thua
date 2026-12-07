import * as d3 from 'd3';

export interface NetworkStay {
  temple?: string;
  role?: string;
  from?: string;
  to?: string;
  isAbbot?: boolean;
}

export interface NetworkEvent {
  type?: string;
  temple?: string;
  from?: string;
  to?: string;
}

export interface NetworkPerson {
  id: string;
  name?: string;
  secular?: string;
  gender?: string;
  rank?: string;
  teacher?: string;
  generation?: number;
  born?: string;
  died?: string;
  place?: string;
  role?: string;
  sect?: string;
  successorDisciple?: string;
  dharmaExpansionDisciples?: string[];
  templeStays?: NetworkStay[];
  monasticEvents?: NetworkEvent[];
  links?: Array<{ t?: string; to?: string }>;
}

export interface NetworkPlace {
  id?: string;
  name?: string;
  kind?: string;
  address?: string;
  area?: string;
  foundedYear?: string;
  founder?: string;
  lat?: number | string | null;
  lon?: number | string | null;
}

export interface NetworkLineInput {
  id: string;
  name?: string;
  people?: NetworkPerson[];
  places?: NetworkPlace[];
  temples?: NetworkPlace[];
  hermitages?: NetworkPlace[];
  locked?: boolean;
}

export type NetworkScopeMode = 'auto' | 'all-lines' | 'branches';
export type NetworkViewMode = 'network' | 'matrix';
export type NetworkDensityFilter = 'all' | 'multi-member' | 'hubs-only';
export type NetworkKindFilter = 'all' | 'temple' | 'hermitage';
export type MatrixSortMode = 'weight' | 'lineages' | 'name';

export interface LineageNetworkBuildOptions {
  scope?: NetworkScopeMode;
  activeLineId?: string;
  kindFilter?: NetworkKindFilter;
  densityFilter?: NetworkDensityFilter;
  query?: string;
  minGen?: number | null;
  maxGen?: number | null;
}

export interface MemberRef {
  id: string;
  name: string;
  displayName: string;
  lineId: string;
  lineName: string;
  branchId: string;
  branchLabel: string;
  gen: number;
  isAbbot: boolean;
  role: string;
  stayCount: number;
  canOpen: boolean;
}

export interface LineageGroupNode {
  id: string;
  groupId: string;
  label: string;
  shortLabel: string;
  color: string;
  lineId: string;
  memberCount: number;
  templeCount: number;
  totalTies: number;
  abbotCount: number;
  minGen: number | null;
  maxGen: number | null;
}

export interface TempleLineageBreakdown {
  groupId: string;
  label: string;
  color: string;
  memberCount: number;
  abbotCount: number;
  stayCount: number;
}

export interface TempleNode {
  id: string;
  key: string;
  name: string;
  kind: 'temple' | 'hermitage';
  address: string;
  area: string;
  foundedYear: string;
  founder: string;
  placeId: string;
  lineId: string;
  memberCount: number;
  abbotCount: number;
  stayCount: number;
  lineageCount: number;
  weight: number;
  isHub: boolean;
  connectedLineages: TempleLineageBreakdown[];
  members: MemberRef[];
}

export interface LineageTempleLink {
  id: string;
  sourceId: string;
  targetId: string;
  lineageId: string;
  lineageLabel: string;
  lineageColor: string;
  templeId: string;
  templeKey: string;
  templeName: string;
  templeKind: 'temple' | 'hermitage';
  memberCount: number;
  abbotCount: number;
  stayCount: number;
  weight: number;
  isBridge: boolean;
  minGen: number | null;
  maxGen: number | null;
  members: MemberRef[];
}

export interface TempleBridgeLink {
  id: string;
  sourceId: string;
  targetId: string;
  sourceName: string;
  targetName: string;
  count: number;
  samples: string[];
}

export interface LineageNetworkStats {
  lineageCount: number;
  templeCount: number;
  hermitageCount: number;
  edgeCount: number;
  totalTies: number;
  densityPct: number;
  hubCount: number;
  topHub: TempleNode | null;
  maxEdgeWeight: number;
  totalPeopleWithTemples: number;
}

export interface LineageNetworkDataset {
  resolvedScope: 'all-lines' | 'branches';
  availableLineCount: number;
  activeLineId: string;
  activeLineName: string;
  lineages: LineageGroupNode[];
  temples: TempleNode[];
  links: LineageTempleLink[];
  templeBridges: TempleBridgeLink[];
  matrix: {
    rows: LineageGroupNode[];
    cols: TempleNode[];
    cells: Record<string, LineageTempleLink>;
    maxWeight: number;
  };
  stats: LineageNetworkStats;
}

export interface LineageNetworkCallbacks {
  onOpenPerson?: (personId: string, lineId: string) => void;
  onOpenTempleHistory?: (templeName: string, placeId: string) => void;
  onOpenTempleAbbots?: (templeName: string, placeId: string) => void;
  onSwitchLine?: (lineId: string) => void;
  t?: (key: string) => string;
}

export interface LineageNetworkMountPayload {
  lines: NetworkLineInput[];
  activeLineId: string;
  initialScope?: NetworkScopeMode;
  initialView?: NetworkViewMode;
  stateStore?: LineageNetworkUiState;
}

export interface LineageNetworkUiState {
  scope: NetworkScopeMode;
  view: NetworkViewMode;
  densityFilter: NetworkDensityFilter;
  kindFilter: NetworkKindFilter;
  query: string;
  showContours: boolean;
  showTempleBridges: boolean;
  matrixSort: MatrixSortMode;
  selectedNodeId: string;
  selectedCellKey: string;
}

export interface LineageNetworkHandle {
  destroy: () => void;
  getState: () => LineageNetworkUiState;
}

const LINEAGE_PALETTE = [
  '#4f6b55',
  '#b97d10',
  '#2f6f76',
  '#8c5339',
  '#4e6586',
  '#7d5478',
  '#677a38',
  '#9e4b52',
  '#3e7b6b',
  '#8a6f2e',
];

function normalizeText(value: unknown): string {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function canonicalTempleKey(rawName: unknown): string {
  const cleaned = String(rawName ?? '')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/\s+/g, ' ')
    .replace(/[.,;:]+$/g, '')
    .trim();
  if (!cleaned) return '';
  const norm = normalizeText(cleaned).replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!norm) return '';
  const stripped = norm
    .replace(/^(?:to dinh|sac tu|thien vien|tu vien|tinh xa|tinh that|niem phat duong|chua|npd|am)\s+/, '')
    .trim();
  return stripped || norm;
}

function cleanTempleDisplayName(rawName: unknown): string {
  return String(rawName ?? '')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/\s+/g, ' ')
    .replace(/[.,;:]+$/g, '')
    .trim();
}

function inferTempleKind(name: string, explicitKind?: string): 'temple' | 'hermitage' {
  if (explicitKind === 'hermitage') return 'hermitage';
  if (explicitKind === 'temple') return 'temple';
  const norm = normalizeText(name);
  if (/^(tinh that|niem phat duong|npd|am)\b/.test(norm)) return 'hermitage';
  return 'temple';
}

function extractPersonTemples(p: NetworkPerson): Array<{
  name: string;
  key: string;
  isAbbot: boolean;
  role: string;
  stays: number;
}> {
  const byKey = new Map<
    string,
    { name: string; key: string; isAbbot: boolean; role: string; stays: number }
  >();

  const register = (rawName: unknown, role: string, isAbbot: boolean, incStay: boolean) => {
    const name = cleanTempleDisplayName(rawName);
    const key = canonicalTempleKey(name);
    if (!name || !key) return;
    const prev = byKey.get(key);
    if (!prev) {
      byKey.set(key, {
        name,
        key,
        isAbbot,
        role: role.trim(),
        stays: incStay ? 1 : 0,
      });
    } else {
      prev.isAbbot = prev.isAbbot || isAbbot;
      if (!prev.role && role.trim()) prev.role = role.trim();
      if (incStay) prev.stays += 1;
    }
  };

  if (Array.isArray(p.templeStays)) {
    p.templeStays.forEach((st) => {
      const roleStr = String(st?.role || '').trim();
      const abbot = Boolean(st?.isAbbot) || /trụ\s*trì|viện\s*chủ|phương\s*trượng/i.test(roleStr);
      register(st?.temple, roleStr, abbot, true);
    });
  }

  if (Array.isArray(p.monasticEvents)) {
    p.monasticEvents.forEach((ev) => {
      const evType = String(ev?.type || '').trim();
      const abbot = /trụ\s*trì|khai\s*sơn/i.test(evType);
      register(ev?.temple, evType, abbot, true);
    });
  }

  if (p.place && String(p.place).trim()) {
    const roleStr = String(p.role || '').trim();
    const abbot = /trụ\s*trì|viện\s*chủ|phương\s*trượng/i.test(roleStr);
    register(p.place, roleStr, abbot, byKey.size === 0);
  }

  return [...byKey.values()].map((item) => ({
    ...item,
    stays: Math.max(1, item.stays),
  }));
}

function computePersonGenerations(people: NetworkPerson[]): Map<string, number> {
  const byId = new Map(people.map((p) => [String(p.id), p]));
  const genMap = new Map<string, number>();

  const resolveGen = (p: NetworkPerson): number => {
    const id = String(p.id);
    if (genMap.has(id)) return genMap.get(id)!;
    if (Number.isFinite(Number(p.generation)) && Number(p.generation) >= 1) {
      const g = Math.floor(Number(p.generation));
      genMap.set(id, g);
      return g;
    }
    let depth = 1;
    let curP: NetworkPerson | undefined = p;
    const seen = new Set<string>();
    while (curP?.teacher && byId.has(String(curP.teacher)) && !seen.has(String(curP.id))) {
      seen.add(String(curP.id));
      curP = byId.get(String(curP.teacher));
      depth += 1;
    }
    genMap.set(id, depth);
    return depth;
  };

  people.forEach(resolveGen);
  return genMap;
}

function shortLabel(text: string, max = 22): string {
  const clean = String(text || '').trim();
  if (clean.length <= max) return clean;
  return clean.slice(0, max - 1).trimEnd() + '…';
}

function partitionLineBranches(
  line: NetworkLineInput
): Array<{ groupId: string; label: string; people: NetworkPerson[] }> {
  const people = Array.isArray(line.people) ? line.people : [];
  if (!people.length) return [];

  const byId = new Map(people.map((p) => [String(p.id), p]));
  const children = new Map<string, NetworkPerson[]>();
  people.forEach((p) => {
    const tid = p.teacher ? String(p.teacher) : '';
    if (tid && byId.has(tid)) {
      if (!children.has(tid)) children.set(tid, []);
      children.get(tid)!.push(p);
    }
  });

  const roots = people.filter((p) => !p.teacher || !byId.has(String(p.teacher)));
  const branchRootIds = new Set<string>(roots.map((r) => String(r.id)));

  // Identify explicit branch founders (Khai son / Dharma expansion)
  people.forEach((p) => {
    const pid = String(p.id);
    const hasKids = (children.get(pid)?.length || 0) > 0;
    if (hasKids && /khai\s*sơn/i.test(String(p.role || ''))) {
      branchRootIds.add(pid);
    }
    if (Array.isArray(p.dharmaExpansionDisciples)) {
      p.dharmaExpansionDisciples.forEach((cid) => {
        if (byId.has(String(cid))) branchRootIds.add(String(cid));
      });
    }
    if (Array.isArray(p.links)) {
      p.links.forEach((l) => {
        if (l?.t === 'Khai sơn nhánh' && l.to && byId.has(String(l.to))) {
          branchRootIds.add(String(l.to));
        }
      });
    }
  });

  // If single founder, elevate direct disciples who have descendants (or multiple children) into named branches
  if (branchRootIds.size <= 1 && roots.length === 1) {
    const rootChildren = children.get(String(roots[0].id)) || [];
    const withDescendants = rootChildren.filter((c) => (children.get(String(c.id))?.length || 0) > 0);
    const toElevate = withDescendants.length >= 2 ? withDescendants : rootChildren;
    if (toElevate.length >= 2) {
      toElevate.slice(0, 10).forEach((c) => branchRootIds.add(String(c.id)));
    }
  }

  // Group people to nearest branch root
  const branchMembers = new Map<string, NetworkPerson[]>();
  branchRootIds.forEach((id) => branchMembers.set(id, []));

  people.forEach((p) => {
    let curP: NetworkPerson | undefined = p;
    let guard = 0;
    let assignedId = '';
    while (curP && guard++ <= people.length + 2) {
      const cid = String(curP.id);
      if (branchRootIds.has(cid)) {
        assignedId = cid;
        break;
      }
      const tid: string = curP.teacher ? String(curP.teacher) : '';
      curP = tid ? byId.get(tid) : undefined;
    }
    if (!assignedId) {
      assignedId = [...branchRootIds][0] || String(p.id);
      if (!branchMembers.has(assignedId)) branchMembers.set(assignedId, []);
    }
    branchMembers.get(assignedId)!.push(p);
  });

  // Merge tiny 1-person root-only group if a single root has sub-branches so root anchors the primary branch if isolated
  const entries = [...branchMembers.entries()].filter(([, list]) => list.length > 0);
  const genMap = computePersonGenerations(people);

  return entries
    .sort((a, b) => {
      const pa = byId.get(a[0]);
      const pb = byId.get(b[0]);
      const ga = pa ? genMap.get(String(pa.id)) || 1 : 99;
      const gb = pb ? genMap.get(String(pb.id)) || 1 : 99;
      return ga - gb || b[1].length - a[1].length;
    })
    .map(([rootId, list], idx) => {
      const rootP = byId.get(rootId);
      const isMainRoot = roots.some((r) => String(r.id) === rootId);
      const rawName = rootP?.name || `Nhánh ${idx + 1}`;
      const label = isMainRoot && entries.length > 1 && list.length <= 2 ? `Tổ hệ gốc · ${rawName}` : `Nhánh ${rawName}`;
      return {
        groupId: `branch:${line.id}:${rootId}`,
        label,
        people: list,
      };
    });
}

export function buildLineageNetworkData(
  linesInput: NetworkLineInput[],
  options: LineageNetworkBuildOptions = {}
): LineageNetworkDataset {
  const unlockedLines = (Array.isArray(linesInput) ? linesInput : []).filter(
    (l) => l && !l.locked
  );
  const activeLine =
    unlockedLines.find((l) => String(l.id) === String(options.activeLineId || '')) ||
    unlockedLines[0] ||
    null;

  const linesWithPeople = unlockedLines.filter(
    (l) => Array.isArray(l.people) && l.people.length > 0
  );

  const requestedScope = options.scope || 'auto';
  const resolvedScope: 'all-lines' | 'branches' =
    requestedScope === 'all-lines'
      ? linesWithPeople.length >= 1
        ? 'all-lines'
        : 'branches'
      : requestedScope === 'branches'
        ? 'branches'
        : linesWithPeople.length >= 2
          ? 'all-lines'
          : 'branches';

  // Build catalog lookup across relevant lines
  const catalogByKey = new Map<
    string,
    {
      name: string;
      kind: 'temple' | 'hermitage';
      address: string;
      area: string;
      foundedYear: string;
      founder: string;
      placeId: string;
      lineId: string;
    }
  >();

  const relevantLines =
    resolvedScope === 'all-lines'
      ? unlockedLines
      : activeLine
        ? [activeLine]
        : [];

  relevantLines.forEach((l) => {
    const allPlaces = [
      ...(Array.isArray(l.places) ? l.places : []),
      ...(Array.isArray(l.temples) ? l.temples : []),
      ...(Array.isArray(l.hermitages) ? l.hermitages : []),
    ];
    allPlaces.forEach((pl) => {
      const name = cleanTempleDisplayName(pl?.name);
      const key = canonicalTempleKey(name);
      if (!name || !key) return;
      const existing = catalogByKey.get(key);
      const kind = inferTempleKind(name, pl?.kind);
      const addr = String(pl?.address || '').trim();
      const area = String(pl?.area || '').trim();
      if (!existing) {
        catalogByKey.set(key, {
          name,
          kind,
          address: addr,
          area,
          foundedYear: String(pl?.foundedYear || '').trim(),
          founder: String(pl?.founder || '').trim(),
          placeId: String(pl?.id || ''),
          lineId: String(l.id),
        });
      } else {
        if (!existing.address && addr) existing.address = addr;
        if (!existing.area && area) existing.area = area;
        if (!existing.placeId && pl?.id) existing.placeId = String(pl.id);
      }
    });
  });

  // Build groups (lineages or branches)
  interface RawGroup {
    groupId: string;
    label: string;
    lineId: string;
    lineName: string;
    people: NetworkPerson[];
    genMap: Map<string, number>;
  }

  const rawGroups: RawGroup[] = [];
  if (resolvedScope === 'all-lines') {
    relevantLines.forEach((l) => {
      const ppl = Array.isArray(l.people) ? l.people : [];
      if (!ppl.length) return;
      rawGroups.push({
        groupId: `line:${l.id}`,
        label: String(l.name || 'Dòng truyền thừa').trim(),
        lineId: String(l.id),
        lineName: String(l.name || 'Dòng truyền thừa').trim(),
        people: ppl,
        genMap: computePersonGenerations(ppl),
      });
    });
  } else if (activeLine) {
    const branches = partitionLineBranches(activeLine);
    const fullGenMap = computePersonGenerations(activeLine.people || []);
    branches.forEach((br) => {
      rawGroups.push({
        groupId: br.groupId,
        label: br.label,
        lineId: String(activeLine.id),
        lineName: String(activeLine.name || 'Dòng truyền thừa').trim(),
        people: br.people,
        genMap: fullGenMap,
      });
    });
  }

  // Filter predicates
  const kindFilter = options.kindFilter || 'all';
  const densityFilter = options.densityFilter || 'all';
  const queryNorm = normalizeText(options.query || '');
  const minGen = options.minGen ?? null;
  const maxGen = options.maxGen ?? null;

  // Aggregate temples, groups, edges, and temple-to-temple bridges
  interface TempleAccum {
    key: string;
    name: string;
    kind: 'temple' | 'hermitage';
    address: string;
    area: string;
    foundedYear: string;
    founder: string;
    placeId: string;
    lineId: string;
    memberIds: Set<string>;
    abbotIds: Set<string>;
    stayCount: number;
    members: MemberRef[];
    byGroup: Map<
      string,
      {
        memberIds: Set<string>;
        abbotIds: Set<string>;
        stayCount: number;
        minGen: number | null;
        maxGen: number | null;
        members: MemberRef[];
      }
    >;
  }

  const templeAccums = new Map<string, TempleAccum>();
  const groupColors = new Map<string, string>();
  const groupMeta = new Map<
    string,
    {
      groupId: string;
      label: string;
      lineId: string;
      totalMembers: number;
      minGen: number | null;
      maxGen: number | null;
    }
  >();

  const bridgeAccum = new Map<
    string,
    {
      aKey: string;
      bKey: string;
      count: number;
      samples: Set<string>;
    }
  >();

  let totalPeopleWithTemples = 0;

  rawGroups.forEach((grp, idx) => {
    const color = LINEAGE_PALETTE[idx % LINEAGE_PALETTE.length];
    groupColors.set(grp.groupId, color);
    groupMeta.set(grp.groupId, {
      groupId: grp.groupId,
      label: grp.label,
      lineId: grp.lineId,
      totalMembers: grp.people.length,
      minGen: null,
      maxGen: null,
    });

    const personPrimaryTemple = new Map<string, { key: string; name: string }>();

    grp.people.forEach((p) => {
      const g = grp.genMap.get(String(p.id)) || 1;
      if (minGen !== null && g < minGen) return;
      if (maxGen !== null && g > maxGen) return;

      const gm = groupMeta.get(grp.groupId)!;
      gm.minGen = gm.minGen === null ? g : Math.min(gm.minGen, g);
      gm.maxGen = gm.maxGen === null ? g : Math.max(gm.maxGen, g);

      const pTemples = extractPersonTemples(p);
      if (!pTemples.length) return;
      totalPeopleWithTemples += 1;

      personPrimaryTemple.set(String(p.id), {
        key: pTemples[0].key,
        name: pTemples[0].name,
      });

      // Intra-person temple mobility bridges
      if (pTemples.length >= 2) {
        for (let i = 0; i < pTemples.length - 1; i++) {
          const tA = pTemples[i];
          const tB = pTemples[i + 1];
          if (tA.key === tB.key) continue;
          const [k1, k2] = tA.key < tB.key ? [tA.key, tB.key] : [tB.key, tA.key];
          const bKey = `${k1}::${k2}`;
          if (!bridgeAccum.has(bKey)) {
            bridgeAccum.set(bKey, { aKey: k1, bKey: k2, count: 0, samples: new Set() });
          }
          const ba = bridgeAccum.get(bKey)!;
          ba.count += 1;
          ba.samples.add(p.name || 'Chưa rõ');
        }
      }

      pTemples.forEach((pt) => {
        const cat = catalogByKey.get(pt.key);
        const tplName = cat?.name || pt.name;
        const tplKind = cat?.kind || inferTempleKind(tplName);
        if (kindFilter !== 'all' && tplKind !== kindFilter) return;

        if (!templeAccums.has(pt.key)) {
          templeAccums.set(pt.key, {
            key: pt.key,
            name: tplName,
            kind: tplKind,
            address: cat?.address || '',
            area: cat?.area || '',
            foundedYear: cat?.foundedYear || '',
            founder: cat?.founder || '',
            placeId: cat?.placeId || '',
            lineId: cat?.lineId || grp.lineId,
            memberIds: new Set(),
            abbotIds: new Set(),
            stayCount: 0,
            members: [],
            byGroup: new Map(),
          });
        }

        const acc = templeAccums.get(pt.key)!;
        const globalMemberKey = `${grp.lineId}:${p.id}`;
        const mRef: MemberRef = {
          id: String(p.id),
          name: String(p.name || 'Chưa rõ pháp danh').trim(),
          displayName: String(p.name || 'Chưa rõ pháp danh').trim(),
          lineId: grp.lineId,
          lineName: grp.lineName,
          branchId: grp.groupId,
          branchLabel: grp.label,
          gen: g,
          isAbbot: pt.isAbbot,
          role: pt.role,
          stayCount: pt.stays,
          canOpen: String(grp.lineId) === String(activeLine?.id || ''),
        };

        if (!acc.memberIds.has(globalMemberKey)) {
          acc.memberIds.add(globalMemberKey);
          acc.members.push(mRef);
        }
        if (pt.isAbbot) acc.abbotIds.add(globalMemberKey);
        acc.stayCount += pt.stays;

        if (!acc.byGroup.has(grp.groupId)) {
          acc.byGroup.set(grp.groupId, {
            memberIds: new Set(),
            abbotIds: new Set(),
            stayCount: 0,
            minGen: null,
            maxGen: null,
            members: [],
          });
        }
        const ga = acc.byGroup.get(grp.groupId)!;
        if (!ga.memberIds.has(globalMemberKey)) {
          ga.memberIds.add(globalMemberKey);
          ga.members.push(mRef);
        }
        if (pt.isAbbot) ga.abbotIds.add(globalMemberKey);
        ga.stayCount += pt.stays;
        ga.minGen = ga.minGen === null ? g : Math.min(ga.minGen, g);
        ga.maxGen = ga.maxGen === null ? g : Math.max(ga.maxGen, g);
      });
    });

    // Teacher -> disciple cross-temple bridges within group
    const byId = new Map(grp.people.map((p) => [String(p.id), p]));
    grp.people.forEach((p) => {
      const tid = p.teacher ? String(p.teacher) : '';
      if (!tid || !byId.has(tid)) return;
      const tT = personPrimaryTemple.get(tid);
      const dT = personPrimaryTemple.get(String(p.id));
      if (!tT || !dT || tT.key === dT.key) return;
      const [k1, k2] = tT.key < dT.key ? [tT.key, dT.key] : [dT.key, tT.key];
      const bKey = `${k1}::${k2}`;
      if (!bridgeAccum.has(bKey)) {
        bridgeAccum.set(bKey, { aKey: k1, bKey: k2, count: 0, samples: new Set() });
      }
      const ba = bridgeAccum.get(bKey)!;
      ba.count += 1;
      ba.samples.add(`${byId.get(tid)?.name || ''} → ${p.name || ''}`);
    });
  });

  // Apply search & density filters to temples & links
  const filteredTemples: TempleNode[] = [];
  const templeIdByKey = new Map<string, string>();

  templeAccums.forEach((acc) => {
    const lineageCount = acc.byGroup.size;
    const isHub = lineageCount >= 2;
    const memberCount = acc.memberIds.size;
    if (densityFilter === 'multi-member' && memberCount < 2) return;
    if (densityFilter === 'hubs-only' && !isHub) return;

    if (queryNorm) {
      const hay = normalizeText(
        [
          acc.name,
          acc.address,
          acc.area,
          ...acc.members.map((m) => `${m.name} ${m.lineName} ${m.branchLabel}`),
        ].join(' ')
      );
      if (!hay.includes(queryNorm)) return;
    }

    const nodeId = `temple:${acc.key}`;
    templeIdByKey.set(acc.key, nodeId);

    const connectedLineages: TempleLineageBreakdown[] = [...acc.byGroup.entries()]
      .map(([gId, ga]) => ({
        groupId: gId,
        label: groupMeta.get(gId)?.label || gId,
        color: groupColors.get(gId) || '#4f6b55',
        memberCount: ga.memberIds.size,
        abbotCount: ga.abbotIds.size,
        stayCount: ga.stayCount,
      }))
      .sort((a, b) => b.memberCount - a.memberCount || b.stayCount - a.stayCount);

    const weight = memberCount + acc.abbotIds.size * 0.5 + (isHub ? lineageCount : 0);

    filteredTemples.push({
      id: nodeId,
      key: acc.key,
      name: acc.name,
      kind: acc.kind,
      address: acc.address,
      area: acc.area,
      foundedYear: acc.foundedYear,
      founder: acc.founder,
      placeId: acc.placeId,
      lineId: acc.lineId,
      memberCount,
      abbotCount: acc.abbotIds.size,
      stayCount: acc.stayCount,
      lineageCount,
      weight,
      isHub,
      connectedLineages,
      members: acc.members.slice().sort((a, b) => a.gen - b.gen || a.name.localeCompare(b.name, 'vi')),
    });
  });

  filteredTemples.sort(
    (a, b) =>
      b.lineageCount - a.lineageCount ||
      b.memberCount - a.memberCount ||
      a.name.localeCompare(b.name, 'vi')
  );

  // Build filtered links & group stats
  const links: LineageTempleLink[] = [];
  const groupTiesMap = new Map<string, { templeCount: number; totalTies: number; abbotCount: number }>();
  const keptTempleKeys = new Set(filteredTemples.map((t) => t.key));

  filteredTemples.forEach((tpl) => {
    const acc = templeAccums.get(tpl.key)!;
    acc.byGroup.forEach((ga, gId) => {
      const linkWeight = ga.memberIds.size;
      const gColor = groupColors.get(gId) || '#4f6b55';
      const gLabel = groupMeta.get(gId)?.label || gId;
      links.push({
        id: `${gId}=>${tpl.id}`,
        sourceId: gId,
        targetId: tpl.id,
        lineageId: gId,
        lineageLabel: gLabel,
        lineageColor: gColor,
        templeId: tpl.id,
        templeKey: tpl.key,
        templeName: tpl.name,
        templeKind: tpl.kind,
        memberCount: ga.memberIds.size,
        abbotCount: ga.abbotIds.size,
        stayCount: ga.stayCount,
        weight: linkWeight,
        isBridge: tpl.isHub,
        minGen: ga.minGen,
        maxGen: ga.maxGen,
        members: ga.members.slice().sort((a, b) => a.gen - b.gen || a.name.localeCompare(b.name, 'vi')),
      });

      const curGT = groupTiesMap.get(gId) || { templeCount: 0, totalTies: 0, abbotCount: 0 };
      curGT.templeCount += 1;
      curGT.totalTies += linkWeight;
      curGT.abbotCount += ga.abbotIds.size;
      groupTiesMap.set(gId, curGT);
    });
  });

  const lineages: LineageGroupNode[] = rawGroups
    .filter((grp) => {
      const gt = groupTiesMap.get(grp.groupId);
      if (filteredTemples.length > 0) return Boolean(gt && gt.templeCount > 0);
      if (queryNorm && !normalizeText(grp.label).includes(queryNorm)) return false;
      return true;
    })
    .map((grp) => {
      const gm = groupMeta.get(grp.groupId)!;
      const gt = groupTiesMap.get(grp.groupId) || { templeCount: 0, totalTies: 0, abbotCount: 0 };
      return {
        id: grp.groupId,
        groupId: grp.groupId,
        label: grp.label,
        shortLabel: shortLabel(grp.label, 24),
        color: groupColors.get(grp.groupId) || '#4f6b55',
        lineId: grp.lineId,
        memberCount: gm.totalMembers,
        templeCount: gt.templeCount,
        totalTies: gt.totalTies,
        abbotCount: gt.abbotCount,
        minGen: gm.minGen,
        maxGen: gm.maxGen,
      };
    });

  // Temple bridges filtered to kept temples
  const templeBridges: TempleBridgeLink[] = [];
  bridgeAccum.forEach((ba) => {
    if (!keptTempleKeys.has(ba.aKey) || !keptTempleKeys.has(ba.bKey)) return;
    const srcId = templeIdByKey.get(ba.aKey)!;
    const dstId = templeIdByKey.get(ba.bKey)!;
    const srcTpl = templeAccums.get(ba.aKey)!;
    const dstTpl = templeAccums.get(ba.bKey)!;
    templeBridges.push({
      id: `bridge:${ba.aKey}::${ba.bKey}`,
      sourceId: srcId,
      targetId: dstId,
      sourceName: srcTpl.name,
      targetName: dstTpl.name,
      count: ba.count,
      samples: [...ba.samples].slice(0, 6),
    });
  });
  templeBridges.sort((a, b) => b.count - a.count);

  const cells: Record<string, LineageTempleLink> = {};
  let maxEdgeWeight = 0;
  let totalTies = 0;
  links.forEach((lk) => {
    cells[`${lk.lineageId}::${lk.templeId}`] = lk;
    if (lk.weight > maxEdgeWeight) maxEdgeWeight = lk.weight;
    totalTies += lk.weight;
  });

  const possiblePairs = lineages.length * filteredTemples.length;
  const densityPct = possiblePairs > 0 ? Math.round((links.length / possiblePairs) * 1000) / 10 : 0;
  const hubTemples = filteredTemples.filter((t) => t.isHub);

  return {
    resolvedScope,
    availableLineCount: linesWithPeople.length,
    activeLineId: activeLine ? String(activeLine.id) : '',
    activeLineName: activeLine ? String(activeLine.name || 'Dòng truyền thừa') : '',
    lineages,
    temples: filteredTemples,
    links,
    templeBridges,
    matrix: {
      rows: lineages,
      cols: filteredTemples,
      cells,
      maxWeight: maxEdgeWeight,
    },
    stats: {
      lineageCount: lineages.length,
      templeCount: filteredTemples.length,
      hermitageCount: filteredTemples.filter((t) => t.kind === 'hermitage').length,
      edgeCount: links.length,
      totalTies,
      densityPct,
      hubCount: hubTemples.length,
      topHub: hubTemples[0] || filteredTemples[0] || null,
      maxEdgeWeight,
      totalPeopleWithTemples,
    },
  };
}

function escapeHtml(val: unknown): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

interface SimNode extends d3.SimulationNodeDatum {
  id: string;
  nodeType: 'lineage' | 'temple';
  label: string;
  shortLabel: string;
  color: string;
  radius: number;
  weight: number;
  lineage?: LineageGroupNode;
  temple?: TempleNode;
}

interface SimEdge extends d3.SimulationLinkDatum<SimNode> {
  id: string;
  edgeType: 'lineage-temple' | 'temple-bridge';
  weight: number;
  color: string;
  isBridge: boolean;
  link?: LineageTempleLink;
  bridge?: TempleBridgeLink;
}

function readThemeColors(el: HTMLElement) {
  const cs = getComputedStyle(el);
  const get = (v: string, fb: string) => cs.getPropertyValue(v).trim() || fb;
  return {
    bg: get('--bg', '#eceee9'),
    card: get('--card', '#fbfbf8'),
    ink: get('--ink', '#1f2a2e'),
    mute: get('--mute', '#667276'),
    line: get('--line', '#c9cfc8'),
    moss: get('--moss', '#4f6b55'),
    gold: get('--gold', '#b97d10'),
    soft: get('--soft', '#dfe5dc'),
  };
}

export function mountLineageNetwork(
  container: HTMLElement,
  payload: LineageNetworkMountPayload,
  callbacks: LineageNetworkCallbacks = {}
): LineageNetworkHandle {
  const state: LineageNetworkUiState = payload.stateStore || {
    scope: payload.initialScope || 'auto',
    view: payload.initialView || 'network',
    densityFilter: 'all',
    kindFilter: 'all',
    query: '',
    showContours: true,
    showTempleBridges: true,
    matrixSort: 'weight',
    selectedNodeId: '',
    selectedCellKey: '',
  };

  let activeSimulation: d3.Simulation<SimNode, SimEdge> | null = null;
  let activeRo: ResizeObserver | null = null;
  let disposed = false;

  const stopSimulation = () => {
    if (activeSimulation) {
      activeSimulation.stop();
      activeSimulation = null;
    }
    if (activeRo) {
      activeRo.disconnect();
      activeRo = null;
    }
  };

  const renderInspectorContent = (
    inspectorEl: HTMLElement,
    dataset: LineageNetworkDataset
  ) => {
    if (state.selectedCellKey && dataset.matrix.cells[state.selectedCellKey]) {
      const cell = dataset.matrix.cells[state.selectedCellKey];
      inspectorEl.innerHTML = `
        <div class="lnw-insp-head">
          <div class="lnw-insp-kicker">Liên kết Truyền thừa · Tự viện</div>
          <h3>${escapeHtml(cell.templeName)}</h3>
          <div class="lnw-insp-sub">
            <span class="lnw-swatch" style="background:${escapeHtml(cell.lineageColor)}"></span>
            <span>${escapeHtml(cell.lineageLabel)}</span>
            <span>·</span>
            <span>${cell.memberCount} vị</span>
            ${cell.abbotCount ? `<span>·</span><span>${cell.abbotCount} trụ trì</span>` : ''}
          </div>
          <button type="button" class="lnw-clear-btn" data-lnw="clearSelection">Đóng chi tiết</button>
        </div>
        <div class="lnw-insp-actions">
          ${cell.templeKind ? `<button type="button" class="lnw-act-btn" data-lnw="openTempleHistory" data-name="${escapeHtml(cell.templeName)}" data-place-id="">Lịch sử cộng trú</button><button type="button" class="lnw-act-btn" data-lnw="openTempleAbbots" data-name="${escapeHtml(cell.templeName)}" data-place-id="">Bảng trụ trì</button>` : ''}
        </div>
        <div class="lnw-insp-sec-title">Chư vị liên hệ (${cell.members.length})</div>
        <ul class="lnw-member-list">
          ${cell.members
            .map(
              (m) => `<li class="lnw-member-item">
                <div>
                  ${
                    m.canOpen
                      ? `<button type="button" class="lnw-member-link" data-lnw="openPerson" data-id="${escapeHtml(m.id)}" data-line-id="${escapeHtml(m.lineId)}">${escapeHtml(m.displayName)}</button>`
                      : `<span class="lnw-member-name">${escapeHtml(m.displayName)}</span>`
                  }
                  <div class="lnw-member-meta">Đời ${m.gen}${m.role ? ` · ${escapeHtml(m.role)}` : ''}${m.isAbbot ? ' · Trụ trì' : ''}</div>
                </div>
                <span class="lnw-num">${m.stayCount} lượt</span>
              </li>`
            )
            .join('')}
        </ul>
      `;
      return;
    }

    const selTemple = dataset.temples.find((t) => t.id === state.selectedNodeId);
    if (selTemple) {
      const maxC = Math.max(1, ...selTemple.connectedLineages.map((c) => c.memberCount));
      inspectorEl.innerHTML = `
        <div class="lnw-insp-head">
          <div class="lnw-insp-kicker">${selTemple.kind === 'hermitage' ? 'Tịnh thất / NPĐ' : 'Chùa / Tổ đình'}${selTemple.isHub ? ' · Điểm giao thoa' : ''}</div>
          <h3>${escapeHtml(selTemple.name)}</h3>
          <div class="lnw-insp-sub">${selTemple.address ? escapeHtml(selTemple.address) : 'Chưa ghi địa chỉ'}</div>
          <button type="button" class="lnw-clear-btn" data-lnw="clearSelection">Về tổng quan</button>
        </div>
        <div class="lnw-insp-metrics">
          <div><span>Dòng/Nhánh</span><strong>${selTemple.lineageCount}</strong></div>
          <div><span>Số vị</span><strong>${selTemple.memberCount}</strong></div>
          <div><span>Trụ trì</span><strong>${selTemple.abbotCount}</strong></div>
        </div>
        <div class="lnw-insp-actions">
          <button type="button" class="lnw-act-btn" data-lnw="openTempleHistory" data-name="${escapeHtml(selTemple.name)}" data-place-id="${escapeHtml(selTemple.placeId)}">Cộng trú</button>
          <button type="button" class="lnw-act-btn" data-lnw="openTempleAbbots" data-name="${escapeHtml(selTemple.name)}" data-place-id="${escapeHtml(selTemple.placeId)}">Trụ trì</button>
        </div>
        <div class="lnw-insp-sec-title">Mật độ theo Dòng / Nhánh (${selTemple.connectedLineages.length})</div>
        <div class="lnw-bar-list">
          ${selTemple.connectedLineages
            .map(
              (c) => `<button type="button" class="lnw-bar-row" data-lnw="selectNode" data-node-id="${escapeHtml(c.groupId)}">
                <span class="lnw-bar-name"><span class="lnw-swatch" style="background:${escapeHtml(c.color)}"></span>${escapeHtml(c.label)}</span>
                <span class="lnw-bar-track"><span class="lnw-bar-fill" style="width:${Math.round((c.memberCount / maxC) * 100)}%;background:${escapeHtml(c.color)}"></span></span>
                <span class="lnw-num">${c.memberCount} vị</span>
              </button>`
            )
            .join('')}
        </div>
        <div class="lnw-insp-sec-title">Chư vị gắn kết (${selTemple.members.length})</div>
        <ul class="lnw-member-list">
          ${selTemple.members
            .slice(0, 40)
            .map(
              (m) => `<li class="lnw-member-item">
                <div>
                  ${
                    m.canOpen
                      ? `<button type="button" class="lnw-member-link" data-lnw="openPerson" data-id="${escapeHtml(m.id)}" data-line-id="${escapeHtml(m.lineId)}">${escapeHtml(m.displayName)}</button>`
                      : `<span class="lnw-member-name">${escapeHtml(m.displayName)}</span>`
                  }
                  <div class="lnw-member-meta">Đời ${m.gen} · ${escapeHtml(m.branchLabel)}${m.role ? ` · ${escapeHtml(m.role)}` : ''}</div>
                </div>
                <span class="lnw-num">${m.isAbbot ? 'Trụ trì' : `${m.stayCount} lượt`}</span>
              </li>`
            )
            .join('')}
        </ul>
      `;
      return;
    }

    const selLine = dataset.lineages.find((l) => l.id === state.selectedNodeId);
    if (selLine) {
      const lineLinks = dataset.links
        .filter((lk) => lk.lineageId === selLine.id)
        .sort((a, b) => b.memberCount - a.memberCount || b.stayCount - a.stayCount);
      const maxL = Math.max(1, ...lineLinks.map((lk) => lk.memberCount));
      inspectorEl.innerHTML = `
        <div class="lnw-insp-head">
          <div class="lnw-insp-kicker">${dataset.resolvedScope === 'all-lines' ? 'Dòng truyền thừa' : 'Nhánh tông phong'}</div>
          <h3><span class="lnw-swatch" style="background:${escapeHtml(selLine.color)}"></span>${escapeHtml(selLine.label)}</h3>
          <div class="lnw-insp-sub">${selLine.minGen ? `Đời ${selLine.minGen}–${selLine.maxGen}` : 'Chưa rõ đời'} · ${selLine.memberCount} vị</div>
          <button type="button" class="lnw-clear-btn" data-lnw="clearSelection">Về tổng quan</button>
        </div>
        <div class="lnw-insp-metrics">
          <div><span>Tự viện</span><strong>${selLine.templeCount}</strong></div>
          <div><span>Liên kết</span><strong>${selLine.totalTies}</strong></div>
          <div><span>Trụ trì</span><strong>${selLine.abbotCount}</strong></div>
        </div>
        ${
          dataset.resolvedScope === 'all-lines' && selLine.lineId !== dataset.activeLineId
            ? `<div class="lnw-insp-actions"><button type="button" class="lnw-act-btn pri" data-lnw="switchLine" data-line-id="${escapeHtml(selLine.lineId)}">Mở dòng này</button></div>`
            : ''
        }
        <div class="lnw-insp-sec-title">Phân bố tại các Tự viện (${lineLinks.length})</div>
        <div class="lnw-bar-list">
          ${lineLinks
            .map(
              (lk) => `<button type="button" class="lnw-bar-row" data-lnw="selectNode" data-node-id="${escapeHtml(lk.templeId)}">
                <span class="lnw-bar-name">${escapeHtml(lk.templeName)}${lk.isBridge ? ' ★' : ''}</span>
                <span class="lnw-bar-track"><span class="lnw-bar-fill" style="width:${Math.round((lk.memberCount / maxL) * 100)}%;background:${escapeHtml(selLine.color)}"></span></span>
                <span class="lnw-num">${lk.memberCount} vị</span>
              </button>`
            )
            .join('')}
        </div>
      `;
      return;
    }

    // Overview ranking
    const topTemples = dataset.temples.slice(0, 12);
    const maxT = Math.max(1, ...topTemples.map((t) => t.memberCount));
    inspectorEl.innerHTML = `
      <div class="lnw-insp-head">
        <div class="lnw-insp-kicker">Phân tích mật độ giao thoa</div>
        <h3>Tự viện &amp; Trú xứ trọng điểm</h3>
        <div class="lnw-insp-sub">Chọn một nút hoặc ô ma trận để xem chi tiết từng vị và tuyến liên kết.</div>
      </div>
      ${
        topTemples.length
          ? `<div class="lnw-insp-sec-title">Xếp hạng mật độ kết nối (${topTemples.length}/${dataset.temples.length})</div>
            <div class="lnw-bar-list">
              ${topTemples
                .map(
                  (t) => `<button type="button" class="lnw-bar-row" data-lnw="selectNode" data-node-id="${escapeHtml(t.id)}">
                    <span class="lnw-bar-name" title="${escapeHtml(t.name)}">${escapeHtml(t.name)}${t.isHub ? ' · Giao thoa' : ''}</span>
                    <span class="lnw-bar-track"><span class="lnw-bar-fill" style="width:${Math.round((t.memberCount / maxT) * 100)}%;background:${t.isHub ? 'var(--gold)' : 'var(--moss)'}"></span></span>
                    <span class="lnw-num">${t.lineageCount}d · ${t.memberCount}v</span>
                  </button>`
                )
                .join('')}
            </div>`
          : '<div class="lnw-empty-inline">Chưa có tự viện nào khớp điều kiện lọc.</div>'
      }
      ${
        dataset.templeBridges.length
          ? `<div class="lnw-insp-sec-title">Tuyến truyền thừa giữa Tự viện (${dataset.templeBridges.length})</div>
            <ul class="lnw-bridge-list">
              ${dataset.templeBridges
                .slice(0, 6)
                .map(
                  (b) => `<li class="lnw-bridge-item">
                    <span>${escapeHtml(b.sourceName)} ↔ ${escapeHtml(b.targetName)}</span>
                    <span class="lnw-num">${b.count}</span>
                  </li>`
                )
                .join('')}
            </ul>`
          : ''
      }
    `;
  };

  const renderForceGraph = (
    stageEl: HTMLElement,
    tooltipEl: HTMLElement,
    inspectorEl: HTMLElement,
    dataset: LineageNetworkDataset
  ) => {
    stageEl.innerHTML = '';
    if (!dataset.temples.length || !dataset.lineages.length) {
      stageEl.innerHTML = `<div class="lnw-empty-stage">
        <b>Chưa có liên kết Tự viện – Truyền thừa khớp bộ lọc.</b>
        <p>Hãy thử đổi phạm vi sang Nhánh trong dòng, giảm ngưỡng mật độ hoặc bổ sung thông tin Trú xứ / Tự viện trong hồ sơ thành viên.</p>
      </div>`;
      return;
    }

    const palette = readThemeColors(stageEl);
    const width = Math.max(520, stageEl.clientWidth || 780);
    const height = Math.max(440, stageEl.clientHeight || 560);

    const nodes: SimNode[] = [];
    const nodeById = new Map<string, SimNode>();

    const rLineScale = d3
      .scaleSqrt()
      .domain([1, Math.max(2, ...dataset.lineages.map((l) => l.totalTies || 1))])
      .range([15, 29]);

    const rTempleScale = d3
      .scaleSqrt()
      .domain([1, Math.max(2, ...dataset.temples.map((t) => t.memberCount || 1))])
      .range([9, 22]);

    const linCount = dataset.lineages.length;
    dataset.lineages.forEach((l, i) => {
      const angle = (i / Math.max(1, linCount)) * Math.PI * 2 - Math.PI / 2;
      const spreadR = Math.min(width, height) * 0.22;
      const nd: SimNode = {
        id: l.id,
        nodeType: 'lineage',
        label: l.label,
        shortLabel: l.shortLabel,
        color: l.color,
        radius: rLineScale(Math.max(1, l.totalTies)),
        weight: l.totalTies,
        lineage: l,
        x: width / 2 + Math.cos(angle) * spreadR,
        y: height / 2 + Math.sin(angle) * spreadR,
      };
      nodes.push(nd);
      nodeById.set(nd.id, nd);
    });

    const maxLineagesPerTemple = Math.max(2, ...dataset.temples.map((t) => t.lineageCount));
    const templeColorScale = d3
      .scaleSequential((t) => d3.interpolateRgb(palette.soft, palette.moss)(t))
      .domain([0, maxLineagesPerTemple]);

    dataset.temples.forEach((t, i) => {
      const angle = (i / Math.max(1, dataset.temples.length)) * Math.PI * 2;
      const spreadR = t.isHub ? Math.min(width, height) * 0.14 : Math.min(width, height) * 0.34;
      const nd: SimNode = {
        id: t.id,
        nodeType: 'temple',
        label: t.name,
        shortLabel: shortLabel(t.name, 20),
        color: t.isHub ? palette.gold : String(templeColorScale(t.lineageCount)),
        radius: rTempleScale(Math.max(1, t.memberCount)) + (t.isHub ? 2 : 0),
        weight: t.weight,
        temple: t,
        x: width / 2 + Math.cos(angle) * spreadR,
        y: height / 2 + Math.sin(angle) * spreadR,
      };
      nodes.push(nd);
      nodeById.set(nd.id, nd);
    });

    const simEdges: SimEdge[] = [];
    dataset.links.forEach((lk) => {
      if (!nodeById.has(lk.sourceId) || !nodeById.has(lk.targetId)) return;
      simEdges.push({
        id: lk.id,
        source: lk.sourceId,
        target: lk.targetId,
        edgeType: 'lineage-temple',
        weight: lk.weight,
        color: lk.lineageColor,
        isBridge: lk.isBridge,
        link: lk,
      });
    });

    if (state.showTempleBridges) {
      dataset.templeBridges.slice(0, 60).forEach((br) => {
        if (!nodeById.has(br.sourceId) || !nodeById.has(br.targetId)) return;
        simEdges.push({
          id: br.id,
          source: br.sourceId,
          target: br.targetId,
          edgeType: 'temple-bridge',
          weight: br.count,
          color: palette.gold,
          isBridge: true,
          bridge: br,
        });
      });
    }

    const edgeWidthScale = d3
      .scaleSqrt()
      .domain([1, Math.max(2, dataset.stats.maxEdgeWeight)])
      .range([1.5, 8.5]);

    const svg = d3
      .select(stageEl)
      .append('svg')
      .attr('class', 'lnw-svg')
      .attr('viewBox', `0 0 ${width} ${height}`)
      .attr('role', 'img')
      .attr('aria-label', 'Biểu đồ D3 mạng lưới mật độ liên kết giữa Tự viện và Dòng truyền thừa');

    const rootG = svg.append('g').attr('class', 'lnw-zoom-root');
    const contourLayer = rootG.append('g').attr('class', 'lnw-contours');
    const bridgeLayer = rootG.append('g').attr('class', 'lnw-bridges');
    const linkLayer = rootG.append('g').attr('class', 'lnw-links');
    const nodeLayer = rootG.append('g').attr('class', 'lnw-nodes');
    const labelLayer = rootG.append('g').attr('class', 'lnw-labels');

    // Zoom & pan
    const zoomBehavior = d3
      .zoom<SVGSVGElement, unknown>()
      .scaleExtent([0.35, 3.6])
      .on('zoom', (event) => {
        rootG.attr('transform', event.transform.toString());
      });

    svg.call(zoomBehavior);

    svg.on('click', (event) => {
      if (event.target === svg.node()) {
        state.selectedNodeId = '';
        state.selectedCellKey = '';
        applyHighlight('');
        renderInspectorContent(inspectorEl, dataset);
      }
    });

    // Zoom controls overlay
    const zoomOverlay = d3
      .select(stageEl)
      .append('div')
      .attr('class', 'lnw-zoom-ctrls');
    zoomOverlay
      .append('button')
      .attr('type', 'button')
      .attr('title', 'Phóng to')
      .text('+')
      .on('click', () => svg.transition().duration(200).call(zoomBehavior.scaleBy, 1.28));
    zoomOverlay
      .append('button')
      .attr('type', 'button')
      .attr('title', 'Thu nhỏ')
      .text('−')
      .on('click', () => svg.transition().duration(200).call(zoomBehavior.scaleBy, 0.78));
    zoomOverlay
      .append('button')
      .attr('type', 'button')
      .attr('title', 'Căn vừa khung')
      .text('Vừa khung')
      .on('click', () => svg.transition().duration(260).call(zoomBehavior.transform, d3.zoomIdentity));

    // Legend overlay
    const legendEl = d3.select(stageEl).append('div').attr('class', 'lnw-legend');
    legendEl.html(`
      <span><i class="lnw-leg-dot is-lin"></i>Dòng / Nhánh</span>
      <span><i class="lnw-leg-dot is-tpl"></i>Chùa / Tổ đình</span>
      <span><i class="lnw-leg-dot is-herm"></i>Tịnh thất / NPĐ</span>
      <span><i class="lnw-leg-dot is-hub"></i>Giao thoa (≥2 dòng)</span>
    `);

    const linkData = simEdges.filter((e) => e.edgeType === 'lineage-temple');
    const bridgeData = simEdges.filter((e) => e.edgeType === 'temple-bridge');

    const bridgeSel = bridgeLayer
      .selectAll<SVGPathElement, SimEdge>('path')
      .data(bridgeData, (d) => d.id)
      .join('path')
      .attr('class', 'lnw-bridge-arc')
      .attr('fill', 'none')
      .attr('stroke', palette.gold)
      .attr('stroke-width', (d) => Math.min(4, 1.2 + Math.sqrt(d.weight)))
      .attr('stroke-dasharray', '4 3')
      .attr('stroke-opacity', 0.45);

    const linkSel = linkLayer
      .selectAll<SVGPathElement, SimEdge>('path')
      .data(linkData, (d) => d.id)
      .join('path')
      .attr('class', 'lnw-edge-path')
      .attr('fill', 'none')
      .attr('stroke', (d) => d.color)
      .attr('stroke-width', (d) => edgeWidthScale(d.weight))
      .attr('stroke-linecap', 'round')
      .attr('stroke-opacity', (d) => (d.isBridge ? 0.62 : 0.36))
      .on('mouseenter', function (event, d) {
        if (!d.link) return;
        showTooltip(
          event,
          `<strong>${escapeHtml(d.link.lineageLabel)} → ${escapeHtml(d.link.templeName)}</strong>
           <div>${d.link.memberCount} vị · ${d.link.stayCount} lượt cư trú${d.link.abbotCount ? ` · ${d.link.abbotCount} trụ trì` : ''}</div>`
        );
      })
      .on('mousemove', moveTooltip)
      .on('mouseleave', hideTooltip)
      .on('click', (event, d) => {
        event.stopPropagation();
        if (!d.link) return;
        state.selectedNodeId = '';
        state.selectedCellKey = `${d.link.lineageId}::${d.link.templeId}`;
        applyHighlight(d.link.templeId);
        renderInspectorContent(inspectorEl, dataset);
      });

    const nodeGroups = nodeLayer
      .selectAll<SVGGElement, SimNode>('g')
      .data(nodes, (d) => d.id)
      .join('g')
      .attr('class', (d) => `lnw-node is-${d.nodeType}${d.temple?.isHub ? ' is-hub' : ''}`)
      .style('cursor', 'pointer');

    // Lineage / Branch nodes: Double architectural seal
    nodeGroups
      .filter((d) => d.nodeType === 'lineage')
      .each(function (d) {
        const g = d3.select(this);
        g.append('circle')
          .attr('r', d.radius + 4)
          .attr('fill', palette.card)
          .attr('stroke', d.color)
          .attr('stroke-width', 1.5)
          .attr('stroke-opacity', 0.55);
        g.append('circle')
          .attr('r', d.radius)
          .attr('fill', d.color)
          .attr('stroke', palette.card)
          .attr('stroke-width', 2);
        g.append('text')
          .attr('class', 'lnw-node-num')
          .attr('text-anchor', 'middle')
          .attr('dy', '0.35em')
          .attr('fill', '#ffffff')
          .text(String(d.lineage?.templeCount || 0));
      });

    // Temple / Hermitage nodes: Circular vs Diamond sanctuary + dashed hub ring
    nodeGroups
      .filter((d) => d.nodeType === 'temple')
      .each(function (d) {
        const g = d3.select(this);
        const isHerm = d.temple?.kind === 'hermitage';
        if (d.temple?.isHub) {
          g.append('circle')
            .attr('r', d.radius + 5)
            .attr('fill', 'none')
            .attr('stroke', palette.gold)
            .attr('stroke-width', 1.6)
            .attr('stroke-dasharray', '3 2.5');
        }
        if (isHerm) {
          const s = d.radius * 1.48;
          g.append('rect')
            .attr('x', -s / 2)
            .attr('y', -s / 2)
            .attr('width', s)
            .attr('height', s)
            .attr('rx', 4)
            .attr('transform', 'rotate(45)')
            .attr('fill', d.color)
            .attr('stroke', d.temple?.isHub ? palette.ink : palette.moss)
            .attr('stroke-width', 1.5);
        } else {
          g.append('circle')
            .attr('r', d.radius)
            .attr('fill', d.color)
            .attr('stroke', d.temple?.isHub ? palette.ink : palette.moss)
            .attr('stroke-width', 1.5);
        }
        if ((d.temple?.memberCount || 0) >= 2) {
          g.append('text')
            .attr('class', 'lnw-node-num')
            .attr('text-anchor', 'middle')
            .attr('dy', '0.35em')
            .attr('fill', d.temple?.isHub || (d.temple?.lineageCount || 0) >= 2 ? '#ffffff' : palette.ink)
            .text(String(d.temple?.memberCount || 0));
        }
      });

    const labelsSel = labelLayer
      .selectAll<SVGTextElement, SimNode>('text')
      .data(nodes, (d) => d.id)
      .join('text')
      .attr('class', (d) => `lnw-label is-${d.nodeType}${d.temple?.isHub ? ' is-hub' : ''}`)
      .attr('text-anchor', 'middle')
      .attr('dy', (d) => d.radius + 14)
      .style('opacity', (d) => {
        if (d.nodeType === 'lineage' || d.temple?.isHub) return 1;
        if (dataset.temples.length <= 28) return 0.9;
        return (d.temple?.memberCount || 0) >= 2 ? 0.85 : 0;
      })
      .text((d) => d.shortLabel);

    const neighborsOf = new Map<string, Set<string>>();
    nodes.forEach((n) => neighborsOf.set(n.id, new Set([n.id])));
    simEdges.forEach((e) => {
      const s = typeof e.source === 'string' ? e.source : (e.source as SimNode).id;
      const t = typeof e.target === 'string' ? e.target : (e.target as SimNode).id;
      neighborsOf.get(s)?.add(t);
      neighborsOf.get(t)?.add(s);
    });

    function applyHighlight(focusId: string) {
      const targetId = focusId || state.selectedNodeId;
      if (!targetId || !neighborsOf.has(targetId)) {
        nodeGroups.style('opacity', 1);
        linkSel.attr('stroke-opacity', (d) => (d.isBridge ? 0.62 : 0.36));
        bridgeSel.attr('stroke-opacity', 0.45);
        labelsSel.style('opacity', (d) => {
          if (d.nodeType === 'lineage' || d.temple?.isHub) return 1;
          if (dataset.temples.length <= 28) return 0.9;
          return (d.temple?.memberCount || 0) >= 2 ? 0.85 : 0;
        });
        return;
      }
      const nbrs = neighborsOf.get(targetId)!;
      nodeGroups.style('opacity', (d) => (nbrs.has(d.id) ? 1 : 0.16));
      linkSel.attr('stroke-opacity', (d) => {
        const s = typeof d.source === 'string' ? d.source : (d.source as SimNode).id;
        const t = typeof d.target === 'string' ? d.target : (d.target as SimNode).id;
        return s === targetId || t === targetId ? 0.92 : 0.08;
      });
      bridgeSel.attr('stroke-opacity', (d) => {
        const s = typeof d.source === 'string' ? d.source : (d.source as SimNode).id;
        const t = typeof d.target === 'string' ? d.target : (d.target as SimNode).id;
        return s === targetId || t === targetId ? 0.88 : 0.08;
      });
      labelsSel.style('opacity', (d) => (nbrs.has(d.id) ? 1 : 0.12));
    }

    function showTooltip(event: MouseEvent, html: string) {
      const rect = stageEl.getBoundingClientRect();
      tooltipEl.innerHTML = html;
      tooltipEl.hidden = false;
      const x = Math.min(rect.width - 240, Math.max(12, event.clientX - rect.left + 14));
      const y = Math.min(rect.height - 96, Math.max(12, event.clientY - rect.top + 14));
      tooltipEl.style.transform = `translate(${x}px, ${y}px)`;
    }

    function moveTooltip(event: MouseEvent) {
      if (tooltipEl.hidden) return;
      const rect = stageEl.getBoundingClientRect();
      const x = Math.min(rect.width - 240, Math.max(12, event.clientX - rect.left + 14));
      const y = Math.min(rect.height - 96, Math.max(12, event.clientY - rect.top + 14));
      tooltipEl.style.transform = `translate(${x}px, ${y}px)`;
    }

    function hideTooltip() {
      tooltipEl.hidden = true;
    }

    nodeGroups
      .on('mouseenter', (event, d) => {
        applyHighlight(d.id);
        if (d.nodeType === 'temple' && d.temple) {
          showTooltip(
            event,
            `<strong>${escapeHtml(d.temple.name)}</strong>
             <div>${d.temple.kind === 'hermitage' ? 'Tịnh thất / NPĐ' : 'Chùa / Tổ đình'} · ${d.temple.lineageCount} dòng/nhánh · ${d.temple.memberCount} vị</div>`
          );
        } else if (d.lineage) {
          showTooltip(
            event,
            `<strong>${escapeHtml(d.lineage.label)}</strong>
             <div>${d.lineage.templeCount} tự viện · ${d.lineage.totalTies} liên kết · ${d.lineage.memberCount} vị</div>`
          );
        }
      })
      .on('mousemove', moveTooltip)
      .on('mouseleave', () => {
        hideTooltip();
        applyHighlight('');
      })
      .on('click', (event, d) => {
        event.stopPropagation();
        state.selectedCellKey = '';
        state.selectedNodeId = state.selectedNodeId === d.id ? '' : d.id;
        applyHighlight('');
        renderInspectorContent(inspectorEl, dataset);
      });

    // Drag behavior
    const dragBehavior = d3
      .drag<SVGGElement, SimNode>()
      .on('start', (event, d) => {
        if (!event.active && activeSimulation) activeSimulation.alphaTarget(0.28).restart();
        d.fx = d.x;
        d.fy = d.y;
      })
      .on('drag', (event, d) => {
        d.fx = event.x;
        d.fy = event.y;
      })
      .on('end', (event, d) => {
        if (!event.active && activeSimulation) activeSimulation.alphaTarget(0);
        d.fx = null;
        d.fy = null;
      });

    nodeGroups.call(dragBehavior);

    const drawContours = () => {
      contourLayer.selectAll('*').remove();
      if (!state.showContours || nodes.length < 3) return;
      const densityPoints: Array<{ x: number; y: number; w: number }> = [];
      nodes.forEach((n) => {
        if (n.x === undefined || n.y === undefined) return;
        const w = n.nodeType === 'temple' ? (n.temple?.weight || 1) : Math.max(1, (n.lineage?.totalTies || 1) * 0.6);
        densityPoints.push({ x: n.x, y: n.y, w });
      });
      const contours = d3
        .contourDensity<{ x: number; y: number; w: number }>()
        .x((d) => d.x)
        .y((d) => d.y)
        .weight((d) => d.w)
        .size([width, height])
        .bandwidth(46)
        .thresholds(6)(densityPoints);

      const maxVal = Math.max(0.0001, ...contours.map((c) => c.value));
      const contourColor = d3
        .scaleSequential((t) => d3.interpolateRgb(palette.soft, palette.moss)(t))
        .domain([0, maxVal]);

      contourLayer
        .selectAll('path')
        .data(contours)
        .join('path')
        .attr('d', d3.geoPath())
        .attr('fill', (d) => contourColor(d.value))
        .attr('fill-opacity', 0.11)
        .attr('stroke', palette.moss)
        .attr('stroke-opacity', 0.14)
        .attr('stroke-width', 0.8);
    };

    const linkArcPath = (d: SimEdge) => {
      const s = d.source as SimNode;
      const t = d.target as SimNode;
      const sx = s.x || 0, sy = s.y || 0, tx = t.x || 0, ty = t.y || 0;
      const dx = tx - sx, dy = ty - sy;
      const dr = Math.hypot(dx, dy) * (d.edgeType === 'temple-bridge' ? 1.15 : 2.1);
      return dr > 0 ? `M${sx},${sy}A${dr},${dr} 0 0,1 ${tx},${ty}` : `M${sx},${sy}L${tx},${ty}`;
    };

    const simulation = d3
      .forceSimulation<SimNode, SimEdge>(nodes)
      .force(
        'link',
        d3
          .forceLink<SimNode, SimEdge>(simEdges)
          .id((d) => d.id)
          .distance((d) => (d.edgeType === 'temple-bridge' ? 118 : Math.max(76, 138 - Math.min(48, d.weight * 6))))
          .strength((d) => (d.edgeType === 'temple-bridge' ? 0.12 : 0.45))
      )
      .force(
        'charge',
        d3.forceManyBody<SimNode>().strength((d) => (d.nodeType === 'lineage' ? -340 : -150))
      )
      .force('center', d3.forceCenter(width / 2, height / 2))
      .force(
        'collide',
        d3.forceCollide<SimNode>().radius((d) => d.radius + (d.nodeType === 'lineage' ? 20 : 12)).iterations(2)
      )
      .force('x', d3.forceX(width / 2).strength(0.04))
      .force('y', d3.forceY(height / 2).strength(0.04));

    activeSimulation = simulation;

    // Warm up synchronously for instant non-janky layout
    simulation.tick(Math.min(120, Math.max(45, nodes.length * 2)));

    const updatePositions = () => {
      linkSel.attr('d', linkArcPath);
      bridgeSel.attr('d', linkArcPath);
      nodeGroups.attr('transform', (d) => `translate(${d.x || 0},${d.y || 0})`);
      labelsSel.attr('x', (d) => d.x || 0).attr('y', (d) => d.y || 0);
    };

    updatePositions();
    drawContours();
    applyHighlight('');

    let tickCount = 0;
    simulation.on('tick', () => {
      if (disposed) return;
      updatePositions();
      tickCount += 1;
      if (tickCount % 18 === 0) drawContours();
    });
    simulation.on('end', () => {
      if (disposed) return;
      drawContours();
    });
  };

  const renderDensityMatrix = (
    stageEl: HTMLElement,
    tooltipEl: HTMLElement,
    inspectorEl: HTMLElement,
    dataset: LineageNetworkDataset
  ) => {
    stageEl.innerHTML = '';
    const rows = dataset.matrix.rows.slice();
    const cols = dataset.matrix.cols.slice();
    if (!rows.length || !cols.length) {
      stageEl.innerHTML = `<div class="lnw-empty-stage">
        <b>Chưa đủ dữ liệu để dựng Ma trận Mật độ.</b>
        <p>Thử điều chỉnh bộ lọc mật độ hoặc phạm vi hiển thị.</p>
      </div>`;
      return;
    }

    if (state.matrixSort === 'name') {
      cols.sort((a, b) => a.name.localeCompare(b.name, 'vi'));
    } else if (state.matrixSort === 'lineages') {
      cols.sort((a, b) => b.lineageCount - a.lineageCount || b.memberCount - a.memberCount);
    } else {
      cols.sort((a, b) => b.memberCount - a.memberCount || b.lineageCount - a.lineageCount);
    }

    const palette = readThemeColors(stageEl);
    const leftMargin = Math.min(210, Math.max(135, ...rows.map((r) => r.shortLabel.length * 7.2 + 24)));
    const topMargin = 132;
    const rightMargin = 54;
    const bottomMargin = 32;
    const cellW = Math.max(32, Math.min(48, Math.floor((Math.max(560, stageEl.clientWidth || 720) - leftMargin - rightMargin) / Math.max(1, cols.length))));
    const cellH = Math.max(32, Math.min(44, 38));

    const totalW = leftMargin + cols.length * cellW + rightMargin;
    const totalH = topMargin + rows.length * cellH + bottomMargin;

    const scrollWrap = d3
      .select(stageEl)
      .append('div')
      .attr('class', 'lnw-matrix-scroll');

    const svg = scrollWrap
      .append('svg')
      .attr('class', 'lnw-matrix-svg')
      .attr('width', totalW)
      .attr('height', totalH)
      .attr('role', 'img')
      .attr('aria-label', 'Ma trận mật độ liên kết Dòng truyền thừa và Tự viện');

    const xScale = d3
      .scaleBand<string>()
      .domain(cols.map((c) => c.id))
      .range([leftMargin, leftMargin + cols.length * cellW])
      .paddingInner(0.08);

    const yScale = d3
      .scaleBand<string>()
      .domain(rows.map((r) => r.id))
      .range([topMargin, topMargin + rows.length * cellH])
      .paddingInner(0.1);

    const maxW = Math.max(1, dataset.matrix.maxWeight);
    const heatScale = d3
      .scaleSequential((t) => d3.interpolateRgb(palette.soft, palette.moss)(t))
      .domain([0, maxW]);

    // Crosshair guide lines
    const hoverColRect = svg
      .append('rect')
      .attr('fill', palette.gold)
      .attr('fill-opacity', 0.08)
      .attr('pointer-events', 'none')
      .style('display', 'none');

    // Column headers (temples)
    const colHeadG = svg
      .selectAll<SVGGElement, TempleNode>('.lnw-mx-col')
      .data(cols, (c) => c.id)
      .join('g')
      .attr('class', 'lnw-mx-col')
      .attr('transform', (c) => `translate(${(xScale(c.id) || 0) + xScale.bandwidth() / 2},${topMargin - 10})`)
      .style('cursor', 'pointer')
      .on('click', (_e, c) => {
        state.selectedCellKey = '';
        state.selectedNodeId = c.id;
        renderInspectorContent(inspectorEl, dataset);
        renderDensityMatrix(stageEl, tooltipEl, inspectorEl, dataset);
      });

    colHeadG
      .append('text')
      .attr('transform', 'rotate(-40)')
      .attr('text-anchor', 'start')
      .attr('font-size', '11px')
      .attr('font-weight', (c) => (c.isHub || state.selectedNodeId === c.id ? '700' : '500'))
      .attr('fill', (c) => (c.id === state.selectedNodeId ? palette.gold : c.isHub ? palette.ink : palette.mute))
      .text((c) => shortLabel(c.name, 22) + (c.isHub ? ' ★' : ''));

    // Row headers (lineages)
    const rowHeadG = svg
      .selectAll<SVGGElement, LineageGroupNode>('.lnw-mx-row')
      .data(rows, (r) => r.id)
      .join('g')
      .attr('class', 'lnw-mx-row')
      .attr('transform', (r) => `translate(8,${(yScale(r.id) || 0) + yScale.bandwidth() / 2})`)
      .style('cursor', 'pointer')
      .on('click', (_e, r) => {
        state.selectedCellKey = '';
        state.selectedNodeId = r.id;
        renderInspectorContent(inspectorEl, dataset);
        renderDensityMatrix(stageEl, tooltipEl, inspectorEl, dataset);
      });

    rowHeadG
      .append('rect')
      .attr('x', 0)
      .attr('y', -5)
      .attr('width', 8)
      .attr('height', 10)
      .attr('rx', 2)
      .attr('fill', (r) => r.color);

    rowHeadG
      .append('text')
      .attr('x', 14)
      .attr('dy', '0.35em')
      .attr('font-size', '11.5px')
      .attr('font-weight', (r) => (state.selectedNodeId === r.id ? '700' : '500'))
      .attr('fill', palette.ink)
      .text((r) => shortLabel(r.label, 22));

    // Row totals on right
    svg
      .selectAll<SVGTextElement, LineageGroupNode>('.lnw-mx-row-tot')
      .data(rows, (r) => r.id)
      .join('text')
      .attr('x', leftMargin + cols.length * cellW + 10)
      .attr('y', (r) => (yScale(r.id) || 0) + yScale.bandwidth() / 2)
      .attr('dy', '0.35em')
      .attr('font-size', '11px')
      .attr('fill', palette.mute)
      .style('font-variant-numeric', 'tabular-nums')
      .text((r) => `${r.totalTies}`);

    // Cells
    interface MatrixDatum {
      row: LineageGroupNode;
      col: TempleNode;
      key: string;
      link: LineageTempleLink | null;
    }

    const flatCells: MatrixDatum[] = [];
    rows.forEach((r) => {
      cols.forEach((c) => {
        const key = `${r.id}::${c.id}`;
        flatCells.push({
          row: r,
          col: c,
          key,
          link: dataset.matrix.cells[key] || null,
        });
      });
    });

    const cellGroups = svg
      .selectAll<SVGGElement, MatrixDatum>('.lnw-mx-cell')
      .data(flatCells, (d) => d.key)
      .join('g')
      .attr('class', 'lnw-mx-cell')
      .attr('transform', (d) => `translate(${xScale(d.col.id) || 0},${yScale(d.row.id) || 0})`)
      .style('cursor', (d) => (d.link ? 'pointer' : 'default'));

    cellGroups
      .append('rect')
      .attr('width', xScale.bandwidth())
      .attr('height', yScale.bandwidth())
      .attr('rx', 4)
      .attr('fill', (d) => (d.link ? String(heatScale(d.link.weight)) : palette.card))
      .attr('stroke', (d) => {
        if (state.selectedCellKey === d.key) return palette.gold;
        if (d.link && d.col.isHub) return palette.gold;
        return palette.line;
      })
      .attr('stroke-width', (d) => (state.selectedCellKey === d.key ? 2 : 0.8));

    cellGroups
      .filter((d) => Boolean(d.link))
      .append('text')
      .attr('x', xScale.bandwidth() / 2)
      .attr('y', yScale.bandwidth() / 2)
      .attr('dy', '0.36em')
      .attr('text-anchor', 'middle')
      .attr('font-size', '11.5px')
      .attr('font-weight', '600')
      .style('font-variant-numeric', 'tabular-nums')
      .attr('fill', (d) => (d.link && d.link.weight >= maxW * 0.55 ? '#ffffff' : palette.ink))
      .text((d) => String(d.link?.memberCount || ''));

    cellGroups
      .on('mouseenter', (event, d) => {
        hoverColRect
          .style('display', null)
          .attr('x', xScale(d.col.id) || 0)
          .attr('y', topMargin)
          .attr('width', xScale.bandwidth())
          .attr('height', rows.length * cellH);
        if (!d.link) return;
        const rect = stageEl.getBoundingClientRect();
        tooltipEl.innerHTML = `<strong>${escapeHtml(d.row.label)} × ${escapeHtml(d.col.name)}</strong>
          <div>${d.link.memberCount} vị · ${d.link.stayCount} lượt cư trú${d.link.abbotCount ? ` · ${d.link.abbotCount} trụ trì` : ''}</div>`;
        tooltipEl.hidden = false;
        const tx = Math.min(rect.width - 240, Math.max(12, event.clientX - rect.left + 14));
        const ty = Math.min(rect.height - 96, Math.max(12, event.clientY - rect.top + 14));
        tooltipEl.style.transform = `translate(${tx}px, ${ty}px)`;
      })
      .on('mouseleave', () => {
        hoverColRect.style('display', 'none');
        tooltipEl.hidden = true;
      })
      .on('click', (_e, d) => {
        if (!d.link) return;
        state.selectedNodeId = '';
        state.selectedCellKey = d.key;
        renderInspectorContent(inspectorEl, dataset);
        renderDensityMatrix(stageEl, tooltipEl, inspectorEl, dataset);
      });
  };

  const renderAll = () => {
    if (disposed) return;
    stopSimulation();

    const dataset = buildLineageNetworkData(payload.lines, {
      scope: state.scope,
      activeLineId: payload.activeLineId,
      kindFilter: state.kindFilter,
      densityFilter: state.densityFilter,
      query: state.query,
    });

    const tFn = callbacks.t || ((s: string) => s);
    const scopeCanSwitchLines = dataset.availableLineCount >= 2;
    const scopeLabel =
      dataset.resolvedScope === 'all-lines'
        ? `${dataset.stats.lineageCount} dòng truyền thừa`
        : `${dataset.stats.lineageCount} nhánh trong ${dataset.activeLineName}`;

    container.innerHTML = `
      <div class="lnw-shell">
        <header class="lnw-header">
          <div class="lnw-title-wrap">
            <h2>${escapeHtml(tFn('Mạng lưới Tự viện & Truyền thừa'))}</h2>
            <p class="lnw-subtitle">${escapeHtml(scopeLabel)} · ${dataset.stats.templeCount} tự viện · ${dataset.stats.edgeCount} tuyến liên kết · mật độ ${dataset.stats.densityPct}%</p>
          </div>
          <div class="lnw-view-switch" role="tablist" aria-label="Kiểu hiển thị mạng lưới">
            <button type="button" role="tab" data-lnw="view" data-view="network" aria-selected="${state.view === 'network'}" class="${state.view === 'network' ? 'is-active' : ''}">Mạng lưới D3</button>
            <button type="button" role="tab" data-lnw="view" data-view="matrix" aria-selected="${state.view === 'matrix'}" class="${state.view === 'matrix' ? 'is-active' : ''}">Ma trận mật độ</button>
          </div>
        </header>

        <div class="lnw-toolbar">
          <div class="lnw-seg" role="group" aria-label="Phạm vi phân tích">
            <button type="button" data-lnw="scope" data-scope="branches" class="${dataset.resolvedScope === 'branches' ? 'is-active' : ''}">Nhánh dòng hiện tại</button>
            <button type="button" data-lnw="scope" data-scope="all-lines" class="${dataset.resolvedScope === 'all-lines' ? 'is-active' : ''}"${scopeCanSwitchLines ? '' : ' disabled title="Cần ít nhất 2 dòng có hồ sơ để so sánh liên dòng"'}>Tất cả Dòng (${dataset.availableLineCount})</button>
          </div>

          <div class="lnw-seg" role="group" aria-label="Loại cơ sở">
            <button type="button" data-lnw="kind" data-kind="all" class="${state.kindFilter === 'all' ? 'is-active' : ''}">Tất cả</button>
            <button type="button" data-lnw="kind" data-kind="temple" class="${state.kindFilter === 'temple' ? 'is-active' : ''}">Chùa</button>
            <button type="button" data-lnw="kind" data-kind="hermitage" class="${state.kindFilter === 'hermitage' ? 'is-active' : ''}">Tịnh thất</button>
          </div>

          <div class="lnw-seg" role="group" aria-label="Ngưỡng mật độ">
            <button type="button" data-lnw="density" data-density="all" class="${state.densityFilter === 'all' ? 'is-active' : ''}">Mọi liên kết</button>
            <button type="button" data-lnw="density" data-density="multi-member" class="${state.densityFilter === 'multi-member' ? 'is-active' : ''}">Từ ≥2 vị</button>
            <button type="button" data-lnw="density" data-density="hubs-only" class="${state.densityFilter === 'hubs-only' ? 'is-active' : ''}">Giao thoa (≥2)</button>
          </div>

          ${
            state.view === 'network'
              ? `<div class="lnw-seg">
                  <button type="button" data-lnw="toggleContours" aria-pressed="${state.showContours}" class="${state.showContours ? 'is-active' : ''}">Vùng mật độ</button>
                  <button type="button" data-lnw="toggleBridges" aria-pressed="${state.showTempleBridges}" class="${state.showTempleBridges ? 'is-active' : ''}">Tuyến giữa Chùa</button>
                </div>`
              : `<label class="lnw-sort-wrap">Sắp xếp <select id="lnwMatrixSort">
                  <option value="weight"${state.matrixSort === 'weight' ? ' selected' : ''}>Mật độ vị giảm dần</option>
                  <option value="lineages"${state.matrixSort === 'lineages' ? ' selected' : ''}>Số dòng giao thoa</option>
                  <option value="name"${state.matrixSort === 'name' ? ' selected' : ''}>Tên tự viện A–Z</option>
                </select></label>`
          }

          <div class="lnw-search-wrap">
            <input id="lnwSearchInput" type="search" value="${escapeHtml(state.query)}" placeholder="Tìm chùa, dòng, vị tăng ni…" aria-label="Tìm trong mạng lưới">
          </div>
        </div>

        <section class="lnw-kpis" aria-label="Chỉ số mật độ liên kết">
          <div class="lnw-kpi">
            <span class="lnw-kpi-lbl">${dataset.resolvedScope === 'all-lines' ? 'Dòng truyền thừa' : 'Nhánh tông phong'}</span>
            <strong class="lnw-kpi-val">${dataset.stats.lineageCount}</strong>
            <span class="lnw-kpi-sub">${dataset.stats.totalPeopleWithTemples} lượt gắn kết tự viện</span>
          </div>
          <div class="lnw-kpi">
            <span class="lnw-kpi-lbl">Tự viện &amp; Trú xứ</span>
            <strong class="lnw-kpi-val">${dataset.stats.templeCount}</strong>
            <span class="lnw-kpi-sub">${dataset.stats.templeCount - dataset.stats.hermitageCount} chùa · ${dataset.stats.hermitageCount} tịnh thất</span>
          </div>
          <div class="lnw-kpi">
            <span class="lnw-kpi-lbl">Mật độ liên kết</span>
            <strong class="lnw-kpi-val">${dataset.stats.densityPct}%</strong>
            <span class="lnw-kpi-sub">${dataset.stats.edgeCount} tuyến · ${dataset.stats.totalTies} hồ sơ</span>
          </div>
          <div class="lnw-kpi">
            <span class="lnw-kpi-lbl">Điểm giao thoa (≥2)</span>
            <strong class="lnw-kpi-val">${dataset.stats.hubCount}</strong>
            <span class="lnw-kpi-sub">${dataset.stats.topHub ? `${escapeHtml(shortLabel(dataset.stats.topHub.name, 22))} (${dataset.stats.topHub.lineageCount} dòng/nhánh)` : 'Chưa có điểm giao thoa'}</span>
          </div>
        </section>

        <div class="lnw-workspace">
          <div class="lnw-stage-card">
            <div id="lnwStage" class="lnw-stage"></div>
            <div id="lnwTooltip" class="lnw-tooltip" hidden></div>
          </div>
          <aside id="lnwInspector" class="lnw-inspector" aria-label="Chi tiết đối tượng được chọn"></aside>
        </div>
      </div>
    `;

    const stageEl = container.querySelector('#lnwStage') as HTMLElement;
    const tooltipEl = container.querySelector('#lnwTooltip') as HTMLElement;
    const inspectorEl = container.querySelector('#lnwInspector') as HTMLElement;

    renderInspectorContent(inspectorEl, dataset);
    if (state.view === 'matrix') {
      renderDensityMatrix(stageEl, tooltipEl, inspectorEl, dataset);
    } else {
      renderForceGraph(stageEl, tooltipEl, inspectorEl, dataset);
    }

    // Bind interactive controls
    container.querySelectorAll<HTMLElement>('[data-lnw]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        const act = btn.dataset.lnw;
        if (act === 'view' && (btn.dataset.view === 'network' || btn.dataset.view === 'matrix')) {
          state.view = btn.dataset.view;
          renderAll();
        } else if (act === 'scope' && (btn.dataset.scope === 'branches' || btn.dataset.scope === 'all-lines')) {
          state.scope = btn.dataset.scope;
          state.selectedNodeId = '';
          state.selectedCellKey = '';
          renderAll();
        } else if (act === 'kind' && (btn.dataset.kind === 'all' || btn.dataset.kind === 'temple' || btn.dataset.kind === 'hermitage')) {
          state.kindFilter = btn.dataset.kind;
          state.selectedNodeId = '';
          state.selectedCellKey = '';
          renderAll();
        } else if (act === 'density' && (btn.dataset.density === 'all' || btn.dataset.density === 'multi-member' || btn.dataset.density === 'hubs-only')) {
          state.densityFilter = btn.dataset.density;
          state.selectedNodeId = '';
          state.selectedCellKey = '';
          renderAll();
        } else if (act === 'toggleContours') {
          state.showContours = !state.showContours;
          renderAll();
        } else if (act === 'toggleBridges') {
          state.showTempleBridges = !state.showTempleBridges;
          renderAll();
        } else if (act === 'clearSelection') {
          state.selectedNodeId = '';
          state.selectedCellKey = '';
          renderAll();
        } else if (act === 'selectNode' && btn.dataset.nodeId) {
          e.stopPropagation();
          state.selectedCellKey = '';
          state.selectedNodeId = btn.dataset.nodeId;
          renderAll();
        } else if (act === 'openPerson' && btn.dataset.id) {
          callbacks.onOpenPerson?.(btn.dataset.id, btn.dataset.lineId || '');
        } else if (act === 'openTempleHistory' && btn.dataset.name) {
          callbacks.onOpenTempleHistory?.(btn.dataset.name, btn.dataset.placeId || '');
        } else if (act === 'openTempleAbbots' && btn.dataset.name) {
          callbacks.onOpenTempleAbbots?.(btn.dataset.name, btn.dataset.placeId || '');
        } else if (act === 'switchLine' && btn.dataset.lineId) {
          callbacks.onSwitchLine?.(btn.dataset.lineId);
        }
      });
    });

    const searchInput = container.querySelector('#lnwSearchInput') as HTMLInputElement | null;
    if (searchInput) {
      let timer: ReturnType<typeof setTimeout> | null = null;
      searchInput.addEventListener('input', () => {
        state.query = searchInput.value;
        if (timer) clearTimeout(timer);
        timer = setTimeout(() => {
          const caret = searchInput.selectionStart;
          renderAll();
          const re = container.querySelector('#lnwSearchInput') as HTMLInputElement | null;
          if (re) {
            re.focus();
            if (caret !== null) re.setSelectionRange(caret, caret);
          }
        }, 120);
      });
    }

    const matrixSortSel = container.querySelector('#lnwMatrixSort') as HTMLSelectElement | null;
    if (matrixSortSel) {
      matrixSortSel.addEventListener('change', () => {
        const val = matrixSortSel.value;
        if (val === 'weight' || val === 'lineages' || val === 'name') {
          state.matrixSort = val;
          renderDensityMatrix(stageEl, tooltipEl, inspectorEl, dataset);
        }
      });
    }

    if (typeof ResizeObserver !== 'undefined') {
      let lastW = stageEl.clientWidth;
      activeRo = new ResizeObserver(() => {
        if (disposed) return;
        const w = stageEl.clientWidth;
        if (Math.abs(w - lastW) > 64) {
          lastW = w;
          renderAll();
        }
      });
      activeRo.observe(stageEl);
    }
  };

  renderAll();

  return {
    destroy: () => {
      disposed = true;
      stopSimulation();
      container.innerHTML = '';
    },
    getState: () => ({ ...state }),
  };
}

declare global {
  interface Window {
    TTLineageNetwork?: {
      buildData: typeof buildLineageNetworkData;
      mount: typeof mountLineageNetwork;
    };
  }
}

if (typeof window !== 'undefined') {
  window.TTLineageNetwork = {
    buildData: buildLineageNetworkData,
    mount: mountLineageNetwork,
  };
}
