// Isi dengan Project URL dan anon/public key dari Supabase > Project Settings > API.
// Jangan pernah menaruh service_role key di browser.
export const SUPABASE_URL = "https://PROJECT-REF.supabase.co";
export const SUPABASE_ANON_KEY = "YOUR_SUPABASE_ANON_KEY";
export const supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
