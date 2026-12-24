#!/usr/bin/env node
/**
 * Synchronise le contenu du site avec les images migrées vers Supabase Storage.
 *
 * À exécuter APRÈS `node scripts/media-migration.mjs --apply --resume`.
 *
 * Le script :
 *   1. lit le manifeste de migration et vérifie que chaque image possède une
 *      version Supabase publique ;
 *   2. vérifie que les URL publiques répondent ;
 *   3. remplace dans `site_content` les chemins locaux `/images/...` par les URL
 *      Supabase correspondantes ;
 *   4. crée les lignes `media_usages` des emplacements (hero, DG, galerie,
 *      vidéos, actualités,) afin que le community manager les retrouve comme
 *      utilisées dans la médiathèque.
 *
 * Exige SUPABASE_SERVICE_ROLE_KEY dans l'environnement ou dans le fichier
 * local ignoré `.env.migration.local`.
 *
 * Usage :
 *   node scripts/sync-site-images.mjs              # applique les changements
 *   node scripts/sync-site-images.mjs --dry-run    # montre le résultat sans écrire
 */

import { promises as fs } from "node:fs";
import path from "node:path";
import process from "node:process";

const ROOT = process.cwd();
const MANIFEST_PATH = path.join(ROOT, "docs", "admin", "media-migration-manifest.json");
const DRY_RUN = process.argv.includes("--dry-run");

const EXPECTED_STATUSES = new Set(["migrated", "skipped_duplicate", "skipped_done"]);

const DEFAULT_GALLERY = [
  { id: "gallery-1", image: "/images/gouvernance/general_tribune_eiforces.jpg" },
  { id: "gallery-2", image: "/images/jpo/cooperation_presidium.jpg" },
  { id: "gallery-3", image: "/images/formations/salle_cours_stagiaires.jpg" },
  { id: "gallery-4", image: "/images/jpo/ceremonie_officiels.jpg" },
  { id: "gallery-5", image: "/images/jpo/jpo_accueil_fanfare.jpg" },
];

const DEFAULT_VIDEOS = [
  { id: "video-1", image: "/images/actualites/ceremonie.jpg" },
  { id: "video-2", image: "/images/actualites/formation.jpg" },
  { id: "video-3", image: "/images/actualites/evenement.jpg" },
  { id: "video-4", image: "/images/actualites/gouvernance.jpg" },
];

const DEFAULT_TEXT_IMAGES = {
  hero_image: "/images/gouvernance/general_tribune_eiforces.jpg",
  home_intro_image: "/images/gouvernance/general_tribune_eiforces.jpg",
  dg_photo: "/images/gouvernance/dg_gb_eiforces.jpg",
  infra_image: "/images/jpo/ceremonie_officiels.jpg",
  actualites_ops_image: "/images/actualites/op_public.jpg",
};

const DIRECT_IMAGE_SLOTS = [
  {
    field: "hero_image",
    slotId: "accueil.hero_image",
    pageKey: "accueil",
    slotLabel: "Grande image du bandeau",
  },
  {
    field: "home_intro_image",
    slotId: "accueil.home_intro_image",
    pageKey: "accueil",
    slotLabel: "Image de la présentation",
  },
  {
    field: "dg_photo",
    slotId: "accueil.dg_photo",
    pageKey: "accueil",
    slotLabel: "Photo du directeur général",
  },
  {
    field: "infra_image",
    slotId: "infrastructures.infra_image",
    pageKey: "infrastructures",
    slotLabel: "Image du campus",
  },
  {
    field: "actualites_ops_image",
    slotId: "actualites.ops_image",
    pageKey: "actualites",
    slotLabel: "Image des opérations grand public",
  },
];

async function readEnvFile(file) {
  try {
    const raw = await fs.readFile(file, "utf8");
    const out = {};
    for (const line of raw.split(/\r?\n/)) {
      const match = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/.exec(line);
      if (!match) continue;
      out[match[1]] = match[2].replace(/^['"]|['"]$/g, "");
    }
    return out;
  } catch {
    return {};
  }
}

async function loadEnv() {
  return {
    ...(await readEnvFile(path.join(ROOT, ".env"))),
    ...(await readEnvFile(path.join(ROOT, ".env.migration.local"))),
  };
}

function supabaseConfig(envFile) {
  const url = (
    process.env.SUPABASE_URL ||
    process.env.VITE_SUPABASE_URL ||
    envFile.SUPABASE_URL ||
    envFile.VITE_SUPABASE_URL ||
    ""
  ).replace(/\/+$/, "");
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || envFile.SUPABASE_SERVICE_ROLE_KEY || "";
  return { url, serviceKey };
}

async function sbRequest(config, method, endpoint, { body, headers = {} } = {}) {
  if (!config.url || !config.serviceKey) {
    throw new Error(
      "SUPABASE_URL (ou VITE_SUPABASE_URL) et SUPABASE_SERVICE_ROLE_KEY sont requis. " +
        "Renseignez-les dans l'environnement ou dans le fichier local ignoré .env.migration.local.",
    );
  }
  const response = await fetch(`${config.url}${endpoint}`, {
    method,
    headers: {
      apikey: config.serviceKey,
      Authorization: `Bearer ${config.serviceKey}`,
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }
  if (!response.ok) {
    throw new Error(
      `Supabase ${method} ${endpoint} → HTTP ${response.status}: ${
        typeof data === "string" ? data : JSON.stringify(data)
      }`,
    );
  }
  return data;
}

function slotSlug(value) {
  const text = String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return text || "element";
}

/**
 * Remplace récursivement les chaînes qui correspondent exactement à une clé
 * de `replacements`. Retourne la nouvelle valeur et le nombre de remplacements.
 */
function replaceLocalImages(value, replacements) {
  if (typeof value === "string") {
    const replacement = replacements.get(value);
    return replacement === undefined
      ? { value, changed: false }
      : { value: replacement, changed: true };
  }
  if (Array.isArray(value)) {
    let changed = false;
    const next = value.map((entry) => {
      const result = replaceLocalImages(entry, replacements);
      if (result.changed) changed = true;
      return result.value;
    });
    return { value: changed ? next : value, changed };
  }
  if (value && typeof value === "object") {
    let changed = false;
    const next = {};
    for (const [key, entry] of Object.entries(value)) {
      const result = replaceLocalImages(entry, replacements);
      if (result.changed) changed = true;
      next[key] = result.value;
    }
    return { value: changed ? next : value, changed };
  }
  return { value, changed: false };
}

function collectResidualLocalImages(value, context, out) {
  if (typeof value === "string") {
    if (value.trim().startsWith("/images/")) out.push({ context, value });
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((entry, index) => collectResidualLocalImages(entry, `${context}[${index}]`, out));
    return;
  }
  if (value && typeof value === "object") {
    for (const [key, entry] of Object.entries(value)) {
      collectResidualLocalImages(entry, `${context}.${key}`, out);
    }
  }
}

async function checkPublicUrls(urls) {
  const failures = [];
  for (const url of urls) {
    try {
      const response = await fetch(url, { method: "HEAD" });
      if (!response.ok) failures.push(`${url} → HTTP ${response.status}`);
    } catch (error) {
      failures.push(`${url} → ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  return failures;
}

async function main() {
  const envFile = await loadEnv();
  const config = supabaseConfig(envFile);
  if (!config.url || !config.serviceKey) {
    throw new Error(
      "Configuration Supabase incomplète pour la synchronisation. Renseignez SUPABASE_URL (ou VITE_SUPABASE_URL) " +
        "et SUPABASE_SERVICE_ROLE_KEY dans .env.migration.local.",
    );
  }

  const rawManifest = JSON.parse(await fs.readFile(MANIFEST_PATH, "utf8"));
  const manifestFiles = rawManifest.files || {};
  const entries = Object.entries(manifestFiles);
  if (entries.length === 0) {
    throw new Error(
      "Le manifeste de migration est vide. Lancez d'abord : node scripts/media-migration.mjs --apply --resume",
    );
  }

  const failed = entries
    .filter(([, entry]) => !EXPECTED_STATUSES.has(entry.status))
    .map(([file, entry]) => `${file} (${entry.status || "statut inconnu"}${entry.error ? ` : ${entry.error}` : ""})`);
  if (failed.length > 0) {
    throw new Error(`La migration des médias est incomplète :\n- ${failed.join("\n- ")}`);
  }

  const usable = entries.filter(
    ([, entry]) => EXPECTED_STATUSES.has(entry.status) && entry.assetId && entry.versionId,
  );
  if (usable.length === 0) {
    throw new Error(
      "Aucun média migré n'a été trouvé dans le manifeste. Vérifiez que l'upload Supabase s'est bien terminé.",
    );
  }
  const versionIds = [...new Set(usable.map(([, entry]) => entry.versionId))];
  const versions = await sbRequest(
    config,
    "GET",
    `/rest/v1/media_versions?select=id,asset_id,public_url,version_number&id=in.(${versionIds.join(",")})`,
  );
  const versionById = new Map((versions ?? []).map((version) => [version.id, version]));

  const localImages = new Map();
  for (const [relativeFile, entry] of usable) {
    if (!relativeFile.startsWith("public/")) continue;
    const localPath = `/${relativeFile.slice("public/".length)}`;
    const version = versionById.get(entry.versionId);
    if (!version || !version.public_url) {
      throw new Error(`Version Supabase introuvable pour ${localPath}.`);
    }
    localImages.set(localPath, {
      assetId: entry.assetId,
      versionId: entry.versionId,
      url: version.public_url,
    });
  }
  if (localImages.size === 0) {
    throw new Error("Aucune image distante n'a été trouvée dans le manifeste de migration.");
  }

  const expectedLocalImages = [
    ...DEFAULT_GALLERY.map((item) => item.image),
    ...DEFAULT_VIDEOS.map((item) => item.image),
    ...Object.values(DEFAULT_TEXT_IMAGES),
  ];
  const missingMappedImages = [...new Set(expectedLocalImages)].filter((localPath) => !localImages.has(localPath));
  if (missingMappedImages.length > 0) {
    throw new Error(
      `Des images attendues par le site ne sont pas présentes dans le manifeste :\n- ${missingMappedImages.join("\n- ")}`,
    );
  }

  const uniqueUrls = [...new Set([...localImages.values()].map((entry) => entry.url))];
  const urlFailures = await checkPublicUrls(uniqueUrls);
  if (urlFailures.length > 0) {
    throw new Error(
      `Toutes les images ne sont pas encore accessibles publiquement :\n- ${urlFailures.join("\n- ")}`,
    );
  }

  const replaceMap = new Map([...localImages.entries()].map(([local, entry]) => [local, entry.url]));
  const rows = await sbRequest(config, "GET", "/rest/v1/site_content?select=key,data");
  const updatedRows = new Map();
  const updatedKeys = [];
  const residual = [];

  for (const row of rows ?? []) {
    const replacement = replaceLocalImages(row.data, replaceMap);
    updatedRows.set(row.key, replacement.value);
    if (replacement.changed) updatedKeys.push(row.key);
    collectResidualLocalImages(replacement.value, row.key, residual);
  }

  if (residual.length > 0) {
    throw new Error(
      `Des références locales subsistent dans le contenu :\n- ${residual
        .slice(0, 20)
        .map((entry) => `${entry.context} = ${entry.value}`)
        .join("\n- ")}`,
    );
  }

  if (!DRY_RUN) {
    for (const row of rows ?? []) {
      const nextData = updatedRows.get(row.key);
      if (JSON.stringify(nextData) === JSON.stringify(row.data)) continue;
      await sbRequest(config, "PATCH", `/rest/v1/site_content?key=eq.${encodeURIComponent(row.key)}`, {
        body: { data: nextData },
        headers: { "Content-Type": "application/json", Prefer: "return=minimal" },
      });
    }
  }

  // Index des URL déjà présentes dans la médiathèque (versions historiques incluses).
  const urlIndex = new Map(
    (versions ?? []).map((version) => [
      version.public_url,
      { assetId: version.asset_id, versionId: version.id, url: version.public_url },
    ]),
  );

  const resolveImage = (value) => {
    if (typeof value !== "string" || !value) return null;
    if (localImages.has(value)) return localImages.get(value);
    return urlIndex.get(value) || null;
  };

  const slots = new Map();
  const addSlot = (slotId, pageKey, slotLabel, imageValue) => {
    const resolved = resolveImage(imageValue);
    if (!resolved) return;
    slots.set(slotId, {
      slot_id: slotId,
      page_key: pageKey,
      slot_label: slotLabel,
      asset_id: resolved.assetId,
      version_id: resolved.versionId,
      url: resolved.url,
    });
  };

  const texts = updatedRows.get("texts") || {};
  for (const slot of DIRECT_IMAGE_SLOTS) {
    addSlot(slot.slotId, slot.pageKey, slot.slotLabel, texts[slot.field] || DEFAULT_TEXT_IMAGES[slot.field]);
  }

  const news = updatedRows.get("news");
  if (Array.isArray(news)) {
    for (const item of news) {
      if (!item || typeof item !== "object" || !item.image) continue;
      addSlot(
        `actualites.article.${slotSlug(item.id || item.title)}`,
        "actualites",
        "Image d'article",
        item.image,
      );
    }
  }

  const gallery = Array.isArray(updatedRows.get("home_gallery")) ? updatedRows.get("home_gallery") : DEFAULT_GALLERY;
  for (const item of gallery) {
    if (!item || typeof item !== "object" || !item.image) continue;
    addSlot(
      `accueil.galerie.${slotSlug(item.id || item.caption)}`,
      "accueil",
      "Galerie d'accueil",
      item.image,
    );
  }

  const videos = Array.isArray(updatedRows.get("home_videos")) ? updatedRows.get("home_videos") : DEFAULT_VIDEOS;
  for (const item of videos) {
    if (!item || typeof item !== "object" || !item.image) continue;
    addSlot(
      `accueil.videos.${slotSlug(item.id || item.title)}`,
      "accueil",
      "Vignette vidéo",
      item.image,
    );
  }

  const existingUsages = await sbRequest(
    config,
    "GET",
    "/rest/v1/media_usages?select=slot_id,asset_id,version_id,url",
  );
  const existingBySlot = new Map((existingUsages ?? []).map((usage) => [usage.slot_id, usage]));
  const now = new Date().toISOString();
  const usagesToWrite = [];
  for (const slot of slots.values()) {
    const existing = existingBySlot.get(slot.slot_id);
    if (
      existing &&
      existing.asset_id === slot.asset_id &&
      existing.version_id === slot.version_id &&
      existing.url === slot.url
    ) {
      continue;
    }
    usagesToWrite.push({ ...slot, assigned_at: now });
  }

  if (!DRY_RUN && usagesToWrite.length > 0) {
    // `media_usages` a slot_id comme clé primaire : l'upsert rend le script
    // idempotent et remplace les usages de test éventuellement restés en place.
    await sbRequest(config, "POST", "/rest/v1/media_usages?on_conflict=slot_id", {
      body: usagesToWrite,
      headers: {
        "Content-Type": "application/json",
        Prefer: "resolution=merge-duplicates,return=minimal",
      },
    });
  }

  console.log(`Synchronisation des images — ${DRY_RUN ? "DRY-RUN (aucune écriture)" : "appliquée"}`);
  console.log(`  Images distantes vérifiées : ${localImages.size}`);
  console.log(`  URL publiques testées : ${uniqueUrls.length}`);
  console.log(
    `  Contenus ${DRY_RUN ? "à mettre à jour" : "mis à jour"} : ${
      updatedKeys.length > 0 ? updatedKeys.join(", ") : "aucun"
    }`,
  );
  console.log(
    `  Emplacements ${DRY_RUN ? "à synchroniser" : "synchronisés"} : ${
      usagesToWrite.length > 0 ? usagesToWrite.map((usage) => usage.slot_id).join(", ") : "aucun"
    }`,
  );
  if (DRY_RUN) {
    console.log("  Aucune modification n'a été écrite. Relancez sans --dry-run pour appliquer.");
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
