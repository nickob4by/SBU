import React, { useState } from 'react';
import { User, Lock, Eye, EyeOff, Loader2, Sparkles, AlertCircle } from 'lucide-react';
import { PersonnelAccount } from '../types/auth';
import { ForgotPasswordModal } from '../components/auth/ForgotPasswordModal';
import { API_BASE } from '../config/apiConfig';

interface LoginPageProps {
  onLoginSuccess: (user: PersonnelAccount, token: string, rememberMe: boolean) => void;
}

export const LoginPage: React.FC<LoginPageProps> = ({ onLoginSuccess }) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isForgotOpen, setIsForgotOpen] = useState(false);

  const executeLogin = async (targetUser: string, targetPass: string) => {
    if (!targetUser.trim() || !targetPass.trim()) {
      setError('Please enter both username and password.');
      return;
    }

    setLoading(true);
    setError(null);

    // Fallback dictionary for Cloudflare Pages static preview when remote backend is offline
    const demoAccounts: Record<string, { pass: string; user: PersonnelAccount }> = {
      admin: {
        pass: 'admin123',
        user: {
          id: 'PERS-001',
          name: 'DASURECO SBU Administrator',
          username: 'admin',
          personnel_type: 'System Administrator',
          contact: '+63 917 554 9901',
          allowed_subtabs: [
            'overview',
            'tech-alerts',
            'tech-memos',
            'tech-my-memos',
            'tech-travels',
            'tech-barangay',
            'tech-ledger',
            'fin-comparative',
            'fin-efficiency',
            'inst-compliance',
            'inst-coordinators',
            'req-travel-advance',
            'req-load-allowance',
            'req-travel-allowance',
            'gen-history',
            'gen-gallery',
            'admin-batches-barangays',
            'admin-personnel',
          ],
          is_admin: true,
          is_active: true,
          created_at: '2026-01-01',
        },
      },
      'engr.delacruz': {
        pass: 'pass123',
        user: {
          id: 'PERS-002',
          name: 'Engr. Jerry Dela Cruz',
          username: 'engr.delacruz',
          personnel_type: 'Lead Engineer',
          contact: '+63 919 443 8900',
          allowed_subtabs: ['overview', 'tech-alerts', 'tech-my-memos', 'tech-memos', 'tech-travels', 'req-travel-allowance'],
          is_admin: false,
          is_active: true,
          created_at: '2026-02-15',
        },
      },
      'tech.santos': {
        pass: 'pass123',
        user: {
          id: 'PERS-003',
          name: 'Reynaldo Santos',
          username: 'tech.santos',
          personnel_type: 'Solar Field Technician',
          contact: '+63 928 331 4455',
          allowed_subtabs: ['tech-my-memos', 'tech-barangay'],
          is_admin: false,
          is_active: true,
          created_at: '2026-03-10',
        },
      },
      'menba.lead': {
        pass: 'pass123',
        user: {
          id: 'PERS-004',
          name: 'Eduardo Morales',
          username: 'menba.lead',
          personnel_type: 'MENBA Service Provider (Contractor Lead)',
          contact: '+63 945 882 1029',
          allowed_subtabs: ['tech-my-memos'],
          is_admin: false,
          is_active: true,
          created_at: '2026-04-05',
        },
      },
    };

    try {
      const response = await fetch(`${API_BASE}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: targetUser.trim(),
          password: targetPass.trim(),
        }),
      });

      if (!response.ok) {
        const demo = demoAccounts[targetUser.trim().toLowerCase()];
        if (demo && demo.pass === targetPass.trim()) {
          onLoginSuccess(demo.user, 'demo-token-' + Date.now(), rememberMe);
          return;
        }
        const errorData = await response.json().catch(() => null);
        throw new Error(errorData?.error || 'Invalid credentials or inactive account.');
      }

      const data = await response.json();
      onLoginSuccess(data.user, data.token, rememberMe);
    } catch (err: any) {
      const demo = demoAccounts[targetUser.trim().toLowerCase()];
      if (demo && demo.pass === targetPass.trim()) {
        onLoginSuccess(demo.user, 'demo-token-' + Date.now(), rememberMe);
        return;
      }
      setError(err.message || 'Login failed. Please check your credentials.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await executeLogin(username, password);
  };

  const handleQuickLogin = async (user: string, pass: string) => {
    setUsername(user);
    setPassword(pass);
    await executeLogin(user, pass);
  };

  return (
    <div className="relative min-h-screen w-full flex items-center justify-center overflow-hidden bg-gradient-to-b from-[#2471b6] via-[#155492] to-[#0c3563] select-none p-4">
      {/* Atmospheric blurred ambient light spheres complementing DASURECO logo */}
      <div className="absolute top-1/4 left-1/3 -translate-x-1/2 -translate-y-1/2 w-96 h-96 rounded-full bg-sky-300/25 blur-3xl pointer-events-none" />
      <div className="absolute bottom-1/4 right-1/3 translate-x-1/3 translate-y-1/3 w-96 h-96 rounded-full bg-teal-400/20 blur-3xl pointer-events-none" />
      <div className="absolute top-1/2 right-1/4 w-80 h-80 rounded-full bg-amber-400/15 blur-3xl pointer-events-none" />

      {/* Main Login Card - faithful to reference mockup layout */}
      <div className="relative z-10 w-full max-w-sm sm:max-w-md mx-auto flex flex-col items-center">
        {/* Circular Emblem with DASURECO Logo */}
        <div className="relative mb-6">
          <div className="w-24 h-24 rounded-full bg-[#0d3c73]/80 border-2 border-white/80 p-2 shadow-2xl backdrop-blur-md flex items-center justify-center ring-4 ring-white/10 group transition-transform duration-300 hover:scale-105">
            <img
              src="/dasureco-sbu-logo.png"
              alt="DASURECO SBU"
              className="w-full h-full object-contain filter drop-shadow"
            />
          </div>
          {/* Subtle amber accent sparkle dot */}
          <div className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-amber-500 border-2 border-white flex items-center justify-center text-white shadow-md">
            <Sparkles size={12} />
          </div>
        </div>

        {/* Title: DASURECO SBU LOGIN in clean uppercase tracked font */}
        <h1 className="text-white font-light text-xl sm:text-2xl tracking-[0.25em] uppercase text-center mb-10 drop-shadow-sm">
          DASURECO SBU LOGIN
        </h1>

        {/* Form */}
        <form onSubmit={handleSubmit} className="w-full space-y-7">
          {error && (
            <div className="p-3.5 rounded-lg bg-rose-500/20 border border-rose-400/50 backdrop-blur-md text-white text-xs flex items-center gap-2.5 animate-shake">
              <AlertCircle size={16} className="text-rose-300 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Username Input - Pure Underline Style */}
          <div className="relative border-b border-white/60 focus-within:border-white transition-colors pb-1">
            <div className="absolute left-0 bottom-3 text-white/80">
              <User size={18} />
            </div>
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Username"
              autoComplete="username"
              className="w-full bg-transparent pl-8 pr-3 py-2 text-white placeholder-white/70 text-sm focus:outline-none tracking-wide"
            />
          </div>

          {/* Password Input - Pure Underline Style */}
          <div className="relative border-b border-white/60 focus-within:border-white transition-colors pb-1">
            <div className="absolute left-0 bottom-3 text-white/80">
              <Lock size={18} />
            </div>
            <input
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password"
              autoComplete="current-password"
              className="w-full bg-transparent pl-8 pr-10 py-2 text-white placeholder-white/70 text-sm focus:outline-none tracking-wide"
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute right-1 bottom-3 text-white/70 hover:text-white transition-colors"
            >
              {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>

          {/* Options Row: Remember Me & Forgot Password */}
          <div className="flex items-center justify-between text-xs text-white/90 pt-1">
            <label className="flex items-center gap-2 cursor-pointer select-none group">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="w-4 h-4 rounded bg-transparent border-white/60 text-teal-600 focus:ring-0 focus:ring-offset-0 cursor-pointer"
              />
              <span className="group-hover:text-white transition-colors">Remember me</span>
            </label>

            <button
              type="button"
              onClick={() => setIsForgotOpen(true)}
              className="italic hover:text-amber-300 transition-colors cursor-pointer"
            >
              Forgot Password?
            </button>
          </div>

          {/* Full-width Bold LOGIN Button matching reference image */}
          <div className="pt-4">
            <button
              type="submit"
              disabled={loading}
              className="w-full py-3.5 bg-[#0b3366] hover:bg-[#07244a] text-white font-bold tracking-[0.2em] text-sm uppercase transition-all duration-200 shadow-xl active:scale-[0.99] flex items-center justify-center gap-2 border border-white/20 disabled:opacity-70 disabled:cursor-not-allowed"
            >
              {loading ? (
                <>
                  <Loader2 size={16} className="animate-spin text-white" />
                  <span>AUTHENTICATING...</span>
                </>
              ) : (
                'LOGIN'
              )}
            </button>
          </div>
        </form>

        {/* Discreet Quick Demo Login Chips (for testing and verification) */}
        <div className="mt-10 pt-6 border-t border-white/10 w-full flex flex-col items-center">
          <span className="text-[11px] font-medium uppercase tracking-widest text-white/50 mb-3">
            Quick 1-Click Demo Accounts
          </span>
          <div className="flex flex-wrap justify-center gap-2">
            <button
              type="button"
              disabled={loading}
              onClick={() => handleQuickLogin('admin', 'admin123')}
              className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 active:scale-95 text-white text-xs font-mono transition-all border border-white/20 cursor-pointer flex items-center gap-1.5 shadow-sm"
              title="Username: admin | Password: admin123"
            >
              <span className="font-bold text-amber-300">Admin</span>
              <span className="text-[10px] text-white/60">(admin / admin123)</span>
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={() => handleQuickLogin('engr.delacruz', 'pass123')}
              className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 active:scale-95 text-white text-xs font-mono transition-all border border-white/20 cursor-pointer flex items-center gap-1.5 shadow-sm"
              title="Username: engr.delacruz | Password: pass123"
            >
              <span className="font-bold text-teal-300">Engineer</span>
              <span className="text-[10px] text-white/60">(pass123)</span>
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={() => handleQuickLogin('tech.santos', 'pass123')}
              className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 active:scale-95 text-white text-xs font-mono transition-all border border-white/20 cursor-pointer flex items-center gap-1.5 shadow-sm"
              title="Username: tech.santos | Password: pass123"
            >
              <span className="font-bold text-sky-300">Tech</span>
              <span className="text-[10px] text-white/60">(pass123)</span>
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={() => handleQuickLogin('menba.lead', 'pass123')}
              className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 active:scale-95 text-white text-xs font-mono transition-all border border-white/20 cursor-pointer flex items-center gap-1.5 shadow-sm"
              title="Username: menba.lead | Password: pass123"
            >
              <span className="font-bold text-amber-200">MENBA Lead</span>
              <span className="text-[10px] text-white/60">(pass123)</span>
            </button>
          </div>
        </div>
      </div>

      {/* Forgot Password Assistance Modal */}
      <ForgotPasswordModal isOpen={isForgotOpen} onClose={() => setIsForgotOpen(false)} />
    </div>
  );
};
