// Validation et normalisation partagées côté client.
// Ces contrôles améliorent l'expérience et réduisent les requêtes inutiles,
// mais les règles faisant autorité restent les contraintes SQL et les policies RLS.

const EMAIL_RE = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}$/;

export function isValidHttpUrl(value: unknown): boolean {
  if (typeof value !== "string") return false;
  try {
    const parsed = new URL(value.trim());
    return (parsed.protocol === "https:" || parsed.protocol === "http:") && !parsed.username && !parsed.password;
  } catch {
    return false;
  }
}

export function isValidEmail(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const normalized = value.trim().toLowerCase();
  if (normalized.length < 5 || normalized.length > 254) return null;
  return EMAIL_RE.test(normalized) ? normalized : null;
}

export function clampText(value: unknown, maxLength: number): string {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, maxLength);
}

/**
 * Nettoie un nom de fichier pour une clé Supabase Storage :
 * pas de chemin, pas de caractères de contrôle, extension conservée.
 */
function stripControlChars(value: string): string {
  let out = "";
  for (const ch of value) {
    const code = ch.codePointAt(0) ?? 0;
    if (code > 0x1f && code !== 0x7f) out += ch;
  }
  return out;
}

export function sanitizeStorageFileName(name: string): string {
  const base = typeof name === "string" ? name.split(/[\\/]/).pop() ?? "" : "";
  const cleaned = stripControlChars(base)
    .replace(/[^A-Za-z0-9._-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^[-.]+|[-.]+$/g, "")
    .slice(0, 120);
  return cleaned || "fichier";
}
