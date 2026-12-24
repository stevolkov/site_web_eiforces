import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { readFileSync } from "node:fs";

// Exécute le vrai module applicatif avec un double PostgREST/Storage en mémoire.
// Aucun accès réseau ni écriture sur un projet Supabase réel.
type Row = Record<string, any>;
const db: Record<string, Row[]> = {
  media_assets: [],
  media_versions: [],
  media_usages: [],
  media_history: [],
};
const calls: { table: string; filters: [string, string, unknown][]; patch?: Row }[] = [];
let failGallery = false;
let denyUpdate = false;
let uploaded = 0;
let delayOnce: { started: () => void; wait: Promise<void> } | null = null;
function seed(id: string, selection?: boolean, status = "active", kind = "photo") {
  const asset: Row = {
    id, title: id, category: "originale", kind, status, current_version_id: id + "-v2",
    created_at: "2026-12-24T00:00:00Z", updated_at: "2026-12-24T00:00:00Z",
    ...(selection === undefined ? {} : { show_in_public_gallery: selection }),
  };
  db.media_assets.push(asset);
  for (const n of [1, 2]) {
    db.media_versions.push({
      id: id + "-v" + n, asset_id: id, version_number: n,
      public_url: "https://example.test/" + id + "-v" + n + ".jpg",
    });
  }
  return asset;
}

function query(table: string) {
  const filters: [string, string, unknown][] = [];
  let patch: Row | undefined;
  let start = 0;
  let end = Infinity;
  let single = false;
  const q = {
    select() { return q; },
    eq(k: string, v: unknown) { filters.push(["eq", k, v]); return q; },
    neq(k: string, v: unknown) { filters.push(["neq", k, v]); return q; },
    in(k: string, v: unknown[]) { filters.push(["in", k, v]); return q; },
    order() { return q; },
    limit(n: number) { end = n; return q; },
    range(a: number, b: number) { start = a; end = b + 1; return q; },
    maybeSingle() { single = true; return q; },
    update(v: Row) { patch = v; return q; },
    then(resolve: (value: unknown) => void, reject: (error: unknown) => void) {
      return (async () => {
        calls.push({ table, filters: [...filters], patch });
        const galleryRead = filters.some(([op, k, v]) => op === "eq" && k === "show_in_public_gallery" && v === true);
        if (failGallery && galleryRead) return { data: null, error: { code: "42703", message: "missing column" } };
        const rows = db[table].filter(row => filters.every(([op, k, v]) =>
          op === "eq" ? (k === "show_in_public_gallery" ? (row[k] ?? false) : row[k]) === v :
            op === "neq" ? row[k] !== v : (v as unknown[]).includes(row[k]),
        )).slice(start, end);
        if (patch && denyUpdate) return { data: [], error: null };
        if (patch) rows.forEach(row => Object.assign(row, patch));
        const data = structuredClone(single ? rows[0] ?? null : rows);
        if (galleryRead && delayOnce) {
          const delay = delayOnce; delayOnce = null; delay.started(); await delay.wait;
        }
        return { data, error: null };
      })().then(resolve, reject);
    },
  };
  return q;
}

const mock = {
  from: query,
  storage: {
    from: () => ({
      upload: async () => { uploaded++; return { error: null }; },
      getPublicUrl: (path: string) => ({ data: { publicUrl: "https://example.test/" + path } }),
      remove: async () => { throw new Error("Unexpected file deletion"); },
    }),
  },
  rpc: async (name: string, p: Row) => {
    assert.equal(name, "create_media_asset_record");
    const id = crypto.randomUUID();
    const version = { id: crypto.randomUUID(), asset_id: id, version_number: 1, public_url: p.p_public_url };
    const asset = {
      id, current_version_id: version.id, title: p.p_title, category: p.p_category,
      checksum: p.p_checksum, kind: p.p_kind, status: "active", show_in_public_gallery: false,
      created_at: new Date().toISOString(), updated_at: new Date().toISOString(),
    };
    db.media_assets.push(asset);
    db.media_versions.push(version);
    return { data: structuredClone({ asset, version }), error: null };
  },
};
(globalThis as any).__eiforcesTestClient = mock;
(globalThis as any).createImageBitmap = async () => ({ width: 10, height: 10, close() {} });
const asModule = (source: string) => "data:text/javascript," + encodeURIComponent(source);
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (context.parentURL?.endsWith("/src/content/mediaLibrary.ts")) {
      const stub: Record<string, string> = {
        react: "export const useSyncExternalStore = (_, get) => get();",
        "../lib/supabase": "export const supabase = globalThis.__eiforcesTestClient;",
        "./store": "export const CONTENT_KEYS = []; export const getStoredData = (_, fallback) => fallback; export const getStoreStatus = () => ({}); export const loadAllContent = async () => {}; export const saveStoredData = async () => { throw new Error('Unexpected fallback'); };",
      };
      if (stub[specifier]) return { url: asModule(stub[specifier]), shortCircuit: true };
      if (specifier.startsWith(".")) return nextResolve(specifier + ".ts", context);
    }
    return nextResolve(specifier, context);
  },
});
const library = await import("../src/content/mediaLibrary.ts");
const gallery = () => library.getPublicGalleryState().assets.map(asset => asset.id);
const reload = () => library.loadPublicMediaGallery(true);

test("sélection publique : parcours complet sur le véritable module avec base simulée", async (t) => {
  seed("legacy");
  seed("home", false);
  seed("chosen", true);
  seed("archived", true, "archived");
  seed("other", false);
  db.media_usages.push({ slot_id: "hero", asset_id: "home", page_key: "accueil", url: "https://example.test/home-v2.jpg" });
  const usageSnapshot = structuredClone(db.media_usages);
  await t.test("les médias historiques et archivés sont exclus dès la requête", async () => {
    await library.loadMediaLibrary();
    await reload();
    assert.deepEqual(gallery(), ["chosen"]);
    assert.equal(library.getMediaLibraryState().assets.length, 5);
    assert.equal(library.getMediaLibraryState().assets.find(a => a.id === "legacy")?.show_in_public_gallery, false);
    assert.equal(library.getPublicGalleryState().assets[0].current?.id, "chosen-v2");
    assert.deepEqual(library.getPublicGalleryState().assets[0].versions?.map(v => v.id), ["chosen-v2"]);
    assert.ok(calls.some(c => c.table === "media_assets" && c.filters.some(f => f[1] === "show_in_public_gallery" && f[2] === true) && c.filters.some(f => f[1] === "status" && f[2] === "active")));
    assert.ok(calls.some(c => c.table === "media_versions" && c.filters.some(f => f[0] === "in" && f[1] === "id" && JSON.stringify(f[2]) === '["chosen-v2"]')));
  });
  await t.test("les emplacements et la galerie sont deux usages indépendants", async () => {
    const state = library.getMediaLibraryState();
    const placement = (id: string) => library.mediaPlacement(
      state.assets.find(asset => asset.id === id)!, library.getAssetUsages(state, id).length,
    );
    assert.deepEqual(placement("chosen"), { gallery: true, onPages: false, unused: false });
    assert.deepEqual(placement("home"), { gallery: false, onPages: true, unused: false });
    assert.deepEqual(placement("legacy"), { gallery: false, onPages: false, unused: true });
    assert.deepEqual(placement("archived"), { gallery: false, onPages: false, unused: false });
    assert.equal(library.isAssetReferenced(state, "chosen"), true);
    await assert.rejects(library.deleteUnusedMediaAsset("chosen"), /galerie publique/);
    await assert.rejects(library.setMediaAssetStatus("chosen", "archived"), /galerie/);
    await assert.rejects(library.setMediaAssetStatus("home", "archived"), /pages/);
    assert.deepEqual(gallery(), ["chosen"]);
  });
  await t.test("sélection groupée, retrait, et persistance après rechargement", async () => {
    await library.setMediaPublicGallery(["home", "other", "home"], true);
    await reload();
    assert.deepEqual(new Set(gallery()), new Set(["home", "other", "chosen"]));
    await library.setMediaPublicGallery(["chosen", "other", "home"], false);
    await reload();
    assert.deepEqual(gallery(), []);
    assert.equal(library.getPublicGalleryState().error, null);
    assert.equal(db.media_assets.length, 5);
    assert.deepEqual(db.media_usages, usageSnapshot);
    assert.equal(db.media_assets.find(a => a.id === "home")?.category, "originale");
  });
  await t.test("import par défaut exclu, import opt-in publié et doublon non modifié", async () => {
    const photo = new File([new Uint8Array([255,216,255,224,1,255,217])], "photo.jpg", { type: "image/jpeg" });
    const hidden = await library.createMediaAsset(photo);
    assert.equal(hidden.asset.show_in_public_gallery, false);
    const duplicate = await library.createMediaAsset(photo, { showInPublicGallery: true });
    assert.equal(duplicate.duplicate, true);
    assert.equal(duplicate.asset.show_in_public_gallery, false);
    const visible = await library.createMediaAsset(new File([new Uint8Array([255,216,255,224,2,255,217])], "autre.jpg", { type: "image/jpeg" }), { showInPublicGallery: true });
    assert.equal(visible.asset.show_in_public_gallery, true);
    await reload();
    assert.deepEqual(gallery(), [visible.asset.id]);
    assert.equal(uploaded, 2);
  });
  await t.test("les filtres publics ne montrent que les médias sélectionnés, par type", async () => {
    for (const kind of ["video", "document", "presse"]) {
      seed("selected-" + kind, true, "active", kind);
      seed("hidden-" + kind, false, "active", kind);
    }
    await reload();
    const assets = library.getPublicGalleryState().assets;
    assert.deepEqual(library.filterPublicMediaAssets(assets, "video").map(a => a.id), ["selected-video"]);
    assert.deepEqual(library.filterPublicMediaAssets(assets, "document").map(a => a.id), ["selected-document"]);
    assert.deepEqual(library.filterPublicMediaAssets(assets, "presse").map(a => a.id), ["selected-presse"]);
    assert.equal(library.filterPublicMediaAssets(assets, "photo").length, 1);
    assert.equal(library.filterPublicMediaAssets(assets, "all").length, 4);
  });
  await t.test("une mise à jour sans ligne confirmée ne signale pas une réussite", async () => {
    denyUpdate = true;
    try {
      await assert.rejects(library.setMediaPublicGallery(["home"], true), /n'ont pas été modifiés/);
    } finally { denyUpdate = false; }
    await assert.rejects(library.setMediaPublicGallery(["archived"], true), /n'ont pas été modifiés/);
  });
  await t.test("une version courante manquante ne réintroduit pas une ancienne photo", async () => {
    seed("missing-current", true).current_version_id = "absent";
    await reload();
    assert.ok(!gallery().includes("missing-current"));
  });
  await t.test("les erreurs de schéma ne déclenchent aucun fallback", async () => {
    failGallery = true;
    await reload();
    assert.deepEqual(gallery(), []);
    assert.ok(library.getPublicGalleryState().error);
    failGallery = false;
  });
  await t.test("un ancien chargement ne peut pas écraser une dépublication plus récente", async () => {
    const asset = seed("race", true);
    let started!: () => void;
    let release!: () => void;
    const waiting = new Promise<void>(r => { started = r; });
    delayOnce = { started, wait: new Promise<void>(r => { release = r; }) };
    const old = reload();
    await waiting;
    asset.show_in_public_gallery = false;
    await reload();
    release();
    await old;
    assert.ok(!gallery().includes("race"));
  });
});

test("migration non destructive et sélection groupée raccordée aux deux vues", () => {
  const migration = readFileSync(new URL("../supabase/migrations/20261228000000_public_gallery_hardening.sql", import.meta.url), "utf8");
  assert.match(migration, /set default false/i);
  assert.match(migration, /where show_in_public_gallery is null/i);
  assert.match(migration, /ma.current_version_id = media_versions.id/i);
  assert.doesNotMatch(migration, /\bdelete from\b|\btruncate\b/i);
  const admin = readFileSync(new URL("../src/pages/admin/AdminMedia.tsx", import.meta.url), "utf8");
  // Le même élément de liste est rendu dans les deux modes, sans perdre la sélection.
  assert.match(admin, /adm-media-results is-\$\{view\}/);
  assert.match(admin, /onChange=\{\(\) => toggleBulkSelection\(asset.id\)\}/);
  assert.match(admin, /checked=\{bulkSelection.includes\(asset.id\)\}/);
  assert.match(admin, /handleBulkGallery\(true, selectedOnPage/);
  assert.match(admin, /handleBulkGallery\(false, selectedOnPage/);
});
