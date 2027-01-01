/**
 * Public browser configuration for Easy Print.
 * SUPABASE_URL and SUPABASE_ANON_KEY must be set in Vercel project env vars.
 * The anon/publishable key is public by design; never expose service_role here.
 */
module.exports = function handler(_req, res) {
  const supabaseUrl = process.env.SUPABASE_URL || "";
  const anonKey = process.env.SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";

  res.setHeader("Content-Type", "application/javascript; charset=utf-8");
  res.setHeader("Cache-Control", "no-store, max-age=0");

  const payload = {
    supabaseUrl,
    anonKey,
    createJobEndpoint: supabaseUrl ? supabaseUrl.replace(/\\/$/, "") + "/functions/v1/create-print-job" : "",
    jobStatusEndpoint: "",
    ownerDashboardEnabled: Boolean(supabaseUrl && anonKey)
  };

  res.status(200).send("window.EASY_PRINT_CONFIG = Object.freeze(" + JSON.stringify(payload) + ");");
};
