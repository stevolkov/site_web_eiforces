import { useAdminPermission } from "../../security/useAdminPermission";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
} from "react";
import { useSearchParams } from "react-router-dom";
import "./media.css";
import {
  SlidersHorizontal,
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
  isInPublicGallery,
  mediaPlacement,
  type MediaUsage,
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

function GallerySwitch({ asset, disabled, onToggle }: {
  asset: MediaAsset;
  disabled: boolean;
  onToggle: () => void;
}) {
  const visible = isInPublicGallery(asset);
  const action = visible ? "Retirer de la médiathèque publique" : "Afficher dans la médiathèque publique";
  if (asset.status !== "active") return <Badge tone="amber">Archivé</Badge>;
  return (
    <button type="button" role="switch" aria-checked={visible} disabled={disabled}
      title={action} aria-label={`Galerie publique · ${asset.title}`}
      className="adm-gallery-toggle" onClick={onToggle}>
      <span className="adm-gallery-track" aria-hidden="true" />
      {visible ? "En galerie" : "Hors galerie"}
    </button>
  );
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

/* ─── Fiche détaillée d'un média ──────────────────────────────────────────── */

function AssetDetailModal({
  asset,
  library,
  onClose,
  onNotice,
}: {
  asset: MediaAsset | null;
  library: MediaLibraryState;
  onClose: () => void;
  onNotice: (message: string) => void;
}) {
  const canDelete = useAdminPermission();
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
  const [discard, setDiscard] = useState(false);
  const [archiveBusy, setArchiveBusy] = useState(false);
  const [feedback, setFeedback] = useState<{type: "error" | "success"; message: string} | null>(null);
  const onError = (message: string) => setFeedback({ type: "error", message });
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
    (category.trim() || "editorial") !== (asset.category || "editorial") ||
    focal !== (asset.focal_point || "center");
  const busy = saving || replaceBusy || restoreBusy || archiveBusy || deleteBusy || galleryBusy;
  const canArchive = mediaPlacement(asset, usages.length).unused;
  const isImage = asset.kind === "photo" || asset.kind === "presse";
  const requestClose = () => {
    if (busy) return;
    if (metaDirty) setDiscard(true);
    else onClose();
  };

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
      onClose();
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
      setFeedback({ type: "success", message: "Fichier remplacé sur tous ses emplacements. L’ancienne version reste accessible." });
    } catch (err) {
      onError(err instanceof Error ? err.message : "Le remplacement du fichier a échoué.");
    } finally {
      setReplaceBusy(false);
      if (replaceInputRef.current) replaceInputRef.current.value = "";
    }
  };

  const handleArchive = async () => {
    if (busy) return;
    setArchiveBusy(true);
    try {
      await setMediaAssetStatus(asset.id, asset.status === "active" ? "archived" : "active");
      onNotice(asset.status === "active" ? "Média archivé. Il reste consultable dans les archives." : "Média restauré dans la bibliothèque active.");
      onClose();
    } catch (err) {
      onError(err instanceof Error ? err.message : "La modification du statut a échoué.");
    } finally {
      setConfirmArchive(false);
      setArchiveBusy(false);
    }
  };

  const handleDelete = async () => {
    if (deleteBusy || !canDelete) return;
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
      setFeedback({ type: "success", message: `Version ${restoreTarget.version_number} rétablie.` });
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
      setFeedback({ type: "success", message: next ? "Média ajouté à la galerie publique." : "Retiré de la galerie. Les autres pages restent inchangées." });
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
        onClose={requestClose}
        title={asset.title}
        description={assetMeta(asset)}
        size="xl"
        footer={(feedback || canArchive || asset.status === "archived" || metaDirty) &&
          <div className="flex w-full flex-wrap items-center justify-between gap-2">
            {feedback && <div className="w-full">
              <Alert variant={feedback.type} onDismiss={() => setFeedback(null)}>{feedback.message}</Alert>
            </div>}
            {metaDirty && <span className="text-[12px] text-[#92400e]">Modifications non enregistrées</span>}
            {!metaDirty && (canArchive || asset.status === "archived") && (
              <Button variant="secondary" disabled={busy} icon={canArchive ? <Archive /> : <RotateCcw />}
                onClick={() => setConfirmArchive(true)}>
                {canArchive ? "Archiver" : "Restaurer"}
              </Button>
            )}
            {metaDirty && (
              <Button className="ml-auto" variant="primary" icon={<Save />} loading={saving}
                disabled={busy} onClick={() => void saveMetadata()}>Enregistrer</Button>
            )}
          </div>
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
              <GallerySwitch asset={asset} disabled={busy} onToggle={() => void handleGalleryToggle()} />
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
            {asset.status === "active" && <p className="text-[12px] text-ink-500">
              La visibilité en galerie est mise à jour immédiatement. Les autres pages restent inchangées.
            </p>}
            <details>
              <summary className="cursor-pointer text-[13px] font-medium">Détails du fichier</summary>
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
            </details>

            <details>
              <summary className="cursor-pointer text-[13px] font-medium">Remplacer le fichier</summary>
              <p className="mt-2 text-[12.5px] leading-relaxed text-ink-500">
                Ce changement s’applique à tous les emplacements du média. L’ancienne version reste disponible.
              </p>
              <Button
                size="sm"
                variant="secondary"
                icon={<Upload />}
                className="mt-2"
                disabled={busy || metaDirty}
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
            </details>
            {canDelete && !referenced && usages.length === 0 && !metaDirty && (
              <details>
                <summary className="cursor-pointer text-[13px] font-medium">Autres actions</summary>
                <Button className="mt-2" size="sm" variant="danger" disabled={busy} icon={<Trash2 />}
                  onClick={() => setConfirmDelete(true)}>Supprimer définitivement</Button>
              </details>
            )}
          </div>

          <div className="space-y-5">
            <section aria-labelledby="asset-info-title">
              <h3 id="asset-info-title" className="text-[14px] font-semibold text-ink-900">
                Informations éditoriales
              </h3>
              <fieldset disabled={busy} className="mt-2 min-w-0 space-y-3">
                <TextField label="Titre du média" value={title} maxLength={255} onChange={(event) => setTitle(event.target.value)} />
                {isImage && <TextField
                  label="Texte alternatif (accessibilité)"
                  value={alt}
                  maxLength={500}
                  onChange={(event) => setAlt(event.target.value)}
                />}
                <TextAreaField
                  label="Légende (facultatif)"
                  rows={2}
                  value={caption}
                  maxLength={1000}
                  onChange={(event) => setCaption(event.target.value)}
                />
                <div className="grid gap-3 sm:grid-cols-2">
                  <TextField label="Catégorie" value={category} maxLength={80} onChange={(event) => setCategory(event.target.value)} />
                  {isImage && <SelectField
                    label="Cadrage"
                    value={focal}
                    options={FOCAL_OPTIONS}
                    onChange={(event) => setFocal(event.target.value as MediaFocalPoint)}
                  />}
                </div>
              </fieldset>
            </section>

            <section aria-labelledby="asset-usages-title">
              <h3 id="asset-usages-title" className="text-[14px] font-semibold text-ink-900">
                Pages et emplacements d'utilisation ({usages.length})
              </h3>
              {usages.length === 0 ? (
                <p className="mt-1.5 text-[12.5px] text-ink-500">
                  {isInPublicGallery(asset) ? "Visible uniquement dans la galerie publique." : "Aucun emplacement sur les pages."}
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

            <details>
              <summary className="cursor-pointer text-[13px] font-medium">Versions du fichier ({versions.length})</summary>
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
                          disabled={busy || metaDirty}
                          onClick={() => setRestoreTarget(version)}
                        >
                          Rétablir
                        </Button>
                      )}
                    </li>
                  );
                })}
              </ul>
            </details>

            {historyEntries.length > 0 && (
              <details>
                <summary className="cursor-pointer text-[13px] font-medium">Historique des emplacements</summary>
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
              </details>
            )}
          </div>
        </div>
      </Modal>
      <ConfirmDialog open={discard} title="Abandonner les modifications ?"
        description="Les informations non enregistrées seront perdues. Les actions déjà effectuées sur la galerie sont conservées."
        confirmLabel="Abandonner" cancelLabel="Continuer à modifier" tone="danger"
        onCancel={() => setDiscard(false)} onConfirm={onClose} />

      <ConfirmDialog
        open={confirmArchive}
        loading={archiveBusy}
        title={asset.status === "active" ? "Archiver ce média ?" : "Restaurer ce média ?"}
        description={
          asset.status === "active"
            ? "Le média sera masqué de la bibliothèque active et conservé dans les archives. Les pages du site ne sont pas modifiées."
            : "Le média reviendra dans la bibliothèque sans être publié dans la galerie."
        }
        confirmLabel={asset.status === "active" ? "Archiver" : "Restaurer"}
        cancelLabel="Annuler"
        tone="primary"
        onConfirm={() => void handleArchive()}
        onCancel={() => setConfirmArchive(false)}
      />

      <ConfirmDialog
        open={canDelete && confirmDelete}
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
  const [params, setParams] = useSearchParams();
  const views = { galerie: "public", pages: "used", libres: "unused", archives: "archives" } as const;
  const tab: MediaTab = Object.entries(views).find(([key]) => key === params.get("vue"))?.[1] ?? "all";
  const setTab = (value: MediaTab) => {
    const key = Object.entries(views).find(([, id]) => id === value)?.[0];
    const next = new URLSearchParams(params);
    if (key) next.set("vue", key);
    else next.delete("vue");
    setParams(next, { replace: true });
  };
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [pending, setPending] = useState<File[]>([]);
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
  }, [tab, query, kindFilter, categoryFilter, pageFilter, periodFilter, sort]);

  useEffect(() => {
    setBulkSelection([]);
  }, [tab, query, kindFilter, categoryFilter, pageFilter, periodFilter, sort, page]);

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
  const usagesByAsset = useMemo(() => {
    const map = new Map<string, MediaUsage[]>();
    for (const usage of library.usages) {
      const uses = map.get(usage.asset_id) ?? [];
      uses.push(usage);
      map.set(usage.asset_id, uses);
    }
    return map;
  }, [library.usages]);
  const placement = useMemo(() => new Map(activeAssets.map(asset =>
    [asset.id, mediaPlacement(asset, usagesByAsset.get(asset.id)?.length ?? 0)]
  )), [activeAssets, usagesByAsset]);
  const counts = Array.from(placement.values());
  const usedCount = counts.filter(item => item.onPages).length;
  const unusedCount = counts.filter(item => item.unused).length;
  const publicCount = counts.filter(item => item.gallery).length;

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

    const usageCount = (asset: MediaAsset) => usagesByAsset.get(asset.id)?.length ?? 0;

    const list = source.filter((asset) => {
      const use = placement.get(asset.id);
      if (tab === "public" && !use?.gallery) return false;
      if (tab === "used" && !use?.onPages) return false;
      if (tab === "unused" && !use?.unused) return false;
      if (kindFilter !== "all" && asset.kind !== kindFilter) return false;
      if (categoryFilter !== "all" && asset.category !== categoryFilter) return false;
      if (pageFilter !== "all" && !usagesByAsset.get(asset.id)?.some(usage => usage.page_key === pageFilter)) return false;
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
  }, [activeAssets, archivedAssets, categoryFilter, kindFilter, placement, usagesByAsset, pageFilter, periodFilter, query, sort, tab]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount);
  const pageItems = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);
  const selected = selectedId ? library.assets.find((asset) => asset.id === selectedId) ?? null : null;
  const recentHistory = useMemo(() => library.history.slice(0, 15), [library.history]);

  const closeImport = () => {
    setPending([]);
    setDragActive(false);
    setImportToPublicGallery(false);
    setImportOpen(false);
  };
  const importFiles = async () => {
    if (importing.active || !pending.length) return;
    const list = pending;
    setError(null);
    setNotice(null);

    const valid: File[] = [];
    const rejected: string[] = [];
    list.forEach((file) => {
      const validation = validateMediaFile(file);
      if (validation.ok) valid.push(file);
      else rejected.push(validation.message);
    });
    if (!valid.length) {
      closeImport();
      setError(`Fichiers refusés : ${rejected.slice(0, 3).join(" ")}`);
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
    closeImport();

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
    if (!importing.active && event.dataTransfer.files.length) {
      setPending(Array.from(event.dataTransfer.files));
      setImportOpen(true);
    }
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

  const handleBulkGallery = async (show: boolean, ids: string[]) => {
    if (bulkBusy) return;
    const targets = library.assets.filter(
      (asset) => ids.includes(asset.id) && asset.status === "active" && isInPublicGallery(asset) !== show,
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
    { id: "public", label: "Galerie publique", count: publicCount, icon: Eye },
    { id: "used", label: "Sur les pages", count: usedCount },
    { id: "unused", label: "Sans utilisation", count: unusedCount },
    { id: "archives", label: "Archives", count: archivedAssets.length, icon: Archive },
  ];

  const extraFilters = [categoryFilter, pageFilter, periodFilter].filter(value => value !== "all").length;
  const selectedOnPage = pageItems.filter(item => bulkSelection.includes(item.id));
  const allOnPage = pageItems.length > 0 && selectedOnPage.length === pageItems.length;
  const canAdd = selectedOnPage.filter(item => !isInPublicGallery(item)).length;
  const canRemove = selectedOnPage.length - canAdd;
  const hasFilters =
    query.trim() !== "" || kindFilter !== "all" || categoryFilter !== "all" || pageFilter !== "all" || periodFilter !== "all";

  return (
    <div>
      {(error || notice) && <div className="adm-media-alerts">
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

      </div>}

      <Modal open={importOpen} onClose={() => { if (!importing.active) closeImport(); }} title="Importer des fichiers"
        description="Images et PDF jusqu’à 20 Mo par fichier. Vidéos jusqu’à 200 Mo."
        footer={<>
          <Button disabled={importing.active} onClick={closeImport}>Annuler</Button>
          <Button loading={importing.active} disabled={!pending.length} variant="primary"
            icon={<Upload />} onClick={() => void importFiles()}>
            {importing.active ? "Import en cours…" : pending.length ? `Importer (${pending.length})` : "Importer"}
          </Button>
        </>}>
        <div className={`adm-import-target ${dragActive ? "is-over" : ""}`}
          onDragOver={event => { event.preventDefault(); setDragActive(true); }}
          onDragLeave={() => setDragActive(false)} onDrop={handleDrop}>
          <Button icon={<Upload />} disabled={importing.active} onClick={() => fileInputRef.current?.click()}>
            {pending.length ? "Changer la sélection" : "Choisir des fichiers"}
          </Button>
          <input ref={fileInputRef} type="file" multiple hidden
            accept=".jpg,.jpeg,.png,.webp,.gif,.mp4,.webm,.pdf"
            onChange={event => {
              if (event.target.files?.length) setPending(Array.from(event.target.files));
              event.target.value = "";
            }} />
          <p>ou déposez vos fichiers ici</p>
          <p className="text-xs">JPG, PNG, WEBP, GIF, MP4, WEBM et PDF</p>
        </div>
        {importing.active ? (
          <p role="status" className="mt-3 break-all text-sm">{importing.done} / {importing.total} · {importing.current}</p>
        ) : pending.length > 0 && (
          <ul className="mt-3 max-h-32 overflow-auto text-sm">
            {pending.map((file, index) => (
              <li key={index} className="flex justify-between gap-3 py-1">
                <span className="truncate">{file.name}</span>
                <span className="shrink-0">{formatMediaSize(file.size)}</span>
              </li>
            ))}
          </ul>
        )}
        <label className="mt-4 flex cursor-pointer items-start gap-2 text-[13px]">
          <input type="checkbox" className="mt-0.5 h-4 w-4 shrink-0 accent-[#1739aa]" checked={importToPublicGallery}
            disabled={importing.active} onChange={event => setImportToPublicGallery(event.target.checked)} />
          <span>Afficher dans la médiathèque publique
            <small className="mt-1 block text-xs text-ink-500">Ce choix s’applique uniquement aux nouveaux fichiers de cet import.</small>
          </span>
        </label>
      </Modal>

      <section className="adm-media" aria-label="Bibliothèque de médias">
        <div className="adm-media-tools">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" aria-hidden="true" />
            <input type="search" className="adm-input adm-input-search" placeholder="Rechercher un média…"
              aria-label="Rechercher un média" value={query} onChange={event => setQuery(event.target.value)} />
          </div>
          <Button variant="primary" icon={<Upload />} disabled={bulkBusy || !library.ready || !!library.error}
            onClick={() => { setBulkSelection([]); setImportOpen(true); }}>Importer</Button>
        </div>
        <div className="adm-media-tabs">
          <UnderlineTabs tabs={filterTabs} value={tab} onChange={setTab} ariaLabel="Vue de la médiathèque" />
          <select className="adm-select" aria-label="Vue de la médiathèque" value={tab}
            onChange={event => setTab(event.target.value as MediaTab)}>
            {filterTabs.map(item => <option key={item.id} value={item.id}>{item.label} ({item.count})</option>)}
          </select>
        </div>
        <div className="adm-media-controls">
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
          <Button icon={<SlidersHorizontal />} aria-expanded={filtersOpen} aria-controls="media-extra"
            onClick={() => setFiltersOpen(open => !open)}>Filtres{extraFilters ? ` (${extraFilters})` : ""}</Button>
          <select
            aria-label="Trier les médias"
            className="adm-select adm-select-compact"
            value={sort}
            onChange={(event) => setSort(event.target.value)}
          >
            <option value="recent">Plus récents d'abord</option>
            <option value="oldest">Plus anciens d'abord</option>
            <option value="title">Titre (A → Z)</option>
            <option value="most_used">Par emplacements</option>
          </select>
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
        <div id="media-extra" className="adm-media-extra" hidden={!filtersOpen}>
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
        </div>
        {!library.error && library.ready && (filtered.length > 0 || hasFilters) && (
          <div className="adm-media-summary">
            {tab !== "archives" && pageItems.length > 0 && (
              <label className="inline-flex cursor-pointer items-center gap-2">
                <input type="checkbox" checked={allOnPage} disabled={bulkBusy}
                  ref={node => { if (node) node.indeterminate = selectedOnPage.length > 0 && !allOnPage; }}
                  onChange={() => setBulkSelection(allOnPage ? [] : pageItems.map(item => item.id))} />
                Cocher la page ({pageItems.length})
              </label>
            )}
            {hasFilters && <Button size="sm" variant="ghost" icon={<RotateCcw />} onClick={resetFilters}>Effacer les filtres</Button>}
            <span className="ml-auto" role="status">{filtered.length} média{filtered.length > 1 ? "s" : ""}</span>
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
            description="Utilisez le bouton Importer pour ajouter vos premiers fichiers."
          />
        ) : filtered.length === 0 ? (
          hasFilters ? (
            <EmptyState compact icon={Search} title="Aucun résultat" description="Modifiez la recherche ou effacez les filtres." />
          ) : tab === "public" ? (
            <EmptyState compact icon={Eye} title="La galerie publique est vide"
              description="Dans Tous, activez l’interrupteur d’un média ou cochez plusieurs fichiers pour les publier ensemble."
              action={<Button size="sm" onClick={() => setTab("all")}>Voir tous les médias</Button>} />
          ) : (
            <EmptyState compact icon={Images} title={tab === "archives" ? "Les archives sont vides" : "Aucun média dans cette vue"}
              action={<Button size="sm" onClick={() => setTab("all")}>Voir tous les médias</Button>} />
          )
        ) : (
          <ul className={`adm-media-results is-${view}`}>
            {pageItems.map(asset => {
              const uses = usagesByAsset.get(asset.id) ?? [];
              const pages = [...new Set(uses.map(usage => pageLabel(usage.page_key)))];
              const where = pages.length ? pages[0] + (pages.length > 1 ? ` + ${pages.length - 1}` : "") :
                "Aucune page";
              return (
                <li key={asset.id} className={`adm-media-item ${bulkSelection.includes(asset.id) ? "is-checked" : ""}`}>
                  {asset.status === "active" && (
                    <label className="adm-media-check">
                      <input type="checkbox" aria-label={`Sélectionner ${asset.title}`}
                        disabled={bulkBusy} checked={bulkSelection.includes(asset.id)}
                        onChange={() => toggleBulkSelection(asset.id)} />
                    </label>
                  )}
                  <button type="button" className="adm-media-open" aria-label={`Ouvrir la fiche de ${asset.title}`}
                    disabled={bulkBusy} onClick={() => setSelectedId(asset.id)}>
                    <span className="adm-media-picture"><PageThumb asset={asset} /></span>
                    <span className="adm-media-text">
                      <strong title={asset.title}>{asset.title}</strong>
                      <span title={pages.join(", ") || where}>{asset.status === "active" ? where : formatDate(asset.archived_at || asset.updated_at)}</span>
                      {view === "list" && <small>{assetMeta(asset)}</small>}
                    </span>
                  </button>
                  <div className="adm-media-visibility">
                    <GallerySwitch asset={asset} disabled={bulkBusy || selectedOnPage.length > 0}
                      onToggle={() => void handleBulkGallery(!isInPublicGallery(asset), [asset.id])} />
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        {selectedOnPage.length > 0 && (
          <div className="adm-media-bulk" role="group" aria-label="Actions sur la sélection">
            <strong aria-live="polite">{selectedOnPage.length} sélectionné{selectedOnPage.length > 1 ? "s" : ""}</strong>
            {canAdd > 0 && <Button size="sm" variant="primary" icon={<Eye />} loading={bulkBusy}
              onClick={() => void handleBulkGallery(true, selectedOnPage.map(item => item.id))}>
              Ajouter à la galerie ({canAdd})
            </Button>}
            {canRemove > 0 && <Button size="sm" icon={<EyeOff />} loading={bulkBusy}
              onClick={() => void handleBulkGallery(false, selectedOnPage.map(item => item.id))}>
              Retirer de la galerie ({canRemove})
            </Button>}
            <Button size="sm" variant="ghost" disabled={bulkBusy} onClick={() => setBulkSelection([])}>Annuler</Button>
          </div>
        )}

        {pageCount > 1 && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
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
              {safePage} / {pageCount}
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
      />
    </div>
  );
}
