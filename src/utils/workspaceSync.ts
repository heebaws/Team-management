import type {
  BusinessSettings,
  Member,
  Notice,
  Product,
  Purchase,
  RankRule,
  Settlement,
  SubAdmin,
} from '../types/business';
import { LEGACY_DEMO_MEMBER_IDS, LEGACY_DEMO_PURCHASE_IDS } from './seedData';
import { buildAncestorChain } from './treeLogic';

const LEGACY_DEMO_MEMBER_SET = new Set<string>(LEGACY_DEMO_MEMBER_IDS);
const LEGACY_DEMO_PURCHASE_SET = new Set<string>(LEGACY_DEMO_PURCHASE_IDS);

export function isLegacyDemoMemberId(id?: string): boolean {
  return Boolean(id && LEGACY_DEMO_MEMBER_SET.has(id.trim().toLowerCase()));
}

export function isLegacyDemoPurchaseId(id?: string): boolean {
  return Boolean(id && LEGACY_DEMO_PURCHASE_SET.has(id.trim().toLowerCase()));
}

export function countLegacyDemoRecords(members: Member[], purchases: Purchase[]): number {
  const mCount = members.filter((m) => isLegacyDemoMemberId(m.id)).length;
  const pCount = purchases.filter((p) => isLegacyDemoPurchaseId(p.id)).length;
  return mCount + pCount;
}

export interface WorkspacePayload {
  members: Member[];
  products: Product[];
  purchases: Purchase[];
  rankRules: RankRule[];
  notices: Notice[];
  settlements: Settlement[];
  settings: BusinessSettings;
  subAdmins: SubAdmin[];
}

export interface WorkspaceBackupFile {
  format: 'heebaws_workspace_backup';
  version: 1;
  exportedAt: string;
  source: 'local' | 'cloud';
  data: WorkspacePayload;
}

export interface MergeStats {
  membersAdded: number;
  membersUpdated: number;
  purchasesAdded: number;
  purchasesUpdated: number;
  productsAdded: number;
  rankRulesAdded: number;
  noticesAdded: number;
  settlementsAdded: number;
  subAdminsAdded: number;
}

function isIncomingNewer(baseIso?: string, incomingIso?: string): boolean {
  const b = baseIso ? Date.parse(baseIso) : 0;
  const i = incomingIso ? Date.parse(incomingIso) : 0;
  if (Number.isNaN(i)) return false;
  if (Number.isNaN(b)) return true;
  return i > b;
}

function mergeMemberRecord(base: Member, incoming: Member): Member {
  const pickIncoming = isIncomingNewer(base.updatedAt, incoming.updatedAt);
  const primary = pickIncoming ? incoming : base;
  const secondary = pickIncoming ? base : incoming;
  return {
    ...secondary,
    ...primary,
    place: primary.place?.trim() ? primary.place : secondary.place || '',
    remarks: primary.remarks?.trim() ? primary.remarks : secondary.remarks || '',
    ownerUid: primary.ownerUid || secondary.ownerUid || '',
  };
}

function mergeById<T extends { id: string; updatedAt?: string; createdAt?: string }>(
  baseList: T[],
  incomingList: T[],
  mergeFn?: (base: T, incoming: T) => T
): { items: T[]; added: number; updated: number } {
  const map = new Map<string, T>();
  for (const item of baseList) {
    if (item && typeof item.id === 'string' && item.id) {
      map.set(item.id, item);
    }
  }
  let added = 0;
  let updated = 0;
  for (const item of incomingList) {
    if (!item || typeof item.id !== 'string' || !item.id) continue;
    const existing = map.get(item.id);
    if (!existing) {
      map.set(item.id, item);
      added += 1;
    } else if (mergeFn) {
      map.set(item.id, mergeFn(existing, item));
      updated += 1;
    } else if (
      isIncomingNewer(existing.updatedAt || existing.createdAt, item.updatedAt || item.createdAt)
    ) {
      map.set(item.id, item);
      updated += 1;
    }
  }
  return { items: Array.from(map.values()), added, updated };
}

/**
 * Non-destructively merges an incoming workspace snapshot (e.g. a friend's JSON backup
 * or localStorage cache) into a base workspace without deleting any existing records.
 */
export function mergeWorkspaceData(
  base: WorkspacePayload,
  incoming: Partial<WorkspacePayload>
): { merged: WorkspacePayload; stats: MergeStats } {
  // Merge members by ID and deduplicate by memberCode (case-insensitive), ignoring legacy demo IDs
  const memberById = new Map<string, Member>();
  const idByCode = new Map<string, string>();
  for (const m of base.members) {
    if (!m || !m.id || isLegacyDemoMemberId(m.id)) continue;
    memberById.set(m.id, m);
    if (m.memberCode) {
      idByCode.set(m.memberCode.trim().toLowerCase(), m.id);
    }
  }

  let membersAdded = 0;
  let membersUpdated = 0;
  for (const inc of incoming.members || []) {
    if (!inc || !inc.id || !inc.memberCode || isLegacyDemoMemberId(inc.id)) continue;
    const codeKey = inc.memberCode.trim().toLowerCase();
    const existingId = memberById.has(inc.id) ? inc.id : idByCode.get(codeKey);
    if (!existingId) {
      memberById.set(inc.id, inc);
      idByCode.set(codeKey, inc.id);
      membersAdded += 1;
    } else {
      const existing = memberById.get(existingId)!;
      const mergedMember = mergeMemberRecord(existing, { ...inc, id: existingId });
      memberById.set(existingId, mergedMember);
      if (isIncomingNewer(existing.updatedAt, inc.updatedAt)) {
        membersUpdated += 1;
      }
    }
  }

  const rawMembers = Array.from(memberById.values());
  const members = rawMembers.map((m) => {
    const chain = buildAncestorChain(rawMembers, m.uplineId);
    return {
      ...m,
      ancestorIds: chain.ancestorIds,
      ancestorUids: chain.ancestorUids,
    };
  });

  const purchasesRes = mergeById(
    base.purchases.filter((p) => !isLegacyDemoPurchaseId(p.id)),
    (incoming.purchases || []).filter((p) => !isLegacyDemoPurchaseId(p.id))
  );
  purchasesRes.items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const productsRes = mergeById(base.products, incoming.products || []);
  const ranksRes = mergeById(base.rankRules, incoming.rankRules || []);
  ranksRes.items.sort((a, b) => a.level - b.level);

  const noticesRes = mergeById(base.notices, incoming.notices || []);
  noticesRes.items.sort(
    (a, b) => Number(b.pinned) - Number(a.pinned) || b.createdAt.localeCompare(a.createdAt)
  );

  const settlementsRes = mergeById(base.settlements, incoming.settlements || []);
  settlementsRes.items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const subAdminsRes = mergeById(base.subAdmins || [], incoming.subAdmins || [], (existing, inc) =>
    isIncomingNewer(existing.updatedAt, inc.updatedAt) ? inc : existing
  );

  const settings =
    incoming.settings && isIncomingNewer(base.settings?.updatedAt, incoming.settings.updatedAt)
      ? { ...base.settings, ...incoming.settings }
      : base.settings;

  return {
    merged: {
      members,
      purchases: purchasesRes.items,
      products: productsRes.items,
      rankRules: ranksRes.items,
      notices: noticesRes.items,
      settlements: settlementsRes.items,
      settings,
      subAdmins: subAdminsRes.items,
    },
    stats: {
      membersAdded,
      membersUpdated,
      purchasesAdded: purchasesRes.added,
      purchasesUpdated: purchasesRes.updated,
      productsAdded: productsRes.added,
      rankRulesAdded: ranksRes.added,
      noticesAdded: noticesRes.added,
      settlementsAdded: settlementsRes.added,
      subAdminsAdded: subAdminsRes.added,
    },
  };
}

export function createBackupFile(
  data: WorkspacePayload,
  source: 'local' | 'cloud'
): WorkspaceBackupFile {
  return {
    format: 'heebaws_workspace_backup',
    version: 1,
    exportedAt: new Date().toISOString(),
    source,
    data,
  };
}

export function parseBackupFileJson(rawText: string): {
  ok: boolean;
  error?: string;
  payload?: Partial<WorkspacePayload>;
  exportedAt?: string;
} {
  try {
    const parsed = JSON.parse(rawText) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') {
      return { ok: false, error: 'Backup file is not a valid JSON object.' };
    }

    const inner =
      parsed.format === 'heebaws_workspace_backup' && parsed.data && typeof parsed.data === 'object'
        ? (parsed.data as Record<string, unknown>)
        : parsed;

    const members = Array.isArray(inner.members) ? (inner.members as Member[]) : null;
    if (!members || members.length === 0) {
      return {
        ok: false,
        error: 'Backup file does not contain any member records.',
      };
    }

    const invalidMember = members.find(
      (m) => !m || typeof m.id !== 'string' || typeof m.memberCode !== 'string' || typeof m.name !== 'string'
    );
    if (invalidMember !== undefined) {
      return { ok: false, error: 'Backup file has invalid member records.' };
    }

    return {
      ok: true,
      exportedAt: typeof parsed.exportedAt === 'string' ? parsed.exportedAt : undefined,
      payload: {
        members,
        purchases: Array.isArray(inner.purchases) ? (inner.purchases as Purchase[]) : [],
        products: Array.isArray(inner.products) ? (inner.products as Product[]) : [],
        rankRules: Array.isArray(inner.rankRules) ? (inner.rankRules as RankRule[]) : [],
        notices: Array.isArray(inner.notices) ? (inner.notices as Notice[]) : [],
        settlements: Array.isArray(inner.settlements) ? (inner.settlements as Settlement[]) : [],
        settings:
          inner.settings && typeof inner.settings === 'object'
            ? (inner.settings as BusinessSettings)
            : undefined,
        subAdmins: Array.isArray(inner.subAdmins) ? (inner.subAdmins as SubAdmin[]) : [],
      },
    };
  } catch {
    return { ok: false, error: 'Could not read JSON file. Please pick a valid .json backup file.' };
  }
}

export function triggerBackupDownload(data: WorkspacePayload, source: 'local' | 'cloud'): void {
  const backup = createBackupFile(data, source);
  const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const stamp = new Date().toISOString().slice(0, 19).replace(/[T:]/g, '-');
  const link = document.createElement('a');
  link.href = url;
  link.download = `heebaws-backup-${stamp}.json`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Counts how many local browser members are either missing from Firebase Cloud
 * or have a newer local updatedAt timestamp than the Cloud copy.
 */
export function countUnsyncedLocalMembers(
  cloudMembers: Member[],
  localMembers: Member[]
): number {
  const byId = new Map<string, Member>();
  const byCode = new Map<string, Member>();
  for (const m of cloudMembers) {
    if (!m) continue;
    if (m.id) byId.set(m.id, m);
    if (m.memberCode) byCode.set(m.memberCode.trim().toLowerCase(), m);
  }
  let count = 0;
  for (const loc of localMembers) {
    if (!loc || !loc.id || !loc.memberCode || isLegacyDemoMemberId(loc.id)) continue;
    const match = byId.get(loc.id) || byCode.get(loc.memberCode.trim().toLowerCase());
    if (!match || isIncomingNewer(match.updatedAt, loc.updatedAt)) {
      count += 1;
    }
  }
  return count;
}
