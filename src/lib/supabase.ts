import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { isValidHttpUrl } from "./validation";

// Configuration Vite : les variables VITE_* sont intégrées au bundle client.
// La clé `anon` Supabase est publique par conception ; la sécurité repose sur
// les politiques RLS définies dans supabase/migrations.
const env = ((import.meta as unknown as { env?: Record<string, unknown> }).env ?? {});
const rawUrl = typeof env.VITE_SUPABASE_URL === "string" ? env.VITE_SUPABASE_URL.trim() : "";
const rawAnonKey = typeof env.VITE_SUPABASE_ANON_KEY === "string" ? env.VITE_SUPABASE_ANON_KEY.trim() : "";

export const isSupabaseConfigured = Boolean(rawUrl && rawAnonKey && isValidHttpUrl(rawUrl));

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(rawUrl, rawAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;
