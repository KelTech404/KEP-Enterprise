import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { PROGRAMS, ORG } from '../lib/org';
import { isExecutiveRole, roleLabel } from '../App';
import {
  Users, LogOut, BarChart3, FileText, ArrowRight,
  Shield, Briefcase, UserPlus, Heart, ChevronRight,
  Building2, UserCog, Download, CalendarPlus, ClipboardList,
  FolderPlus, Plus, Menu
} from 'lucide-react';
import { SetupModal, SetupType } from './KCSVLandingPage';
import { SlideOutMenu } from '../components/SlideOutMenu';

export function HomePage() {
  const { user, role, signOut } = useAuth();
  const navigate = useNavigate();
  const [showSetupModal, setShowSetupModal] = useState<SetupType | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeCard, setActiveCard] = useState<string | null>(null);

  const isExec = isExecutiveRole(role);
  const displayEmail = user?.email ?? '';
  const activeCount = PROGRAMS.filter(p => p.status === 'active').length;

  function programDestination(slug: string): string {
    if (slug === 'aip') return isExec ? '/executive' : '/dashboard';
    if (slug === 'kcsv') return '/kcsv';
    return `/program/${slug}`;
  }

  const roleIcon = role === 'founder' ? <Shield className="w-3 h-3" />
    : role === 'admin' ? <UserCog className="w-3 h-3" />
    : role === 'coordinator' ? <Briefcase className="w-3 h-3" />
    : <Users className="w-3 h-3" />;

  return (
    <div className="min-h-screen bg-[#F7F4EE]">
      <SlideOutMenu isOpen={menuOpen} onClose={() => setMenuOpen(false)} />
      {/* ── Nav ── */}
      <header className="bg-primary text-white shadow-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <button
                onClick={() => setMenuOpen(true)}
                className="flex items-center justify-center w-9 h-9 rounded-lg text-primary-100 hover:text-white hover:bg-white/10 transition-colors flex-shrink-0"
                aria-label="Open navigation menu"
              >
                <Menu className="w-5 h-5" />
              </button>
              <div className="w-9 h-9 rounded-full bg-white/20 flex items-center justify-center flex-shrink-0">
                <Users className="w-5 h-5" />
              </div>
              <div className="flex flex-col leading-tight min-w-0">
                <span className="text-lg font-bold truncate">{ORG.name}</span>
                <span className="text-xs text-primary-100 truncate">{ORG.tagline}</span>
              </div>
              <span className="hidden sm:flex ml-1 px-2.5 py-1 bg-yellow-400 text-yellow-900 text-xs font-bold rounded-full tracking-wide items-center gap-1">
                {roleIcon}
                {roleLabel(role)}
              </span>
            </div>

            <div className="flex items-center gap-4 flex-shrink-0">
              <span className="hidden md:block text-sm text-primary-200 truncate max-w-[200px]">
                {displayEmail}
              </span>
              <button
                onClick={signOut}
                className="flex items-center gap-1.5 text-sm text-primary-100 hover:text-white transition-colors"
              >
                <LogOut className="w-4 h-4" />
                <span className="hidden sm:inline">Sign Out</span>
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* ── Hero ── */}
      <section className="bg-primary text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 md:py-24">
          <div className="text-center">
            <div className="inline-flex items-center gap-2 bg-accent/20 border border-accent/40 text-accent-200 text-xs font-semibold px-3 py-1.5 rounded-full mb-8 tracking-wide uppercase">
              <Building2 className="w-3.5 h-3.5" />
              Non-Profit Management Center
            </div>

            <h1 className="text-4xl md:text-5xl lg:text-6xl font-extrabold leading-tight mb-8 text-white">
              Empowering Communities,<br />
              One Connection at a Time
            </h1>

            <div className="flex flex-wrap justify-center gap-3">
              <Link
                to={isExec ? '/executive' : '/dashboard'}
                className="inline-flex items-center gap-2 bg-accent hover:bg-accent-600 text-white font-bold px-6 py-3 rounded-xl shadow-lg hover:shadow-xl transition-all"
              >
                {isExec ? <Shield className="w-4 h-4" /> : <BarChart3 className="w-4 h-4" />}
                {isExec ? 'Executive Dashboard' : 'Staff Dashboard'}
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>
        </div>

        <div className="h-8 bg-gradient-to-b from-primary to-[#F7F4EE]" />
      </section>

      {/* ── Action Center (role-specific) ── */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-1 h-6 bg-accent rounded-full" />
          <h2 className="text-xl font-bold text-foreground">
            {isExec ? 'Founder Action Center' : 'Quick Actions'}
          </h2>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {/* Dashboard link — all roles */}
          <ActionCard
            to={isExec ? '/executive' : '/dashboard'}
            icon={<BarChart3 className="w-5 h-5" />}
            title={isExec ? 'Impact Overview' : 'Staff Dashboard'}
            description={isExec
              ? 'Org-wide KPIs, ambassador activity, and monthly trends across all programs.'
              : 'View submissions, manage ambassadors, and track program activity.'}
            color="primary"
            cta={isExec ? 'View dashboard' : 'Open dashboard'}
            activeCard={activeCard}
            setActiveCard={setActiveCard}
            cardId="dashboard"
          />

          {/* Ambassador Submission — ambassador role only */}
          {role === 'ambassador' && (
            <ActionCard
              to="/ambassador-report"
              icon={<FileText className="w-5 h-5" />}
              title="Ambassador Submission"
              description="Submit your monthly report on activities and impact."
              color="accent"
              cta="Open form"
              activeCard={activeCard}
              setActiveCard={setActiveCard}
              cardId="ambassador"
            />
          )}

          {/* Board Report Export — founder/admin only, moved to top row */}
          {isExec && (
            <button
              onClick={() => setActiveCard('board-report')}
              className={`group text-left bg-white rounded-2xl border-2 p-5 transition-all hover:shadow-lg hover:-translate-y-0.5 ${
                activeCard === 'board-report'
                  ? 'border-yellow-400 bg-yellow-50 ring-2 ring-yellow-400/30'
                  : 'border-gray-200 hover:border-gray-300'
              }`}
            >
              <div className="w-11 h-11 rounded-xl bg-secondary/10 text-secondary flex items-center justify-center mb-4">
                <Download className="w-5 h-5" />
              </div>
              <h3 className="font-bold text-foreground mb-1">Board Report Export</h3>
              <p className="text-sm text-gray-500 leading-relaxed">Download last month's complete data as a CSV for board presentations.</p>
              <div className="flex items-center gap-1 text-sm font-semibold text-gray-400 mt-3">
                Coming soon <ChevronRight className="w-4 h-4" />
              </div>
            </button>
          )}

          {/* Employee Management — founder/admin only */}
          {isExec && (
            <ActionCard
              to="/employee-management"
              icon={<UserCog className="w-5 h-5" />}
              title="Employee Management"
              description="Manage employee accounts, roles, and program access. Activate, deactivate, or invite team members."
              color="success"
              cta="Manage employees"
              activeCard={activeCard}
              setActiveCard={setActiveCard}
              cardId="employee-mgmt"
            />
          )}

          {/* New Program — founder/admin only, moved down next to New Project */}
          {isExec && (
            <button
              onClick={() => { setShowSetupModal('program'); setActiveCard('new-program'); }}
              className={`group text-left bg-white rounded-2xl border-2 p-5 transition-all hover:shadow-lg hover:-translate-y-0.5 ${
                activeCard === 'new-program'
                  ? 'border-yellow-400 bg-yellow-50 ring-2 ring-yellow-400/30'
                  : 'border-primary/20 hover:border-primary/40'
              }`}
            >
              <div className="w-11 h-11 rounded-xl bg-primary/10 text-primary flex items-center justify-center mb-4">
                <FolderPlus className="w-5 h-5" />
              </div>
              <h3 className="font-bold text-foreground mb-1">New Program</h3>
              <p className="text-sm text-gray-500 leading-relaxed">Set up an entirely new program for KEP Enterprise to operate and track.</p>
              <div className="flex items-center gap-1 text-sm font-semibold text-primary mt-3">
                Add program <ChevronRight className="w-4 h-4" />
              </div>
            </button>
          )}

          {/* New Project — founder/admin only */}
          {isExec && (
            <button
              onClick={() => { setShowSetupModal('project'); setActiveCard('new-project'); }}
              className={`group text-left bg-white rounded-2xl border-2 p-5 transition-all hover:shadow-lg hover:-translate-y-0.5 ${
                activeCard === 'new-project'
                  ? 'border-yellow-400 bg-yellow-50 ring-2 ring-yellow-400/30'
                  : 'border-accent/20 hover:border-accent/40'
              }`}
            >
              <div className="w-11 h-11 rounded-xl bg-accent/10 text-accent flex items-center justify-center mb-4">
                <Plus className="w-5 h-5" />
              </div>
              <h3 className="font-bold text-foreground mb-1">New Project</h3>
              <p className="text-sm text-gray-500 leading-relaxed">Add a new project under any existing program for tracking and reporting.</p>
              <div className="flex items-center gap-1 text-sm font-semibold text-accent mt-3">
                Add project <ChevronRight className="w-4 h-4" />
              </div>
            </button>
          )}

          {/* Add New Ambassador — all roles (AIP action) */}
          {!isExec && (
            <button
              onClick={() => { setActiveCard('register-amb'); navigate('/dashboard', { state: { openNewAmbassador: true } }); }}
              className={`group text-left bg-white rounded-2xl border-2 p-5 transition-all hover:shadow-lg hover:-translate-y-0.5 ${
                activeCard === 'register-amb'
                  ? 'border-yellow-400 bg-yellow-50 ring-2 ring-yellow-400/30'
                  : 'border-accent/20 hover:border-accent/40'
              }`}
            >
              <div className="w-11 h-11 rounded-xl bg-accent/10 text-accent flex items-center justify-center mb-4">
                <UserPlus className="w-5 h-5" />
              </div>
              <h3 className="font-bold text-foreground mb-1">Register Ambassador</h3>
              <p className="text-sm text-gray-500 leading-relaxed">Add a new ambassador to the roster with their church and contact details.</p>
              <div className="flex items-center gap-1 text-sm font-semibold text-accent mt-3">
                Get started <ChevronRight className="w-4 h-4" />
              </div>
            </button>
          )}

          {/* Report Activity/Event — coordinator/staff */}
          {!isExec && (
            <button
              onClick={() => { setActiveCard('report-activity'); navigate('/dashboard', { state: { openActivityReport: true } }); }}
              className={`group text-left bg-white rounded-2xl border-2 p-5 transition-all hover:shadow-lg hover:-translate-y-0.5 ${
                activeCard === 'report-activity'
                  ? 'border-yellow-400 bg-yellow-50 ring-2 ring-yellow-400/30'
                  : 'border-primary/20 hover:border-primary/40'
              }`}
            >
              <div className="w-11 h-11 rounded-xl bg-primary/10 text-primary flex items-center justify-center mb-4">
                <CalendarPlus className="w-5 h-5" />
              </div>
              <h3 className="font-bold text-foreground mb-1">Report Activity / Event</h3>
              <p className="text-sm text-gray-500 leading-relaxed">Submit a new activity or event report for your assigned program.</p>
              <div className="flex items-center gap-1 text-sm font-semibold text-primary mt-3">
                Open form <ChevronRight className="w-4 h-4" />
              </div>
            </button>
          )}

          {/* AIP Member Request — coordinator/staff with AIP access */}
          {!isExec && (
            <button
              onClick={() => { setActiveCard('member-req'); navigate('/dashboard', { state: { openMemberRequest: true } }); }}
              className={`group text-left bg-white rounded-2xl border-2 p-5 transition-all hover:shadow-lg hover:-translate-y-0.5 ${
                activeCard === 'member-req'
                  ? 'border-yellow-400 bg-yellow-50 ring-2 ring-yellow-400/30'
                  : 'border-secondary/20 hover:border-secondary/40'
              }`}
            >
              <div className="w-11 h-11 rounded-xl bg-secondary/10 text-secondary flex items-center justify-center mb-4">
                <ClipboardList className="w-5 h-5" />
              </div>
              <h3 className="font-bold text-foreground mb-1">AIP Member Request</h3>
              <p className="text-sm text-gray-500 leading-relaxed">Submit a request on behalf of an AIP member (equipment, escort, forms, etc.).</p>
              <div className="flex items-center gap-1 text-sm font-semibold text-secondary mt-3">
                Open form <ChevronRight className="w-4 h-4" />
              </div>
            </button>
          )}
        </div>
      </section>

      {/* ── Programs ── */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-16">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <div className="w-1 h-6 bg-accent rounded-full" />
            <h2 className="text-xl font-bold text-foreground">Our Programs</h2>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center gap-2 bg-accent/10 border border-accent/25 rounded-lg px-3 py-1.5">
              <span className="text-lg font-extrabold text-accent leading-none">{activeCount}</span>
              <span className="text-xs font-medium text-accent-700 leading-tight">
                Active<br />Program{activeCount !== 1 ? 's' : ''}
              </span>
            </div>
            <div className="flex items-center gap-2 bg-primary/8 border border-primary/20 rounded-lg px-3 py-1.5">
              <span className="text-lg font-extrabold text-primary leading-none">{PROGRAMS.length}</span>
              <span className="text-xs font-medium text-primary-700 leading-tight">
                Total<br />Programs
              </span>
            </div>
          </div>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5 items-stretch">
          {PROGRAMS.map(prog => {
            const dest = programDestination(prog.slug);
            const isActive = prog.status === 'active';
            const cardId = `prog-${prog.slug}`;

            return (
              <button
                key={prog.slug}
                onClick={() => { setActiveCard(cardId); navigate(dest); }}
                className={`group text-left bg-white rounded-2xl border-2 transition-all hover:shadow-lg hover:-translate-y-0.5 overflow-hidden flex flex-col ${
                  activeCard === cardId
                    ? 'border-yellow-400 bg-yellow-50 ring-2 ring-yellow-400/30'
                    : isActive
                      ? 'border-primary/20 hover:border-primary/40'
                      : 'border-gray-200 hover:border-gray-300'
                }`}
              >
                <div className={`h-1.5 w-full flex-shrink-0 ${isActive ? 'bg-accent' : 'bg-gray-200'}`} />

                <div className="p-5 flex flex-col flex-1">
                  <div className="flex items-start justify-between mb-4">
                    <div className={`w-11 h-11 rounded-xl flex items-center justify-center ${
                      isActive ? 'bg-primary/10 text-primary' : 'bg-gray-100 text-gray-400'
                    }`}>
                      <Heart className="w-5 h-5" />
                    </div>
                    {isActive ? (
                      <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-green-50 text-green-700 flex items-center gap-1">
                        <span className="w-2 h-2 rounded-full bg-green-500" />
                        Active
                      </span>
                    ) : (
                      <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-gray-100 text-gray-500">
                        Phase 2
                      </span>
                    )}
                  </div>

                  <h3 className="font-bold text-foreground mb-1.5">{prog.name}</h3>
                  <p className="text-sm text-gray-500 leading-relaxed mb-4 flex-1">{prog.description}</p>

                  <div className={`flex items-center gap-1 text-sm font-semibold transition-colors ${
                    isActive
                      ? 'text-primary group-hover:text-accent'
                      : 'text-gray-400'
                  }`}>
                    {isActive ? 'Open dashboard' : 'Coming soon'}
                    <ChevronRight className="w-4 h-4" />
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Quick-action footer strip */}
        <div className="mt-10 bg-white rounded-2xl border border-gray-100 px-6 py-5 flex flex-wrap items-center justify-between gap-4">
          <p className="text-sm text-gray-600 font-medium">Quick links</p>
          <div className="flex flex-wrap gap-3">
            <Link
              to={isExec ? '/executive' : '/dashboard'}
              className="inline-flex items-center gap-2 text-sm font-medium text-primary border border-primary/20 bg-primary/5 hover:bg-primary/10 px-4 py-2 rounded-lg transition-colors"
            >
              <BarChart3 className="w-4 h-4" />
              {isExec ? 'Executive Dashboard' : 'Staff Dashboard'}
            </Link>
            {isExec && (
              <Link
                to="/employee-management"
                className="inline-flex items-center gap-2 text-sm font-medium text-success border border-success/20 bg-success/5 hover:bg-success/10 px-4 py-2 rounded-lg transition-colors"
              >
                <UserCog className="w-4 h-4" />
                Employee Management
              </Link>
            )}
            {role === 'ambassador' && (
              <Link
                to="/ambassador-report"
                className="inline-flex items-center gap-2 text-sm font-medium text-primary border border-primary/20 bg-white hover:bg-gray-50 px-4 py-2 rounded-lg transition-colors"
              >
                <FileText className="w-4 h-4" />
                Ambassador Submission
              </Link>
            )}
            {!isExec && (
              <Link
                to="/dashboard"
                className="inline-flex items-center gap-2 text-sm font-medium text-accent-700 border border-accent/20 bg-accent/5 hover:bg-accent/10 px-4 py-2 rounded-lg transition-colors"
              >
                <UserPlus className="w-4 h-4" />
                Register Ambassador
              </Link>
            )}
          </div>
        </div>
      </section>
      {showSetupModal && (
        <SetupModal
          type={showSetupModal}
          onClose={() => setShowSetupModal(null)}
          onSuccess={() => setShowSetupModal(null)}
        />
      )}
    </div>
  );
}

// ── Action Card component ──

interface ActionCardProps {
  to: string;
  icon: React.ReactNode;
  title: string;
  description: string;
  color: 'primary' | 'accent' | 'success';
  cta: string;
  activeCard: string | null;
  setActiveCard: (id: string | null) => void;
  cardId: string;
}

function ActionCard({ to, icon, title, description, color, cta, activeCard, setActiveCard, cardId }: ActionCardProps) {
  const colorClasses = {
    primary: 'bg-primary/10 text-primary',
    accent: 'bg-accent/10 text-accent',
    success: 'bg-success/10 text-success',
  };
  return (
    <Link
      to={to}
      onClick={() => setActiveCard(cardId)}
      className={`group bg-white rounded-2xl border-2 p-5 transition-all hover:shadow-lg hover:-translate-y-0.5 ${
        activeCard === cardId
          ? 'border-yellow-400 bg-yellow-50 ring-2 ring-yellow-400/30'
          : 'border-primary/20 hover:border-primary/40'
      }`}
    >
      <div className={`w-11 h-11 rounded-xl flex items-center justify-center mb-4 ${colorClasses[color]}`}>
        {icon}
      </div>
      <h3 className="font-bold text-foreground mb-1">{title}</h3>
      <p className="text-sm text-gray-500 leading-relaxed">{description}</p>
      <div className="flex items-center gap-1 text-sm font-semibold text-primary mt-3 group-hover:text-accent transition-colors">
        {cta} <ChevronRight className="w-4 h-4" />
      </div>
    </Link>
  );
}
