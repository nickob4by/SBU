import React, { useState, useEffect, useCallback, useRef } from 'react';
import type { LucideIcon } from 'lucide-react';
import {
  LayoutDashboard,
  Wrench,
  TrendingUp,
  Landmark,
  ClipboardCheck,
  Layers,
  ChevronRight,
  X,
  ShieldCheck,
} from 'lucide-react';
import { PersonnelAccount } from '../types/auth';
import { INSTITUTIONAL_SUB_ITEMS } from '../types/institutionalPdf';
import { API_BASE } from '../config/apiConfig';
import { authFetch } from '../utils/authToken';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';

export type MainTab = 'home' | 'technical' | 'financial' | 'institutional' | 'requests' | 'general' | 'admin';
export type SubTab =
  | 'overview'
  | 'tech-alerts'
  | 'tech-my-memos'
  | 'tech-memos'
  | 'tech-movements'
  | 'tech-travels'
  | 'tech-barangay'
  | 'tech-tagging'
  | 'fin-reports'
  | 'fin-load-collection'
  | 'inst-highlights'
  | 'inst-minutes'
  | 'inst-policies'
  | 'inst-resolutions'
  | 'inst-nea'
  | 'req-travel-allowance'
  | 'general-calendar'
  | 'general-my-tasks'
  | 'admin-accounts'
  | 'admin-categories'
  | 'admin-batches-barangays'
  | 'admin-allowance-rates';

interface SidebarProps {
  currentTab: MainTab;
  currentSubTab: SubTab;
  onSelectTab: (tab: MainTab, subTab?: SubTab) => void;
  isMobileOpen?: boolean;
  onCloseMobile?: () => void;
  isDesktopExpanded?: boolean;
  onDesktopHoverChange?: (hovered: boolean) => void;
  currentUser?: PersonnelAccount | null;
}

interface SidebarSubItem {
  id: SubTab;
  label: string;
  badgeCount?: number;
}

interface SidebarModuleConfig {
  key: string;
  mainTab: MainTab;
  label: string;
  icon: LucideIcon;
  fallbackSubTab: SubTab;
  sectionLabelBefore?: string;
  badgeCount?: number;
  subItems: SidebarSubItem[];
}

const isDesktopViewport = () =>
  typeof window !== 'undefined' && window.matchMedia('(min-width: 1024px)').matches;

export const Sidebar: React.FC<SidebarProps> = ({
  currentTab,
  currentSubTab,
  onSelectTab,
  isMobileOpen = false,
  onCloseMobile,
  isDesktopExpanded = false,
  onDesktopHoverChange,
  currentUser,
}) => {
  const [hoveredModule, setHoveredModule] = useState<string | null>(null);
  const [mobileOpenModules, setMobileOpenModules] = useState<Record<string, boolean>>({
    technical: true,
    financial: false,
    institutional: false,
    requests: false,
    general: false,
    admin: false,
  });

  const [pendingCounts, setPendingCounts] = useState({
    unattendedMemos: 0,
    myPendingMemos: 0,
    pendingTravelApprovals: 0,
    myPendingTasks: 0,
  });

  const hoverTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useBodyScrollLock(isMobileOpen);

  useEffect(() => {
    return () => {
      if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
    };
  }, []);

  const handleSidebarMouseEnter = () => {
    if (!isDesktopViewport()) return;
    if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
    hoverTimeoutRef.current = setTimeout(() => {
      onDesktopHoverChange?.(true);
    }, 80);
  };

  const handleSidebarMouseLeave = () => {
    if (!isDesktopViewport()) return;
    if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
    hoverTimeoutRef.current = setTimeout(() => {
      onDesktopHoverChange?.(false);
      setHoveredModule(null);
    }, 160);
  };

  const handleSidebarFocusCapture = () => {
    if (!isDesktopViewport()) return;
    if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
    onDesktopHoverChange?.(true);
  };

  const handleSidebarBlurCapture = (e: React.FocusEvent<HTMLElement>) => {
    if (!isDesktopViewport()) return;
    const nextFocused = e.relatedTarget as Node | null;
    if (nextFocused && e.currentTarget.contains(nextFocused)) return;
    if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
    hoverTimeoutRef.current = setTimeout(() => {
      onDesktopHoverChange?.(false);
      setHoveredModule(null);
    }, 120);
  };

  const canViewSubtab = useCallback(
    (subtabId: string) => {
      if (!currentUser) return true;
      if (subtabId === 'general-calendar' || subtabId === 'general-my-tasks') return true;
      if (Array.isArray(currentUser.allowed_subtabs)) {
        return currentUser.allowed_subtabs.includes(subtabId);
      }
      return Boolean(currentUser.is_admin);
    },
    [currentUser]
  );

  const canViewModule = useCallback(
    (subtabIds: string[]) => {
      if (!currentUser) return true;
      return subtabIds.some((id) => canViewSubtab(id));
    },
    [currentUser, canViewSubtab]
  );

  // Fetch subtle actionable pending counts
  useEffect(() => {
    if (!currentUser) return;

    const controller = new AbortController();
    const { signal } = controller;

    const canSeeAllMemos = canViewSubtab('tech-memos');
    const canSeeMyMemos = canViewSubtab('tech-my-memos');
    const canSeeTravelApprovals =
      canViewSubtab('req-travel-allowance') &&
      Boolean(
        currentUser.is_admin ||
          currentUser.allowed_subtabs?.includes('req-travel-allowance-approve')
      );

    const loadCounts = async () => {
      let unattendedMemos = 0;
      let myPendingMemos = 0;
      let pendingTravelApprovals = 0;
      let myPendingTasks = 0;

      const tasks: Promise<void>[] = [];

      tasks.push(
        authFetch(`${API_BASE}/api/general/tasks/mine`, { signal })
          .then((res) => (res.ok ? res.json() : []))
          .then((assignedTasks: Array<{ status?: string }>) => {
            if (!Array.isArray(assignedTasks)) return;
            myPendingTasks = assignedTasks.filter(
              (t) => String(t.status || '') !== 'Completed'
            ).length;
          })
          .catch(() => {})
      );

      if (canSeeAllMemos || canSeeMyMemos) {
        tasks.push(
          authFetch(`${API_BASE}/api/technical/memos`, { signal })
            .then((res) => (res.ok ? res.json() : []))
            .then((memos: Array<{ status?: string; assigned_personnel?: string[] }>) => {
              if (!Array.isArray(memos)) return;
              if (canSeeAllMemos) {
                unattendedMemos = memos.filter(
                  (m) => String(m.status || '').toLowerCase() === 'unattended'
                ).length;
              }
              if (canSeeMyMemos) {
                const currentName = (currentUser.name || '').toLowerCase();
                const currentUsername = (currentUser.username || '').toLowerCase();
                myPendingMemos = memos.filter((m) => {
                  const status = String(m.status || '').toLowerCase();
                  if (status === 'attended' || status === 'paid') return false;
                  const assigned = Array.isArray(m.assigned_personnel) ? m.assigned_personnel : [];
                  return assigned.some((p) => {
                    const pLower = p.toLowerCase();
                    return (
                      (currentName && pLower.includes(currentName)) ||
                      (currentUsername && pLower.includes(currentUsername)) ||
                      (currentName && currentName.includes(pLower))
                    );
                  });
                }).length;
              }
            })
            .catch(() => {})
        );
      }

      if (canSeeTravelApprovals) {
        tasks.push(
          authFetch(`${API_BASE}/api/requests/travel-allowances`, {
            signal,
          })
            .then((res) => (res.ok ? res.json() : []))
            .then((requests: Array<{ status?: string }>) => {
              if (!Array.isArray(requests)) return;
              pendingTravelApprovals = requests.filter(
                (r) => r.status === 'For Approval' || r.status === 'Resubmitted'
              ).length;
            })
            .catch(() => {})
        );
      }

      await Promise.all(tasks);

      if (!signal.aborted) {
        setPendingCounts({
          unattendedMemos,
          myPendingMemos,
          pendingTravelApprovals,
          myPendingTasks,
        });
      }
    };

    loadCounts();
    window.addEventListener('focus', loadCounts);
    window.addEventListener('sbu:tasks-updated', loadCounts);

    return () => {
      controller.abort();
      window.removeEventListener('focus', loadCounts);
      window.removeEventListener('sbu:tasks-updated', loadCounts);
    };
  }, [currentUser, canViewSubtab]);

  useEffect(() => {
    if (!isMobileOpen || !onCloseMobile) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onCloseMobile();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isMobileOpen, onCloseMobile]);

  const toggleMobileModule = (moduleKey: string) => {
    setMobileOpenModules((prev) => ({
      ...prev,
      [moduleKey]: !prev[moduleKey],
    }));
  };

  // Determine if subsections are expanded
  const isModuleOpen = (moduleKey: string, mainTab: MainTab) => {
    if (isMobileOpen) {
      return currentTab === mainTab || !!mobileOpenModules[moduleKey];
    }
    if (!isDesktopExpanded) return false;

    if (currentTab === mainTab) {
      return true;
    }

    if (hoveredModule !== null) {
      return hoveredModule === moduleKey;
    }

    return false;
  };

  const handleNavigate = (tab: MainTab, subTab?: SubTab) => {
    onSelectTab(tab, subTab);
    if (onCloseMobile) {
      onCloseMobile();
    }
  };

  const techSubtabs = ['tech-alerts', 'tech-my-memos', 'tech-memos', 'tech-movements', 'tech-travels', 'tech-barangay', 'tech-tagging'];
  const finSubtabs = ['fin-reports', 'fin-load-collection'];
  const visibleInstitutionalSubItems = INSTITUTIONAL_SUB_ITEMS.filter(
    ({ id }) => currentUser?.is_admin || canViewSubtab(id)
  );
  const reqSubtabs = ['req-travel-allowance'];
  const genSubtabs = ['general-calendar', 'general-my-tasks'];

  const getFirstAllowedSubtab = (subtabs: string[], fallback: SubTab): SubTab => {
    const found = subtabs.find((s) => canViewSubtab(s));
    return (found as SubTab) || fallback;
  };

  const isExpanded = isMobileOpen || isDesktopExpanded;

  const labelTransitionClass = `overflow-hidden whitespace-nowrap transition-[opacity,transform,max-width,margin] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
    isExpanded
      ? 'opacity-100 max-w-[180px] ml-2.5 translate-x-0'
      : 'opacity-0 max-w-0 ml-0 -translate-x-2 pointer-events-none'
  }`;

  const getModuleButtonClass = (isActive: boolean) =>
    `w-full flex items-center justify-start px-2.5 py-2 rounded-xl text-[13px] font-medium transition-colors group cursor-pointer ${
      isActive
        ? 'bg-teal-50/90 dark:bg-teal-950/50 border border-teal-200/70 dark:border-teal-500/30 text-teal-900 dark:text-teal-200 font-medium'
        : 'text-slate-600 dark:text-slate-300 border border-transparent hover:bg-slate-100/80 dark:hover:bg-slate-800/80 hover:text-slate-900 dark:hover:text-white'
    }`;

  const getModuleIconTileClass = (isActive: boolean) =>
    `relative w-8 h-8 rounded-lg shrink-0 flex items-center justify-center transition-colors ${
      isActive
        ? 'bg-teal-600 text-white'
        : 'bg-slate-100/80 dark:bg-slate-800 text-slate-500 dark:text-slate-400 group-hover:bg-slate-200/70 dark:group-hover:bg-slate-700/80 group-hover:text-slate-700 dark:group-hover:text-slate-200'
    }`;

  const getSubItemClass = (isActive: boolean) =>
    `w-full flex items-center justify-between gap-2 text-left py-1.5 px-3 rounded-lg text-[13px] transition-colors cursor-pointer ${
      isActive
        ? 'bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300 font-semibold'
        : 'font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100/80 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-slate-100'
    }`;

  const renderCountBadge = (count: number | undefined, active: boolean) => {
    if (!count || count <= 0) return null;
    return (
      <span
        className={`min-w-[18px] h-[18px] px-1.5 rounded-full text-[11px] font-semibold tabular-nums inline-flex items-center justify-center shrink-0 ${
          active
            ? 'bg-teal-100/90 dark:bg-teal-900/70 text-teal-800 dark:text-teal-200'
            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
        }`}
      >
        {count > 99 ? '99+' : count}
      </span>
    );
  };

  const techBadgeCount = canViewSubtab('tech-memos')
    ? pendingCounts.unattendedMemos
    : canViewSubtab('tech-my-memos')
      ? pendingCounts.myPendingMemos
      : 0;

  const reqBadgeCount = canViewSubtab('req-travel-allowance')
    ? pendingCounts.pendingTravelApprovals
    : 0;

  const generalBadgeCount = pendingCounts.myPendingTasks;

  const moduleConfigs: Array<SidebarModuleConfig & { visible: boolean }> = [
    {
      key: 'technical',
      mainTab: 'technical',
      label: 'Technical',
      icon: Wrench,
      fallbackSubTab: getFirstAllowedSubtab(techSubtabs, 'tech-alerts'),
      visible: canViewModule(techSubtabs),
      badgeCount: techBadgeCount,
      subItems: [
        { id: 'tech-alerts' as SubTab, label: 'Overview & Alerts' },
        {
          id: 'tech-my-memos' as SubTab,
          label: 'My Service Memos',
          badgeCount: pendingCounts.myPendingMemos,
        },
        {
          id: 'tech-memos' as SubTab,
          label: 'Service Memos',
          badgeCount: pendingCounts.unattendedMemos,
        },
        { id: 'tech-movements' as SubTab, label: 'Unit Movement & Deployment' },
        { id: 'tech-travels' as SubTab, label: 'Field Travel Scheduling' },
        { id: 'tech-barangay' as SubTab, label: 'Barangay Visits' },
        { id: 'tech-tagging' as SubTab, label: 'Active / Dormant Tagging' },
      ].filter((item) => canViewSubtab(item.id)),
    },
    {
      key: 'financial',
      mainTab: 'financial',
      label: 'Financial',
      icon: TrendingUp,
      fallbackSubTab: getFirstAllowedSubtab(finSubtabs, 'fin-reports'),
      visible: canViewModule(finSubtabs),
      subItems: [
        { id: 'fin-reports' as SubTab, label: 'Monthly Reports' },
        { id: 'fin-load-collection' as SubTab, label: 'Daily Load Collection' },
      ].filter((item) => canViewSubtab(item.id)),
    },
    {
      key: 'institutional',
      mainTab: 'institutional',
      label: 'Institutional',
      icon: Landmark,
      fallbackSubTab: visibleInstitutionalSubItems[0]?.id ?? 'inst-highlights',
      visible: visibleInstitutionalSubItems.length > 0,
      subItems: visibleInstitutionalSubItems,
    },
    {
      key: 'requests',
      mainTab: 'requests',
      label: 'Request and Approvals',
      icon: ClipboardCheck,
      fallbackSubTab: getFirstAllowedSubtab(reqSubtabs, 'req-travel-allowance'),
      visible: canViewModule(reqSubtabs),
      badgeCount: reqBadgeCount,
      subItems: [
        {
          id: 'req-travel-allowance' as SubTab,
          label: 'Travel Allowances',
          badgeCount: pendingCounts.pendingTravelApprovals,
        },
      ].filter((item) => canViewSubtab(item.id)),
    },
    {
      key: 'general',
      mainTab: 'general',
      label: 'General',
      icon: Layers,
      fallbackSubTab: getFirstAllowedSubtab(genSubtabs, 'general-calendar'),
      visible: canViewModule(genSubtabs),
      badgeCount: generalBadgeCount,
      subItems: [
        { id: 'general-calendar' as SubTab, label: 'Calendar' },
        {
          id: 'general-my-tasks' as SubTab,
          label: 'My Assigned Tasks',
          badgeCount: pendingCounts.myPendingTasks,
        },
      ].filter((item) => canViewSubtab(item.id)),
    },
    {
      key: 'admin',
      mainTab: 'admin',
      label: 'Administration',
      icon: ShieldCheck,
      fallbackSubTab: 'admin-accounts',
      sectionLabelBefore: 'System',
      visible: Boolean(currentUser?.is_admin),
      subItems: [
        { id: 'admin-accounts', label: 'Accounts' },
        { id: 'admin-categories', label: 'Personnel Category' },
        { id: 'admin-batches-barangays', label: 'Project Batch and Barangay' },
        { id: 'admin-allowance-rates', label: 'Travel Allowance Rates' },
      ],
    },
  ];

  return (
    <>
      {/* ========================================================
          MOBILE / TABLET BACKDROP OVERLAY (< lg:)
         ======================================================== */}
      {isMobileOpen && (
        <div
          className="fixed inset-0 bg-slate-950/65 z-40 lg:hidden overscroll-contain transition-opacity duration-200"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}

      {/* ========================================================
          RESPONSIVE SIDEBAR
          Desktop (lg:): Auto-Hover + Pinnable Push Rail (lg:w-64 open / lg:w-20 collapsed)
          Mobile / Tablet (< lg:): Slide-Over Touch Drawer (w-72 with backdrop)
         ======================================================== */}
      <aside
        aria-label="Primary navigation"
        onMouseEnter={handleSidebarMouseEnter}
        onMouseLeave={handleSidebarMouseLeave}
        onFocusCapture={handleSidebarFocusCapture}
        onBlurCapture={handleSidebarBlurCapture}
        className={`fixed top-0 left-0 h-viewport z-50 flex flex-col bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 select-none overflow-hidden touch-pan-y transition-[width,transform] lg:transition-[width] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-[width] motion-reduce:transition-none ${
          isMobileOpen
            ? 'w-72 translate-x-0 shadow-2xl'
            : '-translate-x-full lg:translate-x-0'
        } ${
          isDesktopExpanded
            ? 'lg:w-64 lg:shadow-lg lg:shadow-slate-950/5 dark:lg:shadow-slate-950/40'
            : 'lg:w-20 lg:shadow-none'
        }`}
      >
        {/* ========================================================
            INTEGRATED BRAND HEADER
            Amber accent reserved strictly for the SBU badge.
           ======================================================== */}
        <div
          className={`h-16 px-4 border-b border-slate-100 dark:border-slate-800 shrink-0 flex items-center ${
            isExpanded ? 'justify-between gap-2' : 'justify-center'
          }`}
        >
          <button
            type="button"
            className={`flex items-center min-w-0 text-left cursor-pointer rounded-xl py-1 px-1 hover:bg-slate-100/70 dark:hover:bg-slate-800/60 transition-colors ${
              isExpanded ? '-ml-1' : 'justify-center'
            }`}
            onClick={() => handleNavigate('home', 'overview')}
            aria-label="Return to Executive Dashboard"
          >
            <div className="w-9 h-9 rounded-full overflow-hidden ring-1 ring-slate-200 dark:ring-slate-700 bg-white dark:bg-slate-800 flex items-center justify-center shrink-0">
              <img
                src="/dasureco-sbu-logo.png"
                alt="DASURECO SBU Logo"
                className="w-full h-full object-contain"
              />
            </div>

            <div className={`${labelTransitionClass} flex flex-col min-w-0`}>
              <span className="font-display font-bold text-slate-900 dark:text-white text-[15px] tracking-[-0.015em] leading-tight whitespace-nowrap overflow-hidden text-ellipsis">
                DASURECO
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium leading-tight whitespace-nowrap overflow-hidden text-ellipsis">
                Solar Business Unit
              </span>
            </div>
          </button>

          {/* Mobile/Tablet Close Button */}
          {isMobileOpen && (
            <button
              type="button"
              onClick={onCloseMobile}
              className="lg:hidden flex items-center justify-center min-w-11 min-h-11 rounded-xl text-slate-500 hover:text-slate-800 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-200 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
              title="Close navigation"
              aria-label="Close navigation"
            >
              <X size={18} strokeWidth={1.85} />
            </button>
          )}
        </div>

        {/* ========================================================
            NAVIGATION LIST
           ======================================================== */}
        <nav
          aria-label="Sidebar sections"
          onMouseLeave={() => setHoveredModule(null)}
          className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-contain px-2.5 py-3 pb-16 space-y-1 touch-pan-y"
        >
          {/* HOME / EXECUTIVE DASHBOARD (Unified Teal Active State) */}
          {canViewSubtab('overview') && (
            <button
              type="button"
              onClick={() => handleNavigate('home', 'overview')}
              aria-label="Executive Dashboard"
              className={getModuleButtonClass(currentTab === 'home')}
              onMouseEnter={() => setHoveredModule(null)}
            >
              <div className={getModuleIconTileClass(currentTab === 'home')}>
                <LayoutDashboard size={17} strokeWidth={1.85} />
              </div>

              <div className={`${labelTransitionClass} flex-1 text-left`}>
                <span className="whitespace-nowrap">Executive Dashboard</span>
              </div>
            </button>
          )}

          {/* Core Modules Micro-Label */}
          <div
            className={`overflow-hidden whitespace-nowrap transition-[opacity,max-height] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
              isExpanded ? 'opacity-100 max-h-10' : 'opacity-0 max-h-0 pointer-events-none'
            }`}
          >
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 px-3 pt-4 pb-1.5 whitespace-nowrap overflow-hidden">
              Core Modules
            </p>
          </div>

          {/* CORE & SYSTEM MODULES */}
          {moduleConfigs
            .filter((m) => m.visible)
            .map((mod) => {
              const Icon = mod.icon;
              const isActiveModule = currentTab === mod.mainTab;
              const open = isModuleOpen(mod.key, mod.mainTab);
              const showExpandedAggregateBadge = isExpanded && !open && Boolean(mod.badgeCount && mod.badgeCount > 0);
              const showCollapsedRailBadge = !isExpanded && Boolean(mod.badgeCount && mod.badgeCount > 0);

              return (
                <React.Fragment key={mod.key}>
                  {mod.sectionLabelBefore && (
                    <div
                      className={`overflow-hidden whitespace-nowrap transition-[opacity,max-height] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                        isExpanded ? 'opacity-100 max-h-10' : 'opacity-0 max-h-2 pointer-events-none'
                      }`}
                    >
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 px-3 pt-4 pb-1.5 whitespace-nowrap overflow-hidden">
                        {mod.sectionLabelBefore}
                      </p>
                    </div>
                  )}

                  <div
                    className="space-y-1"
                    onMouseEnter={() => setHoveredModule(mod.key)}
                  >
                    <button
                      type="button"
                      aria-label={mod.label}
                      aria-expanded={isExpanded ? open : undefined}
                      onClick={() => {
                        if (!isDesktopViewport()) {
                          toggleMobileModule(mod.key);
                        } else {
                          handleNavigate(mod.mainTab, mod.fallbackSubTab);
                        }
                      }}
                      className={getModuleButtonClass(isActiveModule)}
                    >
                      <div className={getModuleIconTileClass(isActiveModule)}>
                        <Icon size={17} strokeWidth={1.85} />
                        {showCollapsedRailBadge && (
                          <span className="absolute -top-1.5 -right-1.5 min-w-[16px] h-4 px-1 rounded-full text-[10px] font-semibold leading-none tabular-nums flex items-center justify-center bg-teal-600 text-white ring-2 ring-white dark:ring-slate-900">
                            {mod.badgeCount! > 99 ? '99+' : mod.badgeCount}
                          </span>
                        )}
                      </div>

                      <div className={`${labelTransitionClass} flex items-center justify-between gap-1.5 flex-1 min-w-0`}>
                        <span className="whitespace-nowrap overflow-hidden">{mod.label}</span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {showExpandedAggregateBadge &&
                            renderCountBadge(mod.badgeCount, isActiveModule)}
                          <ChevronRight
                            strokeWidth={2}
                            className={`w-3.5 h-3.5 transition-transform duration-200 shrink-0 ${
                              open
                                ? 'rotate-90 text-teal-600 dark:text-teal-400'
                                : 'text-slate-400 dark:text-slate-500'
                            }`}
                          />
                        </div>
                      </div>
                    </button>

                    {/* Sub-Items: Aligned CSS Grid Accordion */}
                    <div
                      className={`grid transition-[grid-template-rows] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                        open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr] pointer-events-none'
                      }`}
                    >
                      <div className="overflow-hidden">
                        <div className="ml-[26px] border-l border-slate-200 dark:border-slate-800 pl-2.5 mt-1 space-y-0.5">
                          {mod.subItems.map((sub) => {
                            const isSubActive = isActiveModule && currentSubTab === sub.id;
                            return (
                              <button
                                key={sub.id}
                                type="button"
                                onClick={() => handleNavigate(mod.mainTab, sub.id)}
                                className={getSubItemClass(isSubActive)}
                              >
                                <span className="whitespace-nowrap overflow-hidden text-ellipsis">{sub.label}</span>
                                {renderCountBadge(sub.badgeCount, isSubActive)}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  </div>
                </React.Fragment>
              );
            })}
        </nav>
      </aside>
    </>
  );
};
