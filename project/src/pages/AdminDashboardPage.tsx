import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { supabase, ProgramBudget } from '../lib/supabase';
import { useAuth } from '../hooks/useAuth';
import { DashboardHeader } from '../components/DashboardHeader';
import {
  AlertTriangle, CheckCircle2, XCircle, RefreshCw, Activity,
  Shield, Users, Database, Clock, Filter, ArrowLeft, DollarSign,
} from 'lucide-react';
import { safeErrorMessage } from '../lib/errorMessage';

interface ActionLog {
  id: string;
  actor_email: string;
  action_type: string;
  status: string;
  error_message: string | null;
  detail: Record<string, unknown> | null;
  created_at: string;
}

const ACTION_LABELS: Record<string, string> = {
  create_employee: 'Create Employee',
  delete_employee: 'Delete Employee',
  reset_password: 'Reset Password',
  invite_employee: 'Send Invitation',
  create_ambassador: 'Create Ambassador',
  aip_monthly_report: 'AIP Monthly Report',
  aip_member_request: 'AIP Member Request',
  activity_event_report: 'Activity/Event Report',
  onthego_service_entry: 'On-the-Go Service Entry',
};

function suggestedFix(errorMessage: string | null): string | null {
  if (!errorMessage) return null;
  const msg = errorMessage.toLowerCase();
  if (msg.includes('already exists') || msg.includes('duplicate')) {
    return 'An account with this email already exists. Use a different email or remove the existing account first.';
  }
  if (msg.includes('password') && (msg.includes('weak') || msg.includes('requirements'))) {
    return 'The password does not meet the minimum requirements. Use at least 8 characters with letters, numbers, and a symbol.';
  }
  if (msg.includes('not authorized') || msg.includes('forbidden') || msg.includes('access')) {
    return 'Your account does not have the required role for this action. Contact a Founder to update your role.';
  }
  if (msg.includes('network') || msg.includes('connection') || msg.includes('timeout')) {
    return 'A network issue occurred. Check your internet connection and try again.';
  }
  if (msg.includes('failed to create')) {
    return 'The account could not be created. Verify all required fields are filled correctly and try again.';
  }
  if (msg.includes('failed to delete')) {
    return 'The account could not be deleted. It may have already been removed. Refresh the page and try again.';
  }
  return null;
}

export function AdminDashboardPage() {
  const { role } = useAuth();
  const [logs, setLogs] = useState<ActionLog[]>([]);
  const [budgets, setBudgets] = useState<ProgramBudget[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<'all' | 'success' | 'error'>('all');
  const [actionFilter, setActionFilter] = useState<string>('all');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [logsResult, budgetsResult] = await Promise.all([
        supabase
          .from('action_logs')
          .select('id, actor_email, action_type, status, error_message, detail, created_at')
          .order('created_at', { ascending: false })
          .limit(200),
        supabase
          .from('program_budgets')
          .select('*')
          .order('fiscal_year', { ascending: false }),
      ]);

      if (logsResult.error) throw logsResult.error;
      setLogs((logsResult.data || []) as ActionLog[]);

      if (budgetsResult.error) throw budgetsResult.error;
      setBudgets((budgetsResult.data || []) as ProgramBudget[]);
    } catch (err) {
      setError(safeErrorMessage(err, 'Failed to load dashboard data'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const filteredLogs = logs.filter(l => {
    if (statusFilter !== 'all' && l.status !== statusFilter) return false;
    if (actionFilter !== 'all' && l.action_type !== actionFilter) return false;
    return true;
  });

  if (role !== 'founder' && role !== 'executive' && role !== 'admin') {
    return (
      <div className="min-h-screen bg-background">
        <DashboardHeader />
        <div className="max-w-7xl mx-auto px-4 py-20 text-center">
          <AlertTriangle className="w-12 h-12 text-amber-500 mx-auto mb-4" />
          <h2 className="text-xl font-semibold text-gray-700">Access Denied</h2>
          <p className="text-gray-500 mt-2">Only Founders, Executives, and Admins can access this dashboard.</p>
          <Link to="/home" className="text-primary hover:underline mt-4 inline-block">Back to Home</Link>
        </div>
      </div>
    );
  }

  const errorCount = logs.filter(l => l.status === 'error').length;
  const successCount = logs.filter(l => l.status === 'success').length;
  const canSeeBudgets = role === 'founder' || role === 'admin';
  const totalBudget = budgets.reduce((sum, b) => sum + Number(b.budgeted_amount), 0);
  const totalActual = budgets.reduce((sum, b) => sum + Number(b.actual_amount), 0);

  return (
    <div className="min-h-screen bg-background">
      <DashboardHeader
        actions={
          <button
            onClick={loadData}
            className="flex items-center gap-1.5 text-sm text-slate-300 hover:text-white transition-colors"
          >
            <RefreshCw className="w-4 h-4" />
            <span className="hidden sm:inline">Refresh</span>
          </button>
        }
      />

      <div className="max-w-7xl mx-auto px-4 py-6 space-y-6">
        <div className="flex items-center gap-3">
          <div className="w-1 h-7 bg-accent rounded-full" />
          <div>
            <h1 className="text-xl font-bold text-foreground flex items-center gap-2">
              <Shield className="w-5 h-5 text-primary" />
              Admin Dashboard
            </h1>
            <p className="text-sm text-gray-500">
              System health, action logs, and error diagnostics for app administrators
            </p>
          </div>
        </div>

        {error && (
          <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-red-700 flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 flex-shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Failed to load dashboard data</p>
              <p className="text-sm mt-1">{error}</p>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="card p-5">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-blue-50 flex items-center justify-center">
                <Activity className="w-5 h-5 text-blue-600" />
              </div>
              <div>
                <p className="text-2xl font-bold text-foreground">{logs.length}</p>
                <p className="text-sm text-gray-500">Total Actions</p>
              </div>
            </div>
          </div>
          <div className="card p-5">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-green-50 flex items-center justify-center">
                <CheckCircle2 className="w-5 h-5 text-green-600" />
              </div>
              <div>
                <p className="text-2xl font-bold text-foreground">{successCount}</p>
                <p className="text-sm text-gray-500">Successful</p>
              </div>
            </div>
          </div>
          <div className="card p-5">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-red-50 flex items-center justify-center">
                <XCircle className="w-5 h-5 text-red-600" />
              </div>
              <div>
                <p className="text-2xl font-bold text-foreground">{errorCount}</p>
                <p className="text-sm text-gray-500">Errors</p>
              </div>
            </div>
          </div>
        </div>

        {canSeeBudgets && budgets.length > 0 && (
          <div className="card">
            <div className="p-4 border-b border-gray-100">
              <h2 className="text-lg font-semibold text-foreground flex items-center gap-2">
                <DollarSign className="w-5 h-5 text-primary" />
                Program Budgets
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-gray-100">
                    <th className="text-left py-3 px-4 font-medium text-gray-600 text-sm">Program</th>
                    <th className="text-left py-3 px-4 font-medium text-gray-600 text-sm">Fiscal Year</th>
                    <th className="text-left py-3 px-4 font-medium text-gray-600 text-sm">Category</th>
                    <th className="text-right py-3 px-4 font-medium text-gray-600 text-sm">Budgeted</th>
                    <th className="text-right py-3 px-4 font-medium text-gray-600 text-sm">Actual</th>
                    <th className="text-left py-3 px-4 font-medium text-gray-600 text-sm">Grant Source</th>
                  </tr>
                </thead>
                <tbody>
                  {budgets.map(b => (
                    <tr key={b.id} className="border-b border-gray-100 hover:bg-gray-50">
                      <td className="py-3 px-4 text-sm font-medium text-foreground uppercase">{b.program}</td>
                      <td className="py-3 px-4 text-sm text-gray-600">{b.fiscal_year}</td>
                      <td className="py-3 px-4 text-sm text-gray-600">{b.category}</td>
                      <td className="py-3 px-4 text-sm text-right text-gray-600">
                        ${Number(b.budgeted_amount).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                      </td>
                      <td className="py-3 px-4 text-sm text-right text-gray-600">
                        ${Number(b.actual_amount).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                      </td>
                      <td className="py-3 px-4 text-sm text-gray-600">{b.grant_source || '—'}</td>
                    </tr>
                  ))}
                  <tr className="bg-gray-50 font-semibold">
                    <td className="py-3 px-4 text-sm text-foreground" colSpan={3}>Total</td>
                    <td className="py-3 px-4 text-sm text-right text-foreground">
                      ${totalBudget.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                    </td>
                    <td className="py-3 px-4 text-sm text-right text-foreground">
                      ${totalActual.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                    </td>
                    <td></td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        )}

        <div className="card">
          <div className="flex items-center justify-between flex-wrap gap-3 p-4 border-b border-gray-100">
            <h2 className="text-lg font-semibold text-foreground flex items-center gap-2">
              <Database className="w-5 h-5 text-primary" />
              Action &amp; Error Logs
            </h2>
            <div className="flex items-center gap-2">
              <Filter className="w-4 h-4 text-gray-400" />
              <select
                value={statusFilter}
                onChange={e => setStatusFilter(e.target.value as 'all' | 'success' | 'error')}
                className="select-field text-sm py-1.5"
                aria-label="Filter by status"
              >
                <option value="all">All Statuses</option>
                <option value="success">Success Only</option>
                <option value="error">Errors Only</option>
              </select>
              <select
                value={actionFilter}
                onChange={e => setActionFilter(e.target.value)}
                className="select-field text-sm py-1.5"
                aria-label="Filter by action type"
              >
                <option value="all">All Actions</option>
                {Object.entries(ACTION_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </select>
            </div>
          </div>

          {loading ? (
            <div className="text-center py-20 text-gray-500">Loading...</div>
          ) : filteredLogs.length === 0 ? (
            <div className="text-center py-16 text-gray-500">
              <Activity className="w-10 h-10 text-gray-300 mx-auto mb-3" />
              <p>No log entries found. Actions performed through the app will appear here.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-gray-100">
                    <th className="text-left py-3 px-4 font-medium text-gray-600 text-sm">Timestamp</th>
                    <th className="text-left py-3 px-4 font-medium text-gray-600 text-sm">Action</th>
                    <th className="text-left py-3 px-4 font-medium text-gray-600 text-sm">Status</th>
                    <th className="text-left py-3 px-4 font-medium text-gray-600 text-sm">Performed By</th>
                    <th className="text-left py-3 px-4 font-medium text-gray-600 text-sm">Error</th>
                    <th className="text-left py-3 px-4 font-medium text-gray-600 text-sm">Suggested Fix</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredLogs.map(log => {
                    const fix = suggestedFix(log.error_message);
                    return (
                      <tr key={log.id} className="border-b border-gray-100 hover:bg-gray-50">
                        <td className="py-3 px-4 text-sm text-gray-600 whitespace-nowrap">
                          <div className="flex items-center gap-1.5">
                            <Clock className="w-3.5 h-3.5 text-gray-400" />
                            {new Date(log.created_at).toLocaleString('en-US', {
                              month: 'short', day: 'numeric',
                              year: 'numeric',
                              hour: 'numeric', minute: '2-digit',
                              hour12: true,
                            })}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-sm font-medium text-foreground">
                          {ACTION_LABELS[log.action_type] || log.action_type}
                        </td>
                        <td className="py-3 px-4">
                          {log.status === 'success' ? (
                            <span className="inline-flex items-center gap-1 text-xs font-medium px-2 py-1 rounded-full bg-green-100 text-green-700">
                              <CheckCircle2 className="w-3 h-3" />
                              Success
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-xs font-medium px-2 py-1 rounded-full bg-red-100 text-red-700">
                              <XCircle className="w-3 h-3" />
                              Error
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-sm text-gray-600">{log.actor_email}</td>
                        <td className="py-3 px-4 text-sm text-gray-600 max-w-xs">
                          {log.error_message ? (
                            <span className="text-red-600">{log.error_message}</span>
                          ) : (
                            <span className="text-gray-400">—</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-sm text-gray-600 max-w-xs">
                          {fix ? (
                            <span className="text-amber-700 bg-amber-50 px-2 py-1 rounded text-xs">{fix}</span>
                          ) : (
                            <span className="text-gray-400">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="card p-5">
          <h2 className="text-lg font-semibold text-foreground mb-3 flex items-center gap-2">
            <Users className="w-5 h-5 text-primary" />
            Admin Quick Reference
          </h2>
          <ul className="space-y-2 text-sm text-gray-600">
            <li className="flex items-start gap-2">
              <span className="text-primary font-bold">•</span>
              <span><strong>Employee Management</strong> — Create, activate, deactivate, or delete employee accounts and manage program/location access.</span>
            </li>
            <li className="flex items-start gap-2">
              <span className="text-primary font-bold">•</span>
              <span><strong>Action Logs</strong> — Every form submission and administrative action is logged with timestamp, who performed it, and any errors that occurred.</span>
            </li>
            <li className="flex items-start gap-2">
              <span className="text-primary font-bold">•</span>
              <span><strong>Error Diagnostics</strong> — When an error occurs, the error message and a suggested fix appear in the logs table to help identify and resolve the issue.</span>
            </li>
            {canSeeBudgets && (
              <li className="flex items-start gap-2">
                <span className="text-primary font-bold">•</span>
                <span><strong>Program Budgets</strong> — Budget data for all programs is visible above. This data is restricted to Founder and Admin roles only.</span>
              </li>
            )}
          </ul>
        </div>

        <Link to="/home" className="flex items-center gap-2 text-sm text-gray-500 hover:text-foreground transition-colors">
          <ArrowLeft className="w-4 h-4" />
          Back to Home
        </Link>
      </div>
    </div>
  );
}
