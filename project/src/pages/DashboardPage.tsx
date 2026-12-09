import { useState, useEffect } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { supabase, AIPReportWithAmbassador, AmbassadorContact, ProgramActivity, AIPMemberRequest } from '../lib/supabase';
import { logAction } from '../lib/logAction';
import { DashboardHeader } from '../components/DashboardHeader';
import { WelcomeBanner } from '../components/WelcomeBanner';
import { ActivityEventForm } from '../components/ActivityEventForm';
import { AIPMemberRequestForm } from '../components/AIPMemberRequestForm';
import {
  Users, UserPlus, Bell, Phone, AlertTriangle, Calendar,
  Heart, MapPin, BarChart3, RefreshCw,
  CheckCircle2, X, ChevronDown, ChevronUp, Mail, Copy, ArrowLeft, Home,
  CalendarPlus, ClipboardList, Activity
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { KCSV_LOCATIONS, locationName } from '../lib/org';
import { safeErrorMessage } from '../lib/errorMessage';

type TabType = 'AIP' | 'KCSV' | 'KCSV-CH' | 'KCSV-Garfield' | 'KCSV-KH';
type ViewMode = 'dashboard' | 'newAmbassador' | 'activityReport' | 'memberRequest';

interface DashboardStats {
  submissionsToday: number;
  totalSeniorsServed: number;
  totalFirstTimeSeniors: number;
  totalBenefitsAssistance: number;
  totalConnectedToVillages: number;
  totalReferredForFollowup: number;
  pendingFollowupCount: number;
  ambassadorCount: number;
}

interface SuccessToast {
  visible: boolean;
  message: string;
}

export function DashboardPage() {
  const { profile } = useAuth();
  const location = useLocation() as { state: { openNewAmbassador?: boolean; openActivityReport?: boolean; openMemberRequest?: boolean } | null };
  const [searchParams] = useSearchParams();
  const [activeTab, setActiveTab] = useState<TabType>(() => {
    const tab = searchParams.get('tab');
    if (tab === 'KCSV') return 'KCSV';
    if (tab === 'kcsv-ch') return 'KCSV-CH';
    if (tab === 'kcsv-garfield') return 'KCSV-Garfield';
    if (tab === 'kcsv-kh') return 'KCSV-KH';
    return 'AIP';
  });
  const [viewMode, setViewMode] = useState<ViewMode>('dashboard');
  const [reports, setReports] = useState<AIPReportWithAmbassador[]>([]);
  const [ambassadors, setAmbassadors] = useState<AmbassadorContact[]>([]);
  const [activities, setActivities] = useState<ProgramActivity[]>([]);
  const [memberRequests, setMemberRequests] = useState<AIPMemberRequest[]>([]);
  const [stats, setStats] = useState<DashboardStats>({
    submissionsToday: 0,
    totalSeniorsServed: 0,
    totalFirstTimeSeniors: 0,
    totalBenefitsAssistance: 0,
    totalConnectedToVillages: 0,
    totalReferredForFollowup: 0,
    pendingFollowupCount: 0,
    ambassadorCount: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<SuccessToast>({ visible: false, message: '' });

  // Handle navigation state from HomePage action buttons
  useEffect(() => {
    if (location.state?.openNewAmbassador) setViewMode('newAmbassador');
    if (location.state?.openActivityReport) setViewMode('activityReport');
    if (location.state?.openMemberRequest) setViewMode('memberRequest');
  }, [location.state]);

  useEffect(() => {
    if (activeTab === 'AIP') {
      loadAIPData();
    } else if (activeTab.startsWith('KCSV')) {
      loadKCSVData();
    }
  }, [activeTab]);

  useEffect(() => {
    if (toast.visible) {
      const timer = setTimeout(() => setToast({ visible: false, message: '' }), 5000);
      return () => clearTimeout(timer);
    }
  }, [toast.visible]);

  async function loadAIPData() {
    setLoading(true);
    setError(null);
    try {
      const [reportsResult, ambassadorsResult, memberReqResult] = await Promise.all([
        supabase.from('aip_monthly_reports').select(`*, ambassador_contacts!ambassador_id (*)`).order('created_at', { ascending: false }),
        supabase.from('ambassador_contacts').select('*').order('ambassador_name', { ascending: true }),
        supabase.from('aip_member_requests').select('*').order('created_at', { ascending: false }),
      ]);

      if (reportsResult.error) throw reportsResult.error;
      if (ambassadorsResult.error) throw ambassadorsResult.error;
      if (memberReqResult.error) throw memberReqResult.error;

      const typedReports = (reportsResult.data || []) as AIPReportWithAmbassador[];
      const typedAmbassadors = (ambassadorsResult.data || []) as AmbassadorContact[];
      const typedRequests = (memberReqResult.data || []) as AIPMemberRequest[];

      setReports(typedReports);
      setAmbassadors(typedAmbassadors);
      setMemberRequests(typedRequests);

      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const todaysReports = typedReports.filter(r => new Date(r.created_at) >= today);
      const pendingFollowups = typedReports.filter(r => r.unfulfilled_requests || r.requested_director_call);

      setStats({
        submissionsToday: todaysReports.length,
        totalSeniorsServed: typedReports.reduce((sum, r) => sum + r.seniors_served, 0),
        totalFirstTimeSeniors: typedReports.reduce((sum, r) => sum + r.seniors_served_first_time, 0),
        totalBenefitsAssistance: typedReports.reduce((sum, r) => sum + r.benefits_enrollment_assisted, 0),
        totalConnectedToVillages: typedReports.reduce((sum, r) => sum + (r.connected_to_village ? r.village_count || 0 : 0), 0),
        totalReferredForFollowup: typedReports.reduce((sum, r) => sum + r.seniors_referred_followup, 0),
        pendingFollowupCount: pendingFollowups.length,
        ambassadorCount: typedAmbassadors.length,
      });
    } catch (err) {
      setError(safeErrorMessage(err, 'Failed to load data'));
    } finally {
      setLoading(false);
    }
  }

  async function loadKCSVData() {
    setLoading(true);
    setError(null);
    try {
      const { data, error: fetchError } = await supabase
        .from('program_activities')
        .select('*')
        .eq('program', 'kcsv')
        .order('created_at', { ascending: false });

      if (fetchError) throw fetchError;
      setActivities((data || []) as ProgramActivity[]);
    } catch (err) {
      setError(safeErrorMessage(err, 'Failed to load data'));
    } finally {
      setLoading(false);
    }
  }

  function handleSuccess(message: string) {
    setViewMode('dashboard');
    setToast({ visible: true, message });
    if (activeTab === 'AIP') loadAIPData();
    else loadKCSVData();
  }


  return (
    <div className="min-h-screen bg-background">
      <DashboardHeader
        actions={
          <div className="flex items-center gap-3">
            <button
              onClick={() => setViewMode('activityReport')}
              className="flex items-center gap-1.5 text-sm text-slate-300 hover:text-white transition-colors"
            >
              <CalendarPlus className="w-4 h-4" />
              <span className="hidden sm:inline">Report Activity/Event</span>
            </button>
            {activeTab === 'AIP' && (
              <button
                onClick={() => setViewMode('memberRequest')}
                className="flex items-center gap-1.5 text-sm text-slate-300 hover:text-white transition-colors"
              >
                <ClipboardList className="w-4 h-4" />
                <span className="hidden sm:inline">Member Request</span>
              </button>
            )}
            {activeTab === 'AIP' && (
              <button
                onClick={() => setViewMode('newAmbassador')}
                className="flex items-center gap-1.5 text-sm text-slate-300 hover:text-white transition-colors"
              >
                <UserPlus className="w-4 h-4" />
                <span className="hidden sm:inline">New Ambassador</span>
              </button>
            )}
          </div>
        }
      />

      <div className="max-w-7xl mx-auto px-4 py-6 space-y-6">
        <WelcomeBanner firstName={profile?.fullName} />

        {viewMode === 'newAmbassador' && (
          <NewAmbassadorForm
            onCancel={() => setViewMode('dashboard')}
            onSuccess={() => handleSuccess('Ambassador added successfully')}
          />
        )}

        {viewMode === 'activityReport' && (
          <ActivityEventForm
            programSlug={activeTab === 'AIP' ? 'aip' : 'kcsv'}
            onCancel={() => setViewMode('dashboard')}
            onSuccess={() => handleSuccess('Activity/Event report submitted')}
          />
        )}

        {viewMode === 'memberRequest' && (
          <AIPMemberRequestForm
            onCancel={() => setViewMode('dashboard')}
            onSuccess={() => handleSuccess('Member request submitted')}
          />
        )}

        {viewMode === 'dashboard' && (
          <>
            {/* Toast */}
            {toast.visible && (
              <div className="fixed top-6 right-6 z-50 flex items-start gap-3 bg-white border border-green-200 rounded-2xl shadow-xl px-5 py-4 max-w-sm">
                <div className="w-9 h-9 rounded-full bg-green-100 flex items-center justify-center flex-shrink-0">
                  <CheckCircle2 className="w-5 h-5 text-green-600" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-gray-900 text-sm">{toast.message}</p>
                </div>
                <button onClick={() => setToast({ visible: false, message: '' })} className="text-gray-400 hover:text-gray-600">
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* Tab Switcher */}
            <div className="flex gap-2 mb-6 border-b border-gray-200 pb-2 overflow-x-auto">
              <TabButton active={activeTab === 'AIP'} onClick={() => setActiveTab('AIP')} notificationCount={activeTab !== 'AIP' ? stats.pendingFollowupCount : 0}>
                AIP
              </TabButton>
              <TabButton active={activeTab === 'KCSV'} onClick={() => setActiveTab('KCSV')}>
                KCSV Overview
              </TabButton>
              <TabButton active={activeTab === 'KCSV-CH'} onClick={() => setActiveTab('KCSV-CH')}>
                KCSV – Congress Heights
              </TabButton>
              <TabButton active={activeTab === 'KCSV-Garfield'} onClick={() => setActiveTab('KCSV-Garfield')}>
                KCSV – Garfield
              </TabButton>
              <TabButton active={activeTab === 'KCSV-KH'} onClick={() => setActiveTab('KCSV-KH')}>
                KCSV – Knox Hill
              </TabButton>
            </div>

            {error && (
              <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-red-700 mb-6">{error}</div>
            )}

            {activeTab === 'AIP' && (
              loading ? <div className="text-center py-12 text-gray-500">Loading dashboard...</div> : (
                <AIPDashboard stats={stats} reports={reports} ambassadors={ambassadors} memberRequests={memberRequests} onRefresh={loadAIPData} onToast={(message) => setToast({ visible: true, message })} />
              )
            )}

            {activeTab === 'KCSV' && (
              loading ? <div className="text-center py-12 text-gray-500">Loading...</div> : (
                <KCSVOverview activities={activities} onRefresh={loadKCSVData} />
              )
            )}

            {(activeTab === 'KCSV-CH' || activeTab === 'KCSV-Garfield' || activeTab === 'KCSV-KH') && (
              loading ? <div className="text-center py-12 text-gray-500">Loading...</div> : (
                <KCSVLocationView
                  locationSlug={activeTab === 'KCSV-CH' ? 'kcsv-ch' : activeTab === 'KCSV-Garfield' ? 'kcsv-garfield' : 'kcsv-kh'}
                  activities={activities}
                  onRefresh={loadKCSVData}
                />
              )
            )}
          </>
        )}
      </div>
    </div>
  );
}

// ── Tab Button ──

interface TabButtonProps {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
  notificationCount?: number;
}

function TabButton({ active, onClick, children, notificationCount }: TabButtonProps) {
  return (
    <button
      onClick={onClick}
      className={`relative px-4 py-2.5 font-medium rounded-t-lg transition-all whitespace-nowrap ${
        active ? 'bg-secondary text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
      }`}
    >
      {children}
      {typeof notificationCount === 'number' && notificationCount > 0 && (
        <span className="absolute -top-2 -right-2 bg-accent text-white text-xs font-bold rounded-full w-5 h-5 flex items-center justify-center">
          {notificationCount}
        </span>
      )}
    </button>
  );
}

// ── AIP Dashboard ──

interface AIPDashboardProps {
  stats: DashboardStats;
  reports: AIPReportWithAmbassador[];
  ambassadors: AmbassadorContact[];
  memberRequests: AIPMemberRequest[];
  onRefresh: () => void;
  onToast: (message: string) => void;
}

function AIPDashboard({ stats, reports, ambassadors, memberRequests, onRefresh, onToast }: AIPDashboardProps) {
  const [rosterExpanded, setRosterExpanded] = useState(false);
  const pendingFollowups = reports.filter(r => r.unfulfilled_requests || r.requested_director_call);
  const visibleAmbassadors = rosterExpanded ? ambassadors : ambassadors.slice(0, 5);
  const pendingMemberRequests = memberRequests.filter(r => r.status === 'pending');

  return (
    <div className="space-y-6">
      {/* Stats Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-4">
        <StatCard icon={<Users className="w-5 h-5" />} label="Total Ambassadors" value={stats.ambassadorCount} color="success" highlight />
        <StatCard icon={<Calendar className="w-5 h-5" />} label="Submissions Today" value={stats.submissionsToday} color="primary" />
        <StatCard icon={<Users className="w-5 h-5" />} label="Total Seniors Served" value={stats.totalSeniorsServed} color="secondary" />
        <StatCard icon={<Heart className="w-5 h-5" />} label="First-Time Seniors" value={stats.totalFirstTimeSeniors} color="accent" />
        <StatCard icon={<BarChart3 className="w-5 h-5" />} label="Benefits Assistance" value={stats.totalBenefitsAssistance} color="primary" />
        <StatCard icon={<MapPin className="w-5 h-5" />} label="Connected to Villages" value={stats.totalConnectedToVillages} color="secondary" />
        <StatCard icon={<Phone className="w-5 h-5" />} label="Referred for Follow-up" value={stats.totalReferredForFollowup} color="accent" />
      </div>

      {/* Member Requests */}
      {pendingMemberRequests.length > 0 && (
        <div className="card border-l-4 border-l-secondary">
          <div className="flex items-center gap-2 mb-4">
            <ClipboardList className="w-5 h-5 text-secondary" />
            <h2 className="text-lg font-semibold">Pending Member Requests</h2>
            <span className="ml-auto text-xs font-semibold text-secondary bg-secondary/10 px-2 py-0.5 rounded-full">
              {pendingMemberRequests.length} pending
            </span>
          </div>
          <div className="space-y-3">
            {pendingMemberRequests.slice(0, 5).map(req => (
              <div key={req.id} className="flex items-start justify-between p-4 bg-secondary/5 rounded-lg border border-secondary/20">
                <div>
                  <p className="font-medium">{req.member_name}</p>
                  <p className="text-sm text-gray-600 capitalize">{req.request_type.replace('_', ' ')}</p>
                  <p className="text-sm text-gray-700 mt-1">{req.request_detail}</p>
                </div>
                <span className="text-xs text-gray-500">{new Date(req.created_at).toLocaleDateString()}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Ambassador Roster */}
      <div className="card p-0 overflow-hidden">
        <button onClick={() => setRosterExpanded(v => !v)} className="w-full flex items-center justify-between px-5 py-4 hover:bg-gray-50 transition-colors">
          <div className="flex items-center gap-2">
            <Users className="w-5 h-5 text-primary" />
            <span className="font-semibold text-foreground">Ambassador Roster</span>
            <span className="ml-1 text-xs font-bold bg-primary/10 text-primary px-2 py-0.5 rounded-full">{ambassadors.length}</span>
          </div>
          {rosterExpanded ? <ChevronUp className="w-4 h-4 text-gray-400" /> : <ChevronDown className="w-4 h-4 text-gray-400" />}
        </button>
        {ambassadors.length > 0 && (
          <div className="border-t border-gray-100">
            <div className="divide-y divide-gray-100">
              {visibleAmbassadors.map(amb => {
                const hasReported = reports.some(r => r.ambassador_id === amb.id);
                return (
                <div key={amb.id} className="flex items-center justify-between px-5 py-3 hover:bg-gray-50 transition-colors">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-full bg-primary/10 text-primary flex items-center justify-center flex-shrink-0 text-sm font-bold">
                      {amb.ambassador_name.charAt(0).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <p className="font-medium text-foreground text-sm truncate">{amb.ambassador_name}</p>
                      <p className="text-xs text-gray-500 truncate">{amb.church}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 flex-shrink-0 ml-4">
                    <span className={`text-xs px-2 py-0.5 rounded-full ${hasReported ? 'bg-green-100 text-green-700' : 'bg-amber-100 text-amber-700'}`}>
                      {hasReported ? 'Reported' : 'Not yet reported'}
                    </span>
                    {amb.phone && <span className="text-xs text-gray-500 hidden sm:block">{amb.phone}</span>}
                    <a href={`mailto:${amb.email}`} onClick={e => e.stopPropagation()} className="text-primary hover:text-accent transition-colors" title={amb.email} aria-label={`Email ${amb.ambassador_name}`}>
                      <Mail className="w-4 h-4" />
                    </a>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        navigator.clipboard.writeText(amb.email).then(() => {
                          onToast('Email address copied to clipboard');
                        }).catch(() => {
                          onToast('Could not copy email address');
                        });
                      }}
                      className="text-primary hover:text-accent transition-colors"
                      title="Copy email address"
                      aria-label="Copy email address"
                    >
                      <Copy className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                );
              })}
            </div>
            {ambassadors.length > 5 && (
              <button onClick={() => setRosterExpanded(v => !v)} className="w-full py-3 text-sm font-medium text-primary hover:text-accent transition-colors border-t border-gray-100 hover:bg-gray-50">
                {rosterExpanded ? 'Show less' : `Show all ${ambassadors.length} ambassadors`}
              </button>
            )}
          </div>
        )}
        {ambassadors.length === 0 && <p className="px-5 py-4 text-sm text-gray-500 border-t border-gray-100">No ambassadors registered yet.</p>}
      </div>

      {/* Followup Requests */}
      {pendingFollowups.length > 0 && (
        <div className="card border-l-4 border-l-accent">
          <div className="flex items-center gap-2 mb-4">
            <AlertTriangle className="w-5 h-5 text-accent" />
            <h2 className="text-lg font-semibold">Ambassador Followup Request Received</h2>
          </div>
          <div className="space-y-3">
            {pendingFollowups.map(report => (
              <div key={report.id} className="flex items-start justify-between p-4 bg-accent/5 rounded-lg border border-accent/20">
                <div>
                  <p className="font-medium">{report.ambassador_contacts?.ambassador_name || 'Unknown'}</p>
                  <p className="text-sm text-gray-600">{report.ambassador_contacts?.church || 'Unknown Church'}</p>
                  <div className="mt-2 text-sm space-y-1">
                    {report.unfulfilled_requests && <p className="text-accent-700"><strong>Unfulfilled Request:</strong> {report.unfulfilled_explanation}</p>}
                    {report.requested_director_call && <p className="text-secondary-700">Requested a support call with the Program Director</p>}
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
          <button onClick={onRefresh} className="text-sm text-primary hover:underline flex items-center gap-1">
            <RefreshCw className="w-4 h-4" /> Refresh
          </button>
        </div>
        {reports.length === 0 ? <p className="text-gray-500 text-center py-8">No submissions yet</p> : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-gray-200">
                  <th className="text-left py-3 px-4 font-medium text-gray-600">Ambassador</th>
                  <th className="text-left py-3 px-4 font-medium text-gray-600">Month</th>
                  <th className="text-right py-3 px-4 font-medium text-gray-600">Seniors</th>
                  <th className="text-right py-3 px-4 font-medium text-gray-600">First-Time</th>
                  <th className="text-left py-3 px-4 font-medium text-gray-600">Submitted</th>
                </tr>
              </thead>
              <tbody>
                {reports.slice(0, 20).map(report => (
                  <tr key={report.id} className="border-b border-gray-100 hover:bg-gray-50">
                    <td className="py-3 px-4">{report.ambassador_contacts?.ambassador_name || '—'}</td>
                    <td className="py-3 px-4">{new Date(report.reporting_month).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}</td>
                    <td className="py-3 px-4 text-right">{report.seniors_served}</td>
                    <td className="py-3 px-4 text-right">{report.seniors_served_first_time}</td>
                    <td className="py-3 px-4 text-sm text-gray-600">{new Date(report.created_at).toLocaleDateString()}</td>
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

// ── KCSV Overview (all locations) ──

interface KSVOverviewProps {
  activities: ProgramActivity[];
  onRefresh: () => void;
}

function KCSVOverview({ activities, onRefresh }: KSVOverviewProps) {
  const totalActivities = activities.filter(a => a.entry_type === 'activity').length;
  const totalEvents = activities.filter(a => a.entry_type === 'event').length;
  const totalParticipants = activities.reduce((s, a) => s + a.participants, 0);
  const totalVolunteers = activities.reduce((s, a) => s + a.volunteers, 0);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold">KCSV Community Village — Overview</h2>
          <p className="text-sm text-gray-500">Aggregated data across all three locations</p>
        </div>
        <button onClick={onRefresh} className="text-sm text-primary hover:underline flex items-center gap-1">
          <RefreshCw className="w-4 h-4" /> Refresh
        </button>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <StatCard icon={<Activity className="w-5 h-5" />} label="Total Activities" value={totalActivities} color="primary" />
        <StatCard icon={<Calendar className="w-5 h-5" />} label="Total Events" value={totalEvents} color="accent" />
        <StatCard icon={<Users className="w-5 h-5" />} label="Total Participants" value={totalParticipants} color="secondary" />
        <StatCard icon={<Heart className="w-5 h-5" />} label="Total Volunteers" value={totalVolunteers} color="success" />
      </div>

      {/* Per-location breakdown */}
      <div className="grid md:grid-cols-3 gap-4">
        {KCSV_LOCATIONS.map(loc => {
          const locActivities = activities.filter(a => a.location === loc.slug);
          return (
            <div key={loc.slug} className="card">
              <h3 className="font-semibold text-foreground mb-2">{loc.name}</h3>
              <div className="space-y-1 text-sm text-gray-600">
                <p>Activities: {locActivities.filter(a => a.entry_type === 'activity').length}</p>
                <p>Events: {locActivities.filter(a => a.entry_type === 'event').length}</p>
                <p>Participants: {locActivities.reduce((s, a) => s + a.participants, 0)}</p>
              </div>
            </div>
          );
        })}
      </div>

      <ActivityTable activities={activities} />
    </div>
  );
}

// ── KCSV Location View ──

interface KCSVLocationViewProps {
  locationSlug: string;
  activities: ProgramActivity[];
  onRefresh: () => void;
}

function KCSVLocationView({ locationSlug, activities, onRefresh }: KCSVLocationViewProps) {
  const locActivities = activities.filter(a => a.location === locationSlug);
  const locName = locationName(locationSlug);

  const totalActivities = locActivities.filter(a => a.entry_type === 'activity').length;
  const totalEvents = locActivities.filter(a => a.entry_type === 'event').length;
  const totalParticipants = locActivities.reduce((s, a) => s + a.participants, 0);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold">{locName}</h2>
          <p className="text-sm text-gray-500">Location-specific activities and events</p>
        </div>
        <button onClick={onRefresh} className="text-sm text-primary hover:underline flex items-center gap-1">
          <RefreshCw className="w-4 h-4" /> Refresh
        </button>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
        <StatCard icon={<Activity className="w-5 h-5" />} label="Activities" value={totalActivities} color="primary" />
        <StatCard icon={<Calendar className="w-5 h-5" />} label="Events" value={totalEvents} color="accent" />
        <StatCard icon={<Users className="w-5 h-5" />} label="Participants" value={totalParticipants} color="secondary" />
      </div>

      {locActivities.length === 0 ? (
        <div className="card text-center py-12">
          <Bell className="w-10 h-10 text-gray-300 mx-auto mb-3" />
          <p className="text-gray-500">No activities or events recorded for this location yet.</p>
        </div>
      ) : (
        <ActivityTable activities={locActivities} />
      )}
    </div>
  );
}

// ── Activity Table ──

function ActivityTable({ activities }: { activities: ProgramActivity[] }) {
  if (activities.length === 0) {
    return (
      <div className="card text-center py-12">
        <Activity className="w-10 h-10 text-gray-300 mx-auto mb-3" />
        <p className="text-gray-500">No activities or events recorded yet.</p>
      </div>
    );
  }

  return (
    <div className="card">
      <h3 className="text-lg font-semibold mb-4">Activities & Events</h3>
      <div className="overflow-x-auto">
        <table className="w-full">
          <thead>
            <tr className="border-b border-gray-200">
              <th className="text-left py-3 px-4 font-medium text-gray-600">Type</th>
              <th className="text-left py-3 px-4 font-medium text-gray-600">Title</th>
              <th className="text-left py-3 px-4 font-medium text-gray-600 hidden md:table-cell">Location</th>
              <th className="text-left py-3 px-4 font-medium text-gray-600">Date</th>
              <th className="text-right py-3 px-4 font-medium text-gray-600">Participants</th>
              <th className="text-right py-3 px-4 font-medium text-gray-600 hidden sm:table-cell">Volunteers</th>
            </tr>
          </thead>
          <tbody>
            {activities.slice(0, 20).map(a => (
              <tr key={a.id} className="border-b border-gray-100 hover:bg-gray-50">
                <td className="py-3 px-4">
                  <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${
                    a.entry_type === 'event' ? 'bg-accent/15 text-accent-700' : 'bg-primary/10 text-primary'
                  }`}>
                    {a.entry_type === 'event' ? 'Event' : 'Activity'}
                  </span>
                </td>
                <td className="py-3 px-4 font-medium">{a.title}</td>
                <td className="py-3 px-4 text-sm text-gray-600 hidden md:table-cell">
                  {a.location ? locationName(a.location) : '—'}
                </td>
                <td className="py-3 px-4 text-sm text-gray-600">{new Date(a.activity_date).toLocaleDateString()}</td>
                <td className="py-3 px-4 text-right">{a.participants}</td>
                <td className="py-3 px-4 text-right hidden sm:table-cell">{a.volunteers}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ── Stat Card ──

interface StatCardProps {
  icon: React.ReactNode;
  label: string;
  value: number;
  color: 'primary' | 'secondary' | 'accent' | 'success';
  highlight?: boolean;
}

function StatCard({ icon, label, value, color, highlight }: StatCardProps) {
  const colorClasses = {
    primary: 'text-primary bg-primary/10',
    secondary: 'text-secondary bg-secondary/10',
    accent: 'text-accent bg-accent/10',
    success: 'text-success bg-success/10',
  };
  const borderClass = highlight ? 'ring-2 ring-success/30' : '';
  return (
    <div className={`stat-card ${borderClass}`}>
      <div className={`w-10 h-10 rounded-lg flex items-center justify-center mb-3 ${colorClasses[color]}`}>{icon}</div>
      <p className="text-2xl font-bold text-foreground">{value.toLocaleString()}</p>
      <p className="text-sm text-gray-600 mt-1">{label}</p>
    </div>
  );
}

// ── New Ambassador Form (existing, kept inline) ──

interface NewAmbassadorFormProps {
  onCancel: () => void;
  onSuccess: () => void;
}

function NewAmbassadorForm({ onCancel, onSuccess }: NewAmbassadorFormProps) {
  const [formData, setFormData] = useState({
    ambassador_name: '', church: '', pastor: '', ward: '', phone: '', email: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const churches = ['Church A', 'Church B', 'Church C', 'Church D', 'Church E', 'Church F', 'Church G', 'Church H', 'Church I', 'Church J', 'Church K', 'Church L', 'Church M', 'Church N'];

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const trimmedName = formData.ambassador_name.trim();
    if (!trimmedName || trimmedName.split(/\s+/).length < 2) {
      setError('Please enter a first and last name for the ambassador.');
      return;
    }

    const trimmedPhone = formData.phone.trim();
    if (trimmedPhone && !/^\d{10}$/.test(trimmedPhone.replace(/[^\d]/g, ''))) {
      setError('Phone number must be a standard 10-digit US number (e.g. 202-555-0123).');
      return;
    }

    setSubmitting(true);
    try {
      const { error: insertError } = await supabase.from('ambassador_contacts').insert([{
        ambassador_name: trimmedName, church: formData.church,
        pastor: formData.pastor || null, ward: formData.ward || null,
        phone: trimmedPhone || null, email: formData.email,
      }]);
      if (insertError) {
        if (insertError.code === '23505') throw new Error('An ambassador with this email already exists.');
        throw insertError;
      }
      onSuccess();
      logAction({ action_type: 'create_ambassador', status: 'success' });

      try {
        const { data: { session } } = await supabase.auth.getSession();
        const token = session?.access_token;
        if (token) {
          await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/ambassador-webhook`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
              apikey: import.meta.env.VITE_SUPABASE_ANON_KEY,
            },
            body: JSON.stringify({
              event: 'ambassador_created',
              ambassador_name: trimmedName,
              church: formData.church,
              email: formData.email,
            }),
          });
        }
      } catch {
        // Webhook is best-effort; don't block the success flow
      }
    } catch (err) {
      const msg = safeErrorMessage(err, 'Failed to create ambassador');
      setError(msg);
      logAction({ action_type: 'create_ambassador', status: 'error', error_message: msg });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="max-w-2xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <button type="button" onClick={onCancel} className="flex items-center gap-2 text-sm font-medium text-gray-600 hover:text-foreground transition-colors group">
          <span className="w-8 h-8 rounded-lg bg-gray-100 group-hover:bg-gray-200 flex items-center justify-center transition-colors"><ArrowLeft className="w-4 h-4" /></span>
          Go Back
        </button>
        <Link to="/home" className="flex items-center gap-2 text-sm font-medium text-gray-600 hover:text-foreground transition-colors group">
          <span className="w-8 h-8 rounded-lg bg-gray-100 group-hover:bg-gray-200 flex items-center justify-center transition-colors"><Home className="w-4 h-4" /></span>
          Home
        </Link>
      </div>
      <div className="card">
        <h2 className="text-xl font-semibold mb-6 flex items-center gap-2"><UserPlus className="w-5 h-5 text-primary" /> New Ambassador Setup</h2>
        <form onSubmit={handleSubmit} className="space-y-6">
          {error && <div className="bg-red-50 border border-red-200 rounded-lg p-4 text-red-700">{error}</div>}
          <div className="grid md:grid-cols-2 gap-6">
            <div>
              <label className="block font-medium mb-2">Ambassador Name <span className="text-red-500">*</span></label>
              <input type="text" required className="input-field" value={formData.ambassador_name} onChange={e => setFormData(prev => ({ ...prev, ambassador_name: e.target.value }))} placeholder="First and last name" />
              <p className="text-xs text-gray-500 mt-1">Enter both a first and last name.</p>
            </div>
            <div>
              <label className="block font-medium mb-2">Church <span className="text-red-500">*</span></label>
              <select required className="select-field" value={formData.church} onChange={e => setFormData(prev => ({ ...prev, church: e.target.value }))}>
                <option value="">Select a church...</option>
                {churches.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div><label className="block font-medium mb-2">Pastor</label><input type="text" className="input-field" value={formData.pastor} onChange={e => setFormData(prev => ({ ...prev, pastor: e.target.value }))} placeholder="Pastor name (optional)" /></div>
            <div><label className="block font-medium mb-2">Ward</label><input type="text" className="input-field" value={formData.ward} onChange={e => setFormData(prev => ({ ...prev, ward: e.target.value }))} placeholder="Ward (optional)" /></div>
            <div>
              <label className="block font-medium mb-2">Phone</label>
              <input type="tel" className="input-field" value={formData.phone} onChange={e => {
                const digits = e.target.value.replace(/[^\d]/g, '').slice(0, 10);
                let formatted = digits;
                if (digits.length > 6) formatted = `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`;
                else if (digits.length > 3) formatted = `(${digits.slice(0, 3)}) ${digits.slice(3)}`;
                else if (digits.length > 0) formatted = `(${digits}`;
                setFormData(prev => ({ ...prev, phone: formatted }));
              }} placeholder="10-digit number, e.g. (202) 555-0123" />
              <p className="text-xs text-gray-500 mt-1">Enter a 10-digit US phone number. Letters are not allowed.</p>
            </div>
            <div><label className="block font-medium mb-2">Email <span className="text-red-500">*</span></label><input type="email" required className="input-field" value={formData.email} onChange={e => setFormData(prev => ({ ...prev, email: e.target.value }))} placeholder="required" /></div>
          </div>
          <div className="flex gap-4 pt-4">
            <button type="submit" disabled={submitting} className="btn-primary flex items-center gap-2">
              {submitting ? <><div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" /> Saving...</> : 'Save Ambassador'}
            </button>
            <button type="button" onClick={onCancel} className="btn-outline" disabled={submitting}>Cancel</button>
          </div>
        </form>
      </div>
    </div>
  );
}
