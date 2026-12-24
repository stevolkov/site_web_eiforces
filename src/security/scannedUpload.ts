import type { SupabaseClient } from "@supabase/supabase-js";

export async function scannedUpload(client: SupabaseClient, file: File, purpose: "library" | "pdf" | "covers") {
  const { data } = await client.auth.getSession();
  if (!data.session) throw new Error("Session expirée. Reconnectez-vous.");
  const ext = file.name.split(".").pop()?.toLowerCase() || "";
  const response = await fetch("/api/eiforces/media?" + new URLSearchParams({ purpose, ext }), {
    method: "POST", redirect: "error", body: file,
    headers: { Authorization: "Bearer " + data.session.access_token, "Content-Type": file.type || (ext === "pdf" ? "application/pdf" : "application/octet-stream") },
  });
  const messages: Record<number, string> = {
    403: "Session expirée ou droits insuffisants.", 413: "Fichier trop volumineux.",
    415: "Le format, l’extension ou le contenu du fichier ne correspond pas.",
    422: "Fichier refusé par l’antivirus.", 429: "Plusieurs envois en cours. Patientez et réessayez.",
    502: "Stockage indisponible. Réessayez ultérieurement.",
  };
  if (response.status !== 201) throw new Error(messages[response.status] || "Service de contrôle indisponible. Importation interrompue.");
  const result = await response.json();
  if (!result?.publicUrl || !result.storagePath) throw new Error("Importation non confirmée.");
  return { storagePath: String(result.storagePath), publicUrl: String(result.publicUrl) };
}
