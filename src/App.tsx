/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import { useEffect, useState } from 'react';
import { AdminWorkspace } from './components/AdminWorkspace';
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
        onClaimAdmin={store.claimAdminAccount}
        onLogin={store.loginWithCredentials}
        onOpenThemeEditor={openThemeEditor}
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
        refreshing={store.refreshing}
        onRefresh={store.refreshWorkspace}
        onSeedCloud={store.seedCloudWorkspace}
        onConnectCloud={store.signInAdminWithGoogle}
        onChangeAdminPassword={store.changeAdminPassword}
        onChangeSubAdminPassword={store.changeSubAdminPassword}
        onAddSubAdmin={store.addSubAdmin}
        onCreateAdminOrganization={store.createAdminOrganization}
        onUpdateSubAdmin={store.updateSubAdmin}
        onDeleteSubAdmin={store.deleteSubAdmin}
        onUpdateAppName={store.updateAppName}
        onOpenThemeEditor={openThemeEditor}
        onResetDemo={store.resetDemoData}
        onLogout={store.logout}
        onAddMember={store.addMember}
        onUpdateMember={store.updateMember}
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
        purchases={store.data.purchases}
        rankRules={store.data.rankRules}
        notices={store.data.notices}
        settings={store.data.settings}
        subAdmins={store.data.subAdmins}
        refreshing={store.refreshing}
        onRefresh={store.refreshWorkspace}
        onLogout={store.logout}
        onOpenThemeEditor={openThemeEditor}
        onChangePassword={(currentPassword, newPassword) =>
          store.changeMemberPassword(leaderId, currentPassword, newPassword)
        }
        onLogBvEntry={(input) => store.leaderLogBvEntry(leaderId, input)}
        onUpdateBvEntry={(purchaseId, updates) =>
          store.leaderUpdateBvEntry(leaderId, purchaseId, updates)
        }
        onAddDownlineMember={store.addMember}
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
