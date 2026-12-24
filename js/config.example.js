// Tapino Supabase config — TEMPLATE (no real keys here).
//
// Copy these two values into js/config.js:
//   url     → Supabase Dashboard → Settings → API → Project URL
//   anonKey → Supabase Dashboard → Settings → API → anon public key
//
// The anon key is a PUBLIC key: it is safe in the browser because Row Level
// Security (supabase/schema.sql) decides what each user can see.
// NEVER put the service_role key here or anywhere in the frontend.
export const SUPABASE_CONFIG = {
  url: "", // e.g. "https://YOUR-PROJECT-REF.supabase.co"
  anonKey: "", // e.g. "eyJhbGciOi..." (anon public key only)
};
