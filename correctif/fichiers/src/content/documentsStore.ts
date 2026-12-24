import { verifyFileFormat } from "../security/fileFormat";
import { useEffect, useMemo, useSyncExternalStore } from "react";
import { isSupabaseConfigured, supabase } from "../lib/supabase";
import { sanitizeStorageFileName } from "../lib/validation";
import { sanitizeExternalUrl } from "../security/url";
import { MEDIA_BUCKET } from "./mediaStorage";

export type DocumentCategory =
  | "revue"
  | "scientifique"
  | "rapport"
  | "bulletin"
  | "officiel"
  | "formation"
  | "autre";

export const DOCUMENT_CATEGORIES: { value: DocumentCategory; label: string }[] = [
  { value: "revue", label: "Revue institutionnelle" },
  { value: "scientifique", label: "Publication scientifique" },
  { value: "rapport", label: "Rapport" },
  { value: "bulletin", label: "Bulletin d'information" },
  { value: "officiel", label: "Document officiel" },
  { value: "formation", label: "Fiche de formation" },
  { value: "autre", label: "Autre document public" },
];

export const DOCUMENT_CATEGORY_LABELS: Record<DocumentCategory, string> = {
  revue: "Revue institutionnelle",
  scientifique: "Publication scientifique",
  rapport: "Rapport",
  bulletin: "Bulletin d'information",
  officiel: "Document officiel",
  formation: "Fiche de formation",
  autre: "Autre document public",
};

export type PublishedDocument = {
  id: string;
  title: string;
  description: string;
  category: DocumentCategory;
  published_at: string;
  cover_image_url: string | null;
  cover_storage_path: string | null;
  pdf_url: string;
  pdf_storage_path: string;
  file_size_bytes: number | null;
  is_published: boolean;
  created_at: string;
  updated_at: string;
};

type DocumentsState = {
  loading: boolean;
  ready: boolean;
  error: string | null;
  items: PublishedDocument[];
};

const LOCAL_DOCS_KEY = "eiforces_db_published_documents";
const MAX_PDF_BYTES = 50 * 1024 * 1024; // 50 Mo
const MAX_COVER_BYTES = 10 * 1024 * 1024; // 10 Mo
const ALLOWED_COVER_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

let state: DocumentsState = {
  loading: false,
  ready: false,
  error: null,
  items: [],
};

const listeners = new Set<() => void>();
let loadPromise: Promise<void> | null = null;

function emit(next: DocumentsState) {
  state = next;
  listeners.forEach((listener) => listener());
}

function patch(partial: Partial<DocumentsState>) {
  emit({ ...state, ...partial });
}

export function subscribeDocuments(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getDocumentsState(): DocumentsState {
  return state;
}

function makeId(): string {
  const cryptoObj = globalThis.crypto;
  if (cryptoObj && typeof cryptoObj.randomUUID === "function") return cryptoObj.randomUUID();
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function readLocalDocuments(): PublishedDocument[] {
  if (typeof localStorage === "undefined") return [];
  try {
    const raw = localStorage.getItem(LOCAL_DOCS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as PublishedDocument[]) : [];
  } catch {
    return [];
  }
}

function writeLocalDocuments(items: PublishedDocument[]) {
  if (typeof localStorage === "undefined") return;
  localStorage.setItem(LOCAL_DOCS_KEY, JSON.stringify(items));
}

export function validatePdfFile(file: File): string | null {
  const isPdfMime = file.type === "application/pdf";
  const isPdfExt = file.name.toLowerCase().endsWith(".pdf");
  if (!isPdfMime && !isPdfExt) {
    return "Format invalide : seul le format PDF (.pdf) est accepté.";
  }
  if (file.size <= 0) {
    return "Le fichier PDF sélectionné est vide.";
  }
  if (file.size > MAX_PDF_BYTES) {
    return "Le fichier PDF dépasse la taille maximale autorisée (50 Mo).";
  }
  return null;
}

export function validateCoverImageFile(file: File): string | null {
  if (!ALLOWED_COVER_TYPES.has(file.type)) {
    return "Image de couverture invalide : utilisez JPG, PNG ou WebP.";
  }
  if (file.size <= 0) {
    return "L'image de couverture sélectionnée est vide.";
  }
  if (file.size > MAX_COVER_BYTES) {
    return "L'image de couverture dépasse 10 Mo.";
  }
  return null;
}

export function formatPdfSize(bytes: number | null | undefined): string {
  if (!bytes || bytes <= 0) return "";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} Mo`;
}

async function uploadToStorage(folder: "pdf" | "covers", file: File): Promise<{ publicUrl: string; storagePath: string }> {
  if (!supabase) {
    // Mode local (sans Supabase) : URL objet temporaire pour prévisualisation/tests locaux
    const objectUrl = typeof URL !== "undefined" && typeof URL.createObjectURL === "function"
      ? URL.createObjectURL(file)
      : "";
    return {
      publicUrl: objectUrl,
      storagePath: `local/${folder}/${makeId()}-${sanitizeStorageFileName(file.name)}`,
    };
  }

  const safeName = sanitizeStorageFileName(file.name);
  const path = `documents/${folder}/${new Date().toISOString().slice(0, 10)}/${makeId()}-${safeName}`;
  const { error } = await supabase.storage.from(MEDIA_BUCKET).upload(path, file, {
    cacheControl: "60",
    upsert: false,
    contentType: file.type || (folder === "pdf" ? "application/pdf" : undefined),
  });
  if (error) throw new Error(`Échec de l'importation dans Supabase Storage : ${error.message}`);

  const { data } = supabase.storage.from(MEDIA_BUCKET).getPublicUrl(path);
  return { publicUrl: data.publicUrl, storagePath: path };
}

async function removeFromStorage(storagePath: string | null | undefined) {
  if (!supabase || !storagePath || storagePath.startsWith("local/")) return;
  await supabase.storage.from(MEDIA_BUCKET).remove([storagePath]);
}

export async function loadPublishedDocuments(force = false): Promise<void> {
  if (!isSupabaseConfigured || !supabase) {
    const items = readLocalDocuments();
    patch({ loading: false, ready: true, error: null, items });
    return;
  }
  if (loadPromise && !force) return loadPromise;

  patch({ loading: true, error: null });
  loadPromise = (async () => {
    try {
      const { data, error } = await supabase
        .from("published_documents")
        .select(
          "id,title,description,category,published_at,cover_image_url,cover_storage_path,pdf_url,pdf_storage_path,file_size_bytes,is_published,created_at,updated_at",
        )
        .order("published_at", { ascending: false })
        .order("created_at", { ascending: false });

      if (error) throw new Error(error.message);
      patch({
        loading: false,
        ready: true,
        error: null,
        items: (data ?? []) as PublishedDocument[],
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Impossible de charger les documents.";
      patch({ loading: false, ready: false, error: message });
    } finally {
      loadPromise = null;
    }
  })();
  return loadPromise;
}

export type CreateDocumentInput = {
  title: string;
  description: string;
  category: DocumentCategory;
  published_at: string;
  pdfFile: File;
  coverFile?: File | null;
  coverImageUrl?: string | null;
  is_published: boolean;
};

export async function createPublishedDocument(input: CreateDocumentInput): Promise<PublishedDocument> {
  const title = input.title.trim();
  if (!title) throw new Error("Le titre du document est obligatoire.");

  const pdfError = validatePdfFile(input.pdfFile);
  if (pdfError) throw new Error(pdfError);

  if (input.coverFile) {
    const coverError = validateCoverImageFile(input.coverFile);
    if (coverError) throw new Error(coverError);
  }

  await verifyFileFormat(input.pdfFile, "pdf");
  if (input.coverFile) await verifyFileFormat(input.coverFile, "covers");
  const uploadedPdf = await uploadToStorage("pdf", input.pdfFile);
  let coverUrl = input.coverImageUrl ? sanitizeExternalUrl(input.coverImageUrl, "") || null : null;
  let coverPath: string | null = null;

  if (input.coverFile) {
    const uploadedCover = await uploadToStorage("covers", input.coverFile);
    coverUrl = uploadedCover.publicUrl;
    coverPath = uploadedCover.storagePath;
  }

  const now = new Date().toISOString();
  const payload = {
    title,
    description: input.description.trim(),
    category: input.category,
    published_at: input.published_at || now.slice(0, 10),
    cover_image_url: coverUrl,
    cover_storage_path: coverPath,
    pdf_url: uploadedPdf.publicUrl,
    pdf_storage_path: uploadedPdf.storagePath,
    file_size_bytes: input.pdfFile.size,
    is_published: Boolean(input.is_published),
  };

  if (!supabase) {
    const created: PublishedDocument = {
      id: makeId(),
      ...payload,
      created_at: now,
      updated_at: now,
    };
    const next = [created, ...state.items];
    writeLocalDocuments(next);
    patch({ items: next, ready: true, error: null });
    return created;
  }

  const { data, error } = await supabase
    .from("published_documents")
    .insert(payload)
    .select(
      "id,title,description,category,published_at,cover_image_url,cover_storage_path,pdf_url,pdf_storage_path,file_size_bytes,is_published,created_at,updated_at",
    )
    .single();

  if (error) {
    await removeFromStorage(uploadedPdf.storagePath);
    if (coverPath) await removeFromStorage(coverPath);
    throw new Error(`Enregistrement impossible : ${error.message}`);
  }

  const created = data as PublishedDocument;
  patch({ items: [created, ...state.items], error: null });
  return created;
}

export type UpdateDocumentInput = {
  id: string;
  title: string;
  description: string;
  category: DocumentCategory;
  published_at: string;
  is_published: boolean;
  newPdfFile?: File | null;
  newCoverFile?: File | null;
  coverImageUrl?: string | null;
  removeCover?: boolean;
};

export async function updatePublishedDocument(input: UpdateDocumentInput): Promise<PublishedDocument> {
  if (input.newPdfFile) await verifyFileFormat(input.newPdfFile, "pdf");
  if (input.newCoverFile) await verifyFileFormat(input.newCoverFile, "covers");
  const existing = state.items.find((d) => d.id === input.id);
  if (!existing) throw new Error("Document introuvable.");

  const title = input.title.trim();
  if (!title) throw new Error("Le titre du document est obligatoire.");

  if (input.newPdfFile) {
    const pdfError = validatePdfFile(input.newPdfFile);
    if (pdfError) throw new Error(pdfError);
  }
  if (input.newCoverFile) {
    const coverError = validateCoverImageFile(input.newCoverFile);
    if (coverError) throw new Error(coverError);
  }

  let pdfUrl = existing.pdf_url;
  let pdfPath = existing.pdf_storage_path;
  let fileSize = existing.file_size_bytes;
  let oldPdfPathToDelete: string | null = null;

  if (input.newPdfFile) {
    const uploaded = await uploadToStorage("pdf", input.newPdfFile);
    oldPdfPathToDelete = existing.pdf_storage_path;
    pdfUrl = uploaded.publicUrl;
    pdfPath = uploaded.storagePath;
    fileSize = input.newPdfFile.size;
  }

  let coverUrl = existing.cover_image_url;
  let coverPath = existing.cover_storage_path;
  let oldCoverPathToDelete: string | null = null;

  if (input.removeCover) {
    oldCoverPathToDelete = existing.cover_storage_path;
    coverUrl = null;
    coverPath = null;
  } else if (input.newCoverFile) {
    const uploadedCover = await uploadToStorage("covers", input.newCoverFile);
    oldCoverPathToDelete = existing.cover_storage_path;
    coverUrl = uploadedCover.publicUrl;
    coverPath = uploadedCover.storagePath;
  } else if (input.coverImageUrl !== undefined) {
    coverUrl = input.coverImageUrl ? sanitizeExternalUrl(input.coverImageUrl, "") || null : null;
    if (coverUrl !== existing.cover_image_url) {
      oldCoverPathToDelete = existing.cover_storage_path;
      coverPath = null;
    }
  }

  const updates = {
    title,
    description: input.description.trim(),
    category: input.category,
    published_at: input.published_at || existing.published_at,
    is_published: Boolean(input.is_published),
    pdf_url: pdfUrl,
    pdf_storage_path: pdfPath,
    file_size_bytes: fileSize,
    cover_image_url: coverUrl,
    cover_storage_path: coverPath,
  };

  if (!supabase) {
    const updated: PublishedDocument = {
      ...existing,
      ...updates,
      updated_at: new Date().toISOString(),
    };
    const next = state.items.map((d) => (d.id === input.id ? updated : d));
    writeLocalDocuments(next);
    patch({ items: next, error: null });
    return updated;
  }

  const { data, error } = await supabase
    .from("published_documents")
    .update(updates)
    .eq("id", input.id)
    .select(
      "id,title,description,category,published_at,cover_image_url,cover_storage_path,pdf_url,pdf_storage_path,file_size_bytes,is_published,created_at,updated_at",
    )
    .single();

  if (error) {
    throw new Error(`Mise à jour impossible : ${error.message}`);
  }

  if (oldPdfPathToDelete) await removeFromStorage(oldPdfPathToDelete);
  if (oldCoverPathToDelete) await removeFromStorage(oldCoverPathToDelete);

  const updated = data as PublishedDocument;
  patch({
    items: state.items.map((d) => (d.id === input.id ? updated : d)),
    error: null,
  });
  return updated;
}

export async function toggleDocumentPublished(id: string, isPublished: boolean): Promise<PublishedDocument> {
  const existing = state.items.find((d) => d.id === id);
  if (!existing) throw new Error("Document introuvable.");

  if (!supabase) {
    const updated: PublishedDocument = {
      ...existing,
      is_published: isPublished,
      updated_at: new Date().toISOString(),
    };
    const next = state.items.map((d) => (d.id === id ? updated : d));
    writeLocalDocuments(next);
    patch({ items: next, error: null });
    return updated;
  }

  const { data, error } = await supabase
    .from("published_documents")
    .update({ is_published: isPublished })
    .eq("id", id)
    .select(
      "id,title,description,category,published_at,cover_image_url,cover_storage_path,pdf_url,pdf_storage_path,file_size_bytes,is_published,created_at,updated_at",
    )
    .single();

  if (error) throw new Error(`Changement de statut impossible : ${error.message}`);
  const updated = data as PublishedDocument;
  patch({
    items: state.items.map((d) => (d.id === id ? updated : d)),
    error: null,
  });
  return updated;
}

export async function deletePublishedDocument(id: string): Promise<void> {
  const existing = state.items.find((d) => d.id === id);
  if (!existing) return;

  if (!supabase) {
    const next = state.items.filter((d) => d.id !== id);
    writeLocalDocuments(next);
    patch({ items: next, error: null });
    return;
  }

  const { error } = await supabase.from("published_documents").delete().eq("id", id).select("id").single();
  if (error) throw new Error(`Suppression impossible : ${error.message}`);

  await removeFromStorage(existing.pdf_storage_path);
  if (existing.cover_storage_path) await removeFromStorage(existing.cover_storage_path);

  patch({ items: state.items.filter((d) => d.id !== id), error: null });
}

export function usePublishedDocuments(options?: { publicOnly?: boolean }) {
  const publicOnly = options?.publicOnly ?? true;
  const snapshot = useSyncExternalStore(subscribeDocuments, getDocumentsState, getDocumentsState);

  useEffect(() => {
    if (!snapshot.ready && !snapshot.loading) {
      void loadPublishedDocuments();
    }
  }, [snapshot.ready, snapshot.loading]);

  const documents = useMemo(
    () => (publicOnly ? snapshot.items.filter((doc) => doc.is_published) : snapshot.items),
    [snapshot.items, publicOnly],
  );

  return {
    documents,
    loading: snapshot.loading,
    ready: snapshot.ready,
    error: snapshot.error,
  };
}
