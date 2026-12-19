import React, { useEffect, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowDownRight,
  Eye,
  EyeOff,
  GitBranch,
  GitCommitHorizontal,
  KeyRound,
  MapPin,
  Pencil,
  UserPlus,
  X,
} from 'lucide-react';
import type { BranchNumber, Member, RankRule } from '../types/business';
import { DEFAULT_USER_PASSWORD } from '../utils/treeLogic';
import { SearchableMemberSelect } from './SearchableMemberSelect';

interface MemberFormModalProps {
  open: boolean;
  editingMember: Member | null;
  insertBetweenTarget?: Member | null;
  availableUplines: Member[];
  defaultUplineId: string;
  defaultBranch?: BranchNumber;
  rankRules: RankRule[];
  isAdmin: boolean;
  onClose: () => void;
  onSubmitNew: (input: {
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
  onSubmitEdit: (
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
  onSubmitInsertBetween?: (input: {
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
}

export function MemberFormModal({
  open,
  editingMember,
  insertBetweenTarget = null,
  availableUplines,
  defaultUplineId,
  defaultBranch = 1,
  rankRules,
  isAdmin,
  onClose,
  onSubmitNew,
  onSubmitEdit,
  onSubmitInsertBetween,
}: MemberFormModalProps) {
  const [memberCode, setMemberCode] = useState('');
  const [name, setName] = useState('');
  const [mobile, setMobile] = useState('');
  const [place, setPlace] = useState('');
  const [teamName, setTeamName] = useState('');
  const [uplineId, setUplineId] = useState(defaultUplineId);
  const [uplineBranch, setUplineBranch] = useState<BranchNumber>(defaultBranch);
  const [remarks, setRemarks] = useState('');
  const [pinCode, setPinCode] = useState(DEFAULT_USER_PASSWORD);
  const [initialPersonalBv, setInitialPersonalBv] = useState('');
  const [initialBranch1Bv, setInitialBranch1Bv] = useState('');
  const [initialBranch2Bv, setInitialBranch2Bv] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [rankLevel, setRankLevel] = useState(0);
  const [childBranchOnNew, setChildBranchOnNew] = useState<BranchNumber>(1);
  const [carrySubtreeBv, setCarrySubtreeBv] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setShowPin(false);
    if (editingMember) {
      setMemberCode(editingMember.memberCode);
      setName(editingMember.name);
      setMobile(editingMember.mobile);
      setPlace(editingMember.place ?? '');
      setTeamName(editingMember.teamName);
      setUplineId(editingMember.uplineId ?? '');
      setUplineBranch(editingMember.uplineBranch);
      setRemarks(editingMember.remarks);
      setPinCode(editingMember.pinCode);
      setRankLevel(editingMember.rankLevel);
      setInitialPersonalBv('');
      setInitialBranch1Bv('');
      setInitialBranch2Bv('');
    } else {
      setMemberCode('');
      setName('');
      setMobile('');
      setPlace('');
      const defaultParent = availableUplines.find((m) => m.id === defaultUplineId);
      setTeamName(defaultParent?.teamName ?? '');
      setUplineId(defaultUplineId);
      setUplineBranch(defaultBranch);
      setRemarks('');
      setPinCode(DEFAULT_USER_PASSWORD);
      setRankLevel(0);
      setInitialPersonalBv('');
      setInitialBranch1Bv('');
      setInitialBranch2Bv('');
      setChildBranchOnNew(1);
      setCarrySubtreeBv(false);
      if (insertBetweenTarget) {
        setTeamName(insertBetweenTarget.teamName ?? '');
        setUplineId(insertBetweenTarget.uplineId ?? defaultUplineId);
        setUplineBranch(insertBetweenTarget.uplineBranch);
      }
    }
  }, [availableUplines, defaultBranch, defaultUplineId, editingMember, insertBetweenTarget, open]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      if (editingMember) {
        const chosenRank =
          rankLevel === 0
            ? { level: 0, name: 'Starter' }
            : rankRules.find((r) => r.level === rankLevel) ?? {
                level: rankLevel,
                name: editingMember.rankName,
              };
        const res = await onSubmitEdit(editingMember.id, {
          name,
          mobile,
          place,
          teamName,
          uplineId: editingMember.uplineId === null ? null : uplineId || null,
          uplineBranch,
          remarks,
          pinCode,
          rankLevel: chosenRank.level,
          rankName: chosenRank.name,
        });
        if (!res.ok) {
          setError(res.error || 'Could not update member.');
        } else {
          onClose();
        }
      } else if (insertBetweenTarget && onSubmitInsertBetween) {
        const res = await onSubmitInsertBetween({
          targetChildId: insertBetweenTarget.id,
          childBranchOnNew,
          carrySubtreeBvToNewBranch: carrySubtreeBv,
          memberCode,
          name,
          mobile,
          place,
          teamName,
          remarks,
          pinCode,
          initialPersonalBv: Number(initialPersonalBv) || 0,
          initialBranch1Bv: Number(initialBranch1Bv) || 0,
          initialBranch2Bv: Number(initialBranch2Bv) || 0,
        });
        if (!res.ok) {
          setError(res.error || 'Could not insert member between nodes.');
        } else {
          onClose();
        }
      } else {
        const res = await onSubmitNew({
          memberCode,
          name,
          mobile,
          place,
          teamName,
          uplineId,
          uplineBranch,
          remarks,
          pinCode,
          initialPersonalBv: Number(initialPersonalBv) || 0,
          initialBranch1Bv: Number(initialBranch1Bv) || 0,
          initialBranch2Bv: Number(initialBranch2Bv) || 0,
        });
        if (!res.ok) {
          setError(res.error || 'Could not add member.');
        } else {
          onClose();
        }
      }
    } catch (err) {
      let message = 'Could not save member to database. Please check your connection and try again.';
      if (err instanceof Error) {
        try {
          const parsed = JSON.parse(err.message) as { error?: string };
          message = parsed.error || err.message;
        } catch {
          message = err.message;
        }
      }
      setError(message);
    } finally {
      setSaving(false);
    }
  };

  const insertUpperUpline = insertBetweenTarget?.uplineId
    ? availableUplines.find((u) => u.id === insertBetweenTarget.uplineId) ?? null
    : null;
  const childSubtreeTotal = insertBetweenTarget
    ? insertBetweenTarget.personalBv +
      insertBetweenTarget.branch1TotalBv +
      insertBetweenTarget.branch2TotalBv
    : 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={
        editingMember
          ? `Edit ${editingMember.name}`
          : insertBetweenTarget
          ? `Insert Member Between ${insertUpperUpline?.name || 'Upline'} and ${insertBetweenTarget.name}`
          : 'Add New Member'
      }
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-xl max-h-[90vh] overflow-y-auto">
        <div className="sticky top-0 z-10 bg-white px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
              {editingMember ? (
                <Pencil className="w-4 h-4" />
              ) : insertBetweenTarget ? (
                <GitCommitHorizontal className="w-4 h-4" />
              ) : (
                <UserPlus className="w-4 h-4" />
              )}
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-slate-900 truncate">
                {editingMember
                  ? `Edit Member · ${editingMember.memberCode}`
                  : insertBetweenTarget
                  ? 'Insert Member Between'
                  : 'Add New Member'}
              </h2>
              <p className="text-xs text-slate-500 truncate">
                {editingMember
                  ? 'Update profile details, team placement, or password'
                  : insertBetweenTarget
                  ? `Places new member between ${insertUpperUpline?.name || 'Upline'} and ${insertBetweenTarget.name}`
                  : 'Place a new member under Branch 1 or Branch 2'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close member form"
            className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div
              role="alert"
              className="p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700"
            >
              {error}
            </div>
          )}

          {insertBetweenTarget && !editingMember && (
            <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl space-y-2.5 text-xs">
              <p className="text-emerald-900 leading-relaxed">
                New member will sit under{' '}
                <strong>
                  {insertUpperUpline ? `${insertUpperUpline.name} (${insertUpperUpline.memberCode})` : 'Upline'}
                </strong>{' '}
                on <strong>Branch {insertBetweenTarget.uplineBranch}</strong>, and{' '}
                <strong>
                  {insertBetweenTarget.name} ({insertBetweenTarget.memberCode})
                </strong>{' '}
                will move right beneath the new member.
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium text-emerald-900">
                  Place {insertBetweenTarget.name} on:
                </span>
                {([1, 2] as const).map((b) => (
                  <button
                    key={b}
                    type="button"
                    onClick={() => setChildBranchOnNew(b)}
                    className={`px-3 py-1 rounded-md border font-semibold transition-colors ${
                      childBranchOnNew === b
                        ? 'bg-emerald-700 text-white border-emerald-700'
                        : 'bg-white text-emerald-900 border-emerald-300 hover:bg-emerald-100'
                    }`}
                  >
                    Branch {b}
                  </button>
                ))}
              </div>
              {childSubtreeTotal > 0 && (
                <label className="flex items-start gap-2 text-[11px] text-emerald-900 cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={carrySubtreeBv}
                    onChange={(e) => setCarrySubtreeBv(e.target.checked)}
                    className="mt-0.5 rounded border-emerald-400 text-emerald-700"
                  />
                  <span>
                    Carry <strong>{insertBetweenTarget.name}</strong>&apos;s existing subtree volume (
                    <span className="font-mono font-semibold">
                      {childSubtreeTotal.toLocaleString('en-IN')} BV
                    </span>
                    ) onto Branch {childBranchOnNew} of the new member (keeps upper upline totals unchanged).
                  </span>
                </label>
              )}
            </div>
          )}

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="member-form-code"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Member ID
              </label>
              <input
                id="member-form-code"
                type="text"
                value={memberCode}
                onChange={(e) => setMemberCode(e.target.value)}
                disabled={Boolean(editingMember)}
                placeholder="Enter ID Number"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg disabled:bg-slate-100"
                required
              />
            </div>

            <div>
              <label
                htmlFor="member-form-pin"
                className="text-xs font-medium text-slate-700 mb-1 flex items-center gap-1"
              >
                <KeyRound className="w-3 h-3 text-slate-500" />
                Login Password (4–12 chars)
              </label>
              <div className="relative">
                <input
                  id="member-form-pin"
                  type={showPin ? 'text' : 'password'}
                  value={pinCode}
                  onChange={(e) => setPinCode(e.target.value)}
                  minLength={4}
                  maxLength={12}
                  className="w-full px-3 pr-9 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPin((v) => !v)}
                  aria-label={showPin ? 'Hide member password' : 'Show member password'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"
                >
                  {showPin ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>
          </div>

          <div>
            <label
              htmlFor="member-form-name"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Full Name
            </label>
            <input
              id="member-form-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Enter member full name"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              required
            />
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="member-form-mobile"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Mobile Number
              </label>
              <input
                id="member-form-mobile"
                type="text"
                value={mobile}
                onChange={(e) => setMobile(e.target.value)}
                placeholder="Enter mobile number"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                required
              />
            </div>

            <div>
              <label
                htmlFor="member-form-place"
                className="text-xs font-medium text-slate-700 mb-1 flex items-center gap-1"
              >
                <MapPin className="w-3 h-3 text-slate-500" />
                Place / Location
              </label>
              <input
                id="member-form-place"
                type="text"
                maxLength={120}
                value={place}
                onChange={(e) => setPlace(e.target.value)}
                placeholder="e.g. Kozhikode, Kochi"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="member-form-team"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Team Name
            </label>
            <input
              id="member-form-team"
              type="text"
              value={teamName}
              onChange={(e) => setTeamName(e.target.value)}
              placeholder="e.g. Malabar Titans"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              required
            />
          </div>

          {!insertBetweenTarget && (!editingMember || editingMember.uplineId !== null) && (
            <div className="space-y-4">
              <div>
                <label
                  htmlFor="member-form-upline"
                  className="text-xs font-medium text-slate-700 mb-1 flex items-center gap-1"
                >
                  <GitBranch className="w-3 h-3 text-slate-500" />
                  Place Under Upline
                </label>
                <SearchableMemberSelect
                  id="member-form-upline"
                  ariaLabel="Place under upline"
                  members={availableUplines.filter((u) => u.id !== editingMember?.id)}
                  value={uplineId}
                  onChange={(nextId) => setUplineId(nextId)}
                  placeholder="Tap to search upline by letter, name, ID, or phone..."
                  required
                />
              </div>

              <div>
                <span className="block text-xs font-medium text-slate-700 mb-1">
                  Upline Branch
                </span>
                <div className="grid grid-cols-2 gap-2">
                  {([1, 2] as const).map((branch) => (
                    <button
                      key={branch}
                      type="button"
                      onClick={() => setUplineBranch(branch)}
                      className={`py-2 px-3 text-sm font-medium rounded-lg border transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap ${
                        uplineBranch === branch
                          ? 'bg-emerald-700 text-white border-emerald-700'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      {branch === 1 ? (
                        <ArrowDownLeft className="w-3.5 h-3.5" />
                      ) : (
                        <ArrowDownRight className="w-3.5 h-3.5" />
                      )}
                      Branch {branch}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {!editingMember && (
            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5">
              <div>
                <p className="text-xs font-semibold text-slate-800">
                  Starting BV (Optional)
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  If adding an existing member later, enter their current Main ID, Branch 1, and Branch 2 BV.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label
                    htmlFor="member-form-init-personal"
                    className="block text-[11px] font-medium text-slate-700 mb-1"
                  >
                    Main ID (Personal) BV
                  </label>
                  <input
                    id="member-form-init-personal"
                    type="number"
                    min={0}
                    step="any"
                    value={initialPersonalBv}
                    onChange={(e) => setInitialPersonalBv(e.target.value)}
                    placeholder="0"
                    className="w-full px-2.5 py-1.5 text-sm font-mono border border-slate-300 rounded-lg bg-white"
                  />
                </div>
                <div>
                  <label
                    htmlFor="member-form-init-b1"
                    className="block text-[11px] font-medium text-slate-700 mb-1"
                  >
                    Branch 1 BV
                  </label>
                  <input
                    id="member-form-init-b1"
                    type="number"
                    min={0}
                    step="any"
                    value={initialBranch1Bv}
                    onChange={(e) => setInitialBranch1Bv(e.target.value)}
                    placeholder="0"
                    className="w-full px-2.5 py-1.5 text-sm font-mono border border-slate-300 rounded-lg bg-white"
                  />
                </div>
                <div>
                  <label
                    htmlFor="member-form-init-b2"
                    className="block text-[11px] font-medium text-slate-700 mb-1"
                  >
                    Branch 2 BV
                  </label>
                  <input
                    id="member-form-init-b2"
                    type="number"
                    min={0}
                    step="any"
                    value={initialBranch2Bv}
                    onChange={(e) => setInitialBranch2Bv(e.target.value)}
                    placeholder="0"
                    className="w-full px-2.5 py-1.5 text-sm font-mono border border-slate-300 rounded-lg bg-white"
                  />
                </div>
              </div>
            </div>
          )}

          {editingMember && isAdmin && (
            <div>
              <label
                htmlFor="member-form-rank"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Rank Override (Auto-updates upward with BV)
              </label>
              <select
                id="member-form-rank"
                value={rankLevel}
                onChange={(e) => setRankLevel(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value={0}>Level 0 — Starter</option>
                {rankRules.map((r) => (
                  <option key={r.id} value={r.level}>
                    Level {r.level} — {r.name} ({r.minBv.toLocaleString()} BV)
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label
              htmlFor="member-form-remarks"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Remarks
            </label>
            <textarea
              id="member-form-remarks"
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              rows={2}
              placeholder="Optional leader notes or territory details"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg"
            >
              {saving
                ? 'Saving...'
                : editingMember
                ? 'Save Changes'
                : insertBetweenTarget
                ? 'Insert Member Between'
                : 'Add Member'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
