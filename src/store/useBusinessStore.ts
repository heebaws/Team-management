import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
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
  Member,
  Notice,
  Product,
  Purchase,
  RankRule,
  Settlement,
} from '../types/business';
import {
  applyBvDeltaToTree,
  buildAncestorChain,
  findMemberForLogin,
  hasMemberIdentifierMatch,
  isMemberInLeaderScope,
  recomputeAllRanks,
  settleWeeklyPayouts,
  wouldCreateCycle,
} from '../utils/treeLogic';
import { createStarterDataset, DEFAULT_SETTINGS, STARTER_RANK_RULES } from '../utils/seedData';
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

const DEMO_STORAGE_KEY = 'heebaws_demo_workspace_v2';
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

function loadDemoWorkspace(): WorkspaceData {
  try {
    const raw = localStorage.getItem(DEMO_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as WorkspaceData;
      if (parsed && Array.isArray(parsed.members) && parsed.members.length > 0) {
        let changed = false;
        let nextMembers = parsed.members.map((m) => {
          if (isLegacyStarterPin(m.id, m.pinCode)) {
            changed = true;
            return { ...m, pinCode: 'password' };
          }
          return m;
        });
        let nextRankRules = parsed.rankRules;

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
            parsed.settings?.rankBasis || DEFAULT_SETTINGS.rankBasis,
            now
          );
          nextMembers = recomputed.updatedMembers;
          nextRankRules = STARTER_RANK_RULES;
          changed = true;
        }

        if (changed) {
          const upgraded: WorkspaceData = {
            ...parsed,
            rankRules: nextRankRules,
            members: nextMembers,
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
          role: 'admin',
          memberId: 'hb-001',
          displayName: 'Swabeeh VM (Admin)',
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
  const [cloudError, setCloudError] = useState<string | null>(null);
  const [cloudEmpty, setCloudEmpty] = useState(false);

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

      const members = Array.from(memberMap.values());
      const products = productsSnap.docs.map((d) => d.data() as Product);
      const purchases = Array.from(purchaseMap.values()).sort((a, b) =>
        b.createdAt.localeCompare(a.createdAt)
      );
      const rankRules = ranksSnap.docs
        .map((d) => d.data() as RankRule)
        .sort((a, b) => a.level - b.level);
      const notices = noticesSnap.docs
        .map((d) => d.data() as Notice)
        .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.createdAt.localeCompare(a.createdAt));
      const settlements = settlementsSnap.docs
        .map((d) => d.data() as Settlement)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      const settings = settingsSnap.exists()
        ? (settingsSnap.data() as BusinessSettings)
        : DEFAULT_SETTINGS;

      setCloudEmpty(members.length === 0 && products.length === 0);
      setData({
        members,
        products,
        purchases,
        rankRules,
        notices,
        settlements,
        settings,
      });

      if (!isAdminUser && linkedMemberId && !memberMap.has(linkedMemberId)) {
        setCloudError('Your Google account is not yet linked to a Member ID. Contact Admin to link your profile.');
      }
    } catch (err) {
      setCloudError(err instanceof Error ? err.message : 'Failed to load Firebase workspace.');
    } finally {
      setLoadingCloud(false);
    }
  }, []);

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
          role: 'admin',
          memberId: localData.settings.rootMemberId,
          displayName: `${json.username || username} (Admin)`,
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
        return { ok: false, error: 'Enter your first name (or Member ID) and password.' };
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
          displayName: foundMember.name,
          email: null,
          uid: null,
        });
        return { ok: true };
      }

      return { ok: false, error: 'Invalid member first name, ID, or password.' };
    },
    []
  );

  const loginWithCredentials = useCallback(
    async (username: string, password: string): Promise<{ ok: boolean; error?: string }> => {
      const cleanUser = username.trim();
      if (!cleanUser || !password) {
        return { ok: false, error: 'Enter your username (or first name / Member ID) and password.' };
      }

      const localData = loadDemoWorkspace();
      const matchesAdminName =
        authStatus.adminConfigured &&
        cleanUser.toLowerCase() === authStatus.adminUsername.toLowerCase();

      // Check direct Leader / Member login first unless the configured Admin username was entered
      if (!matchesAdminName) {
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
            displayName: foundMember.name,
            email: null,
            uid: null,
          });
          return { ok: true };
        }

        if (hasMemberIdentifierMatch(localData.members, cleanUser, localData.settings.rootMemberId)) {
          return { ok: false, error: 'Incorrect password.' };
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
            setData(localData);
            setAdminToken(json.token);
            setStaticAdminMode(false);
            setCloudEmpty(false);
            setCloudError(null);
            setSession({
              mode: 'demo',
              role: 'admin',
              memberId: localData.settings.rootMemberId,
              displayName: `${json.username || cleanUser} (Admin)`,
              email: null,
              uid: null,
            });
            return { ok: true };
          }
        } else if (res.status === 404 || res.status === 405 || !isJson) {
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
          setData(localData);
          setAdminToken(null);
          setStaticAdminMode(true);
          setCloudEmpty(false);
          setCloudError(null);
          setSession({
            mode: 'demo',
            role: 'admin',
            memberId: localData.settings.rootMemberId,
            displayName: `${staticCred.username} (Admin)`,
            email: null,
            uid: null,
          });
          return { ok: true };
        }
      }

      return { ok: false, error: 'Invalid username or password.' };
    },
    [authStatus.adminConfigured, authStatus.adminUsername]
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
          prev ? { ...prev, displayName: `${validatedUser} (Admin)` } : prev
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
            ? { ...prev, displayName: `${json.username || prev.displayName} (Admin)` }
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
        setSession({
          mode: 'cloud',
          role: 'admin',
          memberId: 'hb-001',
          displayName: user.displayName || 'Admin',
          email: user.email,
          uid: user.uid,
        });
        await loadCloudData(user, true, 'hb-001');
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

  const logout = useCallback(async () => {
    if (session?.mode === 'cloud' && firebaseUser) {
      await signOut(auth).catch(() => undefined);
    }
    await fetch('/api/auth/logout', { method: 'POST' }).catch(() => undefined);
    setAdminToken(null);
    setStaticAdminMode(false);
    setSession(null);
    setCloudError(null);
  }, [firebaseUser, session?.mode]);

  const seedCloudWorkspace = useCallback(async () => {
    if (session?.mode !== 'cloud' || !firebaseUser) return;
    setLoadingCloud(true);
    try {
      const starter = createStarterDataset();
      const batch = writeBatch(db);
      starter.members.forEach((m) => batch.set(doc(db, 'members', m.id), m));
      starter.products.forEach((p) => batch.set(doc(db, 'products', p.id), p));
      starter.purchases.forEach((pur) => batch.set(doc(db, 'purchases', pur.id), pur));
      starter.rankRules.forEach((r) => batch.set(doc(db, 'ranks', r.id), r));
      starter.notices.forEach((n) => batch.set(doc(db, 'notices', n.id), n));
      batch.set(doc(db, 'settings', 'global'), starter.settings);

      await batch.commit().catch((e) => handleFirestoreError(e, OperationType.WRITE, 'batch-seed'));
      setCloudEmpty(false);
      setData(starter);
    } finally {
      setLoadingCloud(false);
    }
  }, [firebaseUser, session?.mode]);

  const resetDemoData = useCallback(() => {
    const starter = createStarterDataset();
    saveDemoWorkspace(starter);
    setData(starter);
  }, []);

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
      uplineId: string;
      uplineBranch: BranchNumber;
      remarks: string;
      pinCode: string;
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

      const now = new Date().toISOString();
      const chain = buildAncestorChain(data.members, upline.id);
      const newMember: Member = {
        id: code.toLowerCase().replace(/[^a-z0-9_-]/g, '-') || makeId('hb'),
        memberCode: code,
        name: input.name.trim(),
        mobile: input.mobile.trim(),
        teamName: input.teamName.trim() || upline.teamName,
        uplineId: upline.id,
        uplineBranch: input.uplineBranch,
        ancestorIds: chain.ancestorIds,
        ancestorUids: chain.ancestorUids,
        ownerUid: (input.ownerUid || '').trim(),
        personalBv: 0,
        branch1TotalBv: 0,
        branch2TotalBv: 0,
        branch1ActiveBv: 0,
        branch2ActiveBv: 0,
        totalPaidIncome: 0,
        rankLevel: 0,
        rankName: 'Starter',
        remarks: input.remarks.trim(),
        pinCode: input.pinCode.trim() || 'password',
        createdAt: now,
        updatedAt: now,
      };

      if (session?.mode === 'cloud') {
        await setDoc(doc(db, 'members', newMember.id), newMember).catch((e) =>
          handleFirestoreError(e, OperationType.CREATE, `members/${newMember.id}`)
        );
      }

      commitWorkspace((prev) => ({
        ...prev,
        members: [...prev.members, newMember],
      }));

      return { ok: true, member: newMember };
    },
    [commitWorkspace, data.members, session?.mode]
  );

  const updateMember = useCallback(
    async (
      memberId: string,
      updates: {
        name: string;
        mobile: string;
        teamName: string;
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
      const updatedMember: Member = {
        ...existing,
        name: updates.name.trim(),
        mobile: updates.mobile.trim(),
        teamName: updates.teamName.trim(),
        uplineId: updates.uplineId,
        uplineBranch: updates.uplineBranch,
        ancestorIds: chain.ancestorIds,
        ancestorUids: chain.ancestorUids,
        ownerUid: updates.ownerUid !== undefined ? updates.ownerUid.trim() : existing.ownerUid,
        remarks: updates.remarks.trim(),
        pinCode: updates.pinCode.trim() || existing.pinCode,
        rankLevel: updates.rankLevel ?? existing.rankLevel,
        rankName: updates.rankName ?? existing.rankName,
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

  // --- Purchase Logging & Admin Edit/Reject ---
  const logPurchase = useCallback(
    async (input: {
      memberId: string;
      productId: string;
      quantity: number;
      notes?: string;
    }): Promise<{ ok: boolean; error?: string }> => {
      const member = data.members.find((m) => m.id === input.memberId);
      const product = data.products.find((p) => p.id === input.productId);
      if (!member) return { ok: false, error: 'Member not found.' };
      if (!product) return { ok: false, error: 'Select a valid product.' };
      const qty = Math.floor(Number(input.quantity));
      if (!Number.isFinite(qty) || qty < 1) {
        return { ok: false, error: 'Quantity must be at least 1.' };
      }

      const now = new Date().toISOString();
      const totalBv = Number((product.bv * qty).toFixed(2));
      const totalPrice = Number((product.price * qty).toFixed(2));

      const purchase: Purchase = {
        id: makeId('pur'),
        memberId: member.id,
        memberCode: member.memberCode,
        memberName: member.name,
        ownerUid: member.ownerUid,
        ancestorUids: member.ancestorUids,
        productId: product.id,
        productName: product.name,
        quantity: qty,
        unitPrice: product.price,
        unitBv: product.bv,
        totalPrice,
        totalBv,
        status: 'confirmed',
        notes: (input.notes || '').trim(),
        createdAt: now,
        updatedAt: now,
      };

      const { updatedMembers, touchedIds } = applyBvDeltaToTree(
        data.members,
        member.id,
        totalBv,
        data.rankRules,
        data.settings.rankBasis,
        now
      );

      if (session?.mode === 'cloud') {
        const batch = writeBatch(db);
        batch.set(doc(db, 'purchases', purchase.id), purchase);
        for (const tid of touchedIds) {
          const m = updatedMembers.find((item) => item.id === tid);
          if (m) batch.set(doc(db, 'members', tid), m);
        }
        await batch.commit().catch((e) =>
          handleFirestoreError(e, OperationType.WRITE, `purchases/${purchase.id}`)
        );
      }

      commitWorkspace((prev) => ({
        ...prev,
        members: updatedMembers,
        purchases: [purchase, ...prev.purchases],
      }));

      return { ok: true };
    },
    [commitWorkspace, data.members, data.products, data.rankRules, data.settings.rankBasis, session?.mode]
  );

  const adminUpdatePurchase = useCallback(
    async (
      purchaseId: string,
      updates: { quantity: number; status: 'confirmed' | 'rejected'; notes: string }
    ): Promise<{ ok: boolean; error?: string }> => {
      const existing = data.purchases.find((p) => p.id === purchaseId);
      if (!existing) return { ok: false, error: 'Purchase entry not found.' };

      const qty = Math.floor(Number(updates.quantity));
      if (!Number.isFinite(qty) || qty < 1) {
        return { ok: false, error: 'Quantity must be at least 1.' };
      }

      const now = new Date().toISOString();
      const oldEffectiveBv = existing.status === 'confirmed' ? existing.totalBv : 0;
      const newTotalBv = Number((existing.unitBv * qty).toFixed(2));
      const newTotalPrice = Number((existing.unitPrice * qty).toFixed(2));
      const newEffectiveBv = updates.status === 'confirmed' ? newTotalBv : 0;
      const deltaBv = Number((newEffectiveBv - oldEffectiveBv).toFixed(2));

      const updatedPurchase: Purchase = {
        ...existing,
        quantity: qty,
        totalBv: newTotalBv,
        totalPrice: newTotalPrice,
        status: updates.status,
        notes: updates.notes.trim(),
        updatedAt: now,
      };

      const { updatedMembers, touchedIds } = applyBvDeltaToTree(
        data.members,
        existing.memberId,
        deltaBv,
        data.rankRules,
        data.settings.rankBasis,
        now
      );

      if (session?.mode === 'cloud') {
        const batch = writeBatch(db);
        batch.set(doc(db, 'purchases', purchaseId), updatedPurchase);
        for (const tid of touchedIds) {
          const m = updatedMembers.find((item) => item.id === tid);
          if (m) batch.set(doc(db, 'members', tid), m);
        }
        await batch.commit().catch((e) =>
          handleFirestoreError(e, OperationType.UPDATE, `purchases/${purchaseId}`)
        );
      }

      commitWorkspace((prev) => ({
        ...prev,
        members: updatedMembers,
        purchases: prev.purchases.map((p) => (p.id === purchaseId ? updatedPurchase : p)),
      }));

      return { ok: true };
    },
    [commitWorkspace, data.members, data.purchases, data.rankRules, data.settings.rankBasis, session?.mode]
  );

  // --- Leader Authority & Password Management ---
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

  const leaderUpdateMember = useCallback(
    async (
      leaderId: string,
      targetMemberId: string,
      updates: {
        name: string;
        mobile: string;
        teamName: string;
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
        uplineId: updates.uplineId,
        uplineBranch: updates.uplineBranch,
        remarks: updates.remarks,
        pinCode: updates.pinCode,
      });
    },
    [data.members, updateMember]
  );

  const leaderLogPurchase = useCallback(
    async (
      leaderId: string,
      input: { memberId: string; productId: string; quantity: number; notes?: string }
    ): Promise<{ ok: boolean; error?: string }> => {
      if (!isMemberInLeaderScope(data.members, leaderId, input.memberId, true)) {
        return { ok: false, error: 'You can only log purchases for yourself or your downline team.' };
      }
      return logPurchase(input);
    },
    [data.members, logPurchase]
  );

  const leaderUpdatePurchase = useCallback(
    async (
      leaderId: string,
      purchaseId: string,
      updates: { quantity: number; status: 'confirmed' | 'rejected'; notes: string }
    ): Promise<{ ok: boolean; error?: string }> => {
      const existing = data.purchases.find((p) => p.id === purchaseId);
      if (!existing) return { ok: false, error: 'Purchase entry not found.' };
      if (!isMemberInLeaderScope(data.members, leaderId, existing.memberId, true)) {
        return { ok: false, error: 'You can only edit purchases for yourself or your downline team.' };
      }
      return adminUpdatePurchase(purchaseId, updates);
    },
    [adminUpdatePurchase, data.members, data.purchases]
  );

  // --- Products CRUD ---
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
    [commitWorkspace, session?.mode]
  );

  // --- Rank Rules & Business Settings ---
  const saveRankRule = useCallback(
    async (input: {
      id?: string;
      level: number;
      name: string;
      minBv: number;
      rewardNote: string;
    }): Promise<{ ok: boolean; error?: string }> => {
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
    [commitWorkspace, session?.mode]
  );

  const updateBusinessSettings = useCallback(
    async (updates: Partial<BusinessSettings>) => {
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
    [commitWorkspace, data.members, data.rankRules, data.settings, session?.mode]
  );

  // --- Weekly Carry-Forward Payout Settlement ---
  const runWeeklySettlement = useCallback(
    async (cycleLabel: string): Promise<{ count: number; totalPaid: number }> => {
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
      const now = new Date().toISOString();
      const existing = input.id ? data.notices.find((n) => n.id === input.id) : null;
      const notice: Notice = {
        id: existing?.id ?? makeId('notice'),
        title: input.title.trim(),
        body: input.body.trim(),
        category: input.category,
        posterUrl: input.posterUrl.trim(),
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
    cloudError,
    cloudEmpty,
    claimAdminAccount,
    loginAsMember,
    loginWithCredentials,
    changeAdminPassword,
    changeMemberPassword,
    signInAdminWithGoogle,
    logout,
    seedCloudWorkspace,
    resetDemoData,
    addMember,
    updateMember,
    leaderUpdateMember,
    logPurchase,
    leaderLogPurchase,
    adminUpdatePurchase,
    leaderUpdatePurchase,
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
