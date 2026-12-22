// Authentification locale du portail d'administration.
//
// IMPORTANT : ce site est une application statique sans backend. Ce module
// remplace les identifiants codés en dur et la session booléenne stockée en
// localStorage par une vérification PBKDF2-SHA256 configurable, une session
// aléatoire à durée limitée (sessionStorage) et un verrouillage après échecs.
// Il ne constitue PAS une frontière de sécurité côté serveur : toute logique
// exécutée dans le navigateur reste contournable par un utilisateur qui
// contrôle son navigateur. Voir docs/security/SECURITY_REMAINING_RISKS.md.

export const PASSWORD_HASH_PREFIX = "pbkdf2_sha256";
export const PBKDF2_ITERATIONS = 600_000;
export const MIN_PBKDF2_ITERATIONS = 100_000;
export const MAX_PBKDF2_ITERATIONS = 1_000_000;

export const ADMIN_SESSION_KEY = "eiforces_admin_session";
export const ADMIN_LEGACY_AUTH_KEY = "eiforces_admin_auth";
export const ADMIN_LOCKOUT_KEY = "eiforces_admin_lockout";
export const SESSION_TTL_MS = 30 * 60 * 1000;
export const MAX_LOGIN_ATTEMPTS = 5;
export const LOCKOUT_DURATION_MS = 15 * 60 * 1000;

const MAX_USERNAME_LENGTH = 128;
const MAX_PASSWORD_LENGTH = 256;

export type AdminConfig = {
  username: string;
  passwordHash: string;
};

export type AdminSession = {
  token: string;
  username: string;
  createdAt: number;
  expiresAt: number;
};

export type LoginResult =
  | { ok: true; session: AdminSession }
  | { ok: false; reason: "not_configured" | "locked" | "invalid"; retryAfterMs?: number };

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

function base64ToBytes(value: string): Uint8Array<ArrayBuffer> | null {
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(value)) return null;
  try {
    const binary = atob(value);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    return bytes;
  } catch {
    return null;
  }
}

function bytesToBase64Url(bytes: Uint8Array): string {
  return bytesToBase64(bytes).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a[i] ^ b[i];
  return diff === 0;
}

function getSubtleCrypto(): SubtleCrypto | null {
  if (typeof globalThis.crypto === "undefined" || !globalThis.crypto.subtle) return null;
  return globalThis.crypto.subtle;
}

async function derivePasswordBits(
  password: string,
  salt: Uint8Array<ArrayBuffer>,
  iterations: number,
): Promise<Uint8Array<ArrayBuffer> | null> {
  const subtle = getSubtleCrypto();
  if (!subtle) return null;
  const encoder = new TextEncoder();
  const keyMaterial = await subtle.importKey(
    "raw",
    encoder.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations },
    keyMaterial,
    256,
  );
  return new Uint8Array(bits);
}

export function parsePasswordHash(
  stored: string,
): { iterations: number; salt: Uint8Array<ArrayBuffer>; hash: Uint8Array<ArrayBuffer> } | null {
  const parts = stored.split("$");
  if (parts.length !== 4 || parts[0] !== PASSWORD_HASH_PREFIX) return null;
  const iterations = Number(parts[1]);
  if (
    !Number.isInteger(iterations) ||
    iterations < MIN_PBKDF2_ITERATIONS ||
    iterations > MAX_PBKDF2_ITERATIONS
  ) {
    return null;
  }
  const salt = base64ToBytes(parts[2]);
  const hash = base64ToBytes(parts[3]);
  if (!salt || !hash || salt.length < 16 || hash.length !== 32) return null;
  return { iterations, salt, hash };
}

export async function hashPassword(
  password: string,
  iterations: number = PBKDF2_ITERATIONS,
): Promise<string> {
  if (
    !Number.isInteger(iterations) ||
    iterations < MIN_PBKDF2_ITERATIONS ||
    iterations > MAX_PBKDF2_ITERATIONS
  ) {
    throw new Error("Nombre d'itérations PBKDF2 invalide.");
  }
  const salt = new Uint8Array(16);
  globalThis.crypto.getRandomValues(salt);
  const hash = await derivePasswordBits(password, salt, iterations);
  if (!hash) throw new Error("Web Crypto indisponible dans ce navigateur.");
  return `${PASSWORD_HASH_PREFIX}$${iterations}$${bytesToBase64(salt)}$${bytesToBase64(hash)}`;
}

export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  const parsed = parsePasswordHash(storedHash.trim());
  if (!parsed) return false;
  try {
    const candidate = await derivePasswordBits(password, parsed.salt, parsed.iterations);
    if (!candidate) return false;
    return constantTimeEqual(candidate, parsed.hash);
  } catch {
    return false;
  }
}

export function readAdminConfig(envOverride?: Record<string, unknown>): AdminConfig | null {
  const env =
    envOverride ?? ((import.meta as unknown as { env?: Record<string, unknown> }).env ?? {});
  const username = typeof env.VITE_ADMIN_USERNAME === "string" ? env.VITE_ADMIN_USERNAME.trim() : "";
  const passwordHash =
    typeof env.VITE_ADMIN_PASSWORD_HASH === "string" ? env.VITE_ADMIN_PASSWORD_HASH.trim() : "";
  if (!username || !parsePasswordHash(passwordHash)) return null;
  return { username, passwordHash };
}

export function createSessionRecord(username: string, now: number = Date.now()): AdminSession {
  const tokenBytes = new Uint8Array(32);
  globalThis.crypto.getRandomValues(tokenBytes);
  return {
    token: bytesToBase64Url(tokenBytes),
    username,
    createdAt: now,
    expiresAt: now + SESSION_TTL_MS,
  };
}

export function isValidSessionRecord(value: unknown, now: number = Date.now()): value is AdminSession {
  if (!value || typeof value !== "object") return false;
  const session = value as Partial<AdminSession>;
  if (typeof session.token !== "string" || !/^[A-Za-z0-9_-]{40,64}$/.test(session.token)) return false;
  if (typeof session.username !== "string" || !session.username) return false;
  if (typeof session.createdAt !== "number" || typeof session.expiresAt !== "number") return false;
  if (!Number.isFinite(session.createdAt) || !Number.isFinite(session.expiresAt)) return false;
  if (session.expiresAt <= now || session.createdAt > now + 60_000) return false;
  if (session.expiresAt - session.createdAt > SESSION_TTL_MS + 60_000) return false;
  return true;
}

type LockoutState = { failures: number; lockedUntil: number };

function readLockout(storage: AuthStorage | null, now: number): LockoutState {
  if (!storage) return { failures: 0, lockedUntil: 0 };
  try {
    const raw = storage.getItem(ADMIN_LOCKOUT_KEY);
    if (!raw) return { failures: 0, lockedUntil: 0 };
    const parsed = JSON.parse(raw) as Partial<LockoutState>;
    const failures = typeof parsed.failures === "number" && parsed.failures >= 0 ? Math.floor(parsed.failures) : 0;
    const lockedUntil = typeof parsed.lockedUntil === "number" && parsed.lockedUntil > now ? parsed.lockedUntil : 0;
    return { failures, lockedUntil };
  } catch {
    return { failures: 0, lockedUntil: 0 };
  }
}

export function getLockoutRemainingMs(now: number = Date.now()): number {
  let storage: Storage | null = null;
  try {
    storage = typeof localStorage !== "undefined" ? localStorage : null;
  } catch {
    storage = null;
  }
  const state = readLockout(storage, now);
  return state.lockedUntil > now ? state.lockedUntil - now : 0;
}

function recordFailedAttempt(storage: AuthStorage | null, now: number): void {
  if (!storage) return;
  const state = readLockout(storage, now);
  const failures = state.failures + 1;
  const next: LockoutState =
    failures >= MAX_LOGIN_ATTEMPTS
      ? { failures: 0, lockedUntil: now + LOCKOUT_DURATION_MS }
      : { failures, lockedUntil: 0 };
  try {
    storage.setItem(ADMIN_LOCKOUT_KEY, JSON.stringify(next));
  } catch {
    // Stockage indisponible : on continue sans persister le compteur.
  }
}

function clearFailedAttempts(storage: AuthStorage | null): void {
  if (!storage) return;
  try {
    storage.removeItem(ADMIN_LOCKOUT_KEY);
  } catch {
    // ignore
  }
}

export function clearLegacyAdminAuth(): void {
  try {
    if (typeof localStorage !== "undefined") localStorage.removeItem(ADMIN_LEGACY_AUTH_KEY);
  } catch {
    // ignore
  }
}

export function getAdminSession(): AdminSession | null {
  try {
    if (typeof sessionStorage === "undefined") return null;
    const raw = sessionStorage.getItem(ADMIN_SESSION_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!isValidSessionRecord(parsed)) {
      sessionStorage.removeItem(ADMIN_SESSION_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function clearAdminSession(): void {
  try {
    if (typeof sessionStorage !== "undefined") sessionStorage.removeItem(ADMIN_SESSION_KEY);
  } catch {
    // ignore
  }
  clearLegacyAdminAuth();
}

type AuthStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export type AuthenticateOptions = {
  env?: Record<string, unknown>;
  localStore?: AuthStorage | null;
  sessionStore?: AuthStorage | null;
  now?: number;
};

function getDefaultStorage(kind: "local" | "session"): AuthStorage | null {
  try {
    if (kind === "local") return typeof localStorage !== "undefined" ? localStorage : null;
    return typeof sessionStorage !== "undefined" ? sessionStorage : null;
  } catch {
    return null;
  }
}

export async function authenticateAdmin(
  username: string,
  password: string,
  options: AuthenticateOptions = {},
): Promise<LoginResult> {
  const config = readAdminConfig(options.env);
  if (!config) return { ok: false, reason: "not_configured" };

  const localStore = options.localStore !== undefined ? options.localStore : getDefaultStorage("local");
  const sessionStore =
    options.sessionStore !== undefined ? options.sessionStore : getDefaultStorage("session");
  const now = options.now ?? Date.now();
  const lockout = readLockout(localStore, now);
  if (lockout.lockedUntil > now) {
    return { ok: false, reason: "locked", retryAfterMs: lockout.lockedUntil - now };
  }

  const normalizedUsername = typeof username === "string" ? username.trim() : "";
  const candidatePassword = typeof password === "string" ? password : "";
  const inputsValid =
    normalizedUsername.length > 0 &&
    normalizedUsername.length <= MAX_USERNAME_LENGTH &&
    candidatePassword.length > 0 &&
    candidatePassword.length <= MAX_PASSWORD_LENGTH;

  // On exécute toujours la dérivation PBKDF2 pour ne pas révéler si le nom
  // d'utilisateur existe ou si l'entrée est invalide par le temps de réponse.
  const passwordValid = await verifyPassword(candidatePassword, config.passwordHash);
  const usernameValid = normalizedUsername === config.username;

  if (inputsValid && passwordValid && usernameValid) {
    clearFailedAttempts(localStore);
    if (!options.localStore) clearLegacyAdminAuth();
    const session = createSessionRecord(config.username, now);
    try {
      if (!sessionStore) return { ok: false, reason: "not_configured" };
      sessionStore.setItem(ADMIN_SESSION_KEY, JSON.stringify(session));
    } catch {
      return { ok: false, reason: "not_configured" };
    }
    return { ok: true, session };
  }

  recordFailedAttempt(localStore, now);
  return { ok: false, reason: "invalid" };
}
