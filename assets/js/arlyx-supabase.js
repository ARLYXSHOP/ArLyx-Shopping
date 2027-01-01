import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.89.0/+esm";

const SUPABASE_URL = "https://rlguupvdrjmpxjdttizr.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_0RIn9vEEKFghnmjwFmV_zg_zVMT3iWw";

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
});

export function showAuthMessage(element, message, success = false) {
  if (!element) return;
  element.textContent = message;
  element.style.display = "block";
  element.style.color = success ? "#75dba6" : "#ff8585";
}
