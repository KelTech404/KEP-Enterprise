import { supabase } from './supabase';
import type { Session } from '@supabase/supabase-js';

export type LogStatus = 'success' | 'error';

export interface LogEntry {
  action_type: string;
  status: LogStatus;
  error_message?: string;
  detail?: Record<string, unknown>;
}

export async function logAction(entry: LogEntry): Promise<void> {
  try {
    const { data: { session } } = await supabase.auth.getSession();
    const user = (session as Session | null)?.user;
    if (!user) return;

    await supabase.from('action_logs').insert({
      actor_id: user.id,
      actor_email: user.email || '',
      action_type: entry.action_type,
      status: entry.status,
      error_message: entry.error_message || null,
      detail: entry.detail || null,
    });
  } catch {
    // Logging is best-effort; never block user flow on a log failure
  }
}
