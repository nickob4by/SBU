import React from 'react';
import { Sun, Moon, Menu, LogOut, Settings } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { MainTab, SubTab } from './Sidebar';
import { PersonnelAccount } from '../types/auth';

interface HeaderProps {
  currentTab: MainTab;
  currentSubTab: SubTab;
  isMobileMenuOpen?: boolean;
  onToggleMobileMenu?: () => void;
  currentUser?: PersonnelAccount | null;
  onLogout?: () => void;
  onOpenSettings?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  currentTab,
  currentSubTab,
  isMobileMenuOpen = false,
  onToggleMobileMenu,
  currentUser,
  onLogout,
  onOpenSettings,
}) => {
  const { theme, toggleTheme } = useTheme();

  const getSectionTitle = () => {
    switch (currentTab) {
      case 'home':
        return 'Home / Executive Dashboard';
      case 'technical':
        if (currentSubTab === 'tech-alerts') return 'Technical / Overview & Alerts';
        if (currentSubTab === 'tech-my-memos') return 'Technical / My Service Memos';
        if (currentSubTab === 'tech-memos') return 'Technical / Service Memos';
        if (currentSubTab === 'tech-movements') return 'Technical / Unit Movement and Deployment';
        if (currentSubTab === 'tech-travels') return 'Technical / Field Travel Scheduling';
        if (currentSubTab === 'tech-barangay') return 'Technical / Barangay Visit Monitoring';
        if (currentSubTab === 'tech-tagging') return 'Technical / Active & Dormant Tagging';
        return 'Technical Operations';
      case 'financial':
        if (currentSubTab === 'fin-reports') return 'Financial / Monthly Reports';
        if (currentSubTab === 'fin-load-collection') return 'Financial / Daily Load Collection';
        return 'Financial Management';
      case 'institutional':
        if (currentSubTab === 'inst-highlights') return 'Institutional / Highlights';
        if (currentSubTab === 'inst-minutes') return 'Institutional / Minutes of the Meeting';
        if (currentSubTab === 'inst-policies') return 'Institutional / Policies & Manuals';
        if (currentSubTab === 'inst-resolutions') return 'Institutional / Board Resolutions';
        if (currentSubTab === 'inst-nea') return 'Institutional / NEA Approvals';
        return 'Institutional Governance';
      case 'requests':
        if (currentSubTab === 'req-travel-allowance') return 'Request and Approval / Travel Allowances';
        return 'Request and Approval Operations';
      case 'general':
        if (currentSubTab === 'general-calendar') return 'General / Calendar';
        if (currentSubTab === 'general-my-tasks') return 'General / My Assigned Tasks';
        return 'General / Calendar';
      case 'admin':
        if (currentSubTab === 'admin-categories') return 'Administration / Personnel Category';
        if (currentSubTab === 'admin-batches-barangays') return 'Administration / Project Batch and Barangay';
        if (currentSubTab === 'admin-allowance-rates') return 'Administration / Travel Allowance Rates';
        return 'Administration / Accounts';
      default:
        return 'Operations & Monitoring System';
    }
  };

  const getInitials = (name?: string) => {
    if (!name) return 'U';
    return name
      .split(' ')
      .map((n) => n[0])
      .slice(0, 2)
      .join('');
  };

  return (
    <header className="sticky top-0 z-20 h-16 flex items-center justify-between px-4 sm:px-6 lg:pl-7 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 transition-colors">
      {/* Left: Mobile/Tablet Menu Trigger + Clean Section Title + Live Sync Stamp */}
      <div className="flex items-center gap-3 min-w-0">
        {onToggleMobileMenu && (
          <button
            type="button"
            onClick={onToggleMobileMenu}
            aria-label="Open navigation menu"
            aria-expanded={isMobileMenuOpen}
            className="lg:hidden min-w-11 min-h-11 flex items-center justify-center rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700/60 transition-colors shrink-0 cursor-pointer"
            title="Open Menu"
          >
            <Menu className="w-5 h-5" strokeWidth={1.85} />
          </button>
        )}

        <h1 className="font-display text-lg sm:text-[20px] font-semibold text-slate-900 dark:text-white tracking-[-0.015em] truncate">
          {getSectionTitle()}
        </h1>
      </div>

      {/* Right Controls */}
      <div className="flex items-center gap-2 sm:gap-3 shrink-0">
        {/* Theme Toggle */}
        <button
          type="button"
          onClick={toggleTheme}
          aria-label="Toggle theme"
          className="min-w-11 min-h-11 lg:min-w-0 lg:min-h-0 flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-800 transition-colors text-xs font-medium cursor-pointer"
          title={`Switch to ${theme === 'dark' ? 'Light' : 'Dark'} Mode`}
        >
          {theme === 'dark' ? (
            <Sun className="w-4 h-4 text-amber-400" strokeWidth={1.85} />
          ) : (
            <Moon className="w-4 h-4 text-teal-600" strokeWidth={1.85} />
          )}
        </button>

        {/* User Profile & Settings Trigger */}
        {currentUser && (
          <div className="flex items-center gap-1.5 sm:gap-2 pl-1.5 border-l border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={onOpenSettings}
              className="min-h-11 lg:min-h-0 flex items-center gap-2 p-1.5 sm:px-2.5 sm:py-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors text-left group cursor-pointer"
              title="Account settings and security"
              aria-label="Account settings and security"
            >
              <div className="relative">
                <div className="w-8 h-8 rounded-full bg-slate-800 dark:bg-slate-700 text-white font-medium flex items-center justify-center text-xs ring-1 ring-slate-300 dark:ring-slate-700">
                  {getInitials(currentUser.name)}
                </div>
                <span className="absolute bottom-0 right-0 w-2 h-2 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-slate-900" />
              </div>
              <div className="hidden md:flex flex-col">
                <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 group-hover:text-teal-600 dark:group-hover:text-teal-400 transition-colors leading-tight">
                  {currentUser.name}
                </span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium leading-tight">
                  {currentUser.personnel_type}
                </span>
              </div>
              <Settings
                className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 group-hover:text-slate-700 dark:group-hover:text-slate-200 transition-colors hidden sm:block ml-0.5"
                strokeWidth={1.85}
                aria-hidden="true"
              />
            </button>

            {/* Log Out Button */}
            {onLogout && (
              <button
                type="button"
                onClick={onLogout}
                aria-label="Log Out of SBU Operations"
                className="min-w-11 min-h-11 lg:min-w-0 lg:min-h-0 flex items-center justify-center p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                title="Log Out of SBU Operations"
              >
                <LogOut className="w-4 h-4" strokeWidth={1.85} />
              </button>
            )}
          </div>
        )}
      </div>
    </header>
  );
};
