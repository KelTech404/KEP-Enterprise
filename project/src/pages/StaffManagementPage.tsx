import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { useAuth, UserRole } from '../hooks/useAuth';
import { supabase, StaffMember } from '../lib/supabase';
import { PROGRAMS, KCSV_LOCATIONS } from '../lib/org';
import { DashboardHeader } from '../components/DashboardHeader';
import {
  UserPlus, UserCog, Shield, Briefcase, Mail, Trash2,
  KeyRound, Send, Power, PowerOff, X, Check, AlertTriangle,
  RefreshCw, ChevronDown, ChevronUp, Search, Users, Smartphone, Eye, EyeOff,
  Link2, Copy, Clock
} from 'lucide-react';
import { safeErrorMessage } from '../lib/errorMessage';

type ViewMode = 'list' | 'add' | 'invite';

export function EmployeeManagementPage() {
  const { role, profile } = useAuth();
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [expandedRow, setExpandedRow] = useState<string | null>(null);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [toast, setToast] = useState<{ visible: boolean; message: string; type: 'success' | 'error' }>({
    visible: false,
    message: '',
    type: 'success',
  });
  const [hasAttemptedLoad, setHasAttemptedLoad] = useState(false);

  const loadStaff = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data, error: rpcError } = await supabase.rpc('get_all_staff');
      if (rpcError) throw rpcError;
      setStaff((data || []) as StaffMember[]);
      setHasAttemptedLoad(true);
    } catch (err) {
      setError('Failed to load employee data');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStaff();
  }, [loadStaff]);

  useEffect(() => {
    if (toast.visible) {
      const timer = setTimeout(() => setToast({ visible: false, message: '', type: 'success' }), 4000);
      return () => clearTimeout(timer);
    }
  }, [toast.visible]);

  async function callManageStaff(body: Record<string, unknown>) {
    const { data: { session } } = await supabase.auth.getSession();
    const token = session?.access_token;
    if (!token) throw new Error('Not authenticated');

    const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/manage-staff`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        apikey: import.meta.env.VITE_SUPABASE_ANON_KEY,
      },
      body: JSON.stringify(body),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.error || 'Request failed');
    return json;
  }

  async function handleToggleActive(userId: string, currentActive: boolean) {
    setActionLoading(userId);
    try {
      const { error: rpcError } = await supabase.rpc('toggle_staff_status', {
        p_user_id: userId,
        p_active: !currentActive,
      });
      if (rpcError) throw rpcError;
      setStaff(prev => prev.map(s => s.user_id === userId ? { ...s, is_active: !currentActive } : s));
      setToast({ visible: true, message: `Employee ${!currentActive ? 'activated' : 'inactivated'}`, type: 'success' });
    } catch (err) {
      setToast({ visible: true, message: safeErrorMessage(err, 'Action failed'), type: 'error' });
    } finally {
      setActionLoading(null);
    }
  }

  async function handleDelete(userId: string, email: string) {
    if (!confirm(`Delete employee account for ${email}? This cannot be undone.`)) return;
    setActionLoading(userId);
    try {
      await callManageStaff({ action: 'delete', userId });
      setStaff(prev => prev.filter(s => s.user_id !== userId));
      setToast({ visible: true, message: 'Employee account deleted', type: 'success' });
    } catch (err) {
      setToast({ visible: true, message: safeErrorMessage(err, 'Delete failed'), type: 'error' });
    } finally {
      setActionLoading(null);
    }
  }

  async function handleResetPassword(userId: string) {
    setActionLoading(userId);
    try {
      const result = await callManageStaff({ action: 'reset_password', userId });
      setToast({ visible: true, message: `New password: ${result.password}`, type: 'success' });
    } catch (err) {
      setToast({ visible: true, message: safeErrorMessage(err, 'Reset failed'), type: 'error' });
    } finally {
      setActionLoading(null);
    }
  }

  async function handleInvite(email: string) {
    setActionLoading(email);
    try {
      await callManageStaff({ action: 'invite', email });
      setToast({ visible: true, message: `Invitation sent to ${email}`, type: 'success' });
    } catch (err) {
      setToast({ visible: true, message: safeErrorMessage(err, 'Invite failed'), type: 'error' });
    } finally {
      setActionLoading(null);
    }
  }

  async function handleToggleProgramAccess(userId: string, program: string, granted: boolean) {
    setActionLoading(`${userId}-${program}`);
    try {
      const { error: rpcError } = await supabase.rpc('set_program_access', {
        p_user_id: userId,
        p_program: program,
        p_granted: !granted,
      });
      if (rpcError) throw rpcError;
      setStaff(prev => prev.map(s => {
        if (s.user_id !== userId) return s;
        const programs = granted
          ? s.programs.filter(p => p !== program)
          : [...s.programs, program];
        return { ...s, programs };
      }));
    } catch (err) {
      setToast({ visible: true, message: safeErrorMessage(err, 'Update failed'), type: 'error' });
    } finally {
      setActionLoading(null);
    }
  }

  async function handleToggleLocationAccess(userId: string, location: string, granted: boolean) {
    setActionLoading(`${userId}-${location}`);
    try {
      const { error: rpcError } = await supabase.rpc('set_location_access', {
        p_user_id: userId,
        p_location: location,
        p_granted: !granted,
      });
      if (rpcError) throw rpcError;
      setStaff(prev => prev.map(s => {
        if (s.user_id !== userId) return s;
        const locations = granted
          ? s.locations.filter(l => l !== location)
          : [...s.locations, location];
        return { ...s, locations };
      }));
    } catch (err) {
      setToast({ visible: true, message: safeErrorMessage(err, 'Update failed'), type: 'error' });
    } finally {
      setActionLoading(null);
    }
  }

  async function handleToggleTag(userId: string, tag: 'on_the_go_tag' | 'admin_tag', value: boolean) {
    const key = `${userId}-${tag}`;
    setActionLoading(key);
    try {
      const { error: rpcError } = await supabase.rpc('set_employee_tag', {
        p_user_id: userId,
        p_tag: tag,
        p_value: value,
      });
      if (rpcError) throw rpcError;
      setStaff(prev => prev.map(s => {
        if (s.user_id !== userId) return s;
        return { ...s, [tag]: value };
      }));
      setToast({ visible: true, message: `${tag === 'on_the_go_tag' ? 'On-the-Go' : 'Admin Tag'} ${value ? 'enabled' : 'disabled'}`, type: 'success' });
    } catch (err) {
      setToast({ visible: true, message: safeErrorMessage(err, 'Tag update failed'), type: 'error' });
    } finally {
      setActionLoading(null);
    }
  }

  function handleAddSuccess() {
    setViewMode('list');
    loadStaff();
    setToast({ visible: true, message: 'Employee account created successfully', type: 'success' });
  }

  const filteredStaff = staff.filter(s => {
    const q = search.toLowerCase();
    return s.full_name.toLowerCase().includes(q) || s.email.toLowerCase().includes(q);
  });

  const activeStaff = filteredStaff.filter(s => s.is_active);
  const inactiveStaff = filteredStaff.filter(s => !s.is_active);

  if (role !== 'founder' && role !== 'executive' && role !== 'admin' && role !== 'finance') {
    return (
      <div className="min-h-screen bg-background">
        <DashboardHeader />
        <div className="max-w-7xl mx-auto px-4 py-20 text-center">
          <AlertTriangle className="w-12 h-12 text-amber-500 mx-auto mb-4" />
          <h2 className="text-xl font-semibold text-gray-700">Access Denied</h2>
          <p className="text-gray-500 mt-2">Only Founders, Executives, Admins, and Finance staff can manage employees.</p>
          <Link to="/home" className="text-primary hover:underline mt-4 inline-block">Back to Home</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <DashboardHeader
        actions={
          <div className="flex items-center gap-3">
            <button
              onClick={() => setViewMode('invite')}
              className="flex items-center gap-1.5 text-sm text-slate-300 hover:text-white transition-colors"
            >
              <Link2 className="w-4 h-4" />
              <span className="hidden sm:inline">Invite Ambassador</span>
            </button>
            <button
              onClick={() => setViewMode(viewMode === 'list' ? 'add' : 'list')}
              className="flex items-center gap-1.5 text-sm text-slate-300 hover:text-white transition-colors"
            >
              <UserPlus className="w-4 h-4" />
              <span className="hidden sm:inline">Add New Employee</span>
            </button>
          </div>
        }
      />

      <div className="max-w-7xl mx-auto px-4 py-6 space-y-6">
        {/* Toast */}
        {toast.visible && (
          <div className={`fixed top-6 right-6 z-50 flex items-start gap-3 bg-white border rounded-2xl shadow-xl px-5 py-4 max-w-sm ${
            toast.type === 'success' ? 'border-green-200' : 'border-red-200'
          }`}>
            <div className={`w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0 ${
              toast.type === 'success' ? 'bg-green-100' : 'bg-red-100'
            }`}>
              {toast.type === 'success'
                ? <Check className="w-5 h-5 text-green-600" />
                : <X className="w-5 h-5 text-red-600" />}
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-semibold text-gray-900 text-sm">{toast.message}</p>
            </div>
            <button onClick={() => setToast({ visible: false, message: '', type: 'success' })} className="text-gray-400 hover:text-gray-600">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {error && (
          <div
            role="alert"
            aria-live="assertive"
            className="bg-red-50 border border-red-200 rounded-xl p-4 flex items-start gap-3"
          >
            <AlertTriangle className="w-5 h-5 text-red-500 flex-shrink-0 mt-0.5" />
            <div className="flex-1">
              <p className="font-semibold text-red-700">Failed to load employee data</p>
              <p className="text-sm text-red-600 mt-1">The employee directory could not be loaded. Check your connection and try again.</p>
              <button
                onClick={loadStaff}
                className="mt-3 inline-flex items-center gap-1.5 text-sm font-medium text-red-700 border border-red-300 px-3 py-1.5 rounded-lg hover:bg-red-100 transition-colors"
              >
                <RefreshCw className="w-4 h-4" />
                Retry
              </button>
            </div>
          </div>
        )}

        {viewMode === 'add' ? (
          <AddStaffForm
            onCancel={() => setViewMode('list')}
            onSuccess={handleAddSuccess}
          />
        ) : viewMode === 'invite' ? (
          <InviteAmbassadorForm
            onCancel={() => setViewMode('list')}
            onSuccess={() => { setViewMode('list'); setToast({ visible: true, message: 'Ambassador invite link created', type: 'success' }); }}
          />
        ) : (
          <>
            {/* Header row */}
            <div className="flex items-center justify-between flex-wrap gap-4">
              <div className="flex items-center gap-3">
                <div className="w-1 h-7 bg-accent rounded-full" />
                <div>
                  <h1 className="text-xl font-bold text-foreground">Employee Management Center</h1>
                  <p className="text-sm text-gray-500">Manage employee accounts, roles, program access, and app tags</p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <div className="relative">
                  <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Search employees..."
                    value={search}
                    onChange={e => setSearch(e.target.value)}
                    className="pl-9 pr-4 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/40 w-64"
                  />
                </div>
                <button
                  onClick={loadStaff}
                  className="flex items-center gap-1.5 text-sm text-gray-600 hover:text-foreground border border-gray-200 px-3 py-2 rounded-lg hover:bg-gray-50 transition-colors"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span className="hidden sm:inline">Refresh</span>
                </button>
                <button
                  onClick={() => setViewMode('invite')}
                  className="flex items-center gap-1.5 text-sm text-white bg-accent hover:bg-accent/90 px-4 py-2 rounded-lg transition-colors font-medium"
                >
                  <Link2 className="w-4 h-4" />
                  Invite Ambassador
                </button>
                <button
                  onClick={() => setViewMode('add')}
                  className="flex items-center gap-1.5 text-sm text-white bg-primary hover:bg-primary/90 px-4 py-2 rounded-lg transition-colors font-medium"
                >
                  <UserPlus className="w-4 h-4" />
                  Add New Employee
                </button>
              </div>
            </div>

            {loading ? (
              <div className="text-center py-20 text-gray-500">Loading employee directory...</div>
            ) : error ? null : staff.length === 0 && hasAttemptedLoad ? (
              <div className="card text-center py-16">
                <Users className="w-12 h-12 text-gray-300 mx-auto mb-4" />
                <h2 className="text-lg font-semibold text-gray-600">No Employee Data Exists</h2>
                <p className="text-gray-500 mt-1 mb-4">No employees have been added yet. Add your first employee to get started.</p>
                <button
                  onClick={() => setViewMode('add')}
                  className="inline-flex items-center gap-2 text-white bg-primary hover:bg-primary/90 px-5 py-2.5 rounded-lg font-medium transition-colors"
                >
                  <UserPlus className="w-4 h-4" />
                  Add New Employee
                </button>
              </div>
            ) : (
              <>
                {/* Active Employees */}
                <StaffSection
                  title="Active Employees"
                  members={activeStaff}
                  callerRole={role}
                  callerAdminTag={profile?.adminTag ?? false}
                  expandedRow={expandedRow}
                  setExpandedRow={setExpandedRow}
                  actionLoading={actionLoading}
                  onToggleActive={handleToggleActive}
                  onDelete={handleDelete}
                  onResetPassword={handleResetPassword}
                  onInvite={handleInvite}
                  onToggleProgram={handleToggleProgramAccess}
                  onToggleLocation={handleToggleLocationAccess}
                  onToggleTag={handleToggleTag}
                />

                {/* Inactive Employees */}
                {inactiveStaff.length > 0 && (
                  <StaffSection
                    title="Inactive Employees"
                    members={inactiveStaff}
                    callerRole={role}
                    callerAdminTag={profile?.adminTag ?? false}
                    expandedRow={expandedRow}
                    setExpandedRow={setExpandedRow}
                    actionLoading={actionLoading}
                    onToggleActive={handleToggleActive}
                    onDelete={handleDelete}
                    onResetPassword={handleResetPassword}
                    onInvite={handleInvite}
                    onToggleProgram={handleToggleProgramAccess}
                    onToggleLocation={handleToggleLocationAccess}
                    onToggleTag={handleToggleTag}
                  />
                )}
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}

// ── Staff Section ──

interface StaffSectionProps {
  title: string;
  members: StaffMember[];
  callerRole: UserRole | null;
  callerAdminTag: boolean;
  expandedRow: string | null;
  setExpandedRow: (id: string | null) => void;
  actionLoading: string | null;
  onToggleActive: (userId: string, currentActive: boolean) => void;
  onDelete: (userId: string, email: string) => void;
  onResetPassword: (userId: string) => void;
  onInvite: (email: string) => void;
  onToggleProgram: (userId: string, program: string, granted: boolean) => void;
  onToggleLocation: (userId: string, location: string, granted: boolean) => void;
  onToggleTag: (userId: string, tag: 'on_the_go_tag' | 'admin_tag', value: boolean) => void;
}

function StaffSection({
  title, members, callerRole, callerAdminTag, expandedRow, setExpandedRow, actionLoading,
  onToggleActive, onDelete, onResetPassword, onInvite,
  onToggleProgram, onToggleLocation, onToggleTag,
}: StaffSectionProps) {
  if (members.length === 0) return null;

  return (
    <div>
      <div className="flex items-center gap-2 mb-3">
        <h2 className="text-sm font-semibold text-gray-500 uppercase tracking-wider">{title}</h2>
        <span className="text-xs font-bold bg-gray-100 text-gray-600 px-2 py-0.5 rounded-full">{members.length}</span>
      </div>
      <div className="card p-0 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th className="text-left py-3 px-4 text-sm font-semibold text-gray-600">Name</th>
                <th className="text-left py-3 px-4 text-sm font-semibold text-gray-600">Email</th>
                <th className="text-left py-3 px-4 text-sm font-semibold text-gray-600">Role</th>
                <th className="text-left py-3 px-4 text-sm font-semibold text-gray-600 hidden md:table-cell">Programs</th>
                <th className="text-left py-3 px-4 text-sm font-semibold text-gray-600 hidden lg:table-cell">Locations</th>
                <th className="text-right py-3 px-4 text-sm font-semibold text-gray-600">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {members.map(member => (
                <StaffRow
                  key={member.user_id}
                  member={member}
                  callerRole={callerRole}
                  callerAdminTag={callerAdminTag}
                  expanded={expandedRow === member.user_id}
                  onToggleExpand={() => setExpandedRow(expandedRow === member.user_id ? null : member.user_id)}
                  actionLoading={actionLoading}
                  onToggleActive={() => onToggleActive(member.user_id, member.is_active)}
                  onDelete={() => onDelete(member.user_id, member.email)}
                  onResetPassword={() => onResetPassword(member.user_id)}
                  onInvite={() => onInvite(member.email)}
                  onToggleProgram={(prog, granted) => onToggleProgram(member.user_id, prog, granted)}
                  onToggleLocation={(loc, granted) => onToggleLocation(member.user_id, loc, granted)}
                  onToggleTag={onToggleTag}
                />
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// ── Staff Row ──

interface StaffRowProps {
  member: StaffMember;
  callerRole: UserRole | null;
  callerAdminTag: boolean;
  expanded: boolean;
  onToggleExpand: () => void;
  actionLoading: string | null;
  onToggleActive: () => void;
  onDelete: () => void;
  onResetPassword: () => void;
  onInvite: () => void;
  onToggleProgram: (program: string, granted: boolean) => void;
  onToggleLocation: (location: string, granted: boolean) => void;
  onToggleTag: (userId: string, tag: 'on_the_go_tag' | 'admin_tag', value: boolean) => void;
}

function StaffRow({
  member, callerRole, callerAdminTag, expanded, onToggleExpand, actionLoading,
  onToggleActive, onDelete, onResetPassword, onInvite,
  onToggleProgram, onToggleLocation, onToggleTag,
}: StaffRowProps) {
  const roleInfo = getRoleInfo(member.role);
  const isLoading = actionLoading === member.user_id;

  return (
    <>
      <tr className="hover:bg-gray-50 transition-colors">
        <td className="py-3 px-4">
          <div className="flex items-center gap-3">
            <button onClick={onToggleExpand} className="text-gray-400 hover:text-gray-600">
              {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
            <div className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 text-sm font-bold ${roleInfo.bg}`}>
              {member.full_name.charAt(0).toUpperCase()}
            </div>
            <div>
              <p className="font-medium text-foreground text-sm">{member.full_name}</p>
              {member.phone && <p className="text-xs text-gray-400">{member.phone}</p>}
            </div>
          </div>
        </td>
        <td className="py-3 px-4 text-sm text-gray-600">{member.email}</td>
        <td className="py-3 px-4">
          <span className={`inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-full ${roleInfo.badge}`}>
            {roleInfo.icon}
            {roleInfo.label}
          </span>
        </td>
        <td className="py-3 px-4 hidden md:table-cell">
          <div className="flex flex-wrap gap-1">
            {member.programs.length === 0 ? (
              <span className="text-xs text-gray-400">None</span>
            ) : member.programs.map(prog => (
              <span key={prog} className="text-xs font-medium bg-primary/10 text-primary px-2 py-0.5 rounded-full uppercase">
                {prog}
              </span>
            ))}
          </div>
        </td>
        <td className="py-3 px-4 hidden lg:table-cell">
          <div className="flex flex-wrap gap-1">
            {member.locations.length === 0 ? (
              <span className="text-xs text-gray-400">—</span>
            ) : member.locations.map(loc => (
              <span key={loc} className="text-xs font-medium bg-secondary/10 text-secondary px-2 py-0.5 rounded-full">
                {loc.replace('kcsv-', '').toUpperCase()}
              </span>
            ))}
          </div>
        </td>
        <td className="py-3 px-4">
          <div className="flex items-center justify-end gap-1">
            <ActionButton
              onClick={onToggleActive}
              disabled={isLoading}
              title={member.is_active ? 'Inactivate' : 'Activate'}
              className={member.is_active ? 'text-amber-600 hover:bg-amber-50' : 'text-green-600 hover:bg-green-50'}
            >
              {member.is_active ? <PowerOff className="w-4 h-4" /> : <Power className="w-4 h-4" />}
            </ActionButton>
            <ActionButton
              onClick={onResetPassword}
              disabled={isLoading}
              title="Reset Password"
              className="text-blue-600 hover:bg-blue-50"
            >
              <KeyRound className="w-4 h-4" />
            </ActionButton>
            <ActionButton
              onClick={onInvite}
              disabled={isLoading}
              title="Send Invite Email"
              className="text-purple-600 hover:bg-purple-50"
            >
              <Send className="w-4 h-4" />
            </ActionButton>
            <ActionButton
              onClick={onDelete}
              disabled={isLoading}
              title="Delete Account"
              className="text-red-600 hover:bg-red-50"
            >
              <Trash2 className="w-4 h-4" />
            </ActionButton>
          </div>
        </td>
      </tr>
      {expanded && (
        <tr className="bg-gray-50/50">
          <td colSpan={6} className="px-4 py-4">
            <AccessTogglePanel
              member={member}
              callerRole={callerRole}
              callerAdminTag={callerAdminTag}
              actionLoading={actionLoading}
              onToggleProgram={onToggleProgram}
              onToggleLocation={onToggleLocation}
              onToggleTag={onToggleTag}
            />
          </td>
        </tr>
      )}
    </>
  );
}

// ── Access Toggle Panel ──

interface AccessTogglePanelProps {
  member: StaffMember;
  callerRole: UserRole | null;
  callerAdminTag: boolean;
  actionLoading: string | null;
  onToggleProgram: (program: string, granted: boolean) => void;
  onToggleLocation: (location: string, granted: boolean) => void;
  onToggleTag: (userId: string, tag: 'on_the_go_tag' | 'admin_tag', value: boolean) => void;
}

function AccessTogglePanel({ member, callerRole, callerAdminTag, actionLoading, onToggleProgram, onToggleLocation, onToggleTag }: AccessTogglePanelProps) {
  const canToggleTags = callerRole === 'founder' || callerRole === 'executive' || callerRole === 'admin' || (callerRole === 'coordinator' && callerAdminTag);
  const canToggleAdminTag = callerRole === 'founder' || callerRole === 'executive' || callerRole === 'admin';
  return (
    <div className="space-y-4">
      <div>
        <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">Program Access</p>
        <div className="flex flex-wrap gap-2">
          {PROGRAMS.map(prog => {
            const granted = member.programs.includes(prog.slug);
            const key = `${member.user_id}-${prog.slug}`;
            return (
              <button
                key={prog.slug}
                onClick={() => onToggleProgram(prog.slug, granted)}
                disabled={actionLoading === key}
                className={`inline-flex items-center gap-1.5 text-sm font-medium px-3 py-1.5 rounded-lg border transition-all ${
                  granted
                    ? 'bg-green-50 border-green-200 text-green-700 hover:bg-green-100'
                    : 'bg-white border-gray-200 text-gray-500 hover:bg-gray-50'
                }`}
              >
                {granted ? <Check className="w-3.5 h-3.5" /> : <X className="w-3.5 h-3.5" />}
                {prog.shortName}
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">KCSV Location Access</p>
        <div className="flex flex-wrap gap-2">
          {KCSV_LOCATIONS.map(loc => {
            const granted = member.locations.includes(loc.slug);
            const key = `${member.user_id}-${loc.slug}`;
            return (
              <button
                key={loc.slug}
                onClick={() => onToggleLocation(loc.slug, granted)}
                disabled={actionLoading === key}
                className={`inline-flex items-center gap-1.5 text-sm font-medium px-3 py-1.5 rounded-lg border transition-all ${
                  granted
                    ? 'bg-green-50 border-green-200 text-green-700 hover:bg-green-100'
                    : 'bg-white border-gray-200 text-gray-500 hover:bg-gray-50'
                }`}
              >
                {granted ? <Check className="w-3.5 h-3.5" /> : <X className="w-3.5 h-3.5" />}
                {loc.name}
              </button>
            );
          })}
        </div>
      </div>

      {canToggleTags && (
        <div>
          <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">App Access Tags</p>
          <div className="flex flex-wrap gap-3">
            <button
              onClick={() => onToggleTag(member.user_id, 'on_the_go_tag', !member.on_the_go_tag)}
              disabled={actionLoading === `${member.user_id}-on_the_go_tag`}
              className={`inline-flex items-center gap-2 text-sm font-medium px-3 py-2 rounded-lg border transition-all ${
                member.on_the_go_tag
                  ? 'bg-yellow-50 border-yellow-300 text-yellow-800 hover:bg-yellow-100'
                  : 'bg-white border-gray-200 text-gray-500 hover:bg-gray-50'
              }`}
            >
              <Smartphone className="w-4 h-4" />
              On-the-Go {member.on_the_go_tag ? 'Enabled' : 'Disabled'}
            </button>
            {canToggleAdminTag && (
              <button
                onClick={() => onToggleTag(member.user_id, 'admin_tag', !member.admin_tag)}
                disabled={actionLoading === `${member.user_id}-admin_tag`}
                className={`inline-flex items-center gap-2 text-sm font-medium px-3 py-2 rounded-lg border transition-all ${
                  member.admin_tag
                    ? 'bg-indigo-50 border-indigo-300 text-indigo-800 hover:bg-indigo-100'
                    : 'bg-white border-gray-200 text-gray-500 hover:bg-gray-50'
                }`}
              >
                <Shield className="w-4 h-4" />
                Admin Tag {member.admin_tag ? 'Enabled' : 'Disabled'}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// ── Add Staff Form ──

interface AddStaffFormProps {
  onCancel: () => void;
  onSuccess: () => void;
}

function AddStaffForm({ onCancel, onSuccess }: AddStaffFormProps) {
  const { user } = useAuth();
  const [formData, setFormData] = useState({
    email: '',
    password: '',
    fullName: '',
    phone: '',
    role: 'staff' as UserRole,
    programAffiliation: '',
  });
  const [selectedPrograms, setSelectedPrograms] = useState<string[]>([]);
  const [selectedLocations, setSelectedLocations] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);

  // When program affiliation changes, auto-grant that program
  function handleAffiliationChange(value: string) {
    setFormData(prev => ({ ...prev, programAffiliation: value }));
    if (value && !selectedPrograms.includes(value)) {
      setSelectedPrograms(prev => [...prev, value]);
    }
  }

  function toggleProgram(slug: string) {
    setSelectedPrograms(prev =>
      prev.includes(slug) ? prev.filter(p => p !== slug) : [...prev, slug]
    );
  }

  function toggleLocation(slug: string) {
    setSelectedLocations(prev =>
      prev.includes(slug) ? prev.filter(l => l !== slug) : [...prev, slug]
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const trimmedName = formData.fullName.trim();
    if (!trimmedName || trimmedName.split(/\s+/).length < 2) {
      setError('Please enter a first and last name for the employee.');
      return;
    }

    const trimmedPassword = formData.password.replace(/\s/g, '');
    if (trimmedPassword.length < 8) {
      setError('Password must be at least 8 characters including letters, numbers, and a symbol.');
      return;
    }
    if (!/[a-zA-Z]/.test(trimmedPassword) || !/\d/.test(trimmedPassword) || !/[^a-zA-Z0-9]/.test(trimmedPassword)) {
      setError('Password must include at least one letter, one number, and one symbol.');
      return;
    }

    const trimmedPhone = formData.phone.trim();
    if (trimmedPhone && !/^\d{10}$/.test(trimmedPhone.replace(/[^\d]/g, ''))) {
      setError('Phone number must be a standard 10-digit US number (e.g. 202-555-0123).');
      return;
    }

    setSubmitting(true);

    try {
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;
      if (!token) throw new Error('Not authenticated');

      const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/manage-staff`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          apikey: import.meta.env.VITE_SUPABASE_ANON_KEY,
        },
        body: JSON.stringify({
          action: 'create',
          email: formData.email,
          password: trimmedPassword,
          fullName: trimmedName,
          phone: trimmedPhone || undefined,
          role: formData.role,
          programAffiliation: formData.programAffiliation || undefined,
          programs: selectedPrograms,
          locations: selectedLocations,
          callerEmail: user?.email,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to create account');

      onSuccess();
    } catch (err) {
      setError(safeErrorMessage(err, 'Failed to create employee profile'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="max-w-3xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <button
          onClick={onCancel}
          className="flex items-center gap-2 text-sm font-medium text-gray-600 hover:text-foreground transition-colors"
        >
          <X className="w-4 h-4" />
          Cancel
        </button>
      </div>

      <div className="card">
        <h2 className="text-xl font-semibold mb-6 flex items-center gap-2">
          <UserPlus className="w-5 h-5 text-primary" />
          Add New Employee
        </h2>

        <form onSubmit={handleSubmit} className="space-y-6">
          {error && (
            <div className="bg-red-50 border border-red-200 rounded-lg p-4 text-red-700">{error}</div>
          )}

          <div className="grid md:grid-cols-2 gap-5">
            <div>
              <label className="block font-medium mb-2">
                Full Name <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                required
                className="input-field"
                value={formData.fullName}
                onChange={e => setFormData(prev => ({ ...prev, fullName: e.target.value }))}
                placeholder="First and last name"
              />
              <p className="text-xs text-gray-500 mt-1">Enter both a first and last name.</p>
            </div>

            <div>
              <label className="block font-medium mb-2">
                Email <span className="text-red-500">*</span>
              </label>
              <input
                type="email"
                required
                className="input-field"
                value={formData.email}
                onChange={e => setFormData(prev => ({ ...prev, email: e.target.value }))}
                placeholder="required"
              />
            </div>

            <div>
              <label className="block font-medium mb-2">
                Password <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  className="input-field pr-11"
                  value={formData.password}
                  onChange={e => setFormData(prev => ({ ...prev, password: e.target.value }))}
                  placeholder="At least 8 characters"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(v => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              <p className="text-xs text-gray-500 mt-1">Must be at least 8 characters including letters, numbers, and a symbol.</p>
            </div>

            <div>
              <label className="block font-medium mb-2">Phone</label>
              <input
                type="tel"
                className="input-field"
                value={formData.phone}
                onChange={e => {
                  const digits = e.target.value.replace(/[^\d]/g, '').slice(0, 10);
                  let formatted = digits;
                  if (digits.length > 6) formatted = `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`;
                  else if (digits.length > 3) formatted = `(${digits.slice(0, 3)}) ${digits.slice(3)}`;
                  else if (digits.length > 0) formatted = `(${digits}`;
                  setFormData(prev => ({ ...prev, phone: formatted }));
                }}
                placeholder="10-digit number, e.g. 202-555-0123"
              />
              <p className="text-xs text-gray-500 mt-1">Enter a 10-digit US phone number. Letters are not allowed.</p>
            </div>

            <div>
              <label className="block font-medium mb-2">
                Role <span className="text-red-500">*</span>
              </label>
              <select
                required
                className="select-field"
                value={formData.role}
                onChange={e => setFormData(prev => ({ ...prev, role: e.target.value as UserRole }))}
              >
                <option value="staff">Staff</option>
                <option value="ambassador">Ambassador</option>
                <option value="coordinator">Coordinator</option>
                <option value="finance">Finance</option>
                <option value="admin">Admin</option>
                <option value="executive">Executive</option>
                <option value="founder">Founder</option>
              </select>
            </div>

            <div>
              <label className="block font-medium mb-2">Program Affiliation</label>
              <select
                className="select-field"
                value={formData.programAffiliation}
                onChange={e => handleAffiliationChange(e.target.value)}
              >
                <option value="">Select program (optional)...</option>
                {PROGRAMS.map(p => (
                  <option key={p.slug} value={p.slug}>{p.name}</option>
                ))}
                <option value="all">All Programs</option>
              </select>
            </div>
          </div>

          {/* Program access toggles */}
          <div>
            <p className="text-sm font-semibold text-gray-600 mb-2">Program Access</p>
            <p className="text-xs text-gray-400 mb-3">Toggle which programs this person can view and report on.</p>
            <div className="flex flex-wrap gap-2">
              {PROGRAMS.map(prog => {
                const granted = selectedPrograms.includes(prog.slug);
                return (
                  <button
                    key={prog.slug}
                    type="button"
                    onClick={() => toggleProgram(prog.slug)}
                    className={`inline-flex items-center gap-1.5 text-sm font-medium px-3 py-2 rounded-lg border transition-all ${
                      granted
                        ? 'bg-green-50 border-green-200 text-green-700 hover:bg-green-100'
                        : 'bg-white border-gray-200 text-gray-500 hover:bg-gray-50'
                    }`}
                  >
                    {granted ? <Check className="w-4 h-4" /> : <X className="w-4 h-4" />}
                    {prog.shortName}
                  </button>
                );
              })}
            </div>
          </div>

          {/* KCSV location access toggles */}
          <div>
            <p className="text-sm font-semibold text-gray-600 mb-2">KCSV Location Access</p>
            <p className="text-xs text-gray-400 mb-3">Toggle which KCSV locations this person can view.</p>
            <div className="flex flex-wrap gap-2">
              {KCSV_LOCATIONS.map(loc => {
                const granted = selectedLocations.includes(loc.slug);
                return (
                  <button
                    key={loc.slug}
                    type="button"
                    onClick={() => toggleLocation(loc.slug)}
                    className={`inline-flex items-center gap-1.5 text-sm font-medium px-3 py-2 rounded-lg border transition-all ${
                      granted
                        ? 'bg-green-50 border-green-200 text-green-700 hover:bg-green-100'
                        : 'bg-white border-gray-200 text-gray-500 hover:bg-gray-50'
                    }`}
                  >
                    {granted ? <Check className="w-4 h-4" /> : <X className="w-4 h-4" />}
                    {loc.name}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex gap-4 pt-4">
            <button
              type="submit"
              disabled={submitting}
              className="btn-primary flex items-center gap-2"
            >
              {submitting ? (
                <>
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  Creating...
                </>
              ) : (
                'Create Employee Account'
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

// ── Helpers ──

function getRoleInfo(role: string) {
  switch (role) {
    case 'founder':
      return { label: 'FOUNDER', icon: <Shield className="w-3 h-3" />, bg: 'bg-amber-100 text-amber-700', badge: 'bg-amber-100 text-amber-700' };
    case 'executive':
      return { label: 'EXECUTIVE', icon: <Shield className="w-3 h-3" />, bg: 'bg-teal-100 text-teal-700', badge: 'bg-teal-100 text-teal-700' };
    case 'admin':
      return { label: 'ADMIN', icon: <UserCog className="w-3 h-3" />, bg: 'bg-blue-100 text-blue-700', badge: 'bg-blue-100 text-blue-700' };
    case 'coordinator':
      return { label: 'COORDINATOR', icon: <Briefcase className="w-3 h-3" />, bg: 'bg-purple-100 text-purple-700', badge: 'bg-purple-100 text-purple-700' };
    case 'ambassador':
      return { label: 'AMBASSADOR', icon: <Users className="w-3 h-3" />, bg: 'bg-emerald-100 text-emerald-700', badge: 'bg-emerald-100 text-emerald-700' };
    case 'finance':
      return { label: 'FINANCE', icon: <Briefcase className="w-3 h-3" />, bg: 'bg-cyan-100 text-cyan-700', badge: 'bg-cyan-100 text-cyan-700' };
    default:
      return { label: 'STAFF', icon: <Mail className="w-3 h-3" />, bg: 'bg-gray-100 text-gray-600', badge: 'bg-gray-100 text-gray-600' };
  }
}

interface ActionButtonProps {
  onClick: () => void;
  disabled?: boolean;
  title: string;
  className: string;
  children: React.ReactNode;
}

function ActionButton({ onClick, disabled, title, className, children }: ActionButtonProps) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors disabled:opacity-50 ${className}`}
    >
      {children}
    </button>
  );
}

// ── Invite Ambassador Form ──

interface InviteAmbassadorFormProps {
  onCancel: () => void;
  onSuccess: () => void;
}

function InviteAmbassadorForm({ onCancel, onSuccess }: InviteAmbassadorFormProps) {
  const [formData, setFormData] = useState({
    fullName: '',
    email: '',
    programAffiliation: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [inviteLink, setInviteLink] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const trimmedName = formData.fullName.trim();
    if (!trimmedName || trimmedName.split(/\s+/).length < 2) {
      setError('Please enter a first and last name for the ambassador.');
      return;
    }

    setSubmitting(true);
    try {
      const { data, error: rpcError } = await supabase.rpc('create_ambassador_invite', {
        p_full_name: trimmedName,
        p_email: formData.email.trim() || null,
        p_program_affiliation: formData.programAffiliation || null,
        p_expiry_days: 7,
      });
      if (rpcError) throw rpcError;
      if (!data || data.length === 0) throw new Error('Failed to generate invite link');

      const link = `${window.location.origin}/ambassador-signup?token=${data[0].token}`;
      setInviteLink(link);
    } catch (err) {
      setError(safeErrorMessage(err, 'Failed to create invite'));
    } finally {
      setSubmitting(false);
    }
  }

  function handleCopyLink() {
    if (!inviteLink) return;
    navigator.clipboard.writeText(inviteLink);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  if (inviteLink) {
    return (
      <div className="max-w-2xl mx-auto">
        <div className="card">
          <div className="flex items-center gap-3 mb-6">
            <div className="w-10 h-10 rounded-xl bg-green-100 flex items-center justify-center">
              <Check className="w-5 h-5 text-green-600" />
            </div>
            <div>
              <h2 className="text-xl font-semibold text-foreground">Invite Link Created</h2>
              <p className="text-sm text-gray-500">Share this secure link with the ambassador. It expires in 7 days.</p>
            </div>
          </div>

          <div className="bg-gray-50 border border-gray-200 rounded-xl p-4 mb-6">
            <label htmlFor="inviteLink" className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">
              Ambassador Invite Link
            </label>
            <div className="flex items-center gap-2">
              <input
                id="inviteLink"
                readOnly
                value={inviteLink}
                className="flex-1 bg-white border border-gray-200 rounded-lg px-3 py-2 text-sm text-gray-700 font-mono"
                onFocus={e => e.target.select()}
              />
              <button
                onClick={handleCopyLink}
                className="flex items-center gap-1.5 text-sm font-medium text-white bg-primary hover:bg-primary/90 px-4 py-2 rounded-lg transition-colors"
              >
                {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                {copied ? 'Copied!' : 'Copy'}
              </button>
            </div>
            <p className="text-xs text-gray-400 mt-2 flex items-center gap-1">
              <Clock className="w-3 h-3" />
              This link will expire 7 days from now. The ambassador must create their account before then.
            </p>
          </div>

          <div className="flex gap-4">
            <button
              onClick={() => {
                setInviteLink(null);
                setFormData({ fullName: '', email: '', programAffiliation: '' });
                onSuccess();
              }}
              className="btn-primary flex items-center gap-2"
            >
              <Check className="w-4 h-4" />
              Done
            </button>
            <button
              onClick={() => {
                setInviteLink(null);
                setFormData({ fullName: '', email: '', programAffiliation: '' });
              }}
              className="btn-outline"
            >
              Create Another Invite
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <button
          onClick={onCancel}
          className="flex items-center gap-2 text-sm font-medium text-gray-600 hover:text-foreground transition-colors"
        >
          <X className="w-4 h-4" />
          Cancel
        </button>
      </div>

      <div className="card">
        <h2 className="text-xl font-semibold mb-2 flex items-center gap-2">
          <Link2 className="w-5 h-5 text-accent" />
          Invite Ambassador
        </h2>
        <p className="text-sm text-gray-500 mb-6">
          Generate a secure, time-limited sign-up link for a new ambassador. They'll create their own account with this link.
        </p>

        <form onSubmit={handleSubmit} className="space-y-5">
          {error && (
            <div className="bg-red-50 border border-red-200 rounded-lg p-4 text-red-700">{error}</div>
          )}

          <div>
            <label htmlFor="inviteName" className="block font-medium mb-2">
              Ambassador Full Name <span className="text-red-500">*</span>
            </label>
            <input
              id="inviteName"
              type="text"
              required
              className="input-field"
              value={formData.fullName}
              onChange={e => setFormData(prev => ({ ...prev, fullName: e.target.value }))}
              placeholder="First and last name"
            />
            <p className="text-xs text-gray-500 mt-1">This name will be pre-filled on the ambassador's sign-up form.</p>
          </div>

          <div>
            <label htmlFor="inviteEmail" className="block font-medium mb-2">Email (optional)</label>
            <input
              id="inviteEmail"
              type="email"
              className="input-field"
              value={formData.email}
              onChange={e => setFormData(prev => ({ ...prev, email: e.target.value }))}
              placeholder="ambassador@example.com"
            />
            <p className="text-xs text-gray-500 mt-1">If provided, this will be pre-filled on the sign-up form. The ambassador can change it.</p>
          </div>

          <div>
            <label htmlFor="inviteProgram" className="block font-medium mb-2">Program Affiliation (optional)</label>
            <select
              id="inviteProgram"
              className="select-field"
              value={formData.programAffiliation}
              onChange={e => setFormData(prev => ({ ...prev, programAffiliation: e.target.value }))}
            >
              <option value="">Select program (optional)...</option>
              {PROGRAMS.map(p => (
                <option key={p.slug} value={p.slug}>{p.name}</option>
              ))}
              <option value="all">All Programs</option>
            </select>
          </div>

          <div className="flex gap-4 pt-4">
            <button
              type="submit"
              disabled={submitting}
              className="btn-primary flex items-center gap-2"
            >
              {submitting ? (
                <>
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  Generating...
                </>
              ) : (
                <>
                  <Link2 className="w-4 h-4" />
                  Generate Invite Link
                </>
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
