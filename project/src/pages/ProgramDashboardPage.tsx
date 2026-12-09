import { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { supabase, AIPReportWithAmbassador } from '../lib/supabase';
import { PROGRAMS } from '../lib/org';
import { isExecutiveRole } from '../App';
import { DashboardHeader } from '../components/DashboardHeader';
import {
  Bell, Users, Calendar, Heart, BarChart3,
  MapPin, Phone, AlertTriangle, RefreshCw
} from 'lucide-react';
import { safeErrorMessage } from '../lib/errorMessage';

interface DashboardStats {
  submissionsToday: number;
  totalSeniorsServed: number;
  totalFirstTimeSeniors: number;
  totalBenefitsAssistance: number;
  totalConnectedToVillages: number;
  totalReferredForFollowup: number;
  pendingFollowupCount: number;
}

export function ProgramDashboardPage() {
  const { slug } = useParams<{ slug: string }>();
  const { role } = useAuth();

  const program = PROGRAMS.find(p => p.slug === slug);
  const isExec = isExecutiveRole(role);
  const backPath = isExec ? '/executive' : '/dashboard';

  if (!program) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center">
          <p className="text-gray-500 mb-4">Program not found.</p>
          <Link to={backPath} className="text-primary hover:underline">Go back</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <DashboardHeader />
      <div className="max-w-7xl mx-auto px-4 py-8">
        {program.status === 'active' && program.slug === 'aip' ? (
          <AIPProgramView />
        ) : (
          <ProgramPlaceholder program={program} />
        )}
      </div>
    </div>
  );
}

// --- AIP Program View ---

function AIPProgramView() {
  const [reports, setReports] = useState<AIPReportWithAmbassador[]>([]);
  const [stats, setStats] = useState<DashboardStats>({
    submissionsToday: 0,
    totalSeniorsServed: 0,
    totalFirstTimeSeniors: 0,
    totalBenefitsAssistance: 0,
    totalConnectedToVillages: 0,
    totalReferredForFollowup: 0,
    pendingFollowupCount: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => { loadData(); }, []);

  async function loadData() {
    setLoading(true);
    setError(null);
    try {
      const { data, error: fetchError } = await supabase
        .from('aip_monthly_reports')
        .select('*, ambassador_contacts!ambassador_id (*)')
        .order('created_at', { ascending: false });

      if (fetchError) throw fetchError;

      const typed = (data || []) as AIPReportWithAmbassador[];
      setReports(typed);

      const today = new Date();
      today.setHours(0, 0, 0, 0);

      setStats({
        submissionsToday: typed.filter(r => new Date(r.created_at) >= today).length,
        totalSeniorsServed: typed.reduce((s, r) => s + r.seniors_served, 0),
        totalFirstTimeSeniors: typed.reduce((s, r) => s + r.seniors_served_first_time, 0),
        totalBenefitsAssistance: typed.reduce((s, r) => s + r.benefits_enrollment_assisted, 0),
        totalConnectedToVillages: typed.reduce((s, r) => s + (r.connected_to_village ? r.village_count || 0 : 0), 0),
        totalReferredForFollowup: typed.reduce((s, r) => s + r.seniors_referred_followup, 0),
        pendingFollowupCount: typed.filter(r => r.unfulfilled_requests || r.requested_director_call).length,
      });
    } catch (err) {
      setError(safeErrorMessage(err, 'Failed to load data'));
    } finally {
      setLoading(false);
    }
  }

  const pendingFollowups = reports.filter(r => r.unfulfilled_requests || r.requested_director_call);

  if (loading) return <div className="text-center py-20 text-gray-500">Loading AIP data...</div>;

  return (
    <div className="space-y-6">
      {error && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-red-700">{error}</div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        <StatCard icon={<Calendar className="w-5 h-5" />} label="Today's Submissions" value={stats.submissionsToday} color="primary" />
        <StatCard icon={<Users className="w-5 h-5" />} label="Total Seniors Served" value={stats.totalSeniorsServed} color="secondary" />
        <StatCard icon={<Heart className="w-5 h-5" />} label="First-Time Seniors" value={stats.totalFirstTimeSeniors} color="accent" />
        <StatCard icon={<BarChart3 className="w-5 h-5" />} label="Benefits Assistance" value={stats.totalBenefitsAssistance} color="primary" />
        <StatCard icon={<MapPin className="w-5 h-5" />} label="Connected to Villages" value={stats.totalConnectedToVillages} color="secondary" />
        <StatCard icon={<Phone className="w-5 h-5" />} label="Referred for Follow-up" value={stats.totalReferredForFollowup} color="accent" />
      </div>

      {/* Follow-up panel */}
      {pendingFollowups.length > 0 && (
        <div className="card border-l-4 border-l-accent">
          <div className="flex items-center gap-2 mb-4">
            <AlertTriangle className="w-5 h-5 text-accent" />
            <h2 className="text-lg font-semibold">Follow-Up Requests</h2>
            <span className="ml-auto text-xs font-semibold text-accent bg-accent/10 px-2 py-0.5 rounded-full">
              {pendingFollowups.length} pending
            </span>
          </div>
          <div className="space-y-3">
            {pendingFollowups.map(report => (
              <div key={report.id} className="flex items-start justify-between p-4 bg-accent/5 rounded-lg border border-accent/20">
                <div>
                  <p className="font-medium">{report.ambassador_contacts?.ambassador_name ?? 'Unknown'}</p>
                  <p className="text-sm text-gray-600">{report.ambassador_contacts?.church ?? '—'}</p>
                  <div className="mt-2 text-sm space-y-1">
                    {report.unfulfilled_requests && (
                      <p className="text-accent-700">
                        <strong>Unfulfilled:</strong> {report.unfulfilled_explanation}
                      </p>
                    )}
                    {report.requested_director_call && (
                      <p className="text-secondary-700">Requested a support call with the Program Director</p>
                    )}
                  </div>
                </div>
                <span className="text-xs text-gray-500">{new Date(report.created_at).toLocaleDateString()}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Recent Submissions */}
      <div className="card">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold">Recent Submissions</h2>
          <button onClick={loadData} className="text-sm text-primary hover:underline flex items-center gap-1">
            <RefreshCw className="w-4 h-4" />
            Refresh
          </button>
        </div>
        {reports.length === 0 ? (
          <p className="text-gray-500 text-center py-8">No submissions yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-gray-200">
                  <th className="text-left py-3 px-4 font-medium text-gray-600">Ambassador</th>
                  <th className="text-left py-3 px-4 font-medium text-gray-600">Church</th>
                  <th className="text-left py-3 px-4 font-medium text-gray-600">Month</th>
                  <th className="text-right py-3 px-4 font-medium text-gray-600">Seniors</th>
                  <th className="text-right py-3 px-4 font-medium text-gray-600">First-Time</th>
                  <th className="text-left py-3 px-4 font-medium text-gray-600">Submitted</th>
                </tr>
              </thead>
              <tbody>
                {reports.slice(0, 20).map(report => (
                  <tr key={report.id} className="border-b border-gray-100 hover:bg-gray-50">
                    <td className="py-3 px-4">{report.ambassador_contacts?.ambassador_name ?? 'Unknown'}</td>
                    <td className="py-3 px-4">{report.ambassador_contacts?.church ?? '—'}</td>
                    <td className="py-3 px-4">
                      {new Date(report.reporting_month).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
                    </td>
                    <td className="py-3 px-4 text-right">{report.seniors_served}</td>
                    <td className="py-3 px-4 text-right">{report.seniors_served_first_time}</td>
                    <td className="py-3 px-4 text-sm text-gray-600">
                      {new Date(report.created_at).toLocaleDateString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

// --- Placeholder ---

function ProgramPlaceholder({ program }: { program: typeof PROGRAMS[number] }) {
  return (
    <div className="card text-center py-20 max-w-lg mx-auto">
      <div className="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-4">
        <Bell className="w-8 h-8 text-gray-400" />
      </div>
      <h2 className="text-2xl font-semibold text-gray-700 mb-2">{program.name}</h2>
      <p className="text-gray-500 mb-1">Phase 2 — dashboard coming soon.</p>
      <p className="text-sm text-gray-400">{program.description}</p>
    </div>
  );
}

// --- Shared sub-components ---

interface StatCardProps {
  icon: React.ReactNode;
  label: string;
  value: number;
  color: 'primary' | 'secondary' | 'accent';
}

function StatCard({ icon, label, value, color }: StatCardProps) {
  const colorClasses = {
    primary: 'text-primary bg-primary/10',
    secondary: 'text-secondary bg-secondary/10',
    accent: 'text-accent bg-accent/10',
  };
  return (
    <div className="stat-card">
      <div className={`w-10 h-10 rounded-lg flex items-center justify-center mb-3 ${colorClasses[color]}`}>
        {icon}
      </div>
      <p className="text-2xl font-bold text-foreground">{value.toLocaleString()}</p>
      <p className="text-sm text-gray-600 mt-1">{label}</p>
    </div>
  );
}

