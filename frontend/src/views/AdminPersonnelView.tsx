import React, { useState, useEffect } from 'react';
import {
  UserPlus,
  Search,
  Filter,
  Eye,
  EyeOff,
  Copy,
  Check,
  KeyRound,
  Trash2,
  Edit2,
  Plus,
  Loader2,
} from 'lucide-react';
import { PersonnelAccount, PersonnelType } from '../types/auth';
import { CreatePersonnelModal } from '../components/admin/CreatePersonnelModal';
import { AdminResetPasswordModal } from '../components/admin/AdminResetPasswordModal';
import { AddPersonnelCategoryModal } from '../components/admin/AddPersonnelCategoryModal';
import { EditPersonnelCategoryModal } from '../components/admin/EditPersonnelCategoryModal';
import { useConfirm, useNotification } from '../context/NotificationContext';
import { SubTab } from '../components/Sidebar';
import { API_BASE } from '../config/apiConfig';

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

  // Search & Filter
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTypeFilter, setSelectedTypeFilter] = useState('ALL');

  // Password reveal state map { [username]: boolean }
  const [revealedPasswords, setRevealedPasswords] = useState<Record<string, boolean>>({});
  const [copiedUser, setCopiedUser] = useState<string | null>(null);

  // Modals state
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editingPersonnel, setEditingPersonnel] = useState<PersonnelAccount | null>(null);
  const [resetTargetPersonnel, setResetTargetPersonnel] = useState<PersonnelAccount | null>(null);
  const [isAddCategoryOpen, setIsAddCategoryOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<PersonnelType | null>(null);

  const fetchData = async () => {
    try {
      setLoading(true);
      const [resPersonnel, resTypes] = await Promise.all([
        fetch(`${API_BASE}/api/admin/personnel`),
        fetch(`${API_BASE}/api/admin/personnel-types`),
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

  const togglePasswordReveal = (username: string) => {
    setRevealedPasswords((prev) => ({
      ...prev,
      [username]: !prev[username],
    }));
  };

  const handleCopyPassword = (username: string, pass: string) => {
    navigator.clipboard.writeText(pass);
    setCopiedUser(username);
    setTimeout(() => setCopiedUser(null), 2000);
  };

  const handleDeletePersonnel = async (personnel: PersonnelAccount) => {
    if (personnel.username === 'admin') {
      notify.error('The primary administrator account cannot be deleted.');
      return;
    }

    const confirmed = await confirm({
      title: 'Delete Personnel Account',
      message: `Are you sure you want to permanently delete account @${personnel.username} (${personnel.name})? All account credentials, assigned permissions, and system access will be removed immediately.`,
      confirmText: 'Delete Account',
      variant: 'danger',
      targetBadge: `@${personnel.username}`,
    });

    if (!confirmed) return;

    try {
      const res = await fetch(`${API_BASE}/api/admin/personnel/${personnel.id}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        setPersonnelList((prev) => prev.filter((p) => p.id !== personnel.id));
        notify.success(`Personnel account @${personnel.username} deleted.`);
      } else {
        const err = await res.json().catch(() => null);
        notify.error(err?.error || 'Failed to delete personnel account.');
      }
    } catch (e: any) {
      notify.error(e.message || 'Error deleting account.');
    }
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
      const res = await fetch(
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
    const matchesSearch =
      p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.username.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.personnel_type.toLowerCase().includes(searchQuery.toLowerCase());

    const matchesType =
      selectedTypeFilter === 'ALL' || p.personnel_type === selectedTypeFilter;

    return matchesSearch && matchesType;
  });

  const totalAdmins = personnelList.filter((p) => p.is_admin).length;

  return (
    <div className="space-y-6">
      {!isCategoryTab ? (
        /* ================= ACCOUNTS SUBSECTION ================= */
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-2xs">
          {/* Streamlined In-Table Header */}
          <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">Personnel Accounts Directory</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Manage credentials, roles, and granular access permissions
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setEditingPersonnel(null);
                setIsCreateOpen(true);
              }}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-semibold text-xs shadow-sm transition-all active:scale-95"
            >
              <UserPlus size={15} />
              <span>Create Personnel Account</span>
            </button>
          </div>

          {/* Search & Filter Toolbar */}
          <div className="p-3 sm:px-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 flex flex-col sm:flex-row gap-3 items-center justify-between">
            <div className="relative w-full sm:w-72">
              <Search size={15} className="absolute left-3 top-2.5 text-slate-400" />
              <input
                type="text"
                placeholder="Search name, username, or role..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-teal-600 outline-none"
              />
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto">
              <Filter size={15} className="text-slate-400" />
              <select
                value={selectedTypeFilter}
                onChange={(e) => setSelectedTypeFilter(e.target.value)}
                className="text-xs border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 focus:ring-2 focus:ring-teal-600 outline-none bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-medium"
              >
                <option value="ALL">All Personnel Types</option>
                {typesList.map((t) => (
                  <option key={t.id} value={t.name}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Personnel Table */}
          <div className="max-h-[520px] overflow-y-auto overflow-x-auto scrollbar-thin">
            <table className="w-full text-left text-xs text-slate-700 dark:text-slate-300">
              <thead className="sticky top-0 bg-slate-50/95 dark:bg-slate-900/95 backdrop-blur-xs z-10 shadow-xs border-b border-slate-200 dark:border-slate-800">
                <tr className="text-slate-500 dark:text-slate-400 font-medium text-xs">
                  <th className="py-2.5 px-3">Personnel</th>
                  <th className="py-2.5 px-3">Role & Type</th>
                  <th className="py-2.5 px-3">Username</th>
                  <th className="py-2.5 px-3">Password</th>
                  <th className="py-2.5 px-3">Authorized Sub-Tabs</th>
                  <th className="py-2.5 px-3 text-center">Admin</th>
                  <th className="py-2.5 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                {loading ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-slate-400">
                      <Loader2 size={20} className="animate-spin inline-block mr-2" />
                      Loading personnel directory...
                    </td>
                  </tr>
                ) : filteredPersonnel.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-slate-400">
                      No personnel accounts found matching your query.
                    </td>
                  </tr>
                ) : (
                  filteredPersonnel.map((person) => {
                    const isRevealed = !!revealedPasswords[person.username];
                    const isCopied = copiedUser === person.username;

                    return (
                      <tr key={person.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                        {/* Personnel */}
                        <td className="py-2.5 px-3">
                          <div className="flex items-center gap-2.5">
                            <div className="w-8 h-8 rounded-full bg-slate-800 dark:bg-slate-700 text-white font-medium flex items-center justify-center text-xs ring-1 ring-slate-300 dark:ring-slate-700">
                              {person.name
                                .split(' ')
                                .map((n) => n[0])
                                .slice(0, 2)
                                .join('')}
                            </div>
                            <div>
                              <p className="font-semibold text-slate-900 dark:text-white">{person.name}</p>
                              <p className="text-[11px] text-slate-400">{person.contact || 'No phone'}</p>
                            </div>
                          </div>
                        </td>

                        {/* Role */}
                        <td className="py-2.5 px-3">
                          <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium bg-sky-50 dark:bg-sky-950/50 text-sky-800 dark:text-sky-300 border border-sky-200 dark:border-sky-800">
                            {person.personnel_type}
                          </span>
                        </td>

                        {/* Username */}
                        <td className="py-2.5 px-3">
                          <span className="font-mono text-teal-800 dark:text-teal-400 font-semibold bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded">
                            @{person.username}
                          </span>
                        </td>

                        {/* Password with Eye Reveal & Copy */}
                        <td className="py-2.5 px-3">
                          <div className="inline-flex items-center gap-1.5 font-mono text-slate-700 dark:text-slate-300 bg-slate-100/90 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 px-2 py-1 rounded-md">
                            <span>{isRevealed ? person.password : '••••••••'}</span>
                            <button
                              type="button"
                              onClick={() => togglePasswordReveal(person.username)}
                              className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors p-0.5"
                              title={isRevealed ? 'Hide Password' : 'Show Password'}
                            >
                              {isRevealed ? <EyeOff size={13} /> : <Eye size={13} />}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleCopyPassword(person.username, person.password || '')}
                              className="text-slate-400 hover:text-teal-700 dark:hover:text-teal-400 transition-colors p-0.5"
                              title="Copy password"
                            >
                              {isCopied ? <Check size={13} className="text-emerald-600" /> : <Copy size={13} />}
                            </button>
                          </div>
                        </td>

                        {/* Allowed Subtabs */}
                        <td className="py-2.5 px-3">
                          {person.is_admin ? (
                            <span className="text-xs font-semibold text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 px-2 py-0.5 rounded-md">
                              All Sections (Admin)
                            </span>
                          ) : (
                            <div className="flex flex-wrap gap-1 max-w-xs">
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-teal-50 dark:bg-teal-950/40 text-teal-800 dark:text-teal-300 border border-teal-200 dark:border-teal-800">
                                {person.allowed_subtabs.length} Sub-Tab{person.allowed_subtabs.length > 1 ? 's' : ''}
                              </span>
                              {person.allowed_subtabs.slice(0, 3).map((subId) => (
                                <span
                                  key={subId}
                                  className="px-1.5 py-0.5 rounded text-[10px] bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400"
                                >
                                  {subId}
                                </span>
                              ))}
                              {person.allowed_subtabs.length > 3 && (
                                <span className="text-[10px] text-slate-400 self-center">
                                  +{person.allowed_subtabs.length - 3} more
                                </span>
                              )}
                            </div>
                          )}
                        </td>

                        {/* Admin */}
                        <td className="py-2.5 px-3 text-center">
                          {person.is_admin ? (
                            <span className="inline-block w-2.5 h-2.5 rounded-full bg-amber-500 shadow-xs" title="Administrator" />
                          ) : (
                            <span className="inline-block w-2 h-2 rounded-full bg-slate-300 dark:bg-slate-600" title="Standard User" />
                          )}
                        </td>

                        {/* Actions */}
                        <td className="py-2.5 px-3 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingPersonnel(person);
                                setIsCreateOpen(true);
                              }}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-teal-700 dark:hover:text-teal-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                              title="Edit Personnel & Permissions"
                            >
                              <Edit2 size={14} />
                            </button>

                            <button
                              type="button"
                              onClick={() => setResetTargetPersonnel(person)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-amber-600 dark:hover:text-amber-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                              title="Reset Password"
                            >
                              <KeyRound size={14} />
                            </button>

                            {person.username !== 'admin' && (
                              <button
                                type="button"
                                onClick={() => handleDeletePersonnel(person)}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                                title="Delete Personnel Account"
                              >
                                <Trash2 size={14} />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Subtext info footer below Accounts table */}
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 px-4 py-3 text-xs text-slate-500 dark:text-slate-400 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50">
            <div className="flex items-center gap-2 flex-wrap">
              <span>
                Showing <strong className="text-slate-700 dark:text-slate-200">{filteredPersonnel.length}</strong> of{' '}
                <strong className="text-slate-700 dark:text-slate-200">{personnelList.length}</strong> accounts registered
              </span>
              <span>&middot;</span>
              <span className="inline-flex items-center gap-1 font-medium text-emerald-600 dark:text-emerald-400">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                {personnelList.length} Active
              </span>
              <span>&middot;</span>
              <span>
                {totalAdmins} Admin{totalAdmins === 1 ? '' : 's'}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {typesList.map((pt) => {
                const count = personnelList.filter((p) => p.personnel_type === pt.name).length;
                if (count === 0) return null;
                return (
                  <span
                    key={pt.id}
                    className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 text-[11px] font-medium text-slate-600 dark:text-slate-300 shadow-2xs"
                  >
                    {pt.name} <span className="text-slate-400 font-bold ml-0.5">({count})</span>
                  </span>
                );
              })}
            </div>
          </div>
        </div>
      ) : (
        /* ================= PERSONNEL CATEGORY SUBSECTION ================= */
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
          {/* Streamlined In-Table Header */}
          <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">Personnel Categories</h2>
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
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white font-medium text-xs shadow-xs transition-colors"
            >
              <Plus size={15} />
              <span>Add Category</span>
            </button>
          </div>

          {/* Full width Category Table */}
          <div className="max-h-[520px] overflow-y-auto overflow-x-auto scrollbar-thin">
            <table className="w-full text-left text-xs text-slate-700 dark:text-slate-300">
              <thead className="sticky top-0 bg-slate-50/95 dark:bg-slate-900/95 backdrop-blur-xs z-10 shadow-xs border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 font-medium text-xs">
                <tr>
                  <th className="py-2.5 px-4">Category Name</th>
                  <th className="py-2.5 px-4 text-center">Assigned Users</th>
                  <th className="py-2.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                {typesList.map((pt) => {
                  const assignedUsers = personnelList.filter((p) => p.personnel_type === pt.name);

                  return (
                    <tr key={pt.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                      <td className="py-2.5 px-4 font-semibold text-slate-800 dark:text-white">{pt.name}</td>
                      <td className="py-2.5 px-4 text-center">
                        <span className="font-medium text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-md text-[11px] font-mono tabular-nums">
                          {assignedUsers.length} user{assignedUsers.length === 1 ? '' : 's'}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setEditingCategory(pt)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-teal-700 dark:hover:text-teal-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                            title="Rename Personnel Category"
                          >
                            <Edit2 size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteType(pt)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                            title={
                              assignedUsers.length > 0
                                ? `Cannot delete: ${assignedUsers.length} users assigned`
                                : 'Delete Personnel Category'
                            }
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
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

      {/* Admin Reset Password Modal */}
      <AdminResetPasswordModal
        isOpen={!!resetTargetPersonnel}
        onClose={() => setResetTargetPersonnel(null)}
        personnel={resetTargetPersonnel}
        onPasswordResetSuccess={(id, newPass) => {
          setPersonnelList((prev) =>
            prev.map((p) => (p.id === id ? { ...p, password: newPass } : p))
          );
          notify.success('Password successfully reset.');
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
