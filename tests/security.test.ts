import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  sanitizeExternalUrl,
  sanitizeMediaUrl,
  sanitizePhoneHref,
  sanitizeMailtoHref,
} from "../src/security/url.ts";
import {
  clampText,
  isValidEmail,
  isValidHttpUrl,
  sanitizeStorageFileName,
} from "../src/lib/validation.ts";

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

test("validation des formulaires : e-mails, URLs et longueurs", () => {
  assert.equal(isValidEmail("Contact@EIFORCES.gov.cm"), "contact@eiforces.gov.cm");
  assert.equal(isValidEmail("pas-un-email"), null);
  assert.equal(isValidEmail("a@b"), null);
  assert.equal(isValidEmail("contact@eiforces.gov.cm\r\nBcc: x@y.z"), null);
  assert.equal(isValidHttpUrl("https://xxxxx.supabase.co"), true);
  assert.equal(isValidHttpUrl("javascript:alert(1)"), false);
  assert.equal(isValidHttpUrl("https://user:pass@xxxxx.supabase.co"), false);
  assert.equal(clampText("  bonjour  ", 5), "bonjo");
});

test("sanitizeStorageFileName nettoie les chemins et caractères spéciaux", () => {
  assert.equal(sanitizeStorageFileName("../../etc/passwd"), "passwd");
  assert.equal(sanitizeStorageFileName("photo été (1).JPG"), "photo-t-1-.JPG");
  assert.equal(sanitizeStorageFileName(""), "fichier");
});

const migration = readFileSync(
  new URL("../supabase/migrations/20261222000000_init_eiforces.sql", import.meta.url),
  "utf8",
);
const mediaTransactionsMigration = readFileSync(
  new URL("../supabase/migrations/20261225000000_media_transactions.sql", import.meta.url),
  "utf8",
);

test("le schéma Supabase active RLS sur toutes les tables applicatives", () => {
  for (const table of [
    "profiles",
    "site_content",
    "contact_messages",
    "reports",
    "newsletter_subscribers",
    "activity_log",
  ]) {
    assert.match(migration, new RegExp(`alter table public\\.${table} enable row level security`, "i"));
  }
});

test("le schéma Supabase réserve les écritures de contenu au staff et les lectures publiques", () => {
  assert.match(migration, /site_content_public_read[\s\S]*?for select to anon, authenticated/i);
  assert.match(migration, /site_content_staff_insert[\s\S]*?with check \(public\.is_staff\(\)\)/i);
  assert.match(migration, /media_staff_insert[\s\S]*?bucket_id = 'media' and public\.is_staff\(\)/i);
  assert.match(migration, /contact_messages_public_insert[\s\S]*?with check/i);
});

test("les fonctions média transactionnelles restent réservées au staff", () => {
  for (const fn of [
    "create_media_asset_record",
    "replace_media_asset_version",
    "restore_media_asset_version",
    "assign_media_slot",
  ]) {
    assert.match(mediaTransactionsMigration, new RegExp(`create or replace function public\\.${fn}`, "i"));
  }
  assert.match(mediaTransactionsMigration, /if not public\.is_staff\(\) then[\s\S]*?raise exception/i);
  assert.match(mediaTransactionsMigration, /revoke all on function public\.create_media_asset_record/i);
  assert.match(mediaTransactionsMigration, /grant execute on function public\.create_media_asset_record/i);
});
