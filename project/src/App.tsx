import { BrowserRouter, Routes, Route, Navigate, Link } from 'react-router-dom';
import { useState } from 'react';
import { AuthProvider, useAuth, UserRole } from './hooks/useAuth';
export type { UserRole };
import { LoginPage } from './pages/LoginPage';
import { LandingPage } from './pages/LandingPage';
import { HomePage } from './pages/HomePage';
import { DashboardPage } from './pages/DashboardPage';
import { ExecutiveDashboardPage } from './pages/ExecutiveDashboardPage';
import { PublicSubmissionPage } from './pages/PublicSubmissionPage';
import { AmbassadorSignupPage } from './pages/AmbassadorSignupPage';
import { ProgramDashboardPage } from './pages/ProgramDashboardPage';
import { EmployeeManagementPage } from './pages/StaffManagementPage';
import { KCSVLandingPage } from './pages/KCSVLandingPage';
import { OnTheGoPage } from './pages/OnTheGoPage';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { ORG } from './lib/org';
import { Users, Menu } from 'lucide-react';
import { SlideOutMenu } from './components/SlideOutMenu';

function LoadingScreen() {
  return (
    <div className="min-h-screen bg-background flex items-center justify-center">
      <div className="text-gray-500">Loading...</div>
    </div>
  );
}

// Roles that see the Executive Dashboard
const EXECUTIVE_ROLES: UserRole[] = ['founder', 'executive', 'admin', 'finance'];

// Roles that see the Staff Dashboard
const STAFF_ROLES: UserRole[] = ['staff', 'coordinator', 'ambassador'];

// Requires login; redirects executive-level roles to /executive
function StaffRoute({ children }: { children: React.ReactNode }) {
  const { user, role, loading } = useAuth();
  if (loading) return <LoadingScreen />;
  if (!user) return <Navigate to="/login" replace />;
  if (role && EXECUTIVE_ROLES.includes(role)) return <Navigate to="/executive" replace />;
  return <>{children}</>;
}

// Requires login; redirects staff-level roles to /dashboard
function ExecutiveRoute({ children }: { children: React.ReactNode }) {
  const { user, role, loading } = useAuth();
  if (loading) return <LoadingScreen />;
  if (!user) return <Navigate to="/login" replace />;
  if (role && STAFF_ROLES.includes(role)) return <Navigate to="/dashboard" replace />;
  return <>{children}</>;
}

// Requires login; accessible to any authenticated role
function AuthRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <LoadingScreen />;
  if (!user) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

// Requires login AND founder/admin role
function AdminRoute({ children }: { children: React.ReactNode }) {
  const { user, role, loading } = useAuth();
  if (loading) return <LoadingScreen />;
  if (!user) return <Navigate to="/login" replace />;
  if (role !== 'founder' && role !== 'admin') return <Navigate to="/home" replace />;
  return <>{children}</>;
}

// Requires login AND founder/admin/finance role
function EmployeeManagementRoute({ children }: { children: React.ReactNode }) {
  const { user, role, loading } = useAuth();
  if (loading) return <LoadingScreen />;
  if (!user) return <Navigate to="/login" replace />;
  if (role !== 'founder' && role !== 'admin' && role !== 'executive' && role !== 'finance') return <Navigate to="/home" replace />;
  return <>{children}</>;
}

export function roleLabel(role: UserRole | null): string {
  switch (role) {
    case 'founder': return 'FOUNDER';
    case 'executive': return 'EXECUTIVE';
    case 'admin': return 'ADMIN';
    case 'coordinator': return 'COORDINATOR';
    case 'ambassador': return 'AMBASSADOR';
    case 'finance': return 'FINANCE';
    default: return 'STAFF';
  }
}

export function isExecutiveRole(role: UserRole | null): boolean {
  return role !== null && EXECUTIVE_ROLES.includes(role);
}

function AppLayout({ children }: { children: React.ReactNode }) {
  const [menuOpen, setMenuOpen] = useState(false);
  return (
    <div className="min-h-screen bg-background">
      <SlideOutMenu isOpen={menuOpen} onClose={() => setMenuOpen(false)} />
      <nav className="bg-primary text-white shadow-lg">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <div className="flex items-center gap-3">
              <button
                onClick={() => setMenuOpen(true)}
                className="flex items-center justify-center w-9 h-9 rounded-lg text-primary-100 hover:text-white hover:bg-white/10 transition-colors"
                aria-label="Open navigation menu"
              >
                <Menu className="w-5 h-5" />
              </button>
              <Link to="/home" className="flex items-center gap-3 hover:opacity-90 transition-opacity">
                <div className="w-9 h-9 rounded-full bg-white/20 flex items-center justify-center">
                  <Users className="w-5 h-5" />
                </div>
                <div className="flex flex-col leading-tight">
                  <span className="text-lg font-bold">{ORG.name}</span>
                  <span className="text-xs sm:text-sm text-primary-100">{ORG.tagline}</span>
                </div>
              </Link>
            </div>
          </div>
        </div>
      </nav>
      {children}
    </div>
  );
}

function AppRoutes() {
  return (
    <Routes>
      {/* Public product landing page */}
      <Route path="/" element={<LandingPage />} />

      {/* Ambassador signup via invite link — public (token-validated) */}
      <Route
        path="/ambassador-signup"
        element={<AmbassadorSignupPage />}
      />

      {/* Ambassador monthly report form — requires login */}
      <Route
        path="/ambassador-report"
        element={
          <AuthRoute>
            <AppLayout>
              <PublicSubmissionPage />
            </AppLayout>
          </AuthRoute>
        }
      />

      <Route path="/login" element={<LoginPage />} />

      {/* Authenticated KEP org home — shown after login */}
      <Route
        path="/home"
        element={
          <AuthRoute>
            <HomePage />
          </AuthRoute>
        }
      />

      {/* Staff operational dashboard (staff + coordinator) */}
      <Route
        path="/dashboard"
        element={
          <StaffRoute>
            <DashboardPage />
          </StaffRoute>
        }
      />

      {/* Executive dashboard (founder + admin) */}
      <Route
        path="/executive"
        element={
          <ExecutiveRoute>
            <ExecutiveDashboardPage />
          </ExecutiveRoute>
        }
      />

      {/* Employee Management Center (founder + admin + executive + finance) */}
      <Route
        path="/employee-management"
        element={
          <EmployeeManagementRoute>
            <EmployeeManagementPage />
          </EmployeeManagementRoute>
        }
      />

      {/* KCSV landing page — location cards and setup workflows */}
      <Route
        path="/kcsv"
        element={
          <AuthRoute>
            <KCSVLandingPage />
          </AuthRoute>
        }
      />

      {/* Per-program dashboards — accessible to any authenticated user */}
      <Route
        path="/program/:slug"
        element={
          <AuthRoute>
            <ProgramDashboardPage />
          </AuthRoute>
        }
      />

      {/* KCSV On-the-Go mobile app — gated by on_the_go_tag */}
      <Route
        path="/on-the-go"
        element={
          <AuthRoute>
            <OnTheGoPage />
          </AuthRoute>
        }
      />

      {/* Admin Dashboard — action logs and system diagnostics (founder + admin) */}
      <Route
        path="/admin"
        element={
          <AdminRoute>
            <AdminDashboardPage />
          </AdminRoute>
        }
      />

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
