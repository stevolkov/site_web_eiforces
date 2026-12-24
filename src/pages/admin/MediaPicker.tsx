import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type DragEvent,
} from "react";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FileText,
  ImageOff,
  Images,
  RotateCcw,
  Search,
  Upload,
  X,
} from "lucide-react";
import {
  assignMediaSlot,
  createMediaAsset,
  findAssetByUrl,
  focalPointToObjectPosition,
  formatMediaSize,
  getAssetUsages,
  isInPublicGallery,
  loadMediaLibrary,
  removeMediaSlot,
  restoreSlotFromHistory,
  updateMediaAsset,
  useMediaLibraryState,
  validateMediaFile,
  type MediaAsset,
  type MediaFocalPoint,
  type MediaHistoryEntry,
} from "../../content/mediaLibrary";
import { sanitizeMediaUrl } from "../../security/url";
import { Alert, Button, EmptyState, Modal, SelectField, TextField } from "./ui";

/* ─── Vignette avec repli ─────────────────────────────────────────────────── */

function PickerThumb({ src, alt, className = "h-full w-full object-cover" }: { src: string; alt: string; className?: string }) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div
        className="flex h-full w-full items-center justify-center bg-[#f6f7f9] text-ink-400"
        role="img"
        aria-label={alt || "Image indisponible"}
      >
        <ImageOff className="h-6 w-6" aria-hidden="true" />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

function kindLabel(asset: MediaAsset): string {
  if (asset.kind === "video") return "Vidéo";
  if (asset.kind === "document") return "Document";
  if (asset.kind === "presse") return "Coupure de presse";
  return "Image";
}

function dimensionsLabel(asset: MediaAsset): string {
  const width = asset.current?.width;
  const height = asset.current?.height;
  if (!width || !height) return "";
  return `${width} × ${height} px`;
}

/* ─── Sélecteur dans la médiathèque ───────────────────────────────────────── */

const PICKER_PAGE_SIZE = 12;

export function MediaPickerModal({
  open,
  onClose,
  onSelect,
  kind = "photo",
  title,
  description,
  selectedAssetId,
}: {
  open: boolean;
  onClose: () => void;
  onSelect: (asset: MediaAsset) => void;
  kind?: "photo" | "document";
  title?: string;
  description?: string;
  selectedAssetId?: string | null;
}) {
  const library = useMediaLibraryState();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const [page, setPage] = useState(1);

  useEffect(() => {
    if (open) {
      setQuery("");
      setCategory("all");
      setPage(1);
      void loadMediaLibrary(true);
    }
  }, [open]);

  useEffect(() => {
    setPage(1);
  }, [query, category, kind]);

  const assets = useMemo(() => {
    return library.assets
      .filter((asset) => asset.status === "active")
      .filter((asset) => (kind === "document" ? asset.kind === "document" : asset.kind === "photo" || asset.kind === "presse"))
      .filter((asset) => (category === "all" ? true : asset.category === category));
  }, [category, kind, library.assets]);

  const categories = useMemo(() => {
    const values = new Set<string>();
    library.assets
      .filter((asset) => asset.status === "active")
      .forEach((asset) => {
        if (asset.category) values.add(asset.category);
      });
    return Array.from(values).sort((a, b) => a.localeCompare(b, "fr"));
  }, [library.assets]);

  const search = query.trim().toLowerCase();
  const filtered = useMemo(() => {
    if (!search) return assets;
    return assets.filter((asset) =>
      [asset.title, asset.original_name, asset.alt_text, asset.caption, asset.category]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(search)),
    );
  }, [assets, search]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PICKER_PAGE_SIZE));
  const safePage = Math.min(page, pageCount);
  const pageItems = filtered.slice((safePage - 1) * PICKER_PAGE_SIZE, safePage * PICKER_PAGE_SIZE);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title || (kind === "document" ? "Choisir un document" : "Choisir une image")}
      description={
        description ||
        (kind === "document"
          ? "Sélectionnez un document PDF déjà présent dans la médiathèque du site."
          : "Sélectionnez une image déjà présente dans la médiathèque du site.")
      }
      size="xl"
    >
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_200px]">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Rechercher par titre, description…"
              aria-label="Rechercher dans la médiathèque"
              className="adm-input adm-input-search"
              data-autofocus
            />
          </div>
          <label className="sr-only" htmlFor="media-picker-category">
            Filtrer par catégorie
          </label>
          <select
            id="media-picker-category"
            className="adm-select"
            value={category}
            onChange={(event) => setCategory(event.target.value)}
          >
            <option value="all">Toutes les catégories</option>
            {categories.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </div>

        {library.loading && !library.ready ? (
          <p className="py-8 text-center text-[13px] text-ink-500">Chargement de la médiathèque…</p>
        ) : library.error ? (
          <Alert variant="error">{library.error}</Alert>
        ) : assets.length === 0 ? (
          <EmptyState
            compact
            icon={kind === "document" ? FileText : Images}
            title={kind === "document" ? "Aucun document dans la médiathèque" : "Aucune image dans la médiathèque"}
            description={
              kind === "document"
                ? "Importez d'abord un document PDF depuis le champ ci-dessous ou la page Médiathèque."
                : "Importez d'abord une image depuis le champ ci-contre ou la page Médiathèque."
            }
          />
        ) : filtered.length === 0 ? (
          <div className="py-8 text-center">
            <p className="text-sm text-ink-600">Aucun résultat ne correspond à votre recherche.</p>
            <Button variant="ghost" size="sm" className="mt-2" onClick={() => { setQuery(""); setCategory("all"); }}>
              Effacer les filtres
            </Button>
          </div>
        ) : (
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {pageItems.map((asset) => {
              const usages = getAssetUsages(library, asset.id).length;
              const selected = selectedAssetId === asset.id;
              return (
                <li key={asset.id}>
                  <button
                    type="button"
                    onClick={() => onSelect(asset)}
                    className={`group flex h-full w-full flex-col overflow-hidden rounded-lg border bg-white text-left transition hover:border-[#1739aa] hover:shadow-sm ${
                      selected ? "border-[#1739aa] ring-2 ring-[#cfdefd]" : "border-[#e5e8ee]"
                    }`}
                    title={`Utiliser « ${asset.title} »`}
                  >
                    <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#f6f7f9]">
                      {kind === "document" ? (
                        <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 text-ink-400">
                          <FileText className="h-8 w-8" aria-hidden="true" />
                          <span className="text-[11.5px]">PDF</span>
                        </div>
                      ) : (
                        <PickerThumb
                          src={asset.url || ""}
                          alt={asset.alt_text || asset.title}
                          className="h-full w-full object-cover transition duration-200 group-hover:scale-[1.02]"
                        />
                      )}
                      {selected && (
                        <span className="absolute right-2 top-2 inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#1739aa] text-white">
                          <Check className="h-3 w-3" aria-hidden="true" />
                        </span>
                      )}
                    </div>
                    <div className="flex flex-1 flex-col p-2.5">
                      <p className="truncate text-[12.5px] font-medium text-ink-800" title={asset.title}>
                        {asset.title}
                      </p>
                      <p className="mt-0.5 truncate text-[11.5px] text-ink-500">
                        {[kindLabel(asset), dimensionsLabel(asset), formatMediaSize(asset.current?.size_bytes)].filter(Boolean).join(" · ")}
                      </p>
                      <p className="mt-1 text-[11.5px] text-ink-400">
                        {usages > 0 ? `${usages} emplacement${usages > 1 ? "s" : ""}` : "Aucune page"}
                        {isInPublicGallery(asset) ? " · En galerie" : " · Hors galerie"}
                      </p>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        {pageCount > 1 && (
          <div className="flex items-center justify-between gap-2 border-t border-[#eef0f4] pt-3">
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
              Page {safePage} sur {pageCount} · {filtered.length} résultat{filtered.length > 1 ? "s" : ""}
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
      </div>
    </Modal>
  );
}

/* ─── Champ image visuel ──────────────────────────────────────────────────── */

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

function formatHistoryDate(value: string): string {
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

export function ImageField({
  label,
  value,
  onChange,
  hint,
  slotId,
  pageKey,
  slotLabel,
  recommendedSize = "1600 × 900 px (paysage 16:9)",
  previewAspect = "16 / 9",
  showMetadata = true,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  hint?: string;
  slotId: string;
  pageKey: string;
  slotLabel?: string;
  recommendedSize?: string;
  previewAspect?: string;
  showMetadata?: boolean;
}) {
  const library = useMediaLibraryState();
  const inputId = useId();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [metaError, setMetaError] = useState<string | null>(null);
  const [metaNotice, setMetaNotice] = useState<string | null>(null);
  const [metaSaving, setMetaSaving] = useState(false);
  const [altDraft, setAltDraft] = useState("");
  const [captionDraft, setCaptionDraft] = useState("");

  useEffect(() => {
    void loadMediaLibrary();
  }, []);

  const previewUrl = sanitizeMediaUrl(value);
  const asset = useMemo(() => findAssetByUrl(library.assets, value), [library.assets, value]);
  const usageCount = library.usages.filter((usage) => usage.slot_id === slotId).length;
  const entries = useMemo(
    () => library.history.filter((entry) => entry.slot_id === slotId).slice(0, 8),
    [library.history, slotId],
  );

  useEffect(() => {
    setAltDraft(asset?.alt_text || "");
    setCaptionDraft(asset?.caption || "");
    setMetaNotice(null);
    setMetaError(null);
  }, [asset?.id, asset?.alt_text, asset?.caption]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 4000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    if (!metaNotice) return;
    const timer = window.setTimeout(() => setMetaNotice(null), 3000);
    return () => window.clearTimeout(timer);
  }, [metaNotice]);

  const assignAsset = async (nextAsset: MediaAsset, successMessage: string) => {
    setBusy(true);
    setError(null);
    try {
      const url = nextAsset.url || nextAsset.current?.public_url || "";
      if (!url) throw new Error("Ce média ne contient aucun fichier disponible.");
      if (slotId) {
        const result = await assignMediaSlot({
          slotId,
          pageKey,
          slotLabel: slotLabel || label,
          assetId: nextAsset.id,
          previousUrlFallback: value || null,
          action: value ? "replace" : "assign",
        });
        onChange(result.url || url);
      } else {
        onChange(url);
      }
      setNotice(successMessage);
    } catch (err) {
      setError(err instanceof Error ? err.message : "La sélection de l'image a échoué. Réessayez.");
    } finally {
      setBusy(false);
    }
  };

  const handleFile = async (file: File | undefined) => {
    if (!file || busy) return;
    setError(null);
    setNotice(null);
    const validation = validateMediaFile(file);
    if (!validation.ok) {
      setError(validation.message);
      return;
    }
    if (validation.kind !== "photo") {
      setError("Ce champ attend une image. Formats acceptés : JPG, PNG, WEBP ou GIF.");
      return;
    }
    setBusy(true);
    try {
      const result = await createMediaAsset(file, {
        title: file.name.replace(/\.[^.]+$/, "").slice(0, 120),
        category: asset?.category || "editorial",
      });
      if (slotId) {
        const assigned = await assignMediaSlot({
          slotId,
          pageKey,
          slotLabel: slotLabel || label,
          assetId: result.asset.id,
          previousUrlFallback: value || null,
          action: value ? "replace" : "assign",
        });
        onChange(assigned.url || result.asset.url || "");
      } else {
        onChange(result.asset.url || "");
      }
      setNotice(
        result.duplicate
          ? "Cette image était déjà dans la bibliothèque : elle a été sélectionnée."
          : "Image importée dans la bibliothèque. Enregistrez la page pour publier ce choix.",
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "L'import de l'image a échoué. Vérifiez le fichier puis réessayez.");
    } finally {
      setBusy(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    setDragActive(false);
    if (busy) return;
    const files = event.dataTransfer?.files;
    if (files && files.length > 0) void handleFile(files[0]);
  };

  const handleRemove = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      if (slotId) {
        await removeMediaSlot(slotId, { pageKey, slotLabel: slotLabel || label, previousUrlFallback: value || null });
      }
      onChange("");
      setNotice("Image retirée. Enregistrez la page pour publier ce choix.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Le retrait de l'image a échoué.");
    } finally {
      setBusy(false);
    }
  };

  const handleRestore = async (entry: MediaHistoryEntry) => {
    if (busy || (!entry.previous_asset_id && !entry.previous_url)) return;
    setBusy(true);
    setError(null);
    try {
      const restored = await restoreSlotFromHistory(entry);
      onChange(restored.url || entry.url || "");
      setNotice("Image précédente rétablie. Enregistrez la page pour publier ce choix.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Le rétablissement de l'image a échoué.");
    } finally {
      setBusy(false);
    }
  };

  const saveMetadata = async (patch: {
    alt_text?: string | null;
    caption?: string | null;
    focal_point?: MediaFocalPoint;
  }) => {
    if (!asset) return;
    setMetaSaving(true);
    setMetaError(null);
    setMetaNotice(null);
    try {
      await updateMediaAsset(asset.id, patch);
      setMetaNotice("Informations de l'image enregistrées.");
    } catch (err) {
      setMetaError(err instanceof Error ? err.message : "L'enregistrement des informations a échoué.");
    } finally {
      setMetaSaving(false);
    }
  };

  return (
    <div className="adm-field">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <label className="adm-label" htmlFor={`${inputId}-picker`}>
          {label}
        </label>
        <span className="text-[11.5px] text-ink-500">Recommandé : {recommendedSize}</span>
      </div>

      <div
        className={`adm-imagefield ${dragActive ? "adm-imagefield-dragging" : ""}`}
        onDragEnter={(event) => {
          event.preventDefault();
          if (!busy) setDragActive(true);
        }}
        onDragOver={(event) => event.preventDefault()}
        onDragLeave={() => setDragActive(false)}
        onDrop={handleDrop}
      >
        <div
          className="adm-imagefield-preview"
          style={{ aspectRatio: previewAspect }}
          aria-busy={busy || undefined}
        >
          {previewUrl ? (
            <PickerThumb
              src={previewUrl}
              alt={asset?.alt_text || `Aperçu : ${label}`}
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 px-2 text-center text-ink-400">
              <ImageOff className="h-6 w-6" aria-hidden="true" />
              <span className="text-[12px]">Aucune image</span>
            </div>
          )}
          {busy && (
            <div className="absolute inset-0 flex items-center justify-center bg-white/70 text-[12px] font-medium text-ink-700">
              Traitement en cours…
            </div>
          )}
        </div>

        <div className="min-w-0 flex-1 space-y-2">
          <div className="min-w-0">
            <p className="truncate text-[13.5px] font-medium text-ink-900" title={asset?.title || previewUrl}>
              {asset ? asset.title : previewUrl ? "Image actuelle du site" : "Aucune image sélectionnée"}
            </p>
            <p className="mt-0.5 truncate text-[12px] text-ink-500">
              {asset
                ? [kindLabel(asset), dimensionsLabel(asset), formatMediaSize(asset.current?.size_bytes)]
                    .filter(Boolean)
                    .join(" · ")
                : previewUrl
                  ? "Image du site non centralisée dans la médiathèque"
                  : "Choisissez une image de la bibliothèque ou importez-en une nouvelle."}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              id={`${inputId}-picker`}
              size="sm"
              variant="secondary"
              icon={<Images />}
              onClick={() => setPickerOpen(true)}
              disabled={busy}
            >
              Choisir dans la bibliothèque
            </Button>
            <Button
              size="sm"
              variant="secondary"
              icon={<Upload />}
              loading={busy}
              onClick={() => fileInputRef.current?.click()}
            >
              {value ? "Remplacer l'image" : "Importer une image"}
            </Button>
            {value && (
              <Button size="sm" variant="ghost" icon={<X />} onClick={() => void handleRemove()} disabled={busy}>
                Retirer
              </Button>
            )}
          </div>

          <p className="adm-hint">
            Glissez-déposez une image dans l'aperçu, importez un fichier ou choisissez une image déjà présente.
            Formats acceptés : JPG, PNG, WEBP, GIF (20 Mo maximum).
          </p>
          {hint && <p className="adm-hint">{hint}</p>}

          <input
            ref={fileInputRef}
            type="file"
            accept=".jpg,.jpeg,.png,.webp,.gif,image/jpeg,image/png,image/webp,image/gif"
            className="sr-only"
            tabIndex={-1}
            aria-hidden="true"
            onChange={(event) => void handleFile(event.target.files?.[0])}
          />
        </div>
      </div>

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
      {usageCount > 0 && (
        <p className="adm-hint">Cette image est actuellement utilisée sur cet emplacement du site.</p>
      )}

      {asset && showMetadata && (
        <details className="adm-image-details">
          <summary>Texte alternatif, légende et cadrage de l'image</summary>
          <div className="mt-3 space-y-3">
            <TextField
              label="Texte alternatif (description pour l'accessibilité)"
              hint="Décrivez ce que montre l'image pour les visiteurs malvoyants. 500 caractères maximum."
              maxLength={500}
              value={altDraft}
              onChange={(event) => setAltDraft(event.target.value)}
              onBlur={() => {
                if ((asset.alt_text || "") === altDraft.trim()) return;
                void saveMetadata({ alt_text: altDraft.trim() || null });
              }}
            />
            <TextField
              label="Légende affichée sous l'image (facultatif)"
              maxLength={1000}
              value={captionDraft}
              onChange={(event) => setCaptionDraft(event.target.value)}
              onBlur={() => {
                if ((asset.caption || "") === captionDraft.trim()) return;
                void saveMetadata({ caption: captionDraft.trim() || null });
              }}
            />
            <SelectField
              label="Cadrage de l'image"
              hint="Zone de l'image à privilégier lorsque le cadre l'affiche en format réduit."
              value={asset.focal_point || "center"}
              options={FOCAL_OPTIONS}
              disabled={metaSaving}
              onChange={(event) => void saveMetadata({ focal_point: event.target.value as MediaFocalPoint })}
            />
            {metaError && (
              <Alert variant="error" onDismiss={() => setMetaError(null)}>
                {metaError}
              </Alert>
            )}
            {metaNotice && (
              <Alert variant="success" onDismiss={() => setMetaNotice(null)}>
                {metaNotice}
              </Alert>
            )}
          </div>
        </details>
      )}

      {entries.length > 0 && (
        <details className="adm-image-details">
          <summary>Historique de cet emplacement ({entries.length})</summary>
          <ul className="mt-3 space-y-2">
            {entries.map((entry) => {
              const entryAsset = entry.asset_id
                ? library.assets.find((item) => item.id === entry.asset_id)
                : null;
              const thumbUrl = sanitizeMediaUrl(entry.url || entryAsset?.url || "");
              return (
                <li
                  key={entry.id}
                  className="flex items-center gap-3 rounded-md border border-[#eef0f4] bg-white px-2.5 py-2"
                >
                  <div className="h-11 w-16 shrink-0 overflow-hidden rounded border border-[#e5e8ee] bg-[#f6f7f9]">
                    <PickerThumb src={thumbUrl} alt="" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[12.5px] font-medium text-ink-800">
                      {ACTION_LABELS[entry.action] || entry.action}
                      {entryAsset ? ` · ${entryAsset.title}` : ""}
                    </p>
                    <p className="text-[11.5px] text-ink-500">{formatHistoryDate(entry.created_at)}</p>
                  </div>
                  {entry.asset_id && entry.url && (
                    <Button
                      size="sm"
                      variant="secondary"
                      icon={<RotateCcw />}
                      disabled={busy}
                      onClick={() => void handleRestore(entry)}
                    >
                      Rétablir
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        </details>
      )}

      <MediaPickerModal
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        onSelect={(nextAsset) => {
          setPickerOpen(false);
          void assignAsset(
            nextAsset,
            "Image sélectionnée depuis la bibliothèque. Enregistrez la page pour publier ce choix.",
          );
        }}
        kind="photo"
        title={`Choisir une image — ${label}`}
        selectedAssetId={asset?.id ?? null}
      />
    </div>
  );
}

/* ─── Champ document PDF visuel ───────────────────────────────────────────── */

export function DocumentField({
  label,
  value,
  onChange,
  hint,
  slotId,
  pageKey,
  slotLabel,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  hint?: string;
  slotId?: string;
  pageKey?: string;
  slotLabel?: string;
}) {
  const library = useMediaLibraryState();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    void loadMediaLibrary();
  }, []);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 4000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const safeUrl = sanitizeMediaUrl(value);
  const asset = useMemo(() => findAssetByUrl(library.assets, value), [library.assets, value]);

  const choose = async (nextAsset: MediaAsset, message: string) => {
    setBusy(true);
    setError(null);
    try {
      const url = nextAsset.url || nextAsset.current?.public_url || "";
      if (!url) throw new Error("Ce document ne contient aucun fichier disponible.");
      if (slotId) {
        const assigned = await assignMediaSlot({
          slotId,
          pageKey,
          slotLabel: slotLabel || label,
          assetId: nextAsset.id,
          previousUrlFallback: value || null,
          action: value ? "replace" : "assign",
        });
        onChange(assigned.url || url);
      } else {
        onChange(url);
      }
      setNotice(message);
    } catch (err) {
      setError(err instanceof Error ? err.message : "La sélection du document a échoué.");
    } finally {
      setBusy(false);
    }
  };

  const handleFile = async (file: File | undefined) => {
    if (!file || busy) return;
    setError(null);
    setNotice(null);
    const validation = validateMediaFile(file);
    if (!validation.ok) {
      setError(validation.message);
      return;
    }
    if (validation.kind !== "document") {
      setError("Ce champ attend un document PDF.");
      return;
    }
    setBusy(true);
    try {
      const result = await createMediaAsset(file, {
        title: file.name.replace(/\.[^.]+$/, "").slice(0, 120),
        category: "document",
        kind: "document",
      });
      if (slotId) {
        const assigned = await assignMediaSlot({
          slotId,
          pageKey,
          slotLabel: slotLabel || label,
          assetId: result.asset.id,
          previousUrlFallback: value || null,
          action: value ? "replace" : "assign",
        });
        onChange(assigned.url || result.asset.url || "");
      } else {
        onChange(result.asset.url || "");
      }
      setNotice(
        result.duplicate
          ? "Ce document était déjà dans la bibliothèque : il a été sélectionné."
          : "Document importé dans la bibliothèque. Enregistrez la page pour publier ce choix.",
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "L'import du document a échoué.");
    } finally {
      setBusy(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const remove = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      if (slotId) {
        await removeMediaSlot(slotId, { pageKey, slotLabel: slotLabel || label, previousUrlFallback: value || null });
      }
      onChange("");
      setNotice("Document retiré. Enregistrez la page pour publier ce choix.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Le retrait du document a échoué.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="adm-field">
      <span className="adm-label">{label}</span>
      <div className="adm-docfield">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-[#e5e8ee] bg-[#f6f7f9] text-[#525a74]">
          <FileText className="h-5 w-5" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13.5px] font-medium text-ink-900">
            {asset?.title || (safeUrl ? "Document du site" : "Aucun document sélectionné")}
          </p>
          <p className="mt-0.5 truncate text-[12px] text-ink-500">
            {asset
              ? [asset.current?.mime_type || "PDF", formatMediaSize(asset.current?.size_bytes)].filter(Boolean).join(" · ")
              : safeUrl
                ? "Document PDF téléchargeable"
                : "Choisissez un PDF dans la bibliothèque ou importez-en un nouveau."}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {safeUrl && (
            <a href={safeUrl} target="_blank" rel="noopener noreferrer" className="adm-btn adm-btn-secondary adm-btn-sm">
              <ExternalLink aria-hidden="true" />
              <span>Voir</span>
            </a>
          )}
          <Button size="sm" variant="secondary" icon={<FileText />} onClick={() => setPickerOpen(true)} disabled={busy}>
            Choisir dans la bibliothèque
          </Button>
          <Button
            size="sm"
            variant="secondary"
            icon={<Upload />}
            loading={busy}
            onClick={() => fileInputRef.current?.click()}
          >
            {value ? "Remplacer le PDF" : "Importer un PDF"}
          </Button>
          {value && (
            <Button size="sm" variant="ghost" icon={<X />} onClick={() => void remove()} disabled={busy}>
              Retirer
            </Button>
          )}
        </div>
        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf,application/pdf"
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(event) => void handleFile(event.target.files?.[0])}
        />
      </div>
      {hint && <p className="adm-hint">{hint}</p>}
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
      <MediaPickerModal
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        onSelect={(nextAsset) => {
          setPickerOpen(false);
          void choose(nextAsset, "Document sélectionné. Enregistrez la page pour publier ce choix.");
        }}
        kind="document"
        title={`Choisir un document — ${label}`}
        selectedAssetId={asset?.id ?? null}
      />
    </div>
  );
}

// Ré-export conservé pour compatibilité avec les éventuels imports existants.
export { focalPointToObjectPosition };
