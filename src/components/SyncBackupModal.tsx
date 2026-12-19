import React, { useRef, useState } from 'react';
import {
  CheckCircle2,
  Cloud,
  CloudOff,
  Download,
  HardDrive,
  Upload,
  X,
} from 'lucide-react';
import type { MergeStats, WorkspacePayload } from '../utils/workspaceSync';
import { parseBackupFileJson, triggerBackupDownload } from '../utils/workspaceSync';

interface SyncBackupModalProps {
  open: boolean;
  mode: 'local' | 'cloud';
  canSyncCloud: boolean;
  isSuperAdmin: boolean;
  localMemberCount: number;
  legacyDemoCount?: number;
  currentData: WorkspacePayload;
  cloudBusy?: boolean;
  onClose: () => void;
  onConnectCloud?: () => Promise<void>;
  onImportMerge: (
    payload: Partial<WorkspacePayload>
  ) => Promise<{ ok: boolean; error?: string; stats?: MergeStats }>;
  onMergeLocalToCloud?: () => Promise<{ ok: boolean; error?: string; stats?: MergeStats }>;
  onRemoveLegacyDemo?: () => Promise<{ ok: boolean; removedCount: number; error?: string }>;
}

function summarizeStats(stats: MergeStats): string {
  const parts: string[] = [];
  if (stats.membersAdded > 0) parts.push(`${stats.membersAdded} new member(s) added`);
  if (stats.membersUpdated > 0) parts.push(`${stats.membersUpdated} member(s) updated`);
  if (stats.purchasesAdded > 0) parts.push(`${stats.purchasesAdded} BV entry(ies) added`);
  if (stats.subAdminsAdded > 0) parts.push(`${stats.subAdminsAdded} admin(s) added`);
  if (stats.noticesAdded > 0) parts.push(`${stats.noticesAdded} notice(s) added`);
  return parts.length > 0 ? parts.join(', ') : 'All records were already up to date (0 deleted).';
}

export function SyncBackupModal({
  open,
  mode,
  canSyncCloud,
  isSuperAdmin,
  localMemberCount,
  legacyDemoCount = 0,
  currentData,
  cloudBusy = false,
  onClose,
  onConnectCloud,
  onImportMerge,
  onMergeLocalToCloud,
  onRemoveLegacyDemo,
}: SyncBackupModalProps) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [statusMsg, setStatusMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  if (!open) return null;

  const handleDownload = () => {
    triggerBackupDownload(currentData, mode);
    setStatusMsg({
      ok: true,
      text: `Backup downloaded with ${currentData.members.length} member(s) and ${currentData.purchases.length} BV entry(ies).`,
    });
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setStatusMsg(null);
    setBusy(true);
    try {
      const text = await file.text();
      const parsed = parseBackupFileJson(text);
      if (!parsed.ok || !parsed.payload) {
        setStatusMsg({ ok: false, text: parsed.error || 'Invalid backup file.' });
        return;
      }
      const res = await onImportMerge(parsed.payload);
      if (!res.ok) {
        setStatusMsg({ ok: false, text: res.error || 'Could not merge backup file.' });
      } else {
        setStatusMsg({
          ok: true,
          text: `Backup merged safely: ${res.stats ? summarizeStats(res.stats) : 'Done.'}`,
        });
      }
    } finally {
      setBusy(false);
    }
  };

  const handleMergeLocal = async () => {
    if (!onMergeLocalToCloud) return;
    setStatusMsg(null);
    setBusy(true);
    try {
      const res = await onMergeLocalToCloud();
      if (!res.ok) {
        setStatusMsg({ ok: false, text: res.error || 'Could not upload local data to Firebase Cloud.' });
      } else {
        setStatusMsg({
          ok: true,
          text: `Merged local device data into Firebase Cloud: ${res.stats ? summarizeStats(res.stats) : 'Done.'}`,
        });
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Sync and Backup"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-3 sm:p-4"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg max-h-[92vh] overflow-y-auto">
        <div className="sticky top-0 z-10 bg-white px-5 sm:px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                mode === 'cloud'
                  ? 'bg-emerald-50 text-emerald-700'
                  : 'bg-amber-50 text-amber-700'
              }`}
            >
              {mode === 'cloud' ? <Cloud className="w-4 h-4" /> : <CloudOff className="w-4 h-4" />}
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-slate-900 truncate">
                Sync &amp; Backup Data
              </h2>
              <p className="text-xs text-slate-500 truncate">
                {mode === 'cloud'
                  ? 'Live real-time sync active across all approved devices'
                  : 'Local Workspace — saved on this device only'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Sync and Backup modal"
            className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-4">
          {statusMsg && (
            <div
              role="status"
              className={`p-3 rounded-lg text-xs border flex items-start gap-2 ${
                statusMsg.ok
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-red-50 border-red-200 text-red-700'
              }`}
            >
              {statusMsg.ok && <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />}
              <span>{statusMsg.text}</span>
            </div>
          )}

          {/* Storage Explanation */}
          <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
              {mode === 'cloud' ? (
                <Cloud className="w-4 h-4 text-emerald-700" />
              ) : (
                <HardDrive className="w-4 h-4 text-amber-700" />
              )}
              <span>
                Current Storage:{' '}
                {mode === 'cloud' ? 'Firebase Cloud Firestore' : 'Browser Local Storage (This Device Only)'}
              </span>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              {mode === 'cloud'
                ? 'Live sync is ON: every member, BV update, Insert Between, and notice saved here updates automatically in real time on every approved Google device. You can also import a backup JSON below without deleting anything in Cloud.'
                : 'Signing in with ID & password stores changes only in this browser. To connect all devices permanently, tap Connect Google Sync and approve your friend’s Google account under Manage Admins → Firebase Cloud Access.'}
            </p>
            <p className="text-[11px] text-slate-500 pt-1 font-mono tabular-nums">
              Currently visible: {currentData.members.length} member(s) · {currentData.purchases.length} BV entry(ies)
            </p>
          </div>

          {/* 1. Export & Import Merge (Zero Data Loss) */}
          <div className="space-y-2.5">
            <h3 className="text-xs font-semibold text-slate-800">
              Transfer &amp; Protect Data (Never Deletes Existing Records)
            </h3>
            <div className="grid sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={handleDownload}
                className="px-3.5 py-2.5 text-xs font-semibold text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg flex items-center justify-center gap-2"
              >
                <Download className="w-4 h-4 text-emerald-700" />
                Download Backup (.json)
              </button>

              <button
                type="button"
                disabled={busy || cloudBusy}
                onClick={() => fileRef.current?.click()}
                className="px-3.5 py-2.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg flex items-center justify-center gap-2"
              >
                <Upload className="w-4 h-4" />
                {busy ? 'Merging...' : 'Import & Merge (.json)'}
              </button>
              <input
                ref={fileRef}
                type="file"
                accept="application/json,.json"
                className="hidden"
                onChange={handleFileChange}
              />
            </div>
            <p className="text-[11px] text-slate-500">
              Importing merges by Member ID, keeps all real records from both files without erasing anything, and automatically skips old demo accounts.
            </p>
          </div>

          {isSuperAdmin && legacyDemoCount > 0 && onRemoveLegacyDemo && (
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-amber-900 flex-1 min-w-[200px]">
                Found <strong>{legacyDemoCount}</strong> old demo record(s). Remove only those demo records without affecting any real accounts.
              </p>
              <button
                type="button"
                disabled={busy || cloudBusy}
                onClick={() => {
                  setStatusMsg(null);
                  setBusy(true);
                  void onRemoveLegacyDemo()
                    .then((res) => {
                      setStatusMsg(
                        res.ok
                          ? { ok: true, text: `Removed ${res.removedCount} old demo record(s). Real accounts were untouched.` }
                          : { ok: false, text: res.error || 'Could not remove old demo records.' }
                      );
                    })
                    .finally(() => setBusy(false));
                }}
                className="px-3 py-1.5 text-xs font-semibold text-amber-900 bg-white border border-amber-300 hover:bg-amber-100 disabled:opacity-60 rounded-lg whitespace-nowrap"
              >
                Remove Old Demo Records
              </button>
            </div>
          )}

          {/* 2. Firebase Cloud Sync */}
          {canSyncCloud && (
            <div className="pt-4 border-t border-slate-200 space-y-2.5">
              <h3 className="text-xs font-semibold text-slate-800">
                Firebase Cloud Sync
              </h3>
              {mode !== 'cloud' && onConnectCloud ? (
                <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 bg-emerald-50/60 border border-emerald-200 rounded-xl">
                  <p className="text-xs text-emerald-900 flex-1 min-w-[200px]">
                    Connect the Admin Google account to store and view your team in Firebase Cloud across devices.
                  </p>
                  <button
                    type="button"
                    onClick={() => void onConnectCloud()}
                    className="px-3.5 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg whitespace-nowrap"
                  >
                    Connect Google Sync
                  </button>
                </div>
              ) : isSuperAdmin && onMergeLocalToCloud ? (
                <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 bg-emerald-50/60 border border-emerald-200 rounded-xl">
                  <p className="text-xs text-emerald-900 flex-1 min-w-[200px]">
                    This browser has <strong>{localMemberCount}</strong> saved local member(s). Merge them safely into Firebase Cloud without overwriting newer records.
                  </p>
                  <button
                    type="button"
                    disabled={busy || cloudBusy}
                    onClick={() => void handleMergeLocal()}
                    className="px-3.5 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg whitespace-nowrap"
                  >
                    {busy ? 'Uploading...' : 'Merge Local Data to Cloud'}
                  </button>
                </div>
              ) : null}
            </div>
          )}

          <div className="pt-3 border-t border-slate-200 flex justify-end">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
