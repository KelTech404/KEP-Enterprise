import { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { User, Session } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';

export type UserRole = 'founder' | 'executive' | 'admin' | 'staff' | 'coordinator' | 'ambassador' | 'finance';

export interface StaffProfile {
  fullName: string;
  phone: string | null;
  programAffiliation: string | null;
  isActive: boolean;
  onTheGoTag: boolean;
  adminTag: boolean;
}

interface AuthContextType {
  user: User | null;
  session: Session | null;
  role: UserRole | null;
  profile: StaffProfile | null;
  programs: string[];
  locations: string[];
  loading: boolean;
  signIn: (email: string, password: string) => Promise<{ error: Error | null }>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

async function fetchRole(userId: string): Promise<UserRole | null> {
  const { data, error } = await supabase
    .from('user_roles')
    .select('role')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) {
    console.warn('Failed to fetch user role:', error.message);
    return null;
  }
  return (data?.role as UserRole) ?? null;
}

async function fetchProfile(userId: string): Promise<StaffProfile | null> {
  const { data, error } = await supabase
    .from('staff_profiles')
    .select('full_name, phone, program_affiliation, is_active, on_the_go_tag, admin_tag')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) {
    console.warn('Failed to fetch staff profile:', error.message);
    return null;
  }
  if (!data) return null;
  return {
    fullName: data.full_name,
    phone: data.phone,
    programAffiliation: data.program_affiliation,
    isActive: data.is_active,
    onTheGoTag: data.on_the_go_tag ?? false,
    adminTag: data.admin_tag ?? false,
  };
}

async function fetchPrograms(userId: string): Promise<string[]> {
  const { data, error } = await supabase
    .from('staff_program_access')
    .select('program')
    .eq('user_id', userId);
  if (error) {
    console.warn('Failed to fetch program access:', error.message);
    return [];
  }
  return (data || []).map(r => r.program);
}

async function fetchLocations(userId: string): Promise<string[]> {
  const { data, error } = await supabase
    .from('staff_location_access')
    .select('location')
    .eq('user_id', userId);
  if (error) {
    console.warn('Failed to fetch location access:', error.message);
    return [];
  }
  return (data || []).map(r => r.location);
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [role, setRole] = useState<UserRole | null>(null);
  const [profile, setProfile] = useState<StaffProfile | null>(null);
  const [programs, setPrograms] = useState<string[]>([]);
  const [locations, setLocations] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  async function loadUserData(userId: string) {
    setLoading(true);
    try {
      const [r, p, progs, locs] = await Promise.all([
        fetchRole(userId),
        fetchProfile(userId),
        fetchPrograms(userId),
        fetchLocations(userId),
      ]);
      setRole(r);
      setProfile(p);
      setPrograms(progs);
      setLocations(locs);
    } catch (err) {
      console.error('Failed to load user data:', err);
      setRole(null);
      setProfile(null);
      setPrograms([]);
      setLocations([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setUser(session?.user ?? null);
      if (session?.user) {
        loadUserData(session.user.id);
      } else {
        setLoading(false);
      }
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
      setUser(session?.user ?? null);
      if (session?.user) {
        (async () => {
          await loadUserData(session.user.id);
        })();
      } else {
        setRole(null);
        setProfile(null);
        setPrograms([]);
        setLocations([]);
        setLoading(false);
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  const signIn = async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    return { error };
  };

  const signOut = async () => {
    try {
      await supabase.auth.signOut();
    } catch (err) {
      console.error('Sign out failed:', err);
    } finally {
      setSession(null);
      setUser(null);
      setRole(null);
      setProfile(null);
      setPrograms([]);
      setLocations([]);
    }
  };

  return (
    <AuthContext.Provider value={{ user, session, role, profile, programs, locations, loading, signIn, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
