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
  Palette,
  Plus,
  PlusCircle,
  Receipt,
  RefreshCw,
  Search,
  SlidersHorizontal,
  TrendingUp,
  UserCheck,
  UserPlus,
  Users,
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
  RankRule,
  Settlement,
  SubAdmin,
} from '../types/business';
import type { MergeStats, WorkspacePayload } from '../utils/workspaceSync';
import {
  getBvTargetLabel,
  getDownlineMembers,
  getLeaderVolumeSummary,
  getRankMetric,
  resolveEffectiveAppName,
} from '../utils/treeLogic';
import { exportMembersDirectoryPdf, exportPurchasesReportPdf } from '../utils/pdfExport';
import { BinaryTreeView } from './BinaryTreeView';
import { MemberFormModal } from './MemberFormModal';
import { MemberProfileDrawer } from './MemberProfileDrawer';
import { MobileBottomNav } from './MobileBottomNav';
import { NoticeBoardView } from './NoticeBoardView';
import { BvEntryBuilderForm, QuickBvModal } from './QuickPurchaseModal';
import { SyncBackupModal } from './SyncBackupModal';
import { UpdateBvModal } from './UpdateBvModal';

type MemberTab = 'overview' | 'bv' | 'team' | 'ledger' | 'notices';

interface MemberWorkspaceProps {
  session: ActiveSession;
  allMembers: Member[];
  products: Product[];
  purchases: Purchase[];
  rankRules: RankRule[];
  notices: Notice[];
  settlements: Settlement[];
  settings: BusinessSettings;
  subAdmins: SubAdmin[];
  refreshing?: boolean;
  onRefresh?: () => Promise<void>;
  onImportMerge: (
    payload: Partial<WorkspacePayload>
  ) => Promise<{ ok: boolean; error?: string; stats?: MergeStats }>;
  onLogout: () => Promise<void>;
  onOpenThemeEditor: () => void;
  onChangePassword: (
    currentPassword: string,
    newPassword: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onLogBvEntry: (input: {
    memberId: string;
    creditTarget: BvCreditTarget;
    bv: number;
    notes?: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  onUpdateBvEntry: (
    purchaseId: string,
    updates: {
      bv: number;
      creditTarget: BvCreditTarget;
      status: 'confirmed' | 'rejected';
      notes: string;
    }
  ) => Promise<{ ok: boolean; error?: string }>;
  onUpdateMemberBvDirect: (input: {
    memberId: string;
    personalBv: number;
    branch1TotalBv: number;
    branch2TotalBv: number;
    branch1ActiveBv?: number;
    branch2ActiveBv?: number;
    propagateDiffToUplines: boolean;
  }) => Promise<{ ok: boolean; error?: string }>;
  onAddDownlineMember: (input: {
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
  onUpdateDownlineMember: (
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
    }
  ) => Promise<{ ok: boolean; error?: string }>;
}

export function MemberWorkspace({
  session,
  allMembers,
  products,
  purchases,
  rankRules,
  notices,
  settlements,
  settings,
  subAdmins,
  refreshing = false,
  onRefresh,
  onImportMerge,
  onLogout,
  onOpenThemeEditor,
  onChangePassword,
  onLogBvEntry,
  onUpdateBvEntry,
  onUpdateMemberBvDirect,
  onAddDownlineMember,
  onInsertMemberBetween,
  onUpdateDownlineMember,
}: MemberWorkspaceProps) {
  const [tab, setTab] = useState<MemberTab>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const currentMember = useMemo(
    () =>
      allMembers.find((m) => m.id === session.memberId) ??
      allMembers[1] ??
      allMembers[0] ??
      null,
    [allMembers, session.memberId]
  );

  const downline = useMemo(
    () => (currentMember ? getDownlineMembers(allMembers, currentMember.id) : []),
    [allMembers, currentMember]
  );

  // Scoped members under this leader's authority (self + downline)
  const teamScopeMembers = useMemo(
    () => (currentMember ? [currentMember, ...downline] : []),
    [currentMember, downline]
  );

  const teamScopeIdSet = useMemo(
    () => new Set(teamScopeMembers.map((m) => m.id)),
    [teamScopeMembers]
  );

  const ownPurchases = useMemo(
    () =>
      currentMember
        ? purchases.filter((p) => p.memberId === currentMember.id)
        : [],
    [currentMember, purchases]
  );

  const teamPurchases = useMemo(
    () => purchases.filter((p) => teamScopeIdSet.has(p.memberId)),
    [purchases, teamScopeIdSet]
  );

  const effectiveAppName = useMemo(
    () =>
      resolveEffectiveAppName({
        role: 'member',
        memberId: currentMember?.id ?? null,
        subAdmins,
        members: allMembers,
        globalAppName: settings.appName,
      }),
    [allMembers, currentMember?.id, settings.appName, subAdmins]
  );
  const brandInitial = effectiveAppName.charAt(0).toUpperCase() || 'H';

  const visibleNotices = useMemo(
    () => notices.filter((n) => n.category !== 'Payout'),
    [notices]
  );

  // BV target state (for inline tab & 1-click quick modal)
  const [bvMemberId, setBvMemberId] = useState(
    () => currentMember?.id || ''
  );
  const [quickBvOpen, setQuickBvOpen] = useState(false);
  const [qbMemberId, setQbMemberId] = useState('');

  // Team search, view mode, profile drawer, add/edit modal
  const [teamSearch, setTeamSearch] = useState('');
  const [teamViewMode, setTeamViewMode] = useState<'tree' | 'list'>('tree');
  const [profileMember, setProfileMember] = useState<Member | null>(null);
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<Member | null>(null);
  const [insertBetweenTarget, setInsertBetweenTarget] = useState<Member | null>(null);
  const [updateBvMemberId, setUpdateBvMemberId] = useState<string | null>(null);
  const [syncModalOpen, setSyncModalOpen] = useState(false);
  const [addDefaultUplineId, setAddDefaultUplineId] = useState(
    currentMember?.id || ''
  );
  const [addDefaultBranch, setAddDefaultBranch] = useState<BranchNumber>(1);

  // Team BV Ledger filters & Edit/Reject modal
  const [ledgerScopeFilter, setLedgerScopeFilter] = useState<'all' | 'self' | 'downline'>('all');
  const [ledgerSearch, setLedgerSearch] = useState('');
  const [editingBvEntry, setEditingBvEntry] = useState<Purchase | null>(null);
  const [editBvAmount, setEditBvAmount] = useState('');
  const [editBvTarget, setEditBvTarget] = useState<BvCreditTarget>('personal');
  const [editBvStatus, setEditBvStatus] = useState<'confirmed' | 'rejected'>('confirmed');
  const [editBvNotes, setEditBvNotes] = useState('');
  const [editBvError, setEditBvError] = useState<string | null>(null);

  // Change Password modal
  const [passwordModalOpen, setPasswordModalOpen] = useState(false);
  const [curPassword, setCurPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordMsg, setPasswordMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [passwordBusy, setPasswordBusy] = useState(false);

  if (!currentMember) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="bg-white border border-slate-200 rounded-xl p-8 max-w-md text-center space-y-4">
          <h1 className="text-lg font-semibold text-slate-900">
            Leader Profile Not Linked
          </h1>
          <p className="text-sm text-slate-600">
            No member record is currently associated with this session.
          </p>
          <button
            type="button"
            onClick={onLogout}
            className="px-4 py-2 text-sm font-semibold text-white bg-emerald-700 rounded-lg"
          >
            Back to Login
          </button>
        </div>
      </div>
    );
  }

  const teamSummary = getLeaderVolumeSummary(
    currentMember,
    downline.length,
    teamPurchases.filter((p) => p.status === 'confirmed').length
  );

  const nextRank = rankRules.find((r) => r.level > currentMember.rankLevel) ?? null;
  const currentMetric = getRankMetric(currentMember, settings.rankBasis);
  const rankProgressPct = nextRank
    ? Math.min(100, Math.round((currentMetric / Math.max(1, nextRank.minBv)) * 100))
    : 100;

  const selectedBvMember =
    teamScopeMembers.find((m) => m.id === bvMemberId) ?? currentMember;

  const filteredDownline = downline.filter((m) => {
    const q = teamSearch.trim().toLowerCase();
    if (!q) return true;
    return `${m.name} ${m.memberCode} ${m.mobile} ${m.place || ''} ${m.teamName} ${m.rankName}`
      .toLowerCase()
      .includes(q);
  });

  const filteredTeamEntries = teamPurchases.filter((p) => {
    if (ledgerScopeFilter === 'self' && p.memberId !== currentMember.id) return false;
    if (ledgerScopeFilter === 'downline' && p.memberId === currentMember.id) return false;
    const q = ledgerSearch.trim().toLowerCase();
    if (!q) return true;
    return `${p.memberName} ${p.memberCode} ${getBvTargetLabel(p.creditTarget)} ${p.productName} ${p.notes}`
      .toLowerCase()
      .includes(q);
  });

  const openAddDownlineModal = (uplineId?: string, branch: BranchNumber = 1) => {
    setEditingMember(null);
    setInsertBetweenTarget(null);
    setAddDefaultUplineId(uplineId || currentMember.id);
    setAddDefaultBranch(branch);
    setAddModalOpen(true);
  };

  const openEditDownlineModal = (member: Member) => {
    setEditingMember(member);
    setInsertBetweenTarget(null);
    setAddModalOpen(true);
  };

  const openInsertBetweenModal = (targetChild: Member) => {
    setEditingMember(null);
    setInsertBetweenTarget(targetChild);
    setAddModalOpen(true);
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
    const res = await onUpdateBvEntry(editingBvEntry.id, {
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

  const openLeaderQuickBv = (memberId?: string) => {
    setQbMemberId(memberId || currentMember.id);
    setQuickBvOpen(true);
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordMsg(null);
    if (newPassword.trim().length < 4 || newPassword.trim().length > 12) {
      setPasswordMsg({ ok: false, text: 'New password must be 4 to 12 characters.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordMsg({ ok: false, text: 'New passwords do not match.' });
      return;
    }
    setPasswordBusy(true);
    try {
      const res = await onChangePassword(curPassword, newPassword);
      if (res.ok) {
        setCurPassword('');
        setNewPassword('');
        setConfirmPassword('');
        setPasswordMsg({ ok: true, text: 'Password updated. Use your new password next time you sign in.' });
      } else {
        setPasswordMsg({ ok: false, text: res.error || 'Could not update password.' });
      }
    } finally {
      setPasswordBusy(false);
    }
  };

  const navItems: Array<{ id: MemberTab; label: string; icon: React.ReactNode }> = [
    { id: 'overview', label: 'My Overview', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'bv', label: 'Log BV', icon: <PlusCircle className="w-4 h-4" /> },
    { id: 'team', label: 'My Team & Tree', icon: <Users className="w-4 h-4" /> },
    { id: 'ledger', label: 'BV Ledger', icon: <Receipt className="w-4 h-4" /> },
    { id: 'notices', label: 'Notice Board', icon: <Bell className="w-4 h-4" /> },
  ];

  const activeNavLabel = navItems.find((n) => n.id === tab)?.label ?? 'My Overview';

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop Sidebar */}
      <aside
        data-app-sidebar="true"
        className="hidden lg:flex w-64 shrink-0 bg-slate-900 text-slate-100 flex-col justify-between border-r border-slate-800"
      >
        <div>
          <div className="px-6 py-5 border-b border-slate-800 flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center font-display font-bold text-sm shrink-0">
              {brandInitial}
            </div>
            <div className="min-w-0">
              <p className="font-display font-bold text-base text-white leading-tight truncate">
                {effectiveAppName}
              </p>
              <p className="text-xs text-slate-400">Leader Portal</p>
            </div>
          </div>

          <nav className="p-4 space-y-1" aria-label="Leader navigation">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`w-full px-3.5 py-2.5 text-sm font-medium rounded-lg flex items-center gap-3 transition-colors whitespace-nowrap ${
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

        <div className="p-4 border-t border-slate-800 space-y-2">
          <div className="px-2 pb-1">
            <p className="text-xs font-mono text-emerald-400">{currentMember.memberCode}</p>
            <p className="text-xs font-medium text-white truncate mt-0.5">
              {currentMember.name}
            </p>
            <p className="text-xs text-slate-400 truncate">{currentMember.rankName}</p>
          </div>
          <button
            type="button"
            onClick={() => setSyncModalOpen(true)}
            className="w-full px-3 py-2 text-xs font-medium text-slate-300 hover:text-white hover:bg-slate-800 rounded-lg flex items-center gap-2 transition-colors"
          >
            <Cloud className="w-3.5 h-3.5" />
            Sync &amp; Backup
          </button>
          <button
            type="button"
            onClick={onOpenThemeEditor}
            className="w-full px-3 py-2 text-xs font-medium text-slate-300 hover:text-white hover:bg-slate-800 rounded-lg flex items-center gap-2 transition-colors"
          >
            <Palette className="w-3.5 h-3.5" />
            Theme
          </button>
          <button
            type="button"
            onClick={() => {
              setPasswordMsg(null);
              setPasswordModalOpen(true);
            }}
            className="w-full px-3 py-2 text-xs font-medium text-slate-300 hover:text-white hover:bg-slate-800 rounded-lg flex items-center gap-2 transition-colors"
          >
            <KeyRound className="w-3.5 h-3.5" />
            Change Password
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="w-full px-3 py-2 text-xs font-medium text-slate-300 hover:text-white hover:bg-slate-800 rounded-lg flex items-center gap-2 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-64 bg-slate-900 text-slate-100 h-full p-4 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between pb-4 border-b border-slate-800">
                <span className="font-display font-bold text-white truncate">
                  {effectiveAppName} · {currentMember.memberCode}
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
                className="w-full px-3 py-2 text-xs font-medium text-slate-300 hover:text-white flex items-center gap-2"
              >
                <Cloud className="w-3.5 h-3.5" />
                Sync &amp; Backup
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
                  setMobileMenuOpen(false);
                  setPasswordMsg(null);
                  setPasswordModalOpen(true);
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
                {currentMember.memberCode} / {activeNavLabel}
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
              onClick={() => openAddDownlineModal(currentMember.id, 1)}
              className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg flex items-center gap-1.5 whitespace-nowrap"
            >
              <UserPlus className="w-3.5 h-3.5 text-emerald-700" />
              <span className="sm:hidden">Member</span>
              <span className="hidden sm:inline">Add Team Member</span>
            </button>
            <button
              type="button"
              onClick={() => openLeaderQuickBv(currentMember.id)}
              className="px-3 sm:px-3.5 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg flex items-center gap-1.5 whitespace-nowrap"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              <span className="sm:hidden">Add BV</span>
              <span className="hidden sm:inline">Log BV</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 pb-20 lg:pb-6 max-w-7xl w-full mx-auto space-y-6">
          {session.mode !== 'cloud' && (
            <div
              role="alert"
              className="bg-amber-50 border border-amber-300 rounded-xl px-4 py-3 flex items-center gap-2 text-xs text-amber-950"
            >
              <Cloud className="w-4 h-4 text-amber-700 shrink-0" />
              <span>
                <strong>Offline (This Device Only):</strong> Sign out and tap <strong>Connect Firebase Cloud (Google)</strong> so people you add appear live on all phones.
              </span>
            </div>
          )}
          {/* OVERVIEW */}
          {tab === 'overview' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs text-slate-500">Current Rank</p>
                    <Award className="w-4 h-4 text-emerald-700 shrink-0" />
                  </div>
                  <p className="mt-1.5 text-lg font-bold text-slate-900">
                    {currentMember.rankName}
                  </p>
                  <p className="mt-1 text-xs text-slate-500 tabular-nums">
                    {nextRank
                      ? `Next: ${nextRank.name} at ${nextRank.minBv.toLocaleString('en-IN')} GBV (${currentMetric.toLocaleString('en-IN')} current)`
                      : 'Top configured rank reached'}
                  </p>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs text-slate-500">Personal BV</p>
                    <UserCheck className="w-4 h-4 text-emerald-700 shrink-0" />
                  </div>
                  <p className="mt-1.5 text-2xl font-mono font-bold text-slate-900 tabular-nums">
                    {currentMember.personalBv.toLocaleString()} BV
                  </p>
                  <p className="mt-1 text-xs text-slate-500 tabular-nums">
                    {ownPurchases.filter((p) => p.status === 'confirmed').length} self BV entry(ies)
                  </p>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs text-slate-500">Branch 1 Active BV</p>
                    <ArrowDownLeft className="w-4 h-4 text-emerald-700 shrink-0" />
                  </div>
                  <p className="mt-1.5 text-2xl font-mono font-bold text-slate-900 tabular-nums">
                    {currentMember.branch1ActiveBv.toLocaleString()} BV
                  </p>
                  <p className="mt-1 text-xs text-slate-500 tabular-nums">
                    Lifetime: {currentMember.branch1TotalBv.toLocaleString()} BV
                  </p>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs text-slate-500">Branch 2 Active BV</p>
                    <ArrowDownRight className="w-4 h-4 text-indigo-700 shrink-0" />
                  </div>
                  <p className="mt-1.5 text-2xl font-mono font-bold text-slate-900 tabular-nums">
                    {currentMember.branch2ActiveBv.toLocaleString()} BV
                  </p>
                  <p className="mt-1 text-xs text-slate-500 tabular-nums">
                    Lifetime: {currentMember.branch2TotalBv.toLocaleString()} BV
                  </p>
                </div>
              </div>

              {/* 1-Click Quick Actions Strip */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <button
                  type="button"
                  onClick={() => openLeaderQuickBv(currentMember.id)}
                  className="p-3 sm:p-3.5 bg-white border border-slate-200 hover:border-emerald-300 hover:bg-emerald-50/40 rounded-xl text-left flex items-center gap-2.5 sm:gap-3 transition-colors"
                >
                  <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                    <PlusCircle className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 truncate">Add BV</p>
                    <p className="text-[11px] text-slate-500 truncate">Branch 1, Main ID, or Branch 2</p>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => openAddDownlineModal(currentMember.id, 1)}
                  className="p-3 sm:p-3.5 bg-white border border-slate-200 hover:border-emerald-300 hover:bg-emerald-50/40 rounded-xl text-left flex items-center gap-2.5 sm:gap-3 transition-colors"
                >
                  <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                    <UserPlus className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 truncate">Add Member</p>
                    <p className="text-[11px] text-slate-500 truncate">Place B1 or B2</p>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setUpdateBvMemberId(currentMember.id)}
                  className="p-3 sm:p-3.5 bg-white border border-slate-200 hover:border-emerald-300 hover:bg-emerald-50/40 rounded-xl text-left flex items-center gap-2.5 sm:gap-3 transition-colors"
                >
                  <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
                    <SlidersHorizontal className="w-4 h-4 text-emerald-700" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 truncate">Update BV</p>
                    <p className="text-[11px] text-slate-500 truncate">Edit self or team BV</p>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setTab('ledger')}
                  className="p-3 sm:p-3.5 bg-white border border-slate-200 hover:border-emerald-300 hover:bg-emerald-50/40 rounded-xl text-left flex items-center gap-2.5 sm:gap-3 transition-colors"
                >
                  <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
                    <Receipt className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 truncate">BV Ledger</p>
                    <p className="text-[11px] text-slate-500 truncate">{teamPurchases.length} entries</p>
                  </div>
                </button>
              </div>

              <div className="grid lg:grid-cols-12 gap-6">
                <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
                  <div>
                    <h2 className="text-base font-semibold text-slate-900">
                      Branch Volume &amp; Team Summary
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Live Branch 1 and Branch 2 volume and downline activity across your team.
                    </p>
                  </div>
                  <div className="grid sm:grid-cols-3 gap-6 py-4 border-y border-slate-200 sm:divide-x sm:divide-slate-200">
                    <div>
                      <p className="text-xs text-emerald-800 font-medium">Matched Active BV</p>
                      <p className="mt-1 text-2xl font-mono font-bold text-emerald-800 tabular-nums">
                        {teamSummary.matchedActiveBv.toLocaleString()} BV
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                        Smaller of Branch 1 &amp; 2
                      </p>
                    </div>
                    <div className="sm:pl-6">
                      <p className="text-xs text-slate-500">Team Size Under You</p>
                      <p className="mt-1 text-2xl font-mono font-bold text-slate-900 tabular-nums">
                        {teamSummary.downlineCount.toLocaleString()}
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5">Direct &amp; downline members</p>
                    </div>
                    <div className="sm:pl-6">
                      <p className="text-xs text-slate-500">Confirmed BV Entries</p>
                      <p className="mt-1 text-2xl font-mono font-bold text-slate-900 tabular-nums">
                        {teamSummary.confirmedTeamOrders.toLocaleString()}
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5">Self + downline</p>
                    </div>
                  </div>
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="text-slate-600">
                        Rank:{' '}
                        <strong className="text-slate-900">
                          {currentMember.rankName} (Level {currentMember.rankLevel})
                        </strong>
                      </span>
                      <span className="font-mono text-slate-700 tabular-nums">
                        {nextRank
                          ? `${currentMetric.toLocaleString('en-IN')} / ${nextRank.minBv.toLocaleString('en-IN')} GBV for ${nextRank.name}`
                          : `${currentMetric.toLocaleString('en-IN')} GBV · Top Rank`}
                      </span>
                    </div>
                    <div
                      className="w-full h-2 bg-slate-100 rounded-full overflow-hidden"
                      aria-label={`Rank progress ${rankProgressPct}%`}
                    >
                      <div
                        className="h-full bg-emerald-600 rounded-full transition-all"
                        style={{ width: `${rankProgressPct}%` }}
                      />
                    </div>
                  </div>
                </section>

                <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-base font-semibold text-slate-900">
                      Latest Notice
                    </h2>
                    <button
                      type="button"
                      onClick={() => setTab('notices')}
                      className="text-xs font-medium text-emerald-700 hover:underline"
                    >
                      View All
                    </button>
                  </div>
                  {visibleNotices[0] ? (
                    <div className="space-y-2">
                      <p className="text-xs text-emerald-700 font-medium">
                        {visibleNotices[0].category} ·{' '}
                        {new Date(visibleNotices[0].createdAt).toLocaleDateString()}
                      </p>
                      <h3 className="text-sm font-semibold text-slate-900">
                        {visibleNotices[0].title}
                      </h3>
                      <p className="text-xs text-slate-600 leading-relaxed line-clamp-4">
                        {visibleNotices[0].body}
                      </p>
                    </div>
                  ) : (
                    <p className="text-sm text-slate-500">No announcements posted yet.</p>
                  )}
                </section>
              </div>
            </div>
          )}

          {/* LOG BV (SELF OR ANY TEAM MEMBER UNDER LEADER) */}
          {tab === 'bv' && (
            <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 max-w-3xl space-y-5">
              <div>
                <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-emerald-700" />
                  Log BV
                </h2>
                <p className="text-sm text-slate-600 mt-0.5">
                  Select any member (including yourself), choose Branch 1, Main ID (Personal), or Branch 2, and enter BV directly. You can credit your own Branch 1 or Branch 2 even without downline members under that branch.
                </p>
              </div>
              <BvEntryBuilderForm
                members={teamScopeMembers}
                selectedMemberId={selectedBvMember.id}
                onChangeMemberId={setBvMemberId}
                selfMemberId={currentMember.id}
                onSubmit={onLogBvEntry}
                submitLabel="Log BV"
              />
            </section>
          )}

          {/* MY TEAM & TREE (FULL LEADER AUTHORITY OVER DOWNLINE) */}
          {tab === 'team' && (
            <div className="space-y-5">
              <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
                <div className="relative flex-1 min-w-[240px]">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    aria-label="Search my team"
                    value={teamSearch}
                    onChange={(e) => setTeamSearch(e.target.value)}
                    placeholder="Search downline by name, ID, mobile, place, team, or rank..."
                    className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                    <button
                      type="button"
                      onClick={() => setTeamViewMode('tree')}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 ${
                        teamViewMode === 'tree'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600'
                      }`}
                    >
                      Tree View
                    </button>
                    <button
                      type="button"
                      onClick={() => setTeamViewMode('list')}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 ${
                        teamViewMode === 'list'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600'
                      }`}
                    >
                      List ({filteredDownline.length})
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      exportMembersDirectoryPdf(
                        teamScopeMembers,
                        `Team Under ${currentMember.memberCode}`,
                        settings,
                        false,
                        effectiveAppName
                      )
                    }
                    className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <FileDown className="w-3.5 h-3.5" />
                    Export Team PDF
                  </button>

                  <button
                    type="button"
                    onClick={() => openAddDownlineModal(currentMember.id, 1)}
                    className="px-3.5 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Under Team
                  </button>
                </div>
              </div>

              {teamViewMode === 'tree' ? (
                <BinaryTreeView
                  allMembers={teamScopeMembers}
                  initialRootId={currentMember.id}
                  onSelectProfile={(m) => setProfileMember(m)}
                  onAddUnderMember={(uplineId, branch) => openAddDownlineModal(uplineId, branch)}
                  onAddBvForMember={(m) => openLeaderQuickBv(m.id)}
                  onUpdateBvForMember={(m) => setUpdateBvMemberId(m.id)}
                  onInsertBetween={(child) => openInsertBetweenModal(child)}
                />
              ) : (
                <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                  {filteredDownline.length === 0 ? (
                    <p className="p-8 text-center text-sm text-slate-500">
                      No downline members found under your team yet.
                    </p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                          <tr>
                            <th className="py-3 px-4 font-medium">ID</th>
                            <th className="py-3 px-4 font-medium">Name &amp; Mobile</th>
                            <th className="py-3 px-4 font-medium">Branch</th>
                            <th className="py-3 px-4 font-medium">Rank</th>
                            <th className="py-3 px-4 font-medium text-right">B1 BV</th>
                            <th className="py-3 px-4 font-medium text-right">B2 BV</th>
                            <th className="py-3 px-4 font-medium text-right">Personal BV</th>
                            <th className="py-3 px-4 font-medium text-right">Manage</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200">
                          {filteredDownline.map((m) => (
                            <tr key={m.id} className="hover:bg-slate-50">
                              <td className="py-3 px-4 font-mono font-semibold text-emerald-700">
                                {m.memberCode}
                              </td>
                              <td className="py-3 px-4">
                                <button
                                  type="button"
                                  onClick={() => setProfileMember(m)}
                                  className="font-semibold text-slate-900 hover:underline text-left"
                                >
                                  {m.name}
                                </button>
                                <div className="text-slate-500 font-mono">
                                  {m.mobile}
                                  {m.place ? ` · ${m.place}` : ''}
                                </div>
                              </td>
                              <td className="py-3 px-4">Branch {m.uplineBranch}</td>
                              <td className="py-3 px-4 font-medium">{m.rankName}</td>
                              <td className="py-3 px-4 text-right font-mono tabular-nums">
                                {m.branch1TotalBv.toLocaleString()}
                              </td>
                              <td className="py-3 px-4 text-right font-mono tabular-nums">
                                {m.branch2TotalBv.toLocaleString()}
                              </td>
                              <td className="py-3 px-4 text-right font-mono tabular-nums">
                                {m.personalBv.toLocaleString()}
                              </td>
                              <td className="py-3 px-4 text-right whitespace-nowrap">
                                  <div className="inline-flex items-center gap-2">
                                    <button
                                      type="button"
                                      onClick={() => openLeaderQuickBv(m.id)}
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
                                      <SlidersHorizontal className="w-3 h-3 text-emerald-700" />
                                      Update BV
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setProfileMember(m)}
                                      className="text-emerald-700 hover:underline font-medium"
                                    >
                                      Profile
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => openEditDownlineModal(m)}
                                      className="text-slate-600 hover:text-slate-900 font-medium"
                                    >
                                      Edit
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                </div>
              )}
            </div>
          )}

          {/* TEAM BV LEDGER */}
          {tab === 'ledger' && (
            <div className="space-y-5">
              <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[260px]">
                  <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                    {([
                      { id: 'all', label: `All Team (${teamPurchases.length})` },
                      { id: 'self', label: `My Self BV (${ownPurchases.length})` },
                      { id: 'downline', label: 'Downline' },
                    ] as const).map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setLedgerScopeFilter(item.id)}
                        className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 ${
                          ledgerScopeFilter === item.id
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
                      value={ledgerSearch}
                      onChange={(e) => setLedgerSearch(e.target.value)}
                      placeholder="Filter by member, ID, branch, or note..."
                      className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      exportPurchasesReportPdf(
                        filteredTeamEntries,
                        `BV Ledger · ${currentMember.memberCode}`,
                        settings,
                        effectiveAppName
                      )
                    }
                    className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <FileDown className="w-3.5 h-3.5" />
                    Export BV PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab('bv')}
                    className="px-3.5 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg whitespace-nowrap"
                  >
                    Log BV
                  </button>
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                {filteredTeamEntries.length === 0 ? (
                  <p className="p-8 text-center text-sm text-slate-500">
                    No BV entries found under your team yet.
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
                        {filteredTeamEntries.map((p) => (
                          <tr key={p.id} className="hover:bg-slate-50">
                            <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                              {new Date(p.createdAt).toLocaleDateString()}
                            </td>
                            <td className="py-3 px-4">
                              <span className="font-mono font-semibold text-emerald-700">
                                {p.memberCode}
                              </span>{' '}
                              <span className="font-medium text-slate-900">{p.memberName}</span>
                            </td>
                            <td className="py-3 px-4 font-medium text-slate-800">
                              {getBvTargetLabel(p.creditTarget)}
                            </td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-emerald-700">
                              +{p.totalBv.toLocaleString()} BV
                            </td>
                            <td className="py-3 px-4 text-slate-600">
                              {p.notes || '—'}
                            </td>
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

          {/* NOTICE BOARD */}
          {tab === 'notices' && (
            <NoticeBoardView
              notices={visibleNotices}
              isAdmin={false}
              onSaveNotice={async () => ({ ok: false })}
              onDeleteNotice={async () => undefined}
            />
          )}
        </main>
      </div>

      <MemberProfileDrawer
        member={profileMember}
        allMembers={teamScopeMembers}
        purchases={purchases}
        settings={settings}
        canEdit={Boolean(profileMember && profileMember.id !== currentMember.id)}
        showPayouts={false}
        appName={effectiveAppName}
        onClose={() => setProfileMember(null)}
        onSelectMember={(m) => setProfileMember(m)}
        onEditMember={(m) => {
          setProfileMember(null);
          openEditDownlineModal(m);
        }}
        onAddBv={(m) => {
          setProfileMember(null);
          openLeaderQuickBv(m.id);
        }}
        onUpdateBv={(m) => {
          setProfileMember(null);
          setUpdateBvMemberId(m.id);
        }}
        onInsertBetween={(m) => {
          setProfileMember(null);
          openInsertBetweenModal(m);
        }}
      />

      <QuickBvModal
        open={quickBvOpen}
        members={teamScopeMembers}
        initialMemberId={qbMemberId || currentMember.id}
        selfMemberId={currentMember.id}
        title="Add BV for Self or Team"
        onClose={() => setQuickBvOpen(false)}
        onSubmit={onLogBvEntry}
      />

      <UpdateBvModal
        open={Boolean(updateBvMemberId)}
        members={teamScopeMembers}
        initialMemberId={updateBvMemberId || currentMember.id}
        selfMemberId={currentMember.id}
        onClose={() => setUpdateBvMemberId(null)}
        onSubmit={onUpdateMemberBvDirect}
      />

      <SyncBackupModal
        open={syncModalOpen}
        mode={session.mode === 'cloud' ? 'cloud' : 'local'}
        canSyncCloud={false}
        isSuperAdmin={false}
        localMemberCount={allMembers.length}
        currentData={{
          members: allMembers,
          products,
          purchases,
          rankRules,
          notices,
          settlements,
          settings,
          subAdmins,
        }}
        onClose={() => setSyncModalOpen(false)}
        onImportMerge={onImportMerge}
      />

      <MobileBottomNav
        items={[
          {
            id: 'overview',
            label: 'Home',
            icon: <LayoutDashboard className="w-4 h-4" />,
            active: tab === 'overview',
            onClick: () => setTab('overview'),
          },
          {
            id: 'team',
            label: 'Tree',
            icon: <GitBranch className="w-4 h-4" />,
            active: tab === 'team',
            onClick: () => setTab('team'),
          },
          {
            id: 'add-bv',
            label: 'Add BV',
            icon: <PlusCircle className="w-4 h-4" />,
            active: quickBvOpen || tab === 'bv',
            primary: true,
            onClick: () => openLeaderQuickBv(currentMember.id),
          },
          {
            id: 'ledger',
            label: 'BV Ledger',
            icon: <Receipt className="w-4 h-4" />,
            active: tab === 'ledger',
            onClick: () => setTab('ledger'),
          },
          {
            id: 'more',
            label: 'More',
            icon: <Menu className="w-4 h-4" />,
            active: mobileMenuOpen || tab === 'notices',
            onClick: () => setMobileMenuOpen(true),
          },
        ]}
      />

      <MemberFormModal
        open={addModalOpen}
        editingMember={editingMember}
        insertBetweenTarget={insertBetweenTarget}
        availableUplines={teamScopeMembers}
        defaultUplineId={addDefaultUplineId}
        defaultBranch={addDefaultBranch}
        rankRules={rankRules}
        isAdmin={false}
        onClose={() => {
          setAddModalOpen(false);
          setEditingMember(null);
          setInsertBetweenTarget(null);
        }}
        onSubmitNew={onAddDownlineMember}
        onSubmitEdit={onUpdateDownlineMember}
        onSubmitInsertBetween={onInsertMemberBetween}
      />

      {/* Leader Edit / Reject BV Entry Modal */}
      {editingBvEntry && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Manage Team BV Entry"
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
              {editBvError && (
                <p role="alert" className="text-xs text-red-600">
                  {editBvError}
                </p>
              )}
              <p className="text-xs text-slate-600">
                {editingBvEntry.memberCode} · {editingBvEntry.memberName}
              </p>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="leader-edit-bv-amount"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    BV Amount
                  </label>
                  <input
                    id="leader-edit-bv-amount"
                    type="number"
                    min={1}
                    step="any"
                    value={editBvAmount}
                    onChange={(e) => setEditBvAmount(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                    required
                  />
                </div>
                <div>
                  <label
                    htmlFor="leader-edit-bv-target"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Credited To
                  </label>
                  <select
                    id="leader-edit-bv-target"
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
                  htmlFor="leader-edit-bv-status"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Status
                </label>
                <select
                  id="leader-edit-bv-status"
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
                  htmlFor="leader-edit-bv-notes"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Leader Note
                </label>
                <input
                  id="leader-edit-bv-notes"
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

      {/* Leader Change Password Modal */}
      {passwordModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Change Leader Password"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
        >
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">
                Change Password ({currentMember.memberCode})
              </h3>
              <button
                type="button"
                onClick={() => setPasswordModalOpen(false)}
                aria-label="Close password modal"
                className="p-1.5 text-slate-500 hover:text-slate-900"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handlePasswordSubmit} className="p-6 space-y-4">
              {passwordMsg && (
                <div
                  role="alert"
                  className={`p-3 rounded-lg text-xs border ${
                    passwordMsg.ok
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : 'bg-red-50 border-red-200 text-red-700'
                  }`}
                >
                  {passwordMsg.text}
                </div>
              )}

              <div>
                <label
                  htmlFor="leader-cur-pass"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Current Password
                </label>
                <input
                  id="leader-cur-pass"
                  type="password"
                  value={curPassword}
                  onChange={(e) => setCurPassword(e.target.value)}
                  placeholder="Enter current password"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  required
                />
              </div>

              <div>
                <label
                  htmlFor="leader-new-pass"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  New Password (4–12 characters)
                </label>
                <input
                  id="leader-new-pass"
                  type="password"
                  minLength={4}
                  maxLength={12}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Enter new password"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  required
                />
              </div>

              <div>
                <label
                  htmlFor="leader-confirm-pass"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Confirm New Password
                </label>
                <input
                  id="leader-confirm-pass"
                  type="password"
                  minLength={4}
                  maxLength={12}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter new password"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  required
                />
              </div>

              <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPasswordModalOpen(false)}
                  className="px-4 py-2 text-sm text-slate-700 border border-slate-300 rounded-lg"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={passwordBusy}
                  className="px-4 py-2 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg"
                >
                  {passwordBusy ? 'Updating...' : 'Save Password'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
