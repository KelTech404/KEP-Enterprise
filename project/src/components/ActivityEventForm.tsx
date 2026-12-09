import { useState } from 'react';
import { useAuth } from '../hooks/useAuth';
import { supabase } from '../lib/supabase';
import { logAction } from '../lib/logAction';
import { PROGRAMS, KCSV_LOCATIONS } from '../lib/org';
import { CalendarPlus, ArrowLeft, Home } from 'lucide-react';
import { Link } from 'react-router-dom';

interface ActivityEventFormProps {
  programSlug?: string;
  onCancel: () => void;
  onSuccess: () => void;
}

export function ActivityEventForm({ programSlug, onCancel, onSuccess }: ActivityEventFormProps) {
  const { programs: userPrograms, locations: userLocations } = useAuth();

  const availablePrograms = PROGRAMS.filter(p =>
    p.status === 'active' && (userPrograms.includes(p.slug) || userPrograms.length === 0)
  );

  const [entryType, setEntryType] = useState<'activity' | 'event' | ''>('');
  const [formData, setFormData] = useState({
    program: programSlug || '',
    location: '',
    title: '',
    description: '',
    activity_date: '',
    participants: '0',
    volunteers: '0',
    hours: '',
    location_address: '',
    notes: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedProgram = PROGRAMS.find(p => p.slug === formData.program);
  const isKCSV = formData.program === 'kcsv';
  const typeSelected = entryType !== '';

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!typeSelected) {
      setError('Please select Activity or Event before continuing.');
      return;
    }
    if (isKCSV && !formData.location) {
      setError('Please select a KCSV location.');
      return;
    }

    setSubmitting(true);
    setError(null);

    Promise.resolve(
      supabase
        .from('program_activities')
        .insert([{
          program: formData.program,
          location: isKCSV ? formData.location : null,
          entry_type: entryType,
          title: formData.title,
          description: formData.description || null,
          activity_date: formData.activity_date,
          participants: parseInt(formData.participants) || 0,
          volunteers: parseInt(formData.volunteers) || 0,
          hours: formData.hours ? parseFloat(formData.hours) : null,
          location_address: formData.location_address || null,
          notes: formData.notes || null,
        }])
        .then(({ error: insertError }) => {
          if (insertError) {
            const msg = insertError.code === '42501'
              ? 'You do not have access to submit for this program.'
              : 'Failed to submit. Please try again.';
            setError(msg);
            logAction({ action_type: 'activity_event_report', status: 'error', error_message: msg, detail: { program: formData.program } });
          } else {
            onSuccess();
            logAction({ action_type: 'activity_event_report', status: 'success', detail: { program: formData.program } });
          }
        })
    ).catch(() => {
      setError('Network error — please try again.');
    }).finally(() => {
      setSubmitting(false);
    });
  }

  return (
    <div className="max-w-3xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <button
          onClick={onCancel}
          className="flex items-center gap-2 text-sm font-medium text-gray-600 hover:text-foreground transition-colors group"
        >
          <span className="w-8 h-8 rounded-lg bg-gray-100 group-hover:bg-gray-200 flex items-center justify-center transition-colors">
            <ArrowLeft className="w-4 h-4" />
          </span>
          Go Back
        </button>
        <Link to="/home" className="flex items-center gap-2 text-sm font-medium text-gray-600 hover:text-foreground transition-colors group">
          <span className="w-8 h-8 rounded-lg bg-gray-100 group-hover:bg-gray-200 flex items-center justify-center transition-colors">
            <Home className="w-4 h-4" />
          </span>
          Home
        </Link>
      </div>

      <div className="card">
        <h2 className="text-xl font-semibold mb-6 flex items-center gap-2">
          <CalendarPlus className="w-5 h-5 text-primary" />
          Report New Activity / Event
        </h2>

        <form onSubmit={handleSubmit} className="space-y-6">
          {error && (
            <div className="bg-red-50 border border-red-200 rounded-lg p-4 text-red-700">{error}</div>
          )}

          {/* Entry type selector — required first */}
          <div>
            <label className="block font-medium mb-2">
              Is this an Activity or an Event? <span className="text-red-500">*</span>
            </label>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setEntryType('activity')}
                className={`flex items-center gap-3 px-4 py-3 rounded-xl border-2 transition-all ${
                  entryType === 'activity'
                    ? 'border-primary bg-primary/5 text-primary'
                    : 'border-gray-200 text-gray-500 hover:border-gray-300'
                }`}
              >
                <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${
                  entryType === 'activity' ? 'bg-primary/10' : 'bg-gray-100'
                }`}>
                  <CalendarPlus className="w-5 h-5" />
                </div>
                <div className="text-left">
                  <p className="font-semibold">Activity</p>
                  <p className="text-xs text-gray-500">Ongoing or regular program activity</p>
                </div>
              </button>
              <button
                type="button"
                onClick={() => setEntryType('event')}
                className={`flex items-center gap-3 px-4 py-3 rounded-xl border-2 transition-all ${
                  entryType === 'event'
                    ? 'border-accent bg-accent/5 text-accent'
                    : 'border-gray-200 text-gray-500 hover:border-gray-300'
                }`}
              >
                <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${
                  entryType === 'event' ? 'bg-accent/10' : 'bg-gray-100'
                }`}>
                  <CalendarPlus className="w-5 h-5" />
                </div>
                <div className="text-left">
                  <p className="font-semibold">Event</p>
                  <p className="text-xs text-gray-500">One-time special event or gathering</p>
                </div>
              </button>
            </div>
          </div>

          {/* Program confirmation banner */}
          {selectedProgram && typeSelected && (
            <div className="bg-primary/5 border border-primary/20 rounded-xl px-4 py-3 flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
                <CalendarPlus className="w-4 h-4" />
              </div>
              <div>
                <p className="text-sm font-semibold text-primary">
                  Reporting for: {selectedProgram.name}
                </p>
                <p className="text-xs text-gray-500">Confirm this is the correct program before submitting.</p>
              </div>
            </div>
          )}

          {/* Form fields — locked until type is selected */}
          <div className={`grid md:grid-cols-2 gap-5 transition-opacity ${typeSelected ? '' : 'opacity-40 pointer-events-none'}`}>
            <div>
              <label className="block font-medium mb-2">
                Program <span className="text-red-500">*</span>
              </label>
              <select
                required
                className="select-field"
                value={formData.program}
                onChange={e => setFormData(prev => ({ ...prev, program: e.target.value, location: '' }))}
              >
                <option value="">Select program... (required)</option>
                {availablePrograms.map(p => (
                  <option key={p.slug} value={p.slug}>{p.name}</option>
                ))}
              </select>
            </div>

            {isKCSV && (
              <div>
                <label className="block font-medium mb-2">
                  KCSV Location <span className="text-red-500">*</span>
                </label>
                <select
                  required
                  className="select-field"
                  value={formData.location}
                  onChange={e => setFormData(prev => ({ ...prev, location: e.target.value }))}
                >
                  <option value="">Select location... (required)</option>
                  {KCSV_LOCATIONS.filter(l =>
                    userLocations.includes(l.slug) || userLocations.length === 0
                  ).map(loc => (
                    <option key={loc.slug} value={loc.slug}>{loc.name}</option>
                  ))}
                </select>
              </div>
            )}

            <div className="md:col-span-2">
              <label className="block font-medium mb-2">
                Title <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                required
                className="input-field"
                value={formData.title}
                onChange={e => setFormData(prev => ({ ...prev, title: e.target.value }))}
                placeholder="required"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block font-medium mb-2">Description</label>
              <textarea
                className="input-field min-h-[80px]"
                value={formData.description}
                onChange={e => setFormData(prev => ({ ...prev, description: e.target.value }))}
                placeholder="Brief description of the activity or event (optional)"
              />
            </div>

            <div>
              <label className="block font-medium mb-2">
                Date <span className="text-red-500">*</span>
              </label>
              <input
                type="date"
                required
                className="input-field"
                value={formData.activity_date}
                onChange={e => setFormData(prev => ({ ...prev, activity_date: e.target.value }))}
              />
            </div>

            <div>
              <label className="block font-medium mb-2">Location / Address</label>
              <input
                type="text"
                className="input-field"
                value={formData.location_address}
                onChange={e => setFormData(prev => ({ ...prev, location_address: e.target.value }))}
                placeholder="Where did this take place? (optional)"
              />
            </div>

            <div>
              <label className="block font-medium mb-2">Participants</label>
              <input
                type="number"
                min="0"
                className="input-field"
                value={formData.participants}
                onChange={e => setFormData(prev => ({ ...prev, participants: e.target.value }))}
                placeholder="0"
              />
            </div>

            <div>
              <label className="block font-medium mb-2">Volunteers</label>
              <input
                type="number"
                min="0"
                className="input-field"
                value={formData.volunteers}
                onChange={e => setFormData(prev => ({ ...prev, volunteers: e.target.value }))}
                placeholder="0"
              />
            </div>

            <div>
              <label className="block font-medium mb-2">Hours</label>
              <input
                type="number"
                step="0.5"
                min="0"
                className="input-field"
                value={formData.hours}
                onChange={e => setFormData(prev => ({ ...prev, hours: e.target.value }))}
                placeholder="Total hours (optional)"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block font-medium mb-2">Notes</label>
              <textarea
                className="input-field min-h-[60px]"
                value={formData.notes}
                onChange={e => setFormData(prev => ({ ...prev, notes: e.target.value }))}
                placeholder="Any additional notes (optional)"
              />
            </div>
          </div>

          <div className="flex gap-4 pt-4">
            <button type="submit" disabled={submitting || !typeSelected} className="btn-primary flex items-center gap-2">
              {submitting ? (
                <>
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  Submitting...
                </>
              ) : (
                'Submit Report'
              )}
            </button>
            <button type="button" onClick={onCancel} className="btn-outline" disabled={submitting}>
              Cancel
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
