import React from 'react';
import { AdminAllowanceRatesPanel } from '../../components/admin/AdminAllowanceRatesPanel';

export const AdminAllowanceRatesView: React.FC = () => {
  return (
    <div className="space-y-6 animate-in fade-in duration-150">
      <div className="p-5 sm:p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
        <AdminAllowanceRatesPanel />
      </div>
    </div>
  );
};
