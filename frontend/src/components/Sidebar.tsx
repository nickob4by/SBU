import React, { useState, useRef, useEffect } from 'react';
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

export type MainTab = 'home' | 'technical' | 'financial' | 'institutional' | 'requests' | 'general' | 'admin';
export type SubTab =
  | 'overview'
  | 'tech-alerts'
  | 'tech-my-memos'
  | 'tech-memos'
  | 'tech-travels'
  | 'tech-barangay'
  | 'tech-tagging'
  | 'fin-reports'
  | 'fin-efficiency'
  | 'inst-committee'
  | 'inst-org'
  | 'inst-highlights'
  | 'inst-minutes'
  | 'inst-policies'
  | 'inst-resolutions'
  | 'inst-nea'
  | 'req-travel-allowance'
  | 'req-load-refunds'
  | 'gen-projects'
  | 'admin-accounts'
  | 'admin-categories'
  | 'admin-batches-barangays';

interface SidebarProps {
  currentTab: MainTab;
  currentSubTab: SubTab;
  onSelectTab: (tab: MainTab, subTab?: SubTab) => void;
  isMobileOpen?: boolean;
  onCloseMobile?: () => void;
  currentUser?: PersonnelAccount | null;
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentTab,
  currentSubTab,
  onSelectTab,
  isMobileOpen = false,
  onCloseMobile,
  currentUser,
}) => {
  const [isDesktopExpanded, setIsDesktopExpanded] = useState(false);
  const [hoveredModule, setHoveredModule] = useState<string | null>(null);
  const [mobileOpenModules, setMobileOpenModules] = useState<Record<string, boolean>>({
    technical: true,
    financial: false,
    institutional: false,
    requests: false,
    general: false,
    admin: false,
  });

  const hoverTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
    };
  }, []);

  // Desktop Hover Handlers
  const handleSidebarMouseEnter = () => {
    if (window.innerWidth < 768) return; // Ignore hover on mobile
    if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
    hoverTimeoutRef.current = setTimeout(() => {
      setIsDesktopExpanded(true);
    }, 80);
  };

  const handleSidebarMouseLeave = () => {
    if (window.innerWidth < 768) return;
    if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
    hoverTimeoutRef.current = setTimeout(() => {
      setIsDesktopExpanded(false);
      setHoveredModule(null);
    }, 140);
  };

  const toggleMobileModule = (moduleKey: string) => {
    setMobileOpenModules((prev) => ({
      ...prev,
      [moduleKey]: !prev[moduleKey],
    }));
  };

  // Determine if subsections are expanded
  const isModuleOpen = (moduleKey: string, mainTab: MainTab) => {
    // Mobile mode: keep selected module open, or open if explicitly toggled in drawer
    if (isMobileOpen) {
      return currentTab === mainTab || !!mobileOpenModules[moduleKey];
    }
    // Desktop mode: only expand when sidebar is hovered/expanded
    if (!isDesktopExpanded) return false;

    // RULE 1: The currently selected section NEVER collapses!
    if (currentTab === mainTab) {
      return true;
    }

    // RULE 2: If another module is hovered, expand it for easy preview/selection
    if (hoveredModule !== null) {
      return hoveredModule === moduleKey;
    }

    return false;
  };

  // Click handler that auto-closes on mobile
  const handleNavigate = (tab: MainTab, subTab?: SubTab) => {
    onSelectTab(tab, subTab);
    if (onCloseMobile) {
      onCloseMobile();
    }
  };

  const canViewSubtab = (subtabId: string) => {
    if (!currentUser) return true;
    if (currentUser.allowed_subtabs && currentUser.allowed_subtabs.length > 0) {
      return currentUser.allowed_subtabs.includes(subtabId);
    }
    return currentUser.is_admin;
  };

  const canViewModule = (subtabIds: string[]) => {
    if (!currentUser) return true;
    if (currentUser.allowed_subtabs && currentUser.allowed_subtabs.length > 0) {
      return subtabIds.some((id) => currentUser.allowed_subtabs.includes(id));
    }
    return currentUser.is_admin;
  };

  const techSubtabs = ['tech-alerts', 'tech-my-memos', 'tech-memos', 'tech-travels', 'tech-barangay', 'tech-tagging'];
  const finSubtabs = ['fin-reports', 'fin-efficiency'];
  const instSubtabs = ['inst-committee', 'inst-org', 'inst-policies', 'inst-resolutions', 'inst-highlights', 'inst-minutes', 'inst-nea'];
  const reqSubtabs = ['req-travel-allowance', 'req-load-refunds'];
  const genSubtabs = ['gen-projects'];

  const getFirstAllowedSubtab = (subtabs: string[], fallback: SubTab): SubTab => {
    const found = subtabs.find((s) => canViewSubtab(s));
    return (found as SubTab) || fallback;
  };

  const isExpanded = isMobileOpen || isDesktopExpanded;

  return (
    <>
      {/* ========================================================
          MOBILE BACKDROP OVERLAY
          Dims and blurs the main screen when mobile drawer is open
         ======================================================== */}
      {isMobileOpen && (
        <div
          className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs z-40 md:hidden transition-opacity duration-200"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}

      {/* ========================================================
          FIXED LAYOUT SPACER (Desktop Only)
          Hidden on mobile so dashboard takes 100% of the screen.
          On desktop, reserves 80px so main content never shifts.
         ======================================================== */}
      <div className="hidden md:block w-20 shrink-0 h-screen pointer-events-none" aria-hidden="true" />

      {/* ========================================================
          RESPONSIVE SIDEBAR
          Desktop: Hands-Free Auto-Hover Drawer (w-20 -> w-72)
          Mobile: Slide-Over Touch Sheet (w-72 with backdrop)
         ======================================================== */}
      <aside
        onMouseEnter={handleSidebarMouseEnter}
        onMouseLeave={handleSidebarMouseLeave}
        className={`fixed top-0 left-0 h-dvh max-h-dvh md:h-screen md:max-h-screen z-50 flex flex-col bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 select-none overflow-x-hidden touch-pan-y ${
          /* Responsive positioning and width */
          isMobileOpen
            ? 'w-72 translate-x-0 shadow-2xl transition-transform duration-250 ease-out'
            : '-translate-x-full md:translate-x-0'
        } ${
          /* Desktop width and transition */
          isDesktopExpanded
            ? 'md:w-72 md:shadow-2xl md:shadow-slate-950/20 dark:md:shadow-slate-950/70'
            : 'md:w-20 md:shadow-none'
        } md:transition-all md:duration-220 md:ease-[cubic-bezier(0.2,0,0,1)]`}
        style={{ willChange: 'width, transform, box-shadow' }}
      >
        {/* ========================================================
            BRAND HEADER: Logo Anchor + Title + Mobile Close Button
            Locked to h-16 (64px) to perfectly align with top <header> border.
            px-3 + p-2 anchors the 40px logo at X=20px, perfectly centered in the 80px column.
           ======================================================== */}
        <div className="h-16 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 shrink-0 flex items-center justify-between px-3">
          <div
            className="flex items-center justify-start cursor-pointer overflow-hidden p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800/60 transition-colors"
            onClick={() => handleNavigate('home', 'overview')}
            title="Return to Executive Dashboard"
          >
            {/* Logo Anchor: Stays exactly at 20px from left edge, matching nav icons */}
            <div className="w-10 h-10 rounded-full overflow-hidden shadow-sm ring-2 ring-amber-500/30 border border-teal-500/30 bg-white dark:bg-slate-800 flex items-center justify-center shrink-0">
              <img
                src="/dasureco-sbu-logo.png"
                alt="DASURECO SBU Logo"
                className="w-full h-full object-contain"
              />
            </div>

            {/* Brand Title: Expands smoothly to the right */}
            <div
              className={`overflow-hidden whitespace-nowrap transition-all duration-200 ease-out flex flex-col ${
                isExpanded
                  ? 'opacity-100 max-w-[170px] ml-3 translate-x-0'
                  : 'opacity-0 max-w-0 ml-0 -translate-x-2 pointer-events-none'
              }`}
            >
              <div className="flex items-center gap-1.5">
                <span className="font-bold text-slate-900 dark:text-white text-base tracking-tight truncate">
                  DASURECO
                </span>
                <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                  SBU
                </span>
              </div>
              <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium truncate">
                Solar Business Unit
              </span>
            </div>
          </div>

          {/* Mobile Close Button (Visible only on mobile screens) */}
          {isMobileOpen && (
            <button
              onClick={onCloseMobile}
              className="md:hidden p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors"
              title="Close navigation"
              aria-label="Close navigation"
            >
              <X size={18} />
            </button>
          )}
        </div>

        {/* ========================================================
            NAVIGATION LIST
            flex-1 min-h-0 ensures scrollability when all modules are expanded
           ======================================================== */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-3 py-3 pb-16 space-y-1.5 touch-pan-y">
          {/* HOME / EXECUTIVE DASHBOARD */}
          {canViewSubtab('overview') && (
            <button
              onClick={() => handleNavigate('home', 'overview')}
              onMouseEnter={() => setHoveredModule(null)}
              className={`w-full flex items-center justify-start p-2 rounded-xl text-sm font-semibold transition-colors group ${
                currentTab === 'home'
                  ? 'bg-amber-500/10 dark:bg-amber-500/20 text-amber-700 dark:text-amber-400 border border-amber-500/30 shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80 hover:text-slate-900 dark:hover:text-white'
              }`}
              title="Executive Dashboard"
            >
              {/* Fixed Icon Anchor */}
              <div
                className={`w-10 h-10 rounded-xl shrink-0 flex items-center justify-center transition-colors ${
                  currentTab === 'home'
                    ? 'bg-amber-500 text-white font-bold'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 group-hover:text-amber-600 dark:group-hover:text-amber-400'
                }`}
              >
                <LayoutDashboard size={18} />
              </div>

              {/* Label */}
              <div
                className={`overflow-hidden whitespace-nowrap transition-all duration-200 ease-out flex-1 ${
                  isExpanded
                    ? 'opacity-100 max-w-[180px] ml-3 translate-x-0'
                    : 'opacity-0 max-w-0 ml-0 -translate-x-2 pointer-events-none'
                }`}
              >
                <span className="truncate text-[13.5px] font-semibold">Executive Dashboard</span>
              </div>
            </button>
          )}

          <div className="pt-1.5 pb-0.5">
            <div
              className={`overflow-hidden whitespace-nowrap transition-all duration-200 ease-out px-2 ${
                isExpanded
                  ? 'opacity-100 max-h-5'
                  : 'opacity-0 max-h-0 pointer-events-none'
              }`}
            >
              <p className="text-[11px] font-semibold text-slate-400 dark:text-slate-500">
                Core Modules
              </p>
            </div>
          </div>

          {/* ========================================================
              MODULE 1: TECHNICAL
             ======================================================== */}
          {canViewModule(techSubtabs) && (
            <div
              className="space-y-1"
              onMouseEnter={() => setHoveredModule('technical')}
            >
              <button
                onClick={() => {
                  if (window.innerWidth < 768) {
                    toggleMobileModule('technical');
                  } else {
                    handleNavigate('technical', getFirstAllowedSubtab(techSubtabs, 'tech-alerts'));
                  }
                }}
                className={`w-full flex items-center justify-start p-2 rounded-xl text-sm font-semibold transition-colors group ${
                  currentTab === 'technical'
                    ? 'bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300 border border-teal-500/30'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80 hover:text-slate-900 dark:hover:text-white'
                }`}
                title="Technical Module"
              >
                <div
                  className={`w-10 h-10 rounded-xl shrink-0 flex items-center justify-center transition-colors ${
                    currentTab === 'technical'
                      ? 'bg-teal-600 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 group-hover:text-teal-600 dark:group-hover:text-teal-400'
                  }`}
                >
                  <Wrench size={18} />
                </div>

                <div
                  className={`overflow-hidden whitespace-nowrap transition-all duration-200 ease-out flex items-center justify-between flex-1 ${
                    isExpanded
                      ? 'opacity-100 max-w-[180px] ml-3 translate-x-0'
                      : 'opacity-0 max-w-0 ml-0 -translate-x-2 pointer-events-none'
                  }`}
                >
                  <span className="truncate text-[13.5px] font-semibold">Technical</span>
                  <ChevronRight
                    size={15}
                    className={`transition-transform duration-200 shrink-0 ${
                      isModuleOpen('technical', 'technical')
                        ? 'rotate-90 text-teal-600 dark:text-teal-400'
                        : 'text-slate-400 dark:text-slate-500'
                    }`}
                  />
                </div>
              </button>

              {/* Sub-Items: CSS Grid 60fps auto-hover / touch-expand */}
              <div
                className={`grid transition-[grid-template-rows] duration-200 ease-out ${
                  isModuleOpen('technical', 'technical')
                    ? 'grid-rows-[1fr]'
                    : 'grid-rows-[0fr]'
                }`}
              >
                <div className="overflow-hidden space-y-0.5 ml-5 border-l-2 border-slate-200 dark:border-slate-800 pl-2.5 text-xs font-medium">
                  {canViewSubtab('tech-alerts') && (
                    <button
                      onClick={() => handleNavigate('technical', 'tech-alerts')}
                      className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs transition-all relative ${
                        currentTab === 'technical' && currentSubTab === 'tech-alerts'
                          ? 'text-teal-700 dark:text-teal-300 bg-teal-500/10 dark:bg-teal-500/15 font-bold before:absolute before:-left-[12px] before:top-1/2 before:-translate-y-1/2 before:w-[2.5px] before:h-4 before:bg-teal-600 dark:before:bg-teal-400 before:rounded-full'
                          : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-100/80 dark:hover:bg-slate-800/50 font-medium'
                      }`}
                    >
                      <span className="truncate block">Overview & Alerts</span>
                    </button>
                  )}

                  {canViewSubtab('tech-my-memos') && (
                    <button
                      onClick={() => handleNavigate('technical', 'tech-my-memos')}
                      className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs transition-all relative ${
                        currentTab === 'technical' && currentSubTab === 'tech-my-memos'
                          ? 'text-teal-700 dark:text-teal-300 bg-teal-500/10 dark:bg-teal-500/15 font-bold before:absolute before:-left-[12px] before:top-1/2 before:-translate-y-1/2 before:w-[2.5px] before:h-4 before:bg-teal-600 dark:before:bg-teal-400 before:rounded-full'
                          : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-100/80 dark:hover:bg-slate-800/50 font-medium'
                      }`}
                    >
                      <span className="truncate block">My Service Memos</span>
                    </button>
                  )}

                  {canViewSubtab('tech-memos') && (
                    <button
                      onClick={() => handleNavigate('technical', 'tech-memos')}
                      className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs transition-all relative ${
                        currentTab === 'technical' && currentSubTab === 'tech-memos'
                          ? 'text-teal-700 dark:text-teal-300 bg-teal-500/10 dark:bg-teal-500/15 font-bold before:absolute before:-left-[12px] before:top-1/2 before:-translate-y-1/2 before:w-[2.5px] before:h-4 before:bg-teal-600 dark:before:bg-teal-400 before:rounded-full'
                          : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-100/80 dark:hover:bg-slate-800/50 font-medium'
                      }`}
                    >
                      <span className="truncate block">Service Memos</span>
                    </button>
                  )}

                  {canViewSubtab('tech-travels') && (
                    <button
                      onClick={() => handleNavigate('technical', 'tech-travels')}
                      className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs transition-all relative ${
                        currentTab === 'technical' && currentSubTab === 'tech-travels'
                          ? 'text-teal-700 dark:text-teal-300 bg-teal-500/10 dark:bg-teal-500/15 font-bold before:absolute before:-left-[12px] before:top-1/2 before:-translate-y-1/2 before:w-[2.5px] before:h-4 before:bg-teal-600 dark:before:bg-teal-400 before:rounded-full'
                          : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-100/80 dark:hover:bg-slate-800/50 font-medium'
                      }`}
                    >
                      <span className="truncate block">Schedule of Travels</span>
                    </button>
                  )}

                  {canViewSubtab('tech-barangay') && (
                    <button
                      onClick={() => handleNavigate('technical', 'tech-barangay')}
                      className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs transition-all relative ${
                        currentTab === 'technical' && currentSubTab === 'tech-barangay'
                          ? 'text-teal-700 dark:text-teal-300 bg-teal-500/10 dark:bg-teal-500/15 font-bold before:absolute before:-left-[12px] before:top-1/2 before:-translate-y-1/2 before:w-[2.5px] before:h-4 before:bg-teal-600 dark:before:bg-teal-400 before:rounded-full'
                          : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-100/80 dark:hover:bg-slate-800/50 font-medium'
                      }`}
                    >
                      <span className="truncate block">Barangay Visits</span>
                    </button>
                  )}

                  {canViewSubtab('tech-tagging') && (
                    <button
                      onClick={() => handleNavigate('technical', 'tech-tagging')}
                      className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs transition-all relative ${
                        currentTab === 'technical' && currentSubTab === 'tech-tagging'
                          ? 'text-teal-700 dark:text-teal-300 bg-teal-500/10 dark:bg-teal-500/15 font-bold before:absolute before:-left-[12px] before:top-1/2 before:-translate-y-1/2 before:w-[2.5px] before:h-4 before:bg-teal-600 dark:before:bg-teal-400 before:rounded-full'
                          : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-100/80 dark:hover:bg-slate-800/50 font-medium'
                      }`}
                    >
                      <span className="truncate block">Active / Dormant Tagging</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ========================================================
              MODULE 2: FINANCIAL
             ======================================================== */}
          {canViewModule(finSubtabs) && (
            <div
              className="space-y-1"
              onMouseEnter={() => setHoveredModule('financial')}
            >
              <button
                onClick={() => {
                  if (window.innerWidth < 768) {
                    toggleMobileModule('financial');
                  } else {
                    handleNavigate('financial', getFirstAllowedSubtab(finSubtabs, 'fin-reports'));
                  }
                }}
                className={`w-full flex items-center justify-start p-2 rounded-xl text-sm font-semibold transition-colors group ${
                  currentTab === 'financial'
                    ? 'bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300 border border-teal-500/30'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80 hover:text-slate-900 dark:hover:text-white'
                }`}
                title="Financial Module"
              >
                <div
                  className={`w-10 h-10 rounded-xl shrink-0 flex items-center justify-center transition-colors ${
                    currentTab === 'financial'
                      ? 'bg-teal-600 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 group-hover:text-teal-600 dark:group-hover:text-teal-400'
                  }`}
                >
                  <TrendingUp size={18} />
                </div>

                <div
                  className={`overflow-hidden whitespace-nowrap transition-all duration-200 ease-out flex items-center justify-between flex-1 ${
                    isExpanded
                      ? 'opacity-100 max-w-[180px] ml-3 translate-x-0'
                      : 'opacity-0 max-w-0 ml-0 -translate-x-2 pointer-events-none'
                  }`}
                >
                  <span className="truncate text-[13.5px] font-semibold">Financial</span>
                  <ChevronRight
                    size={15}
                    className={`transition-transform duration-200 shrink-0 ${
                      isModuleOpen('financial', 'financial')
                        ? 'rotate-90 text-teal-600 dark:text-teal-400'
                        : 'text-slate-400 dark:text-slate-500'
                    }`}
                  />
                </div>
              </button>

              {/* Financial Sub-Items */}
              <div
                className={`grid transition-[grid-template-rows] duration-200 ease-out ${
                  isModuleOpen('financial', 'financial')
                    ? 'grid-rows-[1fr]'
                    : 'grid-rows-[0fr]'
                }`}
              >
                <div className="overflow-hidden space-y-0.5 ml-5 border-l-2 border-slate-200 dark:border-slate-800 pl-2.5 text-xs font-medium">
                  {canViewSubtab('fin-reports') && (
                    <button
                      onClick={() => handleNavigate('financial', 'fin-reports')}
                      className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs transition-all relative ${
                        currentTab === 'financial' && currentSubTab === 'fin-reports'
                          ? 'text-teal-700 dark:text-teal-300 bg-teal-500/10 dark:bg-teal-500/15 font-bold before:absolute before:-left-[12px] before:top-1/2 before:-translate-y-1/2 before:w-[2.5px] before:h-4 before:bg-teal-600 dark:before:bg-teal-400 before:rounded-full'
                          : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-100/80 dark:hover:bg-slate-800/50 font-medium'
                      }`}
                    >
                      <span className="truncate block">Monthly Reports</span>
                    </button>
                  )}

                  {canViewSubtab('fin-efficiency') && (
                    <button
                      onClick={() => handleNavigate('financial', 'fin-efficiency')}
                      className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs transition-all relative ${
                        currentTab === 'financial' && currentSubTab === 'fin-efficiency'
                          ? 'text-teal-700 dark:text-teal-300 bg-teal-500/10 dark:bg-teal-500/15 font-bold before:absolute before:-left-[12px] before:top-1/2 before:-translate-y-1/2 before:w-[2.5px] before:h-4 before:bg-teal-600 dark:before:bg-teal-400 before:rounded-full'
                          : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-100/80 dark:hover:bg-slate-800/50 font-medium'
                      }`}
                    >
                      <span className="truncate block">Collection Efficiency</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ========================================================
              MODULE 3: INSTITUTIONAL
             ======================================================== */}
          {canViewModule(instSubtabs) && (
            <div
              className="space-y-1"
              onMouseEnter={() => setHoveredModule('institutional')}
            >
              <button
                onClick={() => {
                  if (window.innerWidth < 768) {
                    toggleMobileModule('institutional');
                  } else {
                    handleNavigate('institutional', getFirstAllowedSubtab(instSubtabs, 'inst-committee'));
                  }
                }}
                className={`w-full flex items-center justify-start p-2 rounded-xl text-sm font-semibold transition-colors group ${
                  currentTab === 'institutional'
                    ? 'bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300 border border-teal-500/30'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80 hover:text-slate-900 dark:hover:text-white'
                }`}
                title="Institutional Module"
              >
                <div
                  className={`w-10 h-10 rounded-xl shrink-0 flex items-center justify-center transition-colors ${
                    currentTab === 'institutional'
                      ? 'bg-teal-600 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 group-hover:text-teal-600 dark:group-hover:text-teal-400'
                  }`}
                >
                  <Landmark size={18} />
                </div>

                <div
                  className={`overflow-hidden whitespace-nowrap transition-all duration-200 ease-out flex items-center justify-between flex-1 ${
                    isExpanded
                      ? 'opacity-100 max-w-[180px] ml-3 translate-x-0'
                      : 'opacity-0 max-w-0 ml-0 -translate-x-2 pointer-events-none'
                  }`}
                >
                  <span className="truncate text-[13.5px] font-semibold">Institutional</span>
                  <ChevronRight
                    size={15}
                    className={`transition-transform duration-200 shrink-0 ${
                      isModuleOpen('institutional', 'institutional')
                        ? 'rotate-90 text-teal-600 dark:text-teal-400'
                        : 'text-slate-400 dark:text-slate-500'
                    }`}
                  />
                </div>
              </button>

              {/* Institutional Sub-Items */}
              <div
                className={`grid transition-[grid-template-rows] duration-200 ease-out ${
                  isModuleOpen('institutional', 'institutional')
                    ? 'grid-rows-[1fr]'
                    : 'grid-rows-[0fr]'
                }`}
              >
                <div className="overflow-hidden space-y-0.5 ml-5 border-l-2 border-slate-200 dark:border-slate-800 pl-2.5 text-xs font-medium">
                  {canViewSubtab('inst-committee') && (
                    <button
                      onClick={() => handleNavigate('institutional', 'inst-committee')}
                      className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs transition-all relative ${
                        currentTab === 'institutional' && currentSubTab === 'inst-committee'
                          ? 'text-teal-700 dark:text-teal-300 bg-teal-500/10 dark:bg-teal-500/15 font-bold before:absolute before:-left-[12px] before:top-1/2 before:-translate-y-1/2 before:w-[2.5px] before:h-4 before:bg-teal-600 dark:before:bg-teal-400 before:rounded-full'
                          : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-100/80 dark:hover:bg-slate-800/50 font-medium'
                      }`}
                    >
                      <span className="truncate block">Committee & Coordinators</span>
                    </button>
                  )}

                  {canViewSubtab('inst-org') && (
                    <button
                      onClick={() => handleNavigate('institutional', 'inst-org')}
                      className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs transition-all relative ${
                        currentTab === 'institutional' && currentSubTab === 'inst-org'
                          ? 'text-teal-700 dark:text-teal-300 bg-teal-500/10 dark:bg-teal-500/15 font-bold before:absolute before:-left-[12px] before:top-1/2 before:-translate-y-1/2 before:w-[2.5px] before:h-4 before:bg-teal-600 dark:before:bg-teal-400 before:rounded-full'
                          : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-100/80 dark:hover:bg-slate-800/50 font-medium'
                      }`}
                    >
                      <span className="truncate block">Organizational Chart</span>
                    </button>
                  )}

                  {canViewSubtab('inst-highlights') && (
                    <button
                      onClick={() => handleNavigate('institutional', 'inst-highlights')}
                      className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs transition-all relative ${
                        currentTab === 'institutional' && currentSubTab === 'inst-highlights'
                          ? 'text-teal-700 dark:text-teal-300 bg-teal-500/10 dark:bg-teal-500/15 font-bold before:absolute before:-left-[12px] before:top-1/2 before:-translate-y-1/2 before:w-[2.5px] before:h-4 before:bg-teal-600 dark:before:bg-teal-400 before:rounded-full'
                          : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-100/80 dark:hover:bg-slate-800/50 font-medium'
                      }`}
                    >
                      <span className="truncate block">Highlights & Milestones</span>
                    </button>
                  )}

                  {canViewSubtab('inst-minutes') && (
                    <button
                      onClick={() => handleNavigate('institutional', 'inst-minutes')}
                      className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs transition-all relative ${
                        currentTab === 'institutional' && currentSubTab === 'inst-minutes'
                          ? 'text-teal-700 dark:text-teal-300 bg-teal-500/10 dark:bg-teal-500/15 font-bold before:absolute before:-left-[12px] before:top-1/2 before:-translate-y-1/2 before:w-[2.5px] before:h-4 before:bg-teal-600 dark:before:bg-teal-400 before:rounded-full'
                          : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-100/80 dark:hover:bg-slate-800/50 font-medium'
                      }`}
                    >
                      <span className="truncate block">Minutes of the Meeting</span>
                    </button>
                  )}

                  {canViewSubtab('inst-policies') && (
                    <button
                      onClick={() => handleNavigate('institutional', 'inst-policies')}
                      className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs transition-all relative ${
                        currentTab === 'institutional' && currentSubTab === 'inst-policies'
                          ? 'text-teal-700 dark:text-teal-300 bg-teal-500/10 dark:bg-teal-500/15 font-bold before:absolute before:-left-[12px] before:top-1/2 before:-translate-y-1/2 before:w-[2.5px] before:h-4 before:bg-teal-600 dark:before:bg-teal-400 before:rounded-full'
                          : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-100/80 dark:hover:bg-slate-800/50 font-medium'
                      }`}
                    >
                      <span className="truncate block">Policies & Manuals</span>
                    </button>
                  )}

                  {canViewSubtab('inst-resolutions') && (
                    <button
                      onClick={() => handleNavigate('institutional', 'inst-resolutions')}
                      className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs transition-all relative ${
                        currentTab === 'institutional' && currentSubTab === 'inst-resolutions'
                          ? 'text-teal-700 dark:text-teal-300 bg-teal-500/10 dark:bg-teal-500/15 font-bold before:absolute before:-left-[12px] before:top-1/2 before:-translate-y-1/2 before:w-[2.5px] before:h-4 before:bg-teal-600 dark:before:bg-teal-400 before:rounded-full'
                          : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-100/80 dark:hover:bg-slate-800/50 font-medium'
                      }`}
                    >
                      <span className="truncate block">Board Resolutions</span>
                    </button>
                  )}

                  {canViewSubtab('inst-nea') && (
                    <button
                      onClick={() => handleNavigate('institutional', 'inst-nea')}
                      className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs transition-all relative ${
                        currentTab === 'institutional' && currentSubTab === 'inst-nea'
                          ? 'text-teal-700 dark:text-teal-300 bg-teal-500/10 dark:bg-teal-500/15 font-bold before:absolute before:-left-[12px] before:top-1/2 before:-translate-y-1/2 before:w-[2.5px] before:h-4 before:bg-teal-600 dark:before:bg-teal-400 before:rounded-full'
                          : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-100/80 dark:hover:bg-slate-800/50 font-medium'
                      }`}
                    >
                      <span className="truncate block">NEA Approvals</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ========================================================
              MODULE 4: REQUEST AND APPROVAL
             ======================================================== */}
          {canViewModule(reqSubtabs) && (
            <div
              className="space-y-1"
              onMouseEnter={() => setHoveredModule('requests')}
            >
              <button
                onClick={() => {
                  if (window.innerWidth < 768) {
                    toggleMobileModule('requests');
                  } else {
                    handleNavigate('requests', getFirstAllowedSubtab(reqSubtabs, 'req-travel-allowance'));
                  }
                }}
                className={`w-full flex items-center justify-start p-2 rounded-xl text-sm font-semibold transition-colors group ${
                  currentTab === 'requests'
                    ? 'bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300 border border-teal-500/30'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80 hover:text-slate-900 dark:hover:text-white'
                }`}
                title="Request and Approval"
              >
                <div
                  className={`w-10 h-10 rounded-xl shrink-0 flex items-center justify-center transition-colors ${
                    currentTab === 'requests'
                      ? 'bg-teal-600 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 group-hover:text-teal-600 dark:group-hover:text-teal-400'
                  }`}
                >
                  <ClipboardCheck size={18} />
                </div>

                <div
                  className={`overflow-hidden whitespace-nowrap transition-all duration-200 ease-out flex items-center justify-between flex-1 ${
                    isExpanded
                      ? 'opacity-100 max-w-[180px] ml-3 translate-x-0'
                      : 'opacity-0 max-w-0 ml-0 -translate-x-2 pointer-events-none'
                  }`}
                >
                  <span className="truncate text-[13.5px] font-semibold">Request and Approval</span>
                  <ChevronRight
                    size={15}
                    className={`transition-transform duration-200 shrink-0 ${
                      isModuleOpen('requests', 'requests')
                        ? 'rotate-90 text-teal-600 dark:text-teal-400'
                        : 'text-slate-400 dark:text-slate-500'
                    }`}
                  />
                </div>
              </button>

              {/* Request and Approval Sub-Items */}
              <div
                className={`grid transition-[grid-template-rows] duration-200 ease-out ${
                  isModuleOpen('requests', 'requests')
                    ? 'grid-rows-[1fr]'
                    : 'grid-rows-[0fr]'
                }`}
              >
                <div className="overflow-hidden space-y-0.5 ml-5 border-l-2 border-slate-200 dark:border-slate-800 pl-2.5 text-xs font-medium">
                  {canViewSubtab('req-travel-allowance') && (
                    <button
                      onClick={() => handleNavigate('requests', 'req-travel-allowance')}
                      className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs transition-all relative ${
                        currentTab === 'requests' && currentSubTab === 'req-travel-allowance'
                          ? 'text-teal-700 dark:text-teal-300 bg-teal-500/10 dark:bg-teal-500/15 font-bold before:absolute before:-left-[12px] before:top-1/2 before:-translate-y-1/2 before:w-[2.5px] before:h-4 before:bg-teal-600 dark:before:bg-teal-400 before:rounded-full'
                          : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-100/80 dark:hover:bg-slate-800/50 font-medium'
                      }`}
                    >
                      <span className="truncate block">Travel Allowances</span>
                    </button>
                  )}

                  {canViewSubtab('req-load-refunds') && (
                    <button
                      onClick={() => handleNavigate('requests', 'req-load-refunds')}
                      className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs transition-all relative ${
                        currentTab === 'requests' && currentSubTab === 'req-load-refunds'
                          ? 'text-teal-700 dark:text-teal-300 bg-teal-500/10 dark:bg-teal-500/15 font-bold before:absolute before:-left-[12px] before:top-1/2 before:-translate-y-1/2 before:w-[2.5px] before:h-4 before:bg-teal-600 dark:before:bg-teal-400 before:rounded-full'
                          : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-100/80 dark:hover:bg-slate-800/50 font-medium'
                      }`}
                    >
                      <span className="truncate block">Load Refunds</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ========================================================
              MODULE 5: GENERAL
             ======================================================== */}
          {canViewModule(genSubtabs) && (
            <div
              className="space-y-1"
              onMouseEnter={() => setHoveredModule('general')}
            >
              <button
                onClick={() => {
                  if (window.innerWidth < 768) {
                    toggleMobileModule('general');
                  } else {
                    handleNavigate('general', getFirstAllowedSubtab(genSubtabs, 'gen-projects'));
                  }
                }}
                className={`w-full flex items-center justify-start p-2 rounded-xl text-sm font-semibold transition-colors group ${
                  currentTab === 'general'
                    ? 'bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300 border border-teal-500/30'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80 hover:text-slate-900 dark:hover:text-white'
                }`}
                title="General Module"
              >
                <div
                  className={`w-10 h-10 rounded-xl shrink-0 flex items-center justify-center transition-colors ${
                    currentTab === 'general'
                      ? 'bg-teal-600 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 group-hover:text-teal-600 dark:group-hover:text-teal-400'
                  }`}
                >
                  <Layers size={18} />
                </div>

                <div
                  className={`overflow-hidden whitespace-nowrap transition-all duration-200 ease-out flex items-center justify-between flex-1 ${
                    isExpanded
                      ? 'opacity-100 max-w-[180px] ml-3 translate-x-0'
                      : 'opacity-0 max-w-0 ml-0 -translate-x-2 pointer-events-none'
                  }`}
                >
                  <span className="truncate text-[13.5px] font-semibold">General</span>
                  <ChevronRight
                    size={15}
                    className={`transition-transform duration-200 shrink-0 ${
                      isModuleOpen('general', 'general')
                        ? 'rotate-90 text-teal-600 dark:text-teal-400'
                        : 'text-slate-400 dark:text-slate-500'
                    }`}
                  />
                </div>
              </button>

              {/* General Sub-Items */}
              <div
                className={`grid transition-[grid-template-rows] duration-200 ease-out ${
                  isModuleOpen('general', 'general')
                    ? 'grid-rows-[1fr]'
                    : 'grid-rows-[0fr]'
                }`}
              >
                <div className="overflow-hidden space-y-0.5 ml-5 border-l-2 border-slate-200 dark:border-slate-800 pl-2.5 text-xs font-medium">
                  {canViewSubtab('gen-projects') && (
                    <button
                      onClick={() => handleNavigate('general', 'gen-projects')}
                      className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs transition-all relative ${
                        currentTab === 'general' && currentSubTab === 'gen-projects'
                          ? 'text-teal-700 dark:text-teal-300 bg-teal-500/10 dark:bg-teal-500/15 font-bold before:absolute before:-left-[12px] before:top-1/2 before:-translate-y-1/2 before:w-[2.5px] before:h-4 before:bg-teal-600 dark:before:bg-teal-400 before:rounded-full'
                          : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-100/80 dark:hover:bg-slate-800/50 font-medium'
                      }`}
                    >
                      <span className="truncate block">History of Projects</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ========================================================
              MODULE 6: ADMINISTRATION (Admin Only)
             ======================================================== */}
          {currentUser?.is_admin && (
            <div
              className="pt-2 border-t border-slate-100 dark:border-slate-800/70 space-y-1"
              onMouseEnter={() => setHoveredModule('admin')}
            >
              <button
                onClick={() => {
                  if (window.innerWidth < 768) {
                    toggleMobileModule('admin');
                  } else {
                    handleNavigate('admin', 'admin-accounts');
                  }
                }}
                className={`w-full flex items-center justify-start p-2 rounded-xl text-sm font-semibold transition-colors group ${
                  currentTab === 'admin'
                    ? 'bg-amber-500/10 dark:bg-amber-500/20 text-amber-700 dark:text-amber-400 border border-amber-500/30 shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80 hover:text-slate-900 dark:hover:text-white'
                }`}
                title="Personnel Administration & RBAC"
              >
                <div
                  className={`w-10 h-10 rounded-xl shrink-0 flex items-center justify-center transition-colors ${
                    currentTab === 'admin'
                      ? 'bg-amber-600 text-white font-bold'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 group-hover:text-amber-600 dark:group-hover:text-amber-400'
                  }`}
                >
                  <ShieldCheck size={18} />
                </div>

                <div
                  className={`overflow-hidden whitespace-nowrap transition-all duration-200 ease-out flex items-center justify-between flex-1 ${
                    isExpanded
                      ? 'opacity-100 max-w-[180px] ml-3 translate-x-0'
                      : 'opacity-0 max-w-0 ml-0 -translate-x-2 pointer-events-none'
                  }`}
                >
                  <span className="truncate text-[13.5px] font-semibold">Administration</span>
                  <ChevronRight
                    size={15}
                    className={`transition-transform duration-200 shrink-0 ${
                      isModuleOpen('admin', 'admin')
                        ? 'rotate-90 text-amber-600 dark:text-amber-400'
                        : 'text-slate-400 dark:text-slate-500'
                    }`}
                  />
                </div>
              </button>

              {/* Administration Sub-Items */}
              <div
                className={`grid transition-[grid-template-rows] duration-200 ease-out ${
                  isModuleOpen('admin', 'admin')
                    ? 'grid-rows-[1fr]'
                    : 'grid-rows-[0fr]'
                }`}
              >
                <div className="overflow-hidden space-y-0.5 ml-5 border-l-2 border-slate-200 dark:border-slate-800 pl-2.5 text-xs font-medium">
                  <button
                    onClick={() => handleNavigate('admin', 'admin-accounts')}
                    className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs transition-all relative ${
                      currentTab === 'admin' && currentSubTab === 'admin-accounts'
                        ? 'text-amber-700 dark:text-amber-300 bg-amber-500/10 dark:bg-amber-500/15 font-bold before:absolute before:-left-[12px] before:top-1/2 before:-translate-y-1/2 before:w-[2.5px] before:h-4 before:bg-amber-600 dark:before:bg-amber-400 before:rounded-full'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-100/80 dark:hover:bg-slate-800/50 font-medium'
                    }`}
                  >
                    <span className="truncate block">Accounts</span>
                  </button>

                  <button
                    onClick={() => handleNavigate('admin', 'admin-categories')}
                    className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs transition-all relative ${
                      currentTab === 'admin' && currentSubTab === 'admin-categories'
                        ? 'text-amber-700 dark:text-amber-300 bg-amber-500/10 dark:bg-amber-500/15 font-bold before:absolute before:-left-[12px] before:top-1/2 before:-translate-y-1/2 before:w-[2.5px] before:h-4 before:bg-amber-600 dark:before:bg-amber-400 before:rounded-full'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-100/80 dark:hover:bg-slate-800/50 font-medium'
                    }`}
                  >
                    <span className="truncate block">Personnel Category</span>
                  </button>

                  <button
                    onClick={() => handleNavigate('admin', 'admin-batches-barangays')}
                    className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs transition-all relative ${
                      currentTab === 'admin' && currentSubTab === 'admin-batches-barangays'
                        ? 'text-amber-700 dark:text-amber-300 bg-amber-500/10 dark:bg-amber-500/15 font-bold before:absolute before:-left-[12px] before:top-1/2 before:-translate-y-1/2 before:w-[2.5px] before:h-4 before:bg-amber-600 dark:before:bg-amber-400 before:rounded-full'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-100/80 dark:hover:bg-slate-800/50 font-medium'
                    }`}
                  >
                    <span className="truncate block">Project Batch and Barangay</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </aside>
    </>
  );
};
