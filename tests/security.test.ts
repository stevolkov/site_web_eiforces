import test from "node:test";
import assert from "node:assert/strict";
import {
  sanitizeExternalUrl,
  sanitizeMediaUrl,
  sanitizePhoneHref,
  sanitizeMailtoHref,
} from "../src/security/url.ts";
import {
  ADMIN_LOCKOUT_KEY,
  ADMIN_SESSION_KEY,
  PASSWORD_HASH_PREFIX,
  SESSION_TTL_MS,
  authenticateAdmin,
  createSessionRecord,
  hashPassword,
  isValidSessionRecord,
  parsePasswordHash,
  readAdminConfig,
  verifyPassword,
} from "../src/security/auth.ts";

test("sanitizeExternalUrl accepte les liens légitimes", () => {
  assert.equal(sanitizeExternalUrl("https://example.org/communique.pdf"), "https://example.org/communique.pdf");
  assert.equal(sanitizeExternalUrl("http://example.org/a"), "http://example.org/a");
  assert.equal(sanitizeExternalUrl("/actualites"), "/actualites");
  assert.equal(sanitizeExternalUrl("#annonces"), "#annonces");
  assert.equal(sanitizeExternalUrl(""), "#");
});

test("sanitizeExternalUrl bloque les schémas dangereux", () => {
  assert.equal(sanitizeExternalUrl("javascript:alert(document.domain)"), "#");
  assert.equal(sanitizeExternalUrl("JaVaScRiPt:alert(1)"), "#");
  assert.equal(sanitizeExternalUrl(" java\nscript:alert(1)"), "#");
  assert.equal(sanitizeExternalUrl("data:text/html,<script>alert(1)</script>"), "#");
  assert.equal(sanitizeExternalUrl("vbscript:msgbox(1)"), "#");
  assert.equal(sanitizeExternalUrl("//evil.example/path"), "#");
  assert.equal(sanitizeExternalUrl("/\\evil.example"), "#");
  assert.equal(sanitizeExternalUrl("https://user:pass@example.org/"), "#");
});

test("sanitizeMediaUrl autorise images locales, https et blob, refuse data/javascript", () => {
  assert.equal(sanitizeMediaUrl("/images/a.jpg"), "/images/a.jpg");
  assert.equal(sanitizeMediaUrl("https://cdn.example.org/a.png"), "https://cdn.example.org/a.png");
  assert.equal(sanitizeMediaUrl("blob:https://site.example/uuid"), "blob:https://site.example/uuid");
  assert.equal(sanitizeMediaUrl("blob:http://localhost:5173/uuid"), "blob:http://localhost:5173/uuid");
  assert.equal(sanitizeMediaUrl("blob:javascript:alert(1)"), "");
  assert.equal(sanitizeMediaUrl("javascript:alert(1)"), "");
  assert.equal(sanitizeMediaUrl("data:image/svg+xml,<svg onload=alert(1)>"), "");
  assert.equal(sanitizeMediaUrl("//evil.example/a.png"), "");
  assert.equal(sanitizeMediaUrl("", "/fallback.jpg"), "/fallback.jpg");
});

test("sanitizePhoneHref et sanitizeMailtoHref filtrent les caractères dangereux", () => {
  assert.equal(sanitizePhoneHref("(+237) 222.21.76.52"), "tel:(+237) 222.21.76.52");
  assert.equal(sanitizePhoneHref("javascript:alert(1)"), "#");
  assert.equal(sanitizePhoneHref(""), "#");
  assert.equal(sanitizeMailtoHref("contact@eiforces.gov.cm"), "mailto:contact@eiforces.gov.cm");
  assert.equal(sanitizeMailtoHref("contact@eiforces.gov.cm\r\nBcc: x@y.z"), "#");
  assert.equal(sanitizeMailtoHref("javascript:alert(1)"), "#");
});

test("PBKDF2 : génération, format et vérification", async () => {
  const stored = await hashPassword("mot-de-passe-test-solide", 100_000);
  assert.ok(stored.startsWith(`${PASSWORD_HASH_PREFIX}$100000$`));
  const parsed = parsePasswordHash(stored);
  assert.ok(parsed);
  assert.equal(parsed.iterations, 100_000);
  assert.equal(parsed.salt.length, 16);
  assert.equal(parsed.hash.length, 32);
  assert.equal(await verifyPassword("mot-de-passe-test-solide", stored), true);
  assert.equal(await verifyPassword("mauvais-mot-de-passe", stored), false);
});

test("parsePasswordHash rejette les formats faibles ou corrompus", () => {
  assert.equal(parsePasswordHash(""), null);
  assert.equal(parsePasswordHash("pbkdf2_sha256$1000$c2VsdHNhbHRzYWx0c2FsdA==$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA="), null);
  assert.equal(parsePasswordHash("pbkdf2_sha256$600000$bad$hash"), null);
  assert.equal(parsePasswordHash("md5$1$a$b"), null);
});

test("Session : création, expiration et validation de forme", () => {
  const now = 1_800_000_000_000;
  const session = createSessionRecord("admin", now);
  assert.equal(isValidSessionRecord(session, now), true);
  assert.equal(session.expiresAt, now + SESSION_TTL_MS);
  assert.equal(isValidSessionRecord(session, session.expiresAt), false);
  assert.equal(isValidSessionRecord({ ...session, token: "trop-court" }, now), false);
  assert.equal(isValidSessionRecord({ ...session, expiresAt: now + SESSION_TTL_MS * 10 }, now), false);
  assert.equal(isValidSessionRecord(null, now), false);
});

class MemoryStorage {
  private readonly data = new Map<string, string>();
  getItem(key: string) {
    return this.data.has(key) ? this.data.get(key)! : null;
  }
  setItem(key: string, value: string) {
    this.data.set(key, String(value));
  }
  removeItem(key: string) {
    this.data.delete(key);
  }
}

test("Configuration admin : refuse l'absence ou un hash invalide", () => {
  assert.equal(readAdminConfig({}), null);
  assert.equal(readAdminConfig({ VITE_ADMIN_USERNAME: "admin", VITE_ADMIN_PASSWORD_HASH: "admin" }), null);
  assert.equal(
    readAdminConfig({ VITE_ADMIN_USERNAME: "admin", VITE_ADMIN_PASSWORD_HASH: "pbkdf2_sha256$1000$c2VsdHNhbHRzYWx0c2FsdA==$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=" }),
    null,
  );
});

test("authenticateAdmin : succès, échec, verrouillage après 5 tentatives", async () => {
  const hash = await hashPassword("phrase-de-passe-admin-test", 100_000);
  const env = { VITE_ADMIN_USERNAME: "admin", VITE_ADMIN_PASSWORD_HASH: hash };
  const localStore = new MemoryStorage();
  const sessionStore = new MemoryStorage();
  const base = 1_800_000_000_000;

  const notConfigured = await authenticateAdmin("admin", "x", { env: {}, localStore, sessionStore, now: base });
  assert.equal(notConfigured.ok, false);
  assert.equal(!notConfigured.ok && notConfigured.reason, "not_configured");

  const success = await authenticateAdmin("admin", "phrase-de-passe-admin-test", {
    env, localStore, sessionStore, now: base,
  });
  assert.equal(success.ok, true);
  if (success.ok) {
    assert.equal(success.session.username, "admin");
    const stored = JSON.parse(sessionStore.getItem(ADMIN_SESSION_KEY)!);
    assert.equal(isValidSessionRecord(stored, base), true);
    assert.equal(stored.token, success.session.token);
  }
  assert.equal(localStore.getItem(ADMIN_LOCKOUT_KEY), null);

  for (let i = 0; i < 5; i += 1) {
    const failure = await authenticateAdmin("admin", "mauvais-mot-de-passe", {
      env, localStore, sessionStore, now: base + i,
    });
    assert.equal(failure.ok, false);
    assert.equal(!failure.ok && failure.reason, "invalid");
  }
  const locked = await authenticateAdmin("admin", "phrase-de-passe-admin-test", {
    env, localStore, sessionStore, now: base + 10,
  });
  assert.equal(locked.ok, false);
  assert.equal(!locked.ok && locked.reason, "locked");
  if (!locked.ok && locked.reason === "locked") {
    assert.ok((locked.retryAfterMs ?? 0) > 0);
  }
  // Après expiration du verrouillage, les bons identifiants fonctionnent à nouveau.
  const afterLockout = await authenticateAdmin("admin", "phrase-de-passe-admin-test", {
    env, localStore, sessionStore, now: base + 15 * 60 * 1000 + 1000,
  });
  assert.equal(afterLockout.ok, true);
});
