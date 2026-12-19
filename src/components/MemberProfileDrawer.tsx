import React, { useEffect, useMemo, useState } from 'react';
import { Eye, EyeOff, FileDown, GitCommitHorizontal, KeyRound, Pencil, PlusCircle, Receipt, SlidersHorizontal, TrendingUp, Users, X } from 'lucide-react';
import type { BusinessSettings, Member, Purchase } from '../types/business';
import { computeBranchVolumeSummary, getBvTargetLabel, getDownlineMembers } from '../utils/treeLogic';
import { exportMemberProfilePdf } from '../utils/pdfExport';

interface MemberProfileDrawerProps {
  member: Member | null;
  allMembers: Member[];
  purchases: Purchase[];
  settings: BusinessSettings;
  canEdit: boolean;
  showPayouts?: boolean;
  appName?: string;
  onClose: () => void;
  onSelectMember: (member: Member) => void;
  onEditMember: (member: Member) => void;
  onAddBv?: (member: Member) => void;
  onUpdateBv?: (member: Member) => void;
  onInsertBetween?: (member: Member) => void;
}

export function MemberProfileDrawer({
  member,
  allMembers,
  purchases,
  settings,
  canEdit,
  appName,
  onClose,
  onSelectMember,
  onEditMember,
  onAddBv,
  onUpdateBv,
  onInsertBetween,
}: MemberProfileDrawerProps) {
  const [teamBranchFilter, setTeamBranchFilter] = useState<'all' | '1' | '2'>('all');
  const [showMemberPass, setShowMemberPass] = useState(false);

  useEffect(() => {
    setShowMemberPass(false);
  }, [member?.id]);

  const upline = useMemo(
    () => (member?.uplineId ? allMembers.find((m) => m.id === member.uplineId) ?? null : null),
    [allMembers, member]
  );

  const memberPurchases = useMemo(
    () => (member ? purchases.filter((p) => p.memberId === member.id) : []),
    [member, purchases]
  );

  const downline = useMemo(
    () => (member ? getDownlineMembers(allMembers, member.id) : []),
    [allMembers, member]
  );

  const filteredDownline = useMemo(() => {
    if (!member) return [];
    if (teamBranchFilter === 'all') return downline;
    const targetBranch = teamBranchFilter === '1' ? 1 : 2;
    const directOnBranch = allMembers.filter(
      (m) => m.uplineId === member.id && m.uplineBranch === targetBranch
    );
    const branchIds = new Set<string>();
    for (const d of directOnBranch) {
      branchIds.add(d.id);
      for (const sub of getDownlineMembers(allMembers, d.id)) {
        branchIds.add(sub.id);
      }
    }
    return downline.filter((d) => branchIds.has(d.id));
  }, [allMembers, downline, member, teamBranchFilter]);

  if (!member) return null;

  const volume = computeBranchVolumeSummary(
    member.branch1ActiveBv,
    member.branch2ActiveBv
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Member profile for ${member.name}`}
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/40"
    >
      <div className="w-full max-w-2xl bg-white h-full overflow-y-auto border-l border-slate-200 flex flex-col">
        <div className="sticky top-0 z-10 bg-white border-b border-slate-200 px-5 sm:px-6 py-4 flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-mono text-emerald-700 tabular-nums">
              {member.memberCode} · {member.teamName}
              {member.place ? ` · ${member.place}` : ''}
            </p>
            <h2 className="text-xl font-bold text-slate-900 mt-0.5 truncate">{member.name}</h2>
            <p className="text-xs text-slate-500 mt-1">
              Mobile {member.mobile} · {member.rankName} (Level {member.rankLevel})
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onAddBv && (
              <button
                type="button"
                onClick={() => onAddBv(member)}
                className="px-3 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap"
              >
                <PlusCircle className="w-3.5 h-3.5" />
                Add BV
              </button>
            )}
            {onUpdateBv && (
              <button
                type="button"
                onClick={() => onUpdateBv(member)}
                className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap"
              >
                <SlidersHorizontal className="w-3.5 h-3.5 text-emerald-700" />
                Update BV
              </button>
            )}
            {onInsertBetween && canEdit && member.uplineId !== null && (
              <button
                type="button"
                onClick={() => onInsertBetween(member)}
                className="px-3 py-2 text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 hover:bg-amber-100 rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap"
              >
                <GitCommitHorizontal className="w-3.5 h-3.5" />
                Insert Between
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                exportMemberProfilePdf(
                  member,
                  allMembers,
                  memberPurchases,
                  downline,
                  settings,
                  false,
                  appName
                )
              }
              className="px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap"
            >
              <FileDown className="w-3.5 h-3.5" />
              Export PDF
            </button>
            {canEdit && (
              <button
                type="button"
                onClick={() => onEditMember(member)}
                className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap"
              >
                <Pencil className="w-3.5 h-3.5" />
                Edit
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close profile drawer"
              className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-5 sm:p-6 space-y-6">
          {/* Upline & Remarks */}
          <div className="grid sm:grid-cols-2 gap-4 pb-5 border-b border-slate-200">
            <div>
              <p className="text-xs text-slate-500">Upline &amp; Placement</p>
              {upline ? (
                <button
                  type="button"
                  onClick={() => onSelectMember(upline)}
                  className="mt-1 text-sm font-semibold text-emerald-700 hover:underline text-left"
                >
                  {upline.name} ({upline.memberCode}) · Branch {member.uplineBranch}
                </button>
              ) : (
                <p className="mt-1 text-sm font-semibold text-slate-900">
                  Top Root ID (Main ID)
                </p>
              )}
            </div>
            <div>
              <p className="text-xs text-slate-500">Place / Location</p>
              <p className="mt-1 text-sm text-slate-700">
                {member.place || 'Not specified'}
              </p>
            </div>
            <div className="sm:col-span-2">
              <p className="text-xs text-slate-500">Remarks</p>
              <p className="mt-1 text-sm text-slate-700">
                {member.remarks || 'No remarks recorded'}
              </p>
            </div>
            {canEdit && member.id !== settings.rootMemberId && (
              <div className="sm:col-span-2 p-3 bg-slate-50 border border-slate-200 rounded-lg flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs text-slate-600">
                  <KeyRound className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                  <span>
                    Login:{' '}
                    <strong className="font-mono text-slate-900">{member.memberCode}</strong>{' '}
                    or <strong className="font-mono text-slate-900">{member.mobile}</strong>
                  </span>
                </div>
                <div className="flex items-center gap-2 text-xs">
                  <span className="text-slate-500">Password:</span>
                  <span className="font-mono font-semibold text-slate-900">
                    {showMemberPass ? member.pinCode : '••••••••••'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowMemberPass((v) => !v)}
                    aria-label={showMemberPass ? 'Hide member login password' : 'Show member login password'}
                    className="p-1 text-slate-500 hover:text-slate-900 rounded"
                  >
                    {showMemberPass ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Branch BV Metrics */}
          <div>
            <h3 className="text-sm font-semibold text-slate-900 mb-3 flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-emerald-700" />
              Branch Business Volume
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg">
                <p className="text-xs text-slate-500">Branch 1 Total</p>
                <p className="mt-1 text-base font-mono font-semibold text-slate-900 tabular-nums">
                  {member.branch1TotalBv.toLocaleString()}
                </p>
                <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                  Active: {member.branch1ActiveBv.toLocaleString()}
                </p>
              </div>
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg">
                <p className="text-xs text-slate-500">Branch 2 Total</p>
                <p className="mt-1 text-base font-mono font-semibold text-slate-900 tabular-nums">
                  {member.branch2TotalBv.toLocaleString()}
                </p>
                <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                  Active: {member.branch2ActiveBv.toLocaleString()}
                </p>
              </div>
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg">
                <p className="text-xs text-slate-500">Personal BV</p>
                <p className="mt-1 text-base font-mono font-semibold text-slate-900 tabular-nums">
                  {member.personalBv.toLocaleString()}
                </p>
                <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                  {memberPurchases.filter((p) => p.status === 'confirmed').length} BV entry(ies)
                </p>
              </div>
              <div className="p-3.5 bg-emerald-50/70 border border-emerald-200 rounded-lg">
                <p className="text-xs text-emerald-800">Matched BV</p>
                <p className="mt-1 text-base font-mono font-semibold text-emerald-900 tabular-nums">
                  {volume.matchedBv.toLocaleString()}
                </p>
                <p className="text-xs text-emerald-700 mt-0.5 tabular-nums">
                  Downline: {downline.length} member(s)
                </p>
              </div>
            </div>
          </div>

          {/* BV Entries */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-3">
              <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                <Receipt className="w-4 h-4 text-emerald-700" />
                BV Entries ({memberPurchases.length})
              </h3>
              {onAddBv && (
                <button
                  type="button"
                  onClick={() => onAddBv(member)}
                  className="text-xs font-semibold text-emerald-700 hover:underline"
                >
                  + Log BV
                </button>
              )}
            </div>
            {memberPurchases.length === 0 ? (
              <p className="text-sm text-slate-500 py-4 border border-slate-200 rounded-lg px-4">
                No BV entries logged by this member yet.
              </p>
            ) : (
              <div className="border border-slate-200 rounded-lg overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="py-2.5 px-3 font-medium">Credited To</th>
                      <th className="py-2.5 px-3 font-medium">Note</th>
                      <th className="py-2.5 px-3 font-medium text-right">BV</th>
                      <th className="py-2.5 px-3 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {memberPurchases.map((p) => (
                      <tr key={p.id} className="hover:bg-slate-50">
                        <td className="py-2.5 px-3 font-medium text-slate-900">
                          {getBvTargetLabel(p.creditTarget)}
                          <div className="text-slate-500 font-normal">
                            {new Date(p.createdAt).toLocaleDateString()}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-slate-600">
                          {p.notes || p.productName || '—'}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums font-medium text-emerald-700">
                          +{p.totalBv.toLocaleString()} BV
                        </td>
                        <td className="py-2.5 px-3">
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
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Downline Team */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                <Users className="w-4 h-4 text-emerald-700" />
                Team Under {member.memberCode} ({filteredDownline.length})
              </h3>
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                {(['all', '1', '2'] as const).map((val) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setTeamBranchFilter(val)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      teamBranchFilter === val
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {val === 'all' ? 'All' : `Branch ${val}`}
                  </button>
                ))}
              </div>
            </div>

            {filteredDownline.length === 0 ? (
              <p className="text-sm text-slate-500 py-4 border border-slate-200 rounded-lg px-4">
                No members placed under this branch yet.
              </p>
            ) : (
              <div className="border border-slate-200 rounded-lg overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="py-2.5 px-3 font-medium">Member</th>
                      <th className="py-2.5 px-3 font-medium">Branch</th>
                      <th className="py-2.5 px-3 font-medium">Rank</th>
                      <th className="py-2.5 px-3 font-medium text-right">B1 / B2 BV</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {filteredDownline.map((d) => (
                      <tr key={d.id} className="hover:bg-slate-50">
                        <td className="py-2.5 px-3">
                          <button
                            type="button"
                            onClick={() => onSelectMember(d)}
                            className="font-medium text-emerald-700 hover:underline text-left"
                          >
                            {d.memberCode} · {d.name}
                          </button>
                          <div className="text-slate-500">{d.mobile}</div>
                        </td>
                        <td className="py-2.5 px-3 text-slate-700">B{d.uplineBranch}</td>
                        <td className="py-2.5 px-3 text-slate-700">{d.rankName}</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-800">
                          {d.branch1TotalBv.toLocaleString()} / {d.branch2TotalBv.toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
