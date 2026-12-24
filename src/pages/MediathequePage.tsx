import { useEffect, useMemo, useState } from "react";
import { Image as ImageIcon, Video, FileText, Newspaper, LayoutGrid } from "lucide-react";
import PageTitle from "../components/layout/PageTitle";
import { useTextsStore } from "../content/store";
import {
  loadMediaLibrary,
  useMediaLibraryState,
  type MediaAsset,
} from "../content/mediaLibrary";
import { sanitizeMediaUrl } from "../security/url";

type MediaFilter = "all" | "photo" | "video" | "document" | "presse";

const FILTERS: { value: MediaFilter; icon: typeof ImageIcon; label: string }[] = [
  { value: "all", icon: LayoutGrid, label: "Tous les médias" },
  { value: "photo", icon: ImageIcon, label: "Galerie photos" },
  { value: "video", icon: Video, label: "Vidéos" },
  { value: "document", icon: FileText, label: "Documents officiels" },
  { value: "presse", icon: Newspaper, label: "Dossier de presse" },
];

type PublicMediaItem = {
  id?: string;
  title: string;
  type: string;
  src: string;
  date?: string;
  alt: string;
};

function PublicMediaCard({ item, index }: { item: PublicMediaItem; index: number }) {
  const [failed, setFailed] = useState(false);
  const safeSrc = sanitizeMediaUrl(item.src);

  if (failed || !safeSrc) return null;

  return (
    <a
      key={item.id || `${item.title}-${index}`}
      href={safeSrc}
      target="_blank"
      rel="noopener noreferrer"
      className="group relative aspect-[4/3] rounded overflow-hidden border border-ink-200"
    >
      <img
        src={safeSrc}
        alt={item.alt || item.title || ""}
        onError={() => setFailed(true)}
        className="w-full h-full object-cover group-hover:scale-105 transition duration-500"
      />
      <div className="absolute inset-0 bg-gradient-to-t from-primary-900/80 via-primary-900/0 to-transparent opacity-90" />
      <div className="absolute bottom-3 left-3 right-3 text-white">
        {item.date && <div className="text-xs opacity-80">{item.date}</div>}
        <h3 className="font-display font-bold text-sm leading-tight">{item.title}</h3>
      </div>
    </a>
  );
}

export default function MediathequePage() {
  const { texts } = useTextsStore();
  const library = useMediaLibraryState();
  const [filter, setFilter] = useState<MediaFilter>("all");

  useEffect(() => {
    void loadMediaLibrary();
  }, []);

  const items = useMemo(() => {
    const central = library.assets
      .filter((asset) => asset.status === "active")
      .map((asset: MediaAsset) => ({
        id: asset.id,
        title: asset.title,
        type: asset.kind,
        src: asset.url || asset.current?.public_url || "",
        date: new Date(asset.created_at).toLocaleDateString("fr-FR", {
          day: "2-digit",
          month: "long",
          year: "numeric",
        }),
        alt: asset.alt_text || asset.title,
      }));
    return central.filter((item) => {
      if (!sanitizeMediaUrl(item.src)) return false;
      return filter === "all" || item.type === filter;
    });
  }, [filter, library.assets]);

  return (
    <>
      <PageTitle
        eyebrow="Médiathèque"
        title={texts.mediatheque_page_title || "Médiathèque de l'EIFORCES"}
        subtitle={
          texts.mediatheque_page_subtitle ||
          "Photos, vidéos, cérémonies, reportages et documents officiels du quotidien d'Awaé."
        }
      />

      <section className="sec-pad">
        <div className="container-12">
          {/* Filters */}
          <div className="flex flex-wrap items-center gap-3 mb-10" role="group" aria-label="Filtrer les médias">
            {FILTERS.map(({ icon: Icon, label, value }) => {
              const active = filter === value;
              return (
                <button
                  key={value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setFilter(value)}
                  className={`flex items-center gap-2 px-4 py-2.5 rounded border text-sm font-medium transition ${
                    active
                      ? "bg-primary-800 text-white border-primary-800"
                      : "bg-white border-ink-200 hover:border-primary-300 hover:text-primary-700"
                  }`}
                >
                  <Icon className="w-4 h-4" /> {label}
                </button>
              );
            })}
          </div>

          <h2 className="font-display text-2xl font-bold text-ink-900 mb-6">
            {texts.mediatheque_gallery_title || "Galerie photos"}
          </h2>

          {items.length === 0 ? (
            <p className="text-sm text-ink-500 py-8">
              {texts.mediatheque_gallery_empty || "Aucun média publié pour le moment."}
            </p>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-3 gap-4">
              {items.map((item, i) => (
                <PublicMediaCard key={item.id || `${item.title}-${i}`} item={item} index={i} />
              ))}
            </div>
          )}
        </div>
      </section>
    </>
  );
}
