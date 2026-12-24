import { isSupabaseConfigured, supabase } from "../lib/supabase";

// Authentification du portail d'administration via Supabase Auth.
// L'autorisation réelle est portée par les policies RLS (public.is_staff() /
// public.is_admin()) : le rôle est relu depuis public.profiles à chaque session.

export type StaffRole = "admin" | "editor";

export type AdminProfile = {
  id: string;
  email: string | null;
  username: string | null;
  role: StaffRole;
};


export function isAdminAuthConfigured(): boolean {
  return isSupabaseConfigured && Boolean(supabase);
}

export function isStaffRole(role: unknown): role is StaffRole {
  return role === "admin" || role === "editor";
}

async function fetchProfile(userId: string): Promise<AdminProfile | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from("profiles")
    .select("id,email,username,role")
    .eq("id", userId)
    .maybeSingle();
  if (error || !data) return null;
  const profile = data as { id: string; email: string | null; username: string | null; role: string };
  if (!isStaffRole(profile.role)) return null;
  return { id: profile.id, email: profile.email, username: profile.username, role: profile.role };
}

export type Challenge = { id: string };
const idleLimit = 30 * 60 * 1000;
const activityKey = (id: string) => "eiforces:admin:last-activity:" + id;
function remember(id: string) {
  try { localStorage.setItem(activityKey(id), String(Date.now())); } catch { /* Mode privé */ }
}

function lastActivity(id: string) {
  try { return Number(localStorage.getItem(activityKey(id))) || 0; } catch { return 0; }
}

export async function signInAdmin(email: string, password: string): Promise<Challenge | null> {
  if (!supabase) throw new Error("Connexion non configurée.");
  const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
  if (error || !data.user) throw new Error("Vérifiez vos identifiants ou patientez avant de réessayer.");
  try {
    if (!await fetchProfile(data.user.id)) throw new Error();
    const verified = (data.user.factors ?? []).filter(f => f.status === "verified");
    const active = verified.find(f => f.factor_type === "totp");
    if (active) return { id: active.id };
    if (verified.length) throw new Error();
    remember(data.user.id);
    return null;
  } catch {
    await signOutAdmin();
    throw new Error("Accès refusé ou facteur de connexion indisponible. Contactez l’administrateur.");
  }
}

export async function verifyAdmin(factorId: string, code: string): Promise<void> {
  if (!supabase) throw new Error("Connexion impossible.");
  const { data, error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code });
  if (error) throw new Error("Code refusé. Vérifiez l’heure de votre téléphone et le code affiché.");
  if (data.user) remember(data.user.id);
  if (!await getCurrentAdmin()) {
    await signOutAdmin();
    throw new Error("Session refusée. Recommencez la connexion ou contactez l’administrateur.");
  }
}

export async function signOutAdmin(): Promise<void> {
  if (!supabase) return;
  await supabase.auth.signOut({ scope: "local" });
}

export async function getCurrentAdmin(): Promise<AdminProfile | null> {
  if (!supabase) return null;
  try {
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) return null;
    if (data.user.factors?.some(f => f.status === "verified")) {
      const level = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      if (level.error || level.data.currentLevel !== "aal2") return null;
    }
    const previous = lastActivity(data.user.id);
    if (previous && Date.now() - previous >= idleLimit) return null;
    return await fetchProfile(data.user.id);
  } catch { return null; }
}

export function onAdminAuthChange(callback: (profile: AdminProfile | null) => void): () => void {
  if (!supabase) return () => {};
  let generation = 0;
  const { data } = supabase.auth.onAuthStateChange((event, session) => {
    if (event === "INITIAL_SESSION") return;
    const change = ++generation;
    window.setTimeout(async () => {
      if (generation !== change) return;
      const updated = session ? await getCurrentAdmin() : null;
      if (generation === change) callback(updated);
    }, 0);
  });
  return () => { generation++; data.subscription.unsubscribe(); };
}

// Verrouillage local. Le projet conserve les politiques Supabase existantes.
export function monitorStaffSession(id: string, expired: () => void) {
  let last = lastActivity(id) || Date.now();
  let closed = false;
  if (!lastActivity(id)) remember(id);
  const check = () => {
    if (closed) return;
    last = Math.max(last, lastActivity(id));
    if (Date.now() - last >= idleLimit) {
      closed = true;
      expired();
      void signOutAdmin().catch(() => {});
    }
  };
  const mark = (event: Event) => {
    if (!event.isTrusted || closed) return;
    check();
    if (!closed && Date.now() - last > 1000) {
      last = Date.now();
      remember(id);
    }
  };
  const events = ["pointerdown", "keydown", "wheel", "touchstart"];
  for (const key of events) window.addEventListener(key, mark, { passive: true });
  document.addEventListener("visibilitychange", check);
  const timer = window.setInterval(check, 15000);
  return () => {
    closed = true;
    clearInterval(timer);
    for (const key of events) window.removeEventListener(key, mark);
    document.removeEventListener("visibilitychange", check);
  };
}
