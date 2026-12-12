import React, { useMemo, useState, useEffect } from 'react';
import {
  ArrowDownLeft,
  ArrowDownRight,
  CheckCircle2,
  Coffee,
  GitBranch,
  HeartPulse,
  Home,
  Leaf,
  Package,
  PlusCircle,
  Search,
  Sparkles,
  TrendingUp,
  UserCheck,
  X,
} from 'lucide-react';
import type { BvCreditTarget, Member } from '../types/business';

export function getProductCategoryIcon(category: string, className = 'w-4 h-4') {
  const normalized = category.toLowerCase();
  if (normalized.includes('skin') || normalized.includes('beauty') || normalized.includes('personal')) {
    return <Sparkles className={className} />;
  }
  if (normalized.includes('home') || normalized.includes('living') || normalized.includes('house')) {
    return <Home className={className} />;
  }
  if (normalized.includes('tea') || normalized.includes('coffee') || normalized.includes('drink') || normalized.includes('beverage')) {
    return <Coffee className={className} />;
  }
  if (normalized.includes('herbal') || normalized.includes('organic') || normalized.includes('nutri')) {
    return <Leaf className={className} />;
  }
  if (normalized.includes('starter') || normalized.includes('kit') || normalized.includes('bundle')) {
    return <Package className={className} />;
  }
  if (normalized.includes('wellness') || normalized.includes('health') || normalized.includes('care')) {
    return <HeartPulse className={className} />;
  }
  return <Package className={className} />;
}

interface BvEntryBuilderFormProps {
  members: Member[];
  selectedMemberId: string;
  onChangeMemberId: (id: string) => void;
  initialTarget?: BvCreditTarget;
  selfMemberId?: string | null;
  onSubmit: (input: {
    memberId: string;
    creditTarget: BvCreditTarget;
    bv: number;
    notes?: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  onDone?: () => void;
  submitLabel?: string;
}

const BV_PRESETS = [100, 250, 500, 1000, 2500, 5000];

export function BvEntryBuilderForm({
  members,
  selectedMemberId,
  onChangeMemberId,
  initialTarget = 'branch1',
  selfMemberId = null,
  onSubmit,
  onDone,
  submitLabel = 'Add BV',
}: BvEntryBuilderFormProps) {
  const [memberSearch, setMemberSearch] = useState('');
  const [memberPickerOpen, setMemberPickerOpen] = useState(false);
  const [creditTarget, setCreditTarget] = useState<BvCreditTarget>(initialTarget);
  const [bvInput, setBvInput] = useState('500');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    setCreditTarget(initialTarget);
  }, [initialTarget]);

  const targetMember =
    members.find((m) => m.id === selectedMemberId) ?? members[0] ?? null;

  const filteredMembers = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    if (!q) return members.slice(0, 50);
    return members
      .filter((m) =>
        `${m.memberCode} ${m.name} ${m.mobile} ${m.teamName}`.toLowerCase().includes(q)
      )
      .slice(0, 50);
  }, [memberSearch, members]);

  const parsedBv = Number(bvInput);
  const validBv = Number.isFinite(parsedBv) && parsedBv > 0 ? parsedBv : 0;

  const targetOptions: Array<{
    id: BvCreditTarget;
    label: string;
    subtitle: string;
    currentBv: number;
    icon: React.ReactNode;
  }> = [
    {
      id: 'branch1',
      label: 'Branch 1',
      subtitle: 'Credits Branch 1 BV & upline',
      currentBv: targetMember?.branch1TotalBv ?? 0,
      icon: <ArrowDownLeft className="w-4 h-4 text-emerald-700" />,
    },
    {
      id: 'personal',
      label: 'Main ID (Personal)',
      subtitle: 'Credits Personal BV & upline',
      currentBv: targetMember?.personalBv ?? 0,
      icon: <UserCheck className="w-4 h-4 text-emerald-700" />,
    },
    {
      id: 'branch2',
      label: 'Branch 2',
      subtitle: 'Credits Branch 2 BV & upline',
      currentBv: targetMember?.branch2TotalBv ?? 0,
      icon: <ArrowDownRight className="w-4 h-4 text-indigo-700" />,
    },
  ];

  const activeTargetInfo =
    targetOptions.find((t) => t.id === creditTarget) ?? targetOptions[0];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetMember) return;
    if (validBv <= 0) {
      setError('Enter a valid BV amount greater than 0.');
      return;
    }
    setError(null);
    setSuccessMsg(null);
    setBusy(true);
    try {
      const res = await onSubmit({
        memberId: targetMember.id,
        creditTarget,
        bv: validBv,
        notes,
      });
      if (!res.ok) {
        setError(res.error || 'Could not add BV entry.');
      } else {
        setSuccessMsg(
          `Added +${validBv.toLocaleString()} BV to ${targetMember.memberCode} · ${targetMember.name} (${activeTargetInfo.label}).`
        );
        setNotes('');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {successMsg && (
        <div
          role="status"
          className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl text-sm text-emerald-900 flex items-start justify-between gap-3"
        >
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
            <span>{successMsg}</span>
          </div>
          {onDone && (
            <button
              type="button"
              onClick={onDone}
              className="px-2.5 py-1 text-xs font-semibold text-emerald-800 bg-white border border-emerald-200 hover:bg-emerald-100 rounded-md whitespace-nowrap shrink-0"
            >
              Done
            </button>
          )}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="p-3.5 bg-red-50 border border-red-200 rounded-xl text-sm text-red-700"
        >
          {error}
        </div>
      )}

      {/* 1. Receiving Member Picker (1 clean item per member) */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor="quick-bv-member-select"
            className="text-xs font-semibold text-slate-800 flex items-center gap-1.5"
          >
            <UserCheck className="w-3.5 h-3.5 text-emerald-700" />
            1. Select Member
          </label>
          {members.length > 1 && (
            <button
              type="button"
              onClick={() => setMemberPickerOpen((v) => !v)}
              className="text-xs font-medium text-emerald-700 hover:underline whitespace-nowrap"
            >
              {memberPickerOpen ? 'Use dropdown' : 'Search member'}
            </button>
          )}
        </div>

        {targetMember && (
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs">
                <span className="font-mono font-bold text-emerald-700">
                  {targetMember.memberCode}
                </span>
                <span aria-hidden="true" className="text-slate-300">
                  ·
                </span>
                <span className="font-semibold text-slate-900 truncate">
                  {targetMember.name}
                </span>
                {targetMember.id === selfMemberId && (
                  <>
                    <span aria-hidden="true" className="text-slate-300">
                      ·
                    </span>
                    <span className="text-emerald-700 font-medium">Self</span>
                  </>
                )}
              </div>
              <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                {targetMember.rankName} · B1 {targetMember.branch1TotalBv.toLocaleString()} · Main ID{' '}
                {targetMember.personalBv.toLocaleString()} · B2{' '}
                {targetMember.branch2TotalBv.toLocaleString()} BV
              </p>
            </div>
            {members.length > 1 && !memberPickerOpen && (
              <select
                id="quick-bv-member-select"
                aria-label="Choose member"
                value={targetMember.id}
                onChange={(e) => onChangeMemberId(e.target.value)}
                className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white max-w-[230px]"
              >
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.memberCode} — {m.name}
                    {m.id === selfMemberId ? ' (Self)' : ''}
                  </option>
                ))}
              </select>
            )}
          </div>
        )}

        {memberPickerOpen && (
          <div className="p-3 bg-white border border-slate-200 rounded-xl space-y-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                aria-label="Search member"
                value={memberSearch}
                onChange={(e) => setMemberSearch(e.target.value)}
                placeholder="Type name, Member ID (HB-003), or mobile..."
                className="w-full pl-8 pr-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
            </div>
            <div className="max-h-40 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-lg">
              {filteredMembers.length === 0 ? (
                <p className="p-3 text-xs text-slate-500 text-center">No matching members.</p>
              ) : (
                filteredMembers.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      onChangeMemberId(m.id);
                      setMemberPickerOpen(false);
                    }}
                    className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between gap-2 transition-colors ${
                      m.id === targetMember?.id ? 'bg-emerald-50 font-semibold' : 'hover:bg-slate-50'
                    }`}
                  >
                    <span className="truncate">
                      <span className="font-mono text-emerald-700">{m.memberCode}</span> · {m.name}
                    </span>
                    <span className="text-[11px] text-slate-500 font-mono shrink-0">
                      {m.rankName}
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>
        )}
      </div>

      {/* 2. Target Slot Picker: Branch 1 / Main ID (Personal) / Branch 2 */}
      <div className="space-y-2">
        <span className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
          <GitBranch className="w-3.5 h-3.5 text-emerald-700" />
          2. Select Branch or Main ID
        </span>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {targetOptions.map((opt) => {
            const selected = creditTarget === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                aria-pressed={selected}
                onClick={() => setCreditTarget(opt.id)}
                className={`p-3 rounded-xl border text-left transition-colors flex flex-col gap-1 ${
                  selected
                    ? 'bg-emerald-50 border-emerald-600 ring-1 ring-emerald-600'
                    : 'bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <span className="text-xs font-semibold text-slate-900">{opt.label}</span>
                  {opt.icon}
                </div>
                <p className="text-xs font-mono font-bold text-emerald-700 tabular-nums">
                  {opt.currentBv.toLocaleString()} BV
                </p>
                <p className="text-[11px] text-slate-500 leading-tight">{opt.subtitle}</p>
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. BV Amount + Presets + Note */}
      <div className="grid sm:grid-cols-12 gap-4 items-start">
        <div className="sm:col-span-7 space-y-2">
          <label
            htmlFor="quick-bv-amount"
            className="block text-xs font-semibold text-slate-800"
          >
            3. Enter BV Amount
          </label>
          <input
            id="quick-bv-amount"
            type="number"
            min={1}
            step="any"
            value={bvInput}
            onChange={(e) => setBvInput(e.target.value)}
            placeholder="e.g. 500"
            className="w-full h-10 px-3 text-base font-mono font-semibold border border-slate-300 rounded-lg"
            required
          />
          <div className="flex flex-wrap items-center gap-1.5">
            {BV_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setBvInput(String(preset))}
                className={`px-2.5 py-1 text-[11px] font-mono font-medium rounded-md border transition-colors whitespace-nowrap ${
                  Number(bvInput) === preset
                    ? 'bg-emerald-700 text-white border-emerald-700'
                    : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50'
                }`}
              >
                +{preset.toLocaleString()} BV
              </button>
            ))}
          </div>
        </div>

        <div className="sm:col-span-5 space-y-2">
          <label
            htmlFor="quick-bv-notes"
            className="block text-xs font-semibold text-slate-800"
          >
            Reference / Note (Optional)
          </label>
          <input
            id="quick-bv-notes"
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="e.g. Weekly BV entry"
            className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg"
          />
        </div>
      </div>

      {/* Live BV Credit Preview */}
      <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-xs text-slate-500">BV Credit Amount</p>
            <p className="text-xl font-mono font-bold text-emerald-700 tabular-nums mt-0.5">
              +{validBv.toLocaleString()} BV
            </p>
          </div>
          <div className="text-right">
            <p className="text-xs text-slate-500">Credited To</p>
            <p className="text-sm font-semibold text-slate-900 mt-1">
              {activeTargetInfo.label}
            </p>
          </div>
        </div>
        {targetMember && (
          <p className="text-[11px] text-slate-600 pt-2 border-t border-slate-200 flex items-center gap-1.5">
            <TrendingUp className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
            <span>
              {creditTarget === 'personal'
                ? `Credits Personal BV on ${targetMember.memberCode}${targetMember.uplineId ? ' and propagates up upline branches automatically' : ' (Main ID personal volume)'}.`
                : `Credits ${activeTargetInfo.label} directly on ${targetMember.memberCode} (works even without downlines under that branch) and propagates up uplines automatically.`}
            </span>
          </p>
        )}
      </div>

      <button
        type="submit"
        disabled={busy || validBv <= 0 || !targetMember}
        className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg transition-colors flex items-center justify-center gap-2"
      >
        <PlusCircle className="w-4 h-4" />
        {busy ? 'Adding BV...' : `${submitLabel} (+${validBv.toLocaleString()} BV)`}
      </button>
    </form>
  );
}

interface QuickBvModalProps {
  open: boolean;
  members: Member[];
  initialMemberId: string;
  initialTarget?: BvCreditTarget;
  selfMemberId?: string | null;
  title?: string;
  onClose: () => void;
  onSubmit: (input: {
    memberId: string;
    creditTarget: BvCreditTarget;
    bv: number;
    notes?: string;
  }) => Promise<{ ok: boolean; error?: string }>;
}

export function QuickBvModal({
  open,
  members,
  initialMemberId,
  initialTarget = 'branch1',
  selfMemberId = null,
  title = 'Add BV',
  onClose,
  onSubmit,
}: QuickBvModalProps) {
  const [selectedMemberId, setSelectedMemberId] = useState(initialMemberId);

  useEffect(() => {
    if (open) {
      setSelectedMemberId(initialMemberId || members[0]?.id || '');
    }
  }, [initialMemberId, members, open]);

  if (!open) return null;

  const target = members.find((m) => m.id === selectedMemberId) ?? members[0];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-3 sm:p-4"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl max-h-[92vh] overflow-y-auto">
        <div className="sticky top-0 z-10 bg-white px-5 sm:px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
              <TrendingUp className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-semibold text-slate-900 truncate">
                {title}
              </h3>
              {target && (
                <p className="text-xs text-slate-500 truncate">
                  For {target.memberCode} · {target.name}
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Add BV modal"
            className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 sm:p-6">
          <BvEntryBuilderForm
            members={members}
            selectedMemberId={selectedMemberId}
            onChangeMemberId={setSelectedMemberId}
            initialTarget={initialTarget}
            selfMemberId={selfMemberId}
            onSubmit={onSubmit}
            onDone={onClose}
          />
        </div>
      </div>
    </div>
  );
}
