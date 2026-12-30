// Isi dengan Project URL dan anon/public key dari Supabase > Project Settings > API.
// Jangan pernah menaruh service_role key di browser.
export const SUPABASE_URL = "https://falqepmoxycxldayaxgo.supabase.co";
export const SUPABASE_ANON_KEY = "sb_publishable_-y05fCHidvz9YD7qequh7Q_VemG6fZl";
export const supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
