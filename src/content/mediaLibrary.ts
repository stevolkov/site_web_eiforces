import { useSyncExternalStore } from "react";
import { supabase } from "../lib/supabase";
import { sanitizeMediaUrl } from "../security/url";
import { sanitizeStorageFileName } from "../lib/validation";
import { getStoredData, loadAllContent, saveStoredData } from "./store";

export const MEDIA_BUCKET = "media";

export type MediaKind = "photo" | "video" | "document" | "presse";
export type MediaStatus = "active" | "archived";
export type MediaFocalPoint = "center" | "top" | "bottom" | "left" | "right";
export type SlotAction = "assign" | "replace" | "remove" | "restore" | "import";

export type MediaVersion = {
  id: string;
  asset_id: string;
  version_number: number;
  storage_path: string;
  public_url: string;
  mime_type: string | null;
  size_bytes: number | null;
  width: number | null;
  height: number | null;
  checksum: string | null;
  change_note: string | null;
  created_at: string;
  created_by?: string | null;
};

export type MediaAsset = {
  id: string;
  title: string;
  original_name: string | null;
  kind: MediaKind;
  category: string;
  alt_text: string | null;
  caption: string | null;
  focal_point: MediaFocalPoint;
  checksum: string | null;
  status: MediaStatus;
  current_version_id: string | null;
  storage_bucket: string;
  created_at: string;
  updated_at: string;
  created_by?: string | null;
  updated_by?: string | null;
  archived_at?: string | null;
  versions?: MediaVersion[];
  current?: MediaVersion | null;
  url?: string;
};

export type MediaUsage = {
  slot_id: string;
  page_key: string | null;
  slot_label: string | null;
  asset_id: string;
  version_id: string | null;
  url: string;
  assigned_at: string;
  assigned_by?: string | null;
};

export type MediaHistoryEntry = {
  id: number;
  slot_id: string;
  page_key: string | null;
  slot_label: string | null;
  action: SlotAction;
  asset_id: string | null;
  version_id: string | null;
  previous_asset_id: string | null;
  previous_version_id: string | null;
  url: string | null;
  previous_url: string | null;
  restored_from_id: number | null;
  created_at: string;
  created_by?: string | null;
};

export type MediaLibraryState = {
  loading: boolean;
  ready: boolean;
  error: string | null;
  assets: MediaAsset[];
  versions: MediaVersion[];
  usages: MediaUsage[];
  history: MediaHistoryEntry[];
};

const EMPTY_SNAPSHOT = {
  assets: [] as MediaAsset[],
  versions: [] as MediaVersion[],
  usages: [] as MediaUsage[],
  history: [] as MediaHistoryEntry[],
};

let state: MediaLibraryState = {
  loading: false,
  ready: false,
  error: null,
  ...EMPTY_SNAPSHOT,
};

const listeners = new Set<() => void>();
let loadPromise: Promise<void> | null = null;

export function subscribeMediaLibrary(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function emit(next: MediaLibraryState) {
  state = next;
  listeners.forEach((listener) => listener());
}

export function getMediaLibraryState(): MediaLibraryState {
  return state;
}

export function useMediaLibraryState(): MediaLibraryState {
  return useSyncExternalStore(subscribeMediaLibrary, getMediaLibraryState, getMediaLibraryState);
}

function setState(patch: Partial<MediaLibraryState>) {
  emit({ ...state, ...patch });
}

function isMissingTableError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  const code = error.code ?? "";
  const message = (error.message ?? "").toLowerCase();
  return (
    code === "42P01" ||
    code === "PGRST205" ||
    /could not find the table|relation .* does not exist/.test(message)
  );
}

function friendlyError(error: unknown, fallback: string): string {
  const raw = error instanceof Error ? error.message : typeof error === "string" ? error : "";
  const lower = raw.toLowerCase();
  if (lower.includes("failed to fetch") || lower.includes("networkerror") || lower.includes("network request failed")) {
    return "Connexion interrompue. Vérifiez votre réseau puis réessayez.";
  }
  if (lower.includes("duplicate key") || lower.includes("already exists") || lower.includes("unique constraint")) {
    return "Ce fichier existe déjà dans la médiathèque.";
  }
  if (lower.includes("payload too large") || lower.includes("exceeded the maximum allowed size")) {
    return "Le fichier dépasse la taille maximale autorisée.";
  }
  if (lower.includes("mime type") || lower.includes("invalid mime")) {
    return "Ce format de fichier n'est pas pris en charge.";
  }
  if (lower.includes("row-level security") || lower.includes("permission denied") || lower.includes("jwt")) {
    return "Votre session a expiré ou ne permet pas cette action. Reconnectez-vous puis réessayez.";
  }
  if (raw && raw.length < 160 && !/pgrst|postgres|supabase|bucket|sql|relation/i.test(raw)) return raw;
  return fallback;
}

function makeId(): string {
  const cryptoObj = globalThis.crypto;
  if (cryptoObj && typeof cryptoObj.randomUUID === "function") return cryptoObj.randomUUID();
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export const MEDIA_KIND_RULES: Record<
  Exclude<MediaKind, "presse">,
  { mime: string[]; extension: RegExp; maxSize: number; label: string; accept: string }
> = {
  photo: {
    mime: ["image/jpeg", "image/png", "image/webp", "image/gif"],
    extension: /\.(jpe?g|png|webp|gif)$/i,
    maxSize: 20 * 1024 * 1024,
    label: "Image",
    accept: ".jpg,.jpeg,.png,.webp,.gif,image/jpeg,image/png,image/webp,image/gif",
  },
  video: {
    mime: ["video/mp4", "video/webm"],
    extension: /\.(mp4|webm)$/i,
    maxSize: 200 * 1024 * 1024,
    label: "Vidéo",
    accept: ".mp4,.webm,video/mp4,video/webm",
  },
  document: {
    mime: ["application/pdf"],
    extension: /\.pdf$/i,
    maxSize: 20 * 1024 * 1024,
    label: "Document PDF",
    accept: ".pdf,application/pdf",
  },
};

export function classifyMediaFile(file: File): Exclude<MediaKind, "presse"> | null {
  if (!file || file.size === 0) return null;
  const mime = (file.type || "").toLowerCase();
  for (const kind of ["photo", "video", "document"] as const) {
    const rule = MEDIA_KIND_RULES[kind];
    if (!rule.extension.test(file.name)) continue;
    if (mime && !rule.mime.includes(mime)) continue;
    if (file.size > rule.maxSize) return null;
    return kind;
  }
  return null;
}

export function validateMediaFile(file: File): { ok: true; kind: Exclude<MediaKind, "presse"> } | { ok: false; message: string } {
  if (!file || file.size === 0) {
    return { ok: false, message: `Le fichier « ${file?.name || "sans nom"} » est vide et ne peut pas être importé.` };
  }
  const extensionOk = /\.(jpe?g|png|webp|gif|mp4|webm|pdf)$/i.test(file.name);
  if (!extensionOk) {
    return {
      ok: false,
      message: `« ${file.name} » n'est pas au format accepté. Formats autorisés : JPG, PNG, WEBP, GIF, MP4, WEBM, PDF.`,
    };
  }
  const kind = classifyMediaFile(file);
  if (!kind) {
    const looksImage = /\.(jpe?g|png|webp|gif)$/i.test(file.name);
    const looksVideo = /\.(mp4|webm)$/i.test(file.name);
    if ((looksImage || looksVideo || /\.pdf$/i.test(file.name)) && file.size > 0) {
      return {
        ok: false,
        message: `« ${file.name} » dépasse la taille maximale autorisée (20 Mo pour une image ou un document, 200 Mo pour une vidéo).`,
      };
    }
    return { ok: false, message: `Le format de « ${file.name} » n'est pas reconnu.` };
  }
  return { ok: true, kind };
}

function formatBytes(bytes: number | null | undefined): string {
  if (!bytes || bytes <= 0) return "";
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} Mo`;
  return `${Math.max(1, Math.round(bytes / 1024))} Ko`;
}

export function formatMediaSize(bytes: number | null | undefined): string {
  return formatBytes(bytes);
}

async function computeChecksum(file: File): Promise<string> {
  try {
    if (globalThis.crypto?.subtle) {
      const buffer = await file.arrayBuffer();
      const digest = await globalThis.crypto.subtle.digest("SHA-256", buffer);
      return Array.from(new Uint8Array(digest))
        .map((byte) => byte.toString(16).padStart(2, "0"))
        .join("");
    }
  } catch {
    // ignoré : empreinte de repli ci-dessous
  }
  return `${file.size}-${file.lastModified}-${file.name}`;
}

async function readImageDimensions(file: File): Promise<{ width: number | null; height: number | null }> {
  if (!file.type.startsWith("image/")) return { width: null, height: null };
  try {
    if (typeof createImageBitmap === "function") {
      const bitmap = await createImageBitmap(file);
      const result = { width: bitmap.width, height: bitmap.height };
      bitmap.close?.();
      return result;
    }
  } catch {
    // ignoré
  }
  return new Promise((resolve) => {
    try {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        resolve({ width: img.naturalWidth || null, height: img.naturalHeight || null });
        URL.revokeObjectURL(url);
      };
      img.onerror = () => {
        resolve({ width: null, height: null });
        URL.revokeObjectURL(url);
      };
      img.src = url;
    } catch {
      resolve({ width: null, height: null });
    }
  });
}

function normaliseUrl(value: string | null | undefined): string {
  return sanitizeMediaUrl(value || "");
}

function hydrateAssets(assets: MediaAsset[], versions: MediaVersion[]): MediaAsset[] {
  const byAsset = new Map<string, MediaVersion[]>();
  versions.forEach((version) => {
    const list = byAsset.get(version.asset_id) ?? [];
    list.push(version);
    byAsset.set(version.asset_id, list);
  });
  return assets.map((asset) => {
    const list = (byAsset.get(asset.id) ?? []).sort((a, b) => b.version_number - a.version_number);
    const current =
      list.find((version) => version.id === asset.current_version_id) ?? list[0] ?? null;
    return {
      ...asset,
      versions: list,
      current,
      url: normaliseUrl(current?.public_url ?? ""),
    };
  });
}

/* ─── Repli local (si les tables média ne sont pas encore déployées) ─────── */

async function loadFallback(): Promise<void> {
  await loadAllContent();
  const snapshot = getStoredData("media_library", EMPTY_SNAPSHOT);
  const assets = hydrateAssets(snapshot.assets ?? [], snapshot.versions ?? []);
  emit({
    loading: false,
    ready: true,
    error: null,
    assets,
    versions: snapshot.versions ?? [],
    usages: snapshot.usages ?? [],
    history: snapshot.history ?? [],
  });
}

async function saveFallback(patch: Partial<typeof EMPTY_SNAPSHOT>): Promise<void> {
  const snapshot = getStoredData("media_library", EMPTY_SNAPSHOT);
  const next = {
    assets: patch.assets ?? snapshot.assets ?? [],
    versions: patch.versions ?? snapshot.versions ?? [],
    usages: patch.usages ?? snapshot.usages ?? [],
    history: patch.history ?? snapshot.history ?? [],
  };
  const ok = await saveStoredData("media_library", next);
  if (!ok) throw new Error("L'enregistrement de la médiathèque a échoué. Réessayez.");
}

export function isFallbackMediaMode(): boolean {
  return state.ready && state.error === null && !mediaTablesAvailable;
}

let mediaTablesAvailable = true;

/* ─── Chargement ──────────────────────────────────────────────────────────── */

export async function loadMediaLibrary(force = false, silent = false): Promise<void> {
  if (!supabase) {
    mediaTablesAvailable = false;
    await loadFallback();
    return;
  }
  if (loadPromise && !force) return loadPromise;
  if (!silent) setState({ loading: true, error: null });

  loadPromise = (async () => {
    try {
      const [assetsRes, versionsRes, usagesRes, historyRes] = await Promise.all([
        supabase.from("media_assets").select("*").order("updated_at", { ascending: false }).limit(2000),
        supabase.from("media_versions").select("*").order("created_at", { ascending: false }).limit(5000),
        supabase.from("media_usages").select("*").order("assigned_at", { ascending: false }).limit(2000),
        supabase.from("media_history").select("*").order("created_at", { ascending: false }).limit(500),
      ]);
      const firstError = assetsRes.error || versionsRes.error || usagesRes.error || historyRes.error;
      if (firstError) {
        if (isMissingTableError(firstError)) {
          mediaTablesAvailable = false;
          await loadFallback();
          return;
        }
        throw firstError;
      }
      mediaTablesAvailable = true;
      const assets = hydrateAssets(
        (assetsRes.data ?? []) as MediaAsset[],
        (versionsRes.data ?? []) as MediaVersion[],
      );
      emit({
        loading: false,
        ready: true,
        error: null,
        assets,
        versions: (versionsRes.data ?? []) as MediaVersion[],
        usages: (usagesRes.data ?? []) as MediaUsage[],
        history: (historyRes.data ?? []) as MediaHistoryEntry[],
      });
    } catch (error) {
      if (!silent) {
        setState({
          loading: false,
          ready: false,
          error: friendlyError(error, "Impossible de charger la médiathèque. Réessayez."),
        });
      }
    } finally {
      loadPromise = null;
    }
  })();
  return loadPromise;
}

async function refreshLibrary(): Promise<void> {
  await loadMediaLibrary(true, true);
}

async function requireReadyTables(): Promise<void> {
  if (!state.ready) await loadMediaLibrary();
  if (!mediaTablesAvailable) {
    throw new Error("La médiathèque centrale n'est pas disponible sur cet environnement.");
  }
}

/* ─── Stockage ────────────────────────────────────────────────────────────── */

async function uploadToStorage(file: File): Promise<{ storagePath: string; publicUrl: string }> {
  if (!supabase) throw new Error("Le stockage des médias n'est pas configuré.");
  const safeName = sanitizeStorageFileName(file.name) || "fichier";
  const folder = new Date().toISOString().slice(0, 10);
  const storagePath = `${folder}/${makeId()}-${safeName}`;
  const { error } = await supabase.storage.from(MEDIA_BUCKET).upload(storagePath, file, {
    cacheControl: "31536000",
    upsert: false,
    contentType: file.type || undefined,
  });
  if (error) throw error;
  const { data } = supabase.storage.from(MEDIA_BUCKET).getPublicUrl(storagePath);
  return { storagePath, publicUrl: data.publicUrl };
}

async function findActiveAssetByChecksum(checksum: string): Promise<MediaAsset | null> {
  if (!supabase || !checksum) return null;
  const { data, error } = await supabase
    .from("media_assets")
    .select("*")
    .eq("checksum", checksum)
    .eq("status", "active")
    .limit(1)
    .maybeSingle();
  if (error) {
    if (isMissingTableError(error)) return null;
    throw error;
  }
  if (!data) return null;
  const row = data as MediaAsset;
  if (state.assets.length > 0) {
    const hydrated = state.assets.find((asset) => asset.id === row.id);
    if (hydrated) return hydrated;
  }
  const versions = state.versions.filter((version) => version.asset_id === row.id);
  return hydrateAssets([row], versions)[0] ?? row;
}

export type CreateAssetResult = { asset: MediaAsset; duplicate: boolean };

export async function createMediaAsset(
  file: File,
  options: { title?: string; category?: string; altText?: string; caption?: string; kind?: MediaKind } = {},
): Promise<CreateAssetResult> {
  const validation = validateMediaFile(file);
  if (!validation.ok) throw new Error(validation.message);
  const kind = options.kind === "presse" ? "presse" : validation.kind;
  if (!supabase) {
    throw new Error("Le stockage des médias n'est pas configuré sur cet environnement.");
  }
  const checksum = await computeChecksum(file);

  if (mediaTablesAvailable) {
    await requireReadyTables();
    const duplicate = await findActiveAssetByChecksum(checksum);
    if (duplicate) return { asset: duplicate, duplicate: true };

    const { width, height } = await readImageDimensions(file);
    const { storagePath, publicUrl } = await uploadToStorage(file);
    const title = (options.title || file.name.replace(/\.[^.]+$/, "")).trim().slice(0, 255) || "Sans titre";
    const category = (options.category || (kind === "photo" ? "editorial" : kind)).trim().slice(0, 80) || "editorial";

    const { data: record, error: recordError } = await supabase.rpc("create_media_asset_record", {
      p_title: title,
      p_original_name: file.name.slice(0, 255),
      p_kind: kind,
      p_category: category,
      p_alt_text: options.altText?.slice(0, 500) || null,
      p_caption: options.caption?.slice(0, 1000) || null,
      p_checksum: checksum,
      p_storage_path: storagePath,
      p_public_url: publicUrl,
      p_mime_type: file.type || null,
      p_size_bytes: file.size,
      p_width: width,
      p_height: height,
    });
    if (recordError) {
      await supabase.storage.from(MEDIA_BUCKET).remove([storagePath]).catch(() => {});
      throw recordError;
    }
    const created = record as { asset: MediaAsset; version: MediaVersion } | null;
    if (!created?.asset || !created.version) {
      await supabase.storage.from(MEDIA_BUCKET).remove([storagePath]).catch(() => {});
      throw new Error("Le serveur n'a pas confirmé la création du média.");
    }
    const asset = created.asset;
    const version = created.version;

    await refreshLibrary();
    const hydrated = getMediaLibraryState().assets.find((item) => item.id === asset.id) ?? {
      ...asset,
      current_version_id: version.id,
      current: version,
      versions: [version],
      url: publicUrl,
    };
    return { asset: hydrated, duplicate: false };
  }

  // Repli local (tables média absentes)
  const snapshot = getStoredData("media_library", EMPTY_SNAPSHOT);
  const existing = hydrateAssets(snapshot.assets ?? [], snapshot.versions ?? []).find(
    (item) => item.status === "active" && item.checksum === checksum,
  );
  if (existing) return { asset: existing, duplicate: true };
  const { width, height } = await readImageDimensions(file);
  const { storagePath, publicUrl } = await uploadToStorage(file);
  const now = new Date().toISOString();
  const assetId = makeId();
  const version: MediaVersion = {
    id: makeId(),
    asset_id: assetId,
    version_number: 1,
    storage_path: storagePath,
    public_url: publicUrl,
    mime_type: file.type || null,
    size_bytes: file.size,
    width,
    height,
    checksum,
    change_note: "Import initial",
    created_at: now,
  };
  const asset: MediaAsset = {
    id: assetId,
    title: (options.title || file.name.replace(/\.[^.]+$/, "")).trim().slice(0, 255) || "Sans titre",
    original_name: file.name,
    kind,
    category: options.category || "editorial",
    alt_text: options.altText || null,
    caption: options.caption || null,
    focal_point: "center",
    checksum,
    status: "active",
    current_version_id: version.id,
    storage_bucket: MEDIA_BUCKET,
    created_at: now,
    updated_at: now,
    versions: [version],
    current: version,
    url: publicUrl,
  };
  await saveFallback({
    assets: [asset, ...(snapshot.assets ?? [])],
    versions: [version, ...(snapshot.versions ?? [])],
  });
  await loadFallback();
  return { asset, duplicate: false };
}

export async function replaceMediaAssetFile(
  assetId: string,
  file: File,
  options: { changeNote?: string; title?: string } = {},
): Promise<MediaAsset> {
  const validation = validateMediaFile(file);
  if (!validation.ok) throw new Error(validation.message);
  if (!supabase) throw new Error("Le stockage des médias n'est pas configuré sur cet environnement.");
  const checksum = await computeChecksum(file);
  const { width, height } = await readImageDimensions(file);

  await requireReadyTables();
  const asset = getMediaLibraryState().assets.find((item) => item.id === assetId);
  if (!asset) throw new Error("Ce média est introuvable.");
  const duplicate = await findActiveAssetByChecksum(checksum);
  if (duplicate && duplicate.id !== assetId) {
    throw new Error("Ce fichier existe déjà dans la médiathèque.");
  }
  const { storagePath, publicUrl } = await uploadToStorage(file);
  const kind: MediaKind =
    asset.kind === "presse" && validation.kind === "photo" ? "presse" : validation.kind;
  const { data: record, error: recordError } = await supabase.rpc("replace_media_asset_version", {
    p_asset_id: asset.id,
    p_original_name: file.name.slice(0, 255),
    p_title: (options.title || asset.title).slice(0, 255),
    p_kind: kind,
    p_storage_path: storagePath,
    p_public_url: publicUrl,
    p_mime_type: file.type || null,
    p_size_bytes: file.size,
    p_width: width,
    p_height: height,
    p_checksum: checksum,
    p_change_note: (options.changeNote || "Remplacement du fichier").slice(0, 500),
  });
  if (recordError) {
    await supabase.storage.from(MEDIA_BUCKET).remove([storagePath]).catch(() => {});
    throw recordError;
  }
  const recorded = record as { asset: MediaAsset; version: MediaVersion } | null;
  if (!recorded?.asset || !recorded.version) {
    await supabase.storage.from(MEDIA_BUCKET).remove([storagePath]).catch(() => {});
    throw new Error("Le serveur n'a pas confirmé le remplacement du média.");
  }
  await refreshLibrary();
  const updated = getMediaLibraryState().assets.find((item) => item.id === asset.id);
  if (!updated) throw new Error("Le média mis à jour est introuvable.");
  return updated;
}

export async function updateMediaAsset(
  assetId: string,
  patch: {
    title?: string;
    alt_text?: string | null;
    caption?: string | null;
    category?: string;
    focal_point?: MediaFocalPoint;
  },
): Promise<void> {
  if (!supabase) throw new Error("La médiathèque n'est pas configurée.");
  if (!mediaTablesAvailable) {
    const snapshot = getStoredData("media_library", EMPTY_SNAPSHOT);
    const assets = (snapshot.assets ?? []).map((asset) =>
      asset.id === assetId ? { ...asset, ...patch, updated_at: new Date().toISOString() } : asset,
    );
    await saveFallback({ assets });
    await loadFallback();
    return;
  }
  const payload: Record<string, unknown> = {};
  if (patch.title !== undefined) payload.title = patch.title.slice(0, 255);
  if (patch.alt_text !== undefined) payload.alt_text = patch.alt_text ? patch.alt_text.slice(0, 500) : null;
  if (patch.caption !== undefined) payload.caption = patch.caption ? patch.caption.slice(0, 1000) : null;
  if (patch.category !== undefined) payload.category = patch.category.slice(0, 80) || "editorial";
  if (patch.focal_point !== undefined) payload.focal_point = patch.focal_point;
  if (Object.keys(payload).length === 0) return;
  const { error } = await supabase.from("media_assets").update(payload).eq("id", assetId);
  if (error) throw new Error(friendlyError(error, "La mise à jour du média a échoué."));
  await refreshLibrary();
}

export async function restoreMediaAssetVersion(assetId: string, versionId: string): Promise<void> {
  if (!supabase) throw new Error("La médiathèque n'est pas configurée.");
  await requireReadyTables();
  const library = getMediaLibraryState();
  const asset = library.assets.find((item) => item.id === assetId);
  const version = asset?.versions?.find((item) => item.id === versionId);
  if (!asset || !version) throw new Error("Cette version est introuvable.");
  if (asset.current_version_id === versionId) return;

  const { error } = await supabase.rpc("restore_media_asset_version", {
    p_asset_id: assetId,
    p_version_id: versionId,
  });
  if (error) throw new Error(friendlyError(error, "Le rétablissement de la version a échoué."));
  await refreshLibrary();
}

export async function setMediaAssetStatus(assetId: string, status: MediaStatus): Promise<void> {
  if (!supabase) throw new Error("La médiathèque n'est pas configurée.");
  if (!mediaTablesAvailable) {
    const snapshot = getStoredData("media_library", EMPTY_SNAPSHOT);
    const assets = (snapshot.assets ?? []).map((asset) =>
      asset.id === assetId ? { ...asset, status, updated_at: new Date().toISOString() } : asset,
    );
    await saveFallback({ assets });
    await loadFallback();
    return;
  }
  const { error } = await supabase
    .from("media_assets")
    .update({ status, archived_at: status === "archived" ? new Date().toISOString() : null })
    .eq("id", assetId);
  if (error) throw new Error(friendlyError(error, "La modification du statut du média a échoué."));
  await refreshLibrary();
}

export type AssignSlotInput = {
  slotId: string;
  pageKey?: string | null;
  slotLabel?: string | null;
  assetId: string | null;
  versionId?: string | null;
  action?: SlotAction;
  previousUrlFallback?: string | null;
  restoredFromId?: number | null;
};

export type AssignSlotResult = { url: string; asset: MediaAsset | null };

export async function assignMediaSlot(input: AssignSlotInput): Promise<AssignSlotResult> {
  if (!supabase) throw new Error("La médiathèque n'est pas configurée.");
  await requireReadyTables();
  const library = getMediaLibraryState();
  const existing = library.usages.find((usage) => usage.slot_id === input.slotId) ?? null;
  const asset = input.assetId ? library.assets.find((item) => item.id === input.assetId) ?? null : null;
  const version = asset
    ? (input.versionId ? asset.versions?.find((item) => item.id === input.versionId) : null) ?? asset.current
    : null;
  if (input.assetId && (!asset || !version)) {
    throw new Error("Le média sélectionné est introuvable.");
  }
  const url = version?.public_url ?? "";
  if (input.assetId && !url) throw new Error("Ce média n'a pas de fichier disponible.");

  const action: SlotAction = input.action ?? (asset ? (existing ? "replace" : "assign") : "remove");
  const previousUrl = existing?.url ?? input.previousUrlFallback ?? null;

  const { data: transactionResult, error: transactionError } = await supabase.rpc("assign_media_slot", {
    p_slot_id: input.slotId,
    p_page_key: input.pageKey ?? null,
    p_slot_label: input.slotLabel ?? null,
    p_asset_id: asset?.id ?? null,
    p_version_id: version?.id ?? null,
    p_action: action === "assign" && existing ? "replace" : action,
    p_previous_url_fallback: previousUrl,
    p_restored_from_id: input.restoredFromId ?? null,
  });
  if (transactionError) {
    throw new Error(friendlyError(transactionError, "L'enregistrement de l'emplacement a échoué."));
  }
  const resultData = transactionResult as { url?: string; asset_id?: string | null; version_id?: string | null } | null;
  if (!resultData) throw new Error("Le serveur n'a pas confirmé l'affectation du média.");

  await refreshLibrary();
  const refreshedAsset = resultData.asset_id
    ? getMediaLibraryState().assets.find((item) => item.id === resultData.asset_id) ?? asset
    : null;
  return { url: resultData.url || url, asset: refreshedAsset };
}

export async function removeMediaSlot(
  slotId: string,
  meta: { pageKey?: string | null; slotLabel?: string | null; previousUrlFallback?: string | null } = {},
): Promise<void> {
  await assignMediaSlot({
    slotId,
    pageKey: meta.pageKey,
    slotLabel: meta.slotLabel,
    assetId: null,
    action: "remove",
    previousUrlFallback: meta.previousUrlFallback,
  });
}

export async function restoreSlotFromHistory(
  entry: MediaHistoryEntry,
): Promise<{ url: string; entry: MediaHistoryEntry }> {
  const previousAssetId = entry.previous_asset_id;
  const previousVersionId = entry.previous_version_id;
  const previousUrl = entry.previous_url;

  const result = await assignMediaSlot({
    slotId: entry.slot_id,
    pageKey: entry.page_key,
    slotLabel: entry.slot_label,
    assetId: previousAssetId,
    versionId: previousVersionId,
    action: "restore",
    previousUrlFallback: previousUrl,
    restoredFromId: entry.id,
  });
  return { url: result.url || previousUrl || "", entry };
}

export function focalPointToObjectPosition(point: MediaFocalPoint | string | null | undefined): string {
  switch (point) {
    case "top":
      return "50% 0%";
    case "bottom":
      return "50% 100%";
    case "left":
      return "0% 50%";
    case "right":
      return "100% 50%";
    default:
      return "50% 50%";
  }
}

export function findAssetByUrl(assets: MediaAsset[], url: string): MediaAsset | null {
  const safe = normaliseUrl(url);
  if (!safe) return null;
  return (
    assets.find((asset) => {
      if (asset.url === safe) return true;
      return (asset.versions ?? []).some((version) => version.public_url === safe);
    }) ?? null
  );
}

export function getAssetUsages(library: MediaLibraryState, assetId: string): MediaUsage[] {
  return library.usages.filter((usage) => usage.asset_id === assetId);
}

export function isAssetReferenced(library: MediaLibraryState, assetId: string): boolean {
  return (
    library.usages.some((usage) => usage.asset_id === assetId) ||
    library.history.some(
      (entry) => entry.asset_id === assetId || entry.previous_asset_id === assetId,
    ) ||
    library.assets.some(
      (asset) => asset.id !== assetId && (asset.versions ?? []).some((v) => v.asset_id === assetId),
    )
  );
}

/**
 * Suppression physique réservée aux fichiers jamais utilisés ni référencés.
 * Le trigger SQL `media_assets_prevent_delete` refuse toute suppression référencée.
 */
export async function deleteUnusedMediaAsset(assetId: string): Promise<void> {
  const library = getMediaLibraryState();
  const asset = library.assets.find((item) => item.id === assetId);
  if (!asset) throw new Error("Ce média est introuvable.");
  if (isAssetReferenced(library, assetId)) {
    throw new Error("Ce média est utilisé ou référencé dans l'historique : archivez-le au lieu de le supprimer.");
  }
  if (!supabase) throw new Error("La médiathèque n'est pas configurée.");
  if (!mediaTablesAvailable) {
    const snapshot = getStoredData("media_library", EMPTY_SNAPSHOT);
    await saveFallback({
      assets: (snapshot.assets ?? []).filter((item) => item.id !== assetId),
      versions: (snapshot.versions ?? []).filter((item) => item.asset_id !== assetId),
    });
    await loadFallback();
    return;
  }
  await requireReadyTables();
  const { error } = await supabase.rpc("delete_media_asset", { p_asset_id: assetId });
  if (error) throw new Error(friendlyError(error, "La suppression du média a échoué. Archivez-le à la place."));
  const paths = (asset.versions ?? []).map((version) => version.storage_path).filter(Boolean);
  if (paths.length > 0) {
    try {
      await supabase.storage.from(MEDIA_BUCKET).remove(paths);
    } catch {
      // Le fichier orphelin n'empêche pas la suppression métadonnées.
    }
  }
  await refreshLibrary();
  if (getMediaLibraryState().assets.some((item) => item.id === assetId)) {
    throw new Error("Le serveur n'a pas confirmé la suppression du média. Rechargez la médiathèque puis réessayez.");
  }
}
