// Filtre local de cohérence, avant le transfert direct vers Supabase.
// Ce contrôle ne remplace ni les autorisations Storage ni un antivirus.
type Usage = "library" | "pdf" | "covers";
const types = new Map(Object.entries({
  jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", gif: "image/gif",
  webp: "image/webp", mp4: "video/mp4", webm: "video/webm", pdf: "application/pdf",
}));
export async function verifyFileFormat(file: File, usage: Usage): Promise<void> {
  const ext = /\.([a-z0-9]+)$/i.exec(file.name)?.[1]?.toLowerCase() ?? "";
  const mime = types.get(ext);
  if (!mime || (file.type && file.type.toLowerCase() !== mime) ||
      (usage === "pdf" && ext !== "pdf") ||
      (usage === "covers" && !["image/png", "image/jpeg", "image/webp"].includes(mime))) {
    throw new Error("Vérifiez le format et l’extension du fichier.");
  }
  const max = usage === "pdf" ? 50 : usage === "covers" ? 10 : mime.startsWith("video/") ? 200 : 20;
  if (!file.size || file.size > max * 1024 * 1024) throw new Error(`Fichier vide ou trop volumineux (maximum ${max} Mo).`);
  const bytes = new Uint8Array(await file.slice(0, 1024).arrayBuffer());
  const text = String.fromCharCode(...bytes);
  const starts = (...marker: number[]) => marker.every((value, i) => bytes[i] === value);
  let valid = false;
  switch (mime) {
    case "image/jpeg": valid = starts(255,216,255); break;
    case "image/png": valid = starts(137,80,78,71,13,10,26,10); break;
    case "image/gif": valid = /^GIF8[79]a/.test(text); break;
    case "image/webp": valid = text.startsWith("RIFF") && text.slice(8,15) === "WEBPVP8"; break;
    case "application/pdf": valid = /^%PDF-\d\.\d/.test(text) && (await file.slice(-4096).text()).includes("%%EOF"); break;
    case "video/mp4": valid = text.slice(4,8) === "ftyp"; break;
    case "video/webm": valid = starts(26,69,223,163) && text.includes("webm"); break;
  }
  if (!valid) throw new Error("Le contenu du fichier ne correspond pas au format annoncé.");
}
