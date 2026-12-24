import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type RefObject,
} from "react";
import {
  Archive,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  FolderOpen,
  History,
  ImageOff,
  Images,
  LayoutGrid,
  List,
  RotateCcw,
  Save,
  Search,
  Trash2,
  Upload,
  Video,
} from "lucide-react";
import {
  createMediaAsset,
  deleteUnusedMediaAsset,
  formatMediaSize,
  getAssetUsages,
  isAssetReferenced,
  loadMediaLibrary,
  replaceMediaAssetFile,
  restoreMediaAssetVersion,
  setMediaAssetStatus,
  setMediaPublicGallery,
  updateMediaAsset,
  useMediaLibraryState,
  validateMediaFile,
  type MediaAsset,
  type MediaFocalPoint,
  type MediaHistoryEntry,
  type MediaKind,
  type MediaLibraryState,
  type MediaVersion,
} from "../../content/mediaLibrary";
import {
  Alert,
  Badge,
  Button,
  ConfirmDialog,
  EmptyState,
  Modal,
  SelectField,
  TextField,
  TextAreaField,
  UnderlineTabs,
  type UnderlineTab,
} from "./ui";

type MediaTab = "all" | "public" | "used" | "unused" | "archives";
type ViewMode = "grid" | "list";

const PAGE_LABELS: Record<string, string> = {
  accueil: "Accueil",
  organisation: "Organisation",
  genese: "Genèse et évolution",
  missions: "Missions et objectifs",
  organigramme: "Organigramme",
  infrastructures: "Infrastructures",
  formations: "Formations",
  recherche: "Recherche & CRD",
  publications: "Publications",
  cooperation: "Coopération",
  actualites: "Actualités",
  concours: "Concours",
  mediatheque: "Médiathèque",
  contact: "Contact",
  forum: "Forum",
  "mentions-legales": "Mentions légales",
  confidentialite: "Politique de confidentialité",
  "page-404": "Page introuvable",
  site: "Site & navigation",
  documents: "Documents",
  pages: "Pages annexes",
};

const KIND_LABELS: Record<MediaKind, string> = {
  photo: "Image",
  video: "Vidéo",
  document: "Document",
  presse: "Coupure de presse",
};

const FOCAL_OPTIONS: { value: MediaFocalPoint; label: string }[] = [
  { value: "center", label: "Centré (par défaut)" },
  { value: "top", label: "Haut de l'image" },
  { value: "bottom", label: "Bas de l'image" },
  { value: "left", label: "Côté gauche" },
  { value: "right", label: "Côté droit" },
];

const ACTION_LABELS: Record<string, string> = {
  assign: "Ajout",
  replace: "Remplacement",
  remove: "Retrait",
  restore: "Rétablissement",
  import: "Import",
};

const PAGE_SIZE = 12;

function formatDate(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("fr-FR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function pageLabel(pageKey: string | null | undefined): string {
  if (!pageKey) return "Page du site";
  return PAGE_LABELS[pageKey] || pageKey;
}

function assetDimensions(asset: MediaAsset): string {
  const width = asset.current?.width;
  const height = asset.current?.height;
  if (!width || !height) return "";
  return `${width} × ${height} px`;
}

function assetMeta(asset: MediaAsset): string {
  return [
    KIND_LABELS[asset.kind] || "Fichier",
    assetDimensions(asset),
    formatMediaSize(asset.current?.size_bytes),
  ]
    .filter(Boolean)
    .join(" · ");
}

function isUsed(library: MediaLibraryState, assetId: string): boolean {
  return library.usages.some((usage) => usage.asset_id === assetId);
}

function PageThumb({ asset, className = "h-full w-full object-cover" }: { asset: MediaAsset; className?: string }) {
  const [failed, setFailed] = useState(false);
  const url = asset.url || "";
  useEffect(() => {
    setFailed(false);
  }, [url]);

  if ((asset.kind === "photo" || asset.kind === "presse") && url && !failed) {
    return (
      <img
        src={url}
        alt={asset.alt_text || asset.title}
        loading="lazy"
        className={className}
        onError={() => setFailed(true)}
      />
    );
  }
  if (asset.kind === "video") {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 text-ink-400">
        <Video className="h-8 w-8" aria-hidden="true" />
        <span className="text-[12px]">Vidéo</span>
      </div>
    );
  }
  if (asset.kind === "document") {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 text-ink-400">
        <FileText className="h-8 w-8" aria-hidden="true" />
        <span className="text-[12px]">PDF</span>
      </div>
    );
  }
  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 text-ink-400">
      <ImageOff className="h-8 w-8" aria-hidden="true" />
      <span className="text-[12px]">Aperçu indisponible</span>
    </div>
  );
}

/* ─── Zone d'import multiple ──────────────────────────────────────────────── */

function ImportZone({
  importing,
  dragActive,
  onDragEnter,
  onDragLeave,
  onDragOver,
  onDrop,
  onBrowse,
  inputRef,
  onFilesSelected,
  showInPublicGallery,
  onShowInPublicGalleryChange,
}: {
  importing: { active: boolean; total: number; done: number; current: string };
  dragActive: boolean;
  onDragEnter: (event: DragEvent<HTMLDivElement>) => void;
  onDragLeave: () => void;
  onDragOver: (event: DragEvent<HTMLDivElement>) => void;
  onDrop: (event: DragEvent<HTMLDivElement>) => void;
  onBrowse: () => void;
  inputRef: RefObject<HTMLInputElement | null>;
  onFilesSelected: (files: FileList | null) => void;
  showInPublicGallery: boolean;
  onShowInPublicGalleryChange: (value: boolean) => void;
}) {
  const helpId = useId();
  const percent = importing.total > 0 ? Math.round((importing.done / importing.total) * 100) : 0;

  return (
    <section className="adm-panel overflow-hidden" aria-labelledby="media-upload-title">
      <div
        onDragEnter={onDragEnter}
        onDragLeave={onDragLeave}
        onDragOver={onDragOver}
        onDrop={onDrop}
        className={`flex flex-col items-center justify-center px-5 py-7 text-center transition-colors sm:py-8 ${
          dragActive ? "bg-[#eef4ff]" : "bg-white"
        }`}
      >
        <div
          className={`flex h-11 w-11 items-center justify-center rounded-full border transition-colors ${
            dragActive
              ? "border-[#b9cdfb] bg-white text-[#1739aa]"
              : "border-[#e5e8ee] bg-[#f6f7f9] text-[#525a74]"
          }`}
        >
          <Upload className="h-5 w-5" aria-hidden="true" />
        </div>
        <h2 id="media-upload-title" className="mt-3 text-[16px] font-semibold text-ink-900">
          {importing.active ? "Import en cours…" : "Ajouter des fichiers"}
        </h2>
        <p id={helpId} className="mt-1 max-w-lg text-[13px] leading-relaxed text-ink-500">
          Glissez-déposez plusieurs fichiers ici ou parcourez votre ordinateur. Formats acceptés : JPG, PNG, WEBP, GIF,
          MP4, WEBM et PDF (20 Mo pour une image ou un document, 200 Mo pour une vidéo).
        </p>

        {importing.active && (
          <div className="mt-4 w-full max-w-md" role="status" aria-live="polite">
            <div className="flex items-center justify-between gap-3 text-[12.5px] text-ink-600">
              <span className="truncate">
                {importing.done} / {importing.total} — {importing.current}
              </span>
              <span className="shrink-0 font-medium">{percent} %</span>
            </div>
            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#eceef2]">
              <div className="h-full rounded-full bg-[#1739aa] transition-all" style={{ width: `${percent}%` }} />
            </div>
          </div>
        )}

        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          <Button
            variant="primary"
            size="sm"
            icon={<Upload />}
            loading={importing.active}
            onClick={onBrowse}
            aria-describedby={helpId}
          >
            {importing.active ? "Import en cours…" : "Choisir des fichiers"}
          </Button>
          <span className="text-[12px] text-ink-400">ou glisser-déposer</span>
        </div>
        <label className="mt-3 inline-flex max-w-lg cursor-pointer items-start gap-2 rounded-md border border-[#e5e8ee] bg-[#fafbfc] px-3 py-2 text-left text-[12.5px] text-ink-600">
          <input
            type="checkbox"
            className="mt-0.5 h-4 w-4 shrink-0 accent-[#1739aa]"
            checked={showInPublicGallery}
            disabled={importing.active}
            onChange={(event) => onShowInPublicGalleryChange(event.target.checked)}
          />
          <span>
            <span className="font-medium text-ink-800">Afficher les fichiers importés dans la médiathèque publique</span>
            <span className="mt-0.5 block text-[12px] text-ink-500">
              Désactivé par défaut. Les doublons déjà présents ne sont pas modifiés.
            </span>
          </span>
        </label>
        <input
          ref={inputRef}
          type="file"
          multiple
          disabled={importing.active}
          accept=".jpg,.jpeg,.png,.webp,.gif,.mp4,.webm,.pdf,image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,application/pdf"
          className="sr-only"
          aria-hidden="true"
          tabIndex={-1}
          onChange={(event) => onFilesSelected(event.target.files)}
        />
      </div>
    </section>
  );
}

/* ─── Fiche détaillée d'un média ──────────────────────────────────────────── */

function AssetDetailModal({
  asset,
  library,
  onClose,
  onNotice,
  onError,
}: {
  asset: MediaAsset | null;
  library: MediaLibraryState;
  onClose: () => void;
  onNotice: (message: string) => void;
  onError: (message: string) => void;
}) {
  const [title, setTitle] = useState("");
  const [alt, setAlt] = useState("");
  const [caption, setCaption] = useState("");
  const [category, setCategory] = useState("");
  const [focal, setFocal] = useState<MediaFocalPoint>("center");
  const [saving, setSaving] = useState(false);
  const [replaceBusy, setReplaceBusy] = useState(false);
  const [confirmArchive, setConfirmArchive] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [restoreTarget, setRestoreTarget] = useState<MediaVersion | null>(null);
  const [restoreBusy, setRestoreBusy] = useState(false);
  const [galleryBusy, setGalleryBusy] = useState(false);
  const replaceInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!asset) return;
    setTitle(asset.title);
    setAlt(asset.alt_text || "");
    setCaption(asset.caption || "");
    setCategory(asset.category || "editorial");
    setFocal(asset.focal_point || "center");
  }, [asset?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!asset) return null;

  const usages = getAssetUsages(library, asset.id);
  const referenced = isAssetReferenced(library, asset.id);
  const historyEntries = library.history
    .filter((entry) => entry.asset_id === asset.id || entry.previous_asset_id === asset.id)
    .slice(0, 12);
  const versions = [...(asset.versions ?? [])].sort((a, b) => b.version_number - a.version_number);
  const metaDirty =
    title.trim() !== asset.title ||
    (alt.trim() || "") !== (asset.alt_text || "") ||
    (caption.trim() || "") !== (asset.caption || "") ||
    category !== asset.category ||
    focal !== asset.focal_point;

  const saveMetadata = async () => {
    if (!metaDirty || saving) return;
    if (!title.trim()) {
      onError("Le titre du média est obligatoire.");
      return;
    }
    setSaving(true);
    try {
      await updateMediaAsset(asset.id, {
        title: title.trim(),
        alt_text: alt.trim() || null,
        caption: caption.trim() || null,
        category: category.trim() || "editorial",
        focal_point: focal,
      });
      onNotice("Informations du média enregistrées.");
    } catch (err) {
      onError(err instanceof Error ? err.message : "L'enregistrement des informations a échoué.");
    } finally {
      setSaving(false);
    }
  };

  const handleReplace = async (file: File | undefined) => {
    if (!file || replaceBusy) return;
    const validation = validateMediaFile(file);
    if (!validation.ok) {
      onError(validation.message);
      if (replaceInputRef.current) replaceInputRef.current.value = "";
      return;
    }
    setReplaceBusy(true);
    try {
      await replaceMediaAssetFile(asset.id, file, { changeNote: "Remplacement depuis la fiche média" });
      onNotice("Nouvelle version enregistrée. Les contenus et emplacements qui utilisent ce média affichent désormais la nouvelle version.");
    } catch (err) {
      onError(err instanceof Error ? err.message : "Le remplacement du fichier a échoué.");
    } finally {
      setReplaceBusy(false);
      if (replaceInputRef.current) replaceInputRef.current.value = "";
    }
  };

  const handleArchive = async () => {
    setConfirmArchive(false);
    try {
      await setMediaAssetStatus(asset.id, asset.status === "active" ? "archived" : "active");
      onNotice(asset.status === "active" ? "Média archivé. Il reste consultable dans les archives." : "Média restauré dans la bibliothèque active.");
    } catch (err) {
      onError(err instanceof Error ? err.message : "La modification du statut a échoué.");
    }
  };

  const handleDelete = async () => {
    if (deleteBusy) return;
    setDeleteBusy(true);
    try {
      await deleteUnusedMediaAsset(asset.id);
      setConfirmDelete(false);
      onNotice("Média supprimé définitivement.");
      onClose();
    } catch (err) {
      setConfirmDelete(false);
      onError(err instanceof Error ? err.message : "La suppression a échoué.");
    } finally {
      setDeleteBusy(false);
    }
  };

  const handleRestoreVersion = async () => {
    if (!restoreTarget || restoreBusy) return;
    setRestoreBusy(true);
    try {
      await restoreMediaAssetVersion(asset.id, restoreTarget.id);
      setRestoreTarget(null);
      onNotice(`Version ${restoreTarget.version_number} rétablie. Les contenus et emplacements utilisant ce média ont été mis à jour.`);
    } catch (err) {
      setRestoreTarget(null);
      onError(err instanceof Error ? err.message : "Le rétablissement de la version a échoué.");
    } finally {
      setRestoreBusy(false);
    }
  };

  const handleGalleryToggle = async () => {
    if (galleryBusy || asset.status !== "active") return;
    const next = !asset.show_in_public_gallery;
    setGalleryBusy(true);
    try {
      await setMediaPublicGallery([asset.id], next);
      onNotice(
        next
          ? "Média affiché dans la médiathèque publique."
          : "Média retiré de la médiathèque publique. Ses autres utilisations ne sont pas modifiées.",
      );
    } catch (err) {
      onError(
        err instanceof Error
          ? err.message
          : "La modification de l'affichage dans la médiathèque publique a échoué.",
      );
    } finally {
      setGalleryBusy(false);
    }
  };

  return (
    <>
      <Modal
        open={Boolean(asset)}
        onClose={onClose}
        title={asset.title}
        description={assetMeta(asset)}
        size="xl"
        footer={
          <>
            {asset.status === "active" && (
              <Button
                variant={asset.show_in_public_gallery ? "secondary" : "primary"}
                icon={asset.show_in_public_gallery ? <EyeOff /> : <Eye />}
                loading={galleryBusy}
                onClick={() => void handleGalleryToggle()}
              >
                {asset.show_in_public_gallery
                  ? "Retirer de la médiathèque publique"
                  : "Afficher dans la médiathèque publique"}
              </Button>
            )}
            {!referenced && usages.length === 0 && (
              <Button variant="danger" icon={<Trash2 />} onClick={() => setConfirmDelete(true)}>
                Supprimer définitivement
              </Button>
            )}
            <Button
              variant={asset.status === "active" ? "secondary" : "primary"}
              icon={asset.status === "active" ? <Archive /> : <RotateCcw />}
              onClick={() => setConfirmArchive(true)}
            >
              {asset.status === "active" ? "Archiver ce média" : "Restaurer dans la bibliothèque"}
            </Button>
            <Button variant="secondary" onClick={onClose}>
              Fermer
            </Button>
          </>
        }
      >
        <div className="grid gap-5 lg:grid-cols-[minmax(0,340px)_minmax(0,1fr)]">
          <div className="space-y-4">
            <div className="aspect-[4/3] overflow-hidden rounded-lg border border-[#e5e8ee] bg-[#f6f7f9]">
              {asset.kind === "video" && asset.url ? (
                <video src={asset.url} controls className="h-full w-full object-contain" />
              ) : (
                <PageThumb asset={asset} className="h-full w-full object-contain" />
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {asset.status === "archived" ? (
                <Badge tone="amber">Archivé</Badge>
              ) : usages.length > 0 ? (
                <Badge tone="green">Utilisé</Badge>
              ) : (
                <Badge tone="neutral">Non utilisé</Badge>
              )}
              {asset.status === "active" && asset.show_in_public_gallery && (
                <Badge tone="blue">Médiathèque publique</Badge>
              )}
              {asset.status === "archived" && asset.show_in_public_gallery && (
                <Badge tone="neutral">Archivé — non affiché</Badge>
              )}
              <Badge tone="blue">{KIND_LABELS[asset.kind] || "Fichier"}</Badge>
              {asset.url && (asset.kind === "photo" || asset.kind === "presse" || asset.kind === "document") && (
                <a
                  href={asset.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="adm-btn adm-btn-ghost adm-btn-sm"
                >
                  <ExternalLink aria-hidden="true" />
                  <span>Ouvrir le fichier</span>
                </a>
              )}
            </div>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2 rounded-md border border-[#eef0f4] bg-[#fafbfc] px-3 py-3 text-[12.5px]">
              <div>
                <dt className="text-ink-500">Dimensions</dt>
                <dd className="font-medium text-ink-800">{assetDimensions(asset) || "—"}</dd>
              </div>
              <div>
                <dt className="text-ink-500">Poids</dt>
                <dd className="font-medium text-ink-800">{formatMediaSize(asset.current?.size_bytes) || "—"}</dd>
              </div>
              <div>
                <dt className="text-ink-500">Ajouté le</dt>
                <dd className="font-medium text-ink-800">{formatDate(asset.created_at)}</dd>
              </div>
              <div>
                <dt className="text-ink-500">Mis à jour le</dt>
                <dd className="font-medium text-ink-800">{formatDate(asset.updated_at)}</dd>
              </div>
            </dl>

            <div>
              <h3 className="text-[13px] font-semibold text-ink-800">Remplacer le fichier</h3>
              <p className="mt-0.5 text-[12.5px] leading-relaxed text-ink-500">
                Une nouvelle version est créée et l'ancienne reste consultable dans l'historique. Sa nouvelle adresse
                est propagée automatiquement dans les contenus et les emplacements qui utilisent ce média.
              </p>
              <Button
                size="sm"
                variant="secondary"
                icon={<Upload />}
                className="mt-2"
                loading={replaceBusy}
                onClick={() => replaceInputRef.current?.click()}
              >
                {replaceBusy ? "Enregistrement…" : "Choisir un nouveau fichier"}
              </Button>
              <input
                ref={replaceInputRef}
                type="file"
                accept={
                  asset.kind === "video"
                    ? ".mp4,.webm,video/mp4,video/webm"
                    : asset.kind === "document"
                      ? ".pdf,application/pdf"
                      : ".jpg,.jpeg,.png,.webp,.gif,image/jpeg,image/png,image/webp,image/gif"
                }
                className="sr-only"
                tabIndex={-1}
                aria-hidden="true"
                onChange={(event) => void handleReplace(event.target.files?.[0])}
              />
            </div>
          </div>

          <div className="space-y-5">
            <section aria-labelledby="asset-info-title">
              <h3 id="asset-info-title" className="text-[14px] font-semibold text-ink-900">
                Informations éditoriales
              </h3>
              <div className="mt-2 space-y-3">
                <TextField label="Titre du média" value={title} maxLength={255} onChange={(event) => setTitle(event.target.value)} />
                <TextField
                  label="Texte alternatif (accessibilité)"
                  value={alt}
                  maxLength={500}
                  onChange={(event) => setAlt(event.target.value)}
                />
                <TextAreaField
                  label="Légende (facultatif)"
                  rows={2}
                  value={caption}
                  maxLength={1000}
                  onChange={(event) => setCaption(event.target.value)}
                />
                <div className="grid gap-3 sm:grid-cols-2">
                  <TextField label="Catégorie" value={category} maxLength={80} onChange={(event) => setCategory(event.target.value)} />
                  <SelectField
                    label="Cadrage"
                    value={focal}
                    options={FOCAL_OPTIONS}
                    onChange={(event) => setFocal(event.target.value as MediaFocalPoint)}
                  />
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="primary"
                    icon={<Save />}
                    loading={saving}
                    disabled={!metaDirty}
                    onClick={() => void saveMetadata()}
                  >
                    Enregistrer les informations
                  </Button>
                  {metaDirty && <span className="text-[12px] text-[#92400e]">Modifications non enregistrées</span>}
                </div>
              </div>
            </section>

            <section aria-labelledby="asset-usages-title">
              <h3 id="asset-usages-title" className="text-[14px] font-semibold text-ink-900">
                Pages et emplacements d'utilisation ({usages.length})
              </h3>
              {usages.length === 0 ? (
                <p className="mt-1.5 text-[12.5px] text-ink-500">
                  Ce média n'est utilisé sur aucune page du site pour le moment.
                </p>
              ) : (
                <ul className="mt-2 space-y-1.5">
                  {usages.map((usage) => (
                    <li
                      key={usage.slot_id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#eef0f4] bg-white px-3 py-2 text-[12.5px]"
                    >
                      <span className="min-w-0">
                        <span className="font-medium text-ink-800">{pageLabel(usage.page_key)}</span>
                        {usage.slot_label && <span className="text-ink-500"> · {usage.slot_label}</span>}
                      </span>
                      <span className="text-ink-400">depuis le {formatDate(usage.assigned_at)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section aria-labelledby="asset-versions-title">
              <h3 id="asset-versions-title" className="text-[14px] font-semibold text-ink-900">
                Versions du fichier ({versions.length})
              </h3>
              <ul className="mt-2 space-y-2">
                {versions.map((version) => {
                  const current = version.id === asset.current_version_id;
                  return (
                    <li
                      key={version.id}
                      className="flex flex-wrap items-center gap-3 rounded-md border border-[#eef0f4] bg-white px-3 py-2"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-[12.5px] font-medium text-ink-800">
                          Version {version.version_number}
                          {current ? " · actuelle" : ""}
                        </p>
                        <p className="mt-0.5 text-[11.5px] text-ink-500">
                          {[formatDate(version.created_at), version.width && version.height ? `${version.width} × ${version.height} px` : "", formatMediaSize(version.size_bytes), version.change_note]
                            .filter(Boolean)
                            .join(" · ")}
                        </p>
                      </div>
                      {version.public_url && (
                        <a
                          href={version.public_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="adm-icon-btn"
                          title="Ouvrir cette version"
                          aria-label={`Ouvrir la version ${version.version_number}`}
                        >
                          <ExternalLink />
                        </a>
                      )}
                      {!current && (
                        <Button
                          size="sm"
                          variant="secondary"
                          icon={<RotateCcw />}
                          onClick={() => setRestoreTarget(version)}
                        >
                          Rétablir
                        </Button>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>

            {historyEntries.length > 0 && (
              <section aria-labelledby="asset-history-title">
                <h3 id="asset-history-title" className="text-[14px] font-semibold text-ink-900">
                  Historique des emplacements
                </h3>
                <ul className="mt-2 space-y-1.5">
                  {historyEntries.map((entry) => (
                    <li key={entry.id} className="rounded-md border border-[#eef0f4] bg-white px-3 py-2 text-[12.5px]">
                      <span className="font-medium text-ink-800">{ACTION_LABELS[entry.action] || entry.action}</span>
                      <span className="text-ink-500">
                        {" "}
                        · {entry.slot_label || "Emplacement"} · {pageLabel(entry.page_key)} · {formatDate(entry.created_at)}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={confirmArchive}
        title={asset.status === "active" ? "Archiver ce média ?" : "Restaurer ce média ?"}
        description={
          asset.status === "active"
            ? "Le média sera masqué de la bibliothèque active et conservé dans les archives. Les pages du site ne sont pas modifiées."
            : "Le média retrouvera la bibliothèque active et pourra être réutilisé."
        }
        confirmLabel={asset.status === "active" ? "Archiver" : "Restaurer"}
        cancelLabel="Annuler"
        tone="primary"
        onConfirm={() => void handleArchive()}
        onCancel={() => setConfirmArchive(false)}
      />

      <ConfirmDialog
        open={confirmDelete}
        title="Supprimer définitivement ce média ?"
        description="Ce média n'est utilisé sur aucune page ni référencé dans l'historique. Le fichier et ses informations seront supprimés sans possibilité de retour."
        confirmLabel="Supprimer définitivement"
        cancelLabel="Annuler"
        tone="danger"
        loading={deleteBusy}
        onConfirm={() => void handleDelete()}
        onCancel={() => setConfirmDelete(false)}
      />

      <ConfirmDialog
        open={restoreTarget !== null}
        title={restoreTarget ? `Rétablir la version ${restoreTarget.version_number} ?` : "Rétablir cette version ?"}
        description="Cette version redeviendra l'image affichée partout où le média est utilisé. Les versions restent conservées dans l'historique."
        confirmLabel="Rétablir cette version"
        cancelLabel="Annuler"
        tone="primary"
        loading={restoreBusy}
        onConfirm={() => void handleRestoreVersion()}
        onCancel={() => setRestoreTarget(null)}
      />
    </>
  );
}

/* ─── Page Médiathèque ────────────────────────────────────────────────────── */

export default function AdminMedia() {
  const library = useMediaLibraryState();
  const [tab, setTab] = useState<MediaTab>("all");
  const [query, setQuery] = useState("");
  const [kindFilter, setKindFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [pageFilter, setPageFilter] = useState("all");
  const [periodFilter, setPeriodFilter] = useState("all");
  const [sort, setSort] = useState("recent");
  const [view, setView] = useState<ViewMode>("grid");
  const [page, setPage] = useState(1);
  const [dragActive, setDragActive] = useState(false);
  const [importing, setImporting] = useState({ active: false, total: 0, done: 0, current: "" });
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [bulkSelection, setBulkSelection] = useState<string[]>([]);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [importToPublicGallery, setImportToPublicGallery] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    void loadMediaLibrary();
  }, []);

  useEffect(
    () => () => {
      if (noticeTimer.current) clearTimeout(noticeTimer.current);
    },
    [],
  );

  useEffect(() => {
    setPage(1);
  }, [tab, query, kindFilter, categoryFilter, pageFilter, periodFilter, sort, view]);

  useEffect(() => {
    setBulkSelection([]);
  }, [tab, query, kindFilter, categoryFilter, pageFilter, periodFilter]);

  const showNotice = (message: string) => {
    setNotice(message);
    setError(null);
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
    noticeTimer.current = setTimeout(() => {
      setNotice(null);
      noticeTimer.current = null;
    }, 5000);
  };

  const activeAssets = useMemo(() => library.assets.filter((asset) => asset.status === "active"), [library.assets]);
  const archivedAssets = useMemo(() => library.assets.filter((asset) => asset.status === "archived"), [library.assets]);
  const usedCount = useMemo(() => activeAssets.filter((asset) => isUsed(library, asset.id)).length, [activeAssets, library]);
  const publicCount = useMemo(() => activeAssets.filter((asset) => asset.show_in_public_gallery).length, [activeAssets]);

  const categories = useMemo(() => {
    const values = new Set<string>();
    library.assets.forEach((asset) => {
      if (asset.category) values.add(asset.category);
    });
    return Array.from(values).sort((a, b) => a.localeCompare(b, "fr"));
  }, [library.assets]);

  const usedPages = useMemo(() => {
    const values = new Set<string>();
    library.usages.forEach((usage) => {
      if (usage.page_key) values.add(usage.page_key);
    });
    return Array.from(values).sort((a, b) => pageLabel(a).localeCompare(pageLabel(b), "fr"));
  }, [library.usages]);

  const filtered = useMemo(() => {
    const source = tab === "archives" ? archivedAssets : activeAssets;
    const search = query.trim().toLowerCase();
    const now = Date.now();
    const days = periodFilter === "all" ? null : Number(periodFilter);
    const referenceDate = (asset: MediaAsset) => new Date(asset.created_at).getTime();

    const usageCount = (asset: MediaAsset) => library.usages.filter((usage) => usage.asset_id === asset.id).length;

    const list = source.filter((asset) => {
      if (tab === "public" && !asset.show_in_public_gallery) return false;
      if (tab === "used" && !isUsed(library, asset.id)) return false;
      if (tab === "unused" && isUsed(library, asset.id)) return false;
      if (kindFilter !== "all" && asset.kind !== kindFilter) return false;
      if (categoryFilter !== "all" && asset.category !== categoryFilter) return false;
      if (pageFilter !== "all") {
        const onPage = library.usages.some(
          (usage) => usage.asset_id === asset.id && (usage.page_key || "") === pageFilter,
        );
        if (!onPage) return false;
      }
      if (days !== null && !Number.isNaN(days)) {
        if (now - referenceDate(asset) > days * 24 * 60 * 60 * 1000) return false;
      }
      if (search) {
        const haystack = [asset.title, asset.original_name, asset.alt_text, asset.caption, asset.category]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(search)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sort === "oldest") return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
      if (sort === "title") return a.title.localeCompare(b.title, "fr");
      if (sort === "most_used") return usageCount(b) - usageCount(a);
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    });
  }, [activeAssets, archivedAssets, categoryFilter, kindFilter, library, pageFilter, periodFilter, query, sort, tab]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount);
  const pageItems = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);
  const selected = selectedId ? library.assets.find((asset) => asset.id === selectedId) ?? null : null;
  const recentHistory = useMemo(() => library.history.slice(0, 15), [library.history]);

  const importFiles = async (files: FileList | File[] | null) => {
    if (!files || importing.active) return;
    const list = Array.from(files);
    if (list.length === 0) return;
    setError(null);
    setNotice(null);

    const valid: File[] = [];
    const rejected: string[] = [];
    list.forEach((file) => {
      const validation = validateMediaFile(file);
      if (validation.ok) valid.push(file);
      else rejected.push(validation.message);
    });
    if (rejected.length > 0) {
      setError(`Fichiers refusés : ${rejected.slice(0, 3).join(" ")}${rejected.length > 3 ? " (et autres)" : ""}`);
    }
    if (valid.length === 0) {
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }

    const showImportedInPublicGallery = importToPublicGallery;
    setImporting({ active: true, total: valid.length, done: 0, current: valid[0].name });
    let imported = 0;
    let duplicates = 0;
    const failures: string[] = [];
    for (let index = 0; index < valid.length; index += 1) {
      const file = valid[index];
      setImporting({ active: true, total: valid.length, done: index, current: file.name });
      try {
        const result = await createMediaAsset(file, {
          category: "editorial",
          showInPublicGallery: showImportedInPublicGallery,
        });
        if (result.duplicate) duplicates += 1;
        else imported += 1;
      } catch (err) {
        failures.push(`${file.name} : ${err instanceof Error ? err.message : "échec de l'import"}`);
      }
      setImporting({ active: true, total: valid.length, done: index + 1, current: file.name });
    }
    setImporting({ active: false, total: 0, done: 0, current: "" });
    setImportToPublicGallery(false);
    if (fileInputRef.current) fileInputRef.current.value = "";

    if (imported > 0 || duplicates > 0) {
      const parts: string[] = [];
      if (imported > 0) {
        parts.push(`${imported} fichier${imported > 1 ? "s ajoutés" : " ajouté"} à la médiathèque`);
        if (showImportedInPublicGallery) {
          parts.push(`${imported} affiché${imported > 1 ? "s" : ""} dans la médiathèque publique`);
        }
      }
      if (duplicates > 0) parts.push(`${duplicates} déjà présent${duplicates > 1 ? "s" : ""}`);
      showNotice(`${parts.join(" · ")}.`);
    }
    // Ne pas effacer les erreurs des fichiers refusés lors d'un import partiel.
    const issues = [...rejected, ...failures];
    if (issues.length > 0) setError(`Import incomplet : ${issues.join(" · ")}`);
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    setDragActive(false);
    void importFiles(event.dataTransfer.files);
  };

  const resetFilters = () => {
    setQuery("");
    setKindFilter("all");
    setCategoryFilter("all");
    setPageFilter("all");
    setPeriodFilter("all");
    setSort("recent");
  };

  const toggleBulkSelection = (assetId: string) => {
    setBulkSelection((current) =>
      current.includes(assetId) ? current.filter((id) => id !== assetId) : [...current, assetId],
    );
  };

  const handleBulkGallery = async (show: boolean) => {
    if (bulkBusy) return;
    const targets = library.assets.filter(
      (asset) => bulkSelection.includes(asset.id) && asset.status === "active",
    );
    if (targets.length === 0) {
      setBulkSelection([]);
      return;
    }
    setBulkBusy(true);
    setError(null);
    setNotice(null);
    try {
      await setMediaPublicGallery(
        targets.map((asset) => asset.id),
        show,
      );
      const count = targets.length;
      const verb = show
        ? count > 1
          ? "affichés"
          : "affiché"
        : count > 1
          ? "retirés"
          : "retiré";
      showNotice(
        `${count} média${count > 1 ? "s" : ""} ${verb} ${show ? "dans" : "de"} la médiathèque publique.`,
      );
      setBulkSelection([]);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "La mise à jour de la médiathèque publique a échoué.",
      );
    } finally {
      setBulkBusy(false);
    }
  };

  const filterTabs: UnderlineTab<MediaTab>[] = [
    { id: "all", label: "Tous", count: activeAssets.length, icon: FolderOpen },
    { id: "public", label: "Médiathèque publique", count: publicCount, icon: Eye },
    { id: "used", label: "Utilisés", count: usedCount },
    { id: "unused", label: "Inutilisés", count: activeAssets.length - usedCount },
    { id: "archives", label: "Archives & historique", count: archivedAssets.length, icon: Archive },
  ];

  const hasFilters =
    query.trim() !== "" || kindFilter !== "all" || categoryFilter !== "all" || pageFilter !== "all" || periodFilter !== "all";

  return (
    <div className="space-y-5">
      {error && (
        <Alert variant="error" onDismiss={() => setError(null)}>
          {error}
        </Alert>
      )}
      {notice && (
        <Alert variant="success" onDismiss={() => setNotice(null)}>
          {notice}
        </Alert>
      )}

      <ImportZone
        importing={importing}
        dragActive={dragActive}
        onDragEnter={(event) => {
          event.preventDefault();
          if (!importing.active) setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDragOver={(event) => event.preventDefault()}
        onDrop={handleDrop}
        onBrowse={() => {
          if (!importing.active) fileInputRef.current?.click();
        }}
        inputRef={fileInputRef}
        onFilesSelected={(files) => void importFiles(files)}
        showInPublicGallery={importToPublicGallery}
        onShowInPublicGalleryChange={setImportToPublicGallery}
      />

      <section className="adm-panel overflow-hidden" aria-labelledby="media-list-title">
        <div className="flex flex-col gap-3 px-4 pb-2 pt-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div>
            <h2 id="media-list-title" className="text-[16px] font-semibold text-ink-900">
              Bibliothèque de médias
            </h2>
            <p className="mt-0.5 text-[12.5px] text-ink-500">
              {activeAssets.length} média{activeAssets.length > 1 ? "s" : ""} actif{activeAssets.length > 1 ? "s" : ""} ·{" "}
              {usedCount} utilisé{usedCount > 1 ? "s" : ""} sur le site · {publicCount} affiché
              {publicCount > 1 ? "s" : ""} dans la médiathèque publique
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="relative w-full sm:w-72">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" aria-hidden="true" />
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Rechercher un titre, une légende…"
                aria-label="Rechercher un média"
                className="adm-input adm-input-search"
              />
            </div>
          </div>
        </div>

        <UnderlineTabs tabs={filterTabs} value={tab} onChange={setTab} ariaLabel="Vue de la médiathèque" />

        <div className="flex flex-wrap items-center gap-2 border-b border-[#e5e8ee] px-4 py-3 sm:px-5">
          <select
            aria-label="Type de média"
            className="adm-select adm-select-compact"
            value={kindFilter}
            onChange={(event) => setKindFilter(event.target.value)}
          >
            <option value="all">Tous les types</option>
            {Object.entries(KIND_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
          <select
            aria-label="Catégorie"
            className="adm-select adm-select-compact"
            value={categoryFilter}
            onChange={(event) => setCategoryFilter(event.target.value)}
          >
            <option value="all">Toutes les catégories</option>
            {categories.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
          <select
            aria-label="Page d'utilisation"
            className="adm-select adm-select-compact"
            value={pageFilter}
            onChange={(event) => setPageFilter(event.target.value)}
          >
            <option value="all">Toutes les pages</option>
            {usedPages.map((item) => (
              <option key={item} value={item}>
                {pageLabel(item)}
              </option>
            ))}
          </select>
          <select
            aria-label="Période d'ajout"
            className="adm-select adm-select-compact"
            value={periodFilter}
            onChange={(event) => setPeriodFilter(event.target.value)}
          >
            <option value="all">Toutes les dates</option>
            <option value="7">7 derniers jours</option>
            <option value="30">30 derniers jours</option>
            <option value="90">90 derniers jours</option>
          </select>
          <select
            aria-label="Trier les médias"
            className="adm-select adm-select-compact"
            value={sort}
            onChange={(event) => setSort(event.target.value)}
          >
            <option value="recent">Plus récents d'abord</option>
            <option value="oldest">Plus anciens d'abord</option>
            <option value="title">Titre (A → Z)</option>
            <option value="most_used">Les plus utilisés</option>
          </select>
          {hasFilters && (
            <Button size="sm" variant="ghost" icon={<RotateCcw />} onClick={resetFilters}>
              Réinitialiser
            </Button>
          )}
          <div className="ml-auto flex items-center gap-0.5 rounded-md border border-[#d5d9e2] bg-white p-0.5" role="group" aria-label="Affichage">
            <button
              type="button"
              onClick={() => setView("grid")}
              aria-pressed={view === "grid"}
              aria-label="Affichage en grille"
              title="Grille"
              className={`adm-icon-btn h-7 w-7 ${view === "grid" ? "adm-view-active" : ""}`}
            >
              <LayoutGrid />
            </button>
            <button
              type="button"
              onClick={() => setView("list")}
              aria-pressed={view === "list"}
              aria-label="Affichage en liste"
              title="Liste"
              className={`adm-icon-btn h-7 w-7 ${view === "list" ? "adm-view-active" : ""}`}
            >
              <List />
            </button>
          </div>
        </div>

        {bulkSelection.length > 0 && (
          <div
            className="flex flex-wrap items-center gap-2 border-b border-[#e5e8ee] bg-[#f6f8ff] px-4 py-3 sm:px-5"
            role="region"
            aria-label="Actions sur la sélection de médias"
          >
            <span className="text-[12.5px] font-medium text-ink-700">
              {bulkSelection.length} média{bulkSelection.length > 1 ? "s" : ""} sélectionné
              {bulkSelection.length > 1 ? "s" : ""}
            </span>
            <Button
              size="sm"
              variant="primary"
              icon={<Eye />}
              loading={bulkBusy}
              onClick={() => void handleBulkGallery(true)}
            >
              Afficher dans la médiathèque publique
            </Button>
            <Button
              size="sm"
              variant="secondary"
              icon={<EyeOff />}
              loading={bulkBusy}
              onClick={() => void handleBulkGallery(false)}
            >
              Retirer de la médiathèque publique
            </Button>
            <Button size="sm" variant="ghost" disabled={bulkBusy} onClick={() => setBulkSelection([])}>
              Annuler la sélection
            </Button>
          </div>
        )}

        {!library.ready && library.loading ? (
          <div className="px-4 py-10 text-center text-[13px] text-ink-500" role="status">
            Chargement de la médiathèque…
          </div>
        ) : library.error ? (
          <div className="p-4">
            <Alert variant="error">{library.error}</Alert>
            <div className="mt-3">
              <Button size="sm" variant="secondary" icon={<RotateCcw />} onClick={() => void loadMediaLibrary(true)}>
                Réessayer
              </Button>
            </div>
          </div>
        ) : library.assets.length === 0 ? (
          <EmptyState
            icon={Images}
            title="La médiathèque est vide"
            description="Ajoutez un premier fichier avec la zone ci-dessus pour le retrouver ici et l'utiliser dans les pages du site."
          />
        ) : filtered.length === 0 ? (
          tab === "public" && publicCount === 0 ? (
            <EmptyState
              compact
              icon={Eye}
              title="Aucun média sélectionné pour la médiathèque publique"
              description="Ouvrez un média ou utilisez les cases de sélection, puis choisissez « Afficher dans la médiathèque publique »."
              action={
                <Button size="sm" variant="secondary" onClick={() => setTab("all")}>
                  Voir tous les médias
                </Button>
              }
            />
          ) : (
            <EmptyState
              compact
              icon={Search}
              title="Aucun média ne correspond"
              description="Modifiez votre recherche ou réinitialisez les filtres pour afficher les médias."
              action={
                <Button size="sm" variant="secondary" onClick={resetFilters}>
                  Réinitialiser les filtres
                </Button>
              }
            />
          )
        ) : view === "grid" ? (
          <ul className="grid grid-cols-1 gap-px border-t border-[#e5e8ee] bg-[#e5e8ee] sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
            {pageItems.map((asset) => {
              const usages = getAssetUsages(library, asset.id);
              return (
                <li key={asset.id} className="relative flex flex-col bg-white">
                  {asset.status === "active" && (
                    <label className="absolute left-2 top-2 z-10 flex h-9 w-9 cursor-pointer items-center justify-center rounded-md border border-[#e5e8ee] bg-white shadow-sm">
                      <input
                        type="checkbox"
                        aria-label={`Sélectionner ${asset.title}`}
                        checked={bulkSelection.includes(asset.id)}
                        disabled={bulkBusy}
                        onChange={() => toggleBulkSelection(asset.id)}
                        className="h-4 w-4 accent-[#1739aa]"
                      />
                    </label>
                  )}
                  <button
                    type="button"
                    onClick={() => setSelectedId(asset.id)}
                    className="group flex h-full w-full flex-col text-left"
                    aria-label={`Ouvrir la fiche de ${asset.title}`}
                  >
                    <div className="aspect-[4/3] overflow-hidden bg-[#f6f7f9]">
                      <PageThumb asset={asset} className="h-full w-full object-cover transition duration-200 group-hover:scale-[1.02]" />
                    </div>
                    <div className="flex flex-1 flex-col p-3.5">
                      <div className="flex items-start justify-between gap-2">
                        <p className="truncate text-[13.5px] font-medium text-ink-900" title={asset.title}>
                          {asset.title}
                        </p>
                        {asset.status === "archived" ? (
                          <Badge tone="amber">Archivé</Badge>
                        ) : usages.length > 0 ? (
                          <Badge tone="green">Utilisé</Badge>
                        ) : (
                          <Badge tone="neutral">Non utilisé</Badge>
                        )}
                      </div>
                      {asset.status === "active" && asset.show_in_public_gallery && (
                        <div className="mt-1"><Badge tone="blue">Médiathèque publique</Badge></div>
                      )}
                      <p className="mt-0.5 truncate text-[12px] text-ink-500" title={assetMeta(asset)}>
                        {assetMeta(asset)}
                      </p>
                      <p className="mt-1 truncate text-[12px] text-ink-500">
                        {usages.length > 0
                          ? `Utilisé sur ${usages.length} emplacement${usages.length > 1 ? "s" : ""} · ${Array.from(new Set(usages.map((usage) => pageLabel(usage.page_key)))).slice(0, 2).join(", ")}`
                          : `Ajouté le ${formatDate(asset.created_at)}`}
                      </p>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        ) : (
          <ul className="divide-y divide-[#eef0f4] border-t border-[#e5e8ee]">
            {pageItems.map((asset) => {
              const usages = getAssetUsages(library, asset.id);
              return (
                <li key={asset.id} className="flex flex-wrap items-center gap-3 px-4 py-2.5 transition-colors hover:bg-[#fafbfc] sm:px-5">
                  {asset.status === "active" && (
                    <input
                      type="checkbox"
                      aria-label={`Sélectionner ${asset.title}`}
                      checked={bulkSelection.includes(asset.id)}
                      disabled={bulkBusy}
                      onChange={() => toggleBulkSelection(asset.id)}
                      className="h-4 w-4 shrink-0 accent-[#1739aa]"
                    />
                  )}
                  <div className="h-12 w-16 shrink-0 overflow-hidden rounded border border-[#e5e8ee] bg-[#f6f7f9]">
                    <PageThumb asset={asset} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate text-[13.5px] font-medium text-ink-900">{asset.title}</p>
                      {asset.status === "archived" ? (
                        <Badge tone="amber">Archivé</Badge>
                      ) : usages.length > 0 ? (
                        <Badge tone="green">Utilisé</Badge>
                      ) : (
                        <Badge tone="neutral">Non utilisé</Badge>
                      )}
                      {asset.status === "active" && asset.show_in_public_gallery && (
                        <Badge tone="blue">Médiathèque publique</Badge>
                      )}
                    </div>
                    <p className="mt-0.5 truncate text-[12px] text-ink-500">
                      {assetMeta(asset)}
                      {usages.length > 0
                        ? ` · ${Array.from(new Set(usages.map((usage) => pageLabel(usage.page_key)))).join(", ")}`
                        : ""}
                    </p>
                  </div>
                  <Button size="sm" variant="secondary" onClick={() => setSelectedId(asset.id)}>
                    Ouvrir la fiche
                  </Button>
                </li>
              );
            })}
          </ul>
        )}

        {pageCount > 1 && (
          <div className="flex items-center justify-between gap-2 border-t border-[#e5e8ee] px-4 py-3 sm:px-5">
            <Button
              size="sm"
              variant="secondary"
              icon={<ChevronLeft />}
              disabled={safePage <= 1}
              onClick={() => setPage((value) => Math.max(1, value - 1))}
            >
              Précédent
            </Button>
            <span className="text-[12.5px] text-ink-500">
              Page {safePage} sur {pageCount} · {filtered.length} média{filtered.length > 1 ? "s" : ""}
            </span>
            <Button
              size="sm"
              variant="secondary"
              disabled={safePage >= pageCount}
              onClick={() => setPage((value) => Math.min(pageCount, value + 1))}
            >
              Suivant <ChevronRight />
            </Button>
          </div>
        )}
      </section>

      {tab === "archives" && (
        <section className="adm-panel overflow-hidden" aria-labelledby="media-history-title">
          <div className="border-b border-[#e5e8ee] px-4 py-4 sm:px-5">
            <h2 id="media-history-title" className="flex items-center gap-2 text-[16px] font-semibold text-ink-900">
              <History className="h-4 w-4" aria-hidden="true" />
              Derniers mouvements des emplacements
            </h2>
            <p className="mt-0.5 text-[12.5px] text-ink-500">
              Historique des ajouts, remplacements, retraits et rétablissements effectués sur les images du site.
            </p>
          </div>
          {recentHistory.length === 0 ? (
            <EmptyState
              compact
              icon={Clock}
              title="Aucun mouvement enregistré"
              description="Les changements d'images effectués dans les pages du site apparaîtront ici."
            />
          ) : (
            <ul className="divide-y divide-[#eef0f4]">
              {recentHistory.map((entry: MediaHistoryEntry) => {
                const entryAsset = entry.asset_id ? library.assets.find((asset) => asset.id === entry.asset_id) : null;
                return (
                  <li key={entry.id} className="flex flex-wrap items-center gap-3 px-4 py-2.5 text-[12.5px] sm:px-5">
                    <span className="font-medium text-ink-800">{ACTION_LABELS[entry.action] || entry.action}</span>
                    <span className="min-w-0 flex-1 truncate text-ink-600">
                      {entry.slot_label || "Emplacement"} · {pageLabel(entry.page_key)}
                      {entryAsset ? ` · ${entryAsset.title}` : ""}
                    </span>
                    <span className="text-ink-400">{formatDate(entry.created_at)}</span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}

      <AssetDetailModal
        key={selectedId || "none"}
        asset={selected}
        library={library}
        onClose={() => setSelectedId(null)}
        onNotice={showNotice}
        onError={(message) => {
          setNotice(null);
          setError(message);
        }}
      />
    </div>
  );
}
