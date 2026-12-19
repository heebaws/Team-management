import React, { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowDownRight,
  Award,
  Bell,
  Cloud,
  FileDown,
  GitBranch,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Palette,
  Pencil,
  Plus,
  PlusCircle,
  Receipt,
  RefreshCw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Tag,
  Trash2,
  TrendingUp,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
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
  RankBasis,
  RankRule,
  Settlement,
  SubAdmin,
} from '../types/business';
import {
  computeBranchVolumeSummary,
  DEFAULT_USER_PASSWORD,
  filterAndPaginateMembers,
  getBvTargetLabel,
  getDownlineMembers,
  isSuperAdminRole,
  resolveAdminScopedMembers,
  resolveEffectiveAppName,
  type MemberSortField,
} from '../utils/treeLogic';
import {
  exportMembersDirectoryPdf,
  exportPurchasesReportPdf,
} from '../utils/pdfExport';
import { BinaryTreeView } from './BinaryTreeView';
import { MemberFormModal } from './MemberFormModal';
import { MemberProfileDrawer } from './MemberProfileDrawer';
import { MobileBottomNav } from './MobileBottomNav';
import { NoticeBoardView } from './NoticeBoardView';
import { getProductCategoryIcon, QuickBvModal } from './QuickPurchaseModal';
import { CloudAccessPanel } from './CloudAccessPanel';
import { SearchableMemberSelect } from './SearchableMemberSelect';
import { SyncBackupModal } from './SyncBackupModal';
import { UpdateBvModal } from './UpdateBvModal';
import type { AuthServerStatus } from '../store/useBusinessStore';
import type { MergeStats, WorkspacePayload } from '../utils/workspaceSync';

type AdminTab = 'overview' | 'tree' | 'members' | 'purchases' | 'catalog' | 'admins' | 'notices';

interface AdminWorkspaceProps {
  session: ActiveSession;
  authStatus: AuthServerStatus;
  members: Member[];
  products: Product[];
  purchases: Purchase[];
  rankRules: RankRule[];
  notices: Notice[];
  settlements: Settlement[];
  settings: BusinessSettings;
  subAdmins: SubAdmin[];
  cloudEmpty: boolean;
  loadingCloud: boolean;
  autoSyncNote?: string | null;
  onDismissAutoSyncNote?: () => void;
  localMemberCount: number;
  legacyDemoCount?: number;
  unsyncedLocalCount: number;
  cloudAdmins: CloudAdminRecord[];
  cloudRequests: CloudAccessRequest[];
  refreshing?: boolean;
  onRefresh?: () => Promise<void>;
  onSeedCloud: () => Promise<void>;
  onConnectCloud: () => Promise<void>;
  onApproveCloudAccess: (input: {
    uid: string;
    email: string;
    name: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  onDismissCloudAccess: (uid: string) => Promise<void>;
  onRemoveCloudAdmin: (uid: string) => Promise<void>;
  onImportMerge: (
    payload: Partial<WorkspacePayload>
  ) => Promise<{ ok: boolean; error?: string; stats?: MergeStats }>;
  onMergeLocalToCloud: () => Promise<{ ok: boolean; error?: string; stats?: MergeStats }>;
  onRemoveLegacyDemo?: () => Promise<{ ok: boolean; removedCount: number; error?: string }>;
  onChangeAdminPassword: (
    currentPassword: string,
    newPassword: string,
    nextUsername?: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onChangeSubAdminPassword: (
    subAdminId: string,
    currentPassword: string,
    newPassword: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onAddSubAdmin: (input: {
    username: string;
    displayName: string;
    password: string;
    scopedMemberId: string | null;
    appName: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  onCreateAdminOrganization: (input: {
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
  }) => Promise<{ ok: boolean; error?: string }>;
  onUpdateSubAdmin: (
    subAdminId: string,
    updates: {
      displayName: string;
      password?: string;
      scopedMemberId: string | null;
      appName: string;
    }
  ) => Promise<{ ok: boolean; error?: string }>;
  onDeleteSubAdmin: (subAdminId: string) => Promise<void>;
  onUpdateAppName: (nextName: string) => Promise<{ ok: boolean; error?: string }>;
  onOpenThemeEditor: () => void;
  onLogout: () => Promise<void>;
  onAddMember: (input: {
    memberCode: string;
    name: string;
    mobile: string;
    place?: string;
    teamName: string;
    uplineId: string;
    uplineBranch: BranchNumber;
    remarks: string;
    pinCode: string;
    initialPersonalBv?: number;
    initialBranch1Bv?: number;
    initialBranch2Bv?: number;
  }) => Promise<{ ok: boolean; error?: string }>;
  onUpdateMember: (
    memberId: string,
    updates: {
      name: string;
      mobile: string;
      place?: string;
      teamName: string;
      uplineId: string | null;
      uplineBranch: BranchNumber;
      remarks: string;
      pinCode: string;
      rankLevel?: number;
      rankName?: string;
    }
  ) => Promise<{ ok: boolean; error?: string }>;
  onInsertMemberBetween: (input: {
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
  }) => Promise<{ ok: boolean; error?: string }>;
  onUpdateMemberBvDirect: (input: {
    memberId: string;
    personalBv: number;
    branch1TotalBv: number;
    branch2TotalBv: number;
    branch1ActiveBv?: number;
    branch2ActiveBv?: number;
    propagateDiffToUplines: boolean;
  }) => Promise<{ ok: boolean; error?: string }>;
  onAdminLogBvEntry: (input: {
    memberId: string;
    creditTarget: BvCreditTarget;
    bv: number;
    notes?: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  onAdminUpdateBvEntry: (
    purchaseId: string,
    updates: {
      bv: number;
      creditTarget: BvCreditTarget;
      status: 'confirmed' | 'rejected';
      notes: string;
    }
  ) => Promise<{ ok: boolean; error?: string }>;
  onSaveProduct: (input: {
    id?: string;
    sku: string;
    name: string;
    category: string;
    price: number;
    bv: number;
    active: boolean;
  }) => Promise<{ ok: boolean; error?: string }>;
  onDeleteProduct: (id: string) => Promise<void>;
  onSaveRankRule: (input: {
    id?: string;
    level: number;
    name: string;
    minBv: number;
    rewardNote: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  onDeleteRankRule: (id: string) => Promise<void>;
  onUpdateSettings: (updates: Partial<BusinessSettings>) => Promise<void>;
  onRunSettlement: (cycleLabel: string) => Promise<{ count: number; totalPaid: number }>;
  onSaveNotice: (input: {
    id?: string;
    title: string;
    body: string;
    category: Notice['category'];
    posterUrl: string;
    pinned: boolean;
  }) => Promise<{ ok: boolean; error?: string }>;
  onDeleteNotice: (id: string) => Promise<void>;
}

export function AdminWorkspace(props: AdminWorkspaceProps) {
  const {
    session,
    authStatus,
    members,
    products,
    purchases,
    rankRules,
    notices,
    settlements,
    settings,
    subAdmins,
    cloudEmpty,
    loadingCloud,
    autoSyncNote = null,
    onDismissAutoSyncNote,
    localMemberCount,
    legacyDemoCount = 0,
    unsyncedLocalCount,
    cloudAdmins,
    cloudRequests,
    refreshing = false,
    onRefresh,
    onSeedCloud,
    onConnectCloud,
    onApproveCloudAccess,
    onDismissCloudAccess,
    onRemoveCloudAdmin,
    onImportMerge,
    onMergeLocalToCloud,
    onRemoveLegacyDemo,
    onChangeAdminPassword,
    onChangeSubAdminPassword,
    onAddSubAdmin,
    onCreateAdminOrganization,
    onUpdateSubAdmin,
    onDeleteSubAdmin,
    onUpdateAppName,
    onOpenThemeEditor,
    onLogout,
    onAddMember,
    onUpdateMember,
    onInsertMemberBetween,
    onUpdateMemberBvDirect,
    onAdminLogBvEntry,
    onAdminUpdateBvEntry,
    onSaveProduct,
    onDeleteProduct,
    onSaveRankRule,
    onDeleteRankRule,
    onUpdateSettings,
    onSaveNotice,
    onDeleteNotice,
  } = props;

  const isSuperAdmin = isSuperAdminRole(session.role);

  const [tab, setTab] = useState<AdminTab>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Member search / filter / pagination state
  const [searchQuery, setSearchQuery] = useState('');
  const [rankFilter, setRankFilter] = useState<number | 'all'>('all');
  const [rankFilterMode, setRankFilterMode] = useState<'minimum' | 'exact'>('minimum');
  const [branchFilter, setBranchFilter] = useState<'all' | '1' | '2'>('all');
  const [sortField, setSortField] = useState<MemberSortField>('memberCode');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [memberViewMode, setMemberViewMode] = useState<'table' | 'tree'>('table');

  // Modals / Drawers
  const [profileMemberId, setProfileMemberId] = useState<string | null>(null);
  const [memberModalOpen, setMemberModalOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<Member | null>(null);
  const [insertBetweenTarget, setInsertBetweenTarget] = useState<Member | null>(null);
  const [updateBvMemberId, setUpdateBvMemberId] = useState<string | null>(null);
  const [syncModalOpen, setSyncModalOpen] = useState(false);
  const [defaultUplineId, setDefaultUplineId] = useState('');
  const [defaultBranch, setDefaultBranch] = useState<BranchNumber>(1);

  // BV Ledger state
  const [purchaseSearch, setPurchaseSearch] = useState('');
  const [purchaseStatusFilter, setPurchaseStatusFilter] = useState<'all' | 'confirmed' | 'rejected'>('all');
  const [purchaseTargetFilter, setPurchaseTargetFilter] = useState<'all' | BvCreditTarget>('all');
  const [purchasePeriodFilter, setPurchasePeriodFilter] = useState<'all' | 'this_month'>('all');
  const [purchaseScopeFilter, setPurchaseScopeFilter] = useState<'all' | 'mainid' | 'team'>('all');
  const [editingBvEntry, setEditingBvEntry] = useState<Purchase | null>(null);
  const [editBvAmount, setEditBvAmount] = useState('');
  const [editBvTarget, setEditBvTarget] = useState<BvCreditTarget>('personal');
  const [editBvStatus, setEditBvStatus] = useState<'confirmed' | 'rejected'>('confirmed');
  const [editBvNotes, setEditBvNotes] = useState('');
  const [editBvError, setEditBvError] = useState<string | null>(null);

  // Quick BV Entry modal
  const [quickBvOpen, setQuickBvOpen] = useState(false);
  const [qbMemberId, setQbMemberId] = useState('');

  // Custom App Name modal
  const [appNameModalOpen, setAppNameModalOpen] = useState(false);
  const [appNameInput, setAppNameInput] = useState('');
  const [appNameMsg, setAppNameMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // Delegated Admins form state (Super Admin only)
  const [subAdminFormMode, setSubAdminFormMode] = useState<'new_org' | 'promote'>('new_org');
  const [editingSubAdmin, setEditingSubAdmin] = useState<SubAdmin | null>(null);
  const [subAdminUsername, setSubAdminUsername] = useState('');
  const [subAdminDisplayName, setSubAdminDisplayName] = useState('');
  const [subAdminPhone, setSubAdminPhone] = useState('');
  const [subAdminPlace, setSubAdminPlace] = useState('');
  const [subAdminPassword, setSubAdminPassword] = useState(DEFAULT_USER_PASSWORD);
  const [subAdminScopedMemberId, setSubAdminScopedMemberId] = useState('');
  const [subAdminParentId, setSubAdminParentId] = useState('');
  const [subAdminParentBranch, setSubAdminParentBranch] = useState<BranchNumber>(1);
  const [subAdminTeamName, setSubAdminTeamName] = useState('');
  const [subAdminAppName, setSubAdminAppName] = useState('');
  const [subAdminInitPbv, setSubAdminInitPbv] = useState('');
  const [subAdminInitB1, setSubAdminInitB1] = useState('');
  const [subAdminInitB2, setSubAdminInitB2] = useState('');
  const [subAdminMsg, setSubAdminMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // Product Form state
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [prodSku, setProdSku] = useState('');
  const [prodName, setProdName] = useState('');
  const [prodCat, setProdCat] = useState('Wellness');
  const [prodPrice, setProdPrice] = useState('');
  const [prodBv, setProdBv] = useState('');
  const [prodActive, setProdActive] = useState(true);
  const [prodError, setProdError] = useState<string | null>(null);

  // Rank Form state
  const [editingRank, setEditingRank] = useState<RankRule | null>(null);
  const [rankLevelInput, setRankLevelInput] = useState('');
  const [rankNameInput, setRankNameInput] = useState('');
  const [rankMinBvInput, setRankMinBvInput] = useState('');
  const [rankNoteInput, setRankNoteInput] = useState('');
  const [rankError, setRankError] = useState<string | null>(null);

  // Admin password change state
  const [adminPassModalOpen, setAdminPassModalOpen] = useState(false);
  const [nextAdminUsername, setNextAdminUsername] = useState(authStatus.adminUsername || '');
  const [curAdminPass, setCurAdminPass] = useState('');
  const [newAdminPass, setNewAdminPass] = useState('');
  const [adminPassMsg, setAdminPassMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [adminPassBusy, setAdminPassBusy] = useState(false);

  const effectiveAppName = useMemo(
    () =>
      resolveEffectiveAppName({
        role: session.role,
        subAdminId: session.subAdminId,
        subAdmins,
        members,
        globalAppName: settings.appName,
      }),
    [members, session.role, session.subAdminId, settings.appName, subAdmins]
  );
  const brandInitial = effectiveAppName.charAt(0).toUpperCase() || 'H';

  const scopedMembers = useMemo(
    () =>
      isSuperAdmin
        ? members
        : resolveAdminScopedMembers(members, session.scopedMemberId),
    [isSuperAdmin, members, session.scopedMemberId]
  );

  const scopedMemberIdSet = useMemo(
    () => new Set(scopedMembers.map((m) => m.id)),
    [scopedMembers]
  );

  const scopedPurchases = useMemo(
    () =>
      isSuperAdmin
        ? purchases
        : purchases.filter((p) => scopedMemberIdSet.has(p.memberId)),
    [isSuperAdmin, purchases, scopedMemberIdSet]
  );

  const topTreeRootMember = useMemo(() => {
    if (!isSuperAdmin && session.scopedMemberId) {
      return (
        scopedMembers.find((m) => m.id === session.scopedMemberId) ??
        scopedMembers[0] ??
        null
      );
    }
    return (
      scopedMembers.find((m) => m.uplineId === null) ??
      scopedMembers.find((m) => m.id === settings.rootMemberId) ??
      scopedMembers[0] ??
      null
    );
  }, [isSuperAdmin, scopedMembers, session.scopedMemberId, settings.rootMemberId]);

  const rootMember = useMemo(() => {
    if (isSuperAdmin) {
      return null;
    }
    if (session.scopedMemberId) {
      return (
        scopedMembers.find((m) => m.id === session.scopedMemberId) ??
        scopedMembers[0] ??
        null
      );
    }
    return (
      (session.memberId
        ? scopedMembers.find((m) => m.id === session.memberId)
        : null) ??
      scopedMembers.find((m) => m.uplineId === null) ??
      scopedMembers[0] ??
      null
    );
  }, [isSuperAdmin, scopedMembers, session.memberId, session.scopedMemberId]);

  const memberBvSummaries = useMemo(
    () =>
      members
        .map((m) => ({
          member: m,
          volume: computeBranchVolumeSummary(m.branch1ActiveBv, m.branch2ActiveBv),
        }))
        .sort(
          (a, b) =>
            b.volume.matchedBv - a.volume.matchedBv ||
            b.member.branch1TotalBv + b.member.branch2TotalBv - (a.member.branch1TotalBv + a.member.branch2TotalBv)
        ),
    [members]
  );

  const membersWithMatchedBv = useMemo(
    () => memberBvSummaries.filter((item) => item.volume.matchedBv > 0),
    [memberBvSummaries]
  );

  const totalMatchedBv = useMemo(
    () =>
      membersWithMatchedBv.reduce(
        (sum, item) => Number((sum + item.volume.matchedBv).toFixed(2)),
        0
      ),
    [membersWithMatchedBv]
  );

  const topRootsCount = useMemo(
    () => members.filter((m) => m.uplineId === null).length,
    [members]
  );

  const totalConfirmedBv = useMemo(
    () =>
      scopedPurchases
        .filter((p) => p.status === 'confirmed')
        .reduce((sum, p) => sum + p.totalBv, 0),
    [scopedPurchases]
  );

  const filteredDirectory = useMemo(
    () =>
      filterAndPaginateMembers(scopedMembers, {
        searchQuery,
        rankFilter,
        rankFilterMode,
        branchFilter,
        sortField,
        sortDir,
        page,
        pageSize,
      }),
    [branchFilter, page, pageSize, rankFilter, rankFilterMode, scopedMembers, searchQuery, sortDir, sortField]
  );

  const fullFilteredMembersForPdf = useMemo(
    () =>
      filterAndPaginateMembers(scopedMembers, {
        searchQuery,
        rankFilter,
        rankFilterMode,
        branchFilter,
        sortField,
        sortDir,
        page: 1,
        pageSize: 10000,
      }).items,
    [branchFilter, rankFilter, rankFilterMode, scopedMembers, searchQuery, sortDir, sortField]
  );

  const memberMap = useMemo(
    () => new Map(members.map((m) => [m.id, m])),
    [members]
  );

  const profileMember = profileMemberId ? memberMap.get(profileMemberId) ?? null : null;

  const mainIdSelfPurchases = useMemo(
    () =>
      rootMember
        ? scopedPurchases.filter((p) => p.memberId === rootMember.id)
        : [],
    [rootMember, scopedPurchases]
  );
  void mainIdSelfPurchases;

  const filteredPurchases = useMemo(() => {
    const q = purchaseSearch.trim().toLowerCase();
    const now = new Date();
    const currentMonthPrefix = `${now.getUTCFullYear()}-${String(
      now.getUTCMonth() + 1
    ).padStart(2, '0')}`;

    return scopedPurchases.filter((p) => {
      if (purchaseScopeFilter === 'mainid' && p.memberId !== rootMember?.id) {
        return false;
      }
      if (purchaseScopeFilter === 'team' && p.memberId === rootMember?.id) {
        return false;
      }
      if (purchaseTargetFilter !== 'all' && (p.creditTarget ?? 'personal') !== purchaseTargetFilter) {
        return false;
      }
      if (purchaseStatusFilter !== 'all' && p.status !== purchaseStatusFilter) {
        return false;
      }
      if (purchasePeriodFilter === 'this_month' && !p.createdAt.startsWith(currentMonthPrefix)) {
        return false;
      }
      if (q) {
        const hay = `${p.memberName} ${p.memberCode} ${getBvTargetLabel(p.creditTarget)} ${p.productName} ${p.notes}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [purchasePeriodFilter, purchaseScopeFilter, purchaseSearch, purchaseStatusFilter, purchaseTargetFilter, rootMember?.id, scopedPurchases]);

  const openAddMemberModal = (uplineId?: string, branch: BranchNumber = 1) => {
    setEditingMember(null);
    setInsertBetweenTarget(null);
    setDefaultUplineId(uplineId || topTreeRootMember?.id || scopedMembers[0]?.id || '');
    setDefaultBranch(branch);
    setMemberModalOpen(true);
  };

  const openEditMemberModal = (member: Member) => {
    setInsertBetweenTarget(null);
    setEditingMember(member);
    setMemberModalOpen(true);
  };

  const openInsertBetweenModal = (child: Member) => {
    setEditingMember(null);
    setInsertBetweenTarget(child);
    setMemberModalOpen(true);
  };

  const openEditBvEntry = (p: Purchase) => {
    setEditingBvEntry(p);
    setEditBvAmount(String(p.totalBv));
    setEditBvTarget(p.creditTarget ?? 'personal');
    setEditBvStatus(p.status);
    setEditBvNotes(p.notes);
    setEditBvError(null);
  };

  const handleSaveBvEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingBvEntry) return;
    setEditBvError(null);
    const res = await onAdminUpdateBvEntry(editingBvEntry.id, {
      bv: Number(editBvAmount),
      creditTarget: editBvTarget,
      status: editBvStatus,
      notes: editBvNotes,
    });
    if (!res.ok) {
      setEditBvError(res.error || 'Could not update BV entry.');
    } else {
      setEditingBvEntry(null);
    }
  };

  const openQuickBv = (memberId?: string) => {
    setQbMemberId(memberId || topTreeRootMember?.id || scopedMembers[0]?.id || '');
    setQuickBvOpen(true);
  };

  const handleProductFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setProdError(null);
    const res = await onSaveProduct({
      id: editingProduct?.id,
      sku: prodSku,
      name: prodName,
      category: prodCat,
      price: Number(prodPrice),
      bv: Number(prodBv),
      active: prodActive,
    });
    if (!res.ok) {
      setProdError(res.error || 'Could not save product.');
    } else {
      setEditingProduct(null);
      setProdSku('');
      setProdName('');
      setProdPrice('');
      setProdBv('');
      setProdActive(true);
    }
  };

  const handleRankFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setRankError(null);
    const res = await onSaveRankRule({
      id: editingRank?.id,
      level: Number(rankLevelInput),
      name: rankNameInput,
      minBv: Number(rankMinBvInput),
      rewardNote: rankNoteInput,
    });
    if (!res.ok) {
      setRankError(res.error || 'Could not save rank rule.');
    } else {
      setEditingRank(null);
      setRankLevelInput('');
      setRankNameInput('');
      setRankMinBvInput('');
      setRankNoteInput('');
    }
  };

  const navItems: Array<{ id: AdminTab; label: string; icon: React.ReactNode }> = [
    {
      id: 'overview',
      label: isSuperAdmin ? 'Network BV Overview' : 'Team BV Overview',
      icon: <LayoutDashboard className="w-4 h-4" />,
    },
    { id: 'tree', label: 'Member Tree', icon: <GitBranch className="w-4 h-4" /> },
    { id: 'members', label: 'Members & Search', icon: <Users className="w-4 h-4" /> },
    { id: 'purchases', label: 'BV Ledger', icon: <Receipt className="w-4 h-4" /> },
    ...(isSuperAdmin
      ? [
          { id: 'catalog' as const, label: 'Products & Ranks', icon: <Package className="w-4 h-4" /> },
          { id: 'admins' as const, label: 'Manage Admins', icon: <ShieldCheck className="w-4 h-4" /> },
        ]
      : []),
    { id: 'notices', label: 'Notice Board', icon: <Bell className="w-4 h-4" /> },
  ];

  const activeNavLabel =
    navItems.find((n) => n.id === tab)?.label ??
    (isSuperAdmin ? 'Network BV Overview' : 'Team BV Overview');

  const adminByMemberId = useMemo(() => {
    const map = new Map<string, SubAdmin>();
    for (const sa of subAdmins) {
      if (sa.scopedMemberId) {
        map.set(sa.scopedMemberId, sa);
      }
    }
    return map;
  }, [subAdmins]);

  const resetSubAdminForm = (nextMode: 'new_org' | 'promote' = subAdminFormMode) => {
    setEditingSubAdmin(null);
    setSubAdminFormMode(nextMode);
    setSubAdminUsername('');
    setSubAdminDisplayName('');
    setSubAdminPhone('');
    setSubAdminPlace('');
    setSubAdminPassword(DEFAULT_USER_PASSWORD);
    setSubAdminScopedMemberId('');
    setSubAdminParentId('');
    setSubAdminParentBranch(1);
    setSubAdminTeamName('');
    setSubAdminAppName(settings.appName || 'Heebaws');
    setSubAdminInitPbv('');
    setSubAdminInitB1('');
    setSubAdminInitB2('');
    setSubAdminMsg(null);
  };

  const openPromoteMemberToAdmin = (member: Member) => {
    setEditingSubAdmin(null);
    setSubAdminFormMode('promote');
    setSubAdminScopedMemberId(member.id);
    setSubAdminUsername(member.memberCode);
    setSubAdminDisplayName(member.name);
    setSubAdminPassword(DEFAULT_USER_PASSWORD);
    setSubAdminAppName(member.teamName || settings.appName || 'Heebaws');
    setSubAdminMsg(null);
    setTab('admins');
  };

  const handleSubAdminFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubAdminMsg(null);
    if (editingSubAdmin) {
      const res = await onUpdateSubAdmin(editingSubAdmin.id, {
        displayName: subAdminDisplayName,
        password: subAdminPassword.trim() ? subAdminPassword : undefined,
        scopedMemberId: subAdminScopedMemberId || null,
        appName: subAdminAppName.trim() || effectiveAppName,
      });
      if (!res.ok) {
        setSubAdminMsg({ ok: false, text: res.error || 'Could not update admin.' });
      } else {
        resetSubAdminForm(subAdminFormMode);
        setSubAdminMsg({ ok: true, text: 'Admin account updated.' });
      }
      return;
    }

    if (subAdminFormMode === 'new_org') {
      const res = await onCreateAdminOrganization({
        memberCode: subAdminUsername,
        name: subAdminDisplayName,
        mobile: subAdminPhone,
        place: subAdminPlace,
        teamName: subAdminTeamName || `${subAdminDisplayName} Org`,
        appName: subAdminAppName.trim() || subAdminTeamName.trim() || settings.appName || 'Heebaws',
        password: subAdminPassword || DEFAULT_USER_PASSWORD,
        uplineId: subAdminParentId || null,
        uplineBranch: subAdminParentBranch,
        initialPersonalBv: Number(subAdminInitPbv) || 0,
        initialBranch1Bv: Number(subAdminInitB1) || 0,
        initialBranch2Bv: Number(subAdminInitB2) || 0,
      });
      if (!res.ok) {
        setSubAdminMsg({ ok: false, text: res.error || 'Could not create admin organization.' });
      } else {
        const createdCode = subAdminUsername.trim().toUpperCase();
        const createdPass = subAdminPassword || DEFAULT_USER_PASSWORD;
        resetSubAdminForm('new_org');
        setSubAdminMsg({
          ok: true,
          text: `Created admin ${createdCode} with isolated organization (password "${createdPass}").`,
        });
      }
      return;
    }

    if (!subAdminScopedMemberId) {
      setSubAdminMsg({ ok: false, text: 'Select an existing user to promote to Admin.' });
      return;
    }

    const res = await onAddSubAdmin({
      username: subAdminUsername,
      displayName: subAdminDisplayName,
      password: subAdminPassword || DEFAULT_USER_PASSWORD,
      scopedMemberId: subAdminScopedMemberId,
      appName: subAdminAppName.trim() || settings.appName || 'Heebaws',
    });
    if (!res.ok) {
      setSubAdminMsg({ ok: false, text: res.error || 'Could not promote user to admin.' });
    } else {
      resetSubAdminForm('promote');
      setSubAdminMsg({
        ok: true,
        text: `Promoted user to Admin over their own organization (password "${subAdminPassword || DEFAULT_USER_PASSWORD}").`,
      });
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop Sidebar */}
      <aside
        data-app-sidebar="true"
        className="hidden lg:flex lg:sticky lg:top-0 lg:h-screen lg:overflow-y-auto w-64 shrink-0 bg-slate-900 text-slate-100 flex-col justify-between border-r border-slate-800"
      >
        <div>
          <div className="px-6 py-4 border-b border-slate-800 flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center font-display font-bold text-sm">
              {brandInitial}
            </div>
            <div className="min-w-0">
              <p className="font-display font-bold text-base text-white leading-tight truncate">
                {effectiveAppName}
              </p>
              <p className="text-xs text-slate-400">
                {isSuperAdmin ? 'Super Admin Portal' : 'Team Admin Portal'}
              </p>
            </div>
          </div>

          <nav className="p-3 space-y-1" aria-label="Admin navigation">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`w-full px-3.5 py-2 text-sm font-medium rounded-lg flex items-center gap-3 transition-colors whitespace-nowrap ${
                  tab === item.id
                    ? 'bg-emerald-700 text-white'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                {item.icon}
                {item.label}
              </button>
            ))}
          </nav>
        </div>

        <div className="p-3.5 border-t border-slate-800 space-y-1.5">
          <div className="px-2 pb-1">
            <p className="text-xs font-medium text-white truncate">
              {session.displayName}
            </p>
            <p className="text-xs text-slate-400">
              {session.mode === 'cloud'
                ? 'Live Auto-Sync (Firebase)'
                : 'Local Workspace (This Device)'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setSyncModalOpen(true)}
            className="w-full px-3 py-1.5 text-xs font-medium text-emerald-300 hover:text-white hover:bg-slate-800 rounded-lg flex items-center gap-2 transition-colors"
          >
            <Cloud className="w-3.5 h-3.5" />
            Sync &amp; Backup
          </button>
          <button
            type="button"
            onClick={() => {
              setAppNameInput(effectiveAppName);
              setAppNameMsg(null);
              setAppNameModalOpen(true);
            }}
            className="w-full px-3 py-1.5 text-xs font-medium text-slate-300 hover:text-white hover:bg-slate-800 rounded-lg flex items-center gap-2 transition-colors"
          >
            <Tag className="w-3.5 h-3.5" />
            App Name
          </button>
          <button
            type="button"
            onClick={onOpenThemeEditor}
            className="w-full px-3 py-1.5 text-xs font-medium text-slate-300 hover:text-white hover:bg-slate-800 rounded-lg flex items-center gap-2 transition-colors"
          >
            <Palette className="w-3.5 h-3.5" />
            Theme
          </button>
          <button
            type="button"
            onClick={() => {
              const currentSub = session.subAdminId
                ? subAdmins.find((s) => s.id === session.subAdminId)
                : null;
              setNextAdminUsername(
                isSuperAdmin ? authStatus.adminUsername : currentSub?.username || session.displayName
              );
              setCurAdminPass('');
              setNewAdminPass('');
              setAdminPassMsg(null);
              setAdminPassModalOpen(true);
            }}
            className="w-full px-3 py-1.5 text-xs font-medium text-slate-300 hover:text-white hover:bg-slate-800 rounded-lg flex items-center gap-2 transition-colors"
          >
            <KeyRound className="w-3.5 h-3.5" />
            Change Password
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="w-full px-3 py-1.5 text-xs font-medium text-slate-300 hover:text-white hover:bg-slate-800 rounded-lg flex items-center gap-2 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Mobile Drawer Navigation */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-64 bg-slate-900 text-slate-100 h-full p-4 flex flex-col justify-between overflow-y-auto">
            <div>
              <div className="flex items-center justify-between pb-4 border-b border-slate-800">
                <span className="font-display font-bold text-white truncate">
                  {effectiveAppName}
                </span>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Close navigation menu"
                  className="p-1.5 text-slate-400 hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <nav className="mt-4 space-y-1">
                {navItems.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full px-3 py-2.5 text-sm font-medium rounded-lg flex items-center gap-3 ${
                      tab === item.id
                        ? 'bg-emerald-700 text-white'
                        : 'text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    {item.icon}
                    {item.label}
                  </button>
                ))}
              </nav>
            </div>
            <div className="space-y-1 border-t border-slate-800 pt-3">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setSyncModalOpen(true);
                }}
                className="w-full px-3 py-2 text-xs font-medium text-emerald-300 hover:text-white flex items-center gap-2"
              >
                <Cloud className="w-3.5 h-3.5" />
                Sync &amp; Backup
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setAppNameInput(effectiveAppName);
                  setAppNameMsg(null);
                  setAppNameModalOpen(true);
                }}
                className="w-full px-3 py-2 text-xs font-medium text-slate-300 hover:text-white flex items-center gap-2"
              >
                <Tag className="w-3.5 h-3.5" />
                App Name
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onOpenThemeEditor();
                }}
                className="w-full px-3 py-2 text-xs font-medium text-slate-300 hover:text-white flex items-center gap-2"
              >
                <Palette className="w-3.5 h-3.5" />
                Theme
              </button>
              <button
                type="button"
                onClick={() => {
                  const currentSub = session.subAdminId
                    ? subAdmins.find((s) => s.id === session.subAdminId)
                    : null;
                  setMobileMenuOpen(false);
                  setNextAdminUsername(
                    isSuperAdmin ? authStatus.adminUsername : currentSub?.username || session.displayName
                  );
                  setCurAdminPass('');
                  setNewAdminPass('');
                  setAdminPassMsg(null);
                  setAdminPassModalOpen(true);
                }}
                className="w-full px-3 py-2 text-xs font-medium text-slate-300 hover:text-white flex items-center gap-2"
              >
                <KeyRound className="w-3.5 h-3.5" />
                Change Password
              </button>
              <button
                type="button"
                onClick={onLogout}
                className="w-full px-3 py-2 text-xs font-medium text-slate-300 hover:text-white flex items-center gap-2"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign Out
              </button>
            </div>
          </div>
          <button
            type="button"
            aria-label="Dismiss menu backdrop"
            className="flex-1 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
          />
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="bg-white border-b border-slate-200 px-3.5 sm:px-6 py-3.5 flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open menu"
              className="lg:hidden p-2 text-slate-600 hover:text-slate-900 rounded-lg border border-slate-200 shrink-0"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <p className="text-xs text-slate-500 truncate">
                {isSuperAdmin ? 'Super Admin' : 'Admin'} / {activeNavLabel}
              </p>
              <h1 className="text-base font-semibold text-slate-900 truncate">
                {activeNavLabel}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
            {onRefresh && (
              <button
                type="button"
                onClick={() => void onRefresh()}
                disabled={refreshing}
                aria-label="Refresh workspace data"
                className="px-2.5 sm:px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-60 rounded-lg flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">{refreshing ? 'Refreshing' : 'Refresh'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onOpenThemeEditor}
              aria-label="Customize app theme"
              className="hidden sm:inline-flex p-2 text-slate-600 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors"
            >
              <Palette className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() =>
                setUpdateBvMemberId(topTreeRootMember?.id || scopedMembers[0]?.id || null)
              }
              disabled={scopedMembers.length === 0}
              className="hidden sm:inline-flex px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-50 rounded-lg transition-colors items-center gap-1.5 whitespace-nowrap"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-emerald-700" />
              <span>Update BV</span>
            </button>
            <button
              type="button"
              onClick={() => openQuickBv()}
              className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap"
            >
              <PlusCircle className="w-3.5 h-3.5 text-emerald-700" />
              <span>Add BV</span>
            </button>
            <button
              type="button"
              onClick={() => openAddMemberModal()}
              className="px-3 sm:px-3.5 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span className="sm:hidden">Member</span>
              <span className="hidden sm:inline">Add Member</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 pb-20 lg:pb-6 max-w-7xl w-full mx-auto space-y-6">
          {session.mode !== 'cloud' && (
            <div
              role="alert"
              className="bg-amber-50 border border-amber-300 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-950"
            >
              <div className="flex items-center gap-2">
                <Cloud className="w-4 h-4 text-amber-700 shrink-0" />
                <span>
                  <strong>Offline (This Device Only):</strong> Changes added here will <strong>not</strong> appear on other phones until you connect Firebase Cloud with Google.
                </span>
              </div>
              {isSuperAdmin && (
                <button
                  type="button"
                  onClick={() => void onConnectCloud()}
                  className="px-3.5 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg whitespace-nowrap"
                >
                  Connect Google Sync
                </button>
              )}
            </div>
          )}

          {autoSyncNote && (
            <div
              role="status"
              className="bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-3 flex items-center justify-between gap-3 text-xs text-emerald-900"
            >
              <div className="flex items-center gap-2">
                <Cloud className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>{autoSyncNote}</span>
              </div>
              {onDismissAutoSyncNote && (
                <button
                  type="button"
                  onClick={onDismissAutoSyncNote}
                  aria-label="Dismiss auto-sync message"
                  className="p-1 text-emerald-700 hover:bg-emerald-100 rounded"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}

          {isSuperAdmin && legacyDemoCount > 0 && onRemoveLegacyDemo && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-amber-900">
                Found <strong>{legacyDemoCount} old demo record(s)</strong> (from earlier testing). Remove only those old demo records without touching UMER OP, SADAKKATHULLA, or any real members.
              </div>
              <button
                type="button"
                onClick={() => void onRemoveLegacyDemo()}
                className="px-3.5 py-1.5 text-xs font-semibold text-amber-900 bg-white border border-amber-300 hover:bg-amber-100 rounded-lg whitespace-nowrap"
              >
                Remove Old Demo Records
              </button>
            </div>
          )}

          {isSuperAdmin && session.mode === 'cloud' && cloudEmpty && (
            <div className="bg-white border border-emerald-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Cloud Database Ready
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  Your Firestore workspace is currently empty. Initialize it with UMER OP, SADAKKATHULLA, official rank rules, and catalog — or import your existing backup JSON via Sync &amp; Backup. No demo accounts are added.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSyncModalOpen(true)}
                  className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg"
                >
                  Import Backup (.json)
                </button>
                <button
                  type="button"
                  onClick={onSeedCloud}
                  disabled={loadingCloud}
                  className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg"
                >
                  {loadingCloud ? 'Initializing...' : 'Initialize Real Accounts'}
                </button>
              </div>
            </div>
          )}

          {isSuperAdmin && session.mode === 'cloud' && !cloudEmpty && unsyncedLocalCount > 0 && (
            <div className="bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 text-xs text-emerald-900">
                <Cloud className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>
                  This device has <strong>{unsyncedLocalCount} local member(s)</strong> not yet in Firebase Cloud. Merge them safely without overwriting newer records.
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSyncModalOpen(true)}
                className="px-3.5 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg whitespace-nowrap"
              >
                Review &amp; Merge to Cloud
              </button>
            </div>
          )}

          {/* OVERVIEW TAB (Super Admin: Network BV Overview | Delegated Admin: Team BV Overview) */}
          {tab === 'overview' && isSuperAdmin && (
            <div className="space-y-6">
              {/* 4-column KPI strip (BV & Organization Data) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs text-slate-500">Admin Organizations</p>
                    <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
                  </div>
                  <p className="mt-1.5 text-2xl font-mono font-bold text-slate-900 tabular-nums">
                    {subAdmins.length}
                  </p>
                  <p className="mt-1 text-xs text-slate-500 tabular-nums">
                    {topRootsCount} top root(s) · {members.length} member(s)
                  </p>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs text-slate-500">Total Network BV</p>
                    <Receipt className="w-4 h-4 text-emerald-700 shrink-0" />
                  </div>
                  <p className="mt-1.5 text-2xl font-mono font-bold text-slate-900 tabular-nums">
                    {totalConfirmedBv.toLocaleString()} BV
                  </p>
                  <p className="mt-1 text-xs text-slate-500 tabular-nums">
                    {scopedPurchases.filter((p) => p.status === 'confirmed').length} ledger entry(ies)
                  </p>
                </div>

                <div className="bg-white border border-emerald-200 rounded-xl p-5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs text-emerald-800">
                      Matched Branch BV
                    </p>
                    <TrendingUp className="w-4 h-4 text-emerald-700 shrink-0" />
                  </div>
                  <p className="mt-1.5 text-2xl font-mono font-bold text-emerald-800 tabular-nums">
                    {totalMatchedBv.toLocaleString()} BV
                  </p>
                  <p className="mt-1 text-xs text-emerald-700 tabular-nums truncate">
                    {membersWithMatchedBv.length} member(s) with matched BV
                  </p>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs text-slate-500">Products &amp; Ranks</p>
                    <Package className="w-4 h-4 text-indigo-700 shrink-0" />
                  </div>
                  <p className="mt-1.5 text-2xl font-mono font-bold text-slate-900 tabular-nums">
                    {rankRules.length} Ranks
                  </p>
                  <p className="mt-1 text-xs text-slate-500 tabular-nums">
                    {products.length} catalog item(s) configured
                  </p>
                </div>
              </div>

              {/* 1-Click Quick Actions Strip */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <button
                  type="button"
                  onClick={() => setTab('admins')}
                  className="p-3 sm:p-3.5 bg-white border border-slate-200 hover:border-emerald-300 hover:bg-emerald-50/40 rounded-xl text-left flex items-center gap-2.5 sm:gap-3 transition-colors"
                >
                  <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                    <ShieldCheck className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 truncate">Manage Admins</p>
                    <p className="text-[11px] text-slate-500 truncate">Add or manage admin orgs</p>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => openAddMemberModal()}
                  className="p-3 sm:p-3.5 bg-white border border-slate-200 hover:border-emerald-300 hover:bg-emerald-50/40 rounded-xl text-left flex items-center gap-2.5 sm:gap-3 transition-colors"
                >
                  <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                    <UserPlus className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 truncate">Add Member</p>
                    <p className="text-[11px] text-slate-500 truncate">Place on B1 or B2</p>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => openQuickBv()}
                  className="p-3 sm:p-3.5 bg-white border border-slate-200 hover:border-emerald-300 hover:bg-emerald-50/40 rounded-xl text-left flex items-center gap-2.5 sm:gap-3 transition-colors"
                >
                  <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                    <PlusCircle className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 truncate">Add BV</p>
                    <p className="text-[11px] text-slate-500 truncate">Credit B1, Main ID, or B2</p>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setTab('tree')}
                  className="p-3 sm:p-3.5 bg-white border border-slate-200 hover:border-emerald-300 hover:bg-emerald-50/40 rounded-xl text-left flex items-center gap-2.5 sm:gap-3 transition-colors"
                >
                  <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
                    <GitBranch className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 truncate">Member Tree</p>
                    <p className="text-[11px] text-slate-500 truncate">{scopedMembers.length} member(s)</p>
                  </div>
                </button>
              </div>

              {/* Member BV Summary (Data & BV display only) */}
              <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
                <div className="flex flex-wrap items-end justify-between gap-4 pb-4 border-b border-slate-200">
                  <div>
                    <h2 className="text-base font-semibold text-slate-900">
                      Member BV Summary
                    </h2>
                    <p className="text-sm text-slate-600 mt-0.5">
                      Live Personal BV, Branch 1 BV, Branch 2 BV, and Matched BV (smaller of Branch 1 and Branch 2) across all members.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setTab('purchases')}
                    className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Receipt className="w-3.5 h-3.5" />
                    Open BV Ledger
                  </button>
                </div>

                {memberBvSummaries.length === 0 ? (
                  <p className="text-sm text-slate-500 py-4">
                    No members added yet. Add a member or admin organization to begin tracking BV data.
                  </p>
                ) : (
                  <div className="overflow-x-auto border border-slate-200 rounded-lg">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                        <tr>
                          <th className="py-2.5 px-3 font-medium">Member</th>
                          <th className="py-2.5 px-3 font-medium text-right">Personal BV</th>
                          <th className="py-2.5 px-3 font-medium text-right">Branch 1 BV</th>
                          <th className="py-2.5 px-3 font-medium text-right">Branch 2 BV</th>
                          <th className="py-2.5 px-3 font-medium text-right">Matched BV</th>
                          <th className="py-2.5 px-3 font-medium">Rank</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {memberBvSummaries.map(({ member, volume }) => (
                          <tr key={member.id} className="hover:bg-slate-50">
                            <td className="py-2.5 px-3">
                              <button
                                type="button"
                                onClick={() => setProfileMemberId(member.id)}
                                className="font-semibold text-emerald-700 hover:underline text-left"
                              >
                                {member.memberCode} · {member.name}
                              </button>
                              {member.place && (
                                <div className="text-[11px] text-slate-500">{member.place}</div>
                              )}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                              {member.personalBv.toLocaleString()} BV
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                              <div className="text-slate-900">{member.branch1TotalBv.toLocaleString()} BV</div>
                              <div className="text-[11px] text-slate-500">
                                Active: {member.branch1ActiveBv.toLocaleString()}
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                              <div className="text-slate-900">{member.branch2TotalBv.toLocaleString()} BV</div>
                              <div className="text-[11px] text-slate-500">
                                Active: {member.branch2ActiveBv.toLocaleString()}
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-emerald-800">
                              <div>{volume.matchedBv.toLocaleString()} BV</div>
                              <div className="text-[11px] font-normal text-slate-500">
                                Diff: {volume.differenceBv.toLocaleString()}
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-slate-700">
                              {member.rankName}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </div>
          )}

          {tab === 'overview' && !isSuperAdmin && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs text-slate-500">
                      {session.scopedMemberId ? 'User & Team Admin' : 'Top Admin ID'}
                    </p>
                    <Users className="w-4 h-4 text-emerald-700 shrink-0" />
                  </div>
                  <p className="mt-1.5 text-xl font-bold text-slate-900 truncate">
                    {rootMember ? rootMember.name : 'Full Network'}
                  </p>
                  <p className="mt-1 text-xs text-slate-500 tabular-nums">
                    {rootMember ? `${rootMember.memberCode} · ` : ''}
                    {scopedMembers.length} member(s)
                    {rootMember?.personalBv ? ` · PBV ${rootMember.personalBv.toLocaleString()}` : ''}
                  </p>
                  {rootMember && (
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <span className="text-slate-500 truncate">
                        {rootMember.uplineId && memberMap.get(rootMember.uplineId)
                          ? `Under ${memberMap.get(rootMember.uplineId)!.name} (Branch ${rootMember.uplineBranch})`
                          : rootMember.rankName}
                      </span>
                      <button
                        type="button"
                        onClick={() => setProfileMemberId(rootMember.id)}
                        className="font-semibold text-emerald-700 hover:underline shrink-0"
                      >
                        My Profile
                      </button>
                    </div>
                  )}
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs text-slate-500">Branch 1 Total BV</p>
                    <ArrowDownLeft className="w-4 h-4 text-emerald-700 shrink-0" />
                  </div>
                  <p className="mt-1.5 text-2xl font-mono font-bold text-slate-900 tabular-nums">
                    {(rootMember?.branch1TotalBv ?? 0).toLocaleString()} BV
                  </p>
                  <p className="mt-1 text-xs text-slate-500 tabular-nums">
                    Active: {(rootMember?.branch1ActiveBv ?? 0).toLocaleString()} BV
                  </p>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs text-slate-500">Branch 2 Total BV</p>
                    <ArrowDownRight className="w-4 h-4 text-indigo-700 shrink-0" />
                  </div>
                  <p className="mt-1.5 text-2xl font-mono font-bold text-slate-900 tabular-nums">
                    {(rootMember?.branch2TotalBv ?? 0).toLocaleString()} BV
                  </p>
                  <p className="mt-1 text-xs text-slate-500 tabular-nums">
                    Active: {(rootMember?.branch2ActiveBv ?? 0).toLocaleString()} BV
                  </p>
                </div>

                <div className="bg-white border border-emerald-200 rounded-xl p-5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs text-emerald-800">Active Logged BV</p>
                    <Receipt className="w-4 h-4 text-emerald-700 shrink-0" />
                  </div>
                  <p className="mt-1.5 text-2xl font-mono font-bold text-emerald-800 tabular-nums">
                    {totalConfirmedBv.toLocaleString()} BV
                  </p>
                  <p className="mt-1 text-xs text-emerald-700 tabular-nums">
                    {scopedPurchases.filter((p) => p.status === 'confirmed').length} auto-confirmed entries (no approval needed)
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <button
                  type="button"
                  onClick={() => openQuickBv()}
                  className="p-3 sm:p-3.5 bg-white border border-slate-200 hover:border-emerald-300 hover:bg-emerald-50/40 rounded-xl text-left flex items-center gap-2.5 sm:gap-3 transition-colors"
                >
                  <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                    <PlusCircle className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 truncate">Add BV</p>
                    <p className="text-[11px] text-slate-500 truncate">Credit B1, Main ID, or B2</p>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => openAddMemberModal()}
                  className="p-3 sm:p-3.5 bg-white border border-slate-200 hover:border-emerald-300 hover:bg-emerald-50/40 rounded-xl text-left flex items-center gap-2.5 sm:gap-3 transition-colors"
                >
                  <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                    <UserPlus className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 truncate">Add Member</p>
                    <p className="text-[11px] text-slate-500 truncate">Place on B1 or B2</p>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setTab('tree')}
                  className="p-3 sm:p-3.5 bg-white border border-slate-200 hover:border-emerald-300 hover:bg-emerald-50/40 rounded-xl text-left flex items-center gap-2.5 sm:gap-3 transition-colors"
                >
                  <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
                    <GitBranch className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 truncate">Member Tree</p>
                    <p className="text-[11px] text-slate-500 truncate">{scopedMembers.length} members</p>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setTab('purchases')}
                  className="p-3 sm:p-3.5 bg-white border border-slate-200 hover:border-emerald-300 hover:bg-emerald-50/40 rounded-xl text-left flex items-center gap-2.5 sm:gap-3 transition-colors"
                >
                  <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
                    <Receipt className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 truncate">BV Ledger</p>
                    <p className="text-[11px] text-slate-500 truncate">{scopedPurchases.length} entries to review</p>
                  </div>
                </button>
              </div>
            </div>
          )}

          {/* MEMBER TREE TAB */}
          {tab === 'tree' && (
            <BinaryTreeView
              allMembers={scopedMembers}
              initialRootId={topTreeRootMember?.id || scopedMembers[0]?.id || ''}
              onSelectProfile={(m) => setProfileMemberId(m.id)}
              onAddUnderMember={(uplineId, branch) => openAddMemberModal(uplineId, branch)}
              onAddBvForMember={(m) => openQuickBv(m.id)}
              onUpdateBvForMember={(m) => setUpdateBvMemberId(m.id)}
              onInsertBetween={(child) => openInsertBetweenModal(child)}
            />
          )}

          {/* MEMBERS & SEARCH TAB */}
          {tab === 'members' && (
            <div className="space-y-5">
              {/* Unified Search & Filters Toolbar */}
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="relative flex-1 min-w-[260px]">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <label htmlFor="admin-member-search" className="sr-only">
                      Search members by name, ID, mobile, team, or rank
                    </label>
                    <input
                      id="admin-member-search"
                      type="text"
                      value={searchQuery}
                      onChange={(e) => {
                        setSearchQuery(e.target.value);
                        setPage(1);
                      }}
                      placeholder="Search by Name, Member ID, Mobile, Place, Team Name, or Rank..."
                      className="w-full pl-10 pr-4 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-700"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                      <button
                        type="button"
                        onClick={() => setMemberViewMode('table')}
                        className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                          memberViewMode === 'table'
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Directory Table
                      </button>
                      <button
                        type="button"
                        onClick={() => setMemberViewMode('tree')}
                        className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors flex items-center gap-1 whitespace-nowrap ${
                          memberViewMode === 'tree'
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        <GitBranch className="w-3.5 h-3.5" />
                        Binary Tree
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        const rankLabel =
                          rankFilter === 'all'
                            ? 'All Ranks'
                            : `Rank ${rankFilter}${rankFilterMode === 'minimum' ? '+' : ' exact'}`;
                        const summary = `${searchQuery ? `Query "${searchQuery}" · ` : ''}${rankLabel}`;
                        exportMembersDirectoryPdf(
                          fullFilteredMembersForPdf,
                          summary,
                          settings,
                          false,
                          effectiveAppName
                        );
                      }}
                      className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <FileDown className="w-3.5 h-3.5" />
                      Export Filtered PDF
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 pt-2 border-t border-slate-100">
                  <div>
                    <label
                      htmlFor="rank-filter-select"
                      className="block text-xs text-slate-500 mb-1"
                    >
                      Rank Filter
                    </label>
                    <select
                      id="rank-filter-select"
                      value={rankFilter}
                      onChange={(e) => {
                        const val = e.target.value;
                        setRankFilter(val === 'all' ? 'all' : Number(val));
                        setPage(1);
                      }}
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="all">All Ranks</option>
                      {rankRules.map((r) => (
                        <option key={r.id} value={r.level}>
                          Rank {r.level} — {r.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="rank-mode-select"
                      className="block text-xs text-slate-500 mb-1"
                    >
                      Rank Match Mode
                    </label>
                    <select
                      id="rank-mode-select"
                      value={rankFilterMode}
                      onChange={(e) => {
                        setRankFilterMode(e.target.value as 'minimum' | 'exact');
                        setPage(1);
                      }}
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="minimum">Reached Rank &amp; Above</option>
                      <option value="exact">Exact Rank Only</option>
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="branch-filter-select"
                      className="block text-xs text-slate-500 mb-1"
                    >
                      Upline Branch
                    </label>
                    <select
                      id="branch-filter-select"
                      value={branchFilter}
                      onChange={(e) => {
                        setBranchFilter(e.target.value as 'all' | '1' | '2');
                        setPage(1);
                      }}
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="all">All Branches</option>
                      <option value="1">Branch 1 Only</option>
                      <option value="2">Branch 2 Only</option>
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="sort-field-select"
                      className="block text-xs text-slate-500 mb-1"
                    >
                      Sort By
                    </label>
                    <select
                      id="sort-field-select"
                      value={sortField}
                      onChange={(e) => setSortField(e.target.value as MemberSortField)}
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="memberCode">Member ID</option>
                      <option value="name">Name</option>
                      <option value="rankLevel">Rank Level</option>
                      <option value="branch1TotalBv">Branch 1 BV</option>
                      <option value="branch2TotalBv">Branch 2 BV</option>
                      <option value="personalBv">Personal BV</option>
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="sort-dir-select"
                      className="block text-xs text-slate-500 mb-1"
                    >
                      Order &amp; Page Size
                    </label>
                    <div className="flex gap-2">
                      <select
                        id="sort-dir-select"
                        value={sortDir}
                        onChange={(e) => setSortDir(e.target.value as 'asc' | 'desc')}
                        className="flex-1 px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                      >
                        <option value="asc">Asc</option>
                        <option value="desc">Desc</option>
                      </select>
                      <select
                        aria-label="Rows per page"
                        value={pageSize}
                        onChange={(e) => {
                          setPageSize(Number(e.target.value));
                          setPage(1);
                        }}
                        className="w-20 px-2 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                      >
                        <option value={20}>20</option>
                        <option value={50}>50</option>
                        <option value={100}>100</option>
                      </select>
                    </div>
                  </div>
                </div>
              </div>

              {memberViewMode === 'tree' ? (
                <BinaryTreeView
                  allMembers={scopedMembers}
                  initialRootId={topTreeRootMember?.id || scopedMembers[0]?.id || ''}
                  onSelectProfile={(m) => setProfileMemberId(m.id)}
                  onAddUnderMember={(uplineId, branch) =>
                    openAddMemberModal(uplineId, branch)
                  }
                  onAddBvForMember={(m) => openQuickBv(m.id)}
                  onUpdateBvForMember={(m) => setUpdateBvMemberId(m.id)}
                  onInsertBetween={(child) => openInsertBetweenModal(child)}
                />
              ) : (
                <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                  <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between text-xs text-slate-600">
                    <span>
                      Showing{' '}
                      <strong className="text-slate-900 tabular-nums">
                        {filteredDirectory.items.length}
                      </strong>{' '}
                      of{' '}
                      <strong className="text-slate-900 tabular-nums">
                        {filteredDirectory.totalMatched}
                      </strong>{' '}
                      matching members
                    </span>
                    <span className="tabular-nums">
                      Page {filteredDirectory.safePage} of {filteredDirectory.totalPages}
                    </span>
                  </div>

                  {filteredDirectory.items.length === 0 ? (
                    <div className="p-10 text-center text-sm text-slate-500">
                      No members match your search or rank filter.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                          <tr>
                            <th className="py-3 px-4 font-medium">ID</th>
                            <th className="py-3 px-4 font-medium">Name &amp; Mobile</th>
                            <th className="py-3 px-4 font-medium">Team</th>
                            <th className="py-3 px-4 font-medium">Upline / Branch</th>
                            <th className="py-3 px-4 font-medium">Rank</th>
                            <th className="py-3 px-4 font-medium text-right">B1 BV</th>
                            <th className="py-3 px-4 font-medium text-right">B2 BV</th>
                            <th className="py-3 px-4 font-medium text-right">Personal BV</th>
                            <th className="py-3 px-4 font-medium text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200">
                          {filteredDirectory.items.map((m) => {
                            const upline = m.uplineId ? memberMap.get(m.uplineId) : null;
                            return (
                              <tr key={m.id} className="hover:bg-slate-50">
                                <td className="py-3 px-4 font-mono font-semibold text-emerald-700 whitespace-nowrap">
                                  {m.memberCode}
                                </td>
                                <td className="py-3 px-4">
                                  <button
                                    type="button"
                                    onClick={() => setProfileMemberId(m.id)}
                                    className="font-semibold text-slate-900 hover:text-emerald-700 hover:underline text-left"
                                  >
                                    {m.name}
                                  </button>
                                  <div className="text-slate-500 font-mono tabular-nums">
                                    {m.mobile}
                                    {m.place ? ` · ${m.place}` : ''}
                                  </div>
                                </td>
                                <td className="py-3 px-4 text-slate-700">
                                  <div>{m.teamName}</div>
                                  {m.place && (
                                    <div className="text-[11px] text-slate-500">{m.place}</div>
                                  )}
                                </td>
                                <td className="py-3 px-4 text-slate-600">
                                  {upline ? (
                                    <span>
                                      {upline.memberCode} · B{m.uplineBranch}
                                    </span>
                                  ) : (
                                    <span>Root</span>
                                  )}
                                </td>
                                <td className="py-3 px-4 text-slate-800 font-medium">
                                  {m.rankName}
                                </td>
                                <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900">
                                  {m.branch1TotalBv.toLocaleString()}
                                </td>
                                <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900">
                                  {m.branch2TotalBv.toLocaleString()}
                                </td>
                                <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                                  {m.personalBv.toLocaleString()}
                                </td>
                                <td className="py-3 px-4 text-right whitespace-nowrap">
                                  <div className="inline-flex items-center gap-2">
                                    <button
                                      type="button"
                                      onClick={() => openQuickBv(m.id)}
                                      aria-label={`Add BV for ${m.name}`}
                                      className="px-2 py-1 text-xs font-medium text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded inline-flex items-center gap-1"
                                    >
                                      <PlusCircle className="w-3 h-3" />
                                      Add BV
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setUpdateBvMemberId(m.id)}
                                      aria-label={`Update BV for ${m.name}`}
                                      className="px-2 py-1 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded inline-flex items-center gap-1"
                                    >
                                      <SlidersHorizontal className="w-3 h-3" />
                                      Update BV
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setProfileMemberId(m.id)}
                                      className="text-emerald-700 hover:underline font-medium"
                                    >
                                      Profile
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => openEditMemberModal(m)}
                                      className="text-slate-600 hover:text-slate-900 font-medium"
                                    >
                                      Edit
                                    </button>
                                    {isSuperAdmin &&
                                      (adminByMemberId.has(m.id) ? (
                                        <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded">
                                          Admin
                                        </span>
                                      ) : (
                                        <button
                                          type="button"
                                          onClick={() => openPromoteMemberToAdmin(m)}
                                          aria-label={`Make ${m.name} Admin`}
                                          className="text-indigo-700 hover:text-indigo-900 hover:underline font-medium inline-flex items-center gap-1"
                                        >
                                          <ShieldCheck className="w-3 h-3" />
                                          Make Admin
                                        </button>
                                      ))}
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {filteredDirectory.totalPages > 1 && (
                    <div className="px-5 py-3 border-t border-slate-200 flex items-center justify-between">
                      <button
                        type="button"
                        disabled={filteredDirectory.safePage <= 1}
                        onClick={() => setPage((p) => Math.max(1, p - 1))}
                        className="px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-lg disabled:opacity-40 hover:bg-slate-50"
                      >
                        Previous
                      </button>
                      <button
                        type="button"
                        disabled={filteredDirectory.safePage >= filteredDirectory.totalPages}
                        onClick={() =>
                          setPage((p) => Math.min(filteredDirectory.totalPages, p + 1))
                        }
                        className="px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-lg disabled:opacity-40 hover:bg-slate-50"
                      >
                        Next
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* BV LEDGER TAB */}
          {tab === 'purchases' && (
            <div className="space-y-5">
              <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[260px]">
                  {!isSuperAdmin && rootMember && (
                    <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                      {([
                        { id: 'all', label: 'All Entries' },
                        { id: 'mainid', label: 'Main ID (Self)' },
                        { id: 'team', label: 'Team BV' },
                      ] as const).map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setPurchaseScopeFilter(item.id)}
                          className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 ${
                            purchaseScopeFilter === item.id
                              ? 'bg-white text-slate-900 shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>
                  )}
                  <div className="relative flex-1 min-w-[200px]">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      aria-label="Search BV ledger"
                      value={purchaseSearch}
                      onChange={(e) => setPurchaseSearch(e.target.value)}
                      placeholder="Filter by member, ID, branch, or note..."
                      className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <select
                    aria-label="Filter by branch target"
                    value={purchaseTargetFilter}
                    onChange={(e) =>
                      setPurchaseTargetFilter(e.target.value as 'all' | BvCreditTarget)
                    }
                    className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="all">All Targets</option>
                    <option value="branch1">Branch 1</option>
                    <option value="personal">Main ID (Personal)</option>
                    <option value="branch2">Branch 2</option>
                  </select>
                  <select
                    aria-label="Filter by status"
                    value={purchaseStatusFilter}
                    onChange={(e) =>
                      setPurchaseStatusFilter(e.target.value as 'all' | 'confirmed' | 'rejected')
                    }
                    className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="all">All Statuses</option>
                    <option value="confirmed">Confirmed</option>
                    <option value="rejected">Rejected</option>
                  </select>
                  <select
                    aria-label="Filter by period"
                    value={purchasePeriodFilter}
                    onChange={(e) =>
                      setPurchasePeriodFilter(e.target.value as 'all' | 'this_month')
                    }
                    className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="all">All Time</option>
                    <option value="this_month">This Month BV</option>
                  </select>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    exportPurchasesReportPdf(
                      filteredPurchases,
                      purchasePeriodFilter === 'this_month' ? 'This Month BV' : 'All BV Entries',
                      settings,
                      effectiveAppName
                    )
                  }
                  className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg flex items-center gap-1.5 whitespace-nowrap"
                >
                  <FileDown className="w-3.5 h-3.5" />
                  Export BV PDF
                </button>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                {filteredPurchases.length === 0 ? (
                  <p className="p-10 text-center text-sm text-slate-500">
                    No BV entries match your filters.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                        <tr>
                          <th className="py-3 px-4 font-medium">Date</th>
                          <th className="py-3 px-4 font-medium">Member</th>
                          <th className="py-3 px-4 font-medium">Credited To</th>
                          <th className="py-3 px-4 font-medium text-right">BV</th>
                          <th className="py-3 px-4 font-medium">Note</th>
                          <th className="py-3 px-4 font-medium">Status</th>
                          <th className="py-3 px-4 font-medium text-right">Manage</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {filteredPurchases.map((p) => (
                          <tr key={p.id} className="hover:bg-slate-50">
                            <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                              {new Date(p.createdAt).toLocaleDateString()}
                            </td>
                            <td className="py-3 px-4">
                              <span className="font-mono font-semibold text-emerald-700">
                                {p.memberCode}
                              </span>{' '}
                              <span className="font-medium text-slate-900">
                                {p.memberName}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-slate-800 font-medium">
                              {getBvTargetLabel(p.creditTarget)}
                            </td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-emerald-700">
                              +{p.totalBv.toLocaleString()} BV
                            </td>
                            <td className="py-3 px-4 text-slate-600">{p.notes || '—'}</td>
                            <td className="py-3 px-4">
                              <span
                                className={
                                  p.status === 'confirmed'
                                    ? 'text-emerald-700 font-medium'
                                    : 'text-red-600 font-medium'
                                }
                              >
                                {p.status === 'confirmed' ? 'Confirmed' : 'Rejected'}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-right">
                              <button
                                type="button"
                                onClick={() => openEditBvEntry(p)}
                                className="text-emerald-700 hover:underline font-medium"
                              >
                                Edit / Reject
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* PRODUCTS & RANKS TAB (Super Admin Only) */}
          {tab === 'catalog' && isSuperAdmin && (
            <div className="grid lg:grid-cols-12 gap-6">
              {/* Products Management */}
              <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    Products &amp; Catalog Reference
                  </h2>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Super Admin catalog items and BV reference values. Operational entries across the workspace log BV directly.
                  </p>
                </div>

                <form
                  onSubmit={handleProductFormSubmit}
                  className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-3"
                >
                  <p className="text-xs font-semibold text-slate-800">
                    {editingProduct ? `Edit Product: ${editingProduct.name}` : 'Add New Product'}
                  </p>
                  {prodError && (
                    <p className="text-xs text-red-600">{prodError}</p>
                  )}
                  <div className="grid sm:grid-cols-3 gap-3">
                    <input
                      type="text"
                      aria-label="Product SKU"
                      placeholder="SKU (e.g. HB-W105)"
                      value={prodSku}
                      onChange={(e) => setProdSku(e.target.value)}
                      className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white font-mono"
                      required
                    />
                    <input
                      type="text"
                      aria-label="Product name"
                      placeholder="Product Name"
                      value={prodName}
                      onChange={(e) => setProdName(e.target.value)}
                      className="sm:col-span-2 px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                      required
                    />
                  </div>
                  <div className="grid sm:grid-cols-3 gap-3">
                    <input
                      type="text"
                      aria-label="Product category"
                      placeholder="Category"
                      value={prodCat}
                      onChange={(e) => setProdCat(e.target.value)}
                      className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                      required
                    />
                    <input
                      type="number"
                      aria-label="Product price"
                      placeholder="Price"
                      min={0}
                      value={prodPrice}
                      onChange={(e) => setProdPrice(e.target.value)}
                      className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white font-mono"
                      required
                    />
                    <input
                      type="number"
                      aria-label="Product BV"
                      placeholder="BV Value"
                      min={0}
                      value={prodBv}
                      onChange={(e) => setProdBv(e.target.value)}
                      className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white font-mono"
                      required
                    />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <label className="flex items-center gap-2 text-xs text-slate-700">
                      <input
                        type="checkbox"
                        checked={prodActive}
                        onChange={(e) => setProdActive(e.target.checked)}
                      />
                      Active in Member Purchase Form
                    </label>
                    <div className="flex items-center gap-2">
                      {editingProduct && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingProduct(null);
                            setProdSku('');
                            setProdName('');
                            setProdPrice('');
                            setProdBv('');
                          }}
                          className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                        >
                          Cancel
                        </button>
                      )}
                      <button
                        type="submit"
                        className="px-4 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg"
                      >
                        {editingProduct ? 'Save Product' : 'Add Product'}
                      </button>
                    </div>
                  </div>
                </form>

                <div className="overflow-x-auto border border-slate-200 rounded-lg">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                      <tr>
                        <th className="py-2.5 px-3 font-medium">SKU</th>
                        <th className="py-2.5 px-3 font-medium">Product</th>
                        <th className="py-2.5 px-3 font-medium text-right">Price</th>
                        <th className="py-2.5 px-3 font-medium text-right">BV</th>
                        <th className="py-2.5 px-3 font-medium text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {products.map((p) => (
                        <tr key={p.id} className="hover:bg-slate-50">
                          <td className="py-2.5 px-3 font-mono text-slate-700">{p.sku}</td>
                          <td className="py-2.5 px-3">
                            <div className="flex items-center gap-2.5">
                              <div className="w-7 h-7 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
                                {getProductCategoryIcon(p.category, 'w-3.5 h-3.5')}
                              </div>
                              <div>
                                <span className="font-medium text-slate-900">{p.name}</span>
                                <div className="text-slate-500">
                                  {p.category} · {p.active ? 'Active' : 'Hidden'}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                            {settings.currencySymbol}
                            {p.price.toLocaleString()}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-emerald-700">
                            {p.bv.toLocaleString()} BV
                          </td>
                          <td className="py-2.5 px-3 text-right whitespace-nowrap">
                            <button
                              type="button"
                              aria-label={`Edit product ${p.name}`}
                              onClick={() => {
                                setEditingProduct(p);
                                setProdSku(p.sku);
                                setProdName(p.name);
                                setProdCat(p.category);
                                setProdPrice(String(p.price));
                                setProdBv(String(p.bv));
                                setProdActive(p.active);
                              }}
                              className="p-1.5 text-slate-500 hover:text-slate-900"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              aria-label={`Delete product ${p.name}`}
                              onClick={() => onDeleteProduct(p.id)}
                              className="p-1.5 text-slate-500 hover:text-red-600"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              {/* Rank Rules Configuration */}
              <section className="lg:col-span-5 space-y-6">
                <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                  <div className="flex items-center gap-2">
                    <Award className="w-4 h-4 text-emerald-700" />
                    <h2 className="text-base font-semibold text-slate-900">
                      Rank Rules &amp; Calculation Type
                    </h2>
                  </div>

                  <div className="pb-4 border-b border-slate-200">
                    <label
                      htmlFor="rank-basis-select"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      Rank Calculation Type
                    </label>
                    <select
                      id="rank-basis-select"
                      value={settings.rankBasis}
                      onChange={(e) =>
                        onUpdateSettings({ rankBasis: e.target.value as RankBasis })
                      }
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="weaker_branch">Matching GBV (Weaker Branch Total BV)</option>
                      <option value="total_network">Total Network BV (B1 + B2 + Personal)</option>
                      <option value="personal_plus_team">Personal + Weaker Branch BV</option>
                    </select>
                  </div>

                  <form
                    onSubmit={handleRankFormSubmit}
                    className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-3"
                  >
                    <p className="text-xs font-semibold text-slate-800">
                      {editingRank ? `Edit Rank Level ${editingRank.level}` : 'Add Rank Rule'}
                    </p>
                    {rankError && <p className="text-xs text-red-600">{rankError}</p>}
                    <div className="grid grid-cols-3 gap-2">
                      <input
                        type="number"
                        aria-label="Rank level"
                        placeholder="Level"
                        min={1}
                        value={rankLevelInput}
                        onChange={(e) => setRankLevelInput(e.target.value)}
                        className="px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white font-mono"
                        required
                      />
                      <input
                        type="text"
                        aria-label="Rank title"
                        placeholder="Rank Title"
                        value={rankNameInput}
                        onChange={(e) => setRankNameInput(e.target.value)}
                        className="col-span-2 px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                        required
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="number"
                        aria-label="Minimum BV"
                        placeholder="Min BV (e.g. 500)"
                        min={0}
                        value={rankMinBvInput}
                        onChange={(e) => setRankMinBvInput(e.target.value)}
                        className="px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white font-mono"
                        required
                      />
                      <input
                        type="text"
                        aria-label="Reward note"
                        placeholder="Reward Note"
                        value={rankNoteInput}
                        onChange={(e) => setRankNoteInput(e.target.value)}
                        className="px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                      />
                    </div>
                    <div className="flex justify-end gap-2">
                      {editingRank && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingRank(null);
                            setRankLevelInput('');
                            setRankNameInput('');
                            setRankMinBvInput('');
                            setRankNoteInput('');
                          }}
                          className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                        >
                          Cancel
                        </button>
                      )}
                      <button
                        type="submit"
                        className="px-3.5 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg"
                      >
                        {editingRank ? 'Save Rank' : 'Add Rank'}
                      </button>
                    </div>
                  </form>

                  <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg max-h-96 overflow-y-auto">
                    {rankRules.map((r) => (
                      <div
                        key={r.id}
                        className="p-3 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-900 truncate">
                            {r.level}. {r.name}
                          </p>
                          <p className="text-slate-500 mt-0.5 tabular-nums">
                            {r.minBv.toLocaleString('en-IN')} GBV {r.rewardNote ? `· ${r.rewardNote}` : ''}
                          </p>
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            aria-label={`Edit rank ${r.name}`}
                            onClick={() => {
                              setEditingRank(r);
                              setRankLevelInput(String(r.level));
                              setRankNameInput(r.name);
                              setRankMinBvInput(String(r.minBv));
                              setRankNoteInput(r.rewardNote);
                            }}
                            className="p-1.5 text-slate-500 hover:text-slate-900"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            aria-label={`Delete rank ${r.name}`}
                            onClick={() => onDeleteRankRule(r.id)}
                            className="p-1.5 text-slate-500 hover:text-red-600"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Admin Password & Optional Cloud Sync */}
                <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                  <h3 className="text-sm font-semibold text-slate-900">
                    Admin Login &amp; Cloud Sync
                  </h3>
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      setAdminPassMsg(null);
                      setAdminPassBusy(true);
                      try {
                        const res = await onChangeAdminPassword(
                          curAdminPass,
                          newAdminPass,
                          nextAdminUsername || undefined
                        );
                        if (res.ok) {
                          setCurAdminPass('');
                          setNewAdminPass('');
                          setAdminPassMsg({ ok: true, text: 'Admin login credentials updated.' });
                        } else {
                          setAdminPassMsg({ ok: false, text: res.error || 'Could not update password.' });
                        }
                      } finally {
                        setAdminPassBusy(false);
                      }
                    }}
                    className="space-y-2.5"
                  >
                    <p className="text-xs text-slate-500">
                      Signed in as <strong className="text-slate-800">{authStatus.adminUsername}</strong>. Update your admin username or password below.
                    </p>
                    {adminPassMsg && (
                      <p
                        role="alert"
                        className={`text-xs ${adminPassMsg.ok ? 'text-emerald-700' : 'text-red-600'}`}
                      >
                        {adminPassMsg.text}
                      </p>
                    )}
                    <input
                      type="text"
                      aria-label="Admin username"
                      placeholder="Admin username"
                      value={nextAdminUsername}
                      onChange={(e) => setNextAdminUsername(e.target.value)}
                      className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="password"
                        aria-label="Current admin password"
                        placeholder="Current password"
                        value={curAdminPass}
                        onChange={(e) => setCurAdminPass(e.target.value)}
                        className="px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                        required
                      />
                      <input
                        type="password"
                        aria-label="New admin password"
                        placeholder="New password (6+ chars)"
                        minLength={6}
                        value={newAdminPass}
                        onChange={(e) => setNewAdminPass(e.target.value)}
                        className="px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                        required
                      />
                    </div>
                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={adminPassBusy}
                        className="px-3.5 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg"
                      >
                        {adminPassBusy ? 'Updating...' : 'Update Password'}
                      </button>
                    </div>
                  </form>

                  <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2.5">
                    <p className="text-xs text-slate-500 flex-1 min-w-[180px]">
                      {session.mode === 'cloud'
                        ? 'Connected to Firebase Cloud. Export or merge backup files safely.'
                        : 'Saved on this device only. Export/merge backups or connect Firebase Cloud.'}
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setSyncModalOpen(true)}
                        className="px-3 py-1.5 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-lg whitespace-nowrap inline-flex items-center gap-1.5"
                      >
                        <Cloud className="w-3.5 h-3.5" />
                        Open Sync &amp; Backup
                      </button>
                      {session.mode !== 'cloud' && (
                        <button
                          type="button"
                          onClick={onConnectCloud}
                          className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg whitespace-nowrap"
                        >
                          Connect Google Sync
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </section>
            </div>
          )}

          {/* MANAGE ADMINS TAB (Super Admin Only) */}
          {tab === 'admins' && isSuperAdmin && (
            <div className="grid lg:grid-cols-12 gap-6 items-start">
              <CloudAccessPanel
                mode={session.mode === 'cloud' ? 'cloud' : 'local'}
                currentEmail={session.email}
                cloudAdmins={cloudAdmins}
                cloudRequests={cloudRequests}
                unsyncedLocalCount={unsyncedLocalCount}
                onConnectCloud={onConnectCloud}
                onMergeLocalToCloud={onMergeLocalToCloud}
                onApproveCloudAccess={onApproveCloudAccess}
                onDismissCloudAccess={onDismissCloudAccess}
                onRemoveCloudAdmin={onRemoveCloudAdmin}
              />
              <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-emerald-700" />
                    <h2 className="text-base font-semibold text-slate-900">
                      {editingSubAdmin
                        ? `Edit Admin: ${editingSubAdmin.username}`
                        : 'Add Admin Organization'}
                    </h2>
                  </div>
                </div>
                <p className="text-xs text-slate-600">
                  Each admin manages only their own organization tree without affecting unrelated admins. Only if an admin is placed under another admin&apos;s Branch 1 or Branch 2 will new BV roll up to that parent admin&apos;s branch.
                </p>

                {!editingSubAdmin && (
                  <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
                    <button
                      type="button"
                      onClick={() => resetSubAdminForm('new_org')}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                        subAdminFormMode === 'new_org'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      New Admin &amp; Org
                    </button>
                    <button
                      type="button"
                      onClick={() => resetSubAdminForm('promote')}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                        subAdminFormMode === 'promote'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Promote Existing User
                    </button>
                  </div>
                )}

                {subAdminMsg && (
                  <div
                    role="status"
                    className={`p-3 rounded-lg text-xs border ${
                      subAdminMsg.ok
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                        : 'bg-red-50 border-red-200 text-red-700'
                    }`}
                  >
                    {subAdminMsg.text}
                  </div>
                )}

                <form onSubmit={handleSubAdminFormSubmit} className="space-y-3">
                  {!editingSubAdmin && subAdminFormMode === 'promote' && (
                    <div>
                      <label
                        htmlFor="subadmin-promote-member"
                        className="block text-xs font-medium text-slate-700 mb-1"
                      >
                        Select Existing User to Make Admin
                      </label>
                      <SearchableMemberSelect
                        id="subadmin-promote-member"
                        ariaLabel="Select existing user to make admin"
                        members={members.filter((m) => !adminByMemberId.has(m.id))}
                        value={subAdminScopedMemberId}
                        placeholder="Choose a user..."
                        compact
                        onChange={(mid) => {
                          setSubAdminScopedMemberId(mid);
                          const chosen = memberMap.get(mid);
                          if (chosen) {
                            setSubAdminUsername(chosen.memberCode);
                            setSubAdminDisplayName(chosen.name);
                            setSubAdminAppName(chosen.teamName || settings.appName || 'Heebaws');
                          }
                        }}
                        required
                      />
                      <p className="mt-1 text-[11px] text-slate-500">
                        Grants Admin access strictly to this user&apos;s own team without modifying any upline or sibling BV.
                      </p>
                    </div>
                  )}

                  {!editingSubAdmin && subAdminFormMode === 'new_org' && (
                    <>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label
                            htmlFor="subadmin-username"
                            className="block text-xs font-medium text-slate-700 mb-1"
                          >
                            ID Number / Login Username
                          </label>
                          <input
                            id="subadmin-username"
                            type="text"
                            value={subAdminUsername}
                            onChange={(e) => setSubAdminUsername(e.target.value)}
                            placeholder="e.g. ID Number"
                            className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                            required
                          />
                        </div>
                        <div>
                          <label
                            htmlFor="subadmin-display"
                            className="block text-xs font-medium text-slate-700 mb-1"
                          >
                            Admin Name
                          </label>
                          <input
                            id="subadmin-display"
                            type="text"
                            value={subAdminDisplayName}
                            onChange={(e) => setSubAdminDisplayName(e.target.value)}
                            placeholder="e.g. Admin Full Name"
                            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                            required
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label
                            htmlFor="subadmin-phone"
                            className="block text-xs font-medium text-slate-700 mb-1"
                          >
                            Phone Number
                          </label>
                          <input
                            id="subadmin-phone"
                            type="tel"
                            value={subAdminPhone}
                            onChange={(e) => setSubAdminPhone(e.target.value)}
                            placeholder="e.g. 10-digit mobile"
                            className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                            required
                          />
                        </div>
                        <div>
                          <label
                            htmlFor="subadmin-place"
                            className="block text-xs font-medium text-slate-700 mb-1"
                          >
                            Place
                          </label>
                          <input
                            id="subadmin-place"
                            type="text"
                            value={subAdminPlace}
                            onChange={(e) => setSubAdminPlace(e.target.value)}
                            placeholder="e.g. City / Place"
                            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                          />
                        </div>
                      </div>

                      <div className="pt-2 border-t border-slate-200 space-y-2.5">
                        <label
                          htmlFor="subadmin-parent"
                          className="block text-xs font-medium text-slate-700"
                        >
                          Parent Admin Link (Optional)
                        </label>
                        <SearchableMemberSelect
                          id="subadmin-parent"
                          ariaLabel="Parent admin link"
                          members={members}
                          value={subAdminParentId}
                          onChange={(mid) => setSubAdminParentId(mid)}
                          allowEmpty
                          emptyLabel="Independent Organization (No parent link)"
                          compact
                        />

                        {subAdminParentId && (
                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={() => setSubAdminParentBranch(1)}
                              className={`py-2 px-3 text-xs font-medium rounded-lg border transition-colors ${
                                subAdminParentBranch === 1
                                  ? 'bg-emerald-50 border-emerald-600 text-emerald-800'
                                  : 'bg-white border-slate-300 text-slate-700'
                              }`}
                            >
                              Branch 1 of Parent
                            </button>
                            <button
                              type="button"
                              onClick={() => setSubAdminParentBranch(2)}
                              className={`py-2 px-3 text-xs font-medium rounded-lg border transition-colors ${
                                subAdminParentBranch === 2
                                  ? 'bg-indigo-50 border-indigo-600 text-indigo-800'
                                  : 'bg-white border-slate-300 text-slate-700'
                              }`}
                            >
                              Branch 2 of Parent
                            </button>
                          </div>
                        )}
                      </div>

                      <div className="pt-2 border-t border-slate-200 space-y-2">
                        <p className="text-xs font-medium text-slate-700">
                          Starting BV (Optional · Does not alter parent&apos;s existing BV)
                        </p>
                        <div className="grid grid-cols-3 gap-2">
                          <div>
                            <label
                              htmlFor="subadmin-init-pbv"
                              className="block text-[11px] text-slate-500 mb-1"
                            >
                              Personal BV
                            </label>
                            <input
                              id="subadmin-init-pbv"
                              type="number"
                              min={0}
                              step="any"
                              value={subAdminInitPbv}
                              onChange={(e) => setSubAdminInitPbv(e.target.value)}
                              placeholder="0"
                              className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-lg"
                            />
                          </div>
                          <div>
                            <label
                              htmlFor="subadmin-init-b1"
                              className="block text-[11px] text-slate-500 mb-1"
                            >
                              Branch 1 BV
                            </label>
                            <input
                              id="subadmin-init-b1"
                              type="number"
                              min={0}
                              step="any"
                              value={subAdminInitB1}
                              onChange={(e) => setSubAdminInitB1(e.target.value)}
                              placeholder="0"
                              className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-lg"
                            />
                          </div>
                          <div>
                            <label
                              htmlFor="subadmin-init-b2"
                              className="block text-[11px] text-slate-500 mb-1"
                            >
                              Branch 2 BV
                            </label>
                            <input
                              id="subadmin-init-b2"
                              type="number"
                              min={0}
                              step="any"
                              value={subAdminInitB2}
                              onChange={(e) => setSubAdminInitB2(e.target.value)}
                              placeholder="0"
                              className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-lg"
                            />
                          </div>
                        </div>
                      </div>
                    </>
                  )}

                  {(editingSubAdmin || subAdminFormMode === 'promote') && (
                    <>
                      <div>
                        <label
                          htmlFor="subadmin-username"
                          className="block text-xs font-medium text-slate-700 mb-1"
                        >
                          Admin Username / Login ID
                        </label>
                        <input
                          id="subadmin-username"
                          type="text"
                          value={subAdminUsername}
                          onChange={(e) => setSubAdminUsername(e.target.value)}
                          disabled={Boolean(editingSubAdmin)}
                          placeholder="e.g. Member ID"
                          className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg disabled:bg-slate-100"
                          required
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="subadmin-display"
                          className="block text-xs font-medium text-slate-700 mb-1"
                        >
                          Display Name
                        </label>
                        <input
                          id="subadmin-display"
                          type="text"
                          value={subAdminDisplayName}
                          onChange={(e) => setSubAdminDisplayName(e.target.value)}
                          placeholder="e.g. Admin Full Name"
                          className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                          required
                        />
                      </div>
                    </>
                  )}

                  {editingSubAdmin && (
                    <div>
                      <label
                        htmlFor="subadmin-scope"
                        className="block text-xs font-medium text-slate-700 mb-1"
                      >
                        Organization Root Member
                      </label>
                      <select
                        id="subadmin-scope"
                        value={subAdminScopedMemberId}
                        onChange={(e) => setSubAdminScopedMemberId(e.target.value)}
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                      >
                        <option value="">Full Network (All Members)</option>
                        {members.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.memberCode} · {m.name} ({m.teamName})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {!editingSubAdmin && subAdminFormMode === 'new_org' && (
                      <div>
                        <label
                          htmlFor="subadmin-teamname"
                          className="block text-xs font-medium text-slate-700 mb-1"
                        >
                          Organization Name
                        </label>
                        <input
                          id="subadmin-teamname"
                          type="text"
                          value={subAdminTeamName}
                          onChange={(e) => setSubAdminTeamName(e.target.value)}
                          placeholder="e.g. Team / Org Name"
                          className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                        />
                      </div>
                    )}
                    <div className={!editingSubAdmin && subAdminFormMode === 'new_org' ? '' : 'sm:col-span-2'}>
                      <label
                        htmlFor="subadmin-appname"
                        className="block text-xs font-medium text-slate-700 mb-1"
                      >
                        Custom App Name for Team
                      </label>
                      <input
                        id="subadmin-appname"
                        type="text"
                        value={subAdminAppName}
                        onChange={(e) => setSubAdminAppName(e.target.value)}
                        placeholder={settings.appName || 'Heebaws'}
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="subadmin-password"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      {editingSubAdmin ? 'Reset Password (optional)' : 'Password (default BTEAM2015)'}
                    </label>
                    <input
                      id="subadmin-password"
                      type="text"
                      value={subAdminPassword}
                      onChange={(e) => setSubAdminPassword(e.target.value)}
                      placeholder={DEFAULT_USER_PASSWORD}
                      className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                      required={!editingSubAdmin}
                    />
                  </div>

                  <div className="pt-2 flex justify-end gap-2">
                    {editingSubAdmin && (
                      <button
                        type="button"
                        onClick={() => resetSubAdminForm(subAdminFormMode)}
                        className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                      >
                        Cancel
                      </button>
                    )}
                    <button
                      type="submit"
                      className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg"
                    >
                      {editingSubAdmin
                        ? 'Save Admin'
                        : subAdminFormMode === 'new_org'
                          ? 'Create Admin Organization'
                          : 'Promote to Admin'}
                    </button>
                  </div>
                </form>
              </section>

              <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
                  <h2 className="text-base font-semibold text-slate-900">
                    Delegated Admins &amp; Organizations ({subAdmins.length})
                  </h2>
                </div>
                {subAdmins.length === 0 ? (
                  <p className="p-8 text-center text-sm text-slate-500">
                    No delegated admins created yet. Use the form on the left to add one.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                        <tr>
                          <th className="py-3 px-4 font-medium">Admin &amp; Contact</th>
                          <th className="py-3 px-4 font-medium">Parent &amp; Branch Link</th>
                          <th className="py-3 px-4 font-medium">App / Org Name</th>
                          <th className="py-3 px-4 font-medium text-right">Org Size &amp; BV</th>
                          <th className="py-3 px-4 font-medium text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {subAdmins.map((sa) => {
                          const scopedRoot = sa.scopedMemberId
                            ? memberMap.get(sa.scopedMemberId)
                            : null;
                          const parentMember = scopedRoot?.uplineId
                            ? memberMap.get(scopedRoot.uplineId)
                            : null;
                          const orgMemberCount = scopedRoot
                            ? getDownlineMembers(members, scopedRoot.id).length + 1
                            : members.length;
                          return (
                            <tr key={sa.id} className="hover:bg-slate-50">
                              <td className="py-3 px-4">
                                <div className="font-mono font-semibold text-emerald-700">
                                  {sa.username}
                                </div>
                                <div className="font-medium text-slate-900 mt-0.5">
                                  {sa.displayName}
                                </div>
                                {scopedRoot && (
                                  <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                                    {scopedRoot.mobile}
                                    {scopedRoot.place ? ` · ${scopedRoot.place}` : ''}
                                  </div>
                                )}
                              </td>
                              <td className="py-3 px-4 text-slate-600">
                                {!scopedRoot ? (
                                  <span>Full Network</span>
                                ) : parentMember ? (
                                  <div>
                                    <span className="font-medium text-slate-800">
                                      Under {parentMember.name}
                                    </span>
                                    <div className="text-[11px] text-slate-500">
                                      Branch {scopedRoot.uplineBranch} · {parentMember.memberCode}
                                    </div>
                                  </div>
                                ) : (
                                  <span className="font-medium text-slate-800">
                                    Independent (Top Root)
                                  </span>
                                )}
                              </td>
                              <td className="py-3 px-4 text-slate-700">
                                <div className="font-medium text-slate-900">{sa.appName}</div>
                                {scopedRoot && (
                                  <div className="text-[11px] text-slate-500">
                                    {scopedRoot.teamName}
                                  </div>
                                )}
                              </td>
                              <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                                <div className="font-semibold text-slate-900">
                                  {orgMemberCount} member{orgMemberCount === 1 ? '' : 's'}
                                </div>
                                {scopedRoot && (
                                  <div className="text-[11px] text-slate-500">
                                    PBV {scopedRoot.personalBv.toLocaleString()} · B1{' '}
                                    {scopedRoot.branch1TotalBv.toLocaleString()} · B2{' '}
                                    {scopedRoot.branch2TotalBv.toLocaleString()}
                                  </div>
                                )}
                              </td>
                              <td className="py-3 px-4 text-right whitespace-nowrap">
                                <button
                                  type="button"
                                  aria-label={`Edit admin ${sa.username}`}
                                  onClick={() => {
                                    setEditingSubAdmin(sa);
                                    setSubAdminUsername(sa.username);
                                    setSubAdminDisplayName(sa.displayName);
                                    setSubAdminPassword('');
                                    setSubAdminScopedMemberId(sa.scopedMemberId || '');
                                    setSubAdminAppName(sa.appName);
                                    setSubAdminMsg(null);
                                  }}
                                  className="p-1.5 text-slate-500 hover:text-slate-900"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  aria-label={`Delete admin ${sa.username}`}
                                  onClick={() => onDeleteSubAdmin(sa.id)}
                                  className="p-1.5 text-slate-500 hover:text-red-600"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </div>
          )}

          {/* NOTICE BOARD TAB */}
          {tab === 'notices' && (
            <NoticeBoardView
              notices={notices}
              isAdmin={true}
              onSaveNotice={onSaveNotice}
              onDeleteNotice={onDeleteNotice}
            />
          )}
        </main>
      </div>

      {/* Member Profile Slide-Over */}
      <MemberProfileDrawer
        member={profileMember}
        allMembers={scopedMembers}
        purchases={scopedPurchases}
        settings={settings}
        canEdit={true}
        showPayouts={false}
        appName={effectiveAppName}
        onClose={() => setProfileMemberId(null)}
        onSelectMember={(m) => setProfileMemberId(m.id)}
        onEditMember={(m) => {
          setProfileMemberId(null);
          openEditMemberModal(m);
        }}
        onAddBv={(m) => {
          setProfileMemberId(null);
          openQuickBv(m.id);
        }}
        onUpdateBv={(m) => {
          setProfileMemberId(null);
          setUpdateBvMemberId(m.id);
        }}
        onInsertBetween={(child) => {
          setProfileMemberId(null);
          openInsertBetweenModal(child);
        }}
      />

      {/* Add / Edit / Insert-Between Member Modal */}
      <MemberFormModal
        open={memberModalOpen}
        editingMember={editingMember}
        insertBetweenTarget={insertBetweenTarget}
        availableUplines={scopedMembers}
        defaultUplineId={defaultUplineId}
        defaultBranch={defaultBranch}
        rankRules={rankRules}
        isAdmin={true}
        onClose={() => {
          setMemberModalOpen(false);
          setInsertBetweenTarget(null);
        }}
        onSubmitNew={onAddMember}
        onSubmitEdit={onUpdateMember}
        onSubmitInsertBetween={onInsertMemberBetween}
      />

      {/* Edit / Reject BV Entry Modal */}
      {editingBvEntry && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Manage BV Entry"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
        >
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">
                Edit or Reject BV Entry
              </h3>
              <button
                type="button"
                onClick={() => setEditingBvEntry(null)}
                aria-label="Close BV modal"
                className="p-1.5 text-slate-500 hover:text-slate-900"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveBvEdit} className="p-6 space-y-4">
              <p className="text-xs text-slate-600">
                {editingBvEntry.memberCode} · {editingBvEntry.memberName}
              </p>

              {editBvError && (
                <div
                  role="alert"
                  className="p-3 rounded-lg text-xs border bg-red-50 border-red-200 text-red-700"
                >
                  {editBvError}
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="edit-bv-amount"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    BV Amount
                  </label>
                  <input
                    id="edit-bv-amount"
                    type="number"
                    min={1}
                    value={editBvAmount}
                    onChange={(e) => setEditBvAmount(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                    required
                  />
                </div>
                <div>
                  <label
                    htmlFor="edit-bv-target"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Credit To
                  </label>
                  <select
                    id="edit-bv-target"
                    value={editBvTarget}
                    onChange={(e) => setEditBvTarget(e.target.value as BvCreditTarget)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="branch1">Branch 1</option>
                    <option value="personal">Main ID (Personal)</option>
                    <option value="branch2">Branch 2</option>
                  </select>
                </div>
              </div>

              <div>
                <label
                  htmlFor="edit-bv-status"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Status
                </label>
                <select
                  id="edit-bv-status"
                  value={editBvStatus}
                  onChange={(e) =>
                    setEditBvStatus(e.target.value as 'confirmed' | 'rejected')
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="confirmed">Confirmed</option>
                  <option value="rejected">Rejected (Reverse BV)</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="edit-bv-notes"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Admin Note
                </label>
                <input
                  id="edit-bv-notes"
                  type="text"
                  value={editBvNotes}
                  onChange={(e) => setEditBvNotes(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingBvEntry(null)}
                  className="px-4 py-2 text-sm text-slate-700 border border-slate-300 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg"
                >
                  Apply &amp; Update Tree BV
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Quick Add BV Modal (Admin) */}
      <QuickBvModal
        open={quickBvOpen}
        members={scopedMembers}
        initialMemberId={qbMemberId || topTreeRootMember?.id || scopedMembers[0]?.id || ''}
        selfMemberId={isSuperAdmin ? null : rootMember?.id ?? null}
        title="Add BV"
        onClose={() => setQuickBvOpen(false)}
        onSubmit={onAdminLogBvEntry}
      />

      {/* Direct Update BV Modal (Admin) */}
      <UpdateBvModal
        open={Boolean(updateBvMemberId)}
        members={scopedMembers}
        initialMemberId={updateBvMemberId || topTreeRootMember?.id || scopedMembers[0]?.id || ''}
        selfMemberId={isSuperAdmin ? null : rootMember?.id ?? null}
        onClose={() => setUpdateBvMemberId(null)}
        onSubmit={onUpdateMemberBvDirect}
      />

      {/* Sync & Backup Modal */}
      <SyncBackupModal
        open={syncModalOpen}
        mode={session.mode === 'cloud' ? 'cloud' : 'local'}
        canSyncCloud={isSuperAdmin}
        isSuperAdmin={isSuperAdmin}
        localMemberCount={localMemberCount}
        legacyDemoCount={legacyDemoCount}
        currentData={{
          members,
          products,
          purchases,
          rankRules,
          notices,
          settlements,
          settings,
          subAdmins,
        }}
        cloudBusy={loadingCloud}
        onClose={() => setSyncModalOpen(false)}
        onConnectCloud={onConnectCloud}
        onImportMerge={onImportMerge}
        onMergeLocalToCloud={onMergeLocalToCloud}
        onRemoveLegacyDemo={onRemoveLegacyDemo}
      />

      {/* Mobile Bottom Navigation */}
      <MobileBottomNav
        items={
          isSuperAdmin
            ? [
                {
                  id: 'overview',
                  label: 'Overview',
                  icon: <LayoutDashboard className="w-4 h-4" />,
                  active: tab === 'overview',
                  onClick: () => setTab('overview'),
                },
                {
                  id: 'tree',
                  label: 'Tree',
                  icon: <GitBranch className="w-4 h-4" />,
                  active: tab === 'tree',
                  onClick: () => setTab('tree'),
                },
                {
                  id: 'add-bv',
                  label: 'Add BV',
                  icon: <PlusCircle className="w-4 h-4" />,
                  active: quickBvOpen,
                  primary: true,
                  onClick: () => openQuickBv(),
                },
                {
                  id: 'members',
                  label: 'Members',
                  icon: <Users className="w-4 h-4" />,
                  active: tab === 'members',
                  onClick: () => setTab('members'),
                },
                {
                  id: 'more',
                  label: 'More',
                  icon: <Menu className="w-4 h-4" />,
                  active:
                    mobileMenuOpen ||
                    tab === 'purchases' ||
                    tab === 'catalog' ||
                    tab === 'admins' ||
                    tab === 'notices',
                  onClick: () => setMobileMenuOpen(true),
                },
              ]
            : [
                {
                  id: 'overview',
                  label: 'Overview',
                  icon: <LayoutDashboard className="w-4 h-4" />,
                  active: tab === 'overview',
                  onClick: () => setTab('overview'),
                },
                {
                  id: 'tree',
                  label: 'Tree',
                  icon: <GitBranch className="w-4 h-4" />,
                  active: tab === 'tree',
                  onClick: () => setTab('tree'),
                },
                {
                  id: 'add-bv',
                  label: 'Add BV',
                  icon: <PlusCircle className="w-4 h-4" />,
                  active: quickBvOpen,
                  primary: true,
                  onClick: () => openQuickBv(),
                },
                {
                  id: 'purchases',
                  label: 'BV Ledger',
                  icon: <Receipt className="w-4 h-4" />,
                  active: tab === 'purchases',
                  onClick: () => setTab('purchases'),
                },
                {
                  id: 'more',
                  label: 'More',
                  icon: <Menu className="w-4 h-4" />,
                  active: mobileMenuOpen || tab === 'members' || tab === 'notices',
                  onClick: () => setMobileMenuOpen(true),
                },
              ]
        }
      />

      {/* Custom App Name Modal */}
      {appNameModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Customize App Name"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
        >
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">
                Customize App Name
              </h3>
              <button
                type="button"
                onClick={() => setAppNameModalOpen(false)}
                aria-label="Close app name modal"
                className="p-1.5 text-slate-500 hover:text-slate-900"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setAppNameMsg(null);
                const res = await onUpdateAppName(appNameInput);
                if (res.ok) {
                  setAppNameMsg({ ok: true, text: 'App name updated for your team.' });
                } else {
                  setAppNameMsg({ ok: false, text: res.error || 'Could not update app name.' });
                }
              }}
              className="p-6 space-y-4"
            >
              <p className="text-xs text-slate-600">
                This brand name appears in the portal header and reports for {isSuperAdmin ? 'the entire network' : 'your scoped team members'}.
              </p>
              {appNameMsg && (
                <div
                  role="alert"
                  className={`p-3 rounded-lg text-xs border ${
                    appNameMsg.ok
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : 'bg-red-50 border-red-200 text-red-700'
                  }`}
                >
                  {appNameMsg.text}
                </div>
              )}
              <div>
                <label
                  htmlFor="custom-app-name-input"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  App Name
                </label>
                <input
                  id="custom-app-name-input"
                  type="text"
                  minLength={2}
                  maxLength={60}
                  value={appNameInput}
                  onChange={(e) => setAppNameInput(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  required
                />
              </div>
              <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setAppNameModalOpen(false)}
                  className="px-4 py-2 text-sm text-slate-700 border border-slate-300 rounded-lg"
                >
                  Close
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg"
                >
                  Save App Name
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Change Admin Password Modal */}
      {adminPassModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Change Admin Password"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
        >
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">
                {isSuperAdmin ? 'Change Super Admin Login' : 'Change Password'}
              </h3>
              <button
                type="button"
                onClick={() => setAdminPassModalOpen(false)}
                aria-label="Close admin password modal"
                className="p-1.5 text-slate-500 hover:text-slate-900"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setAdminPassMsg(null);
                setAdminPassBusy(true);
                try {
                  if (isSuperAdmin) {
                    const res = await onChangeAdminPassword(
                      curAdminPass,
                      newAdminPass,
                      nextAdminUsername || undefined
                    );
                    if (res.ok) {
                      setCurAdminPass('');
                      setNewAdminPass('');
                      setAdminPassMsg({ ok: true, text: 'Admin username & password updated.' });
                    } else {
                      setAdminPassMsg({ ok: false, text: res.error || 'Could not update password.' });
                    }
                  } else if (session.subAdminId) {
                    const res = await onChangeSubAdminPassword(
                      session.subAdminId,
                      curAdminPass,
                      newAdminPass
                    );
                    if (res.ok) {
                      setCurAdminPass('');
                      setNewAdminPass('');
                      setAdminPassMsg({ ok: true, text: 'Password updated successfully.' });
                    } else {
                      setAdminPassMsg({ ok: false, text: res.error || 'Could not update password.' });
                    }
                  }
                } finally {
                  setAdminPassBusy(false);
                }
              }}
              className="p-6 space-y-4"
            >
              {adminPassMsg && (
                <div
                  role="alert"
                  className={`p-3 rounded-lg text-xs border ${
                    adminPassMsg.ok
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : 'bg-red-50 border-red-200 text-red-700'
                  }`}
                >
                  {adminPassMsg.text}
                </div>
              )}

              {isSuperAdmin ? (
                <div>
                  <label
                    htmlFor="modal-admin-username"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Admin Username
                  </label>
                  <input
                    id="modal-admin-username"
                    type="text"
                    value={nextAdminUsername}
                    onChange={(e) => setNextAdminUsername(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    required
                  />
                </div>
              ) : (
                <p className="text-xs text-slate-600">
                  Signed in as{' '}
                  <strong className="text-slate-900">
                    {nextAdminUsername || session.displayName}
                  </strong>
                </p>
              )}

              <div>
                <label
                  htmlFor="modal-admin-cur-pass"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Current Password
                </label>
                <input
                  id="modal-admin-cur-pass"
                  type="password"
                  value={curAdminPass}
                  onChange={(e) => setCurAdminPass(e.target.value)}
                  placeholder="Enter current password"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  required
                />
              </div>

              <div>
                <label
                  htmlFor="modal-admin-new-pass"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  New Password ({isSuperAdmin ? '6+' : '4+'} characters)
                </label>
                <input
                  id="modal-admin-new-pass"
                  type="password"
                  minLength={isSuperAdmin ? 6 : 4}
                  value={newAdminPass}
                  onChange={(e) => setNewAdminPass(e.target.value)}
                  placeholder="Enter new password"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  required
                />
              </div>

              <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setAdminPassModalOpen(false)}
                  className="px-4 py-2 text-sm text-slate-700 border border-slate-300 rounded-lg"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={adminPassBusy}
                  className="px-4 py-2 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg"
                >
                  {adminPassBusy ? 'Updating...' : 'Save Password'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
