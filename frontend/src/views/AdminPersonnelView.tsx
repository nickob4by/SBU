import React, { useState, useEffect, useRef } from 'react';
import {
  UserPlus,
  Search,
  Copy,
  KeyRound,
  Trash2,
  Pencil,
  Plus,
  Loader2,
  MoreVertical,
  ShieldCheck,
  User,
  Lock,
  Phone,
  SlidersHorizontal,
  UserCheck,
  UserX,
  X,
  Briefcase,
  HardHat,
  ChevronDown,
  ChevronUp,
  RotateCcw,
} from 'lucide-react';
import {
  ACTION_PERMISSION_FLAGS,
  ALL_SUBTAB_IDS,
  PersonnelAccount,
  PersonnelType,
  getSubtabLabel,
} from '../types/auth';
import {
  TABLE_FRAME_CLASS,
  TableContainer,
  TableThead,
  TABLE_BODY_CLASS,
  getTableCellClass,
  getTableRowClass,
} from '../components/common/TableContainer';
import { RowActionMenuState } from '../components/common/RowActionMenuPortal';
import { RowActionMenu } from '../components/common/RowActionMenu';
import { AdminDeleteConfirmModal } from '../components/common/AdminDeleteConfirmModal';
import { CreatePersonnelModal } from '../components/admin/CreatePersonnelModal';
import { AdminResetPasswordModal } from '../components/admin/AdminResetPasswordModal';
import { PersonnelPermissionsModal } from '../components/admin/PersonnelPermissionsModal';
import { AddPersonnelCategoryModal } from '../components/admin/AddPersonnelCategoryModal';
import { EditPersonnelCategoryModal } from '../components/admin/EditPersonnelCategoryModal';
import { useConfirm, useNotification } from '../context/NotificationContext';
import { SubTab } from '../components/Sidebar';
import { API_BASE } from '../config/apiConfig';
import { authFetch } from '../utils/authToken';

interface AdminPersonnelViewProps {
  currentSubTab?: SubTab;
  onSubTabChange?: (sub: SubTab) => void;
  currentUser?: PersonnelAccount | null;
  onUpdateCurrentUser?: (user: PersonnelAccount) => void;
}

export const AdminPersonnelView: React.FC<AdminPersonnelViewProps> = ({
  currentSubTab = 'admin-accounts',
  currentUser,
  onUpdateCurrentUser,
}) => {
  const { confirm, alert } = useConfirm();
  const notify = useNotification();

  const isCategoryTab = currentSubTab === 'admin-categories';

  const [personnelList, setPersonnelList] = useState<PersonnelAccount[]>([]);
  const [typesList, setTypesList] = useState<PersonnelType[]>([]);
  const [loading, setLoading] = useState(true);

  // Search & Filter (Accounts + Categories)
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTypeFilter, setSelectedTypeFilter] = useState('ALL');
  const [expandedSubtabsByPersonId, setExpandedSubtabsByPersonId] = useState<
    Record<string, boolean>
  >({});
  const [categorySearch, setCategorySearch] = useState('');
  const [categoryUsageFilter, setCategoryUsageFilter] = useState<'ALL' | 'IN_USE' | 'UNASSIGNED'>('ALL');

  const toggleExpandedSubtabs = (personId: string) => {
    setExpandedSubtabsByPersonId((prev) => ({
      ...prev,
      [personId]: !prev[personId],
    }));
  };

  const resetAccountsFilters = () => {
    setSearchQuery('');
    setSelectedTypeFilter('ALL');
  };

  // Row action menu & modals state
  const tableScrollRef = useRef<HTMLDivElement | null>(null);
  const categoryTableScrollRef = useRef<HTMLDivElement | null>(null);
  const [actionMenu, setActionMenu] = useState<RowActionMenuState<PersonnelAccount> | null>(null);
  const [categoryActionMenu, setCategoryActionMenu] =
    useState<RowActionMenuState<PersonnelType> | null>(null);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editingPersonnel, setEditingPersonnel] = useState<PersonnelAccount | null>(null);
  const [resetTargetPersonnel, setResetTargetPersonnel] = useState<PersonnelAccount | null>(null);
  const [deleteTargetPersonnel, setDeleteTargetPersonnel] = useState<PersonnelAccount | null>(null);
  const [permissionsTarget, setPermissionsTarget] = useState<PersonnelAccount | null>(null);
  const [isAddCategoryOpen, setIsAddCategoryOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<PersonnelType | null>(null);

  const fetchData = async () => {
    try {
      setLoading(true);
      const [resPersonnel, resTypes] = await Promise.all([
        authFetch(`${API_BASE}/api/admin/personnel`),
        authFetch(`${API_BASE}/api/admin/personnel-types`),
      ]);

      if (resPersonnel.ok && resTypes.ok) {
        const personnelData = await resPersonnel.json();
        const typesData = await resTypes.json();
        setPersonnelList(personnelData);
        setTypesList(typesData);
      }
    } catch (err) {
      console.error('Error fetching admin data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const toggleRowMenu = <T extends { id: string }>(
    buttonEl: HTMLButtonElement,
    item: T,
    currentMenu: RowActionMenuState<T> | null,
    setMenu: React.Dispatch<React.SetStateAction<RowActionMenuState<T> | null>>,
    scrollRef: React.RefObject<HTMLDivElement | null>
  ) => {
    if (currentMenu?.item.id === item.id) {
      setMenu(null);
      return;
    }
    const rect = buttonEl.getBoundingClientRect();
    const containerRect = scrollRef.current?.getBoundingClientRect();
    setMenu({
      anchorRect: {
        top: rect.top,
        bottom: rect.bottom,
        left: rect.left,
        right: rect.right,
      },
      containerBottom:
        containerRect && containerRect.height > 0 ? containerRect.bottom : window.innerHeight,
      item,
      key: item.id,
    });
  };

  const openActionMenu = (buttonEl: HTMLButtonElement, person: PersonnelAccount) => {
    toggleRowMenu(buttonEl, person, actionMenu, setActionMenu, tableScrollRef);
  };

  const openCategoryActionMenu = (buttonEl: HTMLButtonElement, category: PersonnelType) => {
    toggleRowMenu(
      buttonEl,
      category,
      categoryActionMenu,
      setCategoryActionMenu,
      categoryTableScrollRef
    );
  };

  const getCategoryMeta = (pt: PersonnelType) => {
    const rawCategory = (pt.category || '').toLowerCase();
    const lowerName = pt.name.toLowerCase();

    if (
      rawCategory === 'contractor' ||
      lowerName.includes('contractor') ||
      lowerName.includes('menba') ||
      lowerName.includes('provider')
    ) {
      return {
        label: 'Contractor',
        icon: HardHat,
        badgeClass:
          'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-200/80 dark:border-amber-800/60',
      };
    }

    if (
      rawCategory === 'admin' ||
      lowerName.includes('system administrator') ||
      lowerName.includes('admin')
    ) {
      return {
        label: 'System',
        icon: ShieldCheck,
        badgeClass:
          'bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border-indigo-200/80 dark:border-indigo-800/60',
      };
    }

    return {
      label: 'DASURECO',
      icon: Briefcase,
      badgeClass:
        'bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 border-sky-200/80 dark:border-sky-800/60',
    };
  };

  const handleCopyUsername = async (username: string) => {
    try {
      await navigator.clipboard.writeText(username);
      notify.success(`Copied username "@${username}" to clipboard.`);
    } catch {
      notify.error('Could not copy username to clipboard.');
    }
  };

  const handleToggleActiveStatus = async (personnel: PersonnelAccount) => {
    const isSelf =
      currentUser &&
      (currentUser.id === personnel.id || currentUser.username === personnel.username);

    if (personnel.username === 'admin') {
      notify.error('The primary administrator account cannot be suspended.');
      return;
    }

    if (isSelf) {
      notify.error('You cannot suspend your own active session account.');
      return;
    }

    const currentlyActive = personnel.is_active !== false;
    const nextActive = !currentlyActive;

    const confirmed = await confirm({
      title: currentlyActive ? 'Suspend Personnel Account' : 'Activate Personnel Account',
      message: currentlyActive
        ? `Suspend @${personnel.username} (${personnel.name})? They will immediately lose sign-in access until reactivated.`
        : `Reactivate @${personnel.username} (${personnel.name})? They will regain sign-in access with their configured permissions.`,
      confirmText: currentlyActive ? 'Suspend Account' : 'Activate Account',
      variant: currentlyActive ? 'warning' : 'info',
      targetBadge: `@${personnel.username}`,
    });

    if (!confirmed) return;

    try {
      const res = await authFetch(`${API_BASE}/api/admin/personnel/${personnel.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_active: nextActive }),
      });

      const data = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(data?.error || 'Failed to update account status.');
      }

      setPersonnelList((prev) =>
        prev.map((p) => (p.id === personnel.id ? { ...p, ...data, is_active: nextActive } : p))
      );
      notify.success(
        nextActive
          ? `Account @${personnel.username} activated.`
          : `Account @${personnel.username} suspended.`
      );
    } catch (e: any) {
      notify.error(e.message || 'Error updating account status.');
    }
  };

  const handleDeletePersonnel = (personnel: PersonnelAccount) => {
    const isSelf =
      currentUser &&
      (currentUser.id === personnel.id || currentUser.username === personnel.username);

    if (personnel.username === 'admin') {
      notify.error('The primary administrator account cannot be deleted.');
      return;
    }

    if (isSelf) {
      notify.error('You cannot delete your own active account.');
      return;
    }

    setDeleteTargetPersonnel(personnel);
  };

  const deletePersonnel = async (personnel: PersonnelAccount, adminPassword: string) => {
    const res = await authFetch(`${API_BASE}/api/admin/personnel/${encodeURIComponent(personnel.id)}`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: adminPassword }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => null);
      throw new Error(err?.message || err?.error || 'Failed to delete personnel account.');
    }
    setPersonnelList((prev) => prev.filter((p) => p.id !== personnel.id));
    notify.success(`Personnel account @${personnel.username} deleted.`);
  };

  const handleDeleteType = async (pt: PersonnelType) => {
    const assignedCount = personnelList.filter((p) => p.personnel_type === pt.name).length;
    if (assignedCount > 0) {
      await alert({
        title: 'Cannot Delete Personnel Category',
        message: `"${pt.name}" cannot be deleted because ${assignedCount} active personnel account(s) are currently assigned to this category.\n\nPlease reassign these accounts in the Personnel Directory before deleting.`,
        variant: 'warning',
        targetBadge: pt.name,
      });
      return;
    }

    const confirmed = await confirm({
      title: 'Delete Personnel Category',
      message: `Are you sure you want to permanently delete the personnel category "${pt.name}"? This action cannot be undone.`,
      confirmText: 'Delete Category',
      variant: 'danger',
      targetBadge: pt.name,
    });

    if (!confirmed) return;

    try {
      const res = await authFetch(
        `${API_BASE}/api/admin/personnel-types/${encodeURIComponent(pt.id)}?name=${encodeURIComponent(pt.name)}`,
        {
          method: 'DELETE',
        }
      );

      if (res.ok) {
        setTypesList((prev) => prev.filter((t) => !(t.id === pt.id && t.name === pt.name)));
        notify.success(`Personnel category "${pt.name}" removed.`);
      } else {
        const err = await res.json().catch(() => null);
        notify.error(err?.error || 'Failed to delete personnel category.');
      }
    } catch (e: any) {
      notify.error(e.message || 'Error deleting personnel category.');
    }
  };

  // Filtered personnel
  const filteredPersonnel = personnelList.filter((p) => {
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      p.name.toLowerCase().includes(q) ||
      p.username.toLowerCase().includes(q) ||
      p.personnel_type.toLowerCase().includes(q) ||
      (p.contact || '').toLowerCase().includes(q);

    const matchesType =
      selectedTypeFilter === 'ALL' || p.personnel_type === selectedTypeFilter;

    return matchesSearch && matchesType;
  });

  const totalAdmins = personnelList.filter((p) => p.is_admin).length;
  const activeCount = personnelList.filter((p) => p.is_active !== false).length;
  const suspendedCount = personnelList.length - activeCount;
  const hasActiveAccountsFilters =
    searchQuery.trim().length > 0 || selectedTypeFilter !== 'ALL';

  // Category metrics & filtering
  const categoryUserCountMap = new Map<string, number>();
  for (const person of personnelList) {
    categoryUserCountMap.set(
      person.personnel_type,
      (categoryUserCountMap.get(person.personnel_type) ?? 0) + 1
    );
  }
  const activeRolesCount = typesList.filter(
    (pt) => (categoryUserCountMap.get(pt.name) ?? 0) > 0
  ).length;
  const unassignedCount = typesList.length - activeRolesCount;

  const filteredCategories = typesList.filter((pt) => {
    const q = categorySearch.trim().toLowerCase();
    const meta = getCategoryMeta(pt);
    const matchesSearch =
      !q || pt.name.toLowerCase().includes(q) || meta.label.toLowerCase().includes(q);
    const assignedCount = categoryUserCountMap.get(pt.name) ?? 0;
    const matchesUsage =
      categoryUsageFilter === 'ALL' ||
      (categoryUsageFilter === 'IN_USE' && assignedCount > 0) ||
      (categoryUsageFilter === 'UNASSIGNED' && assignedCount === 0);
    return matchesSearch && matchesUsage;
  });

  return (
    <div className="space-y-6">
      {!isCategoryTab ? (
        /* ================= ACCOUNTS SUBSECTION ================= */
        <div className={`${TABLE_FRAME_CLASS} shadow-2xs`}>
          {/* Streamlined In-Table Header */}
          <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold tracking-tight text-slate-900 dark:text-white">
                Personnel Accounts Directory
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Manage credentials, account status, roles, and granular access permissions
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setEditingPersonnel(null);
                setIsCreateOpen(true);
              }}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-semibold text-xs shadow-sm transition-[transform,opacity,background-color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-95 cursor-pointer shrink-0"
            >
              <UserPlus className="w-4 h-4" strokeWidth={1.85} />
              <span>Create Personnel Account</span>
            </button>
          </div>

          {/* Search & Interactive Quick-Filter Pills Toolbar */}
          <div className="p-3 sm:px-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/50 flex flex-col lg:flex-row lg:items-center gap-3">
            <div className="relative w-full lg:w-80 xl:w-[340px] shrink-0">
              <Search
                className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                strokeWidth={2}
              />
              <input
                type="text"
                placeholder="Search name, @username, or phone..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-8 py-1.5 text-xs border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white placeholder:text-slate-400 focus:ring-2 focus:ring-teal-600 outline-none transition-colors duration-150"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  title="Clear search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors duration-150 cursor-pointer"
                >
                  <X className="w-3 h-3" strokeWidth={2} />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5 min-w-0 flex-1">
              <button
                type="button"
                onClick={() => setSelectedTypeFilter('ALL')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium border transition-colors duration-150 cursor-pointer ${
                  selectedTypeFilter === 'ALL'
                    ? 'bg-teal-700 text-white border-teal-700 shadow-2xs'
                    : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700/70'
                }`}
              >
                <span>All</span>
                <span
                  className={`tabular-nums font-semibold ${
                    selectedTypeFilter === 'ALL'
                      ? 'text-teal-100'
                      : 'text-slate-400 dark:text-slate-500'
                  }`}
                >
                  ({personnelList.length})
                </span>
              </button>

              {typesList.map((pt) => {
                const count = personnelList.filter((p) => p.personnel_type === pt.name).length;
                const isSelected = selectedTypeFilter === pt.name;
                if (count === 0 && !isSelected) return null;

                return (
                  <button
                    key={pt.id}
                    type="button"
                    onClick={() =>
                      setSelectedTypeFilter((prev) => (prev === pt.name ? 'ALL' : pt.name))
                    }
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium border transition-colors duration-150 cursor-pointer ${
                      isSelected
                        ? 'bg-teal-700 text-white border-teal-700 shadow-2xs'
                        : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700/70'
                    }`}
                  >
                    <span className="truncate max-w-[200px]">{pt.name}</span>
                    <span
                      className={`tabular-nums font-semibold ${
                        isSelected ? 'text-teal-100' : 'text-slate-400 dark:text-slate-500'
                      }`}
                    >
                      ({count})
                    </span>
                  </button>
                );
              })}

              {hasActiveAccountsFilters && (
                <button
                  type="button"
                  onClick={resetAccountsFilters}
                  title="Clear active search and role filter"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold text-teal-700 dark:text-teal-300 bg-teal-50/80 dark:bg-teal-950/40 hover:bg-teal-100 dark:hover:bg-teal-900/50 border border-teal-200/80 dark:border-teal-800/70 transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/40"
                >
                  <RotateCcw className="w-3 h-3" strokeWidth={2} />
                  <span>Reset filters</span>
                </button>
              )}
            </div>
          </div>

          {/* Personnel Table */}
          <div
            ref={tableScrollRef}
            className="max-h-[520px] overflow-y-auto overflow-x-auto scrollbar-thin"
          >
            <table className="w-full text-left text-xs">
              <TableThead>
                <tr>
                  <th className="py-2.5 px-3">Personnel</th>
                  <th className="py-2.5 px-3">Role &amp; Type</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3">Authorized Sub-Tabs</th>
                  <th className="py-2.5 px-3 text-center">Privilege</th>
                  <th className="py-2.5 px-3 text-right w-14">Actions</th>
                </tr>
              </TableThead>
              <tbody className={TABLE_BODY_CLASS}>
                {loading ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-400">
                      <Loader2 className="w-5 h-5 animate-spin inline-block mr-2" strokeWidth={1.85} />
                      Loading personnel directory...
                    </td>
                  </tr>
                ) : filteredPersonnel.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-400 space-y-2.5">
                      <p>No personnel accounts found matching your query.</p>
                      {hasActiveAccountsFilters && (
                        <button
                          type="button"
                          onClick={resetAccountsFilters}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-teal-700 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/40 hover:bg-teal-100 dark:hover:bg-teal-900/50 border border-teal-200 dark:border-teal-800 transition-colors duration-150 cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" strokeWidth={2} />
                          <span>Reset filters</span>
                        </button>
                      )}
                    </td>
                  </tr>
                ) : (
                  filteredPersonnel.map((person) => {
                    const cellClass = getTableCellClass({ selected: false });
                    const isActive = person.is_active !== false;
                    const hasPassword = Boolean(
                      person.has_password ?? (person.password && person.password.trim().length > 0)
                    );
                    const isMenuActive = actionMenu?.item.id === person.id;

                    const visibleSubtabs = person.allowed_subtabs.filter(
                      (id) =>
                        ALL_SUBTAB_IDS.includes(id) &&
                        !(ACTION_PERMISSION_FLAGS as readonly string[]).includes(id)
                    );
                    const hasAllSections =
                      person.is_admin &&
                      ALL_SUBTAB_IDS.every((id) => person.allowed_subtabs.includes(id));
                    const hasMovements = visibleSubtabs.includes('tech-movements');
                    const canInputMovements = person.allowed_subtabs.includes('tech-movements-edit');
                    const hasVisits = visibleSubtabs.includes('tech-barangay');
                    const canEncodeVisits = person.allowed_subtabs.includes('tech-barangay-edit');
                    const hasTagging = visibleSubtabs.includes('tech-tagging');
                    const canEditTagging = person.allowed_subtabs.includes('tech-tagging-edit');
                    const hasLoadCollection = visibleSubtabs.includes('fin-load-collection');
                    const canInputLoadCollection = person.allowed_subtabs.includes(
                      'fin-load-collection-edit'
                    );
                    const hasTravelAllowances = visibleSubtabs.includes('req-travel-allowance');
                    const canApproveAllowances = person.allowed_subtabs.includes(
                      'req-travel-allowance-approve'
                    );
                    const canEditCalendar =
                      person.allowed_subtabs.includes('general-calendar-edit') ||
                      person.allowed_subtabs.includes('general-deliverables-edit');
                    const isSecretary =
                      Boolean(person.is_secretary) ||
                      person.allowed_subtabs.includes('general-calendar-secretary');

                    const isSubtabsExpanded = Boolean(expandedSubtabsByPersonId[person.id]);
                    const displayedSubtabs = isSubtabsExpanded
                      ? visibleSubtabs
                      : visibleSubtabs.slice(0, 3);

                    return (
                      <tr key={person.id} className={`${getTableRowClass(false)} duration-150`}>
                        {/* Personnel: Name + @username pill + mobile number */}
                        <td className={`py-2.5 px-3 ${cellClass}`}>
                          <div className="flex items-center gap-2.5 min-w-[210px]">
                            <div
                              className={`w-8 h-8 rounded-full shrink-0 font-medium flex items-center justify-center text-xs ring-1 ${
                                isActive
                                  ? 'bg-slate-800 dark:bg-slate-700 text-white ring-slate-300 dark:ring-slate-600'
                                  : 'bg-slate-200 dark:bg-slate-800 text-slate-500 dark:text-slate-400 ring-slate-300 dark:ring-slate-700'
                              }`}
                            >
                              {person.name
                                .split(' ')
                                .filter(Boolean)
                                .map((n) => n[0])
                                .slice(0, 2)
                                .join('')}
                            </div>
                            <div className="min-w-0">
                              <p
                                className={`font-semibold leading-snug truncate ${
                                  isActive
                                    ? 'text-slate-900 dark:text-white'
                                    : 'text-slate-500 dark:text-slate-400'
                                }`}
                              >
                                {person.name}
                              </p>
                              <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                                <span className="font-mono text-[11px] font-medium text-teal-800 dark:text-teal-300 bg-teal-50/90 dark:bg-teal-950/50 border border-teal-200/80 dark:border-teal-800/60 px-1.5 py-0.5 rounded">
                                  @{person.username}
                                </span>
                                <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                                  <Phone className="w-2.5 h-2.5 text-slate-400" strokeWidth={2} />
                                  {person.contact || 'No phone'}
                                </span>
                              </div>
                            </div>
                          </div>
                        </td>

                        {/* Role & Type */}
                        <td className={`py-2.5 px-3 ${cellClass}`}>
                          <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium bg-sky-50 dark:bg-sky-950/50 text-sky-800 dark:text-sky-300 border border-sky-200 dark:border-sky-800">
                            {person.personnel_type}
                          </span>
                        </td>

                        {/* Status (Active / Suspended + Password Configured) */}
                        <td className={`py-2.5 px-3 whitespace-nowrap ${cellClass}`}>
                          <div className="space-y-1">
                            <span
                              className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                                isActive
                                  ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60'
                                  : 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800/60'
                              }`}
                            >
                              <span
                                className={`w-1.5 h-1.5 rounded-full ${
                                  isActive ? 'bg-emerald-500' : 'bg-rose-500'
                                }`}
                              />
                              {isActive ? 'Active' : 'Suspended'}
                            </span>
                            <div className="flex items-center gap-1 text-[10px] text-slate-500 dark:text-slate-400 pl-0.5">
                              <Lock className="w-2.5 h-2.5 text-slate-400" strokeWidth={2} />
                              <span>{hasPassword ? 'Configured' : 'Not Set'}</span>
                            </div>
                          </div>
                        </td>

                        {/* Authorized Subtabs (Human-readable + Clickable Permissions Breakdown trigger) */}
                        <td className={`py-2.5 px-3 ${cellClass}`}>
                          {hasAllSections ? (
                            <button
                              type="button"
                              onClick={() => setPermissionsTarget(person)}
                              title={`Inspect full permissions breakdown for ${person.name}`}
                              className="inline-flex items-center gap-1.5 text-xs font-semibold tabular-nums text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100/80 dark:hover:bg-amber-900/40 border border-amber-200 dark:border-amber-800/60 px-2.5 py-1 rounded-lg transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/40"
                            >
                              <SlidersHorizontal className="w-3 h-3" strokeWidth={2} />
                              <span>All Sections ({ALL_SUBTAB_IDS.length})</span>
                            </button>
                          ) : (
                            <div className="flex flex-wrap items-center gap-1 max-w-md">
                              <button
                                type="button"
                                onClick={() => setPermissionsTarget(person)}
                                title={`Inspect full permissions breakdown for ${person.name}`}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold tabular-nums bg-teal-50 dark:bg-teal-950/40 hover:bg-teal-100 dark:hover:bg-teal-900/50 text-teal-800 dark:text-teal-300 border border-teal-200 dark:border-teal-800 transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/40"
                              >
                                <SlidersHorizontal className="w-2.5 h-2.5" strokeWidth={2} />
                                <span>
                                  {visibleSubtabs.length} Sub-Tab{visibleSubtabs.length === 1 ? '' : 's'}
                                </span>
                              </button>

                              {hasMovements && (
                                <span
                                  title={`Unit Movements permission: ${
                                    person.is_admin
                                      ? 'Full Access'
                                      : canInputMovements
                                        ? 'Can Input'
                                        : 'View Only'
                                  }`}
                                  className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold border ${
                                    person.is_admin || canInputMovements
                                      ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                                  }`}
                                >
                                  Movements:{' '}
                                  {person.is_admin
                                    ? 'Full Access'
                                    : canInputMovements
                                      ? 'Can Input'
                                      : 'View Only'}
                                </span>
                              )}

                              {hasVisits && (
                                <span
                                  title={`Barangay Visits permission: ${
                                    person.is_admin
                                      ? 'Full Access'
                                      : canEncodeVisits
                                        ? 'Can Encode'
                                        : 'View Only'
                                  }`}
                                  className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold border ${
                                    person.is_admin || canEncodeVisits
                                      ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                                  }`}
                                >
                                  Visits:{' '}
                                  {person.is_admin
                                    ? 'Full Access'
                                    : canEncodeVisits
                                      ? 'Can Encode'
                                      : 'View Only'}
                                </span>
                              )}

                              {hasTagging && (
                                <span
                                  title={`MCO Active/Dormant Tagging permission: ${
                                    person.is_admin
                                      ? 'Full Access'
                                      : canEditTagging
                                        ? 'Can Upload & Tag'
                                        : 'View Only'
                                  }`}
                                  className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold border ${
                                    person.is_admin || canEditTagging
                                      ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                                  }`}
                                >
                                  Tagging:{' '}
                                  {person.is_admin
                                    ? 'Full Access'
                                    : canEditTagging
                                      ? 'Can Upload & Tag'
                                      : 'View Only'}
                                </span>
                              )}

                              <span
                                title={`SBU Calendar permission: ${
                                  person.is_admin
                                    ? 'Full Access'
                                    : isSecretary && canEditCalendar
                                      ? 'Secretary + Editor'
                                      : isSecretary
                                        ? 'Secretary'
                                        : canEditCalendar
                                          ? 'Create & Edit'
                                          : 'View Only'
                                }`}
                                className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold border ${
                                  person.is_admin || canEditCalendar || isSecretary
                                    ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                                }`}
                              >
                                Calendar:{' '}
                                {person.is_admin
                                  ? 'Full Access'
                                  : isSecretary && canEditCalendar
                                    ? 'Secretary + Editor'
                                    : isSecretary
                                      ? 'Secretary'
                                      : canEditCalendar
                                        ? 'Create & Edit'
                                        : 'View Only'}
                              </span>

                              {hasLoadCollection && (
                                <span
                                  title={`Daily Load Collection permission: ${
                                    person.is_admin
                                      ? 'Full Access'
                                      : canInputLoadCollection
                                        ? 'Can Input'
                                        : 'View Only'
                                  }`}
                                  className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold border ${
                                    person.is_admin || canInputLoadCollection
                                      ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                                  }`}
                                >
                                  Load Collection:{' '}
                                  {person.is_admin
                                    ? 'Full Access'
                                    : canInputLoadCollection
                                      ? 'Can Input'
                                      : 'View Only'}
                                </span>
                              )}

                              {hasTravelAllowances && (person.is_admin || canApproveAllowances) && (
                                <span
                                  title="Can approve or reject Travel Allowance requests"
                                  className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold border bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800"
                                >
                                  Allowances: Approver
                                </span>
                              )}

                              {displayedSubtabs.map((subId) => (
                                <span
                                  key={subId}
                                  title={`Authorized sub-tab: ${getSubtabLabel(subId)}`}
                                  className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200/70 dark:border-slate-700/70"
                                >
                                  {getSubtabLabel(subId)}
                                </span>
                              ))}

                              {visibleSubtabs.length > 3 && (
                                <button
                                  type="button"
                                  aria-expanded={isSubtabsExpanded}
                                  onClick={() => toggleExpandedSubtabs(person.id)}
                                  title={
                                    isSubtabsExpanded
                                      ? `Collapse extra authorized sub-tabs for ${person.name}`
                                      : `Show all ${visibleSubtabs.length} authorized sub-tabs for ${person.name}`
                                  }
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold tabular-nums bg-teal-50/80 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300 border border-teal-200/80 dark:border-teal-800/70 hover:bg-teal-100 dark:hover:bg-teal-900/60 hover:border-teal-300 dark:hover:border-teal-600 transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/40"
                                >
                                  {isSubtabsExpanded ? (
                                    <>
                                      <span>Show less</span>
                                      <ChevronUp className="w-2.5 h-2.5" strokeWidth={2.2} />
                                    </>
                                  ) : (
                                    <>
                                      <span>+{visibleSubtabs.length - 3} more</span>
                                      <ChevronDown className="w-2.5 h-2.5" strokeWidth={2.2} />
                                    </>
                                  )}
                                </button>
                              )}
                            </div>
                          )}
                        </td>

                        {/* Privilege (Admin / Member Badge) */}
                        <td className={`py-2.5 px-3 text-center whitespace-nowrap ${cellClass}`}>
                          {person.is_admin ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60">
                              <ShieldCheck className="w-3 h-3" strokeWidth={2} />
                              Admin
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                              <User className="w-3 h-3" strokeWidth={2} />
                              Member
                            </span>
                          )}
                        </td>

                        {/* Actions (⋮ Three-Dot Menu Trigger) */}
                        <td className={`py-2.5 px-3 text-right ${cellClass}`}>
                          <button
                            type="button"
                            data-row-menu-trigger="true"
                            onClick={(e) => {
                              e.stopPropagation();
                              openActionMenu(e.currentTarget, person);
                            }}
                            aria-label={`Actions for ${person.name}`}
                            title={`Actions for ${person.name} (@${person.username})`}
                            aria-haspopup="menu"
                            aria-expanded={isMenuActive}
                            className={`inline-flex items-center justify-center p-1.5 rounded-full border transition-[transform,opacity,background-color,border-color,color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer active:scale-95 ${
                              isMenuActive
                                ? 'bg-teal-50 dark:bg-teal-950/60 border-teal-300 dark:border-teal-700 text-teal-700 dark:text-teal-300'
                                : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700 hover:text-slate-800 dark:hover:text-slate-200'
                            }`}
                          >
                            <MoreVertical className="w-4 h-4" strokeWidth={2} />
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Floating ⋮ Row Action Menu */}
          <RowActionMenu
            menu={actionMenu}
            scrollContainerRef={tableScrollRef}
            onClose={() => setActionMenu(null)}
            getMenu={(menuPerson) => {
              const menuActive = menuPerson.is_active !== false;
              const isPrimaryAdmin = menuPerson.username === 'admin';
              const isSelf = Boolean(
                currentUser &&
                  (currentUser.id === menuPerson.id ||
                    currentUser.username === menuPerson.username)
              );
              const isProtected = isPrimaryAdmin || isSelf;

              return {
                code: `@${menuPerson.username}`,
                status: menuActive ? 'Active' : 'Suspended',
                items: [
                  {
                    key: 'edit',
                    label: 'Edit Profile & Access',
                    icon: Pencil,
                    tone: 'edit',
                    onClick: () => {
                      setEditingPersonnel(menuPerson);
                      setIsCreateOpen(true);
                    },
                  },
                  {
                    key: 'reset-password',
                    label: 'Reset Password',
                    icon: KeyRound,
                    tone: 'utility',
                    onClick: () => setResetTargetPersonnel(menuPerson),
                  },
                  {
                    key: 'copy-username',
                    label: 'Copy Username',
                    icon: Copy,
                    tone: 'utility',
                    onClick: () => handleCopyUsername(menuPerson.username),
                  },
                  {
                    key: 'toggle-status',
                    label: menuActive ? 'Suspend Account' : 'Activate Account',
                    icon: menuActive ? UserX : UserCheck,
                    tone: 'utility',
                    disabled: isProtected,
                    badge: isProtected ? 'Protected' : undefined,
                    onClick: () => handleToggleActiveStatus(menuPerson),
                  },
                  {
                    key: 'delete',
                    label: 'Delete Account',
                    icon: Trash2,
                    tone: 'danger',
                    disabled: isProtected,
                    badge: isProtected ? 'Protected' : undefined,
                    dividerBefore: true,
                    onClick: () => handleDeletePersonnel(menuPerson),
                  },
                ],
              };
            }}
          />

          {/* Subtext info footer below Accounts table */}
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 px-4 py-3 text-xs text-slate-500 dark:text-slate-400 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50">
            <div className="flex items-center gap-2 flex-wrap tabular-nums">
              <span>
                Showing <strong className="text-slate-700 dark:text-slate-200">{filteredPersonnel.length}</strong> of{' '}
                <strong className="text-slate-700 dark:text-slate-200">{personnelList.length}</strong> accounts registered
              </span>
              <span>&middot;</span>
              <span className="inline-flex items-center gap-1 font-medium text-emerald-600 dark:text-emerald-400">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                {activeCount} Active
              </span>
              {suspendedCount > 0 && (
                <>
                  <span>&middot;</span>
                  <span className="inline-flex items-center gap-1 font-medium text-rose-600 dark:text-rose-400">
                    <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                    {suspendedCount} Suspended
                  </span>
                </>
              )}
              <span>&middot;</span>
              <span>
                {totalAdmins} Admin{totalAdmins === 1 ? '' : 's'}
              </span>
            </div>

            <span className="text-[11px] text-slate-400 dark:text-slate-500">
              Click any sub-tab badge for full feature permissions
            </span>
          </div>
        </div>
      ) : (
        /* ================= PERSONNEL CATEGORY SUBSECTION ================= */
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 p-4 sm:p-5 space-y-4 shadow-2xs">
          {/* Section Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-semibold tracking-tight text-slate-900 dark:text-white">
                  Personnel Categories
                </h2>
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-md font-mono tabular-nums">
                  {typesList.length} Categories
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Operational roles and job designations powering accounts and access permissions
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIsAddCategoryOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-semibold text-xs shadow-sm transition-[transform,opacity,background-color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-95 cursor-pointer shrink-0"
            >
              <Plus className="w-4 h-4" strokeWidth={1.85} />
              <span>Add Category</span>
            </button>
          </div>

          {/* Compact Search & Quick-Filter Toolbar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative w-full sm:w-72">
              <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" strokeWidth={2} />
              <input
                type="text"
                placeholder="Search category..."
                value={categorySearch}
                onChange={(e) => setCategorySearch(e.target.value)}
                className="w-full pl-9 pr-8 py-1.5 text-xs border border-slate-200 dark:border-slate-700 rounded-lg bg-slate-50/70 dark:bg-slate-800 text-slate-900 dark:text-white placeholder:text-slate-400 focus:bg-white dark:focus:bg-slate-800 focus:ring-2 focus:ring-teal-600 outline-none transition-colors"
              />
              {categorySearch && (
                <button
                  type="button"
                  onClick={() => setCategorySearch('')}
                  aria-label="Clear category search"
                  className="absolute right-2 top-1.5 p-1 rounded text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                >
                  <X className="w-3 h-3" strokeWidth={2} />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { key: 'ALL', label: `All (${typesList.length})` },
                  { key: 'IN_USE', label: 'In Use' },
                  { key: 'UNASSIGNED', label: 'Unassigned' },
                ] as const
              ).map((pill) => {
                const isSelected = categoryUsageFilter === pill.key;
                return (
                  <button
                    key={pill.key}
                    type="button"
                    onClick={() => setCategoryUsageFilter(pill.key)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium border transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-teal-700 text-white border-teal-700 shadow-2xs'
                        : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700/70'
                    }`}
                  >
                    <span>{pill.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Standardized Table Chrome */}
          <TableContainer
            scrollRef={categoryTableScrollRef}
            maxHeight="max-h-[520px]"
            tabIndex={0}
            role="region"
            aria-label="Personnel categories table"
          >
            <table className="w-full text-left text-xs">
              <TableThead>
                <tr>
                  <th className="py-2.5 px-4">Category Name</th>
                  <th className="py-2.5 px-4 text-center">Assigned Users</th>
                  <th className="py-2.5 px-4 text-right w-16">Actions</th>
                </tr>
              </TableThead>
              <tbody className={TABLE_BODY_CLASS}>
                {loading ? (
                  <tr>
                    <td colSpan={3} className="py-8 text-center text-slate-400">
                      <Loader2 className="w-5 h-5 animate-spin inline-block mr-2" strokeWidth={1.85} />
                      Loading personnel categories...
                    </td>
                  </tr>
                ) : filteredCategories.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="py-8 text-center text-slate-400">
                      No personnel categories match your search or filter.
                    </td>
                  </tr>
                ) : (
                  filteredCategories.map((pt) => {
                    const assignedCount = categoryUserCountMap.get(pt.name) ?? 0;
                    const cellClass = getTableCellClass({ selected: false });
                    const meta = getCategoryMeta(pt);
                    const RoleIcon = meta.icon;
                    const isMenuActive = categoryActionMenu?.item.id === pt.id;

                    return (
                      <tr key={pt.id} className={getTableRowClass(false)}>
                        <td className={`py-2.5 px-4 ${cellClass}`}>
                          <div className="flex items-center gap-3 min-w-[240px]">
                            <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0">
                              <RoleIcon className="w-4 h-4" strokeWidth={1.85} />
                            </div>
                            <div className="flex flex-wrap items-center gap-2 min-w-0">
                              <span className="font-semibold text-slate-900 dark:text-white leading-snug">
                                {pt.name}
                              </span>
                              <span
                                className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold border ${meta.badgeClass}`}
                              >
                                {meta.label}
                              </span>
                            </div>
                          </div>
                        </td>

                        <td className={`py-2.5 px-4 text-center whitespace-nowrap ${cellClass}`}>
                          {assignedCount > 0 ? (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold font-mono tabular-nums bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 border border-teal-200/70 dark:border-teal-800/60">
                              <span className="w-1.5 h-1.5 rounded-full bg-teal-500" />
                              {assignedCount} user{assignedCount === 1 ? '' : 's'}
                            </span>
                          ) : (
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium font-mono tabular-nums bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500">
                              0 users
                            </span>
                          )}
                        </td>

                        <td className={`py-2.5 px-4 text-right ${cellClass}`}>
                          <button
                            type="button"
                            data-row-menu-trigger="true"
                            onClick={(e) => {
                              e.stopPropagation();
                              openCategoryActionMenu(e.currentTarget, pt);
                            }}
                            aria-label={`Actions for ${pt.name}`}
                            aria-haspopup="menu"
                            aria-expanded={isMenuActive}
                            className={`inline-flex items-center justify-center p-1.5 rounded-full border transition-[transform,opacity,background-color,border-color,color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer active:scale-95 ${
                              isMenuActive
                                ? 'bg-teal-50 dark:bg-teal-950/60 border-teal-300 dark:border-teal-700 text-teal-700 dark:text-teal-300'
                                : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700 hover:text-slate-800 dark:hover:text-slate-200'
                            }`}
                          >
                            <MoreVertical className="w-4 h-4" strokeWidth={2} />
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </TableContainer>

          {/* Uniform Category RowActionMenu (⋮) */}
          <RowActionMenu
            menu={categoryActionMenu}
            scrollContainerRef={categoryTableScrollRef}
            onClose={() => setCategoryActionMenu(null)}
            getMenu={(menuCategory) => {
              const assignedCount = categoryUserCountMap.get(menuCategory.name) ?? 0;
              const meta = getCategoryMeta(menuCategory);

              return {
                code: meta.label,
                status: `${assignedCount} user${assignedCount === 1 ? '' : 's'}`,
                items: [
                  {
                    key: 'edit-category',
                    label: 'Edit Category',
                    icon: Pencil,
                    tone: 'edit',
                    onClick: () => setEditingCategory(menuCategory),
                  },
                  {
                    key: 'delete-category',
                    label: 'Delete Category',
                    icon: Trash2,
                    tone: 'danger',
                    dividerBefore: true,
                    onClick: () => handleDeleteType(menuCategory),
                  },
                ],
              };
            }}
          />

          {/* Matching Table Footer Bar */}
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border border-slate-200/70 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/30 text-xs text-slate-500 dark:text-slate-400">
            <div className="flex items-center gap-2 flex-wrap">
              <span>
                Showing{' '}
                <strong className="text-slate-700 dark:text-slate-200">
                  {filteredCategories.length}
                </strong>{' '}
                of{' '}
                <strong className="text-slate-700 dark:text-slate-200">
                  {typesList.length}
                </strong>{' '}
                categories
              </span>
              <span>&bull;</span>
              <span className="inline-flex items-center gap-1 font-medium text-teal-700 dark:text-teal-300">
                <span className="w-1.5 h-1.5 rounded-full bg-teal-500" />
                {activeRolesCount} Active Role{activeRolesCount === 1 ? '' : 's'}
              </span>
              <span>&bull;</span>
              <span className="inline-flex items-center gap-1 font-medium text-slate-500 dark:text-slate-400">
                <span className="w-1.5 h-1.5 rounded-full bg-slate-400 dark:bg-slate-500" />
                {unassignedCount} Unassigned
              </span>
            </div>

            <span className="text-[11px] text-slate-400 dark:text-slate-500">
              Categories with assigned users cannot be deleted
            </span>
          </div>
        </div>
      )}

      {/* Create / Edit Personnel Modal */}
      <CreatePersonnelModal
        isOpen={isCreateOpen}
        onClose={() => {
          setIsCreateOpen(false);
          setEditingPersonnel(null);
        }}
        personnelTypes={typesList}
        editingPersonnel={editingPersonnel}
        onSaveSuccess={(saved) => {
          setPersonnelList((prev) => {
            const exists = prev.some((p) => p.id === saved.id);
            if (exists) {
              return prev.map((p) => (p.id === saved.id ? saved : p));
            }
            return [...prev, saved];
          });
          if (currentUser && (currentUser.id === saved.id || currentUser.username === saved.username)) {
            onUpdateCurrentUser?.(saved);
          }
          notify.success(`Personnel account @${saved.username} saved successfully.`);
        }}
      />

      {deleteTargetPersonnel && (
        <AdminDeleteConfirmModal
          key={deleteTargetPersonnel.id}
          isOpen
          title="Delete Personnel Account"
          targetBadge={`@${deleteTargetPersonnel.username}`}
          warningMessage={`Are you sure you want to permanently delete account @${deleteTargetPersonnel.username} (${deleteTargetPersonnel.name})? All account credentials, assigned permissions, and system access will be removed immediately.`}
          confirmLabel="Delete Account"
          passwordLabel="Administrator Password"
          allowPasswordVisibility
          onClose={() => setDeleteTargetPersonnel(null)}
          onConfirmDelete={(password) => deletePersonnel(deleteTargetPersonnel, password)}
        />
      )}

      {/* Admin Reset Password Modal */}
      <AdminResetPasswordModal
        isOpen={!!resetTargetPersonnel}
        onClose={() => setResetTargetPersonnel(null)}
        personnel={resetTargetPersonnel}
        onPasswordResetSuccess={(id) => {
          setPersonnelList((prev) =>
            prev.map((p) => (p.id === id ? { ...p, has_password: true } : p))
          );
          notify.success('Password successfully reset.');
        }}
      />

      {/* Permissions Breakdown Modal */}
      <PersonnelPermissionsModal
        isOpen={!!permissionsTarget}
        onClose={() => setPermissionsTarget(null)}
        personnel={permissionsTarget}
        onEditPermissions={(person) => {
          setEditingPersonnel(person);
          setIsCreateOpen(true);
        }}
      />

      {/* Add Personnel Category Modal */}
      <AddPersonnelCategoryModal
        isOpen={isAddCategoryOpen}
        onClose={() => setIsAddCategoryOpen(false)}
        onCategoryCreated={(newCategory: PersonnelType) => {
          setTypesList((prev) => [...prev, newCategory]);
        }}
      />

      {/* Edit / Rename Personnel Category Modal */}
      <EditPersonnelCategoryModal
        isOpen={!!editingCategory}
        onClose={() => setEditingCategory(null)}
        category={editingCategory}
        onCategoryUpdated={(updated, oldName) => {
          setTypesList((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
          setPersonnelList((prev) =>
            prev.map((p) => (p.personnel_type === oldName ? { ...p, personnel_type: updated.name } : p))
          );
        }}
      />
    </div>
  );
};
