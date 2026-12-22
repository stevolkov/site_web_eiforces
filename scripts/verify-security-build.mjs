#!/usr/bin/env node
// Vérifie que le build de production contient les protections attendues.
// À exécuter après `npm run build` : `npm run verify:security`.

import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, extname } from "node:path";

const DIST = "dist";
const errors = [];

function fail(message) {
  errors.push(message);
}

if (!existsSync(join(DIST, "index.html"))) {
  console.error("dist/index.html introuvable : lancez d'abord `npm run build`.");
  process.exit(1);
}

const indexHtml = readFileSync(join(DIST, "index.html"), "utf8");
if (!/<meta http-equiv="Content-Security-Policy"/i.test(indexHtml)) {
  fail("CSP <meta> absente de dist/index.html.");
}
for (const directive of [
  "default-src 'self'",
  "script-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "connect-src 'self' https://*.supabase.co wss://*.supabase.co",
]) {
  if (!indexHtml.includes(directive)) fail(`Directive CSP manquante dans le meta : ${directive}`);
}
if (!/<meta name="referrer" content="strict-origin-when-cross-origin"/i.test(indexHtml)) {
  fail("Meta Referrer-Policy manquante dans dist/index.html.");
}

if (!existsSync(join(DIST, "_headers"))) {
  fail("dist/_headers absent (copie de public/_headers).");
} else {
  const headers = readFileSync(join(DIST, "_headers"), "utf8");
  for (const header of [
    "Content-Security-Policy:",
    "Strict-Transport-Security:",
    "X-Content-Type-Options: nosniff",
    "X-Frame-Options: DENY",
    "Referrer-Policy:",
    "Permissions-Policy:",
    "frame-ancestors 'none'",
  ]) {
    if (!headers.includes(header)) fail(`En-tête de sécurité manquant dans _headers : ${header}`);
  }
}

function walk(dir) {
  const files = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) files.push(...walk(full));
    else files.push(full);
  }
  return files;
}

const files = walk(DIST);
const sourceMaps = files.filter((f) => extname(f) === ".map");
if (sourceMaps.length > 0) fail(`Source maps présentes dans dist : ${sourceMaps.join(", ")}`);

const jsFiles = files.filter((f) => extname(f) === ".js");
const bundle = jsFiles.map((f) => readFileSync(f, "utf8")).join("\n");
for (const forbidden of ['username === "admin"', "username === 'admin'", 'password === "admin"', "password === 'admin'", "Indice: admin/admin"]) {
  if (bundle.includes(forbidden)) fail(`Identifiants codés en dur détectés dans le bundle : ${forbidden}`);
}
if (bundle.includes("eiforces_admin_auth") && bundle.includes('localStorage.setItem("eiforces_admin_auth"')) {
  fail("Écriture de l'ancien marqueur d'authentification localStorage encore présente.");
}

if (errors.length > 0) {
  console.error("Échec des vérifications de sécurité du build :");
  for (const error of errors) console.error(` - ${error}`);
  process.exit(1);
}

console.log(`OK — ${files.length} fichiers vérifiés, CSP/en-têtes présents, aucune source map, aucun identifiant codé en dur.`);
