/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import { useEffect, useState } from 'react';
import { AdminWorkspace } from './components/AdminWorkspace';
import { CloudAccessGate } from './components/CloudAccessGate';
import { ErrorBoundary } from './components/ErrorBoundary';
import { MemberWorkspace } from './components/MemberWorkspace';
import { PortalLogin } from './components/PortalLogin';
import { ThemeEditorModal } from './components/ThemeEditorModal';
import { useBusinessStore } from './store/useBusinessStore';
import {
  applyThemeToDocument,
  loadSavedTheme,
  saveThemeConfig,
  type AppThemeConfig,
} from './utils/theme';
import { isAnyAdminRole } from './utils/treeLogic';

function AppShell() {
  const store = useBusinessStore();
  const [theme, setTheme] = useState<AppThemeConfig>(() => {
    const initial = loadSavedTheme();
    applyThemeToDocument(initial);
    return initial;
  });
  const [themeOpen, setThemeOpen] = useState(false);

  useEffect(() => {
    applyThemeToDocument(theme);
    saveThemeConfig(theme);
  }, [theme]);

  const openThemeEditor = () => setThemeOpen(true);

  let view;
  if (!store.session) {
    view = (
      <PortalLogin
        appName={store.data.settings.appName || 'Heebaws'}
        authStatus={store.authStatus}
        cloudError={store.cloudError}
        refreshing={store.refreshing}
        onRefresh={store.refreshWorkspace}
        onConnectCloud={store.signInAdminWithGoogle}
        onClaimAdmin={store.claimAdminAccount}
        onLogin={store.loginWithCredentials}
        onOpenThemeEditor={openThemeEditor}
      />
    );
  } else if (store.session.mode === 'cloud' && store.needsCloudApproval && store.session.uid) {
    view = (
      <CloudAccessGate
        appName={store.data.settings.appName || 'Heebaws'}
        email={store.session.email || ''}
        displayName={store.session.displayName}
        uid={store.session.uid}
        localMemberCount={store.localMemberCount}
        localData={store.localDataSnapshot}
        accessRequest={store.myAccessRequest}
        busy={store.loadingCloud}
        error={store.cloudError}
        onRequestAccess={store.requestCloudAccess}
        onCheckApproval={store.checkCloudAccessAndEnter}
        onSignOut={store.logout}
      />
    );
  } else if (isAnyAdminRole(store.session.role)) {
    view = (
      <AdminWorkspace
        session={store.session}
        authStatus={store.authStatus}
        members={store.data.members}
        products={store.data.products}
        purchases={store.data.purchases}
        rankRules={store.data.rankRules}
        notices={store.data.notices}
        settlements={store.data.settlements}
        settings={store.data.settings}
        subAdmins={store.data.subAdmins}
        cloudEmpty={store.cloudEmpty}
        loadingCloud={store.loadingCloud}
        autoSyncNote={store.autoSyncNote}
        onDismissAutoSyncNote={store.clearAutoSyncNote}
        localMemberCount={store.localMemberCount}
        legacyDemoCount={store.legacyDemoCount}
        unsyncedLocalCount={store.unsyncedLocalCount}
        cloudAdmins={store.cloudAdmins}
        cloudRequests={store.cloudRequests}
        refreshing={store.refreshing}
        onRefresh={store.refreshWorkspace}
        onSeedCloud={store.seedCloudWorkspace}
        onConnectCloud={store.signInAdminWithGoogle}
        onApproveCloudAccess={store.approveCloudAccess}
        onDismissCloudAccess={store.dismissCloudAccess}
        onRemoveCloudAdmin={store.removeCloudAdmin}
        onImportMerge={store.importMergeWorkspace}
        onMergeLocalToCloud={store.mergeLocalToCloud}
        onRemoveLegacyDemo={store.removeLegacyDemoRecords}
        onChangeAdminPassword={store.changeAdminPassword}
        onChangeSubAdminPassword={store.changeSubAdminPassword}
        onAddSubAdmin={store.addSubAdmin}
        onCreateAdminOrganization={store.createAdminOrganization}
        onUpdateSubAdmin={store.updateSubAdmin}
        onDeleteSubAdmin={store.deleteSubAdmin}
        onUpdateAppName={store.updateAppName}
        onOpenThemeEditor={openThemeEditor}
        onLogout={store.logout}
        onAddMember={store.addMember}
        onUpdateMember={store.updateMember}
        onInsertMemberBetween={store.insertMemberBetween}
        onUpdateMemberBvDirect={store.updateMemberBvDirect}
        onAdminLogBvEntry={store.logBvEntry}
        onAdminUpdateBvEntry={store.adminUpdateBvEntry}
        onSaveProduct={store.saveProduct}
        onDeleteProduct={store.deleteProduct}
        onSaveRankRule={store.saveRankRule}
        onDeleteRankRule={store.deleteRankRule}
        onUpdateSettings={store.updateBusinessSettings}
        onRunSettlement={store.runWeeklySettlement}
        onSaveNotice={store.saveNotice}
        onDeleteNotice={store.deleteNotice}
      />
    );
  } else {
    const leaderId = store.session.memberId || '';
    view = (
      <MemberWorkspace
        session={store.session}
        allMembers={store.data.members}
        products={store.data.products}
        purchases={store.data.purchases}
        rankRules={store.data.rankRules}
        notices={store.data.notices}
        settlements={store.data.settlements}
        settings={store.data.settings}
        subAdmins={store.data.subAdmins}
        refreshing={store.refreshing}
        onRefresh={store.refreshWorkspace}
        onImportMerge={store.importMergeWorkspace}
        onLogout={store.logout}
        onOpenThemeEditor={openThemeEditor}
        onChangePassword={(currentPassword, newPassword) =>
          store.changeMemberPassword(leaderId, currentPassword, newPassword)
        }
        onLogBvEntry={(input) => store.leaderLogBvEntry(leaderId, input)}
        onUpdateBvEntry={(purchaseId, updates) =>
          store.leaderUpdateBvEntry(leaderId, purchaseId, updates)
        }
        onUpdateMemberBvDirect={store.updateMemberBvDirect}
        onAddDownlineMember={store.addMember}
        onInsertMemberBetween={store.insertMemberBetween}
        onUpdateDownlineMember={(targetMemberId, updates) =>
          store.leaderUpdateMember(leaderId, targetMemberId, updates)
        }
      />
    );
  }

  return (
    <>
      {view}
      <ThemeEditorModal
        open={themeOpen}
        theme={theme}
        onChange={setTheme}
        onClose={() => setThemeOpen(false)}
      />
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppShell />
    </ErrorBoundary>
  );
}
