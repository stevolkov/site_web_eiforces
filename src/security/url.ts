// Validation centralisée des URL et liens issus du contenu éditable.
// Objectif : empêcher les schémas dangereux (javascript:, data:, vbscript:…)
// tout en conservant les liens légitimes (http/https, chemins internes, ancres).

const SAFE_HASH = /^#[A-Za-z0-9_-]*$/;

function hasControlChars(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) return true;
  }
  return false;
}

function isSafeRelativePath(raw: string): boolean {
  return raw.startsWith("/") && !raw.startsWith("//") && !raw.startsWith("/\\");
}

/**
 * Nettoie une URL de lien externe ou interne (bouton « Communiqué », etc.).
 * Retourne `fallback` si la valeur n'est pas sûre.
 */
export function sanitizeExternalUrl(value: unknown, fallback = "#"): string {
  if (typeof value !== "string") return fallback;
  const raw = value.trim();
  if (!raw) return fallback;
  if (hasControlChars(raw)) return fallback;

  if (raw.startsWith("#")) {
    return SAFE_HASH.test(raw) ? raw : fallback;
  }
  if (raw.startsWith("/")) {
    return isSafeRelativePath(raw) ? raw : fallback;
  }

  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return fallback;
    if (parsed.username || parsed.password) return fallback;
    return parsed.href;
  } catch {
    return fallback;
  }
}

/**
 * Nettoie une URL d'image ou de média. Autorise les chemins internes,
 * http(s) et les URL `blob:` créées localement par l'éditeur de médias.
 * Refuse notamment `data:` (vecteur XSS si ouvert dans un nouvel onglet).
 */
export function sanitizeMediaUrl(value: unknown, fallback = ""): string {
  if (typeof value !== "string") return fallback;
  const raw = value.trim();
  if (!raw) return fallback;
  if (hasControlChars(raw)) return fallback;

  if (raw.startsWith("blob:")) return /^blob:https?:\/\//i.test(raw) ? raw : fallback;
  if (raw.startsWith("/")) {
    return isSafeRelativePath(raw) ? raw : fallback;
  }

  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return fallback;
    if (parsed.username || parsed.password) return fallback;
    return parsed.href;
  } catch {
    return fallback;
  }
}

export function sanitizePhoneHref(value: unknown, fallback = "#"): string {
  if (typeof value !== "string") return fallback;
  if (hasControlChars(value)) return fallback;
  const cleaned = value.replace(/[^0-9+().\-\s]/g, "").trim();
  if (!cleaned || (cleaned.match(/[0-9]/g)?.length ?? 0) < 3) return fallback;
  return `tel:${cleaned}`;
}

export function sanitizeMailtoHref(value: unknown, fallback = "#"): string {
  if (typeof value !== "string") return fallback;
  const raw = value.trim();
  if (!raw || hasControlChars(raw)) return fallback;
  if (!/^[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}$/.test(raw)) {
    return fallback;
  }
  return `mailto:${raw}`;
}
