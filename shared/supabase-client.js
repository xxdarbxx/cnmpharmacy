// Shared Supabase client for CNM Pharmacy (admin + POS)
// Loaded as an ES module: <script type="module" src="/shared/supabase-client.js"></script>
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const SUPABASE_URL = 'https://efeopuglblxapfxokpqz.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_hnjWhJeU13EjxMOFB7hIFg_bsfeatJL';

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);

// Redirects to the login page if there is no active session.
// Returns the session's user + profile row ({ id, full_name, role }) on success.
export async function requireSession(redirectTo = '/admin/login.html') {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) {
    window.location.href = redirectTo;
    return null;
  }
  const { data: profile, error } = await supabase
    .from('profiles')
    .select('id, full_name, role')
    .eq('id', session.user.id)
    .single();
  if (error || !profile) {
    window.location.href = redirectTo;
    return null;
  }
  return { user: session.user, profile };
}

export async function signOut(redirectTo = '/admin/login.html') {
  await supabase.auth.signOut();
  window.location.href = redirectTo;
}
