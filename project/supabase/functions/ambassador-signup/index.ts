import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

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

    let body: {
      token: string;
      email: string;
      password: string;
      fullName: string;
      phone?: string | null;
      programAffiliation?: string | null;
    };
    try {
      body = await req.json();
    } catch {
      return new Response(
        JSON.stringify({ error: "Invalid request body" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const { token, email, password, fullName, phone, programAffiliation } = body;

    if (!token || !email || !password || !fullName) {
      return new Response(
        JSON.stringify({ error: "Missing required fields" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Validate the invite token before proceeding
    const { data: inviteData, error: inviteError } = await supabase.rpc(
      "validate_ambassador_invite",
      { p_token: token }
    );

    if (inviteError || !inviteData || inviteData.length === 0 || !inviteData[0].is_valid) {
      return new Response(
        JSON.stringify({ error: inviteData?.[0]?.message || "Invalid or expired invite token" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // The invite is issued to a specific address when one was recorded. Bind the
    // redemption to it so a token cannot be used to create an account under a
    // different email than the one the organization invited.
    const invitedEmail = (inviteData[0].email || "").trim().toLowerCase();
    if (invitedEmail && invitedEmail !== email.trim().toLowerCase()) {
      return new Response(
        JSON.stringify({ error: "This invitation can only be used with the email address it was sent to." }),
        { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Create the auth user
    const { data: newUser, error: createError } = await supabase.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    });

    if (createError) {
      if (createError.message.includes("already been registered")) {
        return new Response(
          JSON.stringify({ error: "An account with this email already exists. Please sign in instead." }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      console.error("Failed to create auth user:", createError.message);
      return new Response(
        JSON.stringify({ error: "Failed to create account" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const userId = newUser.user.id;

    // Complete the signup: claim the invite and create the staff profile with ambassador role
    const { error: completeError } = await supabase.rpc("complete_ambassador_signup", {
      p_token: token,
      p_user_id: userId,
      p_full_name: fullName,
      p_phone: phone || null,
      p_program_affiliation: programAffiliation || null,
    });

    if (completeError) {
      // Rollback: delete the auth user if profile creation failed
      await supabase.auth.admin.deleteUser(userId);
      console.error("Failed to complete ambassador signup:", completeError.message);
      return new Response(
        JSON.stringify({ error: "Failed to set up ambassador profile" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Log the action
    try {
      await supabase.from("action_logs").insert({
        actor_id: userId,
        actor_email: email,
        action_type: "ambassador_signup",
        status: "success",
        detail: { full_name: fullName, program_affiliation: programAffiliation },
      });
    } catch {
      // Best-effort logging
    }

    return new Response(
      JSON.stringify({ success: true, message: "Ambassador account created successfully" }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    console.error("ambassador-signup error:", err);
    return new Response(
      JSON.stringify({ error: "Internal server error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
