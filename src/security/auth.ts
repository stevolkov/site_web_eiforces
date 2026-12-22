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

export type AdminLoginResult =
  | { ok: true; profile: AdminProfile }
  | {
      ok: false;
      reason: "not_configured" | "invalid" | "not_admin" | "network";
      code?: string;
      message?: string;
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

export async function signInAdmin(email: string, password: string): Promise<AdminLoginResult> {
  if (!supabase) return { ok: false, reason: "not_configured" };

  const cleanEmail = typeof email === "string" ? email.trim().toLowerCase() : "";
  const cleanPassword = typeof password === "string" ? password : "";
  if (!cleanEmail || !cleanPassword) return { ok: false, reason: "invalid" };

  try {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: cleanEmail,
      password: cleanPassword,
    });
    if (error || !data.user) {
      return {
        ok: false,
        reason: "invalid",
        code: error?.code,
        message: error?.message,
      };
    }

    const profile = await fetchProfile(data.user.id);
    if (!profile) {
      await supabase.auth.signOut();
      return {
        ok: false,
        reason: "not_admin",
        message: "Ce compte n'a pas le rôle administrateur ou éditeur.",
      };
    }
    return { ok: true, profile };
  } catch {
    return { ok: false, reason: "network" };
  }
}

export async function signOutAdmin(): Promise<void> {
  if (!supabase) return;
  try {
    await supabase.auth.signOut();
  } catch {
    // Déconnexion locale déjà effectuée par le client Supabase.
  }
}

export async function getCurrentAdmin(): Promise<AdminProfile | null> {
  if (!supabase) return null;
  try {
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) return null;
    const profile = await fetchProfile(data.user.id);
    if (!profile) {
      await supabase.auth.signOut();
      return null;
    }
    return profile;
  } catch {
    return null;
  }
}

/**
 * S'abonne aux changements de session Supabase Auth et résout le profil staff.
 * Retourne une fonction de désabonnement.
 */
export function onAdminAuthChange(callback: (profile: AdminProfile | null) => void): () => void {
  if (!supabase) {
    callback(null);
    return () => undefined;
  }

  const resolve = async (userId: string | null) => {
    if (!userId) {
      callback(null);
      return;
    }
    const profile = await fetchProfile(userId);
    callback(profile);
  };

  const { data } = supabase.auth.onAuthStateChange((_event, session) => {
    // On diffère la requête profil pour ne pas bloquer le callback Supabase.
    const run = () => {
      void resolve(session?.user?.id ?? null);
    };
    if (typeof window !== "undefined") window.setTimeout(run, 0);
    else run();
  });

  return () => data.subscription.unsubscribe();
}
