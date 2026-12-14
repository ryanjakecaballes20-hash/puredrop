import React from 'react';
import { Home, LayoutDashboard, QrCode, User as UserIcon } from 'lucide-react';
import type { ActiveView } from './Navbar';
import type { User } from '../types';

interface MobileBottomNavProps {
  view: ActiveView;
  user: User | null;
  onNavigate: (view: ActiveView) => void;
  onOpenAuth: () => void;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  view,
  user,
  onNavigate,
  onOpenAuth,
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
            : 'Orders';

  return (
    <nav
      aria-label="Mobile navigation"
      className="no-print fixed bottom-0 left-0 right-0 z-30 grid h-16 grid-cols-4 border-t border-[#DCE8F5] bg-white/95 backdrop-blur-md md:hidden dark:border-[#163459] dark:bg-[#071A33]/95"
    >
      <button
        type="button"
        onClick={() => onNavigate('home')}
        className={`flex min-h-[44px] flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors ${
          view === 'home'
            ? 'text-[#0066E6] dark:text-[#38BDF8] font-semibold'
            : 'text-[#4A6484] dark:text-[#93B4D9]'
        }`}
      >
        <Home className="h-5 w-5" />
        <span>Home</span>
      </button>

      <button
        type="button"
        onClick={() => onNavigate('scan')}
        className={`flex min-h-[44px] flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors ${
          view === 'scan'
            ? 'text-[#0066E6] dark:text-[#38BDF8] font-semibold'
            : 'text-[#4A6484] dark:text-[#93B4D9]'
        }`}
      >
        <QrCode className="h-5 w-5" />
        <span>Scan QR</span>
      </button>

      <button
        type="button"
        onClick={() => onNavigate('dash')}
        className={`flex min-h-[44px] flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors ${
          view === 'dash'
            ? 'text-[#0066E6] dark:text-[#38BDF8] font-semibold'
            : 'text-[#4A6484] dark:text-[#93B4D9]'
        }`}
      >
        <LayoutDashboard className="h-5 w-5" />
        <span>{dashLabel}</span>
      </button>

      <button
        type="button"
        onClick={user ? () => onNavigate('dash') : onOpenAuth}
        className="flex min-h-[44px] flex-col items-center justify-center gap-1 text-[11px] font-medium text-[#4A6484] dark:text-[#93B4D9]"
      >
        <UserIcon className="h-5 w-5" />
        <span className="max-w-[68px] truncate">{user ? user.u : 'Sign in'}</span>
      </button>
    </nav>
  );
};
