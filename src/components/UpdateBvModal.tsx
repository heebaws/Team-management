import React, { useEffect, useState } from 'react';
import { SlidersHorizontal, TrendingUp, X } from 'lucide-react';
import type { Member } from '../types/business';
import { SearchableMemberSelect } from './SearchableMemberSelect';

interface UpdateBvModalProps {
  open: boolean;
  members: Member[];
  initialMemberId: string;
  selfMemberId?: string | null;
  onClose: () => void;
  onSubmit: (input: {
    memberId: string;
    personalBv: number;
    branch1TotalBv: number;
    branch2TotalBv: number;
    branch1ActiveBv?: number;
    branch2ActiveBv?: number;
    propagateDiffToUplines: boolean;
  }) => Promise<{ ok: boolean; error?: string }>;
}

function fmtSigned(n: number): string {
  const rounded = Number(n.toFixed(2));
  if (rounded > 0) return `+${rounded.toLocaleString('en-IN')}`;
  if (rounded < 0) return rounded.toLocaleString('en-IN');
  return '0';
}

export function UpdateBvModal({
  open,
  members,
  initialMemberId,
  selfMemberId = null,
  onClose,
  onSubmit,
}: UpdateBvModalProps) {
  const [selectedId, setSelectedId] = useState(initialMemberId);
  const [personalBv, setPersonalBv] = useState('0');
  const [branch1TotalBv, setBranch1TotalBv] = useState('0');
  const [branch2TotalBv, setBranch2TotalBv] = useState('0');
  const [syncActiveBv, setSyncActiveBv] = useState(true);
  const [branch1ActiveBv, setBranch1ActiveBv] = useState('0');
  const [branch2ActiveBv, setBranch2ActiveBv] = useState('0');
  const [propagateToUplines, setPropagateToUplines] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const member = members.find((m) => m.id === selectedId) ?? members[0] ?? null;
  const upline = member?.uplineId
    ? members.find((m) => m.id === member.uplineId) ?? null
    : null;

  useEffect(() => {
    if (!open) return;
    setSelectedId(initialMemberId || members[0]?.id || '');
    setError(null);
    setSyncActiveBv(true);
    setPropagateToUplines(true);
  }, [open, initialMemberId, members]);

  useEffect(() => {
    if (!open || !member) return;
    setPersonalBv(String(member.personalBv));
    setBranch1TotalBv(String(member.branch1TotalBv));
    setBranch2TotalBv(String(member.branch2TotalBv));
    setBranch1ActiveBv(String(member.branch1ActiveBv));
    setBranch2ActiveBv(String(member.branch2ActiveBv));
  }, [open, member?.id, member?.personalBv, member?.branch1TotalBv, member?.branch2TotalBv, member?.branch1ActiveBv, member?.branch2ActiveBv]);

  if (!open || !member) return null;

  const pNext = Number(personalBv);
  const b1Next = Number(branch1TotalBv);
  const b2Next = Number(branch2TotalBv);
  const valid =
    Number.isFinite(pNext) && pNext >= 0 && Number.isFinite(b1Next) && b1Next >= 0 && Number.isFinite(b2Next) && b2Next >= 0;

  const pDiff = valid ? pNext - member.personalBv : 0;
  const b1Diff = valid ? b1Next - member.branch1TotalBv : 0;
  const b2Diff = valid ? b2Next - member.branch2TotalBv : 0;
  const netTotalDiff = pDiff + b1Diff + b2Diff;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!valid) {
      setError('Enter valid numbers (0 or greater) for Personal, Branch 1, and Branch 2 BV.');
      return;
    }
    setError(null);
    setBusy(true);
    try {
      const payload = {
        memberId: member.id,
        personalBv: pNext,
        branch1TotalBv: b1Next,
        branch2TotalBv: b2Next,
        propagateDiffToUplines: propagateToUplines,
        ...(syncActiveBv
          ? {}
          : {
              branch1ActiveBv: Math.max(0, Number(branch1ActiveBv) || 0),
              branch2ActiveBv: Math.max(0, Number(branch2ActiveBv) || 0),
            }),
      };
      const res = await onSubmit(payload);
      if (!res.ok) {
        setError(res.error || 'Could not update BV values.');
      } else {
        onClose();
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Update BV for ${member.name}`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-3 sm:p-4"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-xl max-h-[92vh] overflow-y-auto">
        <div className="sticky top-0 z-10 bg-white px-5 sm:px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
              <SlidersHorizontal className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-slate-900 truncate">
                Update BV Values
              </h2>
              <p className="text-xs text-slate-500 truncate">
                Set exact Personal, Branch 1, and Branch 2 BV for yourself or your team
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Update BV modal"
            className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-5">
          {error && (
            <div role="alert" className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
              {error}
            </div>
          )}

          <div>
            <label
              htmlFor="update-bv-member-picker"
              className="block text-xs font-semibold text-slate-800 mb-1.5"
            >
              Member to Update
            </label>
            <SearchableMemberSelect
              id="update-bv-member-picker"
              ariaLabel="Member to update BV"
              members={members}
              value={member.id}
              onChange={(nextId) => setSelectedId(nextId)}
              selfMemberId={selfMemberId}
              required
            />
          </div>

          <div className="grid sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="update-bv-personal" className="block text-xs font-medium text-slate-700 mb-1">
                Personal BV
              </label>
              <input
                id="update-bv-personal"
                type="number"
                min={0}
                step="any"
                value={personalBv}
                onChange={(e) => setPersonalBv(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono font-semibold border border-slate-300 rounded-lg"
                required
              />
              <p className="text-[11px] text-slate-500 mt-1 font-mono tabular-nums">
                Was {member.personalBv.toLocaleString('en-IN')} ({fmtSigned(pDiff)})
              </p>
            </div>

            <div>
              <label htmlFor="update-bv-b1" className="block text-xs font-medium text-slate-700 mb-1">
                Branch 1 Total BV
              </label>
              <input
                id="update-bv-b1"
                type="number"
                min={0}
                step="any"
                value={branch1TotalBv}
                onChange={(e) => setBranch1TotalBv(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono font-semibold border border-slate-300 rounded-lg"
                required
              />
              <p className="text-[11px] text-slate-500 mt-1 font-mono tabular-nums">
                Was {member.branch1TotalBv.toLocaleString('en-IN')} ({fmtSigned(b1Diff)})
              </p>
            </div>

            <div>
              <label htmlFor="update-bv-b2" className="block text-xs font-medium text-slate-700 mb-1">
                Branch 2 Total BV
              </label>
              <input
                id="update-bv-b2"
                type="number"
                min={0}
                step="any"
                value={branch2TotalBv}
                onChange={(e) => setBranch2TotalBv(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono font-semibold border border-slate-300 rounded-lg"
                required
              />
              <p className="text-[11px] text-slate-500 mt-1 font-mono tabular-nums">
                Was {member.branch2TotalBv.toLocaleString('en-IN')} ({fmtSigned(b2Diff)})
              </p>
            </div>
          </div>

          <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5">
            <label className="flex items-start gap-2.5 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={syncActiveBv}
                onChange={(e) => setSyncActiveBv(e.target.checked)}
                className="mt-0.5 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
              />
              <span>
                <strong className="text-slate-900">Also update Active BV by the same difference</strong>
                <span className="block text-[11px] text-slate-500 mt-0.5">
                  Keeps Active Branch 1 and Branch 2 BV matched with your updated totals.
                </span>
              </span>
            </label>

            {!syncActiveBv && (
              <div className="grid sm:grid-cols-2 gap-3 pt-2 border-t border-slate-200">
                <div>
                  <label htmlFor="update-bv-b1-active" className="block text-[11px] font-medium text-slate-700 mb-1">
                    Branch 1 Active BV
                  </label>
                  <input
                    id="update-bv-b1-active"
                    type="number"
                    min={0}
                    step="any"
                    value={branch1ActiveBv}
                    onChange={(e) => setBranch1ActiveBv(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-sm font-mono border border-slate-300 rounded-lg bg-white"
                  />
                </div>
                <div>
                  <label htmlFor="update-bv-b2-active" className="block text-[11px] font-medium text-slate-700 mb-1">
                    Branch 2 Active BV
                  </label>
                  <input
                    id="update-bv-b2-active"
                    type="number"
                    min={0}
                    step="any"
                    value={branch2ActiveBv}
                    onChange={(e) => setBranch2ActiveBv(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-sm font-mono border border-slate-300 rounded-lg bg-white"
                  />
                </div>
              </div>
            )}

            {member.uplineId && (
              <label className="flex items-start gap-2.5 text-xs text-slate-700 cursor-pointer pt-2 border-t border-slate-200">
                <input
                  type="checkbox"
                  checked={propagateToUplines}
                  onChange={(e) => setPropagateToUplines(e.target.checked)}
                  className="mt-0.5 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
                />
                <span>
                  <strong className="text-slate-900">
                    Also adjust upline branch BV by the difference
                  </strong>
                  <span className="block text-[11px] text-slate-500 mt-0.5">
                    {upline
                      ? `Uncheck if you only want to correct ${member.name}'s own numbers without changing ${upline.name} Branch ${member.uplineBranch}.`
                      : `Uncheck if you only want to correct ${member.name}'s own numbers.`}
                  </span>
                </span>
              </label>
            )}
          </div>

          {upline && propagateToUplines && netTotalDiff !== 0 && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-900 flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-emerald-700 shrink-0" />
              <span>
                Will adjust <strong>{upline.name}</strong> Branch {member.uplineBranch} by{' '}
                <strong className="font-mono">{fmtSigned(netTotalDiff)} BV</strong> (and roll up above).
              </span>
            </div>
          )}

          <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy || !valid}
              className="px-4 py-2 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg"
            >
              {busy ? 'Saving...' : 'Save Updated BV'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
