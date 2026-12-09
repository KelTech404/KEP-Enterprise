import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { supabase, PLACEHOLDER_VILLAGES, SOCIAL_ISOLATION_ACTIVITIES, INDEPENDENT_LIVING_ACTIVITIES, SUPPORTIVE_SERVICE_REFERRALS } from '../lib/supabase';
import { logAction } from '../lib/logAction';
import { Building2, CheckCircle2, Users, Phone, Heart, MapPin, Send, AlertCircle, ArrowLeft, FileText } from 'lucide-react';
import { safeErrorMessage } from '../lib/errorMessage';

// Minimal type for the public ambassador names view (no PII)
interface AmbassadorNameEntry {
  id: string;
  ambassador_name: string;
  church: string;
}

interface FormData {
  ambassador_id: string;
  reporting_month: string;
  seniors_served: number;
  seniors_served_first_time: number;
  social_isolation_activities: string[];
  social_isolation_other: string;
  independent_living_activities: string[];
  independent_living_other: string;
  supportive_service_referrals: string[];
  supportive_service_other: string;
  benefits_enrollment_assisted: number;
  additional_resources_needed: string;
  connected_to_village: boolean;
  village_count: number;
  village_names: string[];
  unfulfilled_requests: boolean;
  unfulfilled_explanation: string;
  seniors_referred_followup: number;
  requested_director_call: boolean;
  monthly_highlight: string;
  project_concerns: string;
  // Honeypot — must remain empty; bots fill it, humans don't see it
  _hp_name: string;
}

const initialFormData: FormData = {
  ambassador_id: '',
  reporting_month: '',
  seniors_served: 0,
  seniors_served_first_time: 0,
  social_isolation_activities: [],
  social_isolation_other: '',
  independent_living_activities: [],
  independent_living_other: '',
  supportive_service_referrals: [],
  supportive_service_other: '',
  benefits_enrollment_assisted: 0,
  additional_resources_needed: '',
  connected_to_village: false,
  village_count: 0,
  village_names: [],
  unfulfilled_requests: false,
  unfulfilled_explanation: '',
  seniors_referred_followup: 0,
  requested_director_call: false,
  monthly_highlight: '',
  project_concerns: '',
  _hp_name: '',
};

type SubmitStatus = 'idle' | 'submitting' | 'success' | 'error';

export function PublicSubmissionPage() {
  const [ambassadors, setAmbassadors] = useState<AmbassadorNameEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [formData, setFormData] = useState<FormData>(initialFormData);
  const [submitStatus, setSubmitStatus] = useState<SubmitStatus>('idle');
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    loadAmbassadors();
  }, []);

  async function loadAmbassadors() {
    try {
      const { data, error } = await supabase
        .from('ambassador_names')
        .select('id, ambassador_name, church')
        .order('ambassador_name');

      if (error) throw error;
      setAmbassadors(data || []);
    } catch {
      setAmbassadors([]);
    } finally {
      setLoading(false);
    }
  }

  function handleAmbassadorChange(ambassadorId: string) {
    setFormData(prev => ({ ...prev, ambassador_id: ambassadorId }));
  }

  function handleCheckboxChange(
    field: 'social_isolation_activities' | 'independent_living_activities' | 'supportive_service_referrals',
    value: string,
    checked: boolean
  ) {
    setFormData(prev => {
      const currentArray = prev[field];
      const newArray = checked
        ? [...currentArray, value]
        : currentArray.filter(item => item !== value);
      return { ...prev, [field]: newArray };
    });
  }

  function handleBooleanToggle(field: 'connected_to_village' | 'unfulfilled_requests' | 'requested_director_call', value: boolean) {
    setFormData(prev => ({ ...prev, [field]: value }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    // Honeypot: bots fill hidden fields, humans leave them empty
    if (formData._hp_name) return;
    setSubmitStatus('submitting');
    setErrorMessage('');

    try {
      if (!/^\d{4}-\d{2}$/.test(formData.reporting_month)) {
        throw new Error('Please select a valid reporting month.');
      }
      const reportData = {
        ambassador_id: formData.ambassador_id,
        reporting_month: formData.reporting_month + '-01',
        seniors_served: formData.seniors_served,
        seniors_served_first_time: formData.seniors_served_first_time,
        social_isolation_activities: [
          ...formData.social_isolation_activities,
          ...(formData.social_isolation_activities.includes('Other') && formData.social_isolation_other
            ? [`Other: ${formData.social_isolation_other}`]
            : []),
        ],
        independent_living_activities: [
          ...formData.independent_living_activities,
          ...(formData.independent_living_activities.includes('Other') && formData.independent_living_other
            ? [`Other: ${formData.independent_living_other}`]
            : []),
        ],
        supportive_service_referrals: [
          ...formData.supportive_service_referrals,
          ...(formData.supportive_service_referrals.includes('Other') && formData.supportive_service_other
            ? [`Other: ${formData.supportive_service_other}`]
            : []),
        ],
        benefits_enrollment_assisted: formData.benefits_enrollment_assisted,
        additional_resources_needed: formData.additional_resources_needed || null,
        connected_to_village: formData.connected_to_village,
        village_count: formData.connected_to_village ? formData.village_count : null,
        village_names: formData.connected_to_village ? formData.village_names : [],
        unfulfilled_requests: formData.unfulfilled_requests,
        unfulfilled_explanation: formData.unfulfilled_requests ? formData.unfulfilled_explanation : null,
        seniors_referred_followup: formData.seniors_referred_followup,
        requested_director_call: formData.requested_director_call,
        monthly_highlight: formData.monthly_highlight || null,
        project_concerns: formData.project_concerns || null,
      };

      const { error } = await supabase
        .from('aip_monthly_reports')
        .insert([reportData]);

      if (error) throw error;

      setSubmitStatus('success');
      setFormData(initialFormData);
      logAction({ action_type: 'aip_monthly_report', status: 'success' });

      try {
        const { data: sessionData } = await supabase.auth.getSession();
        const accessToken = sessionData.session?.access_token;
        if (!accessToken) throw new Error('No active session');
        await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/ambassador-report-webhook`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            apikey: import.meta.env.VITE_SUPABASE_ANON_KEY,
            Authorization: `Bearer ${accessToken}`,
          },
          body: JSON.stringify({
            event: 'monthly_report_submitted',
            ambassador_id: formData.ambassador_id,
            reporting_month: formData.reporting_month,
            seniors_served: formData.seniors_served,
            seniors_served_first_time: formData.seniors_served_first_time,
            requested_director_call: formData.requested_director_call,
            unfulfilled_requests: formData.unfulfilled_requests,
          }),
        });
      } catch {
        // Webhook is best-effort; don't block the success screen
      }
    } catch (err) {
      setSubmitStatus('error');
      const msg = safeErrorMessage(err, 'An error occurred');
      setErrorMessage(msg);
      logAction({ action_type: 'aip_monthly_report', status: 'error', error_message: msg });
    }
  };

  if (submitStatus === 'success') {
    return (
      <SuccessScreen onReset={() => setSubmitStatus('idle')} />
    );
  }

  return (
    <main className="max-w-4xl mx-auto px-4 py-8">
      {/* Page Header */}
      <div className="mb-6">
        <Link to="/" className="inline-flex items-center gap-2 text-primary hover:underline mb-4">
          <ArrowLeft className="w-4 h-4" />
          Back to Home
        </Link>
        <div className="flex items-center gap-3 mb-2">
          <div className="w-12 h-12 rounded-xl bg-accent/10 flex items-center justify-center">
            <FileText className="w-6 h-6 text-accent" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-foreground">AIP Ambassador Monthly Report</h1>
            <p className="text-gray-600">Submit your monthly activities and impact</p>
          </div>
        </div>
      </div>

      <div className="mb-8 bg-secondary/10 border border-secondary/30 rounded-xl p-6">
        <div className="flex items-start gap-4">
          <AlertCircle className="w-6 h-6 text-secondary flex-shrink-0 mt-0.5" />
          <div className="text-lg text-secondary-700">
            <p className="font-medium mb-1">Thank you for your service this month!</p>
            <p>Please complete this report to share your activities and impact. All fields marked with * are required.</p>
          </div>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
          {/* Section: Your Information */}
          <FormSection title="Your Information" icon={<Users className="w-5 h-5" />}>
            <div className="grid md:grid-cols-2 gap-6">
              <div>
                <label className="block text-lg font-medium mb-2">
                  Ambassador * <span className="text-gray-500 text-base">(Select your name)</span>
                </label>
                {loading ? (
                  <p className="text-gray-500">Loading ambassadors...</p>
                ) : (
                  <select
                    required
                    className="select-field text-lg"
                    value={formData.ambassador_id}
                    onChange={(e) => handleAmbassadorChange(e.target.value)}
                  >
                    <option value="">Select your name...</option>
                    {ambassadors.map((amb) => (
                      <option key={amb.id} value={amb.id}>
                        {amb.ambassador_name} - {amb.church}
                      </option>
                    ))}
                  </select>
                )}
                {ambassadors.length === 0 && !loading && (
                  <p className="text-gray-500 text-sm mt-2">
                    No ambassadors available. Please contact your administrator.
                  </p>
                )}
              </div>
              <div>
                <label className="block text-lg font-medium mb-2">
                  Reporting Month *
                </label>
                <input
                  type="month"
                  required
                  className="input-field text-lg"
                  value={formData.reporting_month}
                  onChange={(e) => setFormData(prev => ({ ...prev, reporting_month: e.target.value }))}
                />
              </div>
            </div>
          </FormSection>

          {/* Section: Seniors Served */}
          <FormSection title="Seniors Served" icon={<Heart className="w-5 h-5" />}>
            <div className="grid md:grid-cols-2 gap-6">
              <div>
                <label className="block text-lg font-medium mb-2">
                  Seniors served this month
                </label>
                <input
                  type="number"
                  min="0"
                  className="input-field text-lg"
                  value={formData.seniors_served}
                  onChange={(e) => setFormData(prev => ({ ...prev, seniors_served: parseInt(e.target.value) || 0 }))}
                />
              </div>
              <div>
                <label className="block text-lg font-medium mb-2">
                  First-time seniors served this month
                </label>
                <input
                  type="number"
                  min="0"
                  className="input-field text-lg"
                  value={formData.seniors_served_first_time}
                  onChange={(e) => setFormData(prev => ({ ...prev, seniors_served_first_time: parseInt(e.target.value) || 0 }))}
                />
              </div>
            </div>
          </FormSection>

          {/* Section: Activities to Combat Social Isolation */}
          <FormSection title="Activities to Combat Social Isolation" icon={<Users className="w-5 h-5" />}>
            <p className="text-gray-600 mb-4 text-lg">Select all activities you provided this month:</p>
            <div className="space-y-3">
              {SOCIAL_ISOLATION_ACTIVITIES.map((activity) => (
                <CheckboxField
                  key={activity}
                  label={activity}
                  checked={formData.social_isolation_activities.includes(activity)}
                  onChange={(checked) => handleCheckboxChange('social_isolation_activities', activity, checked)}
                />
              ))}
            </div>
            {formData.social_isolation_activities.includes('Other') && (
              <div className="mt-4 ml-8">
                <label className="block text-lg font-medium mb-2">
                  Please describe other activities:
                </label>
                <input
                  type="text"
                  className="input-field text-lg"
                  value={formData.social_isolation_other}
                  onChange={(e) => setFormData(prev => ({ ...prev, social_isolation_other: e.target.value }))}
                  placeholder="Describe the other activities..."
                />
              </div>
            )}
          </FormSection>

          {/* Section: Activities to Support Independent Living */}
          <FormSection title="Activities to Support Independent Living" icon={<MapPin className="w-5 h-5" />}>
            <p className="text-gray-600 mb-4 text-lg">Select all activities you provided this month:</p>
            <div className="space-y-3">
              {INDEPENDENT_LIVING_ACTIVITIES.map((activity) => (
                <CheckboxField
                  key={activity}
                  label={activity}
                  checked={formData.independent_living_activities.includes(activity)}
                  onChange={(checked) => handleCheckboxChange('independent_living_activities', activity, checked)}
                />
              ))}
            </div>
            {formData.independent_living_activities.includes('Other') && (
              <div className="mt-4 ml-8">
                <label className="block text-lg font-medium mb-2">
                  Please describe other activities:
                </label>
                <input
                  type="text"
                  className="input-field text-lg"
                  value={formData.independent_living_other}
                  onChange={(e) => setFormData(prev => ({ ...prev, independent_living_other: e.target.value }))}
                  placeholder="Describe the other activities..."
                />
              </div>
            )}
          </FormSection>

          {/* Section: Referrals to Supportive Services */}
          <FormSection title="Referrals to Supportive Services" icon={<Phone className="w-5 h-5" />}>
            <p className="text-gray-600 mb-4 text-lg">Select all referrals you made this month:</p>
            <div className="space-y-3">
              {SUPPORTIVE_SERVICE_REFERRALS.map((referral) => (
                <CheckboxField
                  key={referral}
                  label={referral}
                  checked={formData.supportive_service_referrals.includes(referral)}
                  onChange={(checked) => handleCheckboxChange('supportive_service_referrals', referral, checked)}
                />
              ))}
            </div>
            {formData.supportive_service_referrals.includes('Other') && (
              <div className="mt-4 ml-8">
                <label className="block text-lg font-medium mb-2">
                  Please describe other referrals:
                </label>
                <input
                  type="text"
                  className="input-field text-lg"
                  value={formData.supportive_service_other}
                  onChange={(e) => setFormData(prev => ({ ...prev, supportive_service_other: e.target.value }))}
                  placeholder="Describe the other referrals..."
                />
              </div>
            )}
          </FormSection>

          {/* Section: Benefits & Resources */}
          <FormSection title="Benefits & Resources" icon={<CheckCircle2 className="w-5 h-5" />}>
            <div className="space-y-6">
              <div>
                <label className="block text-lg font-medium mb-2">
                  Seniors assisted with benefits enrollment/recertification
                </label>
                <input
                  type="number"
                  min="0"
                  className="input-field text-lg max-w-xs"
                  value={formData.benefits_enrollment_assisted}
                  onChange={(e) => setFormData(prev => ({ ...prev, benefits_enrollment_assisted: parseInt(e.target.value) || 0 }))}
                />
              </div>
              <div>
                <label className="block text-lg font-medium mb-2">
                  Additional resources that would help support seniors
                </label>
                <textarea
                  rows={4}
                  className="input-field text-lg"
                  value={formData.additional_resources_needed}
                  onChange={(e) => setFormData(prev => ({ ...prev, additional_resources_needed: e.target.value }))}
                  placeholder="Describe any resources or support that would be helpful..."
                />
              </div>
            </div>
          </FormSection>

          {/* Section: Senior Villages */}
          <FormSection title="Senior Villages" icon={<Building2 className="w-5 h-5" />}>
            <div className="space-y-6">
              <ToggleField
                label="Connected a senior with a Senior Village this period?"
                checked={formData.connected_to_village}
                onChange={(checked) => handleBooleanToggle('connected_to_village', checked)}
              />
              {formData.connected_to_village && (
                <div className="ml-8 space-y-4 p-4 bg-gray-50 rounded-lg border border-gray-200">
                  <div>
                    <label className="block text-lg font-medium mb-2">
                      How many seniors?
                    </label>
                    <input
                      type="number"
                      min="0"
                      className="input-field text-lg max-w-xs"
                      value={formData.village_count}
                      onChange={(e) => setFormData(prev => ({ ...prev, village_count: parseInt(e.target.value) || 0 }))}
                    />
                  </div>
                  <div>
                    <label className="block text-lg font-medium mb-2">
                      Which village(s)?
                    </label>
                    <select
                      multiple
                      className="input-field text-lg min-h-[120px]"
                      value={formData.village_names}
                      onChange={(e) => {
                        const selected = Array.from(e.target.selectedOptions, option => option.value);
                        setFormData(prev => ({ ...prev, village_names: selected }));
                      }}
                    >
                      {PLACEHOLDER_VILLAGES.map((village) => (
                        <option key={village} value={village}>{village}</option>
                      ))}
                    </select>
                    <p className="text-gray-500 text-sm mt-1">Hold Ctrl/Cmd to select multiple</p>
                  </div>
                </div>
              )}
            </div>
          </FormSection>

          {/* Section: Requests & Follow-up */}
          <FormSection title="Requests & Follow-up" icon={<Phone className="w-5 h-5" />}>
            <div className="space-y-6">
              <ToggleField
                label="Any requests unable to be fulfilled?"
                checked={formData.unfulfilled_requests}
                onChange={(checked) => handleBooleanToggle('unfulfilled_requests', checked)}
              />
              {formData.unfulfilled_requests && (
                <div className="ml-8 p-4 bg-gray-50 rounded-lg border border-gray-200">
                  <label className="block text-lg font-medium mb-2">
                    Please explain:
                  </label>
                  <textarea
                    rows={4}
                    className="input-field text-lg"
                    value={formData.unfulfilled_explanation}
                    onChange={(e) => setFormData(prev => ({ ...prev, unfulfilled_explanation: e.target.value }))}
                    placeholder="Describe what requests couldn't be fulfilled..."
                  />
                </div>
              )}

              <div>
                <label className="block text-lg font-medium mb-2">
                  Seniors referred for follow-up support
                </label>
                <input
                  type="number"
                  min="0"
                  className="input-field text-lg max-w-xs"
                  value={formData.seniors_referred_followup}
                  onChange={(e) => setFormData(prev => ({ ...prev, seniors_referred_followup: parseInt(e.target.value) || 0 }))}
                />
              </div>

              <ToggleField
                label="Request a support call with the KCV Director?"
                checked={formData.requested_director_call}
                onChange={(checked) => handleBooleanToggle('requested_director_call', checked)}
              />
            </div>
          </FormSection>

          {/* Section: Wrap-up */}
          <FormSection title="Wrap-up" icon={<CheckCircle2 className="w-5 h-5" />}>
            <div className="space-y-6">
              <div>
                <label className="block text-lg font-medium mb-2">
                  Highlight or significant activity for the month
                </label>
                <textarea
                  rows={4}
                  className="input-field text-lg"
                  value={formData.monthly_highlight}
                  onChange={(e) => setFormData(prev => ({ ...prev, monthly_highlight: e.target.value }))}
                  placeholder="Share something meaningful that happened this month..."
                />
              </div>
              <div>
                <label className="block text-lg font-medium mb-2">
                  Project concerns / recommendations for improvement
                </label>
                <textarea
                  rows={4}
                  className="input-field text-lg"
                  value={formData.project_concerns}
                  onChange={(e) => setFormData(prev => ({ ...prev, project_concerns: e.target.value }))}
                  placeholder="Share any concerns or suggestions..."
                />
              </div>
            </div>
          </FormSection>

          {/* Honeypot field — hidden from real users, traps automated submissions */}
          <div aria-hidden="true" style={{ position: 'absolute', left: '-9999px', width: '1px', height: '1px', overflow: 'hidden' }}>
            <label htmlFor="hp_name">Leave this field blank</label>
            <input
              id="hp_name"
              type="text"
              name="hp_name"
              tabIndex={-1}
              autoComplete="off"
              value={formData._hp_name}
              onChange={(e) => setFormData(prev => ({ ...prev, _hp_name: e.target.value }))}
            />
          </div>

          {/* Submit Button */}
          {submitStatus === 'error' && (
            <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-red-700">
              <p className="font-medium">Error submitting report</p>
              <p className="text-sm mt-1">{errorMessage}</p>
            </div>
          )}

          <div className="pt-4 pb-8">
            <button
              type="submit"
              disabled={submitStatus === 'submitting' || !formData.ambassador_id || !formData.reporting_month}
              className="btn-accent text-lg w-full md:w-auto flex items-center justify-center gap-2 min-h-[56px]"
            >
              {submitStatus === 'submitting' ? (
                <>
                  <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  Submitting...
                </>
              ) : (
                <>
                  <Send className="w-5 h-5" />
                  Submit Monthly Report
                </>
              )}
            </button>
          </div>
        </form>
    </main>
  );
}

interface FormSectionProps {
  title: string;
  icon?: React.ReactNode;
  children: React.ReactNode;
}

function FormSection({ title, icon, children }: FormSectionProps) {
  return (
    <div className="form-section">
      <h2 className="form-section-title flex items-center gap-2">
        {icon}
        {title}
      </h2>
      {children}
    </div>
  );
}

interface CheckboxFieldProps {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

function CheckboxField({ label, checked, onChange }: CheckboxFieldProps) {
  return (
    <label className="flex items-center gap-4 cursor-pointer py-2 min-h-[48px] hover:bg-gray-50 rounded-lg px-2 -mx-2 transition-colors">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="checkbox-field"
      />
      <span className="text-lg">{label}</span>
    </label>
  );
}

interface ToggleFieldProps {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

function ToggleField({ label, checked, onChange }: ToggleFieldProps) {
  return (
    <div className="flex items-center gap-4">
      <span className="text-lg font-medium">{label}</span>
      <button
        type="button"
        onClick={() => onChange(!checked)}
        className={`relative w-16 h-10 rounded-full transition-colors duration-200 ${
          checked ? 'bg-secondary' : 'bg-gray-300'
        }`}
      >
        <span
          className={`absolute top-1 w-8 h-8 bg-white rounded-full shadow transition-transform duration-200 ${
            checked ? 'translate-x-8' : 'translate-x-1'
          }`}
        />
      </button>
      <span className="text-lg font-medium">{checked ? 'Yes' : 'No'}</span>
    </div>
  );
}

interface SuccessScreenProps {
  onReset: () => void;
}

function SuccessScreen({ onReset }: SuccessScreenProps) {
  return (
    <div className="max-w-4xl mx-auto px-4 py-16">
      <div className="max-w-md mx-auto text-center">
        <div className="w-20 h-20 bg-success/10 rounded-full flex items-center justify-center mx-auto mb-6">
          <CheckCircle2 className="w-12 h-12 text-success" />
        </div>
        <h1 className="text-3xl font-bold text-foreground mb-4">
          Report Submitted Successfully!
        </h1>
        <p className="text-lg text-gray-600 mb-8">
          Thank you for your dedicated service this month. Your report has been received and recorded.
        </p>
        <p className="text-base text-gray-500 mb-8">
          Your contributions make a real difference in the lives of the seniors we serve.
        </p>
        <div className="flex flex-col sm:flex-row gap-4 justify-center">
          <button onClick={onReset} className="btn-primary text-lg">
            Submit Another Report
          </button>
          <Link to="/" className="btn-outline text-lg">
            Return Home
          </Link>
        </div>
      </div>
    </div>
  );
}
