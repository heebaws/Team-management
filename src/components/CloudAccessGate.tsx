import React, { useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Cloud,
  Copy,
  Download,
  LogOut,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import type { CloudAccessRequest } from '../types/business';
import type { WorkspacePayload } from '../utils/workspaceSync';
import { triggerBackupDownload } from '../utils/workspaceSync';

interface CloudAccessGateProps {
  appName: string;
  email: string;
  displayName: string;
  uid: string;
  localMemberCount: number;
  localData: WorkspacePayload;
  accessRequest: CloudAccessRequest | null;
  busy?: boolean;
  error?: string | null;
  onRequestAccess: () => Promise<{ ok: boolean; error?: string }>;
  onCheckApproval: () => Promise<{ ok: boolean; approved: boolean; error?: string }>;
  onSignOut: () => Promise<void>;
}

export function CloudAccessGate({
  appName,
  email,
  displayName,
  uid,
  localMemberCount,
  localData,
  accessRequest,
  busy = false,
  error = null,
  onRequestAccess,
  onCheckApproval,
  onSignOut,
}: CloudAccessGateProps) {
  const [copied, setCopied] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [working, setWorking] = useState(false);

  const handleCopyUid = async () => {
    try {
      await navigator.clipboard.writeText(uid);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleRequest = async () => {
    setStatusMsg(null);
    setWorking(true);
    try {
      const res = await onRequestAccess();
      if (!res.ok) {
        setStatusMsg({ ok: false, text: res.error || 'Could not send access request.' });
      } else {
        setStatusMsg({
          ok: true,
          text: 'Access request sent! Ask your Super Admin to approve your email under Manage Admins → Firebase Cloud Access.',
        });
      }
    } finally {
      setWorking(false);
    }
  };

  const handleCheck = async () => {
    setStatusMsg(null);
    setWorking(true);
    try {
      const res = await onCheckApproval();
      if (!res.ok) {
        setStatusMsg({ ok: false, text: res.error || 'Could not verify approval status.' });
      } else if (!res.approved) {
        setStatusMsg({
          ok: false,
          text: 'Not approved yet. Once the Super Admin approves your account, tap Check Approval & Enter again.',
        });
      }
    } finally {
      setWorking(false);
    }
  };

  const handleDownloadLocalBackup = () => {
    triggerBackupDownload(localData, 'local');
    setStatusMsg({
      ok: true,
      text: `Saved backup of ${localMemberCount} local member(s) from this device.`,
    });
  };

  const isPending = accessRequest?.status === 'pending';

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <header className="bg-white border-b border-slate-200 px-4 sm:px-6 py-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-emerald-700 text-white font-display font-bold flex items-center justify-center shrink-0">
            {appName.charAt(0).toUpperCase()}
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-slate-900 truncate">{appName}</p>
            <p className="text-xs text-slate-500 truncate">Firebase Cloud Sync Setup</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void onSignOut()}
          className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg inline-flex items-center gap-1.5"
        >
          <LogOut className="w-3.5 h-3.5" />
          Back to Sign In
        </button>
      </header>

      <main className="flex-1 flex items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-lg bg-white border border-slate-200 rounded-2xl p-6 sm:p-7 space-y-5 shadow-xs">
          <div className="flex items-start gap-3">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                isPending ? 'bg-amber-50 text-amber-700' : 'bg-emerald-50 text-emerald-700'
              }`}
            >
              {isPending ? <Clock className="w-5 h-5" /> : <Cloud className="w-5 h-5" />}
            </div>
            <div className="min-w-0">
              <h1 className="text-lg font-semibold text-slate-900">
                {isPending ? 'Waiting for Cloud Approval' : 'Connect This Device to Firebase Cloud'}
              </h1>
              <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                To keep all member data private, only approved Google accounts can read and sync live with Firebase Cloud across devices.
              </p>
            </div>
          </div>

          <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500">Signed in as</span>
              <span className="font-semibold text-slate-900 truncate">{displayName}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500">Google Email</span>
              <span className="font-mono text-slate-900 truncate">{email}</span>
            </div>
            <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-200">
              <span className="text-slate-500 shrink-0">User ID</span>
              <button
                type="button"
                onClick={() => void handleCopyUid()}
                className="font-mono text-[11px] text-emerald-700 hover:text-emerald-800 inline-flex items-center gap-1.5 min-w-0"
              >
                <span className="truncate max-w-[200px] sm:max-w-[240px]">{uid}</span>
                {copied ? (
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <Copy className="w-3.5 h-3.5 shrink-0" />
                )}
              </button>
            </div>
          </div>

          {localMemberCount > 0 && (
            <div className="p-3.5 bg-emerald-50/70 border border-emerald-200 rounded-xl space-y-2.5">
              <div className="flex items-start gap-2 text-xs text-emerald-900">
                <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                <p className="leading-relaxed">
                  <strong>Your local data is safe.</strong> This device still has{' '}
                  <strong>{localMemberCount} member(s)</strong> saved locally. Once approved, you can merge them directly into Firebase Cloud with one click.
                </p>
              </div>
              <button
                type="button"
                onClick={handleDownloadLocalBackup}
                className="w-full px-3 py-2 text-xs font-medium text-emerald-800 bg-white border border-emerald-300 hover:bg-emerald-50 rounded-lg inline-flex items-center justify-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                Save Extra Backup Copy (.json)
              </button>
            </div>
          )}

          {(statusMsg || error) && (
            <div
              role="status"
              className={`p-3 rounded-lg text-xs border ${
                statusMsg?.ok
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-red-50 border-red-200 text-red-700'
              }`}
            >
              {statusMsg?.text || error}
            </div>
          )}

          <div className="space-y-2.5">
            {!isPending ? (
              <button
                type="button"
                disabled={working || busy}
                onClick={() => void handleRequest()}
                className="w-full px-4 py-2.5 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg inline-flex items-center justify-center gap-2"
              >
                <Cloud className="w-4 h-4" />
                {working ? 'Sending Request...' : 'Request Cloud Sync Access'}
              </button>
            ) : (
              <button
                type="button"
                disabled={working || busy}
                onClick={() => void handleCheck()}
                className="w-full px-4 py-2.5 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg inline-flex items-center justify-center gap-2"
              >
                <RefreshCw className={`w-4 h-4 ${working ? 'animate-spin' : ''}`} />
                {working ? 'Checking...' : 'Check Approval & Enter Cloud'}
              </button>
            )}

            {isPending && (
              <p className="text-[11px] text-center text-slate-500">
                Ask your Super Admin to open <strong>Manage Admins → Firebase Cloud Access</strong> and approve <strong>{email}</strong>.
              </p>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
