import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Coffee,
  GitBranch,
  HeartPulse,
  Home,
  Leaf,
  Minus,
  Package,
  Plus,
  Search,
  ShoppingBag,
  Sparkles,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import type { BusinessSettings, Member, Product } from '../types/business';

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

interface PurchaseBuilderFormProps {
  members: Member[];
  products: Product[];
  settings: BusinessSettings;
  selectedMemberId: string;
  onChangeMemberId: (id: string) => void;
  selfMemberId?: string | null;
  onSubmit: (input: {
    memberId: string;
    productId: string;
    quantity: number;
    notes: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  onDone?: () => void;
  submitLabel?: string;
}

export function PurchaseBuilderForm({
  members,
  products,
  settings,
  selectedMemberId,
  onChangeMemberId,
  selfMemberId = null,
  onSubmit,
  onDone,
  submitLabel = 'Confirm Purchase & Credit BV',
}: PurchaseBuilderFormProps) {
  const activeProducts = useMemo(() => products.filter((p) => p.active), [products]);
  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const p of activeProducts) {
      if (p.category.trim()) set.add(p.category.trim());
    }
    return ['All', ...Array.from(set)];
  }, [activeProducts]);

  const [memberSearch, setMemberSearch] = useState('');
  const [memberPickerOpen, setMemberPickerOpen] = useState(false);
  const [productSearch, setProductSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [productId, setProductId] = useState<string>(activeProducts[0]?.id ?? '');
  const [quantity, setQuantity] = useState(1);
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (activeProducts.length > 0 && !activeProducts.some((p) => p.id === productId)) {
      setProductId(activeProducts[0].id);
    }
  }, [activeProducts, productId]);

  const targetMember =
    members.find((m) => m.id === selectedMemberId) ?? members[0] ?? null;

  const filteredMembers = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    if (!q) return members.slice(0, 40);
    return members
      .filter((m) =>
        `${m.memberCode} ${m.name} ${m.mobile} ${m.teamName}`.toLowerCase().includes(q)
      )
      .slice(0, 40);
  }, [memberSearch, members]);

  const filteredProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    return activeProducts.filter((p) => {
      if (categoryFilter !== 'All' && p.category !== categoryFilter) return false;
      if (!q) return true;
      return `${p.name} ${p.sku} ${p.category}`.toLowerCase().includes(q);
    });
  }, [activeProducts, categoryFilter, productSearch]);

  const selectedProduct =
    activeProducts.find((p) => p.id === productId) ?? activeProducts[0] ?? null;

  const totalBv = (selectedProduct?.bv ?? 0) * quantity;
  const totalPrice = (selectedProduct?.price ?? 0) * quantity;

  const isMainIdSelf =
    Boolean(targetMember && selfMemberId && targetMember.id === selfMemberId && targetMember.uplineId === null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetMember || !selectedProduct) return;
    setError(null);
    setSuccessMsg(null);
    setBusy(true);
    try {
      const res = await onSubmit({
        memberId: targetMember.id,
        productId: selectedProduct.id,
        quantity,
        notes,
      });
      if (!res.ok) {
        setError(res.error || 'Could not record purchase.');
      } else {
        setSuccessMsg(
          `Added ${quantity} × ${selectedProduct.name} (+${totalBv.toLocaleString()} BV) for ${targetMember.memberCode} · ${targetMember.name}.`
        );
        setQuantity(1);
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

      {/* 1. Target Member Picker */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor="quick-purchase-member-select"
            className="text-xs font-semibold text-slate-800 flex items-center gap-1.5"
          >
            <UserCheck className="w-3.5 h-3.5 text-emerald-700" />
            1. Receiving Member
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
                {targetMember.rankName} · B1 {targetMember.branch1TotalBv.toLocaleString()} · B2{' '}
                {targetMember.branch2TotalBv.toLocaleString()} · Personal{' '}
                {targetMember.personalBv.toLocaleString()} BV
              </p>
            </div>
            {members.length > 1 && !memberPickerOpen && (
              <select
                id="quick-purchase-member-select"
                aria-label="Choose receiving member"
                value={targetMember.id}
                onChange={(e) => onChangeMemberId(e.target.value)}
                className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white max-w-[230px]"
              >
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.memberCode} — {m.name}
                    {m.id === selfMemberId ? ' (Self)' : ` · B${m.uplineBranch}`}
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
                aria-label="Search receiving member"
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

      {/* 2. Visual Product Catalog Picker */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
            <ShoppingBag className="w-3.5 h-3.5 text-emerald-700" />
            2. Choose Product
          </span>
          <div className="relative w-full sm:w-52">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              aria-label="Filter products"
              value={productSearch}
              onChange={(e) => setProductSearch(e.target.value)}
              placeholder="Search products..."
              className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg"
            />
          </div>
        </div>

        {categories.length > 2 && (
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  categoryFilter === cat
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        )}

        {activeProducts.length === 0 ? (
          <p className="p-4 text-xs text-slate-500 border border-slate-200 rounded-xl text-center">
            No active products available yet. Ask Admin to add products in the catalog.
          </p>
        ) : filteredProducts.length === 0 ? (
          <p className="p-4 text-xs text-slate-500 border border-slate-200 rounded-xl text-center">
            No products match your filter.
          </p>
        ) : (
          <div className="grid sm:grid-cols-2 gap-2.5 max-h-60 overflow-y-auto pr-0.5">
            {filteredProducts.map((p) => {
              const isSelected = selectedProduct?.id === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setProductId(p.id)}
                  className={`p-3 rounded-xl border text-left transition-colors flex items-start gap-3 ${
                    isSelected
                      ? 'bg-emerald-50 border-emerald-600 ring-1 ring-emerald-600'
                      : 'bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <div
                    className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                      isSelected
                        ? 'bg-emerald-700 text-white'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {getProductCategoryIcon(p.category, 'w-4 h-4')}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-xs font-semibold text-slate-900 leading-snug">
                        {p.name}
                      </p>
                      {isSelected && (
                        <Check className="w-3.5 h-3.5 text-emerald-700 shrink-0 mt-0.5" />
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                      {p.sku} · {p.category}
                    </p>
                    <div className="mt-1.5 flex items-center justify-between text-xs font-mono tabular-nums">
                      <span className="font-semibold text-emerald-700">
                        +{p.bv.toLocaleString()} BV
                      </span>
                      <span className="text-slate-700">
                        {settings.currencySymbol}
                        {p.price.toLocaleString()}
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* 3. Quantity Stepper & Optional Order Note */}
      <div className="grid sm:grid-cols-12 gap-4 items-end">
        <div className="sm:col-span-7 space-y-1.5">
          <label
            htmlFor="quick-purchase-qty"
            className="block text-xs font-semibold text-slate-800"
          >
            3. Quantity
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                aria-label="Decrease quantity"
                className="w-10 h-10 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 flex items-center justify-center text-slate-700 shrink-0"
              >
                <Minus className="w-4 h-4" />
              </button>
              <input
                id="quick-purchase-qty"
                type="number"
                min={1}
                max={500}
                value={quantity}
                onChange={(e) => setQuantity(Math.max(1, Math.min(500, Number(e.target.value) || 1)))}
                className="w-16 h-10 px-2 text-center text-sm font-mono font-semibold border border-slate-300 rounded-lg [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                required
              />
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.min(500, q + 1))}
                aria-label="Increase quantity"
                className="w-10 h-10 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 flex items-center justify-center text-slate-700 shrink-0"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
            <div className="flex items-center gap-1">
              {[1, 2, 5, 10].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setQuantity(preset)}
                  className={`px-2 py-1.5 text-[11px] font-mono font-medium rounded-md border transition-colors whitespace-nowrap ${
                    quantity === preset
                      ? 'bg-emerald-700 text-white border-emerald-700'
                      : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  ×{preset}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="sm:col-span-5 space-y-1.5">
          <label
            htmlFor="quick-purchase-notes"
            className="block text-xs font-semibold text-slate-800"
          >
            Invoice / Note (Optional)
          </label>
          <input
            id="quick-purchase-notes"
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="e.g. Monthly reorder"
            className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg"
          />
        </div>
      </div>

      {/* Live Impact Preview */}
      <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
        <div className="grid grid-cols-2 gap-4">
          <div>
            <p className="text-xs text-slate-500">Total BV Credit</p>
            <p className="text-xl font-mono font-bold text-emerald-700 tabular-nums mt-0.5">
              +{totalBv.toLocaleString()} BV
            </p>
          </div>
          <div className="text-right">
            <p className="text-xs text-slate-500">Order Total</p>
            <p className="text-xl font-mono font-bold text-slate-900 tabular-nums mt-0.5">
              {settings.currencySymbol}
              {totalPrice.toLocaleString()}
            </p>
          </div>
        </div>
        {targetMember && (
          <p className="text-[11px] text-slate-600 pt-2 border-t border-slate-200 flex items-center gap-1.5">
            {isMainIdSelf ? (
              <UserCheck className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
            ) : (
              <GitBranch className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
            )}
            <span>
              {isMainIdSelf
                ? `Main ID Self-Purchase: credits Personal BV on ${targetMember.memberCode} without changing team Branch 1 or Branch 2 BV.`
                : `Credits Personal BV to ${targetMember.memberCode} and rolls up +${totalBv.toLocaleString()} BV across upline branches automatically.`}
            </span>
          </p>
        )}
      </div>

      <button
        type="submit"
        disabled={busy || !selectedProduct || !targetMember}
        className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg transition-colors flex items-center justify-center gap-2"
      >
        <ShoppingBag className="w-4 h-4" />
        {busy ? 'Recording Purchase...' : submitLabel}
      </button>
    </form>
  );
}

interface QuickPurchaseModalProps {
  open: boolean;
  members: Member[];
  initialMemberId: string;
  selfMemberId?: string | null;
  products: Product[];
  settings: BusinessSettings;
  title?: string;
  onClose: () => void;
  onSubmit: (input: {
    memberId: string;
    productId: string;
    quantity: number;
    notes: string;
  }) => Promise<{ ok: boolean; error?: string }>;
}

export function QuickPurchaseModal({
  open,
  members,
  initialMemberId,
  selfMemberId = null,
  products,
  settings,
  title = 'Add Product Purchase',
  onClose,
  onSubmit,
}: QuickPurchaseModalProps) {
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
              <ShoppingBag className="w-4 h-4" />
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
            aria-label="Close record purchase modal"
            className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 sm:p-6">
          <PurchaseBuilderForm
            members={members}
            products={products}
            settings={settings}
            selectedMemberId={selectedMemberId}
            onChangeMemberId={setSelectedMemberId}
            selfMemberId={selfMemberId}
            onSubmit={onSubmit}
            onDone={onClose}
          />
        </div>
      </div>
    </div>
  );
}
