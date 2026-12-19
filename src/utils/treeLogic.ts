import type {
  BranchNumber,
  BvCreditTarget,
  Member,
  PayoutPreview,
  PortalRole,
  RankBasis,
  RankRule,
  Settlement,
  SubAdmin,
} from '../types/business';

export const DEFAULT_PAYOUT_RATE = 0.125;
export const DEFAULT_USER_PASSWORD = 'BTEAM2015';

export function getBvTargetLabel(creditTarget?: BvCreditTarget): string {
  if (creditTarget === 'branch1') return 'Branch 1';
  if (creditTarget === 'branch2') return 'Branch 2';
  return 'Main ID (Personal)';
}

export function computeBranchVolumeSummary(
  branch1ActiveBv: number,
  branch2ActiveBv: number
): {
  b1ActiveBv: number;
  b2ActiveBv: number;
  matchedBv: number;
  differenceBv: number;
  carryForwardBranch1: number;
  carryForwardBranch2: number;
  strongerBranch: 1 | 2 | 0;
} {
  const b1ActiveBv = Math.max(0, branch1ActiveBv);
  const b2ActiveBv = Math.max(0, branch2ActiveBv);
  const matchedBv = Math.min(b1ActiveBv, b2ActiveBv);
  const carryForwardBranch1 = Number((b1ActiveBv - matchedBv).toFixed(2));
  const carryForwardBranch2 = Number((b2ActiveBv - matchedBv).toFixed(2));
  const differenceBv = Number(Math.abs(b1ActiveBv - b2ActiveBv).toFixed(2));
  const strongerBranch = b1ActiveBv > b2ActiveBv ? 1 : b2ActiveBv > b1ActiveBv ? 2 : 0;

  return {
    b1ActiveBv,
    b2ActiveBv,
    matchedBv,
    differenceBv,
    carryForwardBranch1,
    carryForwardBranch2,
    strongerBranch,
  };
}

export function computePayoutPreview(
  branch1ActiveBv: number,
  branch2ActiveBv: number,
  payoutRate = DEFAULT_PAYOUT_RATE
): PayoutPreview {
  const b1 = Math.max(0, branch1ActiveBv);
  const b2 = Math.max(0, branch2ActiveBv);
  const matchedBv = Math.min(b1, b2);
  const payoutAmount = Number((matchedBv * payoutRate).toFixed(2));
  const carryForwardBranch1 = Number((b1 - matchedBv).toFixed(2));
  const carryForwardBranch2 = Number((b2 - matchedBv).toFixed(2));
  const strongerBranch = b1 > b2 ? 1 : b2 > b1 ? 2 : 0;

  return {
    matchedBv,
    payoutAmount,
    carryForwardBranch1,
    carryForwardBranch2,
    strongerBranch,
  };
}

export function getRankMetric(member: Member, basis: RankBasis): number {
  if (basis === 'weaker_branch') {
    return Math.min(member.branch1TotalBv, member.branch2TotalBv);
  }
  if (basis === 'personal_plus_team') {
    return member.personalBv + Math.min(member.branch1TotalBv, member.branch2TotalBv);
  }
  return member.personalBv + member.branch1TotalBv + member.branch2TotalBv;
}

export function computeRankForMember(
  member: Member,
  rankRules: RankRule[],
  basis: RankBasis
): { rankLevel: number; rankName: string } {
  const sortedRules = [...rankRules].sort((a, b) => a.level - b.level);
  if (sortedRules.length === 0) {
    return { rankLevel: member.rankLevel, rankName: member.rankName || 'Member' };
  }

  const metric = getRankMetric(member, basis);
  let matchedRule: RankRule | null = null;

  for (const rule of sortedRules) {
    if (metric >= rule.minBv) {
      matchedRule = rule;
    }
  }

  // Rank never lowers automatically once achieved
  const matchedLevel = matchedRule ? matchedRule.level : 0;
  if (matchedLevel <= member.rankLevel) {
    const existingRule = sortedRules.find((r) => r.level === member.rankLevel);
    return {
      rankLevel: member.rankLevel,
      rankName: existingRule ? existingRule.name : member.rankName || 'Starter',
    };
  }

  return {
    rankLevel: matchedRule!.level,
    rankName: matchedRule!.name,
  };
}

export function applyBvDeltaToTree(
  members: Member[],
  buyerId: string,
  deltaBv: number,
  rankRules: RankRule[],
  rankBasis: RankBasis,
  nowIso: string,
  creditTarget: BvCreditTarget = 'personal'
): { updatedMembers: Member[]; touchedIds: string[] } {
  if (deltaBv === 0) {
    return { updatedMembers: members, touchedIds: [] };
  }

  const map = new Map<string, Member>();
  for (const m of members) {
    map.set(m.id, { ...m });
  }

  const buyer = map.get(buyerId);
  if (!buyer) {
    return { updatedMembers: members, touchedIds: [] };
  }

  const touched = new Set<string>();

  // 1. Credit target slot on the member (Personal Main ID, Branch 1, or Branch 2) and evaluate rank
  if (creditTarget === 'branch1') {
    buyer.branch1TotalBv = Math.max(0, Number((buyer.branch1TotalBv + deltaBv).toFixed(2)));
    buyer.branch1ActiveBv = Math.max(0, Number((buyer.branch1ActiveBv + deltaBv).toFixed(2)));
  } else if (creditTarget === 'branch2') {
    buyer.branch2TotalBv = Math.max(0, Number((buyer.branch2TotalBv + deltaBv).toFixed(2)));
    buyer.branch2ActiveBv = Math.max(0, Number((buyer.branch2ActiveBv + deltaBv).toFixed(2)));
  } else {
    buyer.personalBv = Math.max(0, Number((buyer.personalBv + deltaBv).toFixed(2)));
  }
  const buyerRank = computeRankForMember(buyer, rankRules, rankBasis);
  buyer.rankLevel = buyerRank.rankLevel;
  buyer.rankName = buyerRank.rankName;
  buyer.updatedAt = nowIso;
  touched.add(buyer.id);

  // 2. Walk up the upline tree all the way to the root
  let current: Member = buyer;
  const visited = new Set<string>([buyer.id]);

  while (current.uplineId) {
    if (visited.has(current.uplineId)) {
      break;
    }
    const upline = map.get(current.uplineId);
    if (!upline) {
      break;
    }
    visited.add(upline.id);

    const branch: BranchNumber = current.uplineBranch === 2 ? 2 : 1;
    if (branch === 1) {
      upline.branch1TotalBv = Math.max(0, Number((upline.branch1TotalBv + deltaBv).toFixed(2)));
      upline.branch1ActiveBv = Math.max(0, Number((upline.branch1ActiveBv + deltaBv).toFixed(2)));
    } else {
      upline.branch2TotalBv = Math.max(0, Number((upline.branch2TotalBv + deltaBv).toFixed(2)));
      upline.branch2ActiveBv = Math.max(0, Number((upline.branch2ActiveBv + deltaBv).toFixed(2)));
    }

    const uplineRank = computeRankForMember(upline, rankRules, rankBasis);
    upline.rankLevel = uplineRank.rankLevel;
    upline.rankName = uplineRank.rankName;
    upline.updatedAt = nowIso;
    touched.add(upline.id);

    current = upline;
  }

  const updatedMembers = members.map((m) => map.get(m.id) ?? m);
  return { updatedMembers, touchedIds: Array.from(touched) };
}

export function recomputeAllRanks(
  members: Member[],
  rankRules: RankRule[],
  rankBasis: RankBasis,
  nowIso: string
): { updatedMembers: Member[]; touchedIds: string[] } {
  const touchedIds: string[] = [];
  const updatedMembers = members.map((m) => {
    const nextRank = computeRankForMember(m, rankRules, rankBasis);
    if (nextRank.rankLevel !== m.rankLevel || nextRank.rankName !== m.rankName) {
      touchedIds.push(m.id);
      return {
        ...m,
        rankLevel: nextRank.rankLevel,
        rankName: nextRank.rankName,
        updatedAt: nowIso,
      };
    }
    return m;
  });
  return { updatedMembers, touchedIds };
}

export function settleWeeklyPayouts(
  members: Member[],
  cycleLabel: string,
  payoutRate: number,
  nowIso: string,
  idPrefix = 'stl'
): {
  updatedMembers: Member[];
  touchedIds: string[];
  settlements: Settlement[];
} {
  const settlements: Settlement[] = [];
  const touchedIds: string[] = [];

  const updatedMembers = members.map((m, index) => {
    const preview = computePayoutPreview(m.branch1ActiveBv, m.branch2ActiveBv, payoutRate);
    if (preview.matchedBv <= 0) {
      return m;
    }

    touchedIds.push(m.id);
    settlements.push({
      id: `${idPrefix}_${Date.now()}_${index}`,
      cycleLabel,
      memberId: m.id,
      memberCode: m.memberCode,
      memberName: m.name,
      ownerUid: m.ownerUid,
      branch1Before: m.branch1ActiveBv,
      branch2Before: m.branch2ActiveBv,
      matchedBv: preview.matchedBv,
      payoutRate,
      payoutAmount: preview.payoutAmount,
      carryForwardBranch1: preview.carryForwardBranch1,
      carryForwardBranch2: preview.carryForwardBranch2,
      createdAt: nowIso,
    });

    return {
      ...m,
      branch1ActiveBv: preview.carryForwardBranch1,
      branch2ActiveBv: preview.carryForwardBranch2,
      totalPaidIncome: Number((m.totalPaidIncome + preview.payoutAmount).toFixed(2)),
      updatedAt: nowIso,
    };
  });

  return { updatedMembers, touchedIds, settlements };
}

export function buildAncestorChain(
  members: Member[],
  uplineId: string | null
): { ancestorIds: string[]; ancestorUids: string[] } {
  const map = new Map(members.map((m) => [m.id, m]));
  const ancestorIds: string[] = [];
  const ancestorUids: string[] = [];
  const visited = new Set<string>();

  let currentId = uplineId;
  while (currentId && !visited.has(currentId) && ancestorIds.length < 48) {
    visited.add(currentId);
    const parent = map.get(currentId);
    if (!parent) break;
    ancestorIds.push(parent.id);
    if (parent.ownerUid && !ancestorUids.includes(parent.ownerUid)) {
      ancestorUids.push(parent.ownerUid);
    }
    currentId = parent.uplineId;
  }

  return { ancestorIds, ancestorUids };
}

export function getDownlineMembers(members: Member[], rootId: string): Member[] {
  const result: Member[] = [];
  const queue = [rootId];
  const visited = new Set<string>([rootId]);

  while (queue.length > 0) {
    const currentId = queue.shift()!;
    const children = members.filter((m) => m.uplineId === currentId);
    for (const child of children) {
      if (!visited.has(child.id)) {
        visited.add(child.id);
        result.push(child);
        queue.push(child.id);
      }
    }
  }

  return result;
}

export function getBranchSubtreeStats(
  members: Member[],
  leaderId: string,
  branch: BranchNumber
): { count: number; totalPersonalBv: number } {
  const directChildren = members.filter(
    (m) => m.uplineId === leaderId && m.uplineBranch === branch
  );
  let count = 0;
  let totalPersonalBv = 0;

  for (const child of directChildren) {
    count += 1;
    totalPersonalBv += child.personalBv;
    const sub = getDownlineMembers(members, child.id);
    count += sub.length;
    totalPersonalBv += sub.reduce((sum, item) => sum + item.personalBv, 0);
  }

  return { count, totalPersonalBv };
}

export function wouldCreateCycle(
  members: Member[],
  memberId: string,
  candidateUplineId: string | null
): boolean {
  if (!candidateUplineId) return false;
  if (candidateUplineId === memberId) return true;
  const downline = getDownlineMembers(members, memberId);
  return downline.some((m) => m.id === candidateUplineId);
}

export type MemberSortField =
  | 'memberCode'
  | 'name'
  | 'rankLevel'
  | 'branch1TotalBv'
  | 'branch2TotalBv'
  | 'personalBv'
  | 'createdAt';

export interface MemberQueryOptions {
  searchQuery: string;
  rankFilter: number | 'all';
  rankFilterMode?: 'exact' | 'minimum';
  branchFilter: 'all' | '1' | '2';
  sortField: MemberSortField;
  sortDir: 'asc' | 'desc';
  page: number;
  pageSize: number;
}

export function filterAndPaginateMembers(
  members: Member[],
  options: MemberQueryOptions
): {
  items: Member[];
  totalMatched: number;
  totalPages: number;
  safePage: number;
} {
  const q = options.searchQuery.trim().toLowerCase();

  const filtered = members.filter((m) => {
    if (q) {
      const haystack = [
        m.name,
        m.memberCode,
        m.mobile,
        m.teamName,
        m.place || '',
        m.rankName,
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(q)) return false;
    }

    if (options.rankFilter !== 'all') {
      if (options.rankFilterMode === 'exact') {
        if (m.rankLevel !== options.rankFilter) return false;
      } else {
        if (m.rankLevel < options.rankFilter) return false;
      }
    }

    if (options.branchFilter !== 'all') {
      const targetBranch = options.branchFilter === '1' ? 1 : 2;
      if (m.uplineBranch !== targetBranch) return false;
    }

    return true;
  });

  const sorted = [...filtered].sort((a, b) => {
    const dir = options.sortDir === 'asc' ? 1 : -1;
    switch (options.sortField) {
      case 'name':
        return a.name.localeCompare(b.name) * dir;
      case 'memberCode':
        return a.memberCode.localeCompare(b.memberCode, undefined, { numeric: true }) * dir;
      case 'rankLevel':
        return (a.rankLevel - b.rankLevel) * dir;
      case 'branch1TotalBv':
        return (a.branch1TotalBv - b.branch1TotalBv) * dir;
      case 'branch2TotalBv':
        return (a.branch2TotalBv - b.branch2TotalBv) * dir;
      case 'personalBv':
        return (a.personalBv - b.personalBv) * dir;
      case 'createdAt':
      default:
        return a.createdAt.localeCompare(b.createdAt) * dir;
    }
  });

  const pageSize = Math.max(1, options.pageSize);
  const totalMatched = sorted.length;
  const totalPages = Math.max(1, Math.ceil(totalMatched / pageSize));
  const safePage = Math.min(Math.max(1, options.page), totalPages);
  const start = (safePage - 1) * pageSize;

  return {
    items: sorted.slice(start, start + pageSize),
    totalMatched,
    totalPages,
    safePage,
  };
}

function normalizePhoneValue(value: string): string {
  return value.replace(/[\s()-]+/g, '').toLowerCase();
}

function matchesPhone(memberMobile: string, query: string): boolean {
  const normMember = normalizePhoneValue(memberMobile);
  const normQuery = normalizePhoneValue(query);
  if (!normQuery || !/\d/.test(normQuery)) return false;
  return normMember === normQuery;
}

function normalizeAlphabeticName(value: string): string {
  const cleaned = value.trim().toLowerCase().replace(/\s+/g, ' ');
  if (!cleaned || /\d/.test(cleaned) || cleaned.length < 4) return '';
  return cleaned.replace(/(.)\1+/g, '$1');
}

function matchesNameVariant(memberName: string, query: string): boolean {
  const qNorm = normalizeAlphabeticName(query);
  const nameNorm = normalizeAlphabeticName(memberName);
  if (!qNorm || !nameNorm) return false;
  return nameNorm === qNorm;
}

export function verifyUserPassword(storedPassword: string, enteredPassword: string): boolean {
  if (!storedPassword || !enteredPassword) return false;
  if (enteredPassword === storedPassword) return true;
  if (storedPassword === DEFAULT_USER_PASSWORD) {
    const normalized = enteredPassword.trim().toUpperCase().replace(/\s+/g, '');
    return normalized === DEFAULT_USER_PASSWORD;
  }
  return enteredPassword.trim() === storedPassword;
}

export function findSubAdminByIdentifier(
  subAdmins: SubAdmin[],
  members: Member[],
  identifier: string
): SubAdmin | null {
  const q = identifier.trim().toLowerCase();
  if (!q) return null;

  const direct = subAdmins.find((sa) => sa.username.trim().toLowerCase() === q);
  if (direct) return direct;

  // Match linked member by Member ID, normalized Phone Number, full name, or doubled-letter name variant
  const matchedMember = members.find(
    (m) =>
      m.memberCode.toLowerCase() === q ||
      m.mobile.toLowerCase() === q ||
      matchesPhone(m.mobile, q) ||
      m.name.trim().toLowerCase() === q ||
      matchesNameVariant(m.name, q)
  );
  if (!matchedMember) return null;

  return (
    subAdmins.find(
      (sa) =>
        sa.scopedMemberId === matchedMember.id ||
        sa.username.trim().toLowerCase() === matchedMember.memberCode.toLowerCase() ||
        sa.username.trim().toLowerCase() === matchedMember.id.toLowerCase()
    ) ?? null
  );
}

export function findMemberForLogin(
  members: Member[],
  identifier: string,
  password: string,
  excludeRootId?: string
): Member | null {
  const q = identifier.trim().toLowerCase();
  if (!q || !password) return null;

  const pool = excludeRootId ? members.filter((m) => m.id !== excludeRootId) : members;

  // Priority 1: Member ID or Phone Number or exact full name (or spelling variant)
  const exactMatches = pool.filter(
    (m) =>
      m.memberCode.toLowerCase() === q ||
      m.mobile.toLowerCase() === q ||
      matchesPhone(m.mobile, q) ||
      m.name.trim().toLowerCase() === q ||
      matchesNameVariant(m.name, q)
  );
  const exactAuthed = exactMatches.find((m) => verifyUserPassword(m.pinCode, password));
  if (exactAuthed) return exactAuthed;

  // Priority 2: first name match (case-insensitive)
  const firstNameMatches = pool.filter((m) => {
    const firstName = m.name.trim().split(/\s+/)[0]?.toLowerCase() || '';
    return firstName === q || matchesNameVariant(firstName, q);
  });
  return firstNameMatches.find((m) => verifyUserPassword(m.pinCode, password)) ?? null;
}

export function isRootMemberIdentifier(
  members: Member[],
  identifier: string,
  rootMemberId?: string
): boolean {
  if (!rootMemberId) return false;
  const q = identifier.trim().toLowerCase();
  if (!q) return false;
  const root = members.find((m) => m.id === rootMemberId);
  if (!root) return false;
  const firstName = root.name.trim().split(/\s+/)[0]?.toLowerCase() || '';
  return (
    root.memberCode.toLowerCase() === q ||
    root.mobile.toLowerCase() === q ||
    matchesPhone(root.mobile, q) ||
    root.name.trim().toLowerCase() === q ||
    firstName === q
  );
}

export function isMemberInLeaderScope(
  members: Member[],
  leaderId: string,
  targetMemberId: string,
  includeSelf = true
): boolean {
  if (!leaderId || !targetMemberId) return false;
  if (includeSelf && leaderId === targetMemberId) {
    return members.some((m) => m.id === leaderId);
  }
  return getDownlineMembers(members, leaderId).some((m) => m.id === targetMemberId);
}

export function hasMemberIdentifierMatch(
  members: Member[],
  identifier: string,
  excludeRootId?: string
): boolean {
  const q = identifier.trim().toLowerCase();
  if (!q) return false;
  const pool = excludeRootId ? members.filter((m) => m.id !== excludeRootId) : members;
  return pool.some((m) => {
    const firstName = m.name.trim().split(/\s+/)[0]?.toLowerCase() || '';
    return (
      m.memberCode.toLowerCase() === q ||
      m.mobile.toLowerCase() === q ||
      matchesPhone(m.mobile, q) ||
      m.name.trim().toLowerCase() === q ||
      matchesNameVariant(m.name, q) ||
      firstName === q ||
      matchesNameVariant(firstName, q)
    );
  });
}

export function canViewWeeklyPayouts(role: PortalRole | undefined): boolean {
  return role === 'super_admin';
}

export function isSuperAdminRole(role: PortalRole | undefined): boolean {
  return role === 'super_admin';
}

export function isAnyAdminRole(role: PortalRole | undefined): boolean {
  return role === 'super_admin' || role === 'admin';
}

export function resolveAdminScopedMembers(
  members: Member[],
  scopedMemberId: string | null | undefined
): Member[] {
  if (!scopedMemberId) return members;
  const scopedRoot = members.find((m) => m.id === scopedMemberId);
  if (!scopedRoot) return [];
  return [scopedRoot, ...getDownlineMembers(members, scopedRoot.id)];
}

export function resolveEffectiveAppName(options: {
  role?: PortalRole;
  subAdminId?: string | null;
  memberId?: string | null;
  subAdmins?: SubAdmin[];
  members?: Member[];
  globalAppName?: string;
}): string {
  const fallback = options.globalAppName?.trim() || 'Heebaws';
  if (options.role === 'super_admin') {
    return fallback;
  }

  const subAdmins = options.subAdmins ?? [];
  if (options.role === 'admin' && options.subAdminId) {
    const match = subAdmins.find((a) => a.id === options.subAdminId);
    if (match?.appName.trim()) {
      return match.appName.trim();
    }
    return fallback;
  }

  if (options.memberId && options.members && subAdmins.length > 0) {
    const adminByScopedId = new Map<string, SubAdmin>();
    for (const sa of subAdmins) {
      if (sa.scopedMemberId && sa.appName.trim()) {
        adminByScopedId.set(sa.scopedMemberId, sa);
      }
    }
    if (adminByScopedId.size > 0) {
      const memberMap = new Map(options.members.map((m) => [m.id, m]));
      const visited = new Set<string>();
      let cursor = memberMap.get(options.memberId);
      while (cursor && !visited.has(cursor.id)) {
        visited.add(cursor.id);
        const scopedAdmin = adminByScopedId.get(cursor.id);
        if (scopedAdmin?.appName.trim()) {
          return scopedAdmin.appName.trim();
        }
        cursor = cursor.uplineId ? memberMap.get(cursor.uplineId) : undefined;
      }
    }
  }

  return fallback;
}

export function computeInitialMemberBvAndRank(
  input: {
    personalBv?: number;
    branch1Bv?: number;
    branch2Bv?: number;
  },
  rankRules: RankRule[],
  rankBasis: RankBasis
): {
  personalBv: number;
  branch1TotalBv: number;
  branch2TotalBv: number;
  branch1ActiveBv: number;
  branch2ActiveBv: number;
  rankLevel: number;
  rankName: string;
} {
  const personalBv = Math.max(0, Number(Number(input.personalBv || 0).toFixed(2)) || 0);
  const branch1Bv = Math.max(0, Number(Number(input.branch1Bv || 0).toFixed(2)) || 0);
  const branch2Bv = Math.max(0, Number(Number(input.branch2Bv || 0).toFixed(2)) || 0);
  const placeholder: Member = {
    id: 'temp',
    memberCode: 'TEMP',
    name: 'Temp',
    mobile: '00000',
    teamName: 'Temp',
    uplineId: null,
    uplineBranch: 1,
    ancestorIds: [],
    ancestorUids: [],
    ownerUid: '',
    personalBv,
    branch1TotalBv: branch1Bv,
    branch2TotalBv: branch2Bv,
    branch1ActiveBv: branch1Bv,
    branch2ActiveBv: branch2Bv,
    totalPaidIncome: 0,
    rankLevel: 0,
    rankName: 'Starter',
    remarks: '',
    pinCode: DEFAULT_USER_PASSWORD,
    createdAt: '',
    updatedAt: '',
  };
  const rank = computeRankForMember(placeholder, rankRules, rankBasis);
  return {
    personalBv,
    branch1TotalBv: branch1Bv,
    branch2TotalBv: branch2Bv,
    branch1ActiveBv: branch1Bv,
    branch2ActiveBv: branch2Bv,
    rankLevel: rank.rankLevel,
    rankName: rank.rankName,
  };
}

export function getLeaderVolumeSummary(
  member: Member,
  downlineCount: number,
  confirmedTeamOrders: number
): {
  matchedActiveBv: number;
  b1ActiveBv: number;
  b2ActiveBv: number;
  downlineCount: number;
  confirmedTeamOrders: number;
} {
  const b1 = Math.max(0, member.branch1ActiveBv);
  const b2 = Math.max(0, member.branch2ActiveBv);
  return {
    matchedActiveBv: Math.min(b1, b2),
    b1ActiveBv: b1,
    b2ActiveBv: b2,
    downlineCount: Math.max(0, downlineCount),
    confirmedTeamOrders: Math.max(0, confirmedTeamOrders),
  };
}

/**
 * Instant type-to-search matcher for member pickers.
 * Matches single letters or words anywhere in name, ID, mobile, place, team, or rank,
 * ranking name prefix/substring matches above secondary field matches.
 */
export function filterMembersBySearch(
  members: Member[],
  query: string,
  limit = 100
): Member[] {
  const q = query.trim().toLowerCase();
  if (!q) {
    return members.slice(0, limit);
  }

  const scored: Array<{ member: Member; score: number }> = [];
  for (const m of members) {
    const name = m.name.toLowerCase();
    const code = m.memberCode.toLowerCase();
    const mobile = m.mobile.toLowerCase();
    const place = (m.place || '').toLowerCase();
    const team = m.teamName.toLowerCase();

    let score = -1;
    if (name.startsWith(q)) {
      score = 0;
    } else if (name.split(/\s+/).some((w) => w.startsWith(q))) {
      score = 1;
    } else if (name.includes(q)) {
      score = 2;
    } else if (code.startsWith(q)) {
      score = 3;
    } else if (code.includes(q)) {
      score = 4;
    } else if (mobile.includes(q)) {
      score = 5;
    } else if (place.includes(q)) {
      score = 6;
    } else if (team.includes(q)) {
      score = 7;
    }

    if (score >= 0) {
      scored.push({ member: m, score });
    }
  }

  scored.sort((a, b) => a.score - b.score || a.member.name.localeCompare(b.member.name));
  return scored.slice(0, limit).map((s) => s.member);
}

export interface InsertBetweenInput {
  targetChildId: string;
  newMember: Member;
  childBranchOnNew: BranchNumber;
  carrySubtreeBvToNewBranch?: boolean;
  rankRules: RankRule[];
  rankBasis: RankBasis;
  nowIso: string;
}

/**
 * Inserts a new member A between an existing child B and B's current upline U.
 * - A sits under U on B's original uplineBranch.
 * - B is re-parented under A on `childBranchOnNew`.
 * - Rebuilds ancestorIds & ancestorUids for A, B, and every descendant of B.
 * - Leaves U's existing BV totals untouched (no double-counting).
 */
export function insertMemberBetween(
  members: Member[],
  input: InsertBetweenInput
): {
  ok: boolean;
  error?: string;
  updatedMembers: Member[];
  touchedIds: string[];
  insertedMember?: Member;
  movedChild?: Member;
} {
  const targetChild = members.find((m) => m.id === input.targetChildId);
  if (!targetChild) {
    return { ok: false, error: 'Target member not found.', updatedMembers: members, touchedIds: [] };
  }
  if (!targetChild.uplineId) {
    return {
      ok: false,
      error: 'Cannot insert above a top-level root member with no upline.',
      updatedMembers: members,
      touchedIds: [],
    };
  }
  const upperUpline = members.find((m) => m.id === targetChild.uplineId);
  if (!upperUpline) {
    return {
      ok: false,
      error: 'Current upline member could not be found.',
      updatedMembers: members,
      touchedIds: [],
    };
  }
  if (
    members.some(
      (m) =>
        m.id === input.newMember.id ||
        m.memberCode.toLowerCase() === input.newMember.memberCode.toLowerCase()
    )
  ) {
    return {
      ok: false,
      error: `Member ID "${input.newMember.memberCode}" already exists.`,
      updatedMembers: members,
      touchedIds: [],
    };
  }

  const carryBv = Boolean(input.carrySubtreeBvToNewBranch);
  const childTotalSubtreeBv = Math.max(
    0,
    Number((targetChild.personalBv + targetChild.branch1TotalBv + targetChild.branch2TotalBv).toFixed(2))
  );
  const childActiveSubtreeBv = Math.max(
    0,
    Number((targetChild.personalBv + targetChild.branch1ActiveBv + targetChild.branch2ActiveBv).toFixed(2))
  );

  const upperChain = buildAncestorChain(members, upperUpline.id);
  const insertedBase: Member = {
    ...input.newMember,
    uplineId: upperUpline.id,
    uplineBranch: targetChild.uplineBranch,
    ancestorIds: upperChain.ancestorIds,
    ancestorUids: upperChain.ancestorUids,
    branch1TotalBv:
      carryBv && input.childBranchOnNew === 1
        ? Number((input.newMember.branch1TotalBv + childTotalSubtreeBv).toFixed(2))
        : input.newMember.branch1TotalBv,
    branch2TotalBv:
      carryBv && input.childBranchOnNew === 2
        ? Number((input.newMember.branch2TotalBv + childTotalSubtreeBv).toFixed(2))
        : input.newMember.branch2TotalBv,
    branch1ActiveBv:
      carryBv && input.childBranchOnNew === 1
        ? Number((input.newMember.branch1ActiveBv + childActiveSubtreeBv).toFixed(2))
        : input.newMember.branch1ActiveBv,
    branch2ActiveBv:
      carryBv && input.childBranchOnNew === 2
        ? Number((input.newMember.branch2ActiveBv + childActiveSubtreeBv).toFixed(2))
        : input.newMember.branch2ActiveBv,
    updatedAt: input.nowIso,
  };
  const insertedRank = computeRankForMember(insertedBase, input.rankRules, input.rankBasis);
  const insertedMember: Member = {
    ...insertedBase,
    rankLevel: insertedRank.rankLevel,
    rankName: insertedRank.rankName,
  };

  // Assemble working array with A added and B re-parented under A
  const working: Member[] = members.map((m) =>
    m.id === targetChild.id
      ? {
          ...m,
          uplineId: insertedMember.id,
          uplineBranch: input.childBranchOnNew,
          updatedAt: input.nowIso,
        }
      : { ...m }
  );
  working.push(insertedMember);

  // Recompute ancestor chains for B and all descendants of B (BFS avoids recursion limits)
  const descendants = getDownlineMembers(working, insertedMember.id);
  const touchedSet = new Set<string>([insertedMember.id, targetChild.id]);
  for (const desc of descendants) {
    touchedSet.add(desc.id);
  }

  const finalMembers = working.map((m) => {
    if (!touchedSet.has(m.id)) return m;
    const chain = buildAncestorChain(working, m.uplineId);
    return {
      ...m,
      ancestorIds: chain.ancestorIds,
      ancestorUids: chain.ancestorUids,
      updatedAt: input.nowIso,
    };
  });

  const finalInserted = finalMembers.find((m) => m.id === insertedMember.id)!;
  const finalChild = finalMembers.find((m) => m.id === targetChild.id)!;

  return {
    ok: true,
    updatedMembers: finalMembers,
    touchedIds: Array.from(touchedSet),
    insertedMember: finalInserted,
    movedChild: finalChild,
  };
}

export interface DirectBvUpdateInput {
  memberId: string;
  personalBv: number;
  branch1TotalBv: number;
  branch2TotalBv: number;
  branch1ActiveBv?: number;
  branch2ActiveBv?: number;
  propagateDiffToUplines?: boolean;
  rankRules: RankRule[];
  rankBasis: RankBasis;
  nowIso: string;
}

/**
 * Directly updates a member's Personal, Branch 1, and Branch 2 BV values.
 * Optionally propagates the net difference (new - old) up the upline chain
 * so parent branch totals stay synchronized. Ranks only upgrade upward.
 */
export function updateMemberBvDirect(
  members: Member[],
  input: DirectBvUpdateInput
): {
  ok: boolean;
  error?: string;
  updatedMembers: Member[];
  touchedIds: string[];
  deltas: {
    personalDelta: number;
    branch1TotalDelta: number;
    branch2TotalDelta: number;
    netTotalDelta: number;
    netActiveDelta: number;
  };
} {
  const existing = members.find((m) => m.id === input.memberId);
  if (!existing) {
    return {
      ok: false,
      error: 'Member not found.',
      updatedMembers: members,
      touchedIds: [],
      deltas: {
        personalDelta: 0,
        branch1TotalDelta: 0,
        branch2TotalDelta: 0,
        netTotalDelta: 0,
        netActiveDelta: 0,
      },
    };
  }

  const sanitize = (value: number | undefined, fallback: number): number => {
    if (value === undefined) return fallback;
    if (!Number.isFinite(value) || value < 0) return NaN;
    return Number(value.toFixed(2));
  };

  const nextPersonal = sanitize(input.personalBv, existing.personalBv);
  const nextB1Total = sanitize(input.branch1TotalBv, existing.branch1TotalBv);
  const nextB2Total = sanitize(input.branch2TotalBv, existing.branch2TotalBv);
  const personalDelta = Number((nextPersonal - existing.personalBv).toFixed(2));
  const branch1TotalDelta = Number((nextB1Total - existing.branch1TotalBv).toFixed(2));
  const branch2TotalDelta = Number((nextB2Total - existing.branch2TotalBv).toFixed(2));

  const nextB1Active =
    input.branch1ActiveBv !== undefined
      ? sanitize(input.branch1ActiveBv, existing.branch1ActiveBv)
      : Math.max(0, Number((existing.branch1ActiveBv + branch1TotalDelta).toFixed(2)));
  const nextB2Active =
    input.branch2ActiveBv !== undefined
      ? sanitize(input.branch2ActiveBv, existing.branch2ActiveBv)
      : Math.max(0, Number((existing.branch2ActiveBv + branch2TotalDelta).toFixed(2)));

  if (
    Number.isNaN(nextPersonal) ||
    Number.isNaN(nextB1Total) ||
    Number.isNaN(nextB2Total) ||
    Number.isNaN(nextB1Active) ||
    Number.isNaN(nextB2Active)
  ) {
    return {
      ok: false,
      error: 'BV values must be valid numbers of 0 or greater.',
      updatedMembers: members,
      touchedIds: [],
      deltas: {
        personalDelta: 0,
        branch1TotalDelta: 0,
        branch2TotalDelta: 0,
        netTotalDelta: 0,
        netActiveDelta: 0,
      },
    };
  }

  const branch1ActiveDelta = Number((nextB1Active - existing.branch1ActiveBv).toFixed(2));
  const branch2ActiveDelta = Number((nextB2Active - existing.branch2ActiveBv).toFixed(2));
  const netTotalDelta = Number((personalDelta + branch1TotalDelta + branch2TotalDelta).toFixed(2));
  const netActiveDelta = Number((personalDelta + branch1ActiveDelta + branch2ActiveDelta).toFixed(2));

  const map = new Map<string, Member>();
  for (const m of members) {
    map.set(m.id, { ...m });
  }

  const target = map.get(existing.id)!;
  target.personalBv = nextPersonal;
  target.branch1TotalBv = nextB1Total;
  target.branch2TotalBv = nextB2Total;
  target.branch1ActiveBv = nextB1Active;
  target.branch2ActiveBv = nextB2Active;
  const targetRank = computeRankForMember(target, input.rankRules, input.rankBasis);
  target.rankLevel = targetRank.rankLevel;
  target.rankName = targetRank.rankName;
  target.updatedAt = input.nowIso;

  const touched = new Set<string>([target.id]);

  if (input.propagateDiffToUplines && (netTotalDelta !== 0 || netActiveDelta !== 0)) {
    let cursor = target;
    const visited = new Set<string>([target.id]);
    while (cursor.uplineId && !visited.has(cursor.uplineId)) {
      const upline = map.get(cursor.uplineId);
      if (!upline) break;
      visited.add(upline.id);

      const branch: BranchNumber = cursor.uplineBranch === 2 ? 2 : 1;
      if (branch === 1) {
        upline.branch1TotalBv = Math.max(0, Number((upline.branch1TotalBv + netTotalDelta).toFixed(2)));
        upline.branch1ActiveBv = Math.max(0, Number((upline.branch1ActiveBv + netActiveDelta).toFixed(2)));
      } else {
        upline.branch2TotalBv = Math.max(0, Number((upline.branch2TotalBv + netTotalDelta).toFixed(2)));
        upline.branch2ActiveBv = Math.max(0, Number((upline.branch2ActiveBv + netActiveDelta).toFixed(2)));
      }

      const uplineRank = computeRankForMember(upline, input.rankRules, input.rankBasis);
      upline.rankLevel = uplineRank.rankLevel;
      upline.rankName = uplineRank.rankName;
      upline.updatedAt = input.nowIso;
      touched.add(upline.id);

      cursor = upline;
    }
  }

  return {
    ok: true,
    updatedMembers: members.map((m) => map.get(m.id) ?? m),
    touchedIds: Array.from(touched),
    deltas: {
      personalDelta,
      branch1TotalDelta,
      branch2TotalDelta,
      netTotalDelta,
      netActiveDelta,
    },
  };
}


