import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

function generatePassword(prefix: string): string {
  const bytes = new Uint8Array(5);
  crypto.getRandomValues(bytes);
  const token = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase();
  return `${prefix}-${token}`;
}

const KEP_ACCOUNTS = [
  {
    email: "founder@kenterprise.org",
    dbRole: "founder",
    fullName: "KEP Founder",
    passwordPrefix: "KEP-Founder",
    description: "Executive Dashboard — org-wide metrics, program oversight, CSV export, staff management.",
    programs: ["aip", "kcsv", "gateway", "youthnow"],
    locations: ["kcsv-ch", "kcsv-garfield", "kcsv-kh"],
  },
  {
    email: "admin@kenterprise.org",
    dbRole: "admin",
    fullName: "KEP Admin",
    passwordPrefix: "KEP-Admin",
    description: "Admin Dashboard — same access as Founder: all programs, budget, and financial data.",
    programs: ["aip", "kcsv", "gateway", "youthnow"],
    locations: ["kcsv-ch", "kcsv-garfield", "kcsv-kh"],
  },
  {
    email: "coordinator@kenterprise.org",
    dbRole: "coordinator",
    fullName: "KEP Coordinator",
    passwordPrefix: "KEP-Coord",
    description: "Coordinator — data entry access. Can submit reports but cannot edit or view financial data.",
    programs: ["aip", "kcsv"],
    locations: ["kcsv-ch", "kcsv-garfield", "kcsv-kh"],
  },
  {
    email: "staff@kenterprise.org",
    dbRole: "staff",
    fullName: "KEP Staff",
    passwordPrefix: "KEP-Staff",
    description: "Staff Dashboard — operational view, ambassador management, AIP reporting.",
    programs: ["aip"],
    locations: [],
  },
  {
    email: "finance@kenterprise.org",
    dbRole: "finance",
    fullName: "KEP Finance",
    passwordPrefix: "KEP-Finance",
    description: "Finance — budget management, receipt collection, financial reconciliation, staff data and submissions oversight.",
    programs: ["aip", "kcsv", "gateway", "youthnow"],
    locations: ["kcsv-ch", "kcsv-garfield", "kcsv-kh"],
  },
];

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

    // ── AUTHENTICATION + AUTHORIZATION ──
    // This function creates accounts and resets passwords with the service role,
    // so it must never run for an anonymous caller. Require a valid session that
    // belongs to a founder or admin.
    const authHeader = req.headers.get("Authorization");
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return new Response(
        JSON.stringify({ error: "Unauthorized" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const callerToken = authHeader.replace("Bearer ", "").trim();
    const { data: callerData, error: callerError } = await supabase.auth.getUser(callerToken);

    if (callerError || !callerData?.user) {
      return new Response(
        JSON.stringify({ error: "Unauthorized" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const { data: callerRoleRow } = await supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", callerData.user.id)
      .maybeSingle();

    const callerRole = callerRoleRow?.role;
    if (callerRole !== "founder" && callerRole !== "admin") {
      return new Response(
        JSON.stringify({ error: "Forbidden: founder or admin access required" }),
        { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const { data: userList } = await supabase.auth.admin.listUsers();
    const allUsers = userList?.users ?? [];

    const results: { email: string; role: string; status: string; password?: string }[] = [];

    for (const account of KEP_ACCOUNTS) {
      const password = generatePassword(account.passwordPrefix);
      let userId: string;

      const match = allUsers.find((u) => u.email === account.email);

      if (match) {
        userId = match.id;
        await supabase.auth.admin.updateUserById(match.id, {
          password,
          email_confirm: true,
        });
        results.push({ email: account.email, role: account.dbRole, status: "reset", password });
      } else {
        const { data: newUser, error: createErr } = await supabase.auth.admin.createUser({
          email: account.email,
          password,
          email_confirm: true,
        });

        if (createErr) {
          results.push({ email: account.email, role: account.dbRole, status: "error" });
          continue;
        }

        userId = newUser.user.id;
        results.push({ email: account.email, role: account.dbRole, status: "created", password });
      }

      // Set role
      await supabase
        .from("user_roles")
        .upsert({ user_id: userId, role: account.dbRole }, { onConflict: "user_id" });

      // Create/update staff profile
      await supabase
        .from("staff_profiles")
        .upsert({
          user_id: userId,
          full_name: account.fullName,
          is_active: true,
          program_affiliation: account.programs.length === 4 ? "all" : account.programs[0] || null,
        }, { onConflict: "user_id" });

      // Set program access
      for (const prog of account.programs) {
        await supabase
          .from("staff_program_access")
          .upsert({ user_id: userId, program: prog }, { onConflict: "user_id,program" });
      }

      // Set location access
      for (const loc of account.locations) {
        await supabase
          .from("staff_location_access")
          .upsert({ user_id: userId, location: loc }, { onConflict: "user_id,location" });
      }

      // Store the account listing for the sign-in page. The password is deliberately
      // NOT persisted: it is returned once in this response to the founder/admin who
      // triggered the setup, so no readable copy of a working credential is stored.
      await supabase
        .from("demo_credentials")
        .upsert(
          {
            role: account.dbRole,
            email: account.email,
            password: "",
            description: account.description,
          },
          { onConflict: "role" }
        );
    }

    return new Response(
      JSON.stringify({ message: "Demo accounts set up successfully.", results }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    console.error("setup-demo-users error:", err);
    return new Response(
      JSON.stringify({ error: "Internal server error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
