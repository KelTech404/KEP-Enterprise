import { useState, useEffect } from 'react';
import { supabase, AmbassadorContact } from '../lib/supabase';
import { logAction } from '../lib/logAction';
import { ClipboardList, ArrowLeft, Home } from 'lucide-react';
import { Link } from 'react-router-dom';

interface AIPMemberRequestFormProps {
  onCancel: () => void;
  onSuccess: () => void;
}

const REQUEST_TYPES = [
  { value: 'equipment', label: 'Equipment (e.g., cane, iPad, medical equipment)' },
  { value: 'escort', label: 'Escort to an Appointment' },
  { value: 'forms', label: 'Help Completing Forms' },
  { value: 'other', label: 'Other' },
] as const;

export function AIPMemberRequestForm({ onCancel, onSuccess }: AIPMemberRequestFormProps) {
  const [ambassadors, setAmbassadors] = useState<AmbassadorContact[]>([]);
  const [formData, setFormData] = useState({
    member_name: '',
    request_type: '' as '' | 'equipment' | 'escort' | 'forms' | 'other',
    request_detail: '',
    ambassador_id: '',
    notes: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.resolve(
      supabase
        .from('ambassador_contacts')
        .select('*')
        .order('ambassador_name', { ascending: true })
        .then(({ data, error }) => {
          if (error) {
            console.warn('Failed to load ambassadors:', error.message);
            return;
          }
          if (data) setAmbassadors(data as AmbassadorContact[]);
        })
    ).catch(() => {
      console.warn('Network error loading ambassadors');
    });
  }, []);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    Promise.resolve(
      supabase
        .from('aip_member_requests')
        .insert([{
          member_name: formData.member_name,
          request_type: formData.request_type,
          request_detail: formData.request_detail,
          ambassador_id: formData.ambassador_id || null,
          notes: formData.notes || null,
        }])
        .then(({ error: insertError }) => {
          if (insertError) {
            const msg = insertError.code === '42501'
              ? 'You do not have access to submit AIP requests.'
              : 'Failed to submit. Please try again.';
            setError(msg);
            logAction({ action_type: 'aip_member_request', status: 'error', error_message: msg });
          } else {
            onSuccess();
            logAction({ action_type: 'aip_member_request', status: 'success' });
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
          <ClipboardList className="w-5 h-5 text-primary" />
          AIP Member Request
        </h2>

        {/* Program confirmation banner */}
        <div className="bg-primary/5 border border-primary/20 rounded-xl px-4 py-3 flex items-center gap-3 mb-6">
          <div className="w-8 h-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
            <ClipboardList className="w-4 h-4" />
          </div>
          <div>
            <p className="text-sm font-semibold text-primary">Reporting for: Age In Place (AIP)</p>
            <p className="text-xs text-gray-500">Member requests are submitted to the AIP program.</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6">
          {error && (
            <div className="bg-red-50 border border-red-200 rounded-lg p-4 text-red-700">{error}</div>
          )}

          <div className="grid md:grid-cols-2 gap-5">
            <div>
              <label className="block font-medium mb-2">
                Member Name <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                required
                className="input-field"
                value={formData.member_name}
                onChange={e => setFormData(prev => ({ ...prev, member_name: e.target.value }))}
                placeholder="required"
              />
            </div>

            <div>
              <label className="block font-medium mb-2">
                Request Type <span className="text-red-500">*</span>
              </label>
              <select
                required
                className="select-field"
                value={formData.request_type}
                onChange={e => setFormData(prev => ({ ...prev, request_type: e.target.value as typeof formData.request_type }))}
              >
                <option value="">Select request type... (required)</option>
                {REQUEST_TYPES.map(rt => (
                  <option key={rt.value} value={rt.value}>{rt.label}</option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2">
              <label className="block font-medium mb-2">
                Request Details <span className="text-red-500">*</span>
              </label>
              <textarea
                required
                className="input-field min-h-[100px]"
                value={formData.request_detail}
                onChange={e => setFormData(prev => ({ ...prev, request_detail: e.target.value }))}
                placeholder="required — describe the specific request (e.g., 'Needs a new cane', 'Help with SNAP application', 'Escort to doctor appointment on Tuesday')"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block font-medium mb-2">Submitted by Ambassador</label>
              <select
                className="select-field"
                value={formData.ambassador_id}
                onChange={e => setFormData(prev => ({ ...prev, ambassador_id: e.target.value }))}
              >
                <option value="">Select ambassador (optional)...</option>
                {ambassadors.map(amb => (
                  <option key={amb.id} value={amb.id}>{amb.ambassador_name} — {amb.church}</option>
                ))}
              </select>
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
            <button type="submit" disabled={submitting} className="btn-primary flex items-center gap-2">
              {submitting ? (
                <>
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  Submitting...
                </>
              ) : (
                'Submit Request'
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
