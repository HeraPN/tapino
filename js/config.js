// Tapino Supabase config.
//
// Fill these two values from your Supabase project
// (Dashboard → Settings → API), then the app switches from demo mode to
// real mode with manager login and a private database:
//   url     → Project URL
//   anonKey → anon public key
//
// The anon key is a PUBLIC key: it is safe in the browser because Row Level
// Security (supabase/schema.sql) decides what each user can see.
// NEVER put the service_role key here or anywhere in the frontend.
// Leave both empty to keep the local demo mode.
export const SUPABASE_CONFIG = {
  url: "",
  anonKey: "",
};
