import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { supabase, ProgramActivity } from '../lib/supabase';
import { KCSV_LOCATIONS } from '../lib/org';
import { DashboardHeader } from '../components/DashboardHeader';
import { isExecutiveRole } from '../App';
import {
  Building2, MapPin, Activity, Calendar, Users,
  RefreshCw, ChevronRight, Plus, ArrowRight, FolderPlus, BarChart3
} from 'lucide-react';
import { safeErrorMessage } from '../lib/errorMessage';

interface LocationStats {
  activities: number;
  events: number;
  participants: number;
}

export type SetupType = 'program' | 'project' | 'kcsv_location';

export function KCSVLandingPage() {
  const { role, locations: userLocations } = useAuth();
  const isExec = isExecutiveRole(role);
  const [locationStats, setLocationStats] = useState<Record<string, LocationStats>>({});
  const [loading, setLoading] = useState(true);
  const [showSetupModal, setShowSetupModal] = useState<SetupType | null>(null);

  const loadStats = useCallback(async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('program_activities')
        .select('*')
        .eq('program', 'kcsv');

      if (error) throw error;

      const activities = (data || []) as ProgramActivity[];
      const stats: Record<string, LocationStats> = {};

      for (const loc of KCSV_LOCATIONS) {
        const locActivities = activities.filter(a => a.location === loc.slug);
        stats[loc.slug] = {
          activities: locActivities.filter(a => a.entry_type === 'activity').length,
          events: locActivities.filter(a => a.entry_type === 'event').length,
          participants: locActivities.reduce((s, a) => s + a.participants, 0),
        };
      }

      setLocationStats(stats);
    } catch {
      // stats are optional
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStats();
  }, [loadStats]);

  const visibleLocations = isExec
    ? KCSV_LOCATIONS
    : KCSV_LOCATIONS.filter(l => userLocations.includes(l.slug));

  return (
    <div className="min-h-screen bg-background">
      <DashboardHeader
        actions={
          isExec && (
            <div className="flex items-center gap-3">
              <SetupDropdown onSelect={setShowSetupModal} />
              <button
                onClick={loadStats}
                className="flex items-center gap-1.5 text-sm text-slate-300 hover:text-white transition-colors"
              >
                <RefreshCw className="w-4 h-4" />
                <span className="hidden sm:inline">Refresh</span>
              </button>
            </div>
          )
        }
      />

      <div className="max-w-7xl mx-auto px-4 py-8 space-y-8">
        {/* Hero */}
        <div className="bg-gradient-to-r from-secondary to-secondary/80 rounded-2xl px-8 py-10 text-white">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-12 h-12 rounded-xl bg-white/15 border border-white/20 flex items-center justify-center">
              <Building2 className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-2xl font-bold">KCSV Community Village</h1>
              <p className="text-secondary-100 text-sm">Select a location to view its dashboard</p>
            </div>
          </div>
        </div>

        {/* Location Cards */}
        <div>
          <div className="flex items-center gap-3 mb-5">
            <div className="w-1 h-6 bg-secondary rounded-full" />
            <h2 className="text-lg font-bold text-foreground">Locations</h2>
          </div>

          {visibleLocations.length === 0 ? (
            <div className="card text-center py-12">
              <MapPin className="w-10 h-10 text-gray-300 mx-auto mb-3" />
              <p className="text-gray-500">You do not have access to any KCSV locations.</p>
            </div>
          ) : (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {visibleLocations.map(loc => {
                const stats = locationStats[loc.slug] ?? { activities: 0, events: 0, participants: 0 };
                return (
                  <Link
                    key={loc.slug}
                    to={`/dashboard?tab=${loc.slug}`}
                    className="group bg-white rounded-2xl border-2 border-secondary/20 hover:border-secondary/40 p-6 transition-all hover:shadow-lg hover:-translate-y-0.5"
                  >
                    <div className="flex items-start justify-between mb-4">
                      <div className="w-12 h-12 rounded-xl bg-secondary/10 text-secondary flex items-center justify-center">
                        <MapPin className="w-6 h-6" />
                      </div>
                      <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-secondary/10 text-secondary-700">
                        {loc.shortName}
                      </span>
                    </div>
                    <h3 className="font-bold text-foreground mb-1">{loc.name}</h3>
                    <p className="text-sm text-gray-500 mb-4">View activities, events, and reports for this location.</p>

                    {!loading && (
                      <div className="grid grid-cols-3 gap-2 mb-4">
                        <MiniStat icon={<Activity className="w-3.5 h-3.5" />} label="Activities" value={stats.activities} />
                        <MiniStat icon={<Calendar className="w-3.5 h-3.5" />} label="Events" value={stats.events} />
                        <MiniStat icon={<Users className="w-3.5 h-3.5" />} label="People" value={stats.participants} />
                      </div>
                    )}

                    <div className="flex items-center gap-1 text-sm font-semibold text-secondary group-hover:text-secondary-700 transition-colors">
                      Open location <ArrowRight className="w-4 h-4" />
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </div>

        {/* Overview link */}
        <div className="bg-white rounded-2xl border border-gray-100 px-6 py-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="font-semibold text-foreground">Community Village — Overview</p>
            <p className="text-sm text-gray-500">Aggregated analytics across all KCSV locations</p>
          </div>
          <Link
            to="/dashboard?tab=KCSV"
            className="inline-flex items-center gap-2 text-sm font-medium text-secondary border border-secondary/20 bg-secondary/5 hover:bg-secondary/10 px-4 py-2 rounded-lg transition-colors"
          >
            <BarChart3 className="w-4 h-4" />
            View Overview
          </Link>
        </div>
      </div>

      {showSetupModal && (
        <SetupModal
          type={showSetupModal}
          onClose={() => setShowSetupModal(null)}
          onSuccess={() => {
            setShowSetupModal(null);
            loadStats();
          }}
        />
      )}
    </div>
  );
}

function MiniStat({ icon, label, value }: { icon: React.ReactNode; label: string; value: number }) {
  return (
    <div className="bg-gray-50 rounded-lg px-2 py-1.5 text-center">
      <div className="flex items-center justify-center gap-1 text-gray-500 mb-0.5">{icon}</div>
      <p className="text-sm font-bold text-foreground">{value}</p>
      <p className="text-[10px] text-gray-400">{label}</p>
    </div>
  );
}

function SetupDropdown({ onSelect }: { onSelect: (type: SetupType) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="relative">
      <button
        onClick={() => setOpen(v => !v)}
        className="flex items-center gap-1.5 text-sm text-slate-300 hover:text-white transition-colors"
      >
        <Plus className="w-4 h-4" />
        <span className="hidden sm:inline">Add New</span>
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="absolute right-0 top-full mt-2 z-50 bg-white rounded-xl shadow-xl border border-gray-100 py-2 w-56">
            <button
              onClick={() => { onSelect('program'); setOpen(false); }}
              className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-50 transition-colors"
            >
              <FolderPlus className="w-4 h-4 text-primary" />
              New Program
            </button>
            <button
              onClick={() => { onSelect('project'); setOpen(false); }}
              className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-50 transition-colors"
            >
              <Plus className="w-4 h-4 text-secondary" />
              New Project
            </button>
            <button
              onClick={() => { onSelect('kcsv_location'); setOpen(false); }}
              className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-50 transition-colors"
            >
              <MapPin className="w-4 h-4 text-accent" />
              New KCSV Location
            </button>
          </div>
        </>
      )}
    </div>
  );
}

export interface SetupModalProps {
  type: SetupType;
  onClose: () => void;
  onSuccess: () => void;
}

export function SetupModal({ type, onClose, onSuccess }: SetupModalProps) {
  const [programs, setPrograms] = useState<{ slug: string; name: string }[]>([]);
  const [formData, setFormData] = useState({
    slug: '',
    name: '',
    short_name: '',
    description: '',
    program_slug: '',
    abbreviation: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    supabase
      .from('program_catalog')
      .select('slug, name')
      .eq('status', 'active')
      .order('name')
      .then(({ data }) => {
        if (data) setPrograms(data);
      });
  }, []);

  const titles: Record<SetupType, string> = {
    program: 'Add New Program',
    project: 'Add New Project',
    kcsv_location: 'Add New KCSV Location',
  };

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    try {
      let rpcName: string;
      let params: Record<string, unknown>;

      if (type === 'program') {
        rpcName = 'create_program_setup';
        params = { p_slug: formData.slug, p_name: formData.name, p_short_name: formData.short_name, p_description: formData.description || null };
      } else if (type === 'project') {
        rpcName = 'create_project_setup';
        params = { p_program_slug: formData.program_slug, p_slug: formData.slug, p_name: formData.name, p_description: formData.description || null };
      } else {
        rpcName = 'create_kcsv_location_setup';
        params = { p_slug: formData.slug, p_name: formData.name, p_abbreviation: formData.abbreviation, p_description: formData.description || null };
      }

      const { error: rpcError } = await supabase.rpc(rpcName, params);
      if (rpcError) throw rpcError;
      onSuccess();
    } catch (err) {
      setError(safeErrorMessage(err, 'Failed to create. Please try again.'));
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4">
      <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
          <h2 className="text-lg font-semibold text-foreground">{titles[type]}</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 transition-colors">
            <ChevronRight className="w-5 h-5 rotate-90" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="px-6 py-5 space-y-5">
          {error && (
            <div className="bg-red-50 border border-red-200 rounded-lg p-3 text-red-700 text-sm">{error}</div>
          )}

          {type === 'project' && (
            <div>
              <label className="block font-medium text-sm mb-2">Parent Program <span className="text-red-500">*</span></label>
              <select
                required
                className="select-field"
                value={formData.program_slug}
                onChange={e => setFormData(prev => ({ ...prev, program_slug: e.target.value }))}
              >
                <option value="">Select program... (required)</option>
                {programs.map(p => (
                  <option key={p.slug} value={p.slug}>{p.name}</option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block font-medium text-sm mb-2">
                {type === 'kcsv_location' ? 'Location Slug' : 'Slug'} <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                required
                className="input-field"
                value={formData.slug}
                onChange={e => setFormData(prev => ({ ...prev, slug: e.target.value.toLowerCase() }))}
                placeholder={type === 'kcsv_location' ? 'kcsv-newarea' : 'new-program'}
              />
              <p className="text-xs text-gray-400 mt-1">Lowercase, hyphen-separated</p>
            </div>

            <div>
              <label className="block font-medium text-sm mb-2">
                {type === 'kcsv_location' ? 'Abbreviation' : 'Short Name'} <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                required
                className="input-field"
                value={type === 'kcsv_location' ? formData.abbreviation : formData.short_name}
                onChange={e => type === 'kcsv_location'
                  ? setFormData(prev => ({ ...prev, abbreviation: e.target.value }))
                  : setFormData(prev => ({ ...prev, short_name: e.target.value }))
                }
                placeholder={type === 'kcsv_location' ? 'KCSV-NA' : 'Short name'}
              />
            </div>
          </div>

          <div>
            <label className="block font-medium text-sm mb-2">Full Name <span className="text-red-500">*</span></label>
            <input
              type="text"
              required
              className="input-field"
              value={formData.name}
              onChange={e => setFormData(prev => ({ ...prev, name: e.target.value }))}
              placeholder="required"
            />
          </div>

          <div>
            <label className="block font-medium text-sm mb-2">Description</label>
            <textarea
              className="input-field min-h-[60px]"
              value={formData.description}
              onChange={e => setFormData(prev => ({ ...prev, description: e.target.value }))}
              placeholder="Brief description (optional)"
            />
          </div>

          <div className="flex gap-3 pt-2">
            <button type="submit" disabled={submitting} className="btn-primary flex items-center gap-2">
              {submitting ? (
                <>
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  Creating...
                </>
              ) : (
                'Create'
              )}
            </button>
            <button type="button" onClick={onClose} className="btn-outline" disabled={submitting}>
              Cancel
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
