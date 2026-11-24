import React, { Suspense, lazy, useState, useEffect } from 'react';
import { Loader2 } from 'lucide-react';
import { ThemeProvider } from './context/ThemeContext';
import { NotificationProvider } from './context/NotificationContext';
import { Sidebar, MainTab, SubTab } from './components/Sidebar';
import { Header } from './components/Header';
import { LoginPage } from './views/LoginPage';
import { PersonnelSettingsModal } from './components/auth/PersonnelSettingsModal';

const ExecutiveDashboardView = lazy(() =>
  import('./views/ExecutiveDashboardView').then((m) => ({ default: m.ExecutiveDashboardView }))
);
const TechnicalView = lazy(() =>
  import('./views/TechnicalView').then((m) => ({ default: m.TechnicalView }))
);
const FinancialView = lazy(() =>
  import('./views/FinancialView').then((m) => ({ default: m.FinancialView }))
);
const InstitutionalView = lazy(() =>
  import('./views/InstitutionalView').then((m) => ({ default: m.InstitutionalView }))
);
const RequestApprovalView = lazy(() =>
  import('./views/RequestApprovalView').then((m) => ({ default: m.RequestApprovalView }))
);
const CalendarView = lazy(() =>
  import('./views/CalendarView').then((m) => ({ default: m.CalendarView }))
);
const MyAssignedTasksView = lazy(() =>
  import('./views/MyAssignedTasksView').then((m) => ({ default: m.MyAssignedTasksView }))
);
const AdminPersonnelView = lazy(() =>
  import('./views/AdminPersonnelView').then((m) => ({ default: m.AdminPersonnelView }))
);
const AdminBatchesBarangaysView = lazy(() =>
  import('./views/admin/AdminBatchesBarangaysView').then((m) => ({
    default: m.AdminBatchesBarangaysView,
  }))
);
const AdminAllowanceRatesView = lazy(() =>
  import('./views/admin/AdminAllowanceRatesView').then((m) => ({
    default: m.AdminAllowanceRatesView,
  }))
);
import { ACTION_PERMISSION_FLAGS, ALL_SUBTAB_IDS, PersonnelAccount } from './types/auth';
import { AccountStatusType } from './types/accountStatus';
import { INSTITUTIONAL_SUB_ITEMS } from './types/institutionalPdf';
import { AccountTaggingFilterPreset } from './types/technicalSummary';
import { ServiceMemoStatus } from './types/serviceMemo';
import { API_BASE } from './config/apiConfig';
import { authFetch, getAuthToken, sanitizeUserForStorage } from './utils/authToken';

const getModuleForSubtab = (subtabId: string): MainTab => {
  if (subtabId === 'overview') return 'home';
  if (subtabId.startsWith('tech-')) return 'technical';
  if (subtabId.startsWith('fin-')) return 'financial';
  if (subtabId.startsWith('inst-')) return 'institutional';
  if (subtabId.startsWith('req-')) return 'requests';
  if (subtabId.startsWith('general-')) return 'general';
  if (subtabId.startsWith('admin-')) return 'admin';
  return 'home';
};

const getInitialLanding = (user: PersonnelAccount): { tab: MainTab; subTab: SubTab } => {
  const hasOverview = Array.isArray(user.allowed_subtabs)
    ? user.allowed_subtabs.includes('overview')
    : user.is_admin;

  if (hasOverview) {
    return { tab: 'home', subTab: 'overview' };
  }

  if (user.allowed_subtabs && user.allowed_subtabs.length > 0) {
    const first = user.allowed_subtabs.find(
      (id) =>
        (ALL_SUBTAB_IDS as readonly string[]).includes(id) &&
        !(ACTION_PERMISSION_FLAGS as readonly string[]).includes(id) &&
        (user.is_admin || !id.startsWith('admin-'))
    ) as SubTab | undefined;
    if (first) {
      return { tab: getModuleForSubtab(first), subTab: first };
    }
  }

  if (user.is_admin) {
    return { tab: 'admin', subTab: 'admin-accounts' };
  }

  return { tab: 'general', subTab: 'general-calendar' };
};

export function AppContent() {
  const [currentUser, setCurrentUser] = useState<PersonnelAccount | null>(() => {
    try {
      const validToken = getAuthToken();
      if (!validToken) {
        localStorage.removeItem('sbu_auth_user');
        localStorage.removeItem('sbu_auth_token');
        sessionStorage.removeItem('sbu_auth_user');
        sessionStorage.removeItem('sbu_auth_token');
        return null;
      }
      const storedLocal = localStorage.getItem('sbu_auth_user');
      if (storedLocal) {
        return sanitizeUserForStorage(JSON.parse(storedLocal)) as PersonnelAccount;
      }
      const storedSession = sessionStorage.getItem('sbu_auth_user');
      if (storedSession) {
        return sanitizeUserForStorage(JSON.parse(storedSession)) as PersonnelAccount;
      }
    } catch {
      // ignore
    }
    return null;
  });

  const [currentTab, setCurrentTab] = useState<MainTab>('home');
  const [currentSubTab, setCurrentSubTab] = useState<SubTab>('overview');
  const [techStatusPreset, setTechStatusPreset] = useState<{
    status: 'all' | ServiceMemoStatus;
    nonce: number;
  } | null>(null);
  const [techTaggingPreset, setTechTaggingPreset] =
    useState<AccountTaggingFilterPreset | null>(null);
  const [deepLinkTravel, setDeepLinkTravel] = useState<{
    travelId: string;
    nonce: number;
  } | null>(null);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isDesktopSidebarHovered, setIsDesktopSidebarHovered] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);

  const isDesktopSidebarExpanded = isDesktopSidebarHovered;

  const handleLogout = () => {
    localStorage.removeItem('sbu_auth_user');
    localStorage.removeItem('sbu_auth_token');
    sessionStorage.removeItem('sbu_auth_user');
    sessionStorage.removeItem('sbu_auth_token');
    setCurrentUser(null);
    setCurrentTab('home');
    setCurrentSubTab('overview');
  };

  useEffect(() => {
    const onUnauthorized = () => {
      handleLogout();
    };
    window.addEventListener('sbu:auth-unauthorized', onUnauthorized);
    return () => window.removeEventListener('sbu:auth-unauthorized', onUnauthorized);
  }, []);

  // Sync initial tab landing on first load if user is already saved, and refresh latest profile from /api/auth/me
  useEffect(() => {
    if (currentUser) {
      const initialLanding = getInitialLanding(currentUser);
      setCurrentTab(initialLanding.tab);
      setCurrentSubTab(initialLanding.subTab);

      authFetch(`${API_BASE}/api/auth/me`)
        .then(async (res) => {
          if (res.status === 401 || res.status === 403) {
            handleLogout();
            return null;
          }
          if (!res.ok) return null;
          return res.json();
        })
        .then((fresh: PersonnelAccount | null) => {
          if (!fresh) return;
          if (!fresh.is_active) {
            handleLogout();
            return;
          }
          const clean = sanitizeUserForStorage(fresh) as PersonnelAccount;
          setCurrentUser(clean);
          const freshLanding = getInitialLanding(clean);
          if (!clean.is_admin && !clean.allowed_subtabs?.includes(initialLanding.subTab)) {
            setCurrentTab(freshLanding.tab);
            setCurrentSubTab(freshLanding.subTab);
          }
          const serialized = JSON.stringify(clean);
          if (localStorage.getItem('sbu_auth_user')) {
            localStorage.setItem('sbu_auth_user', serialized);
          }
          if (sessionStorage.getItem('sbu_auth_user')) {
            sessionStorage.setItem('sbu_auth_user', serialized);
          }
        })
        .catch(() => {});
    }
  }, []);

  const handleUpdateCurrentUser = (updated: PersonnelAccount) => {
    const clean = sanitizeUserForStorage(updated) as PersonnelAccount;
    setCurrentUser(clean);
    try {
      const serialized = JSON.stringify(clean);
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
    const clean = sanitizeUserForStorage(user) as PersonnelAccount;
    setCurrentUser(clean);
    try {
      const serialized = JSON.stringify(clean);
      if (rememberMe) {
        localStorage.setItem('sbu_auth_user', serialized);
        localStorage.setItem('sbu_auth_token', token);
        sessionStorage.removeItem('sbu_auth_user');
        sessionStorage.removeItem('sbu_auth_token');
      } else {
        sessionStorage.setItem('sbu_auth_user', serialized);
        sessionStorage.setItem('sbu_auth_token', token);
        localStorage.removeItem('sbu_auth_user');
        localStorage.removeItem('sbu_auth_token');
      }
    } catch (e) {
      console.error('Storage save error:', e);
    }

    // Smart Direct Landing: Navigate to overview if authorized, otherwise first permitted subtab
    const landing = getInitialLanding(clean);
    setCurrentTab(landing.tab);
    setCurrentSubTab(landing.subTab);
  };

  const canAccessSubtab = (subTab: SubTab): boolean => {
    if (!currentUser) return false;
    if (subTab === 'general-calendar' || subTab === 'general-my-tasks') return true;
    if (currentUser.is_admin) return true;
    if (subTab.startsWith('admin-')) return false;
    return Array.isArray(currentUser.allowed_subtabs)
      ? currentUser.allowed_subtabs.includes(subTab)
      : false;
  };

  const handleSelectTab = (tab: MainTab, subTab?: SubTab) => {
    setIsMobileMenuOpen(false);
    if (subTab) {
      if (!canAccessSubtab(subTab)) {
        if (currentUser) {
          const fallback = getInitialLanding(currentUser);
          setCurrentTab(fallback.tab);
          setCurrentSubTab(fallback.subTab);
        }
        return;
      }
      setCurrentTab(tab);
      setCurrentSubTab(subTab);
    } else {
      setCurrentTab(tab);
      switch (tab) {
        case 'home':
          setCurrentSubTab('overview');
          break;
        case 'technical':
          setCurrentSubTab('tech-alerts');
          break;
        case 'financial': {
          const finCandidates: SubTab[] = ['fin-reports', 'fin-load-collection'];
          const firstFin =
            finCandidates.find(
              (id) => currentUser?.is_admin || currentUser?.allowed_subtabs?.includes(id)
            ) || 'fin-reports';
          setCurrentSubTab(firstFin);
          break;
        }
        case 'institutional': {
          const firstArchive = INSTITUTIONAL_SUB_ITEMS.find(({ id }) => canAccessSubtab(id));
          if (firstArchive) {
            setCurrentSubTab(firstArchive.id);
          } else if (currentUser) {
            const fallback = getInitialLanding(currentUser);
            setCurrentTab(fallback.tab);
            setCurrentSubTab(fallback.subTab);
          }
          break;
        }
        case 'requests':
          setCurrentSubTab('req-travel-allowance');
          break;
        case 'general':
          setCurrentSubTab(
            canAccessSubtab('general-calendar') ? 'general-calendar' : 'general-my-tasks'
          );
          break;
        case 'admin':
          setCurrentSubTab('admin-accounts');
          break;
      }
    }
  };

  const handleQuickNavigate = (tab: MainTab, subTab: SubTab, presetStatus?: string) => {
    if (!canAccessSubtab(subTab)) return;
    setCurrentTab(tab);
    setCurrentSubTab(subTab);
    setIsMobileMenuOpen(false);
    if (presetStatus) {
      if (subTab === 'tech-tagging') {
        const normalizedStatus = (
          presetStatus === 'NEVER_LOADED' ? 'NEVER LOADED' : presetStatus
        ) as 'ALL' | AccountStatusType;
        setTechTaggingPreset({ status: normalizedStatus, nonce: Date.now() });
      } else if (subTab === 'tech-memos') {
        setTechStatusPreset({
          status: presetStatus as 'all' | ServiceMemoStatus,
          nonce: Date.now(),
        });
      }
    }
  };

  // If user is not authenticated, render Login Page
  if (!currentUser) {
    return <LoginPage onLoginSuccess={handleLoginSuccess} />;
  }

  return (
    <div className="min-h-viewport flex bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-sans transition-colors relative isolate">
      {/* Responsive Sidebar: Auto-Hover Push Rail on Desktop (lg:) + Slide-Over Drawer below lg: */}
      <Sidebar
        currentTab={currentTab}
        currentSubTab={currentSubTab}
        onSelectTab={handleSelectTab}
        isMobileOpen={isMobileMenuOpen}
        onCloseMobile={() => setIsMobileMenuOpen(false)}
        isDesktopExpanded={isDesktopSidebarExpanded}
        onDesktopHoverChange={setIsDesktopSidebarHovered}
        currentUser={currentUser}
      />

      {/* Main Content Area: Synchronized left offset pushes Header + <main> cleanly */}
      <div
        className={`flex-1 flex flex-col min-w-0 min-h-viewport overflow-x-clip transition-[padding] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
          isDesktopSidebarExpanded ? 'lg:pl-64' : 'lg:pl-20'
        }`}
      >
        {/* Header with Mobile Menu Button, User Badge, Settings, and Logout */}
        <Header
          currentTab={currentTab}
          currentSubTab={currentSubTab}
          isMobileMenuOpen={isMobileMenuOpen}
          onToggleMobileMenu={() => setIsMobileMenuOpen((prev) => !prev)}
          currentUser={currentUser}
          onLogout={handleLogout}
          onOpenSettings={() => setIsSettingsOpen(true)}
        />

        {/* Dynamic Foundational Viewport */}
        <main className="flex-1 min-w-0 py-4 sm:py-6">
          <div className="mx-auto w-full max-w-[1440px] px-4 sm:px-6 space-y-6">
            <Suspense
              fallback={
                <div className="py-20 flex flex-col items-center justify-center gap-3 text-sm text-slate-500 dark:text-slate-400">
                  <Loader2 className="w-6 h-6 animate-spin text-teal-600 dark:text-teal-400" strokeWidth={1.85} />
                  <span>Loading module...</span>
                </div>
              }
            >
            {currentTab === 'home' && (
              <ExecutiveDashboardView
                onNavigate={handleQuickNavigate}
                canAccessSubtab={canAccessSubtab}
              />
            )}

          {currentTab === 'technical' && (
            <TechnicalView
              currentSubTab={currentSubTab}
              onSubTabChange={(sub) => setCurrentSubTab(sub)}
              onNavigateToRequests={(travelId) => {
                if (travelId) {
                  setDeepLinkTravel({ travelId, nonce: Date.now() });
                }
                handleQuickNavigate('requests', 'req-travel-allowance');
              }}
              currentUser={currentUser}
              statusPreset={techStatusPreset}
              externalTaggingPreset={techTaggingPreset}
            />
          )}

          {currentTab === 'financial' && (
            <FinancialView
              currentSubTab={currentSubTab}
              onSubTabChange={(sub) => setCurrentSubTab(sub)}
              currentUser={currentUser}
            />
          )}

          {currentTab === 'institutional' && (
            <InstitutionalView
              currentSubTab={currentSubTab}
              currentUser={currentUser}
            />
          )}

          {currentTab === 'requests' && (
            <RequestApprovalView
              currentSubTab={currentSubTab}
              onSubTabChange={(sub) => setCurrentSubTab(sub)}
              deepLinkTravel={deepLinkTravel}
              onConsumeDeepLink={() => setDeepLinkTravel(null)}
              currentUser={currentUser}
            />
          )}

          {currentTab === 'general' && (
            currentSubTab === 'general-my-tasks' ? (
              <MyAssignedTasksView currentUser={currentUser} />
            ) : (
              <CalendarView currentUser={currentUser} />
            )
          )}

          {currentTab === 'admin' && (
            currentSubTab === 'admin-batches-barangays' ? (
              <AdminBatchesBarangaysView />
            ) : currentSubTab === 'admin-allowance-rates' ? (
              <AdminAllowanceRatesView />
            ) : (
              <AdminPersonnelView
                currentSubTab={currentSubTab}
                onSubTabChange={(sub) => setCurrentSubTab(sub as SubTab)}
                currentUser={currentUser}
                onUpdateCurrentUser={handleUpdateCurrentUser}
              />
            )
          )}
            </Suspense>
          </div>
        </main>
      </div>

      {/* Personnel Self-Service Settings Modal */}
      <PersonnelSettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        currentUser={currentUser}
        onPasswordChanged={() => {
          handleUpdateCurrentUser({ ...currentUser, has_password: true });
        }}
        onUserUpdated={handleUpdateCurrentUser}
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
