import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { supabase, ServiceCategory, OnTheGoActivity, Participant, ServiceEntry, RIDE_TYPES, TRIP_TYPES } from '../lib/supabase';
import { logAction } from '../lib/logAction';
import {
  Smartphone, ArrowLeft, Calendar, Users, Car, Heart, UserPlus,
  LogOut, Check, X, AlertCircle, Plus, Clock
} from 'lucide-react';
import { safeErrorMessage } from '../lib/errorMessage';

type Screen = 'home' | 'newService' | 'newEvent' | 'newActivity' | 'addGuest' | 'newMember';

interface KCSVLocation {
  id: string;
  slug: string;
  name: string;
  abbreviation: string;
}

export function OnTheGoPage() {
  const { user, profile, signOut } = useAuth();
  const navigate = useNavigate();
  const [screen, setScreen] = useState<Screen>('home');
  const [categories, setCategories] = useState<ServiceCategory[]>([]);
  const [activities, setActivities] = useState<OnTheGoActivity[]>([]);
  const [locations, setLocations] = useState<KCSVLocation[]>([]);
  const [selectedLocation, setSelectedLocation] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadInitialData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [catRes, actRes, locRes] = await Promise.all([
        supabase.from('service_categories').select('*').order('name'),
        supabase.from('activities').select('*').eq('active', true).order('name'),
        supabase.from('kcsv_locations').select('id, slug, name, abbreviation').order('name'),
      ]);

      if (catRes.error) throw catRes.error;
      if (actRes.error) throw actRes.error;
      if (locRes.error) throw locRes.error;

      setCategories(catRes.data || []);
      setActivities(actRes.data || []);
      setLocations(locRes.data || []);
    } catch (err) {
      setError(safeErrorMessage(err, 'Failed to load data'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!profile?.onTheGoTag) return;
    loadInitialData();
  }, [profile?.onTheGoTag, loadInitialData]);

  useEffect(() => {
    if (locations.length === 1 && selectedLocation === '') {
      setSelectedLocation(locations[0].id);
    }
  }, [locations, selectedLocation]);

  // Access gate
  if (!profile?.onTheGoTag) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center px-6">
        <div className="text-center max-w-sm">
          <div className="w-16 h-16 rounded-2xl bg-slate-800 flex items-center justify-center mx-auto mb-5">
            <Smartphone className="w-8 h-8 text-slate-500" />
          </div>
          <h1 className="text-xl font-bold text-white mb-2">Access Required</h1>
          <p className="text-sm text-slate-400 mb-6">
            You don't have access to the On-the-Go app. Ask a Founder, Executive, Admin, or Coordinator with admin tag to enable it for your account.
          </p>
          <button
            onClick={() => navigate('/home')}
            className="w-full bg-slate-700 text-white font-medium py-3 rounded-xl hover:bg-slate-600 transition-colors"
          >
            Back to Home
          </button>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center">
        <div className="text-slate-400 flex items-center gap-2">
          <div className="w-5 h-5 border-2 border-slate-500 border-t-transparent rounded-full animate-spin" />
          Loading...
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center px-6">
        <div className="text-center max-w-sm">
          <AlertCircle className="w-12 h-12 text-red-400 mx-auto mb-4" />
          <p className="text-red-400 text-sm mb-4">{error}</p>
          <button onClick={loadInitialData} className="bg-slate-700 text-white px-5 py-2.5 rounded-xl text-sm font-medium hover:bg-slate-600 transition-colors">
            Retry
          </button>
        </div>
      </div>
    );
  }

  const todayStr = new Date().toLocaleDateString('en-US', {
    weekday: 'long', year: 'numeric', month: 'long', day: 'numeric',
  });

  async function handleSignOut() {
    await signOut();
    navigate('/');
  }

  // ── Screen routing ──

  if (screen === 'newService') {
    return (
      <NewServiceScreen
        categories={categories}
        activities={activities}
        locations={locations}
        selectedLocation={selectedLocation}
        onBack={() => setScreen('home')}
        onSuccess={() => setScreen('home')}
      />
    );
  }

  if (screen === 'newEvent') {
    return (
      <NewEventScreen
        categories={categories}
        activities={activities}
        locations={locations}
        selectedLocation={selectedLocation}
        onBack={() => setScreen('home')}
        onSuccess={() => setScreen('home')}
      />
    );
  }

  if (screen === 'newActivity') {
    return (
      <NewActivityScreen
        categories={categories}
        activities={activities}
        locations={locations}
        selectedLocation={selectedLocation}
        onBack={() => setScreen('home')}
        onSuccess={() => setScreen('home')}
      />
    );
  }

  if (screen === 'newMember') {
    return (
      <NewMemberScreen
        locations={locations}
        onBack={() => setScreen('home')}
        onSuccess={() => setScreen('home')}
      />
    );
  }

  // ── Home Screen ──
  return (
    <div className="min-h-screen bg-slate-900">
      {/* Header */}
      <div className="bg-slate-800 px-5 py-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Smartphone className="w-5 h-5 text-yellow-400" />
          <span className="text-white font-bold text-sm">KCSV On-the-Go</span>
        </div>
        <button
          onClick={handleSignOut}
          className="flex items-center gap-1.5 text-slate-400 hover:text-white transition-colors text-sm"
        >
          <LogOut className="w-4 h-4" />
          <span className="hidden sm:inline">Logout</span>
        </button>
      </div>

      <div className="px-5 py-6 space-y-6 max-w-md mx-auto">
        {/* Date */}
        <div className="text-center">
          <div className="flex items-center justify-center gap-2 text-slate-400 text-sm mb-1">
            <Calendar className="w-4 h-4" />
            {todayStr}
          </div>
          <p className="text-white text-lg font-semibold">
            Welcome, {profile?.fullName || user?.email}
          </p>
        </div>

        {/* Location selector */}
        {locations.length > 1 && (
          <div>
            <label htmlFor="onthego-location" className="block text-slate-400 text-xs font-medium mb-2 uppercase tracking-wide">
              Location
            </label>
            <select
              id="onthego-location"
              value={selectedLocation}
              onChange={e => setSelectedLocation(e.target.value)}
              className="w-full bg-slate-800 text-white border border-slate-700 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-yellow-400"
            >
              <option value="">Choose a location...</option>
              {locations.map(loc => (
                <option key={loc.id} value={loc.id}>{loc.name}</option>
              ))}
            </select>
          </div>
        )}

        {/* Action buttons */}
        <div className="space-y-3">
          <OnTheGoButton
            icon={<UserPlus className="w-6 h-6" />}
            label="New Member"
            subtitle="Create member profile"
            color="amber"
            onClick={() => setScreen('newMember')}
          />
          <OnTheGoButton
            icon={<Car className="w-6 h-6" />}
            label="New Service"
            subtitle="Transportation entry"
            color="blue"
            onClick={() => setScreen('newService')}
          />
          <OnTheGoButton
            icon={<Heart className="w-6 h-6" />}
            label="New Event"
            subtitle="Health Promotion"
            color="rose"
            onClick={() => setScreen('newEvent')}
          />
          <OnTheGoButton
            icon={<Users className="w-6 h-6" />}
            label="New Activity"
            subtitle="Socialization"
            color="green"
            onClick={() => setScreen('newActivity')}
          />
        </div>

        {/* Recent entries */}
        <RecentEntries />
      </div>
    </div>
  );
}

// ── On-the-Go Button ──

interface OnTheGoButtonProps {
  icon: React.ReactNode;
  label: string;
  subtitle: string;
  color: 'blue' | 'rose' | 'green' | 'amber';
  onClick: () => void;
}

function OnTheGoButton({ icon, label, subtitle, color, onClick }: OnTheGoButtonProps) {
  const colors: Record<string, string> = {
    blue: 'bg-blue-500/10 text-blue-400 border-blue-500/20',
    rose: 'bg-rose-500/10 text-rose-400 border-rose-500/20',
    green: 'bg-green-500/10 text-green-400 border-green-500/20',
    amber: 'bg-amber-500/10 text-amber-400 border-amber-500/20',
  };
  return (
    <button
      onClick={onClick}
      className={`w-full flex items-center gap-4 p-4 rounded-2xl border transition-all active:scale-[0.98] hover:bg-slate-800 ${colors[color]}`}
    >
      <div className="w-12 h-12 rounded-xl bg-slate-800 flex items-center justify-center flex-shrink-0">
        {icon}
      </div>
      <div className="text-left flex-1">
        <p className="text-white font-semibold text-base">{label}</p>
        <p className="text-slate-400 text-sm">{subtitle}</p>
      </div>
      <Plus className="w-5 h-5 text-slate-500" />
    </button>
  );
}

// ── Recent Entries ──

function RecentEntries() {
  const [entries, setEntries] = useState<ServiceEntry[]>([]);
  const [participants, setParticipants] = useState<Map<string, Participant>>(new Map());

  useEffect(() => {
    loadEntries();
  }, []);

  async function loadEntries() {
    try {
      const { data, error } = await supabase
        .from('service_entries')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(5);

      if (error) throw error;
      const typed = (data || []) as ServiceEntry[];
      setEntries(typed);

      if (typed.length > 0) {
        const ids = [...new Set(typed.map(e => e.participant_id))];
        const { data: parts } = await supabase
          .from('participants')
          .select('*')
          .in('id', ids);
        const map = new Map<string, Participant>();
        for (const p of (parts || []) as Participant[]) {
          map.set(p.id, p);
        }
        setParticipants(map);
      }
    } catch (err) {
      console.warn('Failed to load recent entries:', err);
    }
  }

  if (entries.length === 0) {
    return (
      <div className="text-center py-8">
        <Clock className="w-10 h-10 text-slate-700 mx-auto mb-2" />
        <p className="text-slate-500 text-sm">No entries yet. Tap a button above to get started.</p>
      </div>
    );
  }

  return (
    <div>
      <h3 className="text-slate-400 text-xs font-medium mb-3 uppercase tracking-wide">Recent Entries</h3>
      <div className="space-y-2">
        {entries.map(entry => {
          const p = participants.get(entry.participant_id);
          const name = p ? `${p.first_name} ${p.last_name}` : 'Unknown';
          const statusColor = entry.status === 'pending' ? 'bg-yellow-500/20 text-yellow-400'
            : entry.status === 'approved' ? 'bg-green-500/20 text-green-400'
            : 'bg-red-500/20 text-red-400';
          return (
            <div key={entry.id} className="flex items-center justify-between bg-slate-800 rounded-xl px-4 py-3">
              <div className="min-w-0">
                <p className="text-white text-sm font-medium truncate">{name}</p>
                <p className="text-slate-500 text-xs">{new Date(entry.service_date).toLocaleDateString()}</p>
              </div>
              <span className={`text-xs font-semibold px-2 py-1 rounded-full ${statusColor} flex-shrink-0`}>
                {entry.status}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ── Shared: Screen Header ──

function ScreenHeader({ title, onBack }: { title: string; onBack: () => void }) {
  return (
    <div className="bg-slate-800 px-5 py-4 flex items-center gap-3">
      <button
        onClick={onBack}
        className="flex items-center justify-center w-9 h-9 rounded-lg text-slate-300 hover:text-white hover:bg-slate-700 transition-colors"
        aria-label="Back"
      >
        <ArrowLeft className="w-5 h-5" />
      </button>
      <h2 className="text-white font-bold text-base">{title}</h2>
    </div>
  );
}

// ── Shared: Error Banner ──

function ErrorBanner({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <div className="bg-red-500/10 border border-red-500/20 rounded-xl px-4 py-3 text-red-400 text-sm flex items-start gap-2">
      <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
      {message}
    </div>
  );
}

// ── Shared: Submit Button ──

function SubmitButton({ label, submitting, disabled }: { label: string; submitting: boolean; disabled: boolean }) {
  return (
    <button
      type="submit"
      disabled={submitting || disabled}
      className="w-full bg-yellow-400 text-slate-900 font-bold py-4 rounded-xl transition-all active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed hover:bg-yellow-300"
    >
      {submitting ? (
        <span className="flex items-center justify-center gap-2">
          <div className="w-5 h-5 border-2 border-slate-900 border-t-transparent rounded-full animate-spin" />
          Submitting...
        </span>
      ) : label}
    </button>
  );
}

// ── Shared: Date Input ──

function DateInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div>
      <label htmlFor="service-date" className="block text-slate-400 text-xs font-medium mb-2 uppercase tracking-wide">Service Date</label>
      <input
        id="service-date"
        type="date"
        value={value}
        onChange={e => onChange(e.target.value)}
        className="w-full bg-slate-800 text-white border border-slate-700 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-yellow-400"
      />
    </div>
  );
}

// ── Shared: Location Picker ──

function LocationPicker({ locations, value, onChange }: { locations: KCSVLocation[]; value: string; onChange: (v: string) => void }) {
  return (
    <div>
      <label htmlFor="location-select" className="block text-slate-400 text-xs font-medium mb-2 uppercase tracking-wide">Location</label>
      <select
        id="location-select"
        value={value}
        onChange={e => onChange(e.target.value)}
        className="w-full bg-slate-800 text-white border border-slate-700 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-yellow-400"
      >
        <option value="">Choose a location...</option>
        {locations.map(loc => (
          <option key={loc.id} value={loc.id}>{loc.name}</option>
        ))}
      </select>
    </div>
  );
}

// ── Member Picker (shared dropdown) ──

interface MemberPickerProps {
  onSelected: (p: Participant) => void;
  selected: Participant | null;
}

function MemberPicker({ onSelected, selected }: MemberPickerProps) {
  const [allParticipants, setAllParticipants] = useState<Participant[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAddForm, setShowAddForm] = useState<'member' | 'guest' | null>(null);
  const [addForm, setAddForm] = useState({ first_name: '', last_name: '', phone: '', email: '' });
  const [adding, setAdding] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);
  const [duplicate, setDuplicate] = useState<Participant | null>(null);

  useEffect(() => {
    loadParticipants();
  }, []);

  async function loadParticipants() {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('participants')
        .select('*')
        .order('first_name, last_name');
      if (error) throw error;
      setAllParticipants((data || []) as Participant[]);
    } catch (err) {
      console.warn('Failed to load participants:', err);
    } finally {
      setLoading(false);
    }
  }

  async function checkDuplicate(first: string, last: string, phone: string, email: string): Promise<Participant | null> {
    const matchPromises: Promise<{ data: Participant[] | null }>[] = [];
    if (phone.trim()) {
      matchPromises.push(
        Promise.resolve(
          supabase
            .from('participants')
            .select('*')
            .eq('first_name', first)
            .eq('last_name', last)
            .eq('phone', phone)
            .then(({ data, error }) => {
              if (error) console.warn('Phone dup check failed:', error.message);
              return { data: data as Participant[] | null };
            })
        )
      );
    }
    if (email.trim()) {
      matchPromises.push(
        Promise.resolve(
          supabase
            .from('participants')
            .select('*')
            .eq('first_name', first)
            .eq('last_name', last)
            .eq('email', email)
            .then(({ data, error }) => {
              if (error) console.warn('Email dup check failed:', error.message);
              return { data: data as Participant[] | null };
            })
        )
      );
    }
    const matchResults = await Promise.all(matchPromises);
    const allMatches = matchResults.flatMap(r => r.data || []);
    return allMatches.length > 0 ? allMatches[0] : null;
  }

  async function handleAddParticipant(e: React.FormEvent) {
    e.preventDefault();
    setAddError(null);
    setDuplicate(null);

    if (!addForm.first_name.trim() || !addForm.last_name.trim()) {
      setAddError('First and last name are required.');
      return;
    }
    if (!addForm.phone.trim() && !addForm.email.trim()) {
      setAddError('Enter a phone number or email so we can check for an existing record.');
      return;
    }

    const dup = await checkDuplicate(addForm.first_name.trim(), addForm.last_name.trim(), addForm.phone.trim(), addForm.email.trim());
    if (dup) {
      setDuplicate(dup);
      setAddError(`A matching ${dup.participant_type} already exists — select them instead of creating a new record.`);
      return;
    }

    setAdding(true);
    try {
      const { data: userData } = await supabase.auth.getUser();
      const { data, error } = await supabase
        .from('participants')
        .insert([{
          participant_type: showAddForm,
          first_name: addForm.first_name.trim(),
          last_name: addForm.last_name.trim(),
          phone: addForm.phone.trim() || null,
          email: addForm.email.trim() || null,
          created_by: userData.user?.id,
        }])
        .select('*')
        .single();

      if (error) throw error;
      await loadParticipants();
      onSelected(data as Participant);
      setShowAddForm(null);
      setAddForm({ first_name: '', last_name: '', phone: '', email: '' });
    } catch (err) {
      setAddError(safeErrorMessage(err, `Failed to add ${showAddForm}`));
    } finally {
      setAdding(false);
    }
  }

  if (selected) {
    return (
      <div>
        <label className="block text-slate-400 text-xs font-medium mb-2 uppercase tracking-wide">Member</label>
        <div className="flex items-center justify-between bg-slate-800 rounded-xl px-4 py-3">
          <div className="min-w-0">
            <p className="text-white text-sm font-medium truncate">
              {selected.first_name} {selected.last_name}
            </p>
            <p className="text-slate-500 text-xs capitalize">
              {selected.participant_type}
              {selected.guest_participant_id && ` · ${selected.guest_participant_id}`}
            </p>
          </div>
          <button
            onClick={() => onSelected(null as unknown as Participant)}
            className="text-slate-400 hover:text-white transition-colors flex-shrink-0"
            aria-label="Clear member selection"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div>
      <label htmlFor="member-select" className="block text-slate-400 text-xs font-medium mb-2 uppercase tracking-wide">Member</label>
      {loading ? (
        <div className="text-slate-500 text-sm py-3">Loading members...</div>
      ) : (
        <select
          id="member-select"
          value=""
          onChange={e => {
            const p = allParticipants.find(p => p.id === e.target.value);
            if (p) onSelected(p);
          }}
          className="w-full bg-slate-800 text-white border border-slate-700 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-yellow-400"
        >
          <option value="">Select a member...</option>
          {allParticipants.map(p => (
            <option key={p.id} value={p.id}>
              {p.first_name} {p.last_name} ({p.participant_type})
            </option>
          ))}
        </select>
      )}

      {/* Duplicate warning */}
      {duplicate && (
        <div className="mt-2 bg-yellow-500/10 border border-yellow-500/20 rounded-lg px-3 py-2">
          <p className="text-yellow-400 text-xs mb-2">A matching participant already exists:</p>
          <button
            onClick={() => { onSelected(duplicate); setShowAddForm(null); setDuplicate(null); setAddError(null); }}
            className="flex items-center justify-between w-full bg-slate-700 hover:bg-slate-600 rounded-lg px-3 py-2 transition-colors"
          >
            <span className="text-white text-sm">{duplicate.first_name} {duplicate.last_name}</span>
            <span className="text-yellow-400 text-xs">Select</span>
          </button>
        </div>
      )}

      <ErrorBanner message={addError} />

      {/* Add New Member / Add Guest buttons */}
      {!showAddForm && (
        <div className="flex gap-2 mt-2">
          <button
            onClick={() => { setShowAddForm('member'); setAddError(null); setDuplicate(null); }}
            className="flex-1 flex items-center justify-center gap-2 border border-dashed border-slate-600 text-slate-400 hover:text-white hover:border-slate-500 rounded-xl py-3 text-sm font-medium transition-colors"
          >
            <UserPlus className="w-4 h-4" />
            Add Member
          </button>
          <button
            onClick={() => { setShowAddForm('guest'); setAddError(null); setDuplicate(null); }}
            className="flex-1 flex items-center justify-center gap-2 border border-dashed border-slate-600 text-slate-400 hover:text-white hover:border-slate-500 rounded-xl py-3 text-sm font-medium transition-colors"
          >
            <Plus className="w-4 h-4" />
            Add Guest
          </button>
        </div>
      )}

      {/* Add Member/Guest Form */}
      {showAddForm && (
        <div className="mt-2 bg-slate-800 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-white text-sm font-semibold">
              New {showAddForm === 'member' ? 'Member' : 'Guest'} Profile
            </p>
            <button
              onClick={() => { setShowAddForm(null); setAddError(null); setDuplicate(null); }}
              className="text-slate-400 hover:text-white"
              aria-label="Close add form"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <form onSubmit={handleAddParticipant} className="space-y-3">
            <div>
              <label htmlFor="add-first-name" className="block text-slate-400 text-xs mb-1">First name *</label>
              <input
                id="add-first-name"
                type="text"
                value={addForm.first_name}
                onChange={e => setAddForm(prev => ({ ...prev, first_name: e.target.value }))}
                className="w-full bg-slate-700 text-white border border-slate-600 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:border-yellow-400"
              />
            </div>
            <div>
              <label htmlFor="add-last-name" className="block text-slate-400 text-xs mb-1">Last name *</label>
              <input
                id="add-last-name"
                type="text"
                value={addForm.last_name}
                onChange={e => setAddForm(prev => ({ ...prev, last_name: e.target.value }))}
                className="w-full bg-slate-700 text-white border border-slate-600 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:border-yellow-400"
              />
            </div>
            <div>
              <label htmlFor="add-phone" className="block text-slate-400 text-xs mb-1">Phone</label>
              <input
                id="add-phone"
                type="tel"
                value={addForm.phone}
                onChange={e => setAddForm(prev => ({ ...prev, phone: e.target.value }))}
                className="w-full bg-slate-700 text-white border border-slate-600 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:border-yellow-400"
              />
            </div>
            <div>
              <label htmlFor="add-email" className="block text-slate-400 text-xs mb-1">Email</label>
              <input
                id="add-email"
                type="email"
                value={addForm.email}
                onChange={e => setAddForm(prev => ({ ...prev, email: e.target.value }))}
                className="w-full bg-slate-700 text-white border border-slate-600 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:border-yellow-400"
              />
            </div>
            <p className="text-slate-500 text-xs">At least one of phone or email is required.</p>
            <button
              type="submit"
              disabled={adding}
              className="w-full bg-yellow-400 text-slate-900 font-semibold py-2.5 rounded-lg text-sm disabled:opacity-50"
            >
              {adding ? 'Adding...' : `Add ${showAddForm === 'member' ? 'Member' : 'Guest'}`}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}

// ── New Member Profile Screen ──

interface NewMemberScreenProps {
  locations: KCSVLocation[];
  onBack: () => void;
  onSuccess: () => void;
}

function NewMemberScreen({ locations, onBack, onSuccess }: NewMemberScreenProps) {
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [primaryLocationId, setPrimaryLocationId] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!firstName.trim() || !lastName.trim()) {
      setError('First and last name are required.');
      return;
    }
    if (!phone.trim() && !email.trim()) {
      setError('Enter a phone number or email so we can check for an existing record.');
      return;
    }

    setSubmitting(true);
    try {
      const dupCheckPromises: Promise<{ data: Participant[] | null }>[] = [];
      if (phone.trim()) {
        dupCheckPromises.push(
          Promise.resolve(
            supabase
              .from('participants')
              .select('*')
              .eq('first_name', firstName.trim())
              .eq('last_name', lastName.trim())
              .eq('phone', phone.trim())
              .then(({ data, error }) => {
                if (error) console.warn('Phone dup check failed:', error.message);
                return { data: data as Participant[] | null };
              })
          )
        );
      }
      if (email.trim()) {
        dupCheckPromises.push(
          Promise.resolve(
            supabase
              .from('participants')
              .select('*')
              .eq('first_name', firstName.trim())
              .eq('last_name', lastName.trim())
              .eq('email', email.trim())
              .then(({ data, error }) => {
                if (error) console.warn('Email dup check failed:', error.message);
                return { data: data as Participant[] | null };
              })
          )
        );
      }
      const dupResults = await Promise.all(dupCheckPromises);
      const allMatches = dupResults.flatMap(r => r.data || []);
      if (allMatches.length > 0) {
        setError('A participant with this name and phone/email already exists.');
        return;
      }

      const { data: userData } = await supabase.auth.getUser();
      const { error: insertError } = await supabase.from('participants').insert([{
        participant_type: 'member',
        first_name: firstName.trim(),
        last_name: lastName.trim(),
        phone: phone.trim() || null,
        email: email.trim() || null,
        primary_location_id: primaryLocationId || null,
        created_by: userData.user?.id,
      }]);

      if (insertError) throw insertError;
      setSuccess(true);
      logAction({ action_type: 'onthego_member_created', status: 'success', detail: { first_name: firstName, last_name: lastName } });
      setTimeout(() => onSuccess(), 1500);
    } catch (err) {
      const msg = safeErrorMessage(err, 'Failed to create member');
      setError(msg);
      logAction({ action_type: 'onthego_member_created', status: 'error', error_message: msg });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-900">
      <ScreenHeader title="New Member Profile" onBack={onBack} />
      <form onSubmit={handleSubmit} className="px-5 py-6 space-y-5 max-w-md mx-auto">
        <ErrorBanner message={error} />

        {success && (
          <div className="bg-green-500/10 border border-green-500/20 rounded-xl px-4 py-3 text-green-400 text-sm flex items-center gap-2">
            <Check className="w-4 h-4" />
            Member profile created successfully!
          </div>
        )}

        <div>
          <label htmlFor="new-member-first" className="block text-slate-400 text-xs font-medium mb-2 uppercase tracking-wide">First Name *</label>
          <input
            id="new-member-first"
            type="text"
            value={firstName}
            onChange={e => setFirstName(e.target.value)}
            className="w-full bg-slate-800 text-white border border-slate-700 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-yellow-400"
            required
          />
        </div>

        <div>
          <label htmlFor="new-member-last" className="block text-slate-400 text-xs font-medium mb-2 uppercase tracking-wide">Last Name *</label>
          <input
            id="new-member-last"
            type="text"
            value={lastName}
            onChange={e => setLastName(e.target.value)}
            className="w-full bg-slate-800 text-white border border-slate-700 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-yellow-400"
            required
          />
        </div>

        <div>
          <label htmlFor="new-member-phone" className="block text-slate-400 text-xs font-medium mb-2 uppercase tracking-wide">Phone</label>
          <input
            id="new-member-phone"
            type="tel"
            value={phone}
            onChange={e => setPhone(e.target.value)}
            className="w-full bg-slate-800 text-white border border-slate-700 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-yellow-400"
          />
          <p className="text-slate-500 text-xs mt-1">Enter a phone number or email (or both).</p>
        </div>

        <div>
          <label htmlFor="new-member-email" className="block text-slate-400 text-xs font-medium mb-2 uppercase tracking-wide">Email</label>
          <input
            id="new-member-email"
            type="email"
            value={email}
            onChange={e => setEmail(e.target.value)}
            className="w-full bg-slate-800 text-white border border-slate-700 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-yellow-400"
          />
        </div>

        <div>
          <label htmlFor="new-member-location" className="block text-slate-400 text-xs font-medium mb-2 uppercase tracking-wide">Primary Location</label>
          <select
            id="new-member-location"
            value={primaryLocationId}
            onChange={e => setPrimaryLocationId(e.target.value)}
            className="w-full bg-slate-800 text-white border border-slate-700 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-yellow-400"
          >
            <option value="">No primary location</option>
            {locations.map(loc => (
              <option key={loc.id} value={loc.id}>{loc.name}</option>
            ))}
          </select>
        </div>

        <SubmitButton label="Create Member Profile" submitting={submitting} disabled={false} />
      </form>
    </div>
  );
}

// ── New Service (Transportation) ──

interface NewServiceScreenProps {
  categories: ServiceCategory[];
  activities: OnTheGoActivity[];
  locations: KCSVLocation[];
  selectedLocation: string;
  onBack: () => void;
  onSuccess: () => void;
}

function NewServiceScreen({ categories, activities, locations, selectedLocation, onBack, onSuccess }: NewServiceScreenProps) {
  const [participant, setParticipant] = useState<Participant | null>(null);
  const [rideType, setRideType] = useState('');
  const [tripType, setTripType] = useState('');
  const [serviceType, setServiceType] = useState('');
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [locationId, setLocationId] = useState(selectedLocation);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const transportCategory = categories.find(c => c.name === 'Transportation');
  const transportActivities = activities.filter(a => a.service_category_id === transportCategory?.id);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!participant) { setError('Select a member or guest participant, or add a new one.'); return; }
    if (!locationId) { setError('Choose a location.'); return; }
    if (!rideType) { setError('Select a ride type.'); return; }
    if (!tripType) { setError('Select one-way or round trip.'); return; }
    if (!serviceType) { setError('Select a service type.'); return; }
    if (!date) { setError('Choose a date.'); return; }

    setSubmitting(true);
    try {
      const activityId = transportActivities.find(a => a.name === serviceType)?.id;
      if (!activityId) {
        setError('Could not find the selected service type. Please refresh and try again.');
        return;
      }

      const { error: insertError } = await supabase.from('service_entries').insert([{
        participant_id: participant.id,
        location_id: locationId,
        activity_id: activityId,
        service_date: date,
        ride_type: rideType,
        trip_type: tripType,
        service_type: serviceType,
        status: 'pending',
      }]);

      if (insertError) throw insertError;
      onSuccess();
      logAction({ action_type: 'onthego_service_entry', status: 'success', detail: { service_type: 'transportation' } });
    } catch (err) {
      const msg = safeErrorMessage(err, 'Failed to submit entry');
      setError(msg);
      logAction({ action_type: 'onthego_service_entry', status: 'error', error_message: msg, detail: { service_type: 'transportation' } });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-900">
      <ScreenHeader title="New Service — Transportation" onBack={onBack} />
      <form onSubmit={handleSubmit} className="px-5 py-6 space-y-5 max-w-md mx-auto">
        <ErrorBanner message={error} />

        <MemberPicker onSelected={setParticipant} selected={participant} />

        <div>
          <label className="block text-slate-400 text-xs font-medium mb-2 uppercase tracking-wide">Ride Type</label>
          <div className="grid grid-cols-1 gap-2">
            {RIDE_TYPES.map(rt => (
              <button
                key={rt}
                type="button"
                onClick={() => setRideType(rt)}
                className={`flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium transition-all ${
                  rideType === rt
                    ? 'bg-yellow-400 text-slate-900'
                    : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
              >
                {rideType === rt ? <Check className="w-4 h-4" /> : <div className="w-4 h-4 rounded-full border-2 border-slate-600" />}
                {rt}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="block text-slate-400 text-xs font-medium mb-2 uppercase tracking-wide">Trip Type</label>
          <div className="grid grid-cols-2 gap-2">
            {TRIP_TYPES.map(tt => (
              <button
                key={tt}
                type="button"
                onClick={() => setTripType(tt)}
                className={`flex items-center justify-center gap-2 px-4 py-3 rounded-xl text-sm font-medium transition-all ${
                  tripType === tt
                    ? 'bg-yellow-400 text-slate-900'
                    : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
              >
                {tripType === tt && <Check className="w-4 h-4" />}
                {tt}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label htmlFor="service-type-select" className="block text-slate-400 text-xs font-medium mb-2 uppercase tracking-wide">Service Type</label>
          <select
            id="service-type-select"
            value={serviceType}
            onChange={e => setServiceType(e.target.value)}
            className="w-full bg-slate-800 text-white border border-slate-700 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-yellow-400"
          >
            <option value="">Select a service type...</option>
            {transportActivities.map(a => (
              <option key={a.id} value={a.name}>{a.name}</option>
            ))}
          </select>
        </div>

        <LocationPicker locations={locations} value={locationId} onChange={setLocationId} />
        <DateInput value={date} onChange={setDate} />
        <SubmitButton label="Submit Service Entry" submitting={submitting} disabled={false} />
      </form>
    </div>
  );
}

// ── New Event (Health Promotion) ──

function NewEventScreen({ categories, activities, locations, selectedLocation, onBack, onSuccess }: NewServiceScreenProps) {
  const [participant, setParticipant] = useState<Participant | null>(null);
  const [activityName, setActivityName] = useState('');
  const [unitCount, setUnitCount] = useState('');
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [locationId, setLocationId] = useState(selectedLocation);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const healthCat = categories.find(c => c.name === 'Health Promotion Non-Evidence Based');
  const healthActivities = activities.filter(a => a.service_category_id === healthCat?.id);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!participant) { setError('Select a member or guest participant, or add a new one.'); return; }
    if (!locationId) { setError('Choose a location.'); return; }
    if (!activityName) { setError('Select a service type.'); return; }
    if (!unitCount) { setError('Enter the number of units for this entry.'); return; }
    if (!date) { setError('Choose a date.'); return; }

    setSubmitting(true);
    try {
      const activityId = healthActivities.find(a => a.name === activityName)?.id;
      if (!activityId) {
        setError('Could not find the selected activity. Please refresh and try again.');
        return;
      }
      const parsedCount = parseFloat(unitCount);
      if (isNaN(parsedCount) || parsedCount < 0) {
        setError('Enter a valid positive number for unit count.');
        return;
      }

      const { error: insertError } = await supabase.from('service_entries').insert([{
        participant_id: participant.id,
        location_id: locationId,
        activity_id: activityId,
        service_date: date,
        unit_count: parsedCount,
        status: 'pending',
      }]);

      if (insertError) throw insertError;
      onSuccess();
      logAction({ action_type: 'onthego_service_entry', status: 'success', detail: { service_type: 'health_promotion' } });
    } catch (err) {
      const msg = safeErrorMessage(err, 'Failed to submit entry');
      setError(msg);
      logAction({ action_type: 'onthego_service_entry', status: 'error', error_message: msg, detail: { service_type: 'health_promotion' } });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-900">
      <ScreenHeader title="New Event — Health Promotion" onBack={onBack} />
      <form onSubmit={handleSubmit} className="px-5 py-6 space-y-5 max-w-md mx-auto">
        <ErrorBanner message={error} />

        <MemberPicker onSelected={setParticipant} selected={participant} />

        <div>
          <label htmlFor="event-activity-select" className="block text-slate-400 text-xs font-medium mb-2 uppercase tracking-wide">Activity</label>
          <select
            id="event-activity-select"
            value={activityName}
            onChange={e => setActivityName(e.target.value)}
            className="w-full bg-slate-800 text-white border border-slate-700 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-yellow-400"
          >
            <option value="">Select an activity...</option>
            {healthActivities.map(a => (
              <option key={a.id} value={a.name}>{a.name}</option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="event-unit-count" className="block text-slate-400 text-xs font-medium mb-2 uppercase tracking-wide">Unit Count</label>
          <input
            id="event-unit-count"
            type="number"
            min="0"
            step="1"
            value={unitCount}
            onChange={e => setUnitCount(e.target.value)}
            placeholder="Enter the number of units"
            className="w-full bg-slate-800 text-white border border-slate-700 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-yellow-400"
          />
        </div>

        <LocationPicker locations={locations} value={locationId} onChange={setLocationId} />
        <DateInput value={date} onChange={setDate} />
        <SubmitButton label="Submit Event Entry" submitting={submitting} disabled={false} />
      </form>
    </div>
  );
}

// ── New Activity (Individual/Recreation Socialization) ──

function NewActivityScreen({ categories, activities, locations, selectedLocation, onBack, onSuccess }: NewServiceScreenProps) {
  const [participant, setParticipant] = useState<Participant | null>(null);
  const [categoryName, setCategoryName] = useState('');
  const [activityName, setActivityName] = useState('');
  const [unitCount, setUnitCount] = useState('');
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [locationId, setLocationId] = useState(selectedLocation);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const indCat = categories.find(c => c.name === 'Individual Socialization');
  const recCat = categories.find(c => c.name === 'Recreation Socialization');
  const filteredActivities = activities.filter(a => {
    if (categoryName === 'Individual Socialization') return a.service_category_id === indCat?.id;
    if (categoryName === 'Recreation Socialization') return a.service_category_id === recCat?.id;
    return false;
  });

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!participant) { setError('Select a member or guest participant, or add a new one.'); return; }
    if (!locationId) { setError('Choose a location.'); return; }
    if (!categoryName) { setError('Select Individual Socialization or Recreation Socialization.'); return; }
    if (!activityName) { setError('Select a service type.'); return; }
    if (!unitCount) { setError('Enter the number of units for this entry.'); return; }
    if (!date) { setError('Choose a date.'); return; }

    setSubmitting(true);
    try {
      const activityId = filteredActivities.find(a => a.name === activityName)?.id;
      if (!activityId) {
        setError('Could not find the selected activity. Please refresh and try again.');
        return;
      }
      const parsedCount = parseFloat(unitCount);
      if (isNaN(parsedCount) || parsedCount < 0) {
        setError('Enter a valid positive number for unit count.');
        return;
      }

      const { error: insertError } = await supabase.from('service_entries').insert([{
        participant_id: participant.id,
        location_id: locationId,
        activity_id: activityId,
        service_date: date,
        unit_count: parsedCount,
        status: 'pending',
      }]);

      if (insertError) throw insertError;
      onSuccess();
      logAction({ action_type: 'onthego_service_entry', status: 'success', detail: { service_type: 'socialization' } });
    } catch (err) {
      const msg = safeErrorMessage(err, 'Failed to submit entry');
      setError(msg);
      logAction({ action_type: 'onthego_service_entry', status: 'error', error_message: msg, detail: { service_type: 'socialization' } });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-900">
      <ScreenHeader title="New Activity — Socialization" onBack={onBack} />
      <form onSubmit={handleSubmit} className="px-5 py-6 space-y-5 max-w-md mx-auto">
        <ErrorBanner message={error} />

        <MemberPicker onSelected={setParticipant} selected={participant} />

        <div>
          <label className="block text-slate-400 text-xs font-medium mb-2 uppercase tracking-wide">Category</label>
          <div className="grid grid-cols-1 gap-2">
            {['Individual Socialization', 'Recreation Socialization'].map(cat => (
              <button
                key={cat}
                type="button"
                onClick={() => { setCategoryName(cat); setActivityName(''); }}
                className={`flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium transition-all ${
                  categoryName === cat
                    ? 'bg-yellow-400 text-slate-900'
                    : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
              >
                {categoryName === cat ? <Check className="w-4 h-4" /> : <div className="w-4 h-4 rounded-full border-2 border-slate-600" />}
                {cat}
              </button>
            ))}
          </div>
        </div>

        {categoryName && (
          <div>
            <label htmlFor="activity-select" className="block text-slate-400 text-xs font-medium mb-2 uppercase tracking-wide">Activity</label>
            <select
              id="activity-select"
              value={activityName}
              onChange={e => setActivityName(e.target.value)}
              className="w-full bg-slate-800 text-white border border-slate-700 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-yellow-400"
            >
              <option value="">Select an activity...</option>
              {filteredActivities.map(a => (
                <option key={a.id} value={a.name}>{a.name}</option>
              ))}
            </select>
          </div>
        )}

        <div>
          <label htmlFor="activity-unit-count" className="block text-slate-400 text-xs font-medium mb-2 uppercase tracking-wide">Unit Count</label>
          <input
            id="activity-unit-count"
            type="number"
            min="0"
            step="1"
            value={unitCount}
            onChange={e => setUnitCount(e.target.value)}
            placeholder="Enter the number of units"
            className="w-full bg-slate-800 text-white border border-slate-700 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-yellow-400"
          />
        </div>

        <LocationPicker locations={locations} value={locationId} onChange={setLocationId} />
        <DateInput value={date} onChange={setDate} />
        <SubmitButton label="Submit Activity Entry" submitting={submitting} disabled={false} />
      </form>
    </div>
  );
}
