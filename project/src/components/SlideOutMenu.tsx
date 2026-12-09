import { useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth, UserRole } from '../hooks/useAuth';
import { isExecutiveRole, roleLabel } from '../App';
import { ORG } from '../lib/org';
import {
  Home, BarChart3, FileText, Users, UserCog,
  Shield, Briefcase, X, LogOut, ChevronRight, Building2,
  Smartphone, Activity
} from 'lucide-react';

interface SlideOutMenuProps {
  isOpen: boolean;
  onClose: () => void;
}

export function SlideOutMenu({ isOpen, onClose }: SlideOutMenuProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const { role, signOut, profile } = useAuth();
  const isExec = isExecutiveRole(role);
  const hasOnTheGo = profile?.onTheGoTag === true || isExec || role === 'coordinator';

  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => { document.body.style.overflow = ''; };
  }, [isOpen]);

  function handleNavigate(path: string) {
    onClose();
    setTimeout(() => navigate(path), 250);
  }

  function handleSignOut() {
    onClose();
    setTimeout(() => signOut(), 250);
  }

  const menuItems = [
    { label: 'Home', path: '/home', icon: <Home className="w-5 h-5" />, roles: null as UserRole[] | null },
    isExec
      ? { label: 'Executive Dashboard', path: '/executive', icon: <Shield className="w-5 h-5" />, roles: null }
      : { label: 'Employee Dashboard', path: '/dashboard', icon: <BarChart3 className="w-5 h-5" />, roles: null },
    { label: 'Ambassador Submission', path: '/ambassador-report', icon: <FileText className="w-5 h-5" />, roles: ['ambassador', 'founder', 'admin', 'executive', 'coordinator', 'staff', 'finance'] as UserRole[] },
    isExec
      ? { label: 'Employee Management', path: '/employee-management', icon: <UserCog className="w-5 h-5" />, roles: null }
      : null,
    (role === 'founder' || role === 'admin')
      ? { label: 'Admin Dashboard', path: '/admin', icon: <Activity className="w-5 h-5" />, roles: null }
      : null,
    { label: 'KCSV Community Village', path: '/kcsv', icon: <Building2 className="w-5 h-5" />, roles: null },
    hasOnTheGo
      ? { label: 'On-the-Go App', path: '/on-the-go', icon: <Smartphone className="w-5 h-5" />, roles: null }
      : null,
  ].filter(Boolean).filter(item => {
    if (!item) return false;
    if (item.roles === null) return true;
    return role !== null && item.roles.includes(role);
  }) as { label: string; path: string; icon: React.ReactNode; roles: UserRole[] | null }[];

  const roleIcon = role === 'founder' ? <Shield className="w-3 h-3" />
    : role === 'executive' ? <Shield className="w-3 h-3" />
    : role === 'admin' ? <UserCog className="w-3 h-3" />
    : role === 'coordinator' ? <Briefcase className="w-3 h-3" />
    : <Users className="w-3 h-3" />;

  return (
    <>
      {/* Backdrop */}
      <div
        className={`fixed inset-0 z-50 bg-black/40 transition-opacity duration-300 ${
          isOpen ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
        onClick={onClose}
      />

      {/* Slide-out panel */}
      <aside
        className={`fixed top-0 left-0 z-50 h-full w-80 max-w-[85vw] bg-white shadow-2xl transition-transform duration-300 ease-in-out flex flex-col ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Header */}
        <div className="bg-primary text-white px-5 py-5 flex items-center justify-between">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-full bg-white/20 flex items-center justify-center flex-shrink-0">
              <Users className="w-5 h-5" />
            </div>
            <div className="flex flex-col leading-tight min-w-0">
              <span className="text-sm font-bold truncate">{ORG.name}</span>
              <span className="text-xs text-primary-100 truncate">{ORG.tagline}</span>
            </div>
          </div>
          <button
            onClick={onClose}
            className="flex-shrink-0 text-primary-100 hover:text-white transition-colors"
            aria-label="Close menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Role badge */}
        <div className="px-5 py-3 border-b border-gray-100">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-yellow-400 text-yellow-900 text-xs font-bold rounded-full tracking-wide">
            {roleIcon}
            {roleLabel(role)}
          </span>
        </div>

        {/* Menu items */}
        <nav className="flex-1 overflow-y-auto py-3">
          {menuItems.map((item) => {
            const isActive = location.pathname === item.path;
            return (
              <button
                key={item.path}
                onClick={() => handleNavigate(item.path)}
                className={`w-full flex items-center gap-3 px-5 py-3.5 text-left transition-colors ${
                  isActive
                    ? 'bg-yellow-50 text-primary font-semibold border-l-4 border-yellow-400'
                    : 'text-gray-700 hover:bg-gray-50 border-l-4 border-transparent'
                }`}
              >
                <span className={isActive ? 'text-primary' : 'text-gray-400'}>
                  {item.icon}
                </span>
                <span className="flex-1 text-sm">{item.label}</span>
                {isActive && <ChevronRight className="w-4 h-4 text-primary" />}
              </button>
            );
          })}
        </nav>

        {/* Sign out */}
        <div className="border-t border-gray-100 p-4">
          <button
            onClick={handleSignOut}
            className="w-full flex items-center gap-3 px-3 py-2.5 text-sm text-gray-600 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
          >
            <LogOut className="w-5 h-5" />
            Sign Out
          </button>
        </div>
      </aside>
    </>
  );
}
