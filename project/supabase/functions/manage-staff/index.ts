import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

interface CreateStaffRequest {
  action: "create";
  email: string;
  password: string;
  fullName: string;
  phone?: string;
  role: string;
  programAffiliation?: string;
  programs?: string[];
  locations?: string[];
  callerEmail?: string;
}

interface DeleteStaffRequest {
  action: "delete";
  userId: string;
}

interface ResetPasswordRequest {
  action: "reset_password";
  userId: string;
}

interface InviteRequest {
  action: "invite";
  email: string;
}

type StaffRequest =
  | CreateStaffRequest
  | DeleteStaffRequest
  | ResetPasswordRequest
  | InviteRequest;

function generatePassword(): string {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase();
}

async function logAction(
  supabase: ReturnType<typeof createClient>,
  entry: {
    actor_id: string;
    actor_email: string;
    action_type: string;
    status: 'success' | 'error';
    error_message?: string;
    detail?: Record<string, unknown>;
  }
) {
  try {
    await supabase.from('action_logs').insert({
      actor_id: entry.actor_id,
      actor_email: entry.actor_email,
      action_type: entry.action_type,
      status: entry.status,
      error_message: entry.error_message || null,
      detail: entry.detail || null,
    });
  } catch (err) {
    console.error('Failed to log action:', err);
  }
}

const PRIVILEGED_TARGET_ROLES = ["founder", "executive", "admin", "finance"];

/**
 * Guards destructive actions (delete, password reset) against a privileged target.
 * Only founders and admins may perform them at all, and only a founder may act on
 * an account that itself holds a privileged role. Returns a Response to send back
 * when the action must be refused, or null when it may proceed.
 */
async function guardPrivilegedTarget(
  supabase: ReturnType<typeof createClient>,
  callerRole: string | undefined,
  targetUserId: string
): Promise<Response | null> {
  const refuse = (message: string, status: number) =>
    new Response(
      JSON.stringify({ error: message }),
      { status, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );

  if (callerRole !== "founder" && callerRole !== "admin") {
    return refuse("Forbidden: founder or admin access required for this action", 403);
  }

  const { data: targetRoleRow, error: targetRoleError } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", targetUserId)
    .maybeSingle();

  if (targetRoleError) {
    console.error("Failed to read target role:", targetRoleError.message);
    return refuse("Could not verify the target account", 400);
  }

  const targetRole = targetRoleRow?.role as string | undefined;
  if (targetRole && PRIVILEGED_TARGET_ROLES.includes(targetRole) && callerRole !== "founder") {
    return refuse("Forbidden: only a founder can act on this account", 403);
  }

  return null;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      { auth: { autoRefreshToken: false, persistSession: false } }
    );

    // Verify the caller is authenticated and is founder/admin
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(
        JSON.stringify({ error: "Unauthorized" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const token = authHeader.replace("Bearer ", "");
    const { data: userData, error: authError } = await supabase.auth.getUser(token);

    if (authError || !userData.user) {
      return new Response(
        JSON.stringify({ error: "Unauthorized" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Check role
    const { data: roleData } = await supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", userData.user.id)
      .maybeSingle();

    const callerRole = roleData?.role;
    if (callerRole !== "founder" && callerRole !== "admin" && callerRole !== "executive" && callerRole !== "finance") {
      return new Response(
        JSON.stringify({ error: "Forbidden: admin, founder, executive, or finance access required" }),
        { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    let body: StaffRequest;
    try {
      body = await req.json();
    } catch {
      return new Response(
        JSON.stringify({ error: "Invalid request body" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // ── CREATE ──
    if (body.action === "create") {
      const { email, password, fullName, phone, role, programAffiliation, programs, locations } = body;

      if (!email || !password || !fullName || !role) {
        return new Response(
          JSON.stringify({ error: "Missing required fields" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      if (!["founder", "executive", "admin", "coordinator", "staff", "ambassador", "finance"].includes(role)) {
        return new Response(
          JSON.stringify({ error: "Invalid role" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      // Only founders can create founder accounts
      if (role === "founder" && callerRole !== "founder") {
        return new Response(
          JSON.stringify({ error: "Only founders can create founder accounts" }),
          { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      // Only founders and executives can create executive accounts
      if (role === "executive" && callerRole !== "founder" && callerRole !== "executive") {
        return new Response(
          JSON.stringify({ error: "Only founders or executives can create executive accounts" }),
          { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      // Only founders, executives, and admins can create finance accounts
      if (role === "finance" && callerRole !== "founder" && callerRole !== "executive" && callerRole !== "admin") {
        return new Response(
          JSON.stringify({ error: "Only founders, executives, or admins can create finance accounts" }),
          { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      // Only founders and admins can create administrator accounts
      if (role === "admin" && callerRole !== "founder" && callerRole !== "admin") {
        return new Response(
          JSON.stringify({ error: "Only founders or admins can create administrator accounts" }),
          { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      // Create auth user
      const { data: newUser, error: createError } = await supabase.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
      });

      if (createError) {
        console.error("Failed to create auth user:", createError.message);
        await logAction(supabase, {
          actor_id: userData.user.id,
          actor_email: body.callerEmail || userData.user.email || '',
          action_type: 'create_employee',
          status: 'error',
          error_message: 'Failed to create authentication account',
          detail: { email, role },
        });
        return new Response(
          JSON.stringify({ error: "Failed to create employee profile" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const userId = newUser.user.id;

      // Create profile + set role + set access via RPC
      // Filter out 'all' from programs — 'all' is a UI-only sentinel meaning
      // "grant access to every program", not a valid program slug for the DB.
      const validProgramSlugs = ["aip", "kcsv", "gateway", "youthnow"];
      let programsToGrant = (programs || []).filter(
        (p: string) => validProgramSlugs.includes(p)
      );
      if ((programs || []).includes("all")) {
        programsToGrant = validProgramSlugs;
      }
      const validLocationSlugs = ["kcsv-ch", "kcsv-garfield", "kcsv-kh"];
      const locationsToGrant = (locations || []).filter(
        (l: string) => validLocationSlugs.includes(l)
      );

      const { error: profileError } = await supabase.rpc("create_staff_profile", {
        p_user_id: userId,
        p_full_name: fullName,
        p_phone: phone || null,
        p_program_affiliation: programAffiliation === "all" ? null : (programAffiliation || null),
        p_role: role,
        p_programs: programsToGrant,
        p_locations: locationsToGrant,
      });

      if (profileError) {
        await supabase.auth.admin.deleteUser(userId);
        console.error("Failed to create staff profile:", profileError.message);
        await logAction(supabase, {
          actor_id: userData.user.id,
          actor_email: body.callerEmail || userData.user.email || '',
          action_type: 'create_employee',
          status: 'error',
          error_message: 'Failed to create employee profile record',
          detail: { email, role },
        });
        return new Response(
          JSON.stringify({ error: "Failed to create employee profile" }),
          { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      await logAction(supabase, {
        actor_id: userData.user.id,
        actor_email: body.callerEmail || userData.user.email || '',
        action_type: 'create_employee',
        status: 'success',
        detail: { email, role },
      });

      return new Response(
        JSON.stringify({ success: true, userId, email, message: "Employee profile created" }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // ── DELETE ──
    if (body.action === "delete") {
      const { userId } = body as DeleteStaffRequest;
      if (!userId) {
        return new Response(
          JSON.stringify({ error: "Missing userId" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      // Prevent self-deletion
      if (userId === userData.user.id) {
        return new Response(
          JSON.stringify({ error: "Cannot delete your own account" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const deleteGuard = await guardPrivilegedTarget(supabase, callerRole, userId);
      if (deleteGuard) return deleteGuard;

      // Remove access records first
      await supabase.rpc("remove_staff_access", { p_user_id: userId });

      // Delete auth user
      const { error: deleteError } = await supabase.auth.admin.deleteUser(userId);

      if (deleteError) {
        console.error("Failed to delete user:", deleteError.message);
        await logAction(supabase, {
          actor_id: userData.user.id,
          actor_email: userData.user.email || '',
          action_type: 'delete_employee',
          status: 'error',
          error_message: 'Failed to delete employee account',
          detail: {},
        });
        return new Response(
          JSON.stringify({ error: "Failed to delete employee profile" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      await logAction(supabase, {
        actor_id: userData.user.id,
        actor_email: userData.user.email || '',
        action_type: 'delete_employee',
        status: 'success',
        detail: {},
      });

      return new Response(
        JSON.stringify({ success: true, message: "Employee profile deleted" }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // ── RESET PASSWORD ──
    if (body.action === "reset_password") {
      const { userId } = body as ResetPasswordRequest;
      if (!userId) {
        return new Response(
          JSON.stringify({ error: "Missing userId" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const resetGuard = await guardPrivilegedTarget(supabase, callerRole, userId);
      if (resetGuard) return resetGuard;

      const newPassword = generatePassword();

      const { error: updateError } = await supabase.auth.admin.updateUserById(userId, {
        password: newPassword,
        email_confirm: true,
      });

      if (updateError) {
        console.error("Failed to reset password:", updateError.message);
        await logAction(supabase, {
          actor_id: userData.user.id,
          actor_email: userData.user.email || '',
          action_type: 'reset_password',
          status: 'error',
          error_message: 'Password reset failed',
          detail: {},
        });
        return new Response(
          JSON.stringify({ error: "Failed to reset password" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      await logAction(supabase, {
        actor_id: userData.user.id,
        actor_email: userData.user.email || '',
        action_type: 'reset_password',
        status: 'success',
        detail: {},
      });

      return new Response(
        JSON.stringify({ success: true, password: newPassword, message: "Password reset" }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // ── INVITE (send password reset email) ──
    if (body.action === "invite") {
      const { email } = body as InviteRequest;
      if (!email) {
        return new Response(
          JSON.stringify({ error: "Missing email" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const { error: inviteError } = await supabase.auth.admin.inviteUserByEmail(email);

      if (inviteError) {
        console.error("Failed to send invite:", inviteError.message);
        await logAction(supabase, {
          actor_id: userData.user.id,
          actor_email: userData.user.email || '',
          action_type: 'invite_employee',
          status: 'error',
          error_message: 'Invitation email failed to send',
          detail: {},
        });
        return new Response(
          JSON.stringify({ error: "Failed to send invitation email" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      await logAction(supabase, {
        actor_id: userData.user.id,
        actor_email: userData.user.email || '',
        action_type: 'invite_employee',
        status: 'success',
        detail: {},
      });

      return new Response(
        JSON.stringify({ success: true, message: "Invitation email sent" }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    return new Response(
      JSON.stringify({ error: "Unknown action" }),
      { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    console.error("manage-staff error:", err);
    return new Response(
      JSON.stringify({ error: "Internal server error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
