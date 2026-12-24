#!/usr/bin/env node
/**
 * Préparation de la migration des images locales vers Supabase Storage.
 *
 * - Mode par défaut : DRY-RUN (aucune écriture Supabase, aucun fichier local modifié/supprimé).
 * - `--apply` : téléverse les images éditoriales vers le bucket `media`, crée les
 *   ressources/versions dans les tables média (déduplication par empreinte SHA-256,
 *   reprise possible via le manifeste). Exige SUPABASE_SERVICE_ROLE_KEY dans
 *   l'environnement ou dans le fichier local ignoré `.env.migration.local`
 *   (jamais exposée au frontend, jamais committée).
 *
 * Le script ne supprime JAMAIS les fichiers locaux et ne modifie pas le code source.
 *
 * Usage :
 *   node scripts/media-migration.mjs                 # inventaire + plan + références
 *   node scripts/media-migration.mjs --apply         # exécute le plan (idempotent)
 *   node scripts/media-migration.mjs --apply --resume
 *   node scripts/media-migration.mjs --json          # sortie JSON du rapport
 */

import { createHash } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import process from "node:process";

const ROOT = process.cwd();
const PUBLIC_DIR = path.join(ROOT, "public");
const IMAGES_DIR = path.join(PUBLIC_DIR, "images");
const MANIFEST_PATH = path.join(ROOT, "docs", "admin", "media-migration-manifest.json");
const REPORT_PATH = path.join(ROOT, "docs", "admin", "media-migration-report.json");

const args = new Set(process.argv.slice(2));
const APPLY = args.has("--apply");
const RESUME = args.has("--resume");
const JSON_OUTPUT = args.has("--json");

const IMAGE_EXT = /\.(jpe?g|png|webp|gif|svg|avif)$/i;
const TECHNICAL_PATTERNS = [/^logo\b/i, /favicon/i, /icon/i, /sprite/i, /pattern/i, /^og-/i, /placeholder/i];

const MIME_BY_EXT = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".avif": "image/avif",
};

// Métadonnées éditoriales initiales des images du site. Le community manager
// peut ensuite les modifier depuis /admin/medias.
const EDITORIAL_METADATA = {
  "/images/actualites/ceremonie.jpg": {
    title: "Cérémonie de fin de stages BESS",
    alt: "Cérémonie de fin de stages de l'EIFORCES",
    caption: "Cérémonie officielle sur le campus d'Awaé.",
  },
  "/images/actualites/conference.jpg": {
    title: "Prévôt training — partenariat EIFORCES-France",
    alt: "Formation aux missions prévôtales à Awaé",
    caption: "Clôture du 8ᵉ stage de formation aux missions prévôtales.",
  },
  "/images/actualites/cooperation.jpg": {
    title: "Mission d'études 2026 — Genève et Maroc",
    alt: "Délégation de l'EIFORCES en mission d'études",
    caption: "La 12ᵉ promotion du BESS en mission d'études.",
  },
  "/images/actualites/evenement.jpg": {
    title: "Stage SCUS 7 — Module tactique",
    alt: "Stagiaires du SCUS en formation tactique",
    caption: "Module tactique du Stage SCUS 7.",
  },
  "/images/actualites/formation.jpg": {
    title: "Formation pratique conduite 4x4",
    alt: "Exercice de conduite tout-terrain",
    caption: "Formation pratique à la conduite 4x4.",
  },
  "/images/actualites/gouvernance.jpg": {
    title: "Instruction sur le campus d'Awaé",
    alt: "Instruction des stagiaires sur le campus d'Awaé",
    caption: "Séance d'instruction sur le campus.",
  },
  "/images/actualites/op_public.jpg": {
    title: "Opérations grand public EIFORCES",
    alt: "Journée portes ouvertes et opérations grand public",
    caption: "L'EIFORCES s'ouvre au public.",
  },
  "/images/formations/salle_cours_stagiaires.jpg": {
    title: "Salle de cours — stagiaires internationaux",
    alt: "Stagiaires et auditeurs internationaux en session d'enseignement supérieur",
    caption: "Session d'enseignement supérieur à l'EIFORCES.",
  },
  "/images/gouvernance/audience_autorites.jpg": {
    title: "Audience des autorités",
    alt: "Audience officielle à l'EIFORCES",
    caption: "Audience des autorités à l'EIFORCES.",
  },
  "/images/gouvernance/dg_gb_eiforces.jpg": {
    title: "Général de Brigade BITOTE André Patrice",
    alt: "Portrait du Général de Brigade BITOTE André Patrice, Directeur Général de l'EIFORCES",
    caption: "Directeur Général de l'EIFORCES.",
  },
  "/images/gouvernance/general_tribune_eiforces.jpg": {
    title: "Allocution du Directeur Général",
    alt: "Allocution officielle du Général de Brigade, Directeur Général de l'EIFORCES",
    caption: "Allocution officielle sur le campus d'Awaé.",
  },
  "/images/jpo/ceremonie_officiels.jpg": {
    title: "Cérémonie officielle et autorités",
    alt: "Cérémonie officielle et autorités au siège de l'EIFORCES",
    caption: "Cérémonie officielle à l'EIFORCES.",
  },
  "/images/jpo/cooperation_presidium.jpg": {
    title: "Présidium — Journée portes ouvertes",
    alt: "Présidium et délégation d'officiers internationaux lors de la Journée Portes Ouvertes",
    caption: "Journée portes ouvertes de l'EIFORCES.",
  },
  "/images/jpo/jpo_accueil_fanfare.jpg": {
    title: "Accueil protocolaire — Journée portes ouvertes",
    alt: "Accueil protocolaire et honneurs militaires lors des événements institutionnels",
    caption: "Accueil protocolaire des délégations.",
  },
};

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

async function walk(dir, predicate) {
  const results = [];
  let entries;
  try {
    entries = await fs.readdir(dir, { withFileTypes: true });
  } catch {
    return results;
  }
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "node_modules" || entry.name === ".git" || entry.name === "dist") continue;
      results.push(...(await walk(full, predicate)));
    } else if (predicate(full)) {
      results.push(full);
    }
  }
  return results;
}

function toPosix(value) {
  return value.split(path.sep).join("/");
}

async function sha256File(file) {
  const buffer = await fs.readFile(file);
  return createHash("sha256").update(buffer).digest("hex");
}

function classify(relativePath) {
  const base = path.posix.basename(relativePath);
  if (TECHNICAL_PATTERNS.some((pattern) => pattern.test(base))) return "technique";
  return "editorial";
}

function categoryFor(relativePath) {
  const parts = relativePath.split("/");
  if (parts.length >= 3) return parts[1] || "editorial";
  return "editorial";
}

async function extractReferences() {
  const files = await walk(ROOT, (full) => {
    const rel = toPosix(path.relative(ROOT, full));
    if (rel.startsWith(".git/") || rel.startsWith("node_modules/") || rel.startsWith("dist/")) return false;
    if (rel.startsWith("docs/admin/media-migration-")) return false;
    return /\.(tsx?|jsx?|mjs|cjs|html|css|json|md)$/i.test(rel);
  });
  const referenceRegex = /["'`(](\/images\/[^"'`)\s?#]+)/g;
  const references = [];
  for (const file of files) {
    const rel = toPosix(path.relative(ROOT, file));
    const raw = await fs.readFile(file, "utf8");
    raw.split(/\r?\n/).forEach((line, index) => {
      let match;
      referenceRegex.lastIndex = 0;
      while ((match = referenceRegex.exec(line)) !== null) {
        references.push({ source: rel, line: index + 1, path: match[1] });
      }
    });
  }
  return references;
}

async function loadManifest() {
  if (!RESUME) return { version: 1, updatedAt: null, files: {} };
  try {
    const raw = await fs.readFile(MANIFEST_PATH, "utf8");
    const parsed = JSON.parse(raw);
    return { version: 1, updatedAt: null, files: {}, ...parsed };
  } catch {
    return { version: 1, updatedAt: null, files: {} };
  }
}

async function writeManifest(manifest) {
  manifest.updatedAt = new Date().toISOString();
  await fs.mkdir(path.dirname(MANIFEST_PATH), { recursive: true });
  await fs.writeFile(MANIFEST_PATH, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
}

async function writeReport(report) {
  await fs.mkdir(path.dirname(REPORT_PATH), { recursive: true });
  await fs.writeFile(REPORT_PATH, `${JSON.stringify(report, null, 2)}\n`, "utf8");
}

function supabaseConfig(envFile) {
  const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || envFile.SUPABASE_URL || envFile.VITE_SUPABASE_URL || "").replace(/\/+$/, "");
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || envFile.SUPABASE_SERVICE_ROLE_KEY || "";
  return { url, serviceKey };
}

async function sbRequest(config, method, endpoint, { body, headers = {}, rawBody } = {}) {
  if (!config.url || !config.serviceKey) {
    throw new Error(
      "SUPABASE_URL (ou VITE_SUPABASE_URL) et SUPABASE_SERVICE_ROLE_KEY sont requis pour --apply. " +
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
    body: rawBody ?? (body === undefined ? undefined : JSON.stringify(body)),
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
    throw new Error(`Supabase ${method} ${endpoint} → HTTP ${response.status}: ${typeof data === "string" ? data : JSON.stringify(data)}`);
  }
  return data;
}

async function findAssetByChecksum(config, checksum) {
  const query = `/rest/v1/media_assets?select=id,current_version_id,title,status&checksum=eq.${encodeURIComponent(checksum)}&status=eq.active&limit=1`;
  const rows = await sbRequest(config, "GET", query);
  return Array.isArray(rows) && rows.length > 0 ? rows[0] : null;
}

async function applyFile(config, entry, manifest) {
  const previous = manifest.files[entry.relativePath];
  if (previous && previous.status === "migrated" && previous.checksum === entry.checksum) {
    return { status: "skipped_done", assetId: previous.assetId, versionId: previous.versionId };
  }

  const existing = await findAssetByChecksum(config, entry.checksum);
  if (existing) {
    return {
      status: "skipped_duplicate",
      assetId: existing.id,
      versionId: existing.current_version_id,
    };
  }

  const bucket = "media";
  const safeName = entry.relativePath.replace(/[^a-zA-Z0-9._-]+/g, "-");
  const storagePath = `migrated/${entry.checksum.slice(0, 16)}-${safeName}`;

  const { data: assetRow, error: assetError } = await (async () => {
    try {
      const row = await sbRequest(config, "POST", "/rest/v1/media_assets?select=*", {
        body: {
          title: entry.title,
          original_name: entry.name,
          kind: "photo",
          category: entry.category,
          alt_text: entry.alt_text || null,
          caption: entry.caption || null,
          checksum: entry.checksum,
          status: "active",
        },
        headers: { "Content-Type": "application/json", Prefer: "return=representation" },
      });
      return { data: Array.isArray(row) ? row[0] : row, error: null };
    } catch (error) {
      return { data: null, error };
    }
  })();
  if (assetError || !assetRow) throw assetError || new Error("Création de la ressource média impossible.");

  const buffer = await fs.readFile(path.join(ROOT, entry.relativePath));
  const uploadUrl = `${config.url}/storage/v1/object/${bucket}/${storagePath}`;
  let upload = await fetch(uploadUrl, {
    method: "POST",
    headers: {
      apikey: config.serviceKey,
      Authorization: `Bearer ${config.serviceKey}`,
      "Content-Type": entry.mime,
      "x-upsert": "false",
    },
    body: buffer,
  });
  if (upload.status === 409 || upload.status === 400) {
    // Fichier déjà présent d'une exécution précédente : vérification par en-tête.
    const check = await fetch(uploadUrl, {
      method: "HEAD",
      headers: { apikey: config.serviceKey, Authorization: `Bearer ${config.serviceKey}` },
    });
    if (!check.ok) {
      const message = await upload.text();
      throw new Error(`Téléversement impossible (${upload.status}) : ${message}`);
    }
  } else if (!upload.ok) {
    const message = await upload.text();
    throw new Error(`Téléversement impossible (${upload.status}) : ${message}`);
  }
  const publicUrl = `${config.url}/storage/v1/object/public/${bucket}/${storagePath}`;

  const versionRow = await sbRequest(config, "POST", "/rest/v1/media_versions?select=*", {
    body: {
      asset_id: assetRow.id,
      version_number: 1,
      storage_path: storagePath,
      public_url: publicUrl,
      mime_type: entry.mime,
      size_bytes: entry.size,
      checksum: entry.checksum,
      change_note: "Migration initiale depuis les images locales",
    },
    headers: { "Content-Type": "application/json", Prefer: "return=representation" },
  });
  const version = Array.isArray(versionRow) ? versionRow[0] : versionRow;

  await sbRequest(config, "PATCH", `/rest/v1/media_assets?id=eq.${assetRow.id}`, {
    body: { current_version_id: version.id },
    headers: { "Content-Type": "application/json", Prefer: "return=minimal" },
  });

  return { status: "migrated", assetId: assetRow.id, versionId: version.id, storagePath, publicUrl };
}

async function main() {
  const envFile = {
    ...(await readEnvFile(path.join(ROOT, ".env"))),
    ...(await readEnvFile(path.join(ROOT, ".env.migration.local"))),
  };
  const config = supabaseConfig(envFile);
  const manifest = await loadManifest();

  const files = await walk(IMAGES_DIR, (full) => IMAGE_EXT.test(full));
  const inventory = [];
  for (const file of files) {
    const relativeToPublic = toPosix(path.relative(PUBLIC_DIR, file));
    const relativeToRoot = toPosix(path.relative(ROOT, file));
    const stat = await fs.stat(file);
    const ext = path.extname(file).toLowerCase();
    const checksum = await sha256File(file);
    const publicPath = `/${relativeToPublic}`;
    const meta = EDITORIAL_METADATA[publicPath];
    inventory.push({
      relativePath: relativeToRoot,
      publicPath,
      name: path.basename(file),
      title: meta?.title || path.basename(file, path.extname(file)).replace(/[-_]+/g, " "),
      alt_text: meta?.alt || null,
      caption: meta?.caption || null,
      size: stat.size,
      mime: MIME_BY_EXT[ext] || "application/octet-stream",
      checksum,
      classification: classify(relativeToPublic),
      category: categoryFor(relativeToPublic),
    });
  }
  inventory.sort((a, b) => a.relativePath.localeCompare(b.relativePath));

  // Doublons internes par empreinte.
  const byChecksum = new Map();
  for (const entry of inventory) {
    const list = byChecksum.get(entry.checksum) || [];
    list.push(entry.publicPath);
    byChecksum.set(entry.checksum, list);
  }
  const duplicates = [...byChecksum.entries()]
    .filter(([, paths]) => paths.length > 1)
    .map(([checksum, paths]) => ({ checksum, paths }));

  const references = await extractReferences();
  const localPaths = new Set(inventory.map((entry) => entry.publicPath));
  const missingReferences = references
    .filter((ref) => !localPaths.has(ref.path) && !/\.(svg|ico)$/i.test(ref.path))
    .filter((ref) => ref.path.startsWith("/images/"));
  const referencedLocalPaths = new Set(references.map((ref) => ref.path));
  const unreferencedLocalFiles = inventory
    .filter((entry) => !referencedLocalPaths.has(entry.publicPath))
    .map((entry) => entry.publicPath);

  let applied = null;
  if (APPLY) {
    if (!config.url || !config.serviceKey) {
      throw new Error(
        "Le mode --apply exige SUPABASE_URL (ou VITE_SUPABASE_URL) et SUPABASE_SERVICE_ROLE_KEY dans l'environnement " +
          "ou dans le fichier local ignoré .env.migration.local. Aucune clé privilégiée ne doit être placée dans le frontend ou versionnée.",
      );
    }
    applied = { migrated: 0, skippedDuplicate: 0, skippedDone: 0, failed: [] };
    const editorial = inventory.filter((entry) => entry.classification === "editorial");
    for (const entry of editorial) {
      try {
        const result = await applyFile(config, entry, manifest);
        manifest.files[entry.relativePath] = {
          checksum: entry.checksum,
          ...result,
          updatedAt: new Date().toISOString(),
        };
        if (result.status === "migrated") applied.migrated += 1;
        else if (result.status === "skipped_duplicate") applied.skippedDuplicate += 1;
        else if (result.status === "skipped_done") applied.skippedDone += 1;
        await writeManifest(manifest);
      } catch (error) {
        manifest.files[entry.relativePath] = {
          checksum: entry.checksum,
          status: "failed",
          error: error instanceof Error ? error.message : String(error),
          updatedAt: new Date().toISOString(),
        };
        applied.failed.push({ path: entry.relativePath, error: manifest.files[entry.relativePath].error });
        await writeManifest(manifest);
      }
    }
  }

  const residualReferences = references.map((ref) => ({
    ...ref,
    existsLocally: localPaths.has(ref.path),
  }));

  const report = {
    generatedAt: new Date().toISOString(),
    mode: APPLY ? "apply" : "dry-run",
    summary: {
      totalLocalImages: inventory.length,
      editorial: inventory.filter((entry) => entry.classification === "editorial").length,
      technical: inventory.filter((entry) => entry.classification === "technique").length,
      uniqueChecksums: byChecksum.size,
      duplicateGroups: duplicates.length,
      referencesFound: references.length,
      missingReferences: missingReferences.length,
      unreferencedLocalFiles: unreferencedLocalFiles.length,
      residualReferences: residualReferences.length,
    },
    inventory,
    duplicates,
    missingReferences,
    unreferencedLocalFiles,
    residualReferences,
    applied,
  };

  await writeReport(report);
  if (!RESUME && !APPLY) {
    // Un dry-run simple n'écrase pas un manifeste de reprise existant.
    try {
      await fs.access(MANIFEST_PATH);
    } catch {
      await writeManifest(manifest);
    }
  }

  if (JSON_OUTPUT) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log(`Migration médias — mode ${report.mode}`);
    console.log(`  Images locales : ${report.summary.totalLocalImages} (éditoriales : ${report.summary.editorial}, techniques : ${report.summary.technical})`);
    console.log(`  Empreintes uniques : ${report.summary.uniqueChecksums} · groupes de doublons : ${report.summary.duplicateGroups}`);
    console.log(`  Références trouvées : ${report.summary.referencesFound} · manquantes : ${report.summary.missingReferences}`);
    console.log(`  Fichiers locaux non référencés : ${report.summary.unreferencedLocalFiles}`);
    console.log(`  Références résiduelles (code à migrer plus tard) : ${report.summary.residualReferences}`);
    if (missingReferences.length > 0) {
      console.log("  Références sans fichier local :");
      for (const ref of missingReferences.slice(0, 20)) {
        console.log(`    - ${ref.path} (${ref.source}:${ref.line})`);
      }
    }
    if (applied) {
      console.log(`  Appliqué : ${applied.migrated} migré(s), ${applied.skippedDuplicate} doublon(s), ${applied.skippedDone} déjà fait(s), ${applied.failed.length} échec(s)`);
      for (const failure of applied.failed) console.log(`    ! ${failure.path} : ${failure.error}`);
    } else {
      console.log("  DRY-RUN : aucune écriture Supabase, aucun fichier local modifié ou supprimé.");
    }
    console.log(`  Rapport : ${toPosix(path.relative(ROOT, REPORT_PATH))}`);
    console.log(`  Manifeste : ${toPosix(path.relative(ROOT, MANIFEST_PATH))}`);
  }
  if (applied && applied.failed.length > 0) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
