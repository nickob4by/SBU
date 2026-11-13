import React, { useState, useEffect } from 'react';
import { ThemeProvider } from './context/ThemeContext';
import { NotificationProvider } from './context/NotificationContext';
import { Sidebar, MainTab, SubTab } from './components/Sidebar';
import { Header } from './components/Header';
import { ExecutiveDashboardView } from './views/ExecutiveDashboardView';
import { TechnicalView } from './views/TechnicalView';
import { FinancialView } from './views/FinancialView';
import { InstitutionalView } from './views/InstitutionalView';
import { RequestApprovalView } from './views/RequestApprovalView';
import { GeneralProjectsView } from './views/GeneralProjectsView';
import { AdminPersonnelView } from './views/AdminPersonnelView';
import { AdminBatchesBarangaysView } from './views/admin/AdminBatchesBarangaysView';
import { LoginPage } from './views/LoginPage';
import { PersonnelSettingsModal } from './components/auth/PersonnelSettingsModal';
import { PersonnelAccount } from './types/auth';
import { API_BASE } from './config/apiConfig';

const getModuleForSubtab = (subtabId: string): MainTab => {
  if (subtabId === 'overview') return 'home';
  if (subtabId.startsWith('tech-')) return 'technical';
  if (subtabId.startsWith('fin-')) return 'financial';
  if (subtabId.startsWith('inst-')) return 'institutional';
  if (subtabId.startsWith('req-')) return 'requests';
  if (subtabId.startsWith('gen-')) return 'general';
  if (subtabId.startsWith('admin-')) return 'admin';
  return 'home';
};

export function AppContent() {
  const [currentUser, setCurrentUser] = useState<PersonnelAccount | null>(() => {
    try {
      const storedLocal = localStorage.getItem('sbu_auth_user');
      if (storedLocal) return JSON.parse(storedLocal);
      const storedSession = sessionStorage.getItem('sbu_auth_user');
      if (storedSession) return JSON.parse(storedSession);
    } catch {
      // ignore
    }
    return null;
  });

  const [currentTab, setCurrentTab] = useState<MainTab>('home');
  const [currentSubTab, setCurrentSubTab] = useState<SubTab>('overview');
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);

  // Sync initial tab landing on first load if user is already saved, and refresh latest permissions from backend
  useEffect(() => {
    if (currentUser) {
      if (currentUser.is_admin || currentUser.allowed_subtabs.includes('overview')) {
        setCurrentTab('home');
        setCurrentSubTab('overview');
      } else if (currentUser.allowed_subtabs && currentUser.allowed_subtabs.length > 0) {
        const first = currentUser.allowed_subtabs[0] as SubTab;
        setCurrentTab(getModuleForSubtab(first));
        setCurrentSubTab(first);
      }

      // Sync latest permissions and allowed_subtabs directly from backend database
      fetch(`${API_BASE}/api/admin/personnel`)
        .then((res) => (res.ok ? res.json() : []))
        .then((list: PersonnelAccount[]) => {
          const fresh = list.find((p) => p.id === currentUser.id || p.username === currentUser.username);
          if (fresh) {
            setCurrentUser(fresh);
            const serialized = JSON.stringify(fresh);
            if (localStorage.getItem('sbu_auth_user')) {
              localStorage.setItem('sbu_auth_user', serialized);
            }
            if (sessionStorage.getItem('sbu_auth_user')) {
              sessionStorage.setItem('sbu_auth_user', serialized);
            }
          }
        })
        .catch(() => {});
    }
  }, []);

  const handleUpdateCurrentUser = (updated: PersonnelAccount) => {
    setCurrentUser(updated);
    try {
      const serialized = JSON.stringify(updated);
      if (localStorage.getItem('sbu_auth_user')) {
        localStorage.setItem('sbu_auth_user', serialized);
      }
      if (sessionStorage.getItem('sbu_auth_user')) {
        sessionStorage.setItem('sbu_auth_user', serialized);
      }
    } catch (e) {
      console.error('Storage update error:', e);
    }
  };

  const handleLoginSuccess = (user: PersonnelAccount, token: string, rememberMe: boolean) => {
    setCurrentUser(user);
    try {
      const serialized = JSON.stringify(user);
      if (rememberMe) {
        localStorage.setItem('sbu_auth_user', serialized);
        localStorage.setItem('sbu_auth_token', token);
      } else {
        sessionStorage.setItem('sbu_auth_user', serialized);
        sessionStorage.setItem('sbu_auth_token', token);
      }
    } catch (e) {
      console.error('Storage save error:', e);
    }

    // Smart Direct Landing: Navigate to overview if authorized, otherwise first permitted subtab
    if (user.is_admin || (user.allowed_subtabs && user.allowed_subtabs.includes('overview'))) {
      setCurrentTab('home');
      setCurrentSubTab('overview');
    } else if (user.allowed_subtabs && user.allowed_subtabs.length > 0) {
      const first = user.allowed_subtabs[0] as SubTab;
      setCurrentTab(getModuleForSubtab(first));
      setCurrentSubTab(first);
    } else {
      setCurrentTab('technical');
      setCurrentSubTab('tech-memos');
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('sbu_auth_user');
    localStorage.removeItem('sbu_auth_token');
    sessionStorage.removeItem('sbu_auth_user');
    sessionStorage.removeItem('sbu_auth_token');
    setCurrentUser(null);
    setCurrentTab('home');
    setCurrentSubTab('overview');
  };

  const handleSelectTab = (tab: MainTab, subTab?: SubTab) => {
    setCurrentTab(tab);
    setIsMobileMenuOpen(false);
    if (subTab) {
      setCurrentSubTab(subTab);
    } else {
      switch (tab) {
        case 'home':
          setCurrentSubTab('overview');
          break;
        case 'technical':
          setCurrentSubTab('tech-alerts');
          break;
        case 'financial':
          setCurrentSubTab('fin-reports');
          break;
        case 'institutional':
          setCurrentSubTab('inst-committee');
          break;
        case 'requests':
          setCurrentSubTab('req-travel-allowance');
          break;
        case 'general':
          setCurrentSubTab('gen-projects');
          break;
        case 'admin':
          setCurrentSubTab('admin-accounts');
          break;
      }
    }
  };

  // If user is not authenticated, render Login Page
  if (!currentUser) {
    return <LoginPage onLoginSuccess={handleLoginSuccess} />;
  }

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-sans transition-colors">
      {/* Responsive Sidebar: Auto-hover on Desktop + Touch Slide-Over Drawer on Mobile */}
      <Sidebar
        currentTab={currentTab}
        currentSubTab={currentSubTab}
        onSelectTab={handleSelectTab}
        isMobileOpen={isMobileMenuOpen}
        onCloseMobile={() => setIsMobileMenuOpen(false)}
        currentUser={currentUser}
      />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 min-h-screen overflow-x-hidden">
        {/* Header with Mobile Menu Button, User Badge, Settings, and Logout */}
        <Header
          currentTab={currentTab}
          currentSubTab={currentSubTab}
          onToggleMobileMenu={() => setIsMobileMenuOpen((prev) => !prev)}
          currentUser={currentUser}
          onLogout={handleLogout}
          onOpenSettings={() => setIsSettingsOpen(true)}
        />

        {/* Dynamic Foundational Viewport */}
        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto space-y-6">
          {currentTab === 'home' && <ExecutiveDashboardView />}

          {currentTab === 'technical' && (
            <TechnicalView
              currentSubTab={currentSubTab}
              onSubTabChange={(sub) => setCurrentSubTab(sub)}
              currentUser={currentUser}
            />
          )}

          {currentTab === 'financial' && (
            <FinancialView
              currentSubTab={currentSubTab}
              onSubTabChange={(sub) => setCurrentSubTab(sub)}
            />
          )}

          {currentTab === 'institutional' && (
            <InstitutionalView
              currentSubTab={currentSubTab}
              onSubTabChange={(sub) => setCurrentSubTab(sub)}
            />
          )}

          {currentTab === 'requests' && (
            <RequestApprovalView
              currentSubTab={currentSubTab}
              onSubTabChange={(sub) => setCurrentSubTab(sub)}
            />
          )}

          {currentTab === 'general' && <GeneralProjectsView />}

          {currentTab === 'admin' && (
            currentSubTab === 'admin-batches-barangays' ? (
              <AdminBatchesBarangaysView />
            ) : (
              <AdminPersonnelView
                currentSubTab={currentSubTab}
                onSubTabChange={(sub) => setCurrentSubTab(sub as SubTab)}
                currentUser={currentUser}
                onUpdateCurrentUser={handleUpdateCurrentUser}
              />
            )
          )}
        </main>
      </div>

      {/* Personnel Self-Service Settings Modal */}
      <PersonnelSettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        currentUser={currentUser}
        onPasswordChanged={(newPass) => {
          setCurrentUser((prev) => (prev ? { ...prev, password: newPass } : null));
        }}
      />
    </div>
  );
}

export function App() {
  return (
    <ThemeProvider>
      <NotificationProvider>
        <AppContent />
      </NotificationProvider>
    </ThemeProvider>
  );
}

export default App;
