import { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, googleProvider, testConnection } from '../firebase';
import type {
  ActiveSession,
  BranchNumber,
  BusinessSettings,
  BvCreditTarget,
  CloudAccessRequest,
  CloudAdminRecord,
  Member,
  Notice,
  Product,
  Purchase,
  RankRule,
  Settlement,
  SubAdmin,
} from '../types/business';
import {
  applyBvDeltaToTree,
  buildAncestorChain,
  computeInitialMemberBvAndRank,
  computeRankForMember,
  DEFAULT_USER_PASSWORD,
  findMemberForLogin,
  findSubAdminByIdentifier,
  getBvTargetLabel,
  hasMemberIdentifierMatch,
  insertMemberBetween,
  isMemberInLeaderScope,
  isRootMemberIdentifier,
  recomputeAllRanks,
  settleWeeklyPayouts,
  updateMemberBvDirect,
  verifyUserPassword,
  wouldCreateCycle,
} from '../utils/treeLogic';
import {
  countLegacyDemoRecords,
  countUnsyncedLocalMembers,
  isLegacyDemoMemberId,
  isLegacyDemoPurchaseId,
  mergeWorkspaceData,
  type MergeStats,
  type WorkspacePayload,
} from '../utils/workspaceSync';
import {
  createStarterDataset,
  DEFAULT_SETTINGS,
  LEGACY_DEMO_MEMBER_IDS,
  LEGACY_DEMO_PURCHASE_IDS,
  STARTER_NOTICES,
  STARTER_RANK_RULES,
  STARTER_SUB_ADMINS,
  UMER_OP_PROFILE,
} from '../utils/seedData';
import { handleFirestoreError, OperationType } from '../utils/firestoreErrors';
import {
  hashWebPassword,
  loadStaticAdminCredential,
  saveStaticAdminCredential,
  validateStaticPassword,
  validateStaticUsername,
  verifyStaticAdminCredentials,
  verifyWebPassword,
} from '../utils/staticAdminAuth';

const DEMO_STORAGE_KEY = 'heebaws_workspace_v4';
const LEGACY_STORAGE_KEYS = ['heebaws_demo_workspace_v2', 'heebaws_workspace_v3'] as const;
const LEGACY_SESSION_KEY = 'heebaws_active_session_v1';
const ADMIN_EMAIL = 'vmswabeeh552@gmail.com';

export interface AuthServerStatus {
  loading: boolean;
  adminConfigured: boolean;
  adminUsername: string;
  envConfigured: boolean;
  canChangePassword: boolean;
}

interface WorkspaceData {
  members: Member[];
  products: Product[];
  purchases: Purchase[];
  rankRules: RankRule[];
  notices: Notice[];
  settlements: Settlement[];
  settings: BusinessSettings;
  subAdmins: SubAdmin[];
}

function isLegacyRankChart(rankRules: RankRule[] | undefined): boolean {
  if (!Array.isArray(rankRules) || rankRules.length === 0) return true;
  const legacyNames = new Set([
    'Bronze Associate',
    'Silver Builder',
    'Gold Director',
    'Emerald Executive',
    'Diamond Crown',
  ]);
  return rankRules.some((r) => legacyNames.has(r.name));
}

function isLegacyStarterPin(memberId: string, pinCode: string): boolean {
  return /^hb-0(0[1-9]|1[0-6])$/.test(memberId) && /^10(0[1-9]|1[0-6])$/.test(pinCode);
}

function normalizeLegacyNotices(notices: Notice[]): { notices: Notice[]; changed: boolean } {
  let changed = false;
  const replacementNotice3 = STARTER_NOTICES.find((n) => n.id === 'notice-3');
  const next = notices.map((n) => {
    if (
      replacementNotice3 &&
      n.id === 'notice-3' &&
      (n.category === 'Payout' || /payout/i.test(n.title) || /12\.5%/.test(n.body))
    ) {
      changed = true;
      return replacementNotice3;
    }
    return n;
  });
  return { notices: next, changed };
}

function loadDemoWorkspace(): WorkspaceData {
  try {
    try {
      for (const legacyKey of LEGACY_STORAGE_KEYS) {
        localStorage.removeItem(legacyKey);
      }
    } catch {
      // ignore
    }
    const raw = localStorage.getItem(DEMO_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as WorkspaceData;
      if (parsed && Array.isArray(parsed.members) && parsed.members.length > 0) {
        let changed = false;
        let nextMembers = parsed.members.map((m) => {
          if (
            isLegacyStarterPin(m.id, m.pinCode) ||
            m.pinCode === 'password' ||
            m.pinCode === 'BTEAM 2015'
          ) {
            changed = true;
            return { ...m, pinCode: DEFAULT_USER_PASSWORD };
          }
          return m;
        });
        let nextRankRules = parsed.rankRules;
        const rawSubAdmins = Array.isArray(parsed.subAdmins) ? parsed.subAdmins : [];
        if (!Array.isArray(parsed.subAdmins)) {
          changed = true;
        }
        let nextSubAdmins = rawSubAdmins.map((sa) => {
          if (sa.password === 'password' || sa.password === 'BTEAM 2015') {
            changed = true;
            return { ...sa, password: DEFAULT_USER_PASSWORD };
          }
          return sa;
        });
        const baseSettings: BusinessSettings = parsed.settings?.appName
          ? parsed.settings
          : { ...(parsed.settings || DEFAULT_SETTINGS), appName: DEFAULT_SETTINGS.appName };
        const nextSettings: BusinessSettings =
          baseSettings.rootMemberId === 'hb-001'
            ? { ...baseSettings, rootMemberId: DEFAULT_SETTINGS.rootMemberId }
            : baseSettings;
        if (!parsed.settings?.appName || baseSettings.rootMemberId === 'hb-001') {
          changed = true;
        }

        if (isLegacyRankChart(parsed.rankRules)) {
          const now = new Date().toISOString();
          const resetMembers = nextMembers.map((m) => ({
            ...m,
            rankLevel: 0,
            rankName: 'Starter',
          }));
          const recomputed = recomputeAllRanks(
            resetMembers,
            STARTER_RANK_RULES,
            nextSettings.rankBasis || DEFAULT_SETTINGS.rankBasis,
            now
          );
          nextMembers = recomputed.updatedMembers;
          nextRankRules = STARTER_RANK_RULES;
          changed = true;
        }

        const hasUmerOp = nextMembers.some(
          (m) => m.id === UMER_OP_PROFILE.id || m.memberCode === UMER_OP_PROFILE.memberCode
        );
        if (!hasUmerOp) {
          const now = new Date().toISOString();
          const umerBase: Member = {
            id: UMER_OP_PROFILE.id,
            memberCode: UMER_OP_PROFILE.memberCode,
            name: UMER_OP_PROFILE.name,
            mobile: UMER_OP_PROFILE.mobile,
            teamName: UMER_OP_PROFILE.teamName,
            place: UMER_OP_PROFILE.place,
            uplineId: null,
            uplineBranch: 1,
            ancestorIds: [],
            ancestorUids: [],
            ownerUid: '',
            personalBv: UMER_OP_PROFILE.personalBv,
            branch1TotalBv: UMER_OP_PROFILE.branch1TotalBv,
            branch2TotalBv: UMER_OP_PROFILE.branch2TotalBv,
            branch1ActiveBv: UMER_OP_PROFILE.branch1ActiveBv,
            branch2ActiveBv: UMER_OP_PROFILE.branch2ActiveBv,
            totalPaidIncome: 0,
            rankLevel: 0,
            rankName: 'Starter',
            remarks: 'Top Network Admin above all',
            pinCode: DEFAULT_USER_PASSWORD,
            createdAt: '2026-08-15T08:00:00.000Z',
            updatedAt: now,
          };
          const umerRank = computeRankForMember(
            umerBase,
            nextRankRules,
            nextSettings.rankBasis || DEFAULT_SETTINGS.rankBasis
          );
          const umerMember: Member = {
            ...umerBase,
            rankLevel: umerRank.rankLevel,
            rankName: umerRank.rankName,
          };

          const withUmer = [
            umerMember,
            ...nextMembers.map((m) =>
              m.uplineId === null
                ? { ...m, uplineId: UMER_OP_PROFILE.id, uplineBranch: 1 as BranchNumber }
                : m
            ),
          ];
          nextMembers = withUmer.map((m) => {
            const chain = buildAncestorChain(withUmer, m.uplineId);
            return {
              ...m,
              ancestorIds: chain.ancestorIds,
              ancestorUids: chain.ancestorUids,
            };
          });

          const umerAdminSeed = STARTER_SUB_ADMINS[0];
          if (
            umerAdminSeed &&
            !nextSubAdmins.some(
              (a) =>
                a.id === umerAdminSeed.id ||
                a.username.trim().toLowerCase() === umerAdminSeed.username.toLowerCase()
            )
          ) {
            nextSubAdmins = [umerAdminSeed, ...nextSubAdmins];
          }
          changed = true;
        }

        const normalizedNotices = normalizeLegacyNotices(
          Array.isArray(parsed.notices) ? parsed.notices : []
        );
        if (normalizedNotices.changed) {
          changed = true;
        }

        if (changed) {
          const upgraded: WorkspaceData = {
            ...parsed,
            rankRules: nextRankRules,
            members: nextMembers,
            notices: normalizedNotices.notices,
            settings: nextSettings,
            subAdmins: nextSubAdmins,
          };
          saveDemoWorkspace(upgraded);
          return upgraded;
        }
        return parsed;
      }
    }
  } catch {
    // fallback to starter seed
  }
  const starter = createStarterDataset();
  try {
    localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(starter));
  } catch {
    // ignore storage quota errors
  }
  return starter;
}

function saveDemoWorkspace(data: WorkspaceData): void {
  try {
    localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(data));
  } catch {
    // ignore
  }
}

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function loadLocalSnapshot(): WorkspaceData | null {
  try {
    const raw = localStorage.getItem(DEMO_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as WorkspaceData;
    return parsed && Array.isArray(parsed.members) ? parsed : null;
  } catch {
    return null;
  }
}

function getLocalMemberCount(): number {
  return loadLocalSnapshot()?.members.length ?? 0;
}

async function commitBatchedWrites(
  ops: Array<{ collection: string; id: string; data: unknown }>
): Promise<void> {
  const CHUNK = 400;
  for (let i = 0; i < ops.length; i += CHUNK) {
    const slice = ops.slice(i, i + CHUNK);
    const batch = writeBatch(db);
    for (const op of slice) {
      batch.set(doc(db, op.collection, op.id), op.data);
    }
    await batch.commit().catch((e) =>
      handleFirestoreError(e, OperationType.WRITE, slice[0]?.collection || 'batch')
    );
  }
}

export function useBusinessStore() {
  const [data, setData] = useState<WorkspaceData>(() => loadDemoWorkspace());
  // Keep auth session and Bearer token strictly in React memory (never persisted in localStorage)
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [staticAdminMode, setStaticAdminMode] = useState(false);
  const [session, setSession] = useState<ActiveSession | null>(() => {
    try {
      localStorage.removeItem(LEGACY_SESSION_KEY);
      const params = new URLSearchParams(window.location.search);
      if (params.get('autostart') === '1') {
        return {
          mode: 'demo',
          role: 'super_admin',
          memberId: null,
          subAdminId: null,
          scopedMemberId: null,
          displayName: 'heebaws (Super Admin)',
          email: ADMIN_EMAIL,
          uid: null,
        };
      }
    } catch {
      // ignore
    }
    return null;
  });

  const [authStatus, setAuthStatus] = useState<AuthServerStatus>({
    loading: true,
    adminConfigured: true,
    adminUsername: 'heebaws',
    envConfigured: false,
    canChangePassword: true,
  });

  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [loadingCloud, setLoadingCloud] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [cloudError, setCloudError] = useState<string | null>(null);
  const [cloudEmpty, setCloudEmpty] = useState(false);
  const [cloudAdmins, setCloudAdmins] = useState<CloudAdminRecord[]>([]);
  const [cloudRequests, setCloudRequests] = useState<CloudAccessRequest[]>([]);
  const [myAccessRequest, setMyAccessRequest] = useState<CloudAccessRequest | null>(null);
  const [needsCloudApproval, setNeedsCloudApproval] = useState(false);
  const [autoSyncNote, setAutoSyncNote] = useState<string | null>(null);
  const autoResumedUidRef = useRef<string | null>(null);
  const autoMergedUidRef = useRef<string | null>(null);
  const cloudApprovedUidRef = useRef<string | null>(null);

  const refreshAuthStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/auth/status');
      const contentType = res.headers.get('content-type') || '';
      if (res.ok && contentType.includes('application/json')) {
        const json = (await res.json()) as {
          adminConfigured?: boolean;
          adminUsername?: string;
          envConfigured?: boolean;
          canChangePassword?: boolean;
        };
        setAuthStatus({
          loading: false,
          adminConfigured: Boolean(json.adminConfigured),
          adminUsername: json.adminUsername || 'heebaws',
          envConfigured: Boolean(json.envConfigured),
          canChangePassword: json.canChangePassword ?? Boolean(json.adminConfigured),
        });
        return;
      }
    } catch {
      // fall through to static deployment fallback
    }
    const staticCred = loadStaticAdminCredential();
    setAuthStatus({
      loading: false,
      adminConfigured: true,
      adminUsername: staticCred.username,
      envConfigured: false,
      canChangePassword: true,
    });
  }, []);

  useEffect(() => {
    refreshAuthStatus();
    testConnection();
    const unsub = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
    });
    return unsub;
  }, [refreshAuthStatus]);

  // Real-time live sync across all approved Cloud devices
  useEffect(() => {
    const isApprovedCloudUser =
      session?.mode === 'cloud' &&
      (session.role === 'super_admin' || cloudApprovedUidRef.current === firebaseUser?.uid);
    if (!authReady || !firebaseUser || !isApprovedCloudUser) {
      return;
    }

    const unsubs: Array<() => void> = [];

    unsubs.push(
      onSnapshot(
        query(collection(db, 'members'), limit(500)),
        (snap) => {
          const nextMembers = snap.docs.map((d) => d.data() as Member);
          setData((prev) => ({ ...prev, members: nextMembers }));
          if (nextMembers.length > 0) setCloudEmpty(false);
        },
        (err) => console.error('Cloud members sync error:', err)
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'purchases'), limit(500)),
        (snap) => {
          const nextPurchases = snap.docs
            .map((d) => d.data() as Purchase)
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
          setData((prev) => ({ ...prev, purchases: nextPurchases }));
        },
        (err) => console.error('Cloud purchases sync error:', err)
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'notices'), limit(100)),
        (snap) => {
          const raw = snap.docs
            .map((d) => d.data() as Notice)
            .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.createdAt.localeCompare(a.createdAt));
          setData((prev) => ({ ...prev, notices: normalizeLegacyNotices(raw).notices }));
        },
        (err) => console.error('Cloud notices sync error:', err)
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'sub_admins'), limit(100)),
        (snap) => {
          const nextSubAdmins = snap.docs.map((d) => d.data() as SubAdmin);
          if (nextSubAdmins.length > 0) {
            setData((prev) => ({ ...prev, subAdmins: nextSubAdmins }));
          }
        },
        (err) => console.error('Cloud sub_admins sync error:', err)
      )
    );

    unsubs.push(
      onSnapshot(
        doc(db, 'settings', 'global'),
        (snap) => {
          if (snap.exists()) {
            const rawSettings = snap.data() as BusinessSettings;
            const normalized =
              rawSettings.rootMemberId === 'hb-001'
                ? { ...rawSettings, rootMemberId: DEFAULT_SETTINGS.rootMemberId }
                : rawSettings;
            setData((prev) => ({ ...prev, settings: normalized }));
          }
        },
        (err) => console.error('Cloud settings sync error:', err)
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'admins'), limit(100)),
        (snap) => {
          setCloudAdmins(snap.docs.map((d) => d.data() as CloudAdminRecord));
        },
        (err) => console.error('Cloud admins sync error:', err)
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'access_requests'), limit(100)),
        (snap) => {
          const list = snap.docs
            .map((d) => d.data() as CloudAccessRequest)
            .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
          setCloudRequests(list);
        },
        (err) => console.error('Cloud access_requests sync error:', err)
      )
    );

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [authReady, firebaseUser, session?.mode, session?.role]);

  const loadCloudData = useCallback(async (user: User, isAdminUser: boolean, linkedMemberId: string | null) => {
    setLoadingCloud(true);
    setCloudError(null);
    try {
      const membersQuery = isAdminUser
        ? query(collection(db, 'members'), limit(500))
        : query(collection(db, 'members'), where('ownerUid', '==', user.uid), limit(200));

      const downlineQuery = !isAdminUser
        ? query(collection(db, 'members'), where('ancestorUids', 'array-contains', user.uid), limit(300))
        : null;

      const purchasesQuery = isAdminUser
        ? query(collection(db, 'purchases'), limit(500))
        : query(collection(db, 'purchases'), where('ownerUid', '==', user.uid), limit(200));

      const downlinePurchasesQuery = !isAdminUser
        ? query(collection(db, 'purchases'), where('ancestorUids', 'array-contains', user.uid), limit(300))
        : null;

      const [
        membersSnap,
        downlineSnap,
        productsSnap,
        purchasesSnap,
        downlinePurchasesSnap,
        ranksSnap,
        noticesSnap,
        settlementsSnap,
        settingsSnap,
        subAdminsSnap,
        adminsSnap,
        requestsSnap,
        myReqSnap,
      ] = await Promise.all([
        getDocs(membersQuery).catch((e) => handleFirestoreError(e, OperationType.LIST, 'members')),
        downlineQuery
          ? getDocs(downlineQuery).catch((e) => handleFirestoreError(e, OperationType.LIST, 'members'))
          : Promise.resolve(null),
        getDocs(query(collection(db, 'products'), limit(200))).catch((e) =>
          handleFirestoreError(e, OperationType.LIST, 'products')
        ),
        getDocs(purchasesQuery).catch((e) => handleFirestoreError(e, OperationType.LIST, 'purchases')),
        downlinePurchasesQuery
          ? getDocs(downlinePurchasesQuery).catch((e) => handleFirestoreError(e, OperationType.LIST, 'purchases'))
          : Promise.resolve(null),
        getDocs(query(collection(db, 'ranks'), limit(50))).catch((e) =>
          handleFirestoreError(e, OperationType.LIST, 'ranks')
        ),
        getDocs(query(collection(db, 'notices'), limit(100))).catch((e) =>
          handleFirestoreError(e, OperationType.LIST, 'notices')
        ),
        isAdminUser
          ? getDocs(query(collection(db, 'settlements'), limit(250))).catch((e) =>
              handleFirestoreError(e, OperationType.LIST, 'settlements')
            )
          : getDocs(query(collection(db, 'settlements'), where('ownerUid', '==', user.uid), limit(100))).catch(
              (e) => handleFirestoreError(e, OperationType.LIST, 'settlements')
            ),
        getDoc(doc(db, 'settings', 'global')).catch((e) =>
          handleFirestoreError(e, OperationType.GET, 'settings/global')
        ),
        isAdminUser
          ? getDocs(query(collection(db, 'sub_admins'), limit(100))).catch(() => null)
          : Promise.resolve(null),
        isAdminUser
          ? getDocs(query(collection(db, 'admins'), limit(100))).catch(() => null)
          : Promise.resolve(null),
        isAdminUser
          ? getDocs(query(collection(db, 'access_requests'), limit(100))).catch(() => null)
          : Promise.resolve(null),
        !isAdminUser
          ? getDoc(doc(db, 'access_requests', user.uid)).catch(() => null)
          : Promise.resolve(null),
      ]);

      const memberMap = new Map<string, Member>();
      membersSnap.forEach((d) => memberMap.set(d.id, d.data() as Member));
      if (downlineSnap) {
        downlineSnap.forEach((d) => memberMap.set(d.id, d.data() as Member));
      }

      const purchaseMap = new Map<string, Purchase>();
      purchasesSnap.forEach((d) => purchaseMap.set(d.id, d.data() as Purchase));
      if (downlinePurchasesSnap) {
        downlinePurchasesSnap.forEach((d) => purchaseMap.set(d.id, d.data() as Purchase));
      }

      const members = Array.from(memberMap.values()).map((m) => {
        if (
          isLegacyStarterPin(m.id, m.pinCode) ||
          m.pinCode === 'password' ||
          m.pinCode === 'BTEAM 2015'
        ) {
          return { ...m, pinCode: DEFAULT_USER_PASSWORD };
        }
        return m;
      });
      const products = productsSnap.docs.map((d) => d.data() as Product);
      const purchases = Array.from(purchaseMap.values()).sort((a, b) =>
        b.createdAt.localeCompare(a.createdAt)
      );
      const rankRules = ranksSnap.docs
        .map((d) => d.data() as RankRule)
        .sort((a, b) => a.level - b.level);
      const rawNotices = noticesSnap.docs
        .map((d) => d.data() as Notice)
        .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.createdAt.localeCompare(a.createdAt));
      const notices = normalizeLegacyNotices(rawNotices).notices;
      const settlements = settlementsSnap.docs
        .map((d) => d.data() as Settlement)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      const rawSettings = settingsSnap.exists()
        ? (settingsSnap.data() as BusinessSettings)
        : DEFAULT_SETTINGS;
      const settings =
        rawSettings.rootMemberId === 'hb-001'
          ? { ...rawSettings, rootMemberId: DEFAULT_SETTINGS.rootMemberId }
          : rawSettings;

      const cloudSubAdmins = subAdminsSnap ? subAdminsSnap.docs.map((d) => d.data() as SubAdmin) : [];
      if (adminsSnap) {
        setCloudAdmins(adminsSnap.docs.map((d) => d.data() as CloudAdminRecord));
      }
      if (requestsSnap) {
        setCloudRequests(
          requestsSnap.docs
            .map((d) => d.data() as CloudAccessRequest)
            .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        );
      }
      if (myReqSnap && myReqSnap.exists()) {
        setMyAccessRequest(myReqSnap.data() as CloudAccessRequest);
      } else if (!isAdminUser) {
        setMyAccessRequest(null);
      }

      const cachedLocal = loadDemoWorkspace();
      let finalMembers = members;
      let finalProducts = products;
      let finalPurchases = purchases;
      let finalRankRules = rankRules;
      let finalNotices = notices;
      let finalSettlements = settlements;
      let finalSettings = settings;
      let finalSubAdmins = cloudSubAdmins.length > 0 ? cloudSubAdmins : cachedLocal.subAdmins || [];

      // Automatically merge any unsynced real local records into Firebase Cloud once per approved sign-in
      // so users never have to click a manual Sync button after adding someone.
      if (isAdminUser && autoMergedUidRef.current !== user.uid) {
        autoMergedUidRef.current = user.uid;
        const localSnap = loadLocalSnapshot();
        const unsyncedMembersCount = localSnap
          ? countUnsyncedLocalMembers(members, localSnap.members)
          : 0;
        const shouldSeedCatalog =
          members.length === 0 && products.length === 0 && localSnap && localSnap.members.length > 0;

        if (localSnap && (unsyncedMembersCount > 0 || shouldSeedCatalog)) {
          const basePayload: WorkspacePayload = {
            members,
            products,
            purchases,
            rankRules,
            notices,
            settlements,
            settings: settingsSnap.exists()
              ? settings
              : { ...settings, updatedAt: '' },
            subAdmins: cloudSubAdmins,
          };
          const { merged, stats } = mergeWorkspaceData(basePayload, localSnap);
          const ops: Array<{ collection: string; id: string; data: unknown }> = [];

          const prevMembersById = new Map(members.map((m) => [m.id, m]));
          merged.members.forEach((m) => {
            const prev = prevMembersById.get(m.id);
            if (!prev || prev.updatedAt !== m.updatedAt) {
              ops.push({ collection: 'members', id: m.id, data: m });
            }
          });

          const prevPurchaseIds = new Set(purchases.map((p) => p.id));
          merged.purchases.forEach((p) => {
            if (!prevPurchaseIds.has(p.id)) {
              ops.push({ collection: 'purchases', id: p.id, data: p });
            }
          });

          if (products.length === 0) {
            merged.products.forEach((p) => ops.push({ collection: 'products', id: p.id, data: p }));
          }
          if (rankRules.length === 0) {
            merged.rankRules.forEach((r) => ops.push({ collection: 'ranks', id: r.id, data: r }));
          }
          if (notices.length === 0) {
            merged.notices.forEach((n) => ops.push({ collection: 'notices', id: n.id, data: n }));
          }

          const prevSubAdminIds = new Set(cloudSubAdmins.map((sa) => sa.id));
          merged.subAdmins.forEach((sa) => {
            if (!prevSubAdminIds.has(sa.id)) {
              ops.push({
                collection: 'sub_admins',
                id: sa.id,
                data: { ...sa, scopedMemberId: sa.scopedMemberId ?? null },
              });
            }
          });

          if (!settingsSnap.exists()) {
            ops.push({ collection: 'settings', id: 'global', data: merged.settings });
          }

          if (ops.length > 0) {
            await commitBatchedWrites(ops);
            finalMembers = merged.members;
            finalProducts = merged.products;
            finalPurchases = merged.purchases;
            finalRankRules = merged.rankRules;
            finalNotices = merged.notices;
            finalSettlements = merged.settlements;
            finalSettings = merged.settings;
            finalSubAdmins = merged.subAdmins;
            if (stats.membersAdded > 0 || stats.membersUpdated > 0) {
              setAutoSyncNote(
                `Auto-synced ${stats.membersAdded + stats.membersUpdated} local member record(s) to Firebase Cloud.`
              );
            }
          }
        }
      }

      setCloudEmpty(finalMembers.length === 0 && finalProducts.length === 0);
      setData({
        members: finalMembers,
        products: finalProducts,
        purchases: finalPurchases,
        rankRules: finalRankRules,
        notices: finalNotices,
        settlements: finalSettlements,
        settings: finalSettings,
        subAdmins: finalSubAdmins,
      });

      if (!isAdminUser && finalMembers.length === 0) {
        setNeedsCloudApproval(true);
        setCloudError(null);
      } else {
        setNeedsCloudApproval(false);
        if (!isAdminUser && linkedMemberId && !finalMembers.some((m) => m.id === linkedMemberId)) {
          setCloudError('Your Google account is not yet linked to a Member ID. Contact Admin to link your profile.');
        }
      }
    } catch (err) {
      setCloudError(err instanceof Error ? err.message : 'Failed to load Firebase workspace.');
    } finally {
      setLoadingCloud(false);
    }
  }, []);

  // Automatically restore an approved Google Cloud session on reload/reopen so devices stay synced
  useEffect(() => {
    if (!authReady || !firebaseUser || session || autoResumedUidRef.current === firebaseUser.uid) {
      return;
    }
    autoResumedUidRef.current = firebaseUser.uid;
    let cancelled = false;
    (async () => {
      try {
        let isAdminUser = firebaseUser.email === ADMIN_EMAIL;
        if (!isAdminUser) {
          const adminDoc = await getDoc(doc(db, 'admins', firebaseUser.uid)).catch(() => null);
          isAdminUser = Boolean(adminDoc?.exists());
        }
        if (cancelled) return;
        if (isAdminUser) {
          cloudApprovedUidRef.current = firebaseUser.uid;
          setNeedsCloudApproval(false);
          setSession({
            mode: 'cloud',
            role: 'super_admin',
            memberId: null,
            subAdminId: null,
            scopedMemberId: null,
            displayName: firebaseUser.displayName || 'Super Admin',
            email: firebaseUser.email,
            uid: firebaseUser.uid,
          });
          await loadCloudData(firebaseUser, true, null);
        }
      } catch {
        // leave user on login screen gracefully
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [authReady, firebaseUser, loadCloudData, session]);

  const claimAdminAccount = useCallback(
    async (username: string, password: string): Promise<{ ok: boolean; error?: string }> => {
      try {
        const res = await fetch('/api/auth/claim-admin', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username, password }),
        });
        const json = (await res.json()) as {
          ok?: boolean;
          token?: string;
          username?: string;
          error?: string;
        };
        if (!res.ok || !json.ok || !json.token) {
          return { ok: false, error: json.error || 'Could not create admin login.' };
        }
        const localData = loadDemoWorkspace();
        setData(localData);
        setAdminToken(json.token);
        setAuthStatus((prev) => ({
          ...prev,
          loading: false,
          adminConfigured: true,
          adminUsername: json.username || username,
        }));
        setCloudEmpty(false);
        setCloudError(null);
        setSession({
          mode: 'demo',
          role: 'super_admin',
          memberId: null,
          subAdminId: null,
          scopedMemberId: null,
          displayName: `${json.username || username} (Super Admin)`,
          email: null,
          uid: null,
        });
        return { ok: true };
      } catch {
        return { ok: false, error: 'Unable to reach authentication server.' };
      }
    },
    []
  );

  const loginAsMember = useCallback(
    async (identifier: string, password: string): Promise<{ ok: boolean; error?: string }> => {
      const cleanUser = identifier.trim();
      if (!cleanUser || !password) {
        return { ok: false, error: 'Enter your ID Number or Phone Number and password.' };
      }

      const localData = loadDemoWorkspace();
      const foundMember = findMemberForLogin(
        localData.members,
        cleanUser,
        password,
        localData.settings.rootMemberId
      );

      if (foundMember) {
        setData(localData);
        setAdminToken(null);
        setCloudEmpty(false);
        setCloudError(null);
        setSession({
          mode: 'demo',
          role: 'member',
          memberId: foundMember.id,
          subAdminId: null,
          scopedMemberId: null,
          displayName: foundMember.name,
          email: null,
          uid: null,
        });
        return { ok: true };
      }

      return { ok: false, error: 'Invalid ID Number, Phone Number, or password.' };
    },
    []
  );

  const loginWithCredentials = useCallback(
    async (username: string, password: string): Promise<{ ok: boolean; error?: string }> => {
      const cleanUser = username.trim();
      if (!cleanUser || !password) {
        return { ok: false, error: 'Enter your ID Number, Phone Number, or Admin username and password.' };
      }

      const localData = loadDemoWorkspace();
      const matchesSuperAdminName =
        authStatus.adminConfigured &&
        cleanUser.toLowerCase() === authStatus.adminUsername.toLowerCase();

      // 1. Check Delegated Sub-Admins created by Super Admin (unless Super Admin username entered)
      if (!matchesSuperAdminName) {
        const subAdminMatch = findSubAdminByIdentifier(
          localData.subAdmins || [],
          localData.members,
          cleanUser
        );
        if (subAdminMatch) {
          if (verifyUserPassword(subAdminMatch.password, password)) {
            const matchedAdminMember =
              localData.members.find(
                (m) =>
                  m.id === subAdminMatch.scopedMemberId ||
                  m.memberCode.toLowerCase() === subAdminMatch.username.trim().toLowerCase() ||
                  m.id.toLowerCase() === subAdminMatch.username.trim().toLowerCase()
              ) ??
              localData.members.find((m) => m.uplineId === null) ??
              localData.members.find((m) => m.id === localData.settings.rootMemberId);

            // If this browser already has an approved Google Cloud account, stay in Cloud mode automatically
            let useCloud = false;
            if (firebaseUser) {
              let approved = firebaseUser.email === ADMIN_EMAIL;
              if (!approved) {
                const admDoc = await getDoc(doc(db, 'admins', firebaseUser.uid)).catch(() => null);
                approved = Boolean(admDoc?.exists());
              }
              useCloud = approved;
              if (approved) cloudApprovedUidRef.current = firebaseUser.uid;
            }

            setAdminToken(null);
            setStaticAdminMode(false);
            setCloudEmpty(false);
            setCloudError(null);
            if (useCloud && firebaseUser) {
              setSession({
                mode: 'cloud',
                role: 'admin',
                memberId: matchedAdminMember?.id ?? localData.settings.rootMemberId,
                subAdminId: subAdminMatch.id,
                scopedMemberId: subAdminMatch.scopedMemberId,
                displayName: `${subAdminMatch.displayName} (Admin)`,
                email: firebaseUser.email,
                uid: firebaseUser.uid,
              });
              await loadCloudData(firebaseUser, true, matchedAdminMember?.id ?? null);
            } else {
              setData(localData);
              setSession({
                mode: 'demo',
                role: 'admin',
                memberId: matchedAdminMember?.id ?? localData.settings.rootMemberId,
                subAdminId: subAdminMatch.id,
                scopedMemberId: subAdminMatch.scopedMemberId,
                displayName: `${subAdminMatch.displayName} (Admin)`,
                email: null,
                uid: null,
              });
            }
            return { ok: true };
          }
          return {
            ok: false,
            error: `Incorrect password. Default password for delegated admins & members is "${DEFAULT_USER_PASSWORD}".`,
          };
        }

        // 2. Check direct Leader / Member login
        const foundMember = findMemberForLogin(
          localData.members,
          cleanUser,
          password,
          localData.settings.rootMemberId
        );

        if (foundMember) {
          let useCloud = false;
          if (firebaseUser) {
            let approved = firebaseUser.email === ADMIN_EMAIL;
            if (!approved) {
              const admDoc = await getDoc(doc(db, 'admins', firebaseUser.uid)).catch(() => null);
              approved = Boolean(admDoc?.exists());
            }
            useCloud = approved;
            if (approved) cloudApprovedUidRef.current = firebaseUser.uid;
          }
          setAdminToken(null);
          setCloudEmpty(false);
          setCloudError(null);
          if (useCloud && firebaseUser) {
            setSession({
              mode: 'cloud',
              role: 'member',
              memberId: foundMember.id,
              subAdminId: null,
              scopedMemberId: null,
              displayName: foundMember.name,
              email: firebaseUser.email,
              uid: firebaseUser.uid,
            });
            await loadCloudData(firebaseUser, true, foundMember.id);
          } else {
            setData(localData);
            setSession({
              mode: 'demo',
              role: 'member',
              memberId: foundMember.id,
              subAdminId: null,
              scopedMemberId: null,
              displayName: foundMember.name,
              email: null,
              uid: null,
            });
          }
          return { ok: true };
        }

        if (hasMemberIdentifierMatch(localData.members, cleanUser, localData.settings.rootMemberId)) {
          return {
            ok: false,
            error: `Incorrect password. Default password for leaders & members is "${DEFAULT_USER_PASSWORD}".`,
          };
        }

        if (isRootMemberIdentifier(localData.members, cleanUser, localData.settings.rootMemberId)) {
          return {
            ok: false,
            error: `Main ID (${localData.settings.rootMemberId.toUpperCase()}) signs in as Super Admin using username "${authStatus.adminUsername}".`,
          };
        }
      }

      let shouldTryStaticFallback = false;
      try {
        const res = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username: cleanUser, password }),
        });
        const contentType = res.headers.get('content-type') || '';
        const isJson = contentType.includes('application/json');

        if (res.ok && isJson) {
          const json = (await res.json()) as {
            ok?: boolean;
            token?: string;
            username?: string;
          };
          if (json.ok && json.token) {
            let useCloud = false;
            if (firebaseUser) {
              let approved = firebaseUser.email === ADMIN_EMAIL;
              if (!approved) {
                const admDoc = await getDoc(doc(db, 'admins', firebaseUser.uid)).catch(() => null);
                approved = Boolean(admDoc?.exists());
              }
              useCloud = approved;
              if (approved) cloudApprovedUidRef.current = firebaseUser.uid;
            }
            setAdminToken(json.token);
            setStaticAdminMode(false);
            setCloudEmpty(false);
            setCloudError(null);
            if (useCloud && firebaseUser) {
              setSession({
                mode: 'cloud',
                role: 'super_admin',
                memberId: null,
                subAdminId: null,
                scopedMemberId: null,
                displayName: `${json.username || cleanUser} (Super Admin)`,
                email: firebaseUser.email,
                uid: firebaseUser.uid,
              });
              await loadCloudData(firebaseUser, true, null);
            } else {
              setData(localData);
              setSession({
                mode: 'demo',
                role: 'super_admin',
                memberId: null,
                subAdminId: null,
                scopedMemberId: null,
                displayName: `${json.username || cleanUser} (Super Admin)`,
                email: null,
                uid: null,
              });
            }
            return { ok: true };
          }
        } else if (res.status === 404 || res.status === 405 || res.status >= 500 || !isJson) {
          // Static deployment without /api backend (e.g., Vercel Vite static build)
          shouldTryStaticFallback = true;
        } else {
          // Live backend responded explicitly (e.g. 401 invalid credentials)
          return { ok: false, error: 'Invalid username or password.' };
        }
      } catch {
        shouldTryStaticFallback = true;
      }

      if (shouldTryStaticFallback) {
        const staticCred = loadStaticAdminCredential();
        const staticOk = await verifyStaticAdminCredentials(cleanUser, password, staticCred);
        if (staticOk) {
          let useCloud = false;
          if (firebaseUser) {
            let approved = firebaseUser.email === ADMIN_EMAIL;
            if (!approved) {
              const admDoc = await getDoc(doc(db, 'admins', firebaseUser.uid)).catch(() => null);
              approved = Boolean(admDoc?.exists());
            }
            useCloud = approved;
            if (approved) cloudApprovedUidRef.current = firebaseUser.uid;
          }
          setAdminToken(null);
          setStaticAdminMode(true);
          setCloudEmpty(false);
          setCloudError(null);
          if (useCloud && firebaseUser) {
            setSession({
              mode: 'cloud',
              role: 'super_admin',
              memberId: null,
              subAdminId: null,
              scopedMemberId: null,
              displayName: `${staticCred.username} (Super Admin)`,
              email: firebaseUser.email,
              uid: firebaseUser.uid,
            });
            await loadCloudData(firebaseUser, true, null);
          } else {
            setData(localData);
            setSession({
              mode: 'demo',
              role: 'super_admin',
              memberId: null,
              subAdminId: null,
              scopedMemberId: null,
              displayName: `${staticCred.username} (Super Admin)`,
              email: null,
              uid: null,
            });
          }
          return { ok: true };
        }
      }

      return { ok: false, error: 'Invalid username or password.' };
    },
    [authStatus.adminConfigured, authStatus.adminUsername, firebaseUser, loadCloudData]
  );

  const changeAdminPassword = useCallback(
    async (
      currentPassword: string,
      newPassword: string,
      nextUsername?: string
    ): Promise<{ ok: boolean; error?: string }> => {
      if (!adminToken && staticAdminMode) {
        const currentCred = loadStaticAdminCredential();
        const currentOk = await verifyWebPassword(currentPassword, currentCred.passwordHash);
        if (!currentOk) {
          return { ok: false, error: 'Current password is incorrect.' };
        }
        const validatedUser = nextUsername
          ? validateStaticUsername(nextUsername)
          : currentCred.username;
        if (!validatedUser) {
          return { ok: false, error: 'Username must be 2-64 valid characters.' };
        }
        const validatedPass = validateStaticPassword(newPassword);
        if (!validatedPass) {
          return { ok: false, error: 'New password must be between 6 and 128 characters.' };
        }
        const nextHash = await hashWebPassword(validatedPass);
        saveStaticAdminCredential({ username: validatedUser, passwordHash: nextHash });
        setAuthStatus((prev) => ({
          ...prev,
          adminUsername: validatedUser,
          envConfigured: false,
          canChangePassword: true,
        }));
        setSession((prev) =>
          prev ? { ...prev, displayName: `${validatedUser} (Super Admin)` } : prev
        );
        return { ok: true };
      }

      if (!adminToken) {
        return { ok: false, error: 'Please sign in as Admin first.' };
      }
      try {
        const res = await fetch('/api/auth/change-password', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${adminToken}`,
          },
          body: JSON.stringify({
            currentPassword,
            newPassword,
            username: nextUsername,
          }),
        });
        const json = (await res.json()) as {
          ok?: boolean;
          token?: string;
          username?: string;
          error?: string;
        };
        if (!res.ok || !json.ok || !json.token) {
          return { ok: false, error: json.error || 'Could not update password.' };
        }
        setAdminToken(json.token);
        setAuthStatus((prev) => ({
          ...prev,
          adminUsername: json.username || prev.adminUsername,
          envConfigured: false,
          canChangePassword: true,
        }));
        setSession((prev) =>
          prev
            ? { ...prev, displayName: `${json.username || prev.displayName} (Super Admin)` }
            : prev
        );
        return { ok: true };
      } catch {
        return { ok: false, error: 'Unable to update password right now.' };
      }
    },
    [adminToken, staticAdminMode]
  );

  const signInAdminWithGoogle = useCallback(async () => {
    setCloudError(null);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const user = cred.user;
      let isAdminUser = user.email === ADMIN_EMAIL;
      if (!isAdminUser) {
        const adminDoc = await getDoc(doc(db, 'admins', user.uid)).catch(() => null);
        isAdminUser = Boolean(adminDoc?.exists());
      }

      if (isAdminUser) {
        cloudApprovedUidRef.current = user.uid;
        setNeedsCloudApproval(false);
        setSession({
          mode: 'cloud',
          role: 'super_admin',
          memberId: null,
          subAdminId: null,
          scopedMemberId: null,
          displayName: user.displayName || 'Super Admin',
          email: user.email,
          uid: user.uid,
        });
        await loadCloudData(user, true, null);
      } else {
        const ownedMembers = await getDocs(
          query(collection(db, 'members'), where('ownerUid', '==', user.uid), limit(1))
        ).catch((e) => handleFirestoreError(e, OperationType.LIST, 'members'));

        const firstMember = ownedMembers.docs[0]?.data() as Member | undefined;
        setSession({
          mode: 'cloud',
          role: 'member',
          memberId: firstMember?.id ?? null,
          displayName: firstMember?.name || user.displayName || 'Member',
          email: user.email,
          uid: user.uid,
        });
        await loadCloudData(user, false, firstMember?.id ?? null);
      }
    } catch (err) {
      setCloudError(err instanceof Error ? err.message : 'Google Sign-In cancelled or failed.');
    }
  }, [loadCloudData]);

  const requestCloudAccess = useCallback(async (): Promise<{ ok: boolean; error?: string }> => {
    if (!firebaseUser || !firebaseUser.email) {
      return { ok: false, error: 'Sign in with Google first to request Cloud sync access.' };
    }
    try {
      const now = new Date().toISOString();
      const existingSnap = await getDoc(doc(db, 'access_requests', firebaseUser.uid)).catch(() => null);
      const createdAt =
        existingSnap && existingSnap.exists()
          ? ((existingSnap.data() as CloudAccessRequest).createdAt || now)
          : now;
      const payload: CloudAccessRequest = {
        uid: firebaseUser.uid,
        email: firebaseUser.email,
        name: (firebaseUser.displayName || firebaseUser.email.split('@')[0] || 'Team User').slice(0, 120),
        status: 'pending',
        createdAt,
        updatedAt: now,
      };
      await setDoc(doc(db, 'access_requests', firebaseUser.uid), payload).catch((e) =>
        handleFirestoreError(e, OperationType.WRITE, `access_requests/${firebaseUser.uid}`)
      );
      setMyAccessRequest(payload);
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Could not send access request.',
      };
    }
  }, [firebaseUser]);

  const checkCloudAccessAndEnter = useCallback(async (): Promise<{
    ok: boolean;
    approved: boolean;
    error?: string;
  }> => {
    if (!firebaseUser) {
      return { ok: false, approved: false, error: 'Not signed in with Google.' };
    }
    try {
      let isAdminUser = firebaseUser.email === ADMIN_EMAIL;
      if (!isAdminUser) {
        const adminDoc = await getDoc(doc(db, 'admins', firebaseUser.uid)).catch(() => null);
        isAdminUser = Boolean(adminDoc?.exists());
      }
      if (isAdminUser) {
        cloudApprovedUidRef.current = firebaseUser.uid;
        setNeedsCloudApproval(false);
        setSession({
          mode: 'cloud',
          role: 'super_admin',
          memberId: null,
          subAdminId: null,
          scopedMemberId: null,
          displayName: firebaseUser.displayName || 'Cloud Admin',
          email: firebaseUser.email,
          uid: firebaseUser.uid,
        });
        await loadCloudData(firebaseUser, true, null);
        return { ok: true, approved: true };
      }
      const reqDoc = await getDoc(doc(db, 'access_requests', firebaseUser.uid)).catch(() => null);
      if (reqDoc && reqDoc.exists()) {
        setMyAccessRequest(reqDoc.data() as CloudAccessRequest);
      }
      return { ok: true, approved: false };
    } catch (err) {
      return {
        ok: false,
        approved: false,
        error: err instanceof Error ? err.message : 'Failed to check approval status.',
      };
    }
  }, [firebaseUser, loadCloudData]);

  const approveCloudAccess = useCallback(
    async (input: { uid: string; email: string; name: string }): Promise<{ ok: boolean; error?: string }> => {
      if (session?.mode !== 'cloud' || session.role !== 'super_admin') {
        return { ok: false, error: 'Connect with Super Admin Google account first.' };
      }
      const cleanUid = input.uid.trim();
      const cleanEmail = input.email.trim();
      const cleanName = (input.name.trim() || cleanEmail.split('@')[0] || 'Cloud Admin').slice(0, 120);
      if (!cleanUid || !/^[a-zA-Z0-9_-]+$/.test(cleanUid)) {
        return { ok: false, error: 'Enter a valid Google User ID (UID).' };
      }
      if (!cleanEmail || cleanEmail.length < 3) {
        return { ok: false, error: 'Enter the user’s Google email address.' };
      }
      try {
        const now = new Date().toISOString();
        const adminRecord: CloudAdminRecord = {
          uid: cleanUid,
          email: cleanEmail,
          name: cleanName,
          createdAt: now,
        };
        const batch = writeBatch(db);
        batch.set(doc(db, 'admins', cleanUid), adminRecord);
        const existingReq = cloudRequests.find((r) => r.uid === cleanUid);
        if (existingReq) {
          batch.set(doc(db, 'access_requests', cleanUid), {
            ...existingReq,
            status: 'approved',
            updatedAt: now,
          });
        }
        await batch.commit().catch((e) =>
          handleFirestoreError(e, OperationType.WRITE, `admins/${cleanUid}`)
        );
        return { ok: true };
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : 'Could not approve Cloud access.' };
      }
    },
    [cloudRequests, session?.mode, session?.role]
  );

  const dismissCloudAccess = useCallback(
    async (uid: string): Promise<void> => {
      if (session?.mode !== 'cloud' || session.role !== 'super_admin') return;
      await deleteDoc(doc(db, 'access_requests', uid)).catch((e) =>
        handleFirestoreError(e, OperationType.DELETE, `access_requests/${uid}`)
      );
    },
    [session?.mode, session?.role]
  );

  const removeCloudAdmin = useCallback(
    async (uid: string): Promise<void> => {
      if (session?.mode !== 'cloud' || session.role !== 'super_admin') return;
      await deleteDoc(doc(db, 'admins', uid)).catch((e) =>
        handleFirestoreError(e, OperationType.DELETE, `admins/${uid}`)
      );
    },
    [session?.mode, session?.role]
  );

  const logout = useCallback(async () => {
    if (session?.mode === 'cloud' && firebaseUser) {
      await signOut(auth).catch(() => undefined);
    }
    await fetch('/api/auth/logout', { method: 'POST' }).catch(() => undefined);
    autoResumedUidRef.current = null;
    autoMergedUidRef.current = null;
    cloudApprovedUidRef.current = null;
    setAutoSyncNote(null);
    setAdminToken(null);
    setStaticAdminMode(false);
    setNeedsCloudApproval(false);
    setMyAccessRequest(null);
    setSession(null);
    setCloudError(null);
  }, [firebaseUser, session?.mode]);

  const seedCloudWorkspace = useCallback(async () => {
    if (session?.mode !== 'cloud' || !firebaseUser) return;
    setLoadingCloud(true);
    try {
      const starter = createStarterDataset();
      const batch = writeBatch(db);
      LEGACY_DEMO_MEMBER_IDS.forEach((id) => batch.delete(doc(db, 'members', id)));
      LEGACY_DEMO_PURCHASE_IDS.forEach((id) => batch.delete(doc(db, 'purchases', id)));
      starter.members.forEach((m) => batch.set(doc(db, 'members', m.id), m));
      starter.products.forEach((p) => batch.set(doc(db, 'products', p.id), p));
      starter.purchases.forEach((pur) => batch.set(doc(db, 'purchases', pur.id), pur));
      starter.rankRules.forEach((r) => batch.set(doc(db, 'ranks', r.id), r));
      starter.notices.forEach((n) => batch.set(doc(db, 'notices', n.id), n));
      starter.subAdmins.forEach((sa) => batch.set(doc(db, 'sub_admins', sa.id), sa));
      batch.set(doc(db, 'settings', 'global'), starter.settings);

      await batch.commit().catch((e) => handleFirestoreError(e, OperationType.WRITE, 'batch-seed'));
      saveDemoWorkspace(starter);
      setCloudEmpty(false);
      setData(starter);
    } finally {
      setLoadingCloud(false);
    }
  }, [firebaseUser, session?.mode]);

  const resetDemoData = useCallback(async () => {
    if (session?.role !== 'super_admin') return;
    if (session?.mode === 'cloud' && firebaseUser) {
      await seedCloudWorkspace();
      return;
    }
    const starter = createStarterDataset();
    saveDemoWorkspace(starter);
    setData(starter);
  }, [firebaseUser, seedCloudWorkspace, session?.mode, session?.role]);

  const removeLegacyDemoRecords = useCallback(async (): Promise<{
    ok: boolean;
    removedCount: number;
    error?: string;
  }> => {
    if (session?.role !== 'super_admin') {
      return { ok: false, removedCount: 0, error: 'Only Super Admin can remove old demo records.' };
    }
    const demoMembers = data.members.filter((m) => isLegacyDemoMemberId(m.id));
    const demoPurchases = data.purchases.filter((p) => isLegacyDemoPurchaseId(p.id));
    const removedCount = demoMembers.length + demoPurchases.length;

    try {
      if (session?.mode === 'cloud' && firebaseUser && removedCount > 0) {
        const batch = writeBatch(db);
        demoMembers.forEach((m) => batch.delete(doc(db, 'members', m.id)));
        demoPurchases.forEach((p) => batch.delete(doc(db, 'purchases', p.id)));
        await batch
          .commit()
          .catch((e) => handleFirestoreError(e, OperationType.DELETE, 'legacy-demo-cleanup'));
      }

      const cleaned: WorkspaceData = {
        ...data,
        members: data.members.filter((m) => !isLegacyDemoMemberId(m.id)),
        purchases: data.purchases.filter((p) => !isLegacyDemoPurchaseId(p.id)),
      };
      saveDemoWorkspace(cleaned);
      setData(cleaned);
      return { ok: true, removedCount };
    } catch (err) {
      return {
        ok: false,
        removedCount: 0,
        error: err instanceof Error ? err.message : 'Could not remove old demo records.',
      };
    }
  }, [data, firebaseUser, session?.mode, session?.role]);

  const refreshWorkspace = useCallback(async () => {
    setRefreshing(true);
    try {
      await refreshAuthStatus();
      if (session?.mode === 'cloud' && firebaseUser) {
        await loadCloudData(
          firebaseUser,
          session.role === 'super_admin',
          session.memberId ?? null
        );
      } else {
        const fresh = loadDemoWorkspace();
        setData(fresh);
      }
    } finally {
      setRefreshing(false);
    }
  }, [firebaseUser, loadCloudData, refreshAuthStatus, session?.memberId, session?.mode, session?.role]);

  const commitWorkspace = useCallback(
    (updater: (prev: WorkspaceData) => WorkspaceData): WorkspaceData => {
      let nextState!: WorkspaceData;
      setData((prev) => {
        nextState = updater(prev);
        if (session?.mode !== 'cloud') {
          saveDemoWorkspace(nextState);
        }
        return nextState;
      });
      return nextState;
    },
    [session?.mode]
  );

  // --- Member CRUD ---
  const addMember = useCallback(
    async (input: {
      memberCode: string;
      name: string;
      mobile: string;
      teamName: string;
      place?: string;
      uplineId: string;
      uplineBranch: BranchNumber;
      remarks: string;
      pinCode: string;
      initialPersonalBv?: number;
      initialBranch1Bv?: number;
      initialBranch2Bv?: number;
      ownerUid?: string;
    }): Promise<{ ok: boolean; error?: string; member?: Member }> => {
      const code = input.memberCode.trim().toUpperCase();
      if (!code || !input.name.trim() || !input.mobile.trim()) {
        return { ok: false, error: 'Member ID, name, and mobile number are required.' };
      }
      if (data.members.some((m) => m.memberCode.toLowerCase() === code.toLowerCase())) {
        return { ok: false, error: `Member ID "${code}" already exists.` };
      }

      const upline = data.members.find((m) => m.id === input.uplineId);
      if (!upline) {
        return { ok: false, error: 'Selected upline member could not be found.' };
      }

      if (session?.role === 'admin' && session.scopedMemberId) {
        if (!isMemberInLeaderScope(data.members, session.scopedMemberId, upline.id, true)) {
          return { ok: false, error: 'Upline must be inside your assigned admin team.' };
        }
      }

      const now = new Date().toISOString();
      const chain = buildAncestorChain(data.members, upline.id);
      const initialBv = computeInitialMemberBvAndRank(
        {
          personalBv: input.initialPersonalBv,
          branch1Bv: input.initialBranch1Bv,
          branch2Bv: input.initialBranch2Bv,
        },
        data.rankRules,
        data.settings.rankBasis
      );

      const safePin = (input.pinCode.trim() || DEFAULT_USER_PASSWORD).slice(0, 12);
      if (safePin.length < 4) {
        return { ok: false, error: 'Password must be at least 4 characters (max 12 characters).' };
      }
      const safeCode = code.slice(0, 32);
      const safeName = input.name.trim().slice(0, 120);
      const safeMobile = input.mobile.trim().slice(0, 24);
      if (safeCode.length < 2) {
        return { ok: false, error: 'Member ID must be at least 2 characters.' };
      }
      if (safeMobile.length < 5) {
        return { ok: false, error: 'Phone number must be at least 5 characters.' };
      }

      const newMember: Member = {
        id: (safeCode.toLowerCase().replace(/[^a-z0-9_-]/g, '-') || makeId('hb')).slice(0, 128),
        memberCode: safeCode,
        name: safeName,
        mobile: safeMobile,
        teamName: (input.teamName.trim() || upline.teamName || 'Heebaws').slice(0, 80),
        place: (input.place || '').trim().slice(0, 120),
        uplineId: upline.id,
        uplineBranch: input.uplineBranch,
        ancestorIds: chain.ancestorIds.slice(0, 50),
        ancestorUids: chain.ancestorUids.slice(0, 50),
        ownerUid: (input.ownerUid || '').trim().slice(0, 128),
        personalBv: Math.max(0, Number(initialBv.personalBv) || 0),
        branch1TotalBv: Math.max(0, Number(initialBv.branch1TotalBv) || 0),
        branch2TotalBv: Math.max(0, Number(initialBv.branch2TotalBv) || 0),
        branch1ActiveBv: Math.max(0, Number(initialBv.branch1ActiveBv) || 0),
        branch2ActiveBv: Math.max(0, Number(initialBv.branch2ActiveBv) || 0),
        totalPaidIncome: 0,
        rankLevel: Math.min(20, Math.max(0, Math.trunc(initialBv.rankLevel || 0))),
        rankName: (initialBv.rankName || 'Starter').slice(0, 60),
        remarks: input.remarks.trim().slice(0, 500),
        pinCode: safePin,
        createdAt: now,
        updatedAt: now,
      };

      if (session?.mode === 'cloud') {
        try {
          await setDoc(doc(db, 'members', newMember.id), newMember).catch((e) =>
            handleFirestoreError(e, OperationType.CREATE, `members/${newMember.id}`)
          );
        } catch (err) {
          let detail = 'Could not save member to Firebase Cloud.';
          if (err instanceof Error) {
            try {
              const parsed = JSON.parse(err.message) as { error?: string };
              detail = parsed.error || err.message;
            } catch {
              detail = err.message;
            }
          }
          return { ok: false, error: `Firebase save failed: ${detail}` };
        }
      }

      const nextState = commitWorkspace((prev) => ({
        ...prev,
        members: [...prev.members, newMember],
      }));
      if (session?.mode === 'cloud') {
        saveDemoWorkspace(nextState);
      }

      return { ok: true, member: newMember };
    },
    [
      commitWorkspace,
      data.members,
      data.rankRules,
      data.settings.rankBasis,
      session?.mode,
      session?.role,
      session?.scopedMemberId,
    ]
  );

  const updateMember = useCallback(
    async (
      memberId: string,
      updates: {
        name: string;
        mobile: string;
        teamName: string;
        place?: string;
        uplineId: string | null;
        uplineBranch: BranchNumber;
        remarks: string;
        pinCode: string;
        ownerUid?: string;
        rankLevel?: number;
        rankName?: string;
      }
    ): Promise<{ ok: boolean; error?: string }> => {
      const existing = data.members.find((m) => m.id === memberId);
      if (!existing) return { ok: false, error: 'Member not found.' };

      if (wouldCreateCycle(data.members, memberId, updates.uplineId)) {
        return { ok: false, error: 'Invalid upline: cannot place a member under their own downline.' };
      }

      const now = new Date().toISOString();
      const chain = buildAncestorChain(data.members, updates.uplineId);
      const safePin = (updates.pinCode.trim() || existing.pinCode || DEFAULT_USER_PASSWORD).slice(0, 12);
      const updatedMember: Member = {
        ...existing,
        name: updates.name.trim().slice(0, 120),
        mobile: updates.mobile.trim().slice(0, 24),
        teamName: (updates.teamName.trim() || existing.teamName || 'Heebaws').slice(0, 80),
        place: updates.place !== undefined ? updates.place.trim().slice(0, 120) : (existing.place ?? '').slice(0, 120),
        uplineId: updates.uplineId,
        uplineBranch: updates.uplineBranch,
        ancestorIds: chain.ancestorIds.slice(0, 50),
        ancestorUids: chain.ancestorUids.slice(0, 50),
        ownerUid: (updates.ownerUid !== undefined ? updates.ownerUid.trim() : existing.ownerUid).slice(0, 128),
        remarks: updates.remarks.trim().slice(0, 500),
        pinCode: safePin.length >= 4 ? safePin : DEFAULT_USER_PASSWORD,
        rankLevel: Math.min(20, Math.max(0, Math.trunc(updates.rankLevel ?? existing.rankLevel))),
        rankName: (updates.rankName ?? existing.rankName ?? 'Starter').slice(0, 60),
        updatedAt: now,
      };

      if (session?.mode === 'cloud') {
        try {
          await setDoc(doc(db, 'members', memberId), updatedMember).catch((e) =>
            handleFirestoreError(e, OperationType.UPDATE, `members/${memberId}`)
          );
        } catch (err) {
          let detail = 'Could not update member in Firebase Cloud.';
          if (err instanceof Error) {
            try {
              const parsed = JSON.parse(err.message) as { error?: string };
              detail = parsed.error || err.message;
            } catch {
              detail = err.message;
            }
          }
          return { ok: false, error: `Firebase update failed: ${detail}` };
        }
      }

      const nextState = commitWorkspace((prev) => ({
        ...prev,
        members: prev.members.map((m) => (m.id === memberId ? updatedMember : m)),
      }));
      if (session?.mode === 'cloud') {
        saveDemoWorkspace(nextState);
      }

      return { ok: true };
    },
    [commitWorkspace, data.members, session?.mode]
  );

  const insertMemberBetweenAction = useCallback(
    async (input: {
      targetChildId: string;
      childBranchOnNew: BranchNumber;
      carrySubtreeBvToNewBranch: boolean;
      memberCode: string;
      name: string;
      mobile: string;
      place?: string;
      teamName: string;
      remarks: string;
      pinCode: string;
      initialPersonalBv?: number;
      initialBranch1Bv?: number;
      initialBranch2Bv?: number;
    }): Promise<{ ok: boolean; error?: string; member?: Member }> => {
      const code = input.memberCode.trim().toUpperCase();
      if (!code || !input.name.trim() || !input.mobile.trim()) {
        return { ok: false, error: 'Member ID, name, and mobile number are required.' };
      }

      const targetChild = data.members.find((m) => m.id === input.targetChildId);
      if (!targetChild) {
        return { ok: false, error: 'Selected child member could not be found.' };
      }
      if (!targetChild.uplineId) {
        return { ok: false, error: 'Cannot insert above a top-level root member.' };
      }

      if (session?.role === 'admin' && session.scopedMemberId) {
        if (!isMemberInLeaderScope(data.members, session.scopedMemberId, targetChild.id, false)) {
          return { ok: false, error: 'You can only insert between members inside your assigned team.' };
        }
      } else if (session?.role === 'member' && session.memberId) {
        if (!isMemberInLeaderScope(data.members, session.memberId, targetChild.id, false)) {
          return { ok: false, error: 'You can only insert between members under your own downline.' };
        }
      }

      const now = new Date().toISOString();
      const initialBv = computeInitialMemberBvAndRank(
        {
          personalBv: input.initialPersonalBv,
          branch1Bv: input.initialBranch1Bv,
          branch2Bv: input.initialBranch2Bv,
        },
        data.rankRules,
        data.settings.rankBasis
      );

      const newMember: Member = {
        id: code.toLowerCase().replace(/[^a-z0-9_-]/g, '-') || makeId('hb'),
        memberCode: code,
        name: input.name.trim(),
        mobile: input.mobile.trim(),
        teamName: input.teamName.trim() || targetChild.teamName,
        place: (input.place || '').trim().slice(0, 120),
        uplineId: targetChild.uplineId,
        uplineBranch: targetChild.uplineBranch,
        ancestorIds: [],
        ancestorUids: [],
        ownerUid: '',
        personalBv: initialBv.personalBv,
        branch1TotalBv: initialBv.branch1TotalBv,
        branch2TotalBv: initialBv.branch2TotalBv,
        branch1ActiveBv: initialBv.branch1ActiveBv,
        branch2ActiveBv: initialBv.branch2ActiveBv,
        totalPaidIncome: 0,
        rankLevel: initialBv.rankLevel,
        rankName: initialBv.rankName,
        remarks: input.remarks.trim(),
        pinCode: input.pinCode.trim() || DEFAULT_USER_PASSWORD,
        createdAt: now,
        updatedAt: now,
      };

      const res = insertMemberBetween(data.members, {
        targetChildId: targetChild.id,
        newMember,
        childBranchOnNew: input.childBranchOnNew,
        carrySubtreeBvToNewBranch: input.carrySubtreeBvToNewBranch,
        rankRules: data.rankRules,
        rankBasis: data.settings.rankBasis,
        nowIso: now,
      });

      if (!res.ok || !res.insertedMember) {
        return { ok: false, error: res.error || 'Could not insert member between nodes.' };
      }

      if (session?.mode === 'cloud') {
        const ops = res.touchedIds
          .map((tid) => {
            const m = res.updatedMembers.find((item) => item.id === tid);
            return m ? { collection: 'members', id: tid, data: m } : null;
          })
          .filter((x): x is { collection: string; id: string; data: Member } => Boolean(x));
        await commitBatchedWrites(ops);
      }

      commitWorkspace((prev) => ({
        ...prev,
        members: res.updatedMembers,
      }));

      return { ok: true, member: res.insertedMember };
    },
    [
      commitWorkspace,
      data.members,
      data.rankRules,
      data.settings.rankBasis,
      session?.memberId,
      session?.mode,
      session?.role,
      session?.scopedMemberId,
    ]
  );

  const updateMemberBvDirectAction = useCallback(
    async (input: {
      memberId: string;
      personalBv: number;
      branch1TotalBv: number;
      branch2TotalBv: number;
      branch1ActiveBv?: number;
      branch2ActiveBv?: number;
      propagateDiffToUplines: boolean;
    }): Promise<{ ok: boolean; error?: string }> => {
      if (session?.role === 'admin' && session.scopedMemberId) {
        if (!isMemberInLeaderScope(data.members, session.scopedMemberId, input.memberId, true)) {
          return { ok: false, error: 'You can only update BV for yourself or your assigned team.' };
        }
      } else if (session?.role === 'member' && session.memberId) {
        if (!isMemberInLeaderScope(data.members, session.memberId, input.memberId, true)) {
          return { ok: false, error: 'You can only update BV for yourself or your downline team.' };
        }
      }

      const now = new Date().toISOString();
      const res = updateMemberBvDirect(data.members, {
        ...input,
        rankRules: data.rankRules,
        rankBasis: data.settings.rankBasis,
        nowIso: now,
      });

      if (!res.ok) {
        return { ok: false, error: res.error || 'Could not update BV values.' };
      }

      if (session?.mode === 'cloud') {
        const ops = res.touchedIds
          .map((tid) => {
            const m = res.updatedMembers.find((item) => item.id === tid);
            return m ? { collection: 'members', id: tid, data: m } : null;
          })
          .filter((x): x is { collection: string; id: string; data: Member } => Boolean(x));
        await commitBatchedWrites(ops);
      }

      commitWorkspace((prev) => ({
        ...prev,
        members: res.updatedMembers,
      }));

      return { ok: true };
    },
    [
      commitWorkspace,
      data.members,
      data.rankRules,
      data.settings.rankBasis,
      session?.memberId,
      session?.mode,
      session?.role,
      session?.scopedMemberId,
    ]
  );

  const importMergeWorkspace = useCallback(
    async (
      incoming: Partial<WorkspacePayload>
    ): Promise<{ ok: boolean; error?: string; stats?: MergeStats }> => {
      try {
        const { merged, stats } = mergeWorkspaceData(data, incoming);
        if (session?.mode === 'cloud' && firebaseUser) {
          if (session.role !== 'super_admin') {
            return {
              ok: false,
              error: 'In Firebase Cloud mode, only the Super Admin Google account can merge backups to cloud.',
            };
          }
          const ops: Array<{ collection: string; id: string; data: unknown }> = [];
          merged.members.forEach((m) => ops.push({ collection: 'members', id: m.id, data: m }));
          merged.purchases.forEach((p) => ops.push({ collection: 'purchases', id: p.id, data: p }));
          merged.products.forEach((p) => ops.push({ collection: 'products', id: p.id, data: p }));
          merged.rankRules.forEach((r) => ops.push({ collection: 'ranks', id: r.id, data: r }));
          merged.notices.forEach((n) => ops.push({ collection: 'notices', id: n.id, data: n }));
          merged.settlements.forEach((s) => ops.push({ collection: 'settlements', id: s.id, data: s }));
          merged.subAdmins.forEach((sa) =>
            ops.push({
              collection: 'sub_admins',
              id: sa.id,
              data: { ...sa, scopedMemberId: sa.scopedMemberId ?? null },
            })
          );
          ops.push({ collection: 'settings', id: 'global', data: merged.settings });
          await commitBatchedWrites(ops);
          setCloudEmpty(merged.members.length === 0 && merged.products.length === 0);
        }
        // Always persist local backup cache safely without removing any existing data
        saveDemoWorkspace(merged);
        setData(merged);
        return { ok: true, stats };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'Failed to merge backup.',
        };
      }
    },
    [data, firebaseUser, session?.mode, session?.role]
  );

  const mergeLocalToCloud = useCallback(
    async (): Promise<{ ok: boolean; error?: string; stats?: MergeStats }> => {
      if (session?.mode !== 'cloud' || !firebaseUser || session.role !== 'super_admin') {
        return {
          ok: false,
          error: 'Sign in with the Super Admin Google account to merge local data into Firebase Cloud.',
        };
      }
      try {
        const localRaw = localStorage.getItem(DEMO_STORAGE_KEY);
        if (!localRaw) {
          return { ok: false, error: 'No local browser data found to merge.' };
        }
        const localParsed = JSON.parse(localRaw) as Partial<WorkspacePayload>;
        return await importMergeWorkspace(localParsed);
      } catch {
        return { ok: false, error: 'Could not read local browser workspace data.' };
      }
    },
    [firebaseUser, importMergeWorkspace, session?.mode, session?.role]
  );

  // --- Direct BV Logging & Ledger Edit/Reject ---
  const logBvEntry = useCallback(
    async (input: {
      memberId: string;
      creditTarget: BvCreditTarget;
      bv: number;
      notes?: string;
    }): Promise<{ ok: boolean; error?: string }> => {
      const member = data.members.find((m) => m.id === input.memberId);
      if (!member) return { ok: false, error: 'Member not found.' };

      if (session?.role === 'admin' && session.scopedMemberId) {
        if (!isMemberInLeaderScope(data.members, session.scopedMemberId, member.id, true)) {
          return { ok: false, error: 'You can only add BV for members under your assigned team.' };
        }
      }

      const rawBv = Number(input.bv);
      if (!Number.isFinite(rawBv) || rawBv <= 0) {
        return { ok: false, error: 'Enter a valid BV amount greater than 0.' };
      }
      const cleanBv = Number(rawBv.toFixed(2));
      const creditTarget: BvCreditTarget =
        input.creditTarget === 'branch1' || input.creditTarget === 'branch2'
          ? input.creditTarget
          : 'personal';

      const now = new Date().toISOString();
      const targetLabel = getBvTargetLabel(creditTarget);

      const entry: Purchase = {
        id: makeId('bv'),
        memberId: member.id,
        memberCode: member.memberCode,
        memberName: member.name,
        ownerUid: member.ownerUid,
        ancestorUids: member.ancestorUids,
        productId: `bv-${creditTarget}`,
        productName: targetLabel,
        creditTarget,
        quantity: 1,
        unitPrice: 0,
        unitBv: cleanBv,
        totalPrice: 0,
        totalBv: cleanBv,
        status: 'confirmed',
        notes: (input.notes || '').trim(),
        createdAt: now,
        updatedAt: now,
      };

      const { updatedMembers, touchedIds } = applyBvDeltaToTree(
        data.members,
        member.id,
        cleanBv,
        data.rankRules,
        data.settings.rankBasis,
        now,
        creditTarget
      );

      if (session?.mode === 'cloud') {
        const batch = writeBatch(db);
        batch.set(doc(db, 'purchases', entry.id), entry);
        for (const tid of touchedIds) {
          const m = updatedMembers.find((item) => item.id === tid);
          if (m) batch.set(doc(db, 'members', tid), m);
        }
        await batch.commit().catch((e) =>
          handleFirestoreError(e, OperationType.WRITE, `purchases/${entry.id}`)
        );
      }

      commitWorkspace((prev) => ({
        ...prev,
        members: updatedMembers,
        purchases: [entry, ...prev.purchases],
      }));

      return { ok: true };
    },
    [
      commitWorkspace,
      data.members,
      data.rankRules,
      data.settings.rankBasis,
      session?.mode,
      session?.role,
      session?.scopedMemberId,
    ]
  );

  const adminUpdateBvEntry = useCallback(
    async (
      purchaseId: string,
      updates: {
        bv: number;
        creditTarget: BvCreditTarget;
        status: 'confirmed' | 'rejected';
        notes: string;
      }
    ): Promise<{ ok: boolean; error?: string }> => {
      const existing = data.purchases.find((p) => p.id === purchaseId);
      if (!existing) return { ok: false, error: 'BV entry not found.' };

      if (session?.role === 'admin' && session.scopedMemberId) {
        if (!isMemberInLeaderScope(data.members, session.scopedMemberId, existing.memberId, true)) {
          return { ok: false, error: 'You can only edit BV entries under your assigned team.' };
        }
      }

      const cleanBv = Number(Number(updates.bv).toFixed(2));
      if (!Number.isFinite(cleanBv) || cleanBv <= 0) {
        return { ok: false, error: 'BV amount must be greater than 0.' };
      }

      const oldTarget: BvCreditTarget = existing.creditTarget ?? 'personal';
      const newTarget: BvCreditTarget =
        updates.creditTarget === 'branch1' || updates.creditTarget === 'branch2'
          ? updates.creditTarget
          : 'personal';

      const now = new Date().toISOString();
      const oldEffectiveBv = existing.status === 'confirmed' ? existing.totalBv : 0;
      const newEffectiveBv = updates.status === 'confirmed' ? cleanBv : 0;

      let workingMembers = data.members;
      const allTouched = new Set<string>();

      if (oldTarget === newTarget) {
        const deltaBv = Number((newEffectiveBv - oldEffectiveBv).toFixed(2));
        const res = applyBvDeltaToTree(
          workingMembers,
          existing.memberId,
          deltaBv,
          data.rankRules,
          data.settings.rankBasis,
          now,
          newTarget
        );
        workingMembers = res.updatedMembers;
        res.touchedIds.forEach((id) => allTouched.add(id));
      } else {
        if (oldEffectiveBv > 0) {
          const rev = applyBvDeltaToTree(
            workingMembers,
            existing.memberId,
            -oldEffectiveBv,
            data.rankRules,
            data.settings.rankBasis,
            now,
            oldTarget
          );
          workingMembers = rev.updatedMembers;
          rev.touchedIds.forEach((id) => allTouched.add(id));
        }
        if (newEffectiveBv > 0) {
          const app = applyBvDeltaToTree(
            workingMembers,
            existing.memberId,
            newEffectiveBv,
            data.rankRules,
            data.settings.rankBasis,
            now,
            newTarget
          );
          workingMembers = app.updatedMembers;
          app.touchedIds.forEach((id) => allTouched.add(id));
        }
      }

      const updatedPurchase: Purchase = {
        ...existing,
        productId: `bv-${newTarget}`,
        productName: getBvTargetLabel(newTarget),
        creditTarget: newTarget,
        quantity: 1,
        unitBv: cleanBv,
        totalBv: cleanBv,
        unitPrice: 0,
        totalPrice: 0,
        status: updates.status,
        notes: updates.notes.trim(),
        updatedAt: now,
      };

      if (session?.mode === 'cloud') {
        const batch = writeBatch(db);
        batch.set(doc(db, 'purchases', purchaseId), updatedPurchase);
        for (const tid of allTouched) {
          const m = workingMembers.find((item) => item.id === tid);
          if (m) batch.set(doc(db, 'members', tid), m);
        }
        await batch.commit().catch((e) =>
          handleFirestoreError(e, OperationType.UPDATE, `purchases/${purchaseId}`)
        );
      }

      commitWorkspace((prev) => ({
        ...prev,
        members: workingMembers,
        purchases: prev.purchases.map((p) => (p.id === purchaseId ? updatedPurchase : p)),
      }));

      return { ok: true };
    },
    [
      commitWorkspace,
      data.members,
      data.purchases,
      data.rankRules,
      data.settings.rankBasis,
      session?.mode,
      session?.role,
      session?.scopedMemberId,
    ]
  );

  // --- Leader & Sub-Admin Authority, Password & App Name Management ---
  const changeMemberPassword = useCallback(
    async (
      memberId: string,
      currentPassword: string,
      newPassword: string
    ): Promise<{ ok: boolean; error?: string }> => {
      const existing = data.members.find((m) => m.id === memberId);
      if (!existing) return { ok: false, error: 'Account not found.' };
      if (existing.pinCode !== currentPassword) {
        return { ok: false, error: 'Current password is incorrect.' };
      }
      const trimmed = newPassword.trim();
      if (trimmed.length < 4 || trimmed.length > 12) {
        return { ok: false, error: 'New password must be 4 to 12 characters.' };
      }
      const now = new Date().toISOString();
      const updatedMember: Member = {
        ...existing,
        pinCode: trimmed,
        updatedAt: now,
      };
      if (session?.mode === 'cloud') {
        await setDoc(doc(db, 'members', memberId), updatedMember).catch((e) =>
          handleFirestoreError(e, OperationType.UPDATE, `members/${memberId}`)
        );
      }
      commitWorkspace((prev) => ({
        ...prev,
        members: prev.members.map((m) => (m.id === memberId ? updatedMember : m)),
      }));
      return { ok: true };
    },
    [commitWorkspace, data.members, session?.mode]
  );

  const changeSubAdminPassword = useCallback(
    async (
      subAdminId: string,
      currentPassword: string,
      newPassword: string
    ): Promise<{ ok: boolean; error?: string }> => {
      const existing = data.subAdmins.find((a) => a.id === subAdminId);
      if (!existing) return { ok: false, error: 'Admin account not found.' };
      if (existing.password !== currentPassword) {
        return { ok: false, error: 'Current password is incorrect.' };
      }
      const trimmed = newPassword.trim();
      if (trimmed.length < 4 || trimmed.length > 64) {
        return { ok: false, error: 'New password must be 4 to 64 characters.' };
      }
      const now = new Date().toISOString();
      const updated: SubAdmin = {
        ...existing,
        password: trimmed,
        scopedMemberId: existing.scopedMemberId ?? null,
        updatedAt: now,
      };
      if (session?.mode === 'cloud') {
        await setDoc(doc(db, 'sub_admins', subAdminId), updated).catch((e) =>
          handleFirestoreError(e, OperationType.UPDATE, `sub_admins/${subAdminId}`)
        );
      }
      commitWorkspace((prev) => ({
        ...prev,
        subAdmins: prev.subAdmins.map((a) => (a.id === subAdminId ? updated : a)),
      }));
      return { ok: true };
    },
    [commitWorkspace, data.subAdmins, session?.mode]
  );

  const addSubAdmin = useCallback(
    async (input: {
      username: string;
      displayName: string;
      password: string;
      scopedMemberId: string | null;
      appName: string;
    }): Promise<{ ok: boolean; error?: string }> => {
      if (session?.role !== 'super_admin') {
        return { ok: false, error: 'Only Super Admin can add or manage admins.' };
      }
      const username = input.username.trim();
      const displayName = input.displayName.trim();
      const password = (input.password || DEFAULT_USER_PASSWORD).trim();
      const appName = input.appName.trim() || data.settings.appName || 'Heebaws';

      if (username.length < 2 || !/^[a-zA-Z0-9._@-]+$/.test(username)) {
        return { ok: false, error: 'Username must be at least 2 valid characters (letters, numbers, ., _, @, -).' };
      }
      if (!displayName) {
        return { ok: false, error: 'Admin name is required.' };
      }
      if (password.length < 4 || password.length > 64) {
        return { ok: false, error: 'Password must be 4 to 64 characters.' };
      }
      if (username.toLowerCase() === authStatus.adminUsername.toLowerCase()) {
        return { ok: false, error: 'That username is reserved for the Super Admin.' };
      }
      if (data.subAdmins.some((a) => a.username.toLowerCase() === username.toLowerCase())) {
        return { ok: false, error: `Admin username "${username}" already exists.` };
      }
      if (
        input.scopedMemberId &&
        data.subAdmins.some((a) => a.scopedMemberId === input.scopedMemberId)
      ) {
        return { ok: false, error: 'That user already has an Admin account.' };
      }

      const now = new Date().toISOString();
      const subAdmin: SubAdmin = {
        id: makeId('adm'),
        username,
        displayName,
        password,
        scopedMemberId: input.scopedMemberId || null,
        appName,
        createdAt: now,
        updatedAt: now,
      };

      if (session?.mode === 'cloud') {
        await setDoc(doc(db, 'sub_admins', subAdmin.id), subAdmin).catch((e) =>
          handleFirestoreError(e, OperationType.CREATE, `sub_admins/${subAdmin.id}`)
        );
      }

      commitWorkspace((prev) => ({
        ...prev,
        subAdmins: [subAdmin, ...prev.subAdmins],
      }));
      return { ok: true };
    },
    [authStatus.adminUsername, commitWorkspace, data.settings.appName, data.subAdmins, session?.mode, session?.role]
  );

  const createAdminOrganization = useCallback(
    async (input: {
      memberCode: string;
      name: string;
      mobile: string;
      place?: string;
      teamName: string;
      appName: string;
      password: string;
      uplineId: string | null;
      uplineBranch: BranchNumber;
      initialPersonalBv?: number;
      initialBranch1Bv?: number;
      initialBranch2Bv?: number;
    }): Promise<{ ok: boolean; error?: string; subAdmin?: SubAdmin; member?: Member }> => {
      if (session?.role !== 'super_admin') {
        return { ok: false, error: 'Only Super Admin can create admin organizations.' };
      }

      const code = input.memberCode.trim().toUpperCase();
      const name = input.name.trim();
      const mobile = input.mobile.trim();
      const place = (input.place || '').trim().slice(0, 120);
      const teamName = input.teamName.trim() || `${name} Org`;
      const appName = input.appName.trim() || teamName || data.settings.appName || 'Heebaws';
      const password = (input.password || DEFAULT_USER_PASSWORD).trim();

      if (!code || code.length < 2 || !/^[a-zA-Z0-9._@-]+$/.test(code)) {
        return { ok: false, error: 'ID Number / Username must be at least 2 valid characters.' };
      }
      if (!name || !mobile) {
        return { ok: false, error: 'Admin name and phone number are required.' };
      }
      if (password.length < 4 || password.length > 64) {
        return { ok: false, error: 'Password must be 4 to 64 characters.' };
      }
      if (code.toLowerCase() === authStatus.adminUsername.toLowerCase()) {
        return { ok: false, error: 'That ID/username is reserved for the Super Admin.' };
      }
      if (data.members.some((m) => m.memberCode.toLowerCase() === code.toLowerCase())) {
        return { ok: false, error: `ID Number "${code}" already exists in the network.` };
      }
      if (data.subAdmins.some((a) => a.username.toLowerCase() === code.toLowerCase())) {
        return { ok: false, error: `Admin username "${code}" already exists.` };
      }

      let parentMember: Member | null = null;
      if (input.uplineId) {
        parentMember = data.members.find((m) => m.id === input.uplineId) ?? null;
        if (!parentMember) {
          return { ok: false, error: 'Selected parent admin or leader was not found.' };
        }
      }

      const now = new Date().toISOString();
      const chain = parentMember
        ? buildAncestorChain(data.members, parentMember.id)
        : { ancestorIds: [], ancestorUids: [] };
      const initialBv = computeInitialMemberBvAndRank(
        {
          personalBv: input.initialPersonalBv,
          branch1Bv: input.initialBranch1Bv,
          branch2Bv: input.initialBranch2Bv,
        },
        data.rankRules,
        data.settings.rankBasis
      );

      const newMemberId = code.toLowerCase().replace(/[^a-z0-9_-]/g, '-') || makeId('hb');
      const newMember: Member = {
        id: newMemberId,
        memberCode: code,
        name,
        mobile,
        teamName,
        place,
        uplineId: parentMember ? parentMember.id : null,
        uplineBranch: parentMember ? input.uplineBranch : 1,
        ancestorIds: chain.ancestorIds,
        ancestorUids: chain.ancestorUids,
        ownerUid: '',
        personalBv: initialBv.personalBv,
        branch1TotalBv: initialBv.branch1TotalBv,
        branch2TotalBv: initialBv.branch2TotalBv,
        branch1ActiveBv: initialBv.branch1ActiveBv,
        branch2ActiveBv: initialBv.branch2ActiveBv,
        totalPaidIncome: 0,
        rankLevel: initialBv.rankLevel,
        rankName: initialBv.rankName,
        remarks: parentMember
          ? `Admin under ${parentMember.name} (Branch ${input.uplineBranch})`
          : 'Independent Organization Admin',
        pinCode: password.length <= 12 ? password : DEFAULT_USER_PASSWORD,
        createdAt: now,
        updatedAt: now,
      };

      const subAdmin: SubAdmin = {
        id: makeId('adm'),
        username: code,
        displayName: name,
        password,
        scopedMemberId: newMember.id,
        appName,
        createdAt: now,
        updatedAt: now,
      };

      if (session?.mode === 'cloud') {
        const batch = writeBatch(db);
        batch.set(doc(db, 'members', newMember.id), newMember);
        batch.set(doc(db, 'sub_admins', subAdmin.id), subAdmin);
        await batch.commit().catch((e) =>
          handleFirestoreError(e, OperationType.CREATE, `members/${newMember.id}`)
        );
      }

      commitWorkspace((prev) => ({
        ...prev,
        members: [...prev.members, newMember],
        subAdmins: [subAdmin, ...prev.subAdmins],
      }));

      return { ok: true, subAdmin, member: newMember };
    },
    [
      authStatus.adminUsername,
      commitWorkspace,
      data.members,
      data.rankRules,
      data.settings.appName,
      data.settings.rankBasis,
      data.subAdmins,
      session?.mode,
      session?.role,
    ]
  );

  const updateSubAdmin = useCallback(
    async (
      subAdminId: string,
      updates: {
        displayName: string;
        password?: string;
        scopedMemberId: string | null;
        appName: string;
      }
    ): Promise<{ ok: boolean; error?: string }> => {
      if (session?.role !== 'super_admin') {
        return { ok: false, error: 'Only Super Admin can manage admins.' };
      }
      const existing = data.subAdmins.find((a) => a.id === subAdminId);
      if (!existing) return { ok: false, error: 'Admin account not found.' };
      const displayName = updates.displayName.trim();
      if (!displayName) return { ok: false, error: 'Admin name is required.' };
      const nextPass = updates.password !== undefined && updates.password.trim()
        ? updates.password.trim()
        : existing.password;
      if (nextPass.length < 4 || nextPass.length > 64) {
        return { ok: false, error: 'Password must be 4 to 64 characters.' };
      }
      const now = new Date().toISOString();
      const updated: SubAdmin = {
        ...existing,
        displayName,
        password: nextPass,
        scopedMemberId: updates.scopedMemberId || null,
        appName: updates.appName.trim() || data.settings.appName || 'Heebaws',
        updatedAt: now,
      };
      if (session?.mode === 'cloud') {
        await setDoc(doc(db, 'sub_admins', subAdminId), updated).catch((e) =>
          handleFirestoreError(e, OperationType.UPDATE, `sub_admins/${subAdminId}`)
        );
      }
      commitWorkspace((prev) => ({
        ...prev,
        subAdmins: prev.subAdmins.map((a) => (a.id === subAdminId ? updated : a)),
      }));
      return { ok: true };
    },
    [commitWorkspace, data.settings.appName, data.subAdmins, session?.mode, session?.role]
  );

  const deleteSubAdmin = useCallback(
    async (subAdminId: string) => {
      if (session?.role !== 'super_admin') return;
      if (session?.mode === 'cloud') {
        await deleteDoc(doc(db, 'sub_admins', subAdminId)).catch((e) =>
          handleFirestoreError(e, OperationType.DELETE, `sub_admins/${subAdminId}`)
        );
      }
      commitWorkspace((prev) => ({
        ...prev,
        subAdmins: prev.subAdmins.filter((a) => a.id !== subAdminId),
      }));
    },
    [commitWorkspace, session?.mode, session?.role]
  );

  const updateAppName = useCallback(
    async (nextName: string): Promise<{ ok: boolean; error?: string }> => {
      const clean = nextName.trim();
      if (clean.length < 2 || clean.length > 60) {
        return { ok: false, error: 'App name must be between 2 and 60 characters.' };
      }
      const now = new Date().toISOString();
      if (session?.role === 'admin' && session.subAdminId) {
        const currentSub = data.subAdmins.find((a) => a.id === session.subAdminId);
        if (currentSub && session?.mode === 'cloud') {
          await setDoc(doc(db, 'sub_admins', currentSub.id), {
            ...currentSub,
            scopedMemberId: currentSub.scopedMemberId ?? null,
            appName: clean,
            updatedAt: now,
          }).catch((e) => handleFirestoreError(e, OperationType.UPDATE, `sub_admins/${currentSub.id}`));
        }
        commitWorkspace((prev) => ({
          ...prev,
          subAdmins: prev.subAdmins.map((a) =>
            a.id === session.subAdminId ? { ...a, appName: clean, updatedAt: now } : a
          ),
        }));
        return { ok: true };
      }
      if (session?.role === 'super_admin') {
        const nextSettings: BusinessSettings = {
          ...data.settings,
          appName: clean,
          updatedAt: now,
        };
        if (session?.mode === 'cloud') {
          await setDoc(doc(db, 'settings', 'global'), nextSettings).catch((e) =>
            handleFirestoreError(e, OperationType.UPDATE, 'settings/global')
          );
        }
        commitWorkspace((prev) => ({
          ...prev,
          settings: nextSettings,
        }));
        return { ok: true };
      }
      return { ok: false, error: 'Only admins can update the app display name.' };
    },
    [commitWorkspace, data.settings, session?.mode, session?.role, session?.subAdminId]
  );

  const leaderUpdateMember = useCallback(
    async (
      leaderId: string,
      targetMemberId: string,
      updates: {
        name: string;
        mobile: string;
        teamName: string;
        place?: string;
        uplineId: string | null;
        uplineBranch: BranchNumber;
        remarks: string;
        pinCode: string;
      }
    ): Promise<{ ok: boolean; error?: string }> => {
      if (!isMemberInLeaderScope(data.members, leaderId, targetMemberId, false)) {
        return { ok: false, error: 'You can only edit members placed under your own team.' };
      }
      if (!updates.uplineId || !isMemberInLeaderScope(data.members, leaderId, updates.uplineId, true)) {
        return { ok: false, error: 'Upline must stay within your own team tree.' };
      }
      return updateMember(targetMemberId, {
        name: updates.name,
        mobile: updates.mobile,
        teamName: updates.teamName,
        place: updates.place,
        uplineId: updates.uplineId,
        uplineBranch: updates.uplineBranch,
        remarks: updates.remarks,
        pinCode: updates.pinCode,
      });
    },
    [data.members, updateMember]
  );

  const leaderLogBvEntry = useCallback(
    async (
      leaderId: string,
      input: { memberId: string; creditTarget: BvCreditTarget; bv: number; notes?: string }
    ): Promise<{ ok: boolean; error?: string }> => {
      if (!isMemberInLeaderScope(data.members, leaderId, input.memberId, true)) {
        return { ok: false, error: 'You can only log BV for yourself or your downline team.' };
      }
      return logBvEntry(input);
    },
    [data.members, logBvEntry]
  );

  const leaderUpdateBvEntry = useCallback(
    async (
      leaderId: string,
      purchaseId: string,
      updates: {
        bv: number;
        creditTarget: BvCreditTarget;
        status: 'confirmed' | 'rejected';
        notes: string;
      }
    ): Promise<{ ok: boolean; error?: string }> => {
      const existing = data.purchases.find((p) => p.id === purchaseId);
      if (!existing) return { ok: false, error: 'BV entry not found.' };
      if (!isMemberInLeaderScope(data.members, leaderId, existing.memberId, true)) {
        return { ok: false, error: 'You can only edit BV entries for yourself or your downline team.' };
      }
      return adminUpdateBvEntry(purchaseId, updates);
    },
    [adminUpdateBvEntry, data.members, data.purchases]
  );

  // --- Products CRUD (Super Admin only) ---
  const saveProduct = useCallback(
    async (input: {
      id?: string;
      sku: string;
      name: string;
      category: string;
      price: number;
      bv: number;
      active: boolean;
    }): Promise<{ ok: boolean; error?: string }> => {
      if (session?.role !== 'super_admin') {
        return { ok: false, error: 'Only Super Admin can manage products.' };
      }
      if (!input.sku.trim() || !input.name.trim()) {
        return { ok: false, error: 'Product SKU and name are required.' };
      }
      if (input.bv < 0 || input.price < 0) {
        return { ok: false, error: 'Price and BV must be zero or positive.' };
      }
      const now = new Date().toISOString();
      const existing = input.id ? data.products.find((p) => p.id === input.id) : null;
      const product: Product = {
        id: existing?.id ?? makeId('prod'),
        sku: input.sku.trim().toUpperCase(),
        name: input.name.trim(),
        category: input.category.trim() || 'General',
        price: Number(input.price),
        bv: Number(input.bv),
        active: input.active,
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
      };

      if (session?.mode === 'cloud') {
        await setDoc(doc(db, 'products', product.id), product).catch((e) =>
          handleFirestoreError(e, OperationType.WRITE, `products/${product.id}`)
        );
      }

      commitWorkspace((prev) => ({
        ...prev,
        products: existing
          ? prev.products.map((p) => (p.id === product.id ? product : p))
          : [...prev.products, product],
      }));

      return { ok: true };
    },
    [commitWorkspace, data.products, session?.mode]
  );

  const deleteProduct = useCallback(
    async (productId: string) => {
      if (session?.role !== 'super_admin') return;
      if (session?.mode === 'cloud') {
        await deleteDoc(doc(db, 'products', productId)).catch((e) =>
          handleFirestoreError(e, OperationType.DELETE, `products/${productId}`)
        );
      }
      commitWorkspace((prev) => ({
        ...prev,
        products: prev.products.filter((p) => p.id !== productId),
      }));
    },
    [commitWorkspace, session?.mode, session?.role]
  );

  // --- Rank Rules & Business Settings (Super Admin only) ---
  const saveRankRule = useCallback(
    async (input: {
      id?: string;
      level: number;
      name: string;
      minBv: number;
      rewardNote: string;
    }): Promise<{ ok: boolean; error?: string }> => {
      if (session?.role !== 'super_admin') {
        return { ok: false, error: 'Only Super Admin can manage rank rules.' };
      }
      if (!input.name.trim() || input.level < 1 || input.minBv < 0) {
        return { ok: false, error: 'Enter a valid rank level, name, and minimum BV.' };
      }
      const now = new Date().toISOString();
      const existing = input.id ? data.rankRules.find((r) => r.id === input.id) : null;
      const rule: RankRule = {
        id: existing?.id ?? makeId('rank'),
        level: Math.floor(input.level),
        name: input.name.trim(),
        minBv: Number(input.minBv),
        rewardNote: input.rewardNote.trim(),
        updatedAt: now,
      };

      const nextRules = existing
        ? data.rankRules.map((r) => (r.id === rule.id ? rule : r))
        : [...data.rankRules, rule];
      nextRules.sort((a, b) => a.level - b.level);

      const { updatedMembers, touchedIds } = recomputeAllRanks(
        data.members,
        nextRules,
        data.settings.rankBasis,
        now
      );

      if (session?.mode === 'cloud') {
        const batch = writeBatch(db);
        batch.set(doc(db, 'ranks', rule.id), rule);
        for (const tid of touchedIds) {
          const m = updatedMembers.find((item) => item.id === tid);
          if (m) batch.set(doc(db, 'members', tid), m);
        }
        await batch.commit().catch((e) =>
          handleFirestoreError(e, OperationType.WRITE, `ranks/${rule.id}`)
        );
      }

      commitWorkspace((prev) => ({
        ...prev,
        rankRules: nextRules,
        members: updatedMembers,
      }));

      return { ok: true };
    },
    [commitWorkspace, data.members, data.rankRules, data.settings.rankBasis, session?.mode]
  );

  const deleteRankRule = useCallback(
    async (rankId: string) => {
      if (session?.role !== 'super_admin') return;
      if (session?.mode === 'cloud') {
        await deleteDoc(doc(db, 'ranks', rankId)).catch((e) =>
          handleFirestoreError(e, OperationType.DELETE, `ranks/${rankId}`)
        );
      }
      commitWorkspace((prev) => ({
        ...prev,
        rankRules: prev.rankRules.filter((r) => r.id !== rankId),
      }));
    },
    [commitWorkspace, session?.mode, session?.role]
  );

  const updateBusinessSettings = useCallback(
    async (updates: Partial<BusinessSettings>) => {
      if (session?.role !== 'super_admin') return;
      const now = new Date().toISOString();
      const nextSettings: BusinessSettings = {
        ...data.settings,
        ...updates,
        updatedAt: now,
      };
      const { updatedMembers, touchedIds } = recomputeAllRanks(
        data.members,
        data.rankRules,
        nextSettings.rankBasis,
        now
      );

      if (session?.mode === 'cloud') {
        const batch = writeBatch(db);
        batch.set(doc(db, 'settings', 'global'), nextSettings);
        for (const tid of touchedIds) {
          const m = updatedMembers.find((item) => item.id === tid);
          if (m) batch.set(doc(db, 'members', tid), m);
        }
        await batch.commit().catch((e) =>
          handleFirestoreError(e, OperationType.UPDATE, 'settings/global')
        );
      }

      commitWorkspace((prev) => ({
        ...prev,
        settings: nextSettings,
        members: updatedMembers,
      }));
    },
    [commitWorkspace, data.members, data.rankRules, data.settings, session?.mode, session?.role]
  );

  // --- Weekly Carry-Forward Payout Settlement (Super Admin only) ---
  const runWeeklySettlement = useCallback(
    async (cycleLabel: string): Promise<{ count: number; totalPaid: number }> => {
      if (session?.role !== 'super_admin') {
        return { count: 0, totalPaid: 0 };
      }
      const now = new Date().toISOString();
      const label = cycleLabel.trim() || `Weekly Cycle ${now.slice(0, 10)}`;
      const { updatedMembers, touchedIds, settlements } = settleWeeklyPayouts(
        data.members,
        label,
        data.settings.payoutRate,
        now
      );

      if (settlements.length === 0) {
        return { count: 0, totalPaid: 0 };
      }

      if (session?.mode === 'cloud') {
        const batch = writeBatch(db);
        for (const stl of settlements) {
          batch.set(doc(db, 'settlements', stl.id), stl);
        }
        for (const tid of touchedIds) {
          const m = updatedMembers.find((item) => item.id === tid);
          if (m) batch.set(doc(db, 'members', tid), m);
        }
        await batch.commit().catch((e) =>
          handleFirestoreError(e, OperationType.WRITE, 'settlements')
        );
      }

      commitWorkspace((prev) => ({
        ...prev,
        members: updatedMembers,
        settlements: [...settlements, ...prev.settlements],
      }));

      const totalPaid = settlements.reduce((s, item) => s + item.payoutAmount, 0);
      return { count: settlements.length, totalPaid: Number(totalPaid.toFixed(2)) };
    },
    [commitWorkspace, data.members, data.settings.payoutRate, session?.mode]
  );

  // --- Notice Board CRUD ---
  const saveNotice = useCallback(
    async (input: {
      id?: string;
      title: string;
      body: string;
      category: Notice['category'];
      posterUrl: string;
      pinned: boolean;
    }): Promise<{ ok: boolean; error?: string }> => {
      if (!input.title.trim() || !input.body.trim()) {
        return { ok: false, error: 'Notice title and message body are required.' };
      }
      const cleanPosterUrl = input.posterUrl.trim();
      if (cleanPosterUrl.length > 200000) {
        return { ok: false, error: 'Poster image is too large. Please upload a smaller image.' };
      }
      const now = new Date().toISOString();
      const existing = input.id ? data.notices.find((n) => n.id === input.id) : null;
      const notice: Notice = {
        id: existing?.id ?? makeId('notice'),
        title: input.title.trim(),
        body: input.body.trim(),
        category: input.category,
        posterUrl: cleanPosterUrl,
        pinned: input.pinned,
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
      };

      if (session?.mode === 'cloud') {
        await setDoc(doc(db, 'notices', notice.id), notice).catch((e) =>
          handleFirestoreError(e, OperationType.WRITE, `notices/${notice.id}`)
        );
      }

      commitWorkspace((prev) => {
        const list = existing
          ? prev.notices.map((n) => (n.id === notice.id ? notice : n))
          : [notice, ...prev.notices];
        list.sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.createdAt.localeCompare(a.createdAt));
        return { ...prev, notices: list };
      });

      return { ok: true };
    },
    [commitWorkspace, data.notices, session?.mode]
  );

  const deleteNotice = useCallback(
    async (noticeId: string) => {
      if (session?.mode === 'cloud') {
        await deleteDoc(doc(db, 'notices', noticeId)).catch((e) =>
          handleFirestoreError(e, OperationType.DELETE, `notices/${noticeId}`)
        );
      }
      commitWorkspace((prev) => ({
        ...prev,
        notices: prev.notices.filter((n) => n.id !== noticeId),
      }));
    },
    [commitWorkspace, session?.mode]
  );

  return {
    data,
    session,
    authStatus,
    authReady,
    loadingCloud,
    refreshing,
    cloudError,
    cloudEmpty,
    autoSyncNote,
    clearAutoSyncNote: () => setAutoSyncNote(null),
    claimAdminAccount,
    loginAsMember,
    loginWithCredentials,
    changeAdminPassword,
    changeSubAdminPassword,
    changeMemberPassword,
    addSubAdmin,
    createAdminOrganization,
    updateSubAdmin,
    deleteSubAdmin,
    updateAppName,
    signInAdminWithGoogle,
    logout,
    seedCloudWorkspace,
    resetDemoData,
    removeLegacyDemoRecords,
    legacyDemoCount: countLegacyDemoRecords(data.members, data.purchases),
    refreshWorkspace,
    addMember,
    updateMember,
    insertMemberBetween: insertMemberBetweenAction,
    updateMemberBvDirect: updateMemberBvDirectAction,
    importMergeWorkspace,
    mergeLocalToCloud,
    localMemberCount: getLocalMemberCount(),
    localDataSnapshot: loadLocalSnapshot() || data,
    unsyncedLocalCount:
      session?.mode === 'cloud'
        ? countUnsyncedLocalMembers(data.members, loadLocalSnapshot()?.members || [])
        : 0,
    cloudAdmins,
    cloudRequests,
    myAccessRequest,
    needsCloudApproval,
    requestCloudAccess,
    checkCloudAccessAndEnter,
    approveCloudAccess,
    dismissCloudAccess,
    removeCloudAdmin,
    leaderUpdateMember,
    logBvEntry,
    leaderLogBvEntry,
    adminUpdateBvEntry,
    leaderUpdateBvEntry,
    saveProduct,
    deleteProduct,
    saveRankRule,
    deleteRankRule,
    updateBusinessSettings,
    runWeeklySettlement,
    saveNotice,
    deleteNotice,
  };
}
