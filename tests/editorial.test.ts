import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  ALLOWED_CONTENT_KEYS,
  ALLOWED_TEXT_KEYS,
  filterAllowedTexts,
  isAllowedContentKey,
  isAllowedTextKey,
  validateSocialUrls,
} from "../src/content/editorialSchema.ts";

test("editorialSchema exclut les éléments fixes et autorise les clés éditoriales", () => {
  assert.equal(isAllowedContentKey("news"), true);
  assert.equal(isAllowedContentKey("stats"), true);
  assert.equal(isAllowedContentKey("texts"), true);
  assert.equal(isAllowedContentKey("navigation"), false);
  assert.equal(isAllowedContentKey("quick_links"), false);
  assert.equal(isAllowedContentKey("org_units"), false);

  assert.equal(isAllowedTextKey("hero_title"), true);
  assert.equal(isAllowedTextKey("hero_subtitle"), true);
  assert.equal(isAllowedTextKey("hero_image"), true);
  assert.equal(isAllowedTextKey("social_facebook"), true);

  // Éléments fixes devant être rejetés
  assert.equal(isAllowedTextKey("hero_cta_primary"), false);
  assert.equal(isAllowedTextKey("hero_cta_secondary"), false);
  assert.equal(isAllowedTextKey("hero_acc_1_title"), false);
  assert.equal(isAllowedTextKey("footer_accreditation_1"), false);
  assert.equal(isAllowedTextKey("footer_links_presentation_raw"), false);
  assert.equal(isAllowedTextKey("header_address_line"), false);
  assert.equal(isAllowedTextKey("notfound_title"), false);
});

test("filterAllowedTexts supprime les clés non autorisées", () => {
  const filtered = filterAllowedTexts({
    hero_title: "Nouveau titre",
    hero_cta_primary: "Hack",
    footer_copyright_label: "Hack",
    notfound_title: "Hack",
    social_youtube: "https://www.youtube.com/@eiforces",
  });
  assert.deepEqual(filtered, {
    hero_title: "Nouveau titre",
    social_youtube: "https://www.youtube.com/@eiforces",
  });
});

test("validateSocialUrls valide les URLs et rejette les schémas dangereux", () => {
  assert.equal(
    validateSocialUrls({
      social_facebook: "https://www.facebook.com/eiforces",
      social_youtube: "",
      social_linkedin: "https://www.linkedin.com/company/eiforces",
    }),
    null,
  );
  assert.notEqual(
    validateSocialUrls({ social_facebook: "javascript:alert(1)" }),
    null,
  );
  assert.notEqual(
    validateSocialUrls({ social_youtube: "pas-une-url" }),
    null,
  );
});

const editorialMigration = readFileSync(
  new URL("../supabase/migrations/20261226000000_editorial_scope_and_documents.sql", import.meta.url),
  "utf8",
);

test("la migration Supabase protège published_documents par RLS et restreint site_content", () => {
  assert.match(editorialMigration, /alter table public\.published_documents enable row level security/i);
  assert.match(editorialMigration, /using \(is_published = true or public\.is_staff\(\)\)/i);
  assert.match(editorialMigration, /create or replace function public\.validate_site_content_editorial_scope/i);
  assert.match(editorialMigration, /create trigger site_content_validate_editorial_scope/i);

  // Vérifier que toutes les clés autorisées côté client sont aussi autorisées côté SQL
  for (const key of ALLOWED_CONTENT_KEYS) {
    assert.match(editorialMigration, new RegExp(`'${key}'`), `Clé manquante dans la migration SQL: ${key}`);
  }
  for (const key of ALLOWED_TEXT_KEYS) {
    assert.match(editorialMigration, new RegExp(`'${key}'`), `Clé texte manquante dans la migration SQL: ${key}`);
  }
});
