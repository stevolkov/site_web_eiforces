import { useMemo, useRef, useState } from "react";
import {
  Check,
  FileText,
  FolderOpen,
  Link as LinkIcon,
  Loader2,
  Search,
  Trash2,
  Upload,
  Video,
} from "lucide-react";
import { useMediaStore } from "../../content/store";
import { sanitizeMediaUrl } from "../../security/url";
import { deleteMediaFile, uploadMediaFile } from "../../content/mediaStorage";
import { Alert, Button, ConfirmDialog, EmptyState } from "./ui";

const MAX_FILE_SIZE = 500 * 1024 * 1024;
const MAX_TITLE_LENGTH = 255;

type MediaType = "photo" | "video" | "document";
type MediaItem = {
  id?: string | number;
  title?: string;
  name?: string;
  type?: string;
  size?: string;
  src?: string;
  url?: string;
  storage_path?: string;
  date?: string;
};

const ALLOWED_TYPES: Record<MediaType, { mime: string[]; extension: RegExp }> = {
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

function classifyFile(file: File): MediaType | null {
  if (file.size > MAX_FILE_SIZE || file.size === 0) return null;
  const mime = file.type.toLowerCase();
  for (const [type, rules] of Object.entries(ALLOWED_TYPES)) {
    if (rules.mime.includes(mime) && rules.extension.test(file.name)) {
      return type as MediaType;
    }
  }
  return null;
}

function formatSize(size: number): string {
  const sizeKB = Math.round(size / 1024);
  return sizeKB > 1000 ? `${(sizeKB / 1024).toFixed(1)} MB` : `${sizeKB} KB`;
}

export default function AdminMedia() {
  const { media, saveMedia } = useMediaStore();
  const [dragActive, setDragActive] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"all" | MediaType>("all");
  const [copiedId, setCopiedId] = useState<string | number | null>(null);
  const [pendingDelete, setPendingDelete] = useState<MediaItem | null>(null);
  const [deleting, setDeleting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const items = media as MediaItem[];
  const filtered = useMemo(() => {
    const search = query.trim().toLowerCase();
    return items.filter((item) => {
      const type = item.type === "image" ? "photo" : item.type;
      if (filter !== "all" && type !== filter) return false;
      if (!search) return true;
      return `${item.title || item.name || ""}`.toLowerCase().includes(search);
    });
  }, [filter, items, query]);

  const handleDelete = async () => {
    if (!pendingDelete || deleting) return;
    setDeleting(true);
    setError(null);
    try {
      if (pendingDelete.storage_path) await deleteMediaFile(pendingDelete.storage_path);
      const id = pendingDelete.id || pendingDelete.title;
      const ok = await saveMedia(items.filter((item) => (item.id || item.title) !== id));
      if (!ok) throw new Error("Impossible d'enregistrer la modification de la médiathèque.");
      setPendingDelete(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Suppression du fichier impossible.");
    } finally {
      setDeleting(false);
    }
  };

  const handleCopy = async (id: string | number, url: string) => {
    const safeUrl = sanitizeMediaUrl(url);
    if (!safeUrl) {
      setError("Aucune URL publique disponible pour ce média.");
      return;
    }
    try {
      await navigator.clipboard.writeText(safeUrl);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 2000);
    } catch {
      setError("Copie impossible : le presse-papiers n'est pas accessible.");
    }
  };

  const handleUpload = async (files: FileList | null) => {
    if (!files || files.length === 0 || uploading) return;
    setError(null);
    const accepted: File[] = [];
    const rejected: string[] = [];
    Array.from(files).forEach((file) => {
      if (classifyFile(file)) accepted.push(file);
      else rejected.push(file.name);
    });

    if (rejected.length > 0) {
      setError(
        `Fichiers refusés : ${rejected.join(", ")}. Formats acceptés : JPG, PNG, WEBP, GIF, MP4, WEBM, PDF (500 Mo maximum).`,
      );
    }
    if (accepted.length === 0) return;

    setUploading(true);
    const uploaded: MediaItem[] = [];
    const failures: string[] = [];
    try {
      for (const file of accepted) {
        const type = classifyFile(file);
        if (!type) continue;
        try {
          const { publicUrl, storagePath } = await uploadMediaFile(file);
          uploaded.push({
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            title: file.name.slice(0, MAX_TITLE_LENGTH),
            name: file.name.slice(0, MAX_TITLE_LENGTH),
            type,
            size: formatSize(file.size),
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
        const ok = await saveMedia([...uploaded, ...items]);
        if (!ok) failures.push("Enregistrement des métadonnées");
      }
      if (failures.length > 0) {
        setError(`Échec du téléversement : ${failures.join(" · ")}`);
      }
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleDrop = (event: React.DragEvent) => {
    event.preventDefault();
    event.stopPropagation();
    setDragActive(false);
    void handleUpload(event.dataTransfer.files);
  };

  const filterOptions: { id: "all" | MediaType; label: string }[] = [
    { id: "all", label: "Tous" },
    { id: "photo", label: "Images" },
    { id: "video", label: "Vidéos" },
    { id: "document", label: "Documents" },
  ];

  return (
    <div className="space-y-5">
      {error && (
        <Alert variant="error" onDismiss={() => setError(null)}>
          {error}
        </Alert>
      )}

      <section className="adm-panel overflow-hidden" aria-labelledby="media-upload-title">
        <div
          onDragEnter={(event) => {
            event.preventDefault();
            setDragActive(true);
          }}
          onDragOver={(event) => event.preventDefault()}
          onDragLeave={() => setDragActive(false)}
          onDrop={handleDrop}
          className={`m-4 flex min-h-40 flex-col items-center justify-center rounded-md border border-dashed px-5 py-8 text-center transition-colors sm:m-5 ${
            dragActive ? "border-[#1739aa] bg-[#eef4ff]" : "border-[#cbd1dc] bg-[#fafbfc]"
          } ${uploading ? "cursor-wait opacity-70" : "cursor-pointer"}`}
          onClick={() => {
            if (!uploading) fileInputRef.current?.click();
          }}
          role="button"
          tabIndex={0}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              if (!uploading) fileInputRef.current?.click();
            }
          }}
          aria-label="Téléverser des fichiers"
        >
          {uploading ? (
            <Loader2 className="adm-spin h-6 w-6 text-[#1739aa]" aria-hidden="true" />
          ) : (
            <Upload className="h-6 w-6 text-[#525a74]" aria-hidden="true" />
          )}
          <h2 id="media-upload-title" className="mt-3 text-[14px] font-semibold text-ink-900">
            {uploading ? "Téléversement en cours…" : "Ajouter des fichiers"}
          </h2>
          <p className="mt-1 text-[12.5px] text-ink-500">
            Glissez-déposez ou sélectionnez des fichiers. JPG, PNG, WEBP, GIF, MP4, WEBM ou PDF, 500 Mo maximum.
          </p>
          <input
            ref={fileInputRef}
            type="file"
            multiple
            disabled={uploading}
            accept=".jpg,.jpeg,.png,.webp,.gif,.mp4,.webm,.pdf,image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,application/pdf"
            className="hidden"
            onChange={(event) => void handleUpload(event.target.files)}
          />
        </div>
      </section>

      <section className="adm-panel overflow-hidden" aria-labelledby="media-list-title">
        <div className="flex flex-col gap-3 border-b border-[#e5e8ee] px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div>
            <h2 id="media-list-title" className="text-[15px] font-semibold text-ink-900">
              Fichiers
            </h2>
            <p className="mt-0.5 text-[12px] text-ink-500">
              {items.length} fichier{items.length > 1 ? "s" : ""} disponible{items.length > 1 ? "s" : ""}
            </p>
          </div>
          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Rechercher un fichier…"
              aria-label="Rechercher un fichier"
              className="adm-input pl-9"
            />
          </div>
        </div>

        <div className="flex gap-1 overflow-x-auto border-b border-[#e5e8ee] px-4 py-2 sm:px-5">
          {filterOptions.map((option) => (
            <button
              key={option.id}
              type="button"
              onClick={() => setFilter(option.id)}
              aria-pressed={filter === option.id}
              className={`rounded-md px-3 py-1.5 text-[12.5px] font-medium transition-colors ${
                filter === option.id
                  ? "bg-[#eef4ff] text-[#1739aa]"
                  : "text-ink-600 hover:bg-[#f4f5f8] hover:text-ink-900"
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>

        {items.length === 0 ? (
          <EmptyState
            icon={FolderOpen}
            title="Aucun fichier"
            description="Ajoutez un fichier avec la zone ci-dessus."
          />
        ) : filtered.length === 0 ? (
          <EmptyState
            compact
            icon={Search}
            title="Aucun résultat"
            description="Modifiez la recherche ou le filtre sélectionné."
          />
        ) : (
          <ul className="grid grid-cols-1 gap-px bg-[#e5e8ee] sm:grid-cols-2 xl:grid-cols-3">
            {filtered.map((item, index) => {
              const title = item.title || item.name || "Sans titre";
              const id = item.id || item.title || index;
              const url = item.src || item.url || "";
              const safeUrl = sanitizeMediaUrl(url);
              const type = item.type === "image" ? "photo" : item.type;
              const Icon = type === "video" ? Video : type === "document" ? FileText : FolderOpen;
              return (
                <li key={id} className="bg-white p-4">
                  <div className="flex items-start gap-3">
                    <div className="flex h-14 w-16 shrink-0 items-center justify-center overflow-hidden rounded-md border border-[#e5e8ee] bg-[#f6f7f9]">
                      {type === "photo" && safeUrl ? (
                        <img src={safeUrl} alt="" className="h-full w-full object-cover" loading="lazy" />
                      ) : (
                        <Icon className="h-5 w-5 text-ink-400" aria-hidden="true" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13.5px] font-medium text-ink-900" title={title}>
                        {title}
                      </p>
                      <p className="mt-1 text-[12px] text-ink-500">
                        {type === "photo" ? "Image" : type === "video" ? "Vidéo" : "Document"}
                        {item.size ? ` · ${item.size}` : ""}
                      </p>
                    </div>
                  </div>
                  <div className="mt-3 flex items-center justify-end gap-1 border-t border-[#eef0f4] pt-2">
                    <Button
                      size="sm"
                      variant="ghost"
                      icon={copiedId === id ? <Check /> : <LinkIcon />}
                      onClick={() => void handleCopy(id, url)}
                    >
                      {copiedId === id ? "Lien copié" : "Copier le lien"}
                    </Button>
                    <button
                      type="button"
                      className="adm-icon-btn adm-icon-danger"
                      onClick={() => setPendingDelete(item)}
                      aria-label={`Supprimer ${title}`}
                      title="Supprimer"
                    >
                      <Trash2 />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <ConfirmDialog
        open={pendingDelete !== null}
        title="Supprimer ce fichier ?"
        description={
          pendingDelete
            ? `Le fichier « ${pendingDelete.title || pendingDelete.name || "Sans titre"} » sera supprimé définitivement de la médiathèque.`
            : undefined
        }
        confirmLabel="Supprimer"
        cancelLabel="Annuler"
        loading={deleting}
        onConfirm={() => void handleDelete()}
        onCancel={() => setPendingDelete(null)}
      />
    </div>
  );
}
