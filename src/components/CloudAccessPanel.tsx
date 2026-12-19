import React, { useState } from 'react';
import {
  CheckCircle2,
  Cloud,
  Trash2,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import type { CloudAccessRequest, CloudAdminRecord } from '../types/business';

interface CloudAccessPanelProps {
  mode: 'local' | 'cloud';
  currentEmail: string | null;
  cloudAdmins: CloudAdminRecord[];
  cloudRequests: CloudAccessRequest[];
  unsyncedLocalCount: number;
  onConnectCloud: () => Promise<void>;
  onMergeLocalToCloud: () => Promise<{ ok: boolean; error?: string }>;
  onApproveCloudAccess: (input: {
    uid: string;
    email: string;
    name: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  onDismissCloudAccess: (uid: string) => Promise<void>;
  onRemoveCloudAdmin: (uid: string) => Promise<void>;
}

export function CloudAccessPanel({
  mode,
  currentEmail,
  cloudAdmins,
  cloudRequests,
  unsyncedLocalCount,
  onConnectCloud,
  onMergeLocalToCloud,
  onApproveCloudAccess,
  onDismissCloudAccess,
  onRemoveCloudAdmin,
}: CloudAccessPanelProps) {
  const [manualUid, setManualUid] = useState('');
  const [manualEmail, setManualEmail] = useState('');
  const [manualName, setManualName] = useState('');
  const [busyUid, setBusyUid] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const pendingRequests = cloudRequests.filter((r) => r.status === 'pending');

  const handleApprove = async (input: { uid: string; email: string; name: string }) => {
    setMsg(null);
    setBusyUid(input.uid);
    try {
      const res = await onApproveCloudAccess(input);
      if (!res.ok) {
        setMsg({ ok: false, text: res.error || 'Could not approve Google account.' });
      } else {
        setMsg({
          ok: true,
          text: `${input.email} is now approved for live multi-device Firebase Cloud sync.`,
        });
        setManualUid('');
        setManualEmail('');
        setManualName('');
      }
    } finally {
      setBusyUid(null);
    }
  };

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await handleApprove({ uid: manualUid, email: manualEmail, name: manualName });
  };

  const handleMerge = async () => {
    setMsg(null);
    setBusyUid('__merge__');
    try {
      const res = await onMergeLocalToCloud();
      setMsg(
        res.ok
          ? { ok: true, text: 'Local device data merged safely into Firebase Cloud.' }
          : { ok: false, text: res.error || 'Could not merge local data.' }
      );
    } finally {
      setBusyUid(null);
    }
  };

  return (
    <section className="lg:col-span-12 bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div
            className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
              mode === 'cloud'
                ? 'bg-emerald-50 text-emerald-700'
                : 'bg-amber-50 text-amber-700'
            }`}
          >
            <Cloud className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Firebase Cloud Access (Multi-Device Live Sync)
            </h2>
            <p className="text-xs text-slate-600 mt-0.5 max-w-2xl">
              Approve your friend&apos;s Google account here so both phones read and write the exact same live Firebase database — changes appear instantly on every approved device.
            </p>
          </div>
        </div>

        {mode !== 'cloud' && (
          <button
            type="button"
            onClick={() => void onConnectCloud()}
            className="px-3.5 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg whitespace-nowrap"
          >
            Connect Google Sync
          </button>
        )}
      </div>

      {msg && (
        <div
          role="status"
          className={`p-3 rounded-lg text-xs border flex items-center gap-2 ${
            msg.ok
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-red-50 border-red-200 text-red-700'
          }`}
        >
          {msg.ok && <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />}
          <span>{msg.text}</span>
        </div>
      )}

      {mode !== 'cloud' ? (
        <div className="p-4 rounded-xl bg-amber-50/70 border border-amber-200 text-xs text-amber-900 leading-relaxed">
          You are currently viewing <strong>Local Workspace (This Device)</strong>. Click{' '}
          <strong>Connect Google Sync</strong> above with your Super Admin Google account to see pending requests from your friend&apos;s phone and enable live Firebase sync on all devices.
        </div>
      ) : (
        <div className="space-y-4">
          {unsyncedLocalCount > 0 && (
            <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-emerald-900">
                This device has <strong>{unsyncedLocalCount} local member(s)</strong> not yet synced to Firebase Cloud.
              </p>
              <button
                type="button"
                disabled={busyUid === '__merge__'}
                onClick={() => void handleMerge()}
                className="px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg whitespace-nowrap"
              >
                {busyUid === '__merge__' ? 'Merging...' : 'Merge Local Data to Cloud'}
              </button>
            </div>
          )}

          <div className="grid lg:grid-cols-2 gap-4">
            {/* Pending Requests */}
            <div className="border border-slate-200 rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-slate-900">
                  Pending Device Requests ({pendingRequests.length})
                </h3>
                <span className="text-[11px] text-slate-500">Live</span>
              </div>

              {pendingRequests.length === 0 ? (
                <p className="text-xs text-slate-500 py-3">
                  No pending requests. On your friend&apos;s phone, tap{' '}
                  <strong>Connect Firebase Cloud (Google)</strong> →{' '}
                  <strong>Request Cloud Sync Access</strong>.
                </p>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {pendingRequests.map((req) => (
                    <li
                      key={req.uid}
                      className="py-2.5 flex flex-wrap items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-900 truncate">
                          {req.name}
                        </p>
                        <p className="text-[11px] font-mono text-slate-500 truncate">
                          {req.email}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={busyUid === req.uid}
                          onClick={() =>
                            void handleApprove({
                              uid: req.uid,
                              email: req.email,
                              name: req.name,
                            })
                          }
                          className="px-2.5 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg inline-flex items-center gap-1"
                        >
                          <UserCheck className="w-3.5 h-3.5" />
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => void onDismissCloudAccess(req.uid)}
                          aria-label={`Dismiss request from ${req.email}`}
                          className="p-1.5 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-lg"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Approved Accounts */}
            <div className="border border-slate-200 rounded-xl p-4 space-y-3">
              <h3 className="text-xs font-semibold text-slate-900">
                Approved Cloud Accounts ({cloudAdmins.length + 1})
              </h3>
              <ul className="divide-y divide-slate-100">
                <li className="py-2 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900">Owner Super Admin</p>
                    <p className="text-[11px] font-mono text-slate-500 truncate">
                      vmswabeeh552@gmail.com
                    </p>
                  </div>
                  <span className="text-[11px] font-medium text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded">
                    Owner
                  </span>
                </li>
                {cloudAdmins.map((adm) => (
                  <li key={adm.uid} className="py-2 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 truncate">
                        {adm.name}
                        {adm.email === currentEmail ? ' (You)' : ''}
                      </p>
                      <p className="text-[11px] font-mono text-slate-500 truncate">
                        {adm.email}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void onRemoveCloudAdmin(adm.uid)}
                      aria-label={`Remove cloud access for ${adm.email}`}
                      className="p-1.5 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-lg shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Manual Approve by UID */}
          <form
            onSubmit={handleManualSubmit}
            className="pt-3 border-t border-slate-200 grid sm:grid-cols-12 gap-2.5 items-end"
          >
            <div className="sm:col-span-4">
              <label htmlFor="cloud-approve-uid" className="block text-[11px] font-medium text-slate-600 mb-1">
                Friend&apos;s Google User ID (UID)
              </label>
              <input
                id="cloud-approve-uid"
                type="text"
                value={manualUid}
                onChange={(e) => setManualUid(e.target.value)}
                placeholder="Paste UID from friend's screen"
                className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-lg"
                required
              />
            </div>
            <div className="sm:col-span-4">
              <label htmlFor="cloud-approve-email" className="block text-[11px] font-medium text-slate-600 mb-1">
                Friend&apos;s Google Email
              </label>
              <input
                id="cloud-approve-email"
                type="email"
                value={manualEmail}
                onChange={(e) => setManualEmail(e.target.value)}
                placeholder="friend@gmail.com"
                className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
                required
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="cloud-approve-name" className="block text-[11px] font-medium text-slate-600 mb-1">
                Name
              </label>
              <input
                id="cloud-approve-name"
                type="text"
                value={manualName}
                onChange={(e) => setManualName(e.target.value)}
                placeholder="Optional"
                className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
              />
            </div>
            <div className="sm:col-span-2">
              <button
                type="submit"
                disabled={busyUid !== null}
                className="w-full px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                <UserPlus className="w-3.5 h-3.5" />
                Add
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}
