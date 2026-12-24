import { useEffect, useMemo, useState } from "react";
import { Image as ImageIcon, Video, FileText, Newspaper, LayoutGrid } from "lucide-react";
import PageTitle from "../components/layout/PageTitle";
import { useMediaStore, useTextsStore } from "../content/store";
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

export default function MediathequePage() {
  const { media } = useMediaStore();
  const { texts } = useTextsStore();
  const library = useMediaLibraryState();
  const [filter, setFilter] = useState<MediaFilter>("all");

  useEffect(() => {
    void loadMediaLibrary();
  }, []);

  const items = useMemo(() => {
    const legacy = (media || []) as {
      id?: string;
      title?: string;
      type?: string;
      src?: string;
      url?: string;
      date?: string;
    }[];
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
    const urls = new Set(
      central
        .map((item) => sanitizeMediaUrl(item.src))
        .filter(Boolean),
    );
    const combined = [
      ...central,
      ...legacy
        .filter((item) => {
          const url = sanitizeMediaUrl(item.src || item.url || "");
          return Boolean(url) && !urls.has(url);
        })
        .map((item) => ({
          id: item.id,
          title: item.title || "",
          type: item.type || "photo",
          src: item.src || item.url || "",
          date: item.date,
          alt: item.title || "",
        })),
    ];
    return combined.filter((item) => {
      if (!sanitizeMediaUrl(item.src)) return false;
      return filter === "all" || item.type === filter;
    });
  }, [filter, library.assets, media]);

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
              {items.map((g, i) => {
                const safeSrc = sanitizeMediaUrl(g.src);
                return (
                  <a
                    key={g.id || `${g.title}-${i}`}
                    href={safeSrc || "#"}
                    target={safeSrc ? "_blank" : undefined}
                    rel={safeSrc ? "noopener noreferrer" : undefined}
                    className="group relative aspect-[4/3] rounded overflow-hidden border border-ink-200"
                  >
                    {safeSrc ? (
                      <img src={safeSrc} alt={g.alt || g.title || ""} className="w-full h-full object-cover group-hover:scale-105 transition duration-500" />
                    ) : (
                      <div className="w-full h-full bg-ink-100" />
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-primary-900/80 via-primary-900/0 to-transparent opacity-90" />
                    <div className="absolute bottom-3 left-3 right-3 text-white">
                      {g.date && <div className="text-xs opacity-80">{g.date}</div>}
                      <h3 className="font-display font-bold text-sm leading-tight">{g.title}</h3>
                    </div>
                  </a>
                );
              })}
            </div>
          )}
        </div>
      </section>
    </>
  );
}
