import { useAuth, UserRole } from '../hooks/useAuth';
import { roleLabel } from '../App';
import { Shield, UserCog, Briefcase } from 'lucide-react';

function greeting(): string {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

function roleIcon(role: UserRole | null, className = 'w-5 h-5') {
  if (role === 'founder') return <Shield className={`${className} text-amber-400`} />;
  if (role === 'admin') return <UserCog className={`${className} text-amber-400`} />;
  return <Briefcase className={`${className} text-amber-400`} />;
}

interface WelcomeBannerProps {
  firstName?: string;
}

export function WelcomeBanner({ firstName }: WelcomeBannerProps) {
  const { role, profile } = useAuth();
  const displayName = profile?.fullName || firstName || 'there';

  return (
    <div className="bg-gradient-to-r from-slate-800 to-slate-700 rounded-2xl px-6 py-5 flex items-center gap-4">
      <div className="w-10 h-10 rounded-xl bg-amber-400/20 border border-amber-400/30 flex items-center justify-center flex-shrink-0">
        {roleIcon(role)}
      </div>
      <div>
        <p className="text-slate-400 text-xs font-semibold uppercase tracking-wider">{greeting()}, {displayName}</p>
        <p className="text-white font-bold text-lg leading-tight">{displayName}</p>
      </div>
      <span className="ml-2 px-2.5 py-1 bg-yellow-400 text-yellow-900 text-xs font-bold rounded-full tracking-wide flex items-center gap-1">
        {roleIcon(role, 'w-3 h-3')}
        {roleLabel(role)}
      </span>
    </div>
  );
}
