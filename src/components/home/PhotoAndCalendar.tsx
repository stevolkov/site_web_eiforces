import { useState } from "react";
import { ChevronLeft, ChevronRight, CalendarDays } from "lucide-react";
import { useHomeGalleryStore, useTextsStore } from "../../content/store";
import { sanitizeMediaUrl } from "../../security/url";
import { EDITORIAL_IMAGES } from "../../content/siteImages";

const FALLBACK_PHOTOS = [
  { src: EDITORIAL_IMAGES.gouvernanceTribune, caption: "Allocution officielle du Général de Brigade, Directeur Général de l'EIFORCES" },
  { src: EDITORIAL_IMAGES.jpoCooperationPresidium, caption: "Présidium et délégation d'officiers internationaux lors de la Journée Portes Ouvertes" },
  { src: EDITORIAL_IMAGES.formationsSalleCours, caption: "Stagiaires et auditeurs internationaux en session d'enseignement supérieur à l'EIFORCES" },
  { src: EDITORIAL_IMAGES.jpoCeremonieOfficiels, caption: "Cérémonie officielle et autorités au siège de l'EIFORCES" },
  { src: EDITORIAL_IMAGES.jpoAccueilFanfare, caption: "Accueil protocolaire et honneurs militaires lors des événements institutionnels" },
];

export default function PhotoAndCalendar() {
  const { gallery } = useHomeGalleryStore();
  const { texts } = useTextsStore();
  const stored = (gallery || [])
    .map((item: any) => ({ src: sanitizeMediaUrl(item.image), caption: item.caption || "" }))
    .filter((item: { src: string }) => Boolean(item.src));
  const PHOTOS = stored.length > 0 ? stored : FALLBACK_PHOTOS;
  const [i, setI] = useState(0);
  const activeIndex = i % PHOTOS.length;
  const next = () => setI((v) => (v + 1) % PHOTOS.length);
  const prev = () => setI((v) => (v - 1 + PHOTOS.length) % PHOTOS.length);

  return (
    <section className="bg-white sec-pad !py-10">
      <div className="container-12 grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-9 relative rounded-md overflow-hidden border border-blue-100 bg-white aspect-[4/3] sm:aspect-[16/9] lg:aspect-[16/7] shadow-sm">
          <img src={PHOTOS[activeIndex].src} alt={PHOTOS[activeIndex].caption} className="w-full h-full object-cover" />
          <div className="absolute inset-x-0 bottom-0 bg-blue-600/90 text-white text-sm px-4 py-2">
            {PHOTOS[activeIndex].caption}
          </div>
          <button
            onClick={prev}
            aria-label="Photo précédente"
            className="absolute left-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded bg-white/90 hover:bg-white text-blue-600 grid place-items-center"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <button
            onClick={next}
            aria-label="Photo suivante"
            className="absolute right-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded bg-white/90 hover:bg-white text-blue-600 grid place-items-center"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>

        <div className="lg:col-span-3">
          <div className="rounded-md border border-blue-100 bg-white overflow-hidden h-full shadow-sm">
            <div className="bg-blue-600 text-white px-4 py-3 font-display font-bold flex items-center gap-2">
              <CalendarDays className="w-4 h-4" /> {texts.home_photos_calendar_title || "Calendrier"}
            </div>
            <div className="p-4 text-sm text-black/60">
              {texts.home_photos_calendar_empty || "Aucun événement programmé actuellement."}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
