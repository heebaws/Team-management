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

