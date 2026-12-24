import { verifyFileFormat } from "../security/fileFormat";
import { supabase } from "../lib/supabase";
import { sanitizeStorageFileName } from "../lib/validation";

export const MEDIA_BUCKET = "media";

export type UploadedMedia = {
  publicUrl: string;
  storagePath: string;
};

function makeId(): string {
  const cryptoObj = globalThis.crypto;
  if (cryptoObj && typeof cryptoObj.randomUUID === "function") return cryptoObj.randomUUID();
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export async function uploadMediaFile(file: File): Promise<UploadedMedia> {
  if (!supabase) throw new Error("Supabase n'est pas configuré : téléversement impossible.");

  await verifyFileFormat(file, "library");
  const safeName = sanitizeStorageFileName(file.name);
  const path = `${new Date().toISOString().slice(0, 10)}/${makeId()}-${safeName}`;

  const { error } = await supabase.storage.from(MEDIA_BUCKET).upload(path, file, {
    cacheControl: "60",
    upsert: false,
    contentType: file.type || undefined,
  });
  if (error) throw new Error(error.message);

  const { data } = supabase.storage.from(MEDIA_BUCKET).getPublicUrl(path);
  return { publicUrl: data.publicUrl, storagePath: path };
}

export async function deleteMediaFile(storagePath: string): Promise<void> {
  if (!supabase || !storagePath) return;
  const { error } = await supabase.storage.from(MEDIA_BUCKET).remove([storagePath]);
  if (error) throw new Error(error.message);
}
