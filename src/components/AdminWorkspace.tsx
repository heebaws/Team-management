import React, { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowDownRight,
  Award,
  Bell,
  CheckCircle2,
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
  Tag,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import type {
  ActiveSession,
  BranchNumber,
  BusinessSettings,
  BvCreditTarget,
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
  computePayoutPreview,
  DEFAULT_USER_PASSWORD,
  filterAndPaginateMembers,
  getBvTargetLabel,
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
import { BvEntryBuilderForm, getProductCategoryIcon, QuickBvModal } from './QuickPurchaseModal';
import type { AuthServerStatus } from '../store/useBusinessStore';

type AdminTab = 'overview' | 'mainid' | 'tree' | 'members' | 'purchases' | 'catalog' | 'admins' | 'notices';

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
  refreshing?: boolean;
  onRefresh?: () => Promise<void>;
  onSeedCloud: () => Promise<void>;
  onConnectCloud: () => Promise<void>;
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
  onResetDemo: () => void;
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
    refreshing = false,
    onRefresh,
    onSeedCloud,
    onConnectCloud,
    onChangeAdminPassword,
    onChangeSubAdminPassword,
    onAddSubAdmin,
    onUpdateSubAdmin,
    onDeleteSubAdmin,
    onUpdateAppName,
    onOpenThemeEditor,
    onResetDemo,
    onLogout,
    onAddMember,
    onUpdateMember,
    onAdminLogBvEntry,
    onAdminUpdateBvEntry,
    onSaveProduct,
    onDeleteProduct,
    onSaveRankRule,
    onDeleteRankRule,
    onUpdateSettings,
    onRunSettlement,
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
  const [defaultUplineId, setDefaultUplineId] = useState(settings.rootMemberId);
  const [defaultBranch, setDefaultBranch] = useState<BranchNumber>(1);

  // Weekly settlement state
  const [cycleLabel, setCycleLabel] = useState(
    `Week ${new Date().toISOString().slice(0, 10)}`
  );
  const [settlementFeedback, setSettlementFeedback] = useState<string | null>(null);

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
  const [editingSubAdmin, setEditingSubAdmin] = useState<SubAdmin | null>(null);
  const [subAdminUsername, setSubAdminUsername] = useState('');
  const [subAdminDisplayName, setSubAdminDisplayName] = useState('');
  const [subAdminPassword, setSubAdminPassword] = useState(DEFAULT_USER_PASSWORD);
  const [subAdminScopedMemberId, setSubAdminScopedMemberId] = useState('');
  const [subAdminAppName, setSubAdminAppName] = useState('');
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

  const rootMember = useMemo(() => {
    if (!isSuperAdmin && session.scopedMemberId) {
      return (
        scopedMembers.find((m) => m.id === session.scopedMemberId) ??
        scopedMembers[0] ??
        null
      );
    }
    return (
      members.find((m) => m.id === settings.rootMemberId) ??
      members.find((m) => m.uplineId === null) ??
      members[0] ??
      null
    );
  }, [isSuperAdmin, members, scopedMembers, session.scopedMemberId, settings.rootMemberId]);

  const rootPayout = useMemo(
    () =>
      rootMember
        ? computePayoutPreview(
            rootMember.branch1ActiveBv,
            rootMember.branch2ActiveBv,
            settings.payoutRate
          )
        : computePayoutPreview(0, 0, settings.payoutRate),
    [rootMember, settings.payoutRate]
  );

  const memberMap = useMemo(
    () => new Map(members.map((m) => [m.id, m])),
    [members]
  );

  const profileMember = profileMemberId ? memberMap.get(profileMemberId) ?? null : null;

  const eligibleForPayout = useMemo(
    () =>
      members
        .map((m) => ({
          member: m,
          preview: computePayoutPreview(
            m.branch1ActiveBv,
            m.branch2ActiveBv,
            settings.payoutRate
          ),
        }))
        .filter((item) => item.preview.matchedBv > 0)
        .sort((a, b) => b.preview.payoutAmount - a.preview.payoutAmount),
    [members, settings.payoutRate]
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

  const mainIdSelfPurchases = useMemo(
    () =>
      rootMember
        ? scopedPurchases.filter((p) => p.memberId === rootMember.id)
        : [],
    [rootMember, scopedPurchases]
  );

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

  const handleSettlePayouts = async () => {
    const res = await onRunSettlement(cycleLabel);
    if (res.count === 0) {
      setSettlementFeedback('No members currently have matched BV across both branches to settle.');
    } else {
      setSettlementFeedback(
        `Settled ${res.count} member payout(s) totaling ${settings.currencySymbol}${res.totalPaid.toLocaleString()}. Leftover BV carried forward.`
      );
    }
  };

  const openAddMemberModal = (uplineId?: string, branch: BranchNumber = 1) => {
    setEditingMember(null);
    setDefaultUplineId(uplineId || rootMember?.id || scopedMembers[0]?.id || '');
    setDefaultBranch(branch);
    setMemberModalOpen(true);
  };

  const openEditMemberModal = (member: Member) => {
    setEditingMember(member);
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
    setQbMemberId(memberId || rootMember?.id || scopedMembers[0]?.id || '');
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
      label: isSuperAdmin ? 'Weekly BV & Payouts' : 'Team BV Overview',
      icon: <LayoutDashboard className="w-4 h-4" />,
    },
    ...(isSuperAdmin
      ? [{ id: 'mainid' as const, label: 'My Main ID', icon: <UserCheck className="w-4 h-4" /> }]
      : []),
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
    (isSuperAdmin ? 'Weekly BV & Payouts' : 'Team BV Overview');

  const resetSubAdminForm = () => {
    setEditingSubAdmin(null);
    setSubAdminUsername('');
    setSubAdminDisplayName('');
    setSubAdminPassword(DEFAULT_USER_PASSWORD);
    setSubAdminScopedMemberId('');
    setSubAdminAppName(settings.appName || 'Heebaws');
    setSubAdminMsg(null);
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
        resetSubAdminForm();
        setSubAdminMsg({ ok: true, text: 'Admin account updated.' });
      }
      return;
    }

    const res = await onAddSubAdmin({
      username: subAdminUsername,
      displayName: subAdminDisplayName,
      password: subAdminPassword || DEFAULT_USER_PASSWORD,
      scopedMemberId: subAdminScopedMemberId || null,
      appName: subAdminAppName.trim() || settings.appName || 'Heebaws',
    });
    if (!res.ok) {
      setSubAdminMsg({ ok: false, text: res.error || 'Could not create admin.' });
    } else {
      resetSubAdminForm();
      setSubAdminMsg({
        ok: true,
        text: `Created admin account with default password "${subAdminPassword || DEFAULT_USER_PASSWORD}".`,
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
              {session.mode === 'cloud' ? 'Cloud Sync Active' : 'Local Workspace'}
            </p>
          </div>
          {isSuperAdmin && session.mode === 'demo' && (
            <button
              type="button"
              onClick={onResetDemo}
              className="w-full px-3 py-1.5 text-xs font-medium text-slate-300 hover:text-white hover:bg-slate-800 rounded-lg text-left transition-colors"
            >
              Reset Starter Data
            </button>
          )}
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
              {isSuperAdmin && session.mode === 'demo' && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onResetDemo();
                  }}
                  className="w-full px-3 py-2 text-xs font-medium text-slate-300 hover:text-white text-left"
                >
                  Reset Starter Data
                </button>
              )}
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
          {isSuperAdmin && session.mode === 'cloud' && cloudEmpty && (
            <div className="bg-white border border-emerald-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Cloud Database Ready
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  Your Firestore workspace is currently empty. Load starter products, rank rules, and sample members or add your own Main ID.
                </p>
              </div>
              <button
                type="button"
                onClick={onSeedCloud}
                disabled={loadingCloud}
                className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg"
              >
                {loadingCloud ? 'Loading...' : 'Load Starter Data to Cloud'}
              </button>
            </div>
          )}

          {/* OVERVIEW TAB (Super Admin: Weekly BV & Payouts | Delegated Admin: Team BV Overview) */}
          {tab === 'overview' && isSuperAdmin && (
            <div className="space-y-6">
              {/* 4-column KPI strip */}
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs text-slate-500">Main ID Personal BV</p>
                    <UserCheck className="w-4 h-4 text-emerald-700 shrink-0" />
                  </div>
                  <p className="mt-1.5 text-2xl font-mono font-bold text-slate-900 tabular-nums">
                    {(rootMember?.personalBv ?? 0).toLocaleString()} BV
                  </p>
                  <p className="mt-1 text-xs text-slate-500 tabular-nums">
                    {mainIdSelfPurchases.filter((p) => p.status === 'confirmed').length} Main ID entry(ies) · Separate from B1/B2
                  </p>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs text-slate-500">Branch 1 Weekly BV</p>
                    <ArrowDownLeft className="w-4 h-4 text-emerald-700 shrink-0" />
                  </div>
                  <p className="mt-1.5 text-2xl font-mono font-bold text-slate-900 tabular-nums">
                    {(rootMember?.branch1ActiveBv ?? 0).toLocaleString()} BV
                  </p>
                  <p className="mt-1 text-xs text-slate-500 tabular-nums">
                    All-time: {(rootMember?.branch1TotalBv ?? 0).toLocaleString()} BV
                  </p>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs text-slate-500">Branch 2 Weekly BV</p>
                    <ArrowDownRight className="w-4 h-4 text-indigo-700 shrink-0" />
                  </div>
                  <p className="mt-1.5 text-2xl font-mono font-bold text-slate-900 tabular-nums">
                    {(rootMember?.branch2ActiveBv ?? 0).toLocaleString()} BV
                  </p>
                  <p className="mt-1 text-xs text-slate-500 tabular-nums">
                    All-time: {(rootMember?.branch2TotalBv ?? 0).toLocaleString()} BV
                  </p>
                </div>

                <div className="bg-white border border-emerald-200 rounded-xl p-5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs text-emerald-800">
                      Weekly BV Payout ({(settings.payoutRate * 100).toFixed(1)}%)
                    </p>
                    <Wallet className="w-4 h-4 text-emerald-700 shrink-0" />
                  </div>
                  <p className="mt-1.5 text-2xl font-mono font-bold text-emerald-800 tabular-nums">
                    {settings.currencySymbol}
                    {rootPayout.payoutAmount.toLocaleString()}
                  </p>
                  <p className="mt-1 text-xs text-emerald-700 tabular-nums truncate">
                    Matched {rootPayout.matchedBv.toLocaleString()} · Carry B1{' '}
                    {rootPayout.carryForwardBranch1.toLocaleString()} · B2{' '}
                    {rootPayout.carryForwardBranch2.toLocaleString()}
                  </p>
                </div>
              </div>

              {/* 1-Click Quick Actions Strip */}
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
                  onClick={() => setTab('catalog')}
                  className="p-3 sm:p-3.5 bg-white border border-slate-200 hover:border-emerald-300 hover:bg-emerald-50/40 rounded-xl text-left flex items-center gap-2.5 sm:gap-3 transition-colors"
                >
                  <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
                    <Package className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 truncate">Products &amp; Ranks</p>
                    <p className="text-[11px] text-slate-500 truncate">{products.length} items · {rankRules.length} ranks</p>
                  </div>
                </button>
              </div>

              {/* Weekly Settlement & Carry-Forward */}
              <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
                <div className="flex flex-wrap items-end justify-between gap-4 pb-4 border-b border-slate-200">
                  <div>
                    <h2 className="text-base font-semibold text-slate-900">
                      Weekly Payout BV Calculation Queue
                    </h2>
                    <p className="text-sm text-slate-600 mt-0.5">
                      Weekly payout is calculated directly from matched branch BV: {(settings.payoutRate * 100).toFixed(1)}% × min(Branch 1, Branch 2). Each BV pays once; excess BV carries forward to next week.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <div>
                      <label htmlFor="cycle-label-input" className="sr-only">
                        Settlement cycle name
                      </label>
                      <input
                        id="cycle-label-input"
                        type="text"
                        value={cycleLabel}
                        onChange={(e) => setCycleLabel(e.target.value)}
                        className="px-3 py-2 text-xs border border-slate-300 rounded-lg w-44"
                        placeholder="Cycle label"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={handleSettlePayouts}
                      className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      Settle Weekly Payouts
                    </button>
                  </div>
                </div>

                {settlementFeedback && (
                  <div
                    role="status"
                    className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-lg text-sm text-emerald-900"
                  >
                    {settlementFeedback}
                  </div>
                )}

                {eligibleForPayout.length === 0 ? (
                  <p className="text-sm text-slate-500 py-4">
                    All currently matched branch BVs have been settled. New BV entries will populate the next cycle automatically.
                  </p>
                ) : (
                  <div className="overflow-x-auto border border-slate-200 rounded-lg">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                        <tr>
                          <th className="py-2.5 px-3 font-medium">Member</th>
                          <th className="py-2.5 px-3 font-medium text-right">B1 Active BV</th>
                          <th className="py-2.5 px-3 font-medium text-right">B2 Active BV</th>
                          <th className="py-2.5 px-3 font-medium text-right">Matched BV</th>
                          <th className="py-2.5 px-3 font-medium text-right">12.5% Payout</th>
                          <th className="py-2.5 px-3 font-medium text-right">Carry-Forward Next Week</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {eligibleForPayout.map(({ member, preview }) => (
                          <tr key={member.id} className="hover:bg-slate-50">
                            <td className="py-2.5 px-3">
                              <button
                                type="button"
                                onClick={() => setProfileMemberId(member.id)}
                                className="font-semibold text-emerald-700 hover:underline text-left"
                              >
                                {member.memberCode} · {member.name}
                              </button>
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                              {member.branch1ActiveBv.toLocaleString()}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                              {member.branch2ActiveBv.toLocaleString()}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums font-medium">
                              {preview.matchedBv.toLocaleString()}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-emerald-800">
                              {settings.currencySymbol}
                              {preview.payoutAmount.toLocaleString()}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600">
                              B1 {preview.carryForwardBranch1.toLocaleString()} · B2{' '}
                              {preview.carryForwardBranch2.toLocaleString()}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>

              {/* Settlement Ledger History */}
              <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                <h2 className="text-base font-semibold text-slate-900">
                  Settled Payout History ({settlements.length})
                </h2>
                {settlements.length === 0 ? (
                  <p className="text-sm text-slate-500">
                    No cycles settled yet. Click &ldquo;Settle Weekly Payouts&rdquo; above to record a payout cycle and carry forward excess BV.
                  </p>
                ) : (
                  <div className="overflow-x-auto border border-slate-200 rounded-lg">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                        <tr>
                          <th className="py-2.5 px-3 font-medium">Cycle</th>
                          <th className="py-2.5 px-3 font-medium">Member</th>
                          <th className="py-2.5 px-3 font-medium text-right">Matched BV</th>
                          <th className="py-2.5 px-3 font-medium text-right">Paid Amount</th>
                          <th className="py-2.5 px-3 font-medium text-right">Carried Forward</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {settlements.slice(0, 25).map((s) => (
                          <tr key={s.id}>
                            <td className="py-2.5 px-3 text-slate-700">{s.cycleLabel}</td>
                            <td className="py-2.5 px-3 font-medium text-slate-900">
                              {s.memberCode} · {s.memberName}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                              {s.matchedBv.toLocaleString()}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-emerald-700">
                              {settings.currencySymbol}
                              {s.payoutAmount.toLocaleString()}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600">
                              B1 {s.carryForwardBranch1.toLocaleString()} · B2{' '}
                              {s.carryForwardBranch2.toLocaleString()}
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
                    <p className="text-xs text-slate-500">Team Scope</p>
                    <Users className="w-4 h-4 text-emerald-700 shrink-0" />
                  </div>
                  <p className="mt-1.5 text-xl font-bold text-slate-900 truncate">
                    {rootMember ? rootMember.name : 'Full Network'}
                  </p>
                  <p className="mt-1 text-xs text-slate-500 tabular-nums">
                    {rootMember ? `${rootMember.memberCode} · ` : ''}
                    {scopedMembers.length} member(s)
                  </p>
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
                    <p className="text-xs text-emerald-800">Confirmed Team BV</p>
                    <Receipt className="w-4 h-4 text-emerald-700 shrink-0" />
                  </div>
                  <p className="mt-1.5 text-2xl font-mono font-bold text-emerald-800 tabular-nums">
                    {totalConfirmedBv.toLocaleString()} BV
                  </p>
                  <p className="mt-1 text-xs text-emerald-700 tabular-nums">
                    {scopedPurchases.filter((p) => p.status === 'confirmed').length} confirmed BV entries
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

          {/* MY MAIN ID (PERSONAL BV & BRANCHES) TAB */}
          {tab === 'mainid' && isSuperAdmin && rootMember && (
            <div className="space-y-6">
              <div className="grid lg:grid-cols-12 gap-6">
                <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p className="text-xs font-mono text-emerald-700">
                        {rootMember.memberCode} · {rootMember.rankName}
                      </p>
                      <h2 className="text-lg font-bold text-slate-900 mt-0.5">
                        {rootMember.name}
                      </h2>
                      <p className="text-xs text-slate-600 mt-1">
                        Your Main ID tracks personal BV separately from your Branch 1 and Branch 2 volume ({members.length} total network members, {totalConfirmedBv.toLocaleString()} total network BV).
                      </p>
                    </div>
                  </div>

                  <div className="grid sm:grid-cols-3 gap-6 py-4 border-y border-slate-200 sm:divide-x sm:divide-slate-200">
                    <div>
                      <p className="text-xs text-slate-500">Main ID Personal BV</p>
                      <p className="mt-1 text-2xl font-mono font-bold text-slate-900 tabular-nums">
                        {rootMember.personalBv.toLocaleString()} BV
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                        {mainIdSelfPurchases.filter((p) => p.status === 'confirmed').length} BV entry(ies)
                      </p>
                    </div>
                    <div className="sm:pl-6">
                      <p className="text-xs text-slate-500">Branch 1 Weekly BV</p>
                      <p className="mt-1 text-2xl font-mono font-bold text-slate-900 tabular-nums">
                        {rootMember.branch1ActiveBv.toLocaleString()} BV
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                        All-time: {rootMember.branch1TotalBv.toLocaleString()}
                      </p>
                    </div>
                    <div className="sm:pl-6">
                      <p className="text-xs text-slate-500">Branch 2 Weekly BV</p>
                      <p className="mt-1 text-2xl font-mono font-bold text-slate-900 tabular-nums">
                        {rootMember.branch2ActiveBv.toLocaleString()} BV
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                        All-time: {rootMember.branch2TotalBv.toLocaleString()}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-4 text-xs">
                    <div>
                      <span className="text-slate-600">This Week&apos;s BV Calculation: </span>
                      <span className="font-mono font-semibold text-emerald-800 tabular-nums">
                        12.5% × {rootPayout.matchedBv.toLocaleString()} BV = {settings.currencySymbol}
                        {rootPayout.payoutAmount.toLocaleString()}
                      </span>
                    </div>
                    <div className="font-mono text-slate-600 tabular-nums">
                      Carry-Forward: B1 {rootPayout.carryForwardBranch1.toLocaleString()} · B2{' '}
                      {rootPayout.carryForwardBranch2.toLocaleString()}
                    </div>
                  </div>
                </section>

                <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                  <div className="flex items-center gap-2">
                    <PlusCircle className="w-4 h-4 text-emerald-700" />
                    <h2 className="text-base font-semibold text-slate-900">
                      Add BV on Main ID
                    </h2>
                  </div>
                  <BvEntryBuilderForm
                    members={[rootMember]}
                    selectedMemberId={rootMember.id}
                    onChangeMemberId={() => undefined}
                    initialTarget="personal"
                    selfMemberId={rootMember.id}
                    onSubmit={onAdminLogBvEntry}
                    submitLabel="Add BV"
                  />
                </section>
              </div>

              <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
                  <h2 className="text-base font-semibold text-slate-900">
                    Main ID BV Entries ({mainIdSelfPurchases.length})
                  </h2>
                </div>
                {mainIdSelfPurchases.length === 0 ? (
                  <p className="p-8 text-center text-sm text-slate-500">
                    No BV entries recorded on your Main ID yet.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                        <tr>
                          <th className="py-3 px-4 font-medium">Date</th>
                          <th className="py-3 px-4 font-medium">Credited To</th>
                          <th className="py-3 px-4 font-medium text-right">BV</th>
                          <th className="py-3 px-4 font-medium">Note</th>
                          <th className="py-3 px-4 font-medium">Status</th>
                          <th className="py-3 px-4 font-medium text-right">Manage</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {mainIdSelfPurchases.map((p) => (
                          <tr key={p.id} className="hover:bg-slate-50">
                            <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                              {new Date(p.createdAt).toLocaleDateString()}
                            </td>
                            <td className="py-3 px-4 font-medium text-slate-900">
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
              </section>
            </div>
          )}

          {/* MEMBER TREE TAB */}
          {tab === 'tree' && (
            <BinaryTreeView
              allMembers={scopedMembers}
              initialRootId={rootMember?.id || scopedMembers[0]?.id || ''}
              onSelectProfile={(m) => setProfileMemberId(m.id)}
              onAddUnderMember={(uplineId, branch) => openAddMemberModal(uplineId, branch)}
              onAddBvForMember={(m) => openQuickBv(m.id)}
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
                          isSuperAdmin,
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
                  initialRootId={rootMember?.id || scopedMembers[0]?.id || ''}
                  onSelectProfile={(m) => setProfileMemberId(m.id)}
                  onAddUnderMember={(uplineId, branch) =>
                    openAddMemberModal(uplineId, branch)
                  }
                  onAddBvForMember={(m) => openQuickBv(m.id)}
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

              {/* Rank Rules & Payout Configuration */}
              <section className="lg:col-span-5 space-y-6">
                <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                  <div className="flex items-center gap-2">
                    <Award className="w-4 h-4 text-emerald-700" />
                    <h2 className="text-base font-semibold text-slate-900">
                      Rank Rules &amp; Calculation Type
                    </h2>
                  </div>

                  <div className="grid sm:grid-cols-2 gap-3 pb-4 border-b border-slate-200">
                    <div>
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
                    <div>
                      <label
                        htmlFor="currency-symbol-input"
                        className="block text-xs font-medium text-slate-700 mb-1"
                      >
                        Currency Symbol
                      </label>
                      <input
                        id="currency-symbol-input"
                        type="text"
                        value={settings.currencySymbol}
                        maxLength={6}
                        onChange={(e) =>
                          onUpdateSettings({ currencySymbol: e.target.value || '₹' })
                        }
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg font-mono"
                      />
                    </div>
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

                  {session.mode !== 'cloud' && (
                    <div className="pt-3 border-t border-slate-200 flex items-center justify-between gap-3">
                      <p className="text-xs text-slate-500">
                        Need multi-device cloud sync with Firebase?
                      </p>
                      <button
                        type="button"
                        onClick={onConnectCloud}
                        className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg whitespace-nowrap"
                      >
                        Connect Google Sync
                      </button>
                    </div>
                  )}
                </div>
              </section>
            </div>
          )}

          {/* MANAGE ADMINS TAB (Super Admin Only) */}
          {tab === 'admins' && isSuperAdmin && (
            <div className="grid lg:grid-cols-12 gap-6">
              <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-700" />
                  <h2 className="text-base font-semibold text-slate-900">
                    {editingSubAdmin ? `Edit Admin: ${editingSubAdmin.username}` : 'Add Delegated Admin'}
                  </h2>
                </div>
                <p className="text-xs text-slate-600">
                  Delegated admins can manage their scoped team tree, add BV, review BV Ledger entries, and rename their team app branding. Weekly Payouts, Products &amp; Ranks, Manage Admins, and Reset Starter Data stay exclusive to Super Admin.
                </p>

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
                  <div>
                    <label
                      htmlFor="subadmin-username"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      Admin Username
                    </label>
                    <input
                      id="subadmin-username"
                      type="text"
                      value={subAdminUsername}
                      onChange={(e) => setSubAdminUsername(e.target.value)}
                      disabled={Boolean(editingSubAdmin)}
                      placeholder="e.g. teamlead1"
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg disabled:bg-slate-100"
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
                      placeholder="e.g. Amina Admin"
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                      required
                    />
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

                  <div>
                    <label
                      htmlFor="subadmin-scope"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      Scoped Team Leader (Optional)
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

                  <div>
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

                  <div className="pt-2 flex justify-end gap-2">
                    {editingSubAdmin && (
                      <button
                        type="button"
                        onClick={resetSubAdminForm}
                        className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                      >
                        Cancel
                      </button>
                    )}
                    <button
                      type="submit"
                      className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg"
                    >
                      {editingSubAdmin ? 'Save Admin' : 'Create Admin'}
                    </button>
                  </div>
                </form>
              </section>

              <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
                  <h2 className="text-base font-semibold text-slate-900">
                    Delegated Admins ({subAdmins.length})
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
                          <th className="py-3 px-4 font-medium">Username</th>
                          <th className="py-3 px-4 font-medium">Name</th>
                          <th className="py-3 px-4 font-medium">Team Scope</th>
                          <th className="py-3 px-4 font-medium">App Name</th>
                          <th className="py-3 px-4 font-medium text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {subAdmins.map((sa) => {
                          const scopedRoot = sa.scopedMemberId
                            ? memberMap.get(sa.scopedMemberId)
                            : null;
                          return (
                            <tr key={sa.id} className="hover:bg-slate-50">
                              <td className="py-3 px-4 font-mono font-semibold text-emerald-700">
                                {sa.username}
                              </td>
                              <td className="py-3 px-4 font-medium text-slate-900">
                                {sa.displayName}
                              </td>
                              <td className="py-3 px-4 text-slate-600">
                                {scopedRoot
                                  ? `${scopedRoot.memberCode} · ${scopedRoot.name}`
                                  : 'Full Network'}
                              </td>
                              <td className="py-3 px-4 text-slate-700">{sa.appName}</td>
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
        showPayouts={isSuperAdmin}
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
      />

      {/* Add / Edit Member Modal */}
      <MemberFormModal
        open={memberModalOpen}
        editingMember={editingMember}
        availableUplines={scopedMembers}
        defaultUplineId={defaultUplineId}
        defaultBranch={defaultBranch}
        rankRules={rankRules}
        isAdmin={true}
        onClose={() => setMemberModalOpen(false)}
        onSubmitNew={onAddMember}
        onSubmitEdit={onUpdateMember}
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
        initialMemberId={qbMemberId || rootMember?.id || scopedMembers[0]?.id || ''}
        selfMemberId={rootMember?.id ?? null}
        title="Add BV"
        onClose={() => setQuickBvOpen(false)}
        onSubmit={onAdminLogBvEntry}
      />

      {/* Mobile Bottom Navigation */}
      <MobileBottomNav
        items={
          isSuperAdmin
            ? [
                {
                  id: 'overview',
                  label: 'Payouts',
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
                    tab === 'mainid' ||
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
