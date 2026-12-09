import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { supabase, AIPReportWithAmbassador, AmbassadorContact } from '../lib/supabase';
import { PROGRAMS } from '../lib/org';
import { DashboardHeader } from '../components/DashboardHeader';
import { WelcomeBanner } from '../components/WelcomeBanner';
import {
  Users, AlertTriangle, Phone,
  Heart, CheckCircle, Clock, RefreshCw, Activity, Star,
  FileText, Bell, Download, ArrowRight, UserCog
} from 'lucide-react';
import { safeErrorMessage } from '../lib/errorMessage';

interface ExecutiveStats {
  totalSeniorsServed: number;
  totalFirstTimeSeniors: number;
  totalBenefitsAssistance: number;
  totalAmbassadors: number;
  activeAmbassadorsThisMonth: number;
  reportsThisMonth: number;
  pendingFollowups: number;
  directorCallRequests: number;
  totalReports: number;
}

interface AmbassadorActivity {
  ambassador: AmbassadorContact;
  totalReports: number;
  lastSubmission: string | null;
  totalSeniorsServed: number;
  hasSubmittedThisMonth: boolean;
}

interface MonthlyTrend {
  month: string;
  reportCount: number;
  seniorsServed: number;
  firstTimeSeniors: number;
}

export function ExecutiveDashboardPage() {
  const { profile } = useAuth();
  const [reports, setReports] = useState<AIPReportWithAmbassador[]>([]);
  const [, setAmbassadors] = useState<AmbassadorContact[]>([]);
  const [stats, setStats] = useState<ExecutiveStats>({
    totalSeniorsServed: 0,
    totalFirstTimeSeniors: 0,
    totalBenefitsAssistance: 0,
    totalAmbassadors: 0,
    activeAmbassadorsThisMonth: 0,
    reportsThisMonth: 0,
    pendingFollowups: 0,
    directorCallRequests: 0,
    totalReports: 0,
  });
  const [ambassadorActivity, setAmbassadorActivity] = useState<AmbassadorActivity[]>([]);
  const [monthlyTrends, setMonthlyTrends] = useState<MonthlyTrend[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadData();
  }, []);

  async function loadData() {
    setLoading(true);
    setError(null);
    try {
      const [{ data: reportsData, error: reportsError }, { data: ambassadorsData, error: ambassadorsError }] =
        await Promise.all([
          supabase
            .from('aip_monthly_reports')
            .select('*, ambassador_contacts!ambassador_id (*)')
            .order('created_at', { ascending: false }),
          supabase
            .from('ambassador_contacts')
            .select('*')
            .order('ambassador_name', { ascending: true }),
        ]);

      if (reportsError) throw reportsError;
      if (ambassadorsError) throw ambassadorsError;

      const typedReports = (reportsData || []) as AIPReportWithAmbassador[];
      const typedAmbassadors = (ambassadorsData || []) as AmbassadorContact[];

      setReports(typedReports);
      setAmbassadors(typedAmbassadors);

      computeStats(typedReports, typedAmbassadors);
    } catch (err) {
      setError(safeErrorMessage(err, 'Failed to load data'));
    } finally {
      setLoading(false);
    }
  }

  function exportPreviousMonthCSV() {
    const now = new Date();
    const prevMonthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const prevMonthEnd = new Date(now.getFullYear(), now.getMonth(), 1);

    const prevMonthReports = reports.filter(r => {
      const d = new Date(r.reporting_month);
      return d >= prevMonthStart && d < prevMonthEnd;
    });

    const monthLabel = prevMonthStart.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

    const headers = [
      'Ambassador Name',
      'Church',
      'Reporting Month',
      'Seniors Served',
      'First-Time Seniors',
      'Social Isolation Activities',
      'Independent Living Activities',
      'Supportive Service Referrals',
      'Benefits Enrollment Assisted',
      'Additional Resources Needed',
      'Connected to Village',
      'Village Count',
      'Village Names',
      'Unfulfilled Requests',
      'Unfulfilled Explanation',
      'Seniors Referred for Follow-up',
      'Requested Director Call',
      'Monthly Highlight',
      'Project Concerns',
      'Submitted Date',
    ];

    const escapeCSV = (val: string | number | boolean | null | undefined) => {
      if (val === null || val === undefined) return '';
      const str = String(val);
      return str.includes(',') || str.includes('"') || str.includes('\n')
        ? `"${str.replace(/"/g, '""')}"`
        : str;
    };

    const rows = prevMonthReports.map(r => [
      r.ambassador_contacts?.ambassador_name ?? '',
      r.ambassador_contacts?.church ?? '',
      new Date(r.reporting_month).toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
      r.seniors_served,
      r.seniors_served_first_time,
      (r.social_isolation_activities ?? []).join('; '),
      (r.independent_living_activities ?? []).join('; '),
      (r.supportive_service_referrals ?? []).join('; '),
      r.benefits_enrollment_assisted,
      r.additional_resources_needed ?? '',
      r.connected_to_village ? 'Yes' : 'No',
      r.village_count ?? '',
      (r.village_names ?? []).join('; '),
      r.unfulfilled_requests ? 'Yes' : 'No',
      r.unfulfilled_explanation ?? '',
      r.seniors_referred_followup,
      r.requested_director_call ? 'Yes' : 'No',
      r.monthly_highlight ?? '',
      r.project_concerns ?? '',
      new Date(r.created_at).toLocaleDateString('en-US'),
    ].map(escapeCSV));

    const csvContent = [headers.map(escapeCSV), ...rows]
      .map(row => row.join(','))
      .join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `AIP_Ambassador_Report_${monthLabel.replace(' ', '_')}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  function computeStats(reports: AIPReportWithAmbassador[], ambassadors: AmbassadorContact[]) {
    const now = new Date();
    const currentMonthStart = new Date(now.getFullYear(), now.getMonth(), 1);

    const reportsThisMonth = reports.filter(r => new Date(r.reporting_month) >= currentMonthStart);
    const activeThisMonth = new Set(reportsThisMonth.map(r => r.ambassador_id));
    const pendingFollowups = reports.filter(r => r.unfulfilled_requests || r.requested_director_call);
    const directorCalls = reports.filter(r => r.requested_director_call);

    setStats({
      totalSeniorsServed: reports.reduce((s, r) => s + r.seniors_served, 0),
      totalFirstTimeSeniors: reports.reduce((s, r) => s + r.seniors_served_first_time, 0),
      totalBenefitsAssistance: reports.reduce((s, r) => s + r.benefits_enrollment_assisted, 0),
      totalAmbassadors: ambassadors.length,
      activeAmbassadorsThisMonth: activeThisMonth.size,
      reportsThisMonth: reportsThisMonth.length,
      pendingFollowups: pendingFollowups.length,
      directorCallRequests: directorCalls.length,
      totalReports: reports.length,
    });

    // Ambassador activity
    const activity: AmbassadorActivity[] = ambassadors.map(amb => {
      const ambReports = reports.filter(r => r.ambassador_id === amb.id);
      const sorted = [...ambReports].sort(
        (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      );
      const hasSubmittedThisMonth = ambReports.some(
        r => new Date(r.reporting_month) >= currentMonthStart
      );
      return {
        ambassador: amb,
        totalReports: ambReports.length,
        lastSubmission: sorted[0]?.created_at ?? null,
        totalSeniorsServed: ambReports.reduce((s, r) => s + r.seniors_served, 0),
        hasSubmittedThisMonth,
      };
    });
    setAmbassadorActivity(activity);

    // Monthly trends — group by reporting_month
    const trendMap = new Map<string, MonthlyTrend>();
    for (const r of reports) {
      const month = new Date(r.reporting_month).toLocaleDateString('en-US', {
        month: 'short',
        year: 'numeric',
      });
      const existing = trendMap.get(month) ?? { month, reportCount: 0, seniorsServed: 0, firstTimeSeniors: 0 };
      trendMap.set(month, {
        month,
        reportCount: existing.reportCount + 1,
        seniorsServed: existing.seniorsServed + r.seniors_served,
        firstTimeSeniors: existing.firstTimeSeniors + r.seniors_served_first_time,
      });
    }
    const trends = Array.from(trendMap.values()).reverse();
    setMonthlyTrends(trends);
  }

  const pendingFollowupReports = reports.filter(r => r.unfulfilled_requests || r.requested_director_call);

  return (
    <div className="min-h-screen bg-background overflow-y-auto">
      <DashboardHeader
        actions={
          <>
            <Link
              to="/employee-management"
              className="flex items-center gap-1.5 text-sm text-slate-300 hover:text-white transition-colors"
            >
              <UserCog className="w-4 h-4" />
              <span className="hidden sm:inline">Employee Management</span>
            </Link>
            <button
              onClick={exportPreviousMonthCSV}
              className="flex items-center gap-1.5 text-sm text-slate-300 hover:text-white transition-colors"
              title="Download previous month's AIP report as CSV (opens in Excel)"
            >
              <Download className="w-4 h-4" />
              <span className="hidden sm:inline">Export Report</span>
            </button>
            <button
              onClick={loadData}
              className="flex items-center gap-1.5 text-sm text-slate-300 hover:text-white transition-colors"
            >
              <RefreshCw className="w-4 h-4" />
              <span className="hidden sm:inline">Refresh</span>
            </button>
          </>
        }
      />

      <div className="max-w-7xl mx-auto px-4 py-8 space-y-8">
        {error && (
          <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-red-700">{error}</div>
        )}

        {loading ? (
          <div className="text-center py-20 text-gray-500">Loading executive data...</div>
        ) : (
          <>
            {/* Greeting banner */}
            <WelcomeBanner firstName={profile?.fullName} />

            {/* Urgent Actions Banner */}
            {pendingFollowupReports.length > 0 && (
              <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-amber-500 flex-shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-amber-800">
                    {pendingFollowupReports.length} item{pendingFollowupReports.length > 1 ? 's' : ''} require your attention
                  </p>
                  <p className="text-sm text-amber-700 mt-0.5">
                    {stats.directorCallRequests} director call request{stats.directorCallRequests !== 1 ? 's' : ''} and {stats.pendingFollowups - stats.directorCallRequests} unfulfilled request{stats.pendingFollowups - stats.directorCallRequests !== 1 ? 's' : ''} pending.
                  </p>
                </div>
              </div>
            )}

            {/* Primary KPI Cards */}
            <section>
              <h2 className="text-sm font-semibold text-gray-500 uppercase tracking-wider mb-4">
                Organization-Wide Metrics — AIP Program
              </h2>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <KpiCard
                  icon={<Users className="w-5 h-5" />}
                  label="Total Seniors Served"
                  value={stats.totalSeniorsServed.toLocaleString()}
                  sub="Cumulative across all reports"
                  color="blue"
                />
                <KpiCard
                  icon={<Star className="w-5 h-5" />}
                  label="First-Time Seniors"
                  value={stats.totalFirstTimeSeniors.toLocaleString()}
                  sub="New participants reached"
                  color="amber"
                />
                <KpiCard
                  icon={<Heart className="w-5 h-5" />}
                  label="Benefits Assistance"
                  value={stats.totalBenefitsAssistance.toLocaleString()}
                  sub="Enrollment cases assisted"
                  color="rose"
                />
                <KpiCard
                  icon={<FileText className="w-5 h-5" />}
                  label="Total Reports"
                  value={stats.totalReports.toLocaleString()}
                  sub="All-time submissions"
                  color="green"
                />
              </div>
            </section>

            {/* Operational KPIs */}
            <section>
              <h2 className="text-sm font-semibold text-gray-500 uppercase tracking-wider mb-4">
                Current Month Activity
              </h2>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <KpiCard
                  icon={<Activity className="w-5 h-5" />}
                  label="Reports This Month"
                  value={stats.reportsThisMonth.toString()}
                  sub={`of ${stats.totalAmbassadors} ambassadors`}
                  color="blue"
                />
                <KpiCard
                  icon={<CheckCircle className="w-5 h-5" />}
                  label="Active Ambassadors"
                  value={stats.activeAmbassadorsThisMonth.toString()}
                  sub="Submitted this month"
                  color="green"
                />
                <KpiCard
                  icon={<Clock className="w-5 h-5" />}
                  label="Not Yet Reported"
                  value={(stats.totalAmbassadors - stats.activeAmbassadorsThisMonth).toString()}
                  sub="Pending this month"
                  color="amber"
                />
                <KpiCard
                  icon={<Phone className="w-5 h-5" />}
                  label="Director Calls Requested"
                  value={stats.directorCallRequests.toString()}
                  sub="Needs follow-up"
                  color="rose"
                />
              </div>
            </section>

            {/* Program Health Overview */}
            <section>
              <h2 className="text-sm font-semibold text-gray-500 uppercase tracking-wider mb-4">
                Program Status
              </h2>
              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 items-stretch">
                {PROGRAMS.map(program => (
                  <ProgramStatusCard
                    key={program.slug}
                    program={program}
                    metric={
                      program.slug === 'aip'
                        ? `${stats.totalSeniorsServed} seniors served`
                        : undefined
                    }
                    ambassadors={
                      program.slug === 'aip' ? stats.totalAmbassadors : undefined
                    }
                  />
                ))}
              </div>
            </section>

            {/* Urgent Follow-Ups */}
            {pendingFollowupReports.length > 0 && (
              <section>
                <h2 className="text-sm font-semibold text-gray-500 uppercase tracking-wider mb-4">
                  Pending Follow-Up Actions
                </h2>
                <div className="card space-y-3">
                  {pendingFollowupReports.map(report => (
                    <div
                      key={report.id}
                      className="flex items-start gap-4 p-4 rounded-lg border border-gray-100 hover:bg-gray-50 transition-colors"
                    >
                      <div className="flex-shrink-0 mt-0.5">
                        {report.requested_director_call ? (
                          <div className="w-8 h-8 bg-rose-100 text-rose-600 rounded-lg flex items-center justify-center">
                            <Phone className="w-4 h-4" />
                          </div>
                        ) : (
                          <div className="w-8 h-8 bg-amber-100 text-amber-600 rounded-lg flex items-center justify-center">
                            <AlertTriangle className="w-4 h-4" />
                          </div>
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="font-semibold text-foreground">
                          {report.ambassador_contacts?.ambassador_name ?? 'Unknown Ambassador'}
                        </p>
                        <p className="text-sm text-gray-500">
                          {report.ambassador_contacts?.church ?? '—'}
                        </p>
                        <div className="mt-1.5 space-y-1">
                          {report.requested_director_call && (
                            <span className="inline-block text-xs bg-rose-100 text-rose-700 px-2 py-0.5 rounded-full font-medium">
                              Director Call Requested
                            </span>
                          )}
                          {report.unfulfilled_requests && report.unfulfilled_explanation && (
                            <p className="text-sm text-gray-700 mt-1">
                              <span className="font-medium">Unfulfilled:</span>{' '}
                              {report.unfulfilled_explanation}
                            </p>
                          )}
                        </div>
                      </div>
                      <span className="text-xs text-gray-400 flex-shrink-0">
                        {new Date(report.created_at).toLocaleDateString()}
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Ambassador Activity Roster */}
            <section>
              <h2 className="text-sm font-semibold text-gray-500 uppercase tracking-wider mb-4">
                Ambassador Roster & Activity
              </h2>
              <div className="card overflow-hidden p-0">
                {ambassadorActivity.length === 0 ? (
                  <div className="p-8 text-center text-gray-500">
                    No ambassadors registered yet.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full">
                      <thead className="bg-gray-50 border-b border-gray-200">
                        <tr>
                          <th className="text-left py-3 px-4 text-sm font-semibold text-gray-600">Ambassador</th>
                          <th className="text-left py-3 px-4 text-sm font-semibold text-gray-600">Church</th>
                          <th className="text-center py-3 px-4 text-sm font-semibold text-gray-600">This Month</th>
                          <th className="text-right py-3 px-4 text-sm font-semibold text-gray-600">Reports</th>
                          <th className="text-right py-3 px-4 text-sm font-semibold text-gray-600">Seniors Served</th>
                          <th className="text-left py-3 px-4 text-sm font-semibold text-gray-600">Last Submission</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {ambassadorActivity.map(({ ambassador, totalReports, lastSubmission, totalSeniorsServed, hasSubmittedThisMonth }) => (
                          <tr key={ambassador.id} className="hover:bg-gray-50 transition-colors">
                            <td className="py-3 px-4">
                              <div className="font-medium text-foreground">{ambassador.ambassador_name}</div>
                              {ambassador.phone && (
                                <div className="text-xs text-gray-400">{ambassador.phone}</div>
                              )}
                            </td>
                            <td className="py-3 px-4 text-sm text-gray-600">{ambassador.church}</td>
                            <td className="py-3 px-4 text-center">
                              {hasSubmittedThisMonth ? (
                                <span className="inline-flex items-center gap-1 text-xs font-medium text-green-700 bg-green-100 px-2 py-0.5 rounded-full">
                                  <CheckCircle className="w-3 h-3" />
                                  Submitted
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-700 bg-amber-100 px-2 py-0.5 rounded-full">
                                  <Clock className="w-3 h-3" />
                                  Pending
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-4 text-right font-medium">{totalReports}</td>
                            <td className="py-3 px-4 text-right font-medium">{totalSeniorsServed.toLocaleString()}</td>
                            <td className="py-3 px-4 text-sm text-gray-500">
                              {lastSubmission
                                ? new Date(lastSubmission).toLocaleDateString('en-US', {
                                    month: 'short',
                                    day: 'numeric',
                                    year: 'numeric',
                                  })
                                : <span className="text-gray-300">No reports</span>
                              }
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </section>

            {/* Monthly Reporting Trends */}
            {monthlyTrends.length > 0 && (
              <section>
                <h2 className="text-sm font-semibold text-gray-500 uppercase tracking-wider mb-4">
                  Monthly Reporting Trends
                </h2>
                <div className="card overflow-hidden p-0">
                  <div className="overflow-x-auto">
                    <table className="w-full">
                      <thead className="bg-gray-50 border-b border-gray-200">
                        <tr>
                          <th className="text-left py-3 px-4 text-sm font-semibold text-gray-600">Reporting Month</th>
                          <th className="text-right py-3 px-4 text-sm font-semibold text-gray-600">Reports</th>
                          <th className="text-right py-3 px-4 text-sm font-semibold text-gray-600">Seniors Served</th>
                          <th className="text-right py-3 px-4 text-sm font-semibold text-gray-600">First-Time</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {monthlyTrends.map(trend => (
                          <tr key={trend.month} className="hover:bg-gray-50 transition-colors">
                            <td className="py-3 px-4 font-medium text-foreground">{trend.month}</td>
                            <td className="py-3 px-4 text-right">{trend.reportCount}</td>
                            <td className="py-3 px-4 text-right font-semibold">{trend.seniorsServed.toLocaleString()}</td>
                            <td className="py-3 px-4 text-right text-gray-600">{trend.firstTimeSeniors.toLocaleString()}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </section>
            )}
          </>
        )}
      </div>
    </div>
  );
}

// --- Sub-components ---

interface KpiCardProps {
  icon: React.ReactNode;
  label: string;
  value: string;
  sub: string;
  color: 'blue' | 'amber' | 'rose' | 'green';
}

function KpiCard({ icon, label, value, sub, color }: KpiCardProps) {
  const palette = {
    blue: 'bg-blue-50 text-blue-600',
    amber: 'bg-amber-50 text-amber-600',
    rose: 'bg-rose-50 text-rose-600',
    green: 'bg-green-50 text-green-600',
  };
  return (
    <div className="card">
      <div className={`w-10 h-10 rounded-lg flex items-center justify-center mb-3 ${palette[color]}`}>
        {icon}
      </div>
      <p className="text-2xl font-bold text-foreground">{value}</p>
      <p className="text-sm font-medium text-gray-700 mt-1">{label}</p>
      <p className="text-xs text-gray-400 mt-0.5">{sub}</p>
    </div>
  );
}

interface ProgramStatusCardProps {
  program: typeof PROGRAMS[number];
  metric?: string;
  ambassadors?: number;
}

function ProgramStatusCard({ program, metric, ambassadors }: ProgramStatusCardProps) {
  const isActive = program.status === 'active';
  return (
    <Link
      to={`/program/${program.slug}`}
      className={`card group transition-all hover:shadow-md border-l-4 flex flex-col min-h-full ${
        isActive ? 'border-l-green-500 hover:border-l-green-600' : 'border-l-gray-200 opacity-70 hover:opacity-100'
      }`}
    >
      <div className="flex items-center gap-2 mb-2">
        {isActive ? (
          <span className="w-2 h-2 rounded-full bg-green-500 inline-block flex-shrink-0" />
        ) : (
          <Bell className="w-3 h-3 text-gray-400 flex-shrink-0" />
        )}
        <span className={`text-xs font-semibold uppercase tracking-wide ${
          isActive ? 'text-green-700' : 'text-gray-400'
        }`}>
          {isActive ? 'Active' : 'Phase 2'}
        </span>
      </div>
      <p className="font-semibold text-foreground flex-1">{program.name}</p>
      {metric && <p className="text-sm text-gray-500 mt-1">{metric}</p>}
      {ambassadors !== undefined && (
        <p className="text-sm text-gray-500">{ambassadors} ambassador{ambassadors !== 1 ? 's' : ''}</p>
      )}
      {!isActive && <p className="text-sm text-gray-400 mt-1">Coming soon</p>}
      <div className="mt-3 flex items-center gap-1 text-xs font-medium text-primary opacity-0 group-hover:opacity-100 transition-opacity">
        View dashboard <ArrowRight className="w-3 h-3" />
      </div>
    </Link>
  );
}
