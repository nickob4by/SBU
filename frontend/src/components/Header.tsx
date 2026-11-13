import React from 'react';
import { Sun, Moon, Menu, LogOut, Settings, User as UserIcon } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { MainTab, SubTab } from './Sidebar';
import { PersonnelAccount } from '../types/auth';

interface HeaderProps {
  currentTab: MainTab;
  currentSubTab: SubTab;
  onToggleMobileMenu?: () => void;
  currentUser?: PersonnelAccount | null;
  onLogout?: () => void;
  onOpenSettings?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  currentTab,
  currentSubTab,
  onToggleMobileMenu,
  currentUser,
  onLogout,
  onOpenSettings,
}) => {
  const { theme, toggleTheme } = useTheme();

  const getSectionTitle = () => {
    switch (currentTab) {
      case 'home':
        return 'Executive Dashboard';
      case 'technical':
        if (currentSubTab === 'tech-alerts') return 'Technical / Overview & Alerts';
        if (currentSubTab === 'tech-my-memos') return 'Technical / My Service Memos';
        if (currentSubTab === 'tech-memos') return 'Technical / Service Memos';
        if (currentSubTab === 'tech-travels') return 'Technical / Schedule of Travels';
        if (currentSubTab === 'tech-barangay') return 'Technical / Barangay Visit Monitoring';
        if (currentSubTab === 'tech-tagging') return 'Technical / Active & Dormant Tagging';
        return 'Technical Operations';
      case 'financial':
        if (currentSubTab === 'fin-reports') return 'Financial / Monthly Reports';
        if (currentSubTab === 'fin-efficiency') return 'Financial / Collection Efficiency';
        return 'Financial Management';
      case 'institutional':
        if (currentSubTab === 'inst-committee') return 'Institutional / Committee & Coordinators';
        if (currentSubTab === 'inst-org') return 'Institutional / Organizational Chart';
        if (currentSubTab === 'inst-highlights') return 'Institutional / Highlights';
        if (currentSubTab === 'inst-minutes') return 'Institutional / Minutes of the Meeting';
        if (currentSubTab === 'inst-policies') return 'Institutional / Policies & Manuals';
        if (currentSubTab === 'inst-resolutions') return 'Institutional / Board Resolutions';
        if (currentSubTab === 'inst-nea') return 'Institutional / NEA Approvals';
        return 'Institutional Governance';
      case 'requests':
        if (currentSubTab === 'req-travel-allowance') return 'Request and Approval / Travel Allowances';
        if (currentSubTab === 'req-load-refunds') return 'Request and Approval / Load Refunds';
        return 'Request and Approval Operations';
      case 'general':
        return 'General / History of Projects';
      case 'admin':
        if (currentSubTab === 'admin-categories') return 'Administration / Personnel Category';
        if (currentSubTab === 'admin-batches-barangays') return 'Administration / Project Batch and Barangay';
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
    <header className="sticky top-0 z-20 h-16 flex items-center justify-between px-4 sm:px-6 bg-white/80 dark:bg-slate-900/80 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 transition-colors">
      {/* Left: Mobile Menu Trigger + Clean Section Title */}
      <div className="flex items-center gap-3">
        {onToggleMobileMenu && (
          <button
            onClick={onToggleMobileMenu}
            aria-label="Open navigation menu"
            className="md:hidden p-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700/60 transition-colors"
            title="Open Menu"
          >
            <Menu size={18} />
          </button>
        )}

        <h1 className="text-base sm:text-lg font-bold text-slate-800 dark:text-white tracking-tight truncate">
          {getSectionTitle()}
        </h1>
      </div>

      {/* Right Controls */}
      <div className="flex items-center gap-2.5 sm:gap-3">
        {/* Theme Toggle */}
        <button
          onClick={toggleTheme}
          aria-label="Toggle theme"
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-800 transition-colors text-xs font-medium"
          title={`Switch to ${theme === 'dark' ? 'Light' : 'Dark'} Mode`}
        >
          {theme === 'dark' ? (
            <Sun size={15} className="text-amber-400" />
          ) : (
            <Moon size={15} className="text-teal-600" />
          )}
        </button>

        {/* User Profile Badge (Clickable to open Settings) */}
        {currentUser && (
          <div className="flex items-center gap-2 pl-1 border-l border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={onOpenSettings}
              className="flex items-center gap-2 p-1.5 sm:px-2.5 sm:py-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors text-left group"
              title="Account settings & security"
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
                <span className="text-[10px] text-slate-500 dark:text-slate-400 font-medium leading-tight">
                  {currentUser.personnel_type}
                </span>
              </div>
            </button>

            {/* Quick Settings Icon Button */}
            <button
              type="button"
              onClick={onOpenSettings}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              title="Account Settings & Security"
            >
              <Settings size={16} />
            </button>

            {/* Log Out Button */}
            {onLogout && (
              <button
                type="button"
                onClick={onLogout}
                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                title="Log Out of SBU Operations"
              >
                <LogOut size={16} />
              </button>
            )}
          </div>
        )}
      </div>
    </header>
  );
};
