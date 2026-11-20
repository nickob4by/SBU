// PUBLIC synthetic test credentials. Vite excludes this module from production builds.
import React from 'react';

export default function DevelopmentQuickLogin({ loading, onLogin }: {
  loading: boolean;
  onLogin: (username: string, password: string) => Promise<void>;
}) {
  const handleQuickLogin = onLogin;
  return (
    <>
              {/* Quick 1-Click Demo Accounts (for local testing; submits via /api/auth/login) */}
              <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500 text-center mb-2.5">
                  Quick 1-Click Demo Accounts
                </p>
                <div className="flex flex-wrap justify-center gap-2">
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => handleQuickLogin('admin', 'admin123')}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800/80 hover:bg-dasureco-teal-light dark:hover:bg-teal-950/70 text-slate-700 dark:text-slate-200 hover:text-dasureco-teal dark:hover:text-teal-300 text-xs font-medium border border-slate-200/80 dark:border-slate-700/80 transition-colors cursor-pointer flex items-center gap-1.5"
                    title="Username: admin | Password: admin123"
                  >
                    <span className="font-bold text-dasureco-teal dark:text-teal-400">Admin</span>
                    <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400">(admin123)</span>
                  </button>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => handleQuickLogin('engr.delacruz', 'pass123')}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800/80 hover:bg-dasureco-teal-light dark:hover:bg-teal-950/70 text-slate-700 dark:text-slate-200 hover:text-dasureco-teal dark:hover:text-teal-300 text-xs font-medium border border-slate-200/80 dark:border-slate-700/80 transition-colors cursor-pointer flex items-center gap-1.5"
                    title="Username: engr.delacruz | Password: pass123"
                  >
                    <span className="font-bold text-dasureco-emerald dark:text-emerald-400">Engineer</span>
                    <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400">(pass123)</span>
                  </button>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => handleQuickLogin('tech.santos', 'pass123')}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800/80 hover:bg-dasureco-teal-light dark:hover:bg-teal-950/70 text-slate-700 dark:text-slate-200 hover:text-dasureco-teal dark:hover:text-teal-300 text-xs font-medium border border-slate-200/80 dark:border-slate-700/80 transition-colors cursor-pointer flex items-center gap-1.5"
                    title="Username: tech.santos | Password: pass123"
                  >
                    <span className="font-bold text-sky-700 dark:text-sky-400">Tech</span>
                    <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400">(pass123)</span>
                  </button>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => handleQuickLogin('menba.lead', 'pass123')}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800/80 hover:bg-dasureco-teal-light dark:hover:bg-teal-950/70 text-slate-700 dark:text-slate-200 hover:text-dasureco-teal dark:hover:text-teal-300 text-xs font-medium border border-slate-200/80 dark:border-slate-700/80 transition-colors cursor-pointer flex items-center gap-1.5"
                    title="Username: menba.lead | Password: pass123"
                  >
                    <span className="font-bold text-amber-700 dark:text-amber-400">MENBA Lead</span>
                    <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400">(pass123)</span>
                  </button>
                </div>
              </div>
    </>
  );
}
