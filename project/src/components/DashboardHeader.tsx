import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth, UserRole } from '../hooks/useAuth';
import { ORG } from '../lib/org';
import { Menu, Users, LogOut } from 'lucide-react';
import { ReactNode } from 'react';
import { SlideOutMenu } from './SlideOutMenu';

function dashboardName(role: UserRole | null): string {
  switch (role) {
    case 'founder':
      return 'Founder Dashboard';
    case 'admin':
      return 'Admin Dashboard';
    case 'coordinator':
      return 'Coordinator Dashboard';
    default:
      return 'Staff Dashboard';
  }
}

interface DashboardHeaderProps {
  actions?: ReactNode;
}

export function DashboardHeader({ actions }: DashboardHeaderProps) {
  const { user, role, signOut } = useAuth();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <>
      <SlideOutMenu isOpen={menuOpen} onClose={() => setMenuOpen(false)} />
      <header className="bg-gradient-to-r from-slate-800 to-slate-900 text-white shadow-lg">
        <div className="max-w-7xl mx-auto px-4 py-4">
          <div className="flex items-center justify-between">
            {/* Left: hamburger menu, org name, dashboard name */}
            <div className="flex items-center gap-3">
              <button
                onClick={() => setMenuOpen(true)}
                className="flex items-center justify-center w-9 h-9 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors"
                aria-label="Open navigation menu"
              >
                <Menu className="w-5 h-5" />
              </button>
              <div className="w-10 h-10 rounded-xl bg-white/10 border border-white/20 flex items-center justify-center">
                <Users className="w-5 h-5 text-white/70" />
              </div>
              <div className="flex flex-col leading-tight">
                <span className="text-lg font-bold">{ORG.name}</span>
                <span className="text-xs text-slate-400">{dashboardName(role)}</span>
              </div>
            </div>

            {/* Right: email, sign out, then action buttons beneath */}
            <div className="flex flex-col items-end gap-1">
              <div className="flex items-center gap-4">
                <div className="text-sm text-slate-400 hidden sm:block">{user?.email}</div>
                <button
                  onClick={() => signOut().catch(() => navigate('/'))}
                  className="flex items-center gap-1.5 text-sm text-slate-300 hover:text-white transition-colors"
                >
                  <LogOut className="w-4 h-4" />
                  Sign Out
                </button>
              </div>
              {actions && (
                <div className="flex items-center gap-4">{actions}</div>
              )}
            </div>
          </div>
        </div>
      </header>
    </>
  );
}

export { dashboardName };
