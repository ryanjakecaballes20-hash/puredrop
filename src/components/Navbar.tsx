import React from 'react';
import { Moon, Sun } from 'lucide-react';
import { Logo } from './Logo';
import { PWAInstallButton } from './PWAInstallButton';
import type { User } from '../types';

export type ActiveView = 'home' | 'scan' | 'dash';

interface NavbarProps {
  view: ActiveView;
  user: User | null;
  dark: boolean;
  onToggleTheme: () => void;
  onNavigate: (view: ActiveView) => void;
  onOpenAuth: (tab: 1 | 2) => void;
  onLogout: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  view,
  user,
  dark,
  onToggleTheme,
  onNavigate,
  onOpenAuth,
  onLogout,
}) => {
  const dashLabel =
    user?.r === 'super_admin'
      ? 'Super Admin'
      : user?.r === 'admin'
        ? 'Admin'
        : user?.r === 'staff'
          ? 'Staff'
          : user?.r === 'rider'
            ? 'Rider'
            : 'My Orders';

  return (
    <header className="no-print sticky top-0 z-30 border-b border-[#DCE8F5] bg-white/95 backdrop-blur-md dark:border-[#163459] dark:bg-[#071A33]/95">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-2.5 sm:gap-8 sm:px-6">
        {/* Zone 1: Brand wordmark */}
        <Logo onClick={() => onNavigate('home')} />

        {/* Zone 2: Single-line text navigation links */}
        <nav className="hidden items-center gap-7 text-sm font-medium md:flex">
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className={`whitespace-nowrap shrink-0 border-b-2 py-1 transition-colors ${
              view === 'home'
                ? 'border-[#0066E6] text-[#071A33] dark:border-[#38BDF8] dark:text-white font-semibold'
                : 'border-transparent text-[#4A6484] hover:text-[#071A33] dark:text-[#93B4D9] dark:hover:text-white'
            }`}
          >
            Home
          </button>

          <button
            type="button"
            onClick={() => onNavigate('scan')}
            className={`whitespace-nowrap shrink-0 border-b-2 py-1 transition-colors ${
              view === 'scan'
                ? 'border-[#0066E6] text-[#071A33] dark:border-[#38BDF8] dark:text-white font-semibold'
                : 'border-transparent text-[#4A6484] hover:text-[#071A33] dark:text-[#93B4D9] dark:hover:text-white'
            }`}
          >
            Scan QR
          </button>

          {user && (
            <button
              type="button"
              onClick={() => onNavigate('dash')}
              className={`whitespace-nowrap shrink-0 border-b-2 py-1 transition-colors ${
                view === 'dash'
                  ? 'border-[#0066E6] text-[#071A33] dark:border-[#38BDF8] dark:text-white font-semibold'
                  : 'border-transparent text-[#4A6484] hover:text-[#071A33] dark:text-[#93B4D9] dark:hover:text-white'
              }`}
            >
              {dashLabel}
            </button>
          )}
        </nav>

        {/* Zone 3: Install, Theme toggle & Primary Action */}
        <div className="flex items-center gap-2 shrink-0">
          <PWAInstallButton />

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'}
            className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl border border-[#DCE8F5] bg-white text-[#0B2545] transition-colors hover:bg-[#EEF5FF] dark:border-[#1E4068] dark:bg-[#0B2240] dark:text-[#E2F1FF] dark:hover:bg-[#133258]"
          >
            {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          {user ? (
            <button
              type="button"
              onClick={onLogout}
              className="min-h-[40px] whitespace-nowrap shrink-0 rounded-xl bg-[#071A33] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#0F315C] sm:text-sm dark:bg-[#0066E6] dark:hover:bg-[#0055C4]"
            >
              Log out
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onOpenAuth(1)}
              className="min-h-[40px] whitespace-nowrap shrink-0 rounded-xl bg-[#0066E6] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#0052BA] sm:text-sm"
            >
              Sign in
            </button>
          )}
        </div>
      </div>
    </header>
  );
};
