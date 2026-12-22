import { useEffect, useId, useState } from "react";
import { Link } from "react-router-dom";
import { ImageOff, Images, Search, X } from "lucide-react";
import { useMediaStore } from "../../content/store";
import { sanitizeMediaUrl } from "../../security/url";
import { Button, EmptyState, Modal } from "./ui";

type PickerPhoto = {
  title: string;
  url: string;
  date: string;
};

export function MediaPickerModal({
  open,
  onClose,
  onSelect,
}: {
  open: boolean;
  onClose: () => void;
  onSelect: (url: string) => void;
}) {
  const { media } = useMediaStore();
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (open) setQuery("");
  }, [open]);

  const photos: PickerPhoto[] = (media as Record<string, unknown>[])
    .filter((item) => item.type === "photo" || item.type === "image")
    .map((item) => ({
      title: String(item.title || item.name || "Sans titre"),
      url: sanitizeMediaUrl(item.src || item.url),
      date: String(item.date || ""),
    }))
    .filter((item) => Boolean(item.url));

  const search = query.trim().toLowerCase();
  const filtered = search ? photos.filter((photo) => photo.title.toLowerCase().includes(search)) : photos;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Choisir une image"
      description="Sélectionnez une image déjà présente dans la médiathèque du site."
      size="lg"
    >
      <div className="space-y-4">
        {photos.length > 0 && (
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Rechercher par titre…"
              aria-label="Rechercher une image dans la médiathèque"
              className="adm-input pl-9"
              data-autofocus
            />
          </div>
        )}

        {photos.length === 0 ? (
          <EmptyState
            compact
            icon={Images}
            title="Aucune image dans la médiathèque"
            description="Téléversez des images depuis la page Médiathèque, puis revenez ici pour les sélectionner."
            action={
              <Link to="/admin/medias" onClick={onClose} className="adm-btn adm-btn-secondary adm-btn-sm">
                Ouvrir la médiathèque
              </Link>
            }
          />
        ) : filtered.length === 0 ? (
          <div className="py-8 text-center">
            <p className="text-sm text-ink-600">Aucune image ne correspond à « {query.trim()} ».</p>
            <Button variant="ghost" size="sm" className="mt-2" onClick={() => setQuery("")}>
              Effacer la recherche
            </Button>
          </div>
        ) : (
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {filtered.map((photo, index) => (
              <li key={`${photo.url}-${index}`}>
                <button
                  type="button"
                  onClick={() => onSelect(photo.url)}
                  className="group block w-full overflow-hidden rounded-lg border border-[#e5e8ee] bg-white text-left transition hover:border-[#1739aa] hover:shadow-sm"
                  title={`Utiliser « ${photo.title} »`}
                >
                  <div className="aspect-[4/3] overflow-hidden bg-[#f6f7f9]">
                    <img
                      src={photo.url}
                      alt=""
                      loading="lazy"
                      className="h-full w-full object-cover transition duration-200 group-hover:scale-[1.02]"
                    />
                  </div>
                  <div className="p-2.5">
                    <p className="truncate text-[12.5px] font-medium text-ink-800">{photo.title}</p>
                    {photo.date && <p className="mt-0.5 truncate text-[11.5px] text-ink-500">{photo.date}</p>}
                  </div>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Modal>
  );
}

export function ImageField({
  label,
  value,
  onChange,
  hint,
  placeholder = "https://…",
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  hint?: string;
  placeholder?: string;
}) {
  const inputId = useId();
  const [pickerOpen, setPickerOpen] = useState(false);
  const [previewFailed, setPreviewFailed] = useState(false);
  const previewUrl = sanitizeMediaUrl(value);

  useEffect(() => {
    setPreviewFailed(false);
  }, [previewUrl]);

  return (
    <div className="adm-field">
      <label className="adm-label" htmlFor={inputId}>
        {label}
      </label>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
        <div className="flex h-20 w-full shrink-0 items-center justify-center overflow-hidden rounded-md border border-[#e5e8ee] bg-[#f6f7f9] sm:w-32">
          {previewUrl && !previewFailed ? (
            <img
              src={previewUrl}
              alt="Aperçu de l'image sélectionnée"
              className="h-full w-full object-cover"
              onError={() => setPreviewFailed(true)}
            />
          ) : (
            <div className="flex flex-col items-center gap-1 text-ink-400">
              <ImageOff className="h-5 w-5" aria-hidden="true" />
              <span className="text-[11px]">{previewUrl ? "Aperçu indisponible" : "Aucune image"}</span>
            </div>
          )}
        </div>

        <div className="min-w-0 flex-1 space-y-2">
          <input
            id={inputId}
            type="text"
            inputMode="url"
            value={value}
            onChange={(event) => onChange(event.target.value)}
            placeholder={placeholder}
            className="adm-input"
          />
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="secondary" icon={<Images />} onClick={() => setPickerOpen(true)}>
              Choisir dans la médiathèque
            </Button>
            {value && (
              <Button size="sm" variant="ghost" icon={<X />} onClick={() => onChange("")}>
                Retirer
              </Button>
            )}
          </div>
          {hint && <p className="adm-hint">{hint}</p>}
        </div>
      </div>

      <MediaPickerModal
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        onSelect={(url) => {
          onChange(url);
          setPickerOpen(false);
        }}
      />
    </div>
  );
}
