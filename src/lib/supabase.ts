import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { isValidHttpUrl } from "./validation";

// Configuration Vite : les variables VITE_* sont intégrées au bundle client.
// La clé `anon` Supabase est publique par conception ; la sécurité repose sur
// les politiques RLS définies dans supabase/migrations.
const env = ((import.meta as unknown as { env?: Record<string, unknown> }).env ?? {});
const rawUrl = typeof env.VITE_SUPABASE_URL === "string" ? env.VITE_SUPABASE_URL.trim() : "";
const rawAnonKey = typeof env.VITE_SUPABASE_ANON_KEY === "string" ? env.VITE_SUPABASE_ANON_KEY.trim() : "";

// Normalise l'URL : on ne garde que l'origine (ex. si l'utilisateur a copié
// l'endpoint REST « https://xxx.supabase.co/rest/v1/ », on retire le chemin).
function normalizeSupabaseUrl(value: string): string {
  if (!value || !isValidHttpUrl(value)) return "";
  try {
    const parsed = new URL(value);
    if (parsed.username || parsed.password) return "";
    return parsed.origin;
  } catch {
    return "";
  }
}

const supabaseUrl = normalizeSupabaseUrl(rawUrl);

// URL normalisée du projet Supabase (sans chemin /rest/v1). Utilisée par les
// images éditoriales migrées vers Storage et par le client Supabase.
export const SUPABASE_URL = supabaseUrl;

export const isSupabaseConfigured = Boolean(supabaseUrl && rawAnonKey);

// Les contenus éditoriaux et la médiathèque doivent refléter immédiatement une
// publication ou un remplacement d'image. Les réponses PostgREST ne portent pas
// d'en-tête de cache explicite : on force donc les requêtes du client à ne jamais
// être servies depuis le cache HTTP du navigateur.
const noStoreFetch: typeof fetch = (input, init) => fetch(input, { ...init, cache: "no-store" });

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, rawAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
      global: {
        fetch: noStoreFetch,
      },
    })
  : null;
