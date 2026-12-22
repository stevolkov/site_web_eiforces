import { useState, useRef } from "react";
import { Upload, Trash2, Link as LinkIcon, Video, Folder, CheckCircle, Loader2 } from "lucide-react";
import { useMediaStore } from "../../content/store";
import { sanitizeMediaUrl } from "../../security/url";
import { deleteMediaFile, uploadMediaFile } from "../../content/mediaStorage";

const MAX_FILE_SIZE = 500 * 1024 * 1024; // 500 Mo, à aligner avec la limite du bucket Supabase
const MAX_TITLE_LENGTH = 255;

const ALLOWED_TYPES: Record<string, { mime: string[]; extension: RegExp }> = {
  photo: {
    mime: ["image/jpeg", "image/png", "image/webp", "image/gif"],
    extension: /\.(jpe?g|png|webp|gif)$/i,
  },
  video: {
    mime: ["video/mp4", "video/webm"],
    extension: /\.(mp4|webm)$/i,
  },
  document: {
    mime: ["application/pdf"],
    extension: /\.pdf$/i,
  },
};

function classifyFile(file: File): "photo" | "video" | "document" | null {
  if (file.size > MAX_FILE_SIZE || file.size === 0) return null;
  const mime = (file.type || "").toLowerCase();
  for (const [type, rules] of Object.entries(ALLOWED_TYPES)) {
    if (rules.mime.includes(mime) && rules.extension.test(file.name)) {
      return type as "photo" | "video" | "document";
    }
  }
  return null;
}

export default function AdminMedia() {
  const { media, saveMedia } = useMediaStore();
  const [dragActive, setDragActive] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [copiedId, setCopiedId] = useState<string | number | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleDelete = async (id: string | number, storagePath?: string) => {
    if (!confirm("Supprimer ce fichier définitivement ?")) return;
    setError(null);
    try {
      if (storagePath) await deleteMediaFile(storagePath);
      const ok = await saveMedia(media.filter((m: any) => (m.id || m.title) !== id));
      if (!ok) setError("Impossible de mettre à jour la médiathèque dans Supabase.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Suppression du fichier impossible.");
    }
  };

  const handleCopy = async (id: string | number, url: string) => {
    const safeUrl = sanitizeMediaUrl(url);
    if (!safeUrl) {
      setError("Aucune URL publique disponible pour ce média.");
      return;
    }
    try {
      await navigator.clipboard?.writeText(safeUrl);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      setError("Copie impossible : le presse-papiers n'est pas accessible.");
    }
  };

  const handleUpload = async (files: FileList | null) => {
    if (!files || files.length === 0 || uploading) return;
    setError(null);
    const fileArray = Array.from(files);
    const accepted: File[] = [];
    const rejected: string[] = [];

    fileArray.forEach((file) => {
      if (!classifyFile(file)) {
        rejected.push(file.name);
        return;
      }
      accepted.push(file);
    });

    if (rejected.length > 0) {
      setError(
        "Fichiers refusés (format autorisé : JPG, PNG, WEBP, GIF, MP4, WEBM, PDF — taille max 500 Mo) : " +
          rejected.join(", "),
      );
    }
    if (accepted.length === 0) return;

    setUploading(true);
    const uploaded: any[] = [];
    const failures: string[] = [];
    try {
      for (const file of accepted) {
        const type = classifyFile(file)!;
        const sizeKB = Math.round(file.size / 1024);
        const sizeStr = sizeKB > 1000 ? `${(sizeKB / 1024).toFixed(1)} MB` : `${sizeKB} KB`;
        try {
          const { publicUrl, storagePath } = await uploadMediaFile(file);
          uploaded.push({
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            title: file.name.slice(0, MAX_TITLE_LENGTH),
            name: file.name.slice(0, MAX_TITLE_LENGTH),
            type,
            size: sizeStr,
            src: publicUrl,
            url: publicUrl,
            storage_path: storagePath,
            date: new Date().toLocaleDateString("fr-FR", { month: "long", year: "numeric" }),
          });
        } catch (err) {
          failures.push(`${file.name} (${err instanceof Error ? err.message : "échec"})`);
        }
      }

      if (uploaded.length > 0) {
        const ok = await saveMedia([...uploaded, ...media]);
        if (!ok) failures.push("Enregistrement des métadonnées dans Supabase");
      }
      if (failures.length > 0) {
        setError("Échec du téléversement : " + failures.join(" · "));
      }
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const onDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      void handleUpload(e.dataTransfer.files);
    }
  };

  return (
    <div className="space-y-6">
      {error && (
        <div role="alert" className="rounded-md bg-red-50 border border-red-200 text-red-700 text-sm px-4 py-3">
          {error}
        </div>
      )}

      {/* Upload Zone */}
      <div
        onDragEnter={onDrag}
        onDragLeave={onDrag}
        onDragOver={onDrag}
        onDrop={onDrop}
        onClick={() => { if (!uploading) fileInputRef.current?.click(); }}
        className={`rounded-lg shadow-sm border-2 border-dashed p-10 text-center transition cursor-pointer ${
          dragActive ? "border-blue-500 bg-blue-50" : "border-gray-300 bg-white hover:bg-gray-50"
        } ${uploading ? "opacity-70 cursor-wait" : ""}`}
      >
        <div className={`w-14 h-14 mx-auto mb-4 rounded-full flex items-center justify-center ${dragActive ? "bg-blue-100 text-blue-600" : "bg-gray-100 text-gray-500"}`}>
          {uploading ? <Loader2 className="w-6 h-6 animate-spin" /> : <Upload className="w-6 h-6" />}
        </div>
        <h3 className="font-bold text-gray-900 mb-1 text-lg">
          {uploading ? "Téléversement vers Supabase Storage…" : "Cliquez ou glissez vos fichiers ici"}
        </h3>
        <p className="text-sm text-gray-500">Formats supportés : JPG, PNG, WEBP, GIF, MP4, WEBM, PDF (Max: 500Mo)</p>
        <input
          type="file"
          multiple
          disabled={uploading}
          accept=".jpg,.jpeg,.png,.webp,.gif,.mp4,.webm,.pdf,image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,application/pdf"
          className="hidden"
          ref={fileInputRef}
          onChange={(e) => { void handleUpload(e.target.files); }}
        />
      </div>

      {/* Media Grid */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-5">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
          <h2 className="font-bold text-gray-800">Fichiers récents</h2>
          <div className="flex gap-2">
            <span className="px-3 py-1.5 rounded bg-blue-50 text-xs font-bold text-blue-700 cursor-pointer border border-blue-200">Tout</span>
            <span className="px-3 py-1.5 rounded border border-gray-200 text-xs font-semibold text-gray-600 cursor-pointer hover:bg-gray-50">Images</span>
            <span className="px-3 py-1.5 rounded border border-gray-200 text-xs font-semibold text-gray-600 cursor-pointer hover:bg-gray-50">Vidéos</span>
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-4">
          {media.map((item: any) => {
             // Compatibilité ancien format vs nouveau format
             const mTitle = item.title || item.name;
             const mUrl = item.src || item.url;
             const safeUrl = sanitizeMediaUrl(mUrl);
             const mType = item.type;
             const mId = item.id || item.title;

             return (
            <div key={mId} className="group relative rounded-lg border border-gray-200 bg-white overflow-hidden shadow-sm hover:shadow-md transition">
              <div className="aspect-square bg-gray-50 flex items-center justify-center relative">
                {mType === "photo" || mType === "image" ? (
                  safeUrl ? (
                    <img src={safeUrl} alt={mTitle} className="w-full h-full object-cover" />
                  ) : (
                    <Folder className="w-10 h-10 text-gray-400" />
                  )
                ) : mType === "video" ? (
                  <Video className="w-10 h-10 text-gray-400" />
                ) : (
                  <Folder className="w-10 h-10 text-gray-400" />
                )}

                {/* Actions overlay */}
                <div className="absolute inset-0 bg-gray-900/70 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-3">
                  <button
                    onClick={() => { void handleCopy(mId, mUrl); }}
                    className="p-2.5 rounded-full bg-white text-gray-700 hover:text-blue-600 hover:scale-110 transition scale-90"
                    title="Copier le lien public"
                  >
                    {copiedId === mId ? <CheckCircle className="w-4 h-4 text-green-500" /> : <LinkIcon className="w-4 h-4" />}
                  </button>
                  <button
                    onClick={() => { void handleDelete(mId, item.storage_path); }}
                    className="p-2.5 rounded-full bg-red-500 text-white hover:bg-red-600 hover:scale-110 transition scale-90"
                    title="Supprimer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <div className="p-3">
                <p className="text-xs font-medium text-gray-900 truncate" title={mTitle}>{mTitle}</p>
                <div className="flex items-center justify-between mt-1.5 text-[10px] text-gray-500 font-medium">
                  <span className="uppercase px-1.5 py-0.5 bg-gray-100 rounded text-gray-600">{mType}</span>
                  <span>{item.size || "Média web"}</span>
                </div>
              </div>
            </div>
          )})}
          {media.length === 0 && (
             <div className="col-span-full py-12 text-center text-gray-500 text-sm">
                Aucun fichier média trouvé. Uploadez-en un ci-dessus !
             </div>
          )}
        </div>
      </div>
    </div>
  );
}
