import { useCallback, useEffect, useState } from "react";
import {
  NEWS, FORMATIONS, CONCOURS, STATS, RECHERCHE, COOPERATION,
  MISSIONS, VIGIE_ISSUES, NOTES, SITE, DIRECTION, PARTNERS, INFRA,
  NAV, TIMELINE,
} from "./site";
import { isSupabaseConfigured, supabase } from "../lib/supabase";

// ─── Core persistence helpers (Supabase + cache mémoire) ─────────────────────

export const STORE_EVENT = "eiforces_store_update";
const LOCAL_PREFIX = "eiforces_db_";

// Clés stockées dans la table public.site_content.
export const CONTENT_KEYS = [
  "news", "publications", "formations", "concours", "stats", "vigie", "notes",
  "missions", "cooperation", "infra", "texts", "partners", "media", "documents",
  "navigation", "timeline", "formations_fondamental", "formations_thematique",
  "home_gallery", "home_videos", "quick_links", "home_pillars",
  "org_board", "org_units",
] as const;

type ContentKey = (typeof CONTENT_KEYS)[number];

const cache = new Map<string, unknown>();
const updatedAtCache = new Map<string, string>();
const updatedByCache = new Map<string, string | null>();

export function getContentMeta(key: string): { updatedAt: string | null; updatedBy: string | null } {
  return {
    updatedAt: updatedAtCache.get(key) ?? null,
    updatedBy: updatedByCache.get(key) ?? null,
  };
}

export type ContentRevision = {
  id: number;
  content_key: string;
  created_at: string;
  created_by: string | null;
  author_name: string | null;
  author_email: string | null;
};

export async function loadContentRevisions(limit = 40): Promise<ContentRevision[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from("site_content_revisions")
    .select("id,content_key,created_at,created_by")
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as Omit<ContentRevision, "author_name" | "author_email">[];
  const authorIds = Array.from(new Set(rows.map((row) => row.created_by).filter(Boolean))) as string[];
  const authors = new Map<string, { name: string | null; email: string | null }>();
  if (authorIds.length > 0) {
    const { data: profiles } = await supabase
      .from("profiles")
      .select("id,username,email")
      .in("id", authorIds);
    (profiles ?? []).forEach((profile: { id: string; username?: string | null; email?: string | null }) => {
      authors.set(profile.id, {
        name: profile.username || null,
        email: profile.email || null,
      });
    });
  }
  return rows.map((row) => ({
    ...row,
    author_name: row.created_by ? authors.get(row.created_by)?.name ?? null : null,
    author_email: row.created_by ? authors.get(row.created_by)?.email ?? null : null,
  }));
}

export type StoreStatus = {
  loading: boolean;
  ready: boolean;
  error: string | null;
  localMode: boolean;
  lastSaveError: string | null;
};

let status: StoreStatus = {
  loading: false,
  ready: false,
  error: null,
  localMode: !isSupabaseConfigured,
  lastSaveError: null,
};

let loadPromise: Promise<void> | null = null;
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((listener) => listener());
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(STORE_EVENT));
  }
}

export function subscribeStore(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getStoreStatus(): StoreStatus {
  return status;
}

function patchStatus(patch: Partial<StoreStatus>) {
  status = { ...status, ...patch };
  emit();
}

export function clearSaveError() {
  if (status.lastSaveError) patchStatus({ lastSaveError: null });
}

export function getStoredData<T>(key: string, defaultData: T): T {
  let value: unknown = cache.has(key) ? cache.get(key) : undefined;
  if (value === undefined && !isSupabaseConfigured && typeof localStorage !== "undefined") {
    try {
      const saved = localStorage.getItem(`${LOCAL_PREFIX}${key}`);
      if (saved) value = JSON.parse(saved);
    } catch {
      value = undefined;
    }
  }
  if (value === undefined) return defaultData;
  if (Array.isArray(defaultData) && !Array.isArray(value)) return defaultData;
  if (
    defaultData !== null && typeof defaultData === "object" && !Array.isArray(defaultData) &&
    (value === null || typeof value !== "object" || Array.isArray(value))
  ) {
    return defaultData;
  }
  return value as T;
}

/**
 * Charge tous les contenus depuis Supabase dans le cache mémoire.
 * En l'absence de configuration Supabase, le site reste sur les contenus statiques.
 */
export async function loadAllContent(force = false): Promise<void> {
  if (!supabase) {
    if (!status.ready) patchStatus({ loading: false, ready: true, error: null, localMode: true });
    return;
  }
  if (loadPromise && !force) return loadPromise;

  patchStatus({ loading: true, error: null });
  loadPromise = (async () => {
    try {
      const { data, error } = await supabase
        .from("site_content")
        .select("key,data,updated_at,updated_by");
      if (error) throw error;
      cache.clear();
      updatedAtCache.clear();
      updatedByCache.clear();
      (data ?? []).forEach((row: { key: string; data: unknown; updated_at?: string; updated_by?: string | null }) => {
        cache.set(row.key, row.data);
        if (row.updated_at) updatedAtCache.set(row.key, row.updated_at);
        updatedByCache.set(row.key, row.updated_by ?? null);
      });
      patchStatus({ loading: false, ready: true, error: null, localMode: false });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Erreur de chargement du contenu Supabase.";
      patchStatus({ loading: false, ready: false, error: message, localMode: false });
    } finally {
      loadPromise = null;
    }
  })();
  return loadPromise;
}

/**
 * Enregistre une section dans Supabase (ou en local si Supabase n'est pas configuré).
 * Retourne true en cas de succès ; false en cas d'échec (lastSaveError renseigné).
 */
export async function saveStoredData(key: string, data: unknown): Promise<boolean> {
  const hadPrevious = cache.has(key);
  const previous = cache.get(key);
  cache.set(key, data);

  if (!supabase) {
    try {
      if (typeof localStorage !== "undefined") {
        localStorage.setItem(`${LOCAL_PREFIX}${key}`, JSON.stringify(data));
      }
      patchStatus({ lastSaveError: null });
      emit();
      return true;
    } catch {
      if (hadPrevious) cache.set(key, previous);
      else cache.delete(key);
      patchStatus({ lastSaveError: "Stockage local indisponible." });
      emit();
      return false;
    }
  }

  emit();
  try {
    // Contrôle de concurrence : si un autre utilisateur a enregistré depuis notre dernier chargement,
    // on refuse l'écrasement silencieux et on conserve le brouillon local.
    const { data: currentRow, error: readError } = await supabase
      .from("site_content")
      .select("updated_at")
      .eq("key", key)
      .maybeSingle();
    if (readError) throw new Error(readError.message);
    const knownUpdatedAt = updatedAtCache.get(key);
    if (currentRow?.updated_at && knownUpdatedAt && currentRow.updated_at !== knownUpdatedAt) {
      throw new Error(
        "Ce contenu a été modifié par un autre utilisateur depuis son ouverture. Rechargez la page pour récupérer la dernière version avant d'enregistrer.",
      );
    }

    let currentUserId: string | null = null;
    try {
      const { data: userData } = await supabase.auth.getUser();
      currentUserId = userData.user?.id ?? null;
    } catch {
      currentUserId = null;
    }

    const { data: savedRow, error } = await supabase
      .from("site_content")
      .upsert({ key, data, updated_by: currentUserId }, { onConflict: "key" })
      .select("key,updated_at")
      .single();
    if (error) throw new Error(error.message);
    if (!savedRow) throw new Error("Le serveur n'a pas confirmé l'enregistrement.");
    if (savedRow.updated_at) updatedAtCache.set(key, savedRow.updated_at);
    updatedByCache.set(key, currentUserId);

    // Relecture de confirmation : l'état « enregistré » n'est jamais affiché sans données relues du serveur.
    const { data: verifyRow, error: verifyError } = await supabase
      .from("site_content")
      .select("key")
      .eq("key", key)
      .maybeSingle();
    if (verifyError || !verifyRow) {
      throw new Error("Le serveur n'a pas confirmé l'enregistrement.");
    }

    patchStatus({ lastSaveError: null });
    emit();
    return true;
  } catch (err) {
    if (hadPrevious) cache.set(key, previous);
    else cache.delete(key);
    const detail = err instanceof Error ? err.message : "erreur inconnue";
    const isSessionIssue = /jwt|expired|not authenticated|refresh token|session/i.test(detail);
    patchStatus({
      lastSaveError: isSessionIssue
        ? "Votre session a expiré : reconnectez-vous pour enregistrer vos modifications (elles restent affichées à l'écran)."
        : `Échec de l'enregistrement « ${key} » : ${detail}`,
    });
    emit();
    return false;
  }
}

export async function resetAllContent(): Promise<boolean> {
  if (!supabase) {
    try {
      if (typeof localStorage !== "undefined") {
        CONTENT_KEYS.forEach((key) => localStorage.removeItem(`${LOCAL_PREFIX}${key}`));
      }
      cache.clear();
      patchStatus({ lastSaveError: null });
      emit();
      return true;
    } catch {
      patchStatus({ lastSaveError: "Impossible de réinitialiser le stockage local." });
      return false;
    }
  }

  try {
    const { error } = await supabase.from("site_content").delete().neq("key", "");
    if (error) throw new Error(error.message);
    cache.clear();
    updatedAtCache.clear();
    patchStatus({ lastSaveError: null });
    emit();
    return true;
  } catch (err) {
    const detail = err instanceof Error ? err.message : "erreur inconnue";
    patchStatus({ lastSaveError: `Échec de la réinitialisation : ${detail}` });
    return false;
  }
}

function persist(key: string, data: unknown): Promise<boolean> {
  return saveStoredData(key, data);
}

function useStoreValue<T>(key: string, defaultData: T): T {
  const read = useCallback(() => getStoredData(key, defaultData), [key, defaultData]);
  const [value, setValue] = useState<T>(read);

  useEffect(() => {
    const refresh = () => setValue(getStoredData(key, defaultData));
    listeners.add(refresh);
    if (typeof window !== "undefined") {
      window.addEventListener(STORE_EVENT, refresh);
      window.addEventListener("storage", refresh);
    }
    refresh();
    return () => {
      listeners.delete(refresh);
      if (typeof window !== "undefined") {
        window.removeEventListener(STORE_EVENT, refresh);
        window.removeEventListener("storage", refresh);
      }
    };
  }, [key, defaultData, read]);

  return value;
}

export function useContentStatus(): StoreStatus {
  const [value, setValue] = useState<StoreStatus>(getStoreStatus);
  useEffect(() => {
    const refresh = () => setValue(getStoreStatus());
    return subscribeStore(refresh);
  }, []);
  return value;
}

// ─── Dynamic list stores ──────────────────────────────────────────────────────

export function useNewsStore() {
  const news = useStoreValue<any[]>("news", NEWS);
  return { news, saveNews: (d: any[]) => persist("news", d) };
}

export function usePublicationsStore() {
  const publications = useStoreValue<any[]>("publications", RECHERCHE.publications);
  return { publications, savePublications: (d: any[]) => persist("publications", d) };
}

export function useFormationsStore() {
  const formations = useStoreValue<any[]>("formations", FORMATIONS.superieur);
  return { formations, saveFormations: (d: any[]) => persist("formations", d) };
}

export function useConcoursStore() {
  const concours = useStoreValue<any[]>("concours", CONCOURS);
  return { concours, saveConcours: (d: any[]) => persist("concours", d) };
}

export function useStatsStore() {
  const stats = useStoreValue<any[]>("stats", STATS);
  return { stats, saveStats: (d: any[]) => persist("stats", d) };
}

export function useVigieStore() {
  const vigie = useStoreValue<any[]>("vigie", VIGIE_ISSUES);
  return { vigie, saveVigie: (d: any[]) => persist("vigie", d) };
}

export function useNotesStore() {
  const notes = useStoreValue<any[]>("notes", NOTES);
  return { notes, saveNotes: (d: any[]) => persist("notes", d) };
}

export function usePartnersStore() {
  const partners = useStoreValue<any[]>("partners", PARTNERS);
  return { partners, savePartners: (d: any[]) => persist("partners", d) };
}

export function useMissionsStore() {
  const missions = useStoreValue<any>("missions", MISSIONS);
  return { missions, saveMissions: (d: any) => persist("missions", d) };
}

export function useCooperationStore() {
  const cooperation = useStoreValue<any>("cooperation", COOPERATION);
  return { cooperation, saveCooperation: (d: any) => persist("cooperation", d) };
}

export function useInfraStore() {
  const infra = useStoreValue<any[]>("infra", INFRA);
  return { infra, saveInfra: (d: any[]) => persist("infra", d) };
}

const DEFAULT_MEDIA = [
  { type: "photo", title: "Cérémonie officielle — Promotion BESS 10", date: "Campus d'Awaé", src: "/images/stages/bess10.jpg" },
  { type: "photo", title: "Promotions BESS 12 & DEMFS 15", date: "2025-2026", src: "/images/stages/bess12-demfs15/DSC_1093.JPG" },
  { type: "photo", title: "Stage SCUS 7 — Formation au commandement", date: "Session 2025", src: "/images/stages/scus7/DSC_0142.JPG" },
  { type: "photo", title: "Exercice pratique de conduite 4x4 tout-terrain", date: "BESS 12", src: "/images/stages/4x4-bess-12/DSC_0006.JPG" },
  { type: "photo", title: "Promotion BESS 9 — Photo officielle", date: "2022-2023", src: "/images/stages/bess9.jpg" },
  { type: "photo", title: "Promotion BESS 8 — Photo de promotion", date: "2021-2022", src: "/images/stages/bess8.jpg" },
];

export function useMediaStore() {
  const media = useStoreValue<any[]>("media", DEFAULT_MEDIA);
  return { media, saveMedia: (d: any[]) => persist("media", d) };
}

const DEFAULT_DOCUMENTS = [
  { id: "decret-2008", category: "officiel", type: "Décret", label: "Décret n° 2008/179 du 22 mai 2008 (création)", url: "" },
  { id: "decret-2012", category: "officiel", type: "Décret", label: "Décret n° 2012/307 du 25 juin 2012 (extension)", url: "" },
  { id: "statut-personnel", category: "officiel", type: "Texte", label: "Statut du personnel", url: "" },
  { id: "reglement-interieur", category: "officiel", type: "Texte", label: "Règlement intérieur", url: "" },
  {
    id: "fiche-bess-2026",
    category: "formation",
    type: "PDF (1.4 Mo)",
    label: "Fiche d'Information — Stage BESS 2026",
    description: "Modalités complètes d'admission et prérequis pour le Brevet d'Études Supérieures de Sécurité.",
    url: "",
  },
  {
    id: "memento-ordre-public",
    category: "formation",
    type: "PDF (2.1 Mo)",
    label: "Mémo de préparation — Ordre public",
    description: "Guide méthodologique officiel de préparation aux tests d'entrée des pôles spécialisés.",
    url: "",
  },
];

export function useDocumentsStore() {
  const documents = useStoreValue<any[]>("documents", DEFAULT_DOCUMENTS);
  return { documents, saveDocuments: (d: any[]) => persist("documents", d) };
}

const DEFAULT_NAVIGATION = NAV;
const DEFAULT_TIMELINE = TIMELINE;
const DEFAULT_FORMATIONS_FONDAMENTAL = FORMATIONS.fondamental;
const DEFAULT_FORMATIONS_THEMATIQUE = FORMATIONS.thematique;
const DEFAULT_HOME_GALLERY = [
  { id: "gallery-1", image: "/images/gouvernance/general_tribune_eiforces.jpg", caption: "Allocution officielle du Général de Brigade, Directeur Général de l'EIFORCES" },
  { id: "gallery-2", image: "/images/jpo/cooperation_presidium.jpg", caption: "Présidium et délégation d'officiers internationaux lors de la Journée Portes Ouvertes" },
  { id: "gallery-3", image: "/images/formations/salle_cours_stagiaires.jpg", caption: "Stagiaires et auditeurs internationaux en session d'enseignement supérieur à l'EIFORCES" },
  { id: "gallery-4", image: "/images/jpo/ceremonie_officiels.jpg", caption: "Cérémonie officielle et autorités au siège de l'EIFORCES" },
  { id: "gallery-5", image: "/images/jpo/jpo_accueil_fanfare.jpg", caption: "Accueil protocolaire et honneurs militaires lors des événements institutionnels" },
];
const DEFAULT_HOME_VIDEOS = [
  { id: "video-1", title: "Cérémonie de fin de stages BESS", image: "/images/actualites/ceremonie.jpg", url: "" },
  { id: "video-2", title: "Formation pratique Conduite 4x4", image: "/images/actualites/formation.jpg", url: "" },
  { id: "video-3", title: "Stage SCUS 7 — Module tactique", image: "/images/actualites/evenement.jpg", url: "" },
  { id: "video-4", title: "Instruction sur le campus d'Awaé", image: "/images/actualites/gouvernance.jpg", url: "" },
];
const DEFAULT_QUICK_LINKS = [
  {
    id: "links-1",
    title: "Formations",
    links: [
      { label: "Enseignement fondamental", href: "/formations#fondamental" },
      { label: "Enseignement supérieur", href: "/formations#superieur" },
      { label: "Enseignement thématique", href: "/formations#thematique" },
    ],
  },
  {
    id: "links-2",
    title: "Coopération",
    links: [
      { label: "Partenariats bilatéraux", href: "/cooperation#bilaterale" },
      { label: "Partenariats multilatéraux", href: "/cooperation#multilaterale" },
      { label: "Autres partenariats", href: "/cooperation#autres" },
    ],
  },
  {
    id: "links-3",
    title: "Services en ligne",
    links: [
      { label: "Bibliothèque virtuelle", href: "/mediatheque" },
      { label: "Forum", href: "/forum" },
      { label: "Conseils pratiques", href: "/publications" },
    ],
  },
];
const DEFAULT_HOME_PILLARS = [
  { id: "pillar-1", icon: "shield", num: "01", tag: "Axe Stratégique", title: "Stabilité régionale & Prévention des conflits", desc: "Contribuer au renforcement opérationnel des capacités africaines de maintien de la paix par une formation interdisciplinaire exigeante." },
  { id: "pillar-2", icon: "scale", num: "02", tag: "Doctrine & Normes", title: "Gouvernance sécuritaire & État de droit", desc: "Améliorer les doctrines d'emploi et l'encadrement juridique des forces de sécurité dans les contextes de crises complexes." },
  { id: "pillar-3", icon: "users", num: "03", tag: "Standardisation", title: "Standards interarmées & Interopérabilité ONU/UA", desc: "Harmoniser les procédures tactiques au sein des contingents de Police, Gendarmerie et composantes civiles avant leur déploiement." },
];
const DEFAULT_ORG_BOARD = DIRECTION.board;

export function useNavigationStore() {
  const navigation = useStoreValue<any[]>("navigation", DEFAULT_NAVIGATION);
  return { navigation, saveNavigation: (d: any[]) => persist("navigation", d) };
}
export function useTimelineStore() {
  const timeline = useStoreValue<any[]>("timeline", DEFAULT_TIMELINE);
  return { timeline, saveTimeline: (d: any[]) => persist("timeline", d) };
}
export function useFormationsFondamentalStore() {
  const fondamental = useStoreValue<any>("formations_fondamental", DEFAULT_FORMATIONS_FONDAMENTAL);
  return { fondamental, saveFondamental: (d: any) => persist("formations_fondamental", d) };
}
export function useFormationsThematiqueStore() {
  const thematique = useStoreValue<any[]>("formations_thematique", DEFAULT_FORMATIONS_THEMATIQUE);
  return { thematique, saveThematique: (d: any[]) => persist("formations_thematique", d) };
}
export function useHomeGalleryStore() {
  const gallery = useStoreValue<any[]>("home_gallery", DEFAULT_HOME_GALLERY);
  return { gallery, saveGallery: (d: any[]) => persist("home_gallery", d) };
}
export function useHomeVideosStore() {
  const videos = useStoreValue<any[]>("home_videos", DEFAULT_HOME_VIDEOS);
  return { videos, saveVideos: (d: any[]) => persist("home_videos", d) };
}
export function useQuickLinksStore() {
  const quickLinks = useStoreValue<any[]>("quick_links", DEFAULT_QUICK_LINKS);
  return { quickLinks, saveQuickLinks: (d: any[]) => persist("quick_links", d) };
}
export function useHomePillarsStore() {
  const pillars = useStoreValue<any[]>("home_pillars", DEFAULT_HOME_PILLARS);
  return { pillars, savePillars: (d: any[]) => persist("home_pillars", d) };
}
export function useOrgBoardStore() {
  const orgBoard = useStoreValue<any[]>("org_board", DEFAULT_ORG_BOARD);
  return { orgBoard, saveOrgBoard: (d: any[]) => persist("org_board", d) };
}

// ─── Texts/config stores ──────────────────────────────────────────────────────

const DEFAULT_TEXTS: Record<string, string> = {
  // Accueil — Hero
  hero_title: 'Sécurité, paix & gouvernance stratégique en Afrique.',
  hero_subtitle: 'Établissement inter-États d\'enseignement supérieur, pôle d\'excellence CEEAC et UA. Formations d\'officiers, de policiers et séminaires de haut niveau.',

  // Accueil — DG
  dg_word: 'Faire rayonner l\'EIFORCES au-delà des frontières, au service d\'une Afrique en paix.',
  dg_name: 'BITOTE André Patrice',
  dg_grade: 'Général de brigade',
  dg_title: 'DG de l\'EIFORCES',
  dg_photo: '/images/gouvernance/dg_gb_eiforces.jpg',

  // Accueil — Sections éditoriales
  missions_section_title: 'Trois diplômes pour le commandement opérationnel & stratégique.',
  missions_section_desc: 'Du niveau tactique jusqu\'à la conduite stratégique des crises, l\'EIFORCES prépare les cadres supérieurs militaires, de gendarmerie, de police et civils aux plus hautes responsabilités.',
  crd_section_title: 'Le CRD — veille stratégique & production académique.',
  crd_section_desc: RECHERCHE.crd.desc,

  // Page Organisation
  org_title: 'Organisation',
  org_subtitle: 'La gouvernance de l\'EIFORCES reflète son statut d\'Établissement Public Administratif sous tutelle du Ministère de la Défense.',
  org_intro: 'L\'École Internationale des Forces de Sécurité est un Établissement Public Administratif de droit camerounais, créé par décret présidentiel n° 2008/179 du 22 mai 2008, doté de la personnalité juridique et de l\'autonomie financière. Elle est rattachée au Ministère de la Défense, qui en préside également le Conseil d\'Administration.',
  dg_full_name: DIRECTION.dg.name,
  dga_name: DIRECTION.dga.name,
  dga_role: DIRECTION.dga.role,
  studies_name: DIRECTION.studies.name,
  studies_role: DIRECTION.studies.role,

  // Coordonnées
  contact_address: SITE.contact.address,
  contact_campus: SITE.contact.campus,
  contact_phone: SITE.contact.phone,
  contact_email: SITE.contact.email,
  contact_email2: SITE.contact.emailCandidatures,

  // Page Missions
  missions_page_title: 'Missions et objectifs',
  missions_page_subtitle: 'Former, entraîner, recycler, perfectionner, rechercher : l\'EIFORCES, une école à cinq missions.',
  missions_tasks_raw: MISSIONS.tasks.join('\n'),
  missions_pillars_raw: JSON.stringify(MISSIONS.pillars),

  // Page Formations
  formations_page_title: 'Formations & Enseignement Supérieur',
  formations_page_subtitle: 'Du commandement d\'unité tactique à la conduite stratégique des crises, préparez votre haut commandement au sein des forces de sécurité.',

  // Page Coopération
  cooperation_page_title: 'Coopérations & partenariats',
  cooperation_page_subtitle: 'L\'EIFORCES tisse un réseau dense de partenariats bilatéraux et multilatéraux au service de la sécurité en Afrique.',

  // Page Recherche
  recherche_page_title: 'Recherche',
  recherche_page_subtitle: 'Veille stratégique, études prospectives et publications scientifiques sur la sécurité et les opérations de soutien à la paix.',
  crd_name: RECHERCHE.crd.name,
  crd_short: RECHERCHE.crd.short,
  crd_desc: RECHERCHE.crd.desc,
  crd_axes_raw: RECHERCHE.crd.axes.join('\n'),
  recherche_themes_raw: RECHERCHE.themes.join('\n'),

  // Page Concours
  concours_page_title: 'Concours & recrutements',
  concours_page_subtitle: 'Préparez votre candidature aux cycles BESS, DEMFS et SCUS. Tous les communiqués officiels, dates et modalités.',

  // Page Actualités
  actualites_page_title: "L'EIFORCES en mouvement",
  actualites_page_subtitle: 'Toutes les dernières nouvelles, programmes, cérémonies et partenariats de l\'École Internationale des Forces de Sécurité.',

  // Page Contact
  contact_page_title: 'Contactez l\'EIFORCES',
  contact_page_subtitle: 'Notre équipe est disponible pour répondre à vos demandes d\'information et candidatures.',

  // Infos générales / SEO
  site_name: SITE.name,
  site_full_name: SITE.fullName,
  site_slogan: SITE.slogan,
  site_description: SITE.description,
  site_decree: SITE.decree,
  social_facebook: SITE.social.facebook,
  social_youtube: "",
  social_linkedin: "",
  contact_phone_alt: SITE.contact.phoneAlt,
  contact_po_box: SITE.contact.poBox,

  // En-tête / pied de page
  header_address_line: "Siège : Yaoundé · Campus d'Awaé, Cameroun",
  header_contact_cta: "Nous contacter",
  header_search_placeholder: "Rechercher une formation, une publication, un communiqué…",
  footer_description: "Centre d'excellence continental pour la formation des forces de sécurité aux opérations de soutien à la paix et à la sécurité intérieure, conformément aux standards ONU et UA.",
  footer_legal_status: "Établissement Public Administratif",
  footer_newsletter_title: "Recevoir les communiqués & publications",
  footer_newsletter_placeholder: "votre@institution.org",
  footer_accreditation_1: "Centre d'Excellence CEEAC",
  footer_accreditation_2: "Pôle d'Excellence Union Africaine",
  footer_accreditation_3: "Certifié ONU Standard ITS",
  footer_links_presentation_title: "Présentation",
  footer_links_activities_title: "Formation & Recherche",
  footer_links_quick_title: "Accès Rapide",
  footer_contact_title: "Coordonnées",
  footer_links_presentation_raw: "Organisation | /organisation\nGenèse & Évolution | /organisation/genese\nMissions & Objectifs | /organisation/missions\nOrganigramme | /organisation/organigramme\nInfrastructures | /infrastructures",
  footer_links_activities_raw: "Formations Supérieures | /formations\nCentre de Recherche CRD | /recherche\nPublications VIGIE/RASI | /publications\nCoopération Bilatérale | /cooperation\nMédiathèque | /mediatheque",
  footer_links_quick_raw: "Actualités | /actualites\nConcours & Recrutements | /concours\nForum EIFORCES | /forum\nContact & Infos Pratiques | /contact",

  // Accueil — bandeau et hero
  hero_eyebrow_1: "République du Cameroun",
  hero_eyebrow_2: "Siège & Campus d'Awaé",
  hero_eyebrow_3: "Établissement Inter-États d'Enseignement Supérieur",
  hero_badge_title: "17 ANS D'EXCELLENCE",
  hero_badge_sub: "Fondée en 2008",
  hero_cta_primary: "Découvrir nos formations",
  hero_cta_secondary: "Organisation & Mandat",
  hero_image: "/images/gouvernance/general_tribune_eiforces.jpg",
  hero_image_alt: "Allocution du Général de Brigade, Directeur Général de l'EIFORCES",
  hero_image_kicker: "Commandement Stratégique",
  hero_image_caption: "Intervention du Général de Brigade, Directeur Général de l'EIFORCES.",
  hero_acc_1_title: "CEEAC",
  hero_acc_1_desc: "Centre d'Excellence Régional",
  hero_acc_2_title: "Union Africaine",
  hero_acc_2_desc: "Pôle d'Excellence FAP",
  hero_acc_3_title: "ONU",
  hero_acc_3_desc: "Certification Standard ITS",

  // Accueil — sections
  home_formations_eyebrow: "ENSEIGNEMENT SUPÉRIEUR",
  home_formations_cta: "Consulter le catalogue complet",
  home_formations_item_cta: "Détails du cursus & Prérequis →",
  home_crd_eyebrow: "CENTRE DE RECHERCHE & DOCUMENTATION",
  home_crd_cta: "Accéder au portail CRD",
  home_crd_publications_cta: "Toutes les publications →",
  home_reach_eyebrow: "RAYONNEMENT CONTINENTAL & DIRECTION",
  home_reach_title: "Une empreinte internationale affirmée",
  home_reach_subtitle: "Partenariats Stratégiques · CEEAC · UA · ONU",
  home_reach_dg_label: "DIRECTION GÉNÉRALE",
  home_reach_dg_quote: "L'EIFORCES s'attache à promouvoir une doctrine africaine commune des opérations de paix.",
  home_reach_trained_label: "Stagiaires Diplômés",
  home_reach_countries_label: "États Membres & Partenaires",
  home_reach_crd_eyebrow: "Centre de Recherche et de Documentation (CRD)",
  home_reach_crd_title: "Travaux académiques & Publications stratégiques",
  home_reach_crd_cta: "Consulter →",
  home_reach_crd_footer: "Coopération multilatérale de défense & sécurité",
  home_reach_crd_link: "Accéder au portail du CRD →",
  home_news_eyebrow: "Dépêches & Communiqués Officiels",
  home_news_title: "L'actualité institutionnelle EIFORCES",
  home_news_cta: "Consulter toutes les dépêches",
  home_news_featured_label: "À la Une",
  home_news_featured_cta: "Lire la suite du communiqué",
  home_news_recent_title: "Récents communiqués",
  home_photos_calendar_title: "Calendrier",
  home_photos_calendar_empty: "Aucun événement programmé actuellement.",
  home_videos_title: "EIFORCES en vidéos",
  home_videos_cta: "Voir tout",
  home_videos_announcements_title: "Annonces",
  home_pillars_eyebrow: "ENGAGEMENT INSTITUTIONNEL",
  home_pillars_title: "Une vision souveraine, trois piliers d'action.",
  home_pillars_intro: "Initié sous la haute vision de S.E. Paul BIYA, l'EIFORCES déploie son expertise autour d'objectifs cardinaux partagés par l'Union Africaine et les Nations Unies.",
  home_pillars_footer: "EIFORCES Mandat d'Excellence",
  home_pillars_footer_link: "Consulter les textes fondateurs →",
  home_testimonial_badge: "Chevalier de l'Ordre National du Mérite",
  home_testimonial_badge_sub: "Décerné par la République française — mars 2024",
  home_testimonial_kicker: "Mot du Directeur Général",
  home_testimonial_text: "Depuis 2018, nous avons élargi notre audience : douaniers, gardes nationaux et protection civile rejoignent désormais les forces de Police et de Gendarmerie. Plus de 8 000 stagiaires originaires de 26 pays africains y ont été formés. Notre ambition : hisser l'EIFORCES au rang de référence continentale pour la formation et la recherche en sécurité.",
  home_testimonial_role: "Directeur Général de l'EIFORCES",
  home_partners_eyebrow: "Coopération internationale",
  home_partners_title: "Un réseau qui s'étend sur 26+ pays",
  home_partners_intro: "L'EIFORCES est reconnue Centre d'Excellence par la CEEAC et l'Union Africaine, et coopère avec les Nations Unies, l'Union Européenne, l'OTAN et de nombreux partenaires bilatéraux.",
  home_partners_cta: "Explorer tous nos partenariats",
  home_partners_follow: "Nous suivre",
  home_intro_image: "/images/gouvernance/general_tribune_eiforces.jpg",
  home_intro_image_alt: "Stagiaires EIFORCES en formation",
  home_intro_eyebrow: "INSTITUTION & MISSION",
  home_intro_title: "Un centre d'excellence au service de la paix internationale.",
  home_intro_paragraph: "Établissement Public Administratif doté de la personnalité juridique et de l'autonomie financière, l'EIFORCES prépare les cadres à intervenir dans des environnements de crise à haute complexité tactique et stratégique.",
  home_intro_themes_title: "Domaines prioritaires d'enseignement",
  home_intro_link: "Découvrir l'histoire & l'organisation de l'École",
  home_cta_eyebrow: "INTÉGRER L'EIFORCES",
  home_cta_title: "Rejoignez la prochaine promotion.",
  home_cta_title_accent: "Les concours sont ouverts.",
  home_cta_text: "Consultez les annonces en cours, préparez votre dossier de candidature et rejoignez les futures promotions du campus d'Awaé.",
  home_cta_primary: "Voir les concours ouverts",
  home_cta_secondary: "Nous contacter",

  // Organisation / institutionnel
  org_status_title: "Le statut de l'EIFORCES",
  org_quick_title: "Présentation rapide",
  org_quick_raw: "Création | Décret présidentiel n° 2008/179 du 22 mai 2008\nStatut | Établissement Public Administratif\nTutelle | Ministère de la Défense\nSiège | Yaoundé · Campus d'Awaé",
  org_missions_strip_title: "Missions et objectifs",
  org_direction_title: "Direction générale",
  org_coordinates_title: "Coordonnées",
  missions_tasks_title: "Cinq missions principales",
  missions_pillars_title: "Trois piliers d'action",
  missions_formations_title: "Formation — objectifs concrets",
  missions_formations_raw: "Former les officiers supérieurs à la conception et à la conduite d'opérations de sécurité\nPréparer les cadres à la gestion de crise et aux opérations de soutien à la paix\nDévelopper l'expertise en droit des conflits armés et droits humains\nRenforcer l'interopérabilité entre forces de police, gendarmerie et composantes civiles",
  genese_page_title: "Genèse et évolution",
  genese_page_subtitle: "De la réflexion initiale en 2005 à l'École Internationale des Forces de Sécurité d'aujourd'hui.",
  genese_page_intro: "L'histoire de l'EIFORCES est celle d'une réponse africaine aux besoins de formation des forces de sécurité pour les opérations de soutien à la paix.",
  genese_timeline_title: "Les grandes étapes",
  org_chart_page_title: "Organigramme",
  org_chart_page_subtitle: "Une chaîne de commandement claire : tutelle étatique, conseil d'administration, direction générale et divisions opérationnelles.",
  org_chart_title: "La chaîne de commandement",
  infra_page_title: "Infrastructures",
  infra_page_subtitle: "Le campus d'Awaé offre un cadre d'instruction et d'hébergement adapté aux formations nationales et internationales.",
  infra_campus_title: "Le campus d'Awaé",
  infra_campus_text: "Situé à environ 50 km au sud-ouest de Yaoundé, le campus d'Awaé accueille les formations, les exercices pratiques et l'hébergement des stagiaires.",
  infra_image: "/images/jpo/ceremonie_officiels.jpg",
  infra_image_alt: "Cérémonie officielle sur le campus d'Awaé",

  // Formations
  formations_superieur_title: "Enseignement supérieur",
  formations_superieur_intro: "Trois diplômes structurants pour les cadres supérieurs des forces de sécurité.",
  formations_fondamental_title: "Enseignement fondamental",
  formations_fondamental_intro: "Formations spécialisées en ordre public et police judiciaire.",
  formations_thematique_title: "Enseignement thématique",
  formations_thematique_intro: "Séminaires et modules thématiques répondant aux enjeux sécuritaires contemporains.",
  formations_documents_title: "Fiches de stage et documents utiles",
  formations_documents_empty: "Les fiches de stage seront publiées prochainement.",

  // Recherche
  recherche_crd_axes_title: "Axes d'activité du CRD",
  recherche_themes_title: "Thèmes de recherche",
  recherche_publications_title: "Publications",
  recherche_vigie_title: "Bulletin VIGIE",
  recherche_notes_title: "Notes d'éclairage",
  recherche_cta_title: "Consulter toutes les publications",

  // Coopération
  cooperation_bilaterale_title: "Partenariats bilatéraux",
  cooperation_multilaterale_title: "Partenariats multilatéraux",
  cooperation_autres_title: "Autres partenariats",
  cooperation_intro_text: "L'EIFORCES coopère avec des États et des organisations internationales pour renforcer les capacités des forces de sécurité africaines.",

  // Actualités
  actualites_ops_title: "Opérations grand public",
  actualites_ops_text: "Des actions de proximité au service de la sécurité et de la protection des citoyens.",
  actualites_ops_tags_raw: "Bibliothèque virtuelle\nForum\nCyber sécurité\nSécurité routière\nProtection des enfants\nConseils pratiques",
  actualites_ops_image: "/images/actualites/op_public.jpg",
  actualites_ops_image_alt: "Opérations grand public de l'EIFORCES",
  actualites_filter_label: "Filtrer : Toutes",

  // Concours
  concours_steps_title: "Déroulement type d'un concours",
  concours_steps_raw: "Dépôt du dossier de candidature\nÉtude du dossier par la commission\nConvocation aux épreuves écrites\nÉpreuves physiques et sportives\nEntretien devant le jury et publication des résultats",
  concours_apply_title: "Déposer une candidature",
  concours_apply_text: "Les dossiers de candidature sont à adresser par e-mail ou à déposer au secrétariat de l'École.",
  concours_calendar_title: "Calendrier indicatif",
  concours_calendar_raw: "BESS 13 | Ouverture des candidatures : à venir\nDEMFS 16 | Ouverture des candidatures : à venir\nSCUS | Sessions semestrielles",
  concours_seealso_title: "Voir aussi",
  concours_email_1: "",
  concours_email_2: "",

  // Publications / médiathèque
  publications_page_title: "Publications",
  publications_page_subtitle: "Retrouvez les publications du Centre de Recherche et de Documentation, les revues et les documents officiels de l'EIFORCES.",
  publications_officiels_title: "Documents officiels & textes fondateurs",
  publications_abonnement_title: "Recevoir les publications",
  publications_abonnement_text: "Abonnez-vous pour recevoir les nouveaux numéros de VIGIE, de la RASI et les notes d'éclairage du CRD.",
  publications_mediatheque_title: "Médiathèque",
  publications_mediatheque_text: "Photos et vidéos des cérémonies, formations et partenariats de l'EIFORCES.",
  mediatheque_page_title: "Médiathèque",
  mediatheque_page_subtitle: "Photos et vidéos des cérémonies, formations, exercices et partenariats de l'EIFORCES.",
  mediatheque_gallery_title: "Galerie photos",
  mediatheque_gallery_empty: "Aucun média publié pour le moment.",

  // Contact
  contact_form_title: "Écrivez-nous",
  contact_form_intro: "Pour toute question sur les formations, les concours ou les partenariats, utilisez le formulaire ci-dessous.",
  contact_signal_title: "Signaler un contenu",
  contact_map_title: "Nous trouver",
  contact_hours_title: "Horaires d'accueil",

  // Pages complémentaires
  forum_page_title: "Forum EIFORCES",
  forum_page_subtitle: "Espace d'échange entre alumni, formateurs et chercheurs de l'EIFORCES.",
  forum_page_body: "Le forum EIFORCES est en cours de préparation. Il permettra aux anciens stagiaires, formateurs et chercheurs d'échanger sur les pratiques professionnelles et les enjeux de sécurité en Afrique.",
  legal_mentions_title: "Mentions légales",
  legal_mentions_body: "Le présent site est édité par l'École Internationale des Forces de Sécurité (EIFORCES), Établissement Public Administratif doté de la personnalité juridique et de l'autonomie financière, créé par le décret présidentiel n° 2008/179 du 22 mai 2008.\n\nSiège social : Yaoundé / Ngousso — Campus d'instruction : Awaé, Mefou-Afamba.\n\nDirecteur de la publication : Directeur Général de l'EIFORCES.\n\nL'ensemble des contenus (textes, images, logos, documents) présents sur ce site est protégé par le droit d'auteur. Toute reproduction sans autorisation écrite préalable est interdite.\n\nHébergement et conception : équipe de communication de l'EIFORCES.",
  legal_privacy_title: "Politique de confidentialité",
  legal_privacy_body: "L'EIFORCES s'engage à protéger la vie privée des utilisateurs de son site.\n\nLes données transmises via les formulaires de contact, de signalement ou d'inscription à la lettre d'information sont utilisées uniquement pour traiter les demandes et diffuser les informations institutionnelles. Elles ne sont ni vendues ni cédées à des tiers.\n\nConformément à la réglementation en vigueur, vous pouvez demander l'accès, la rectification ou la suppression de vos données en écrivant à l'adresse de contact de l'École.\n\nCe site n'utilise aucun traceur publicitaire.",
  notfound_title: "Page introuvable",
  notfound_text: "La page que vous recherchez n'existe pas ou a été déplacée.",
  notfound_cta: "Retour à l'accueil",
};

export function useTextsStore() {
  const texts = useStoreValue<Record<string, string>>("texts", DEFAULT_TEXTS);
  return { texts, saveTexts: (d: Record<string, string>) => persist("texts", d) };
}

// Convenience: get all default texts (used for reset)
export const DEFAULT_TEXTS_EXPORT = DEFAULT_TEXTS;

// Re-export pour les écrans d'administration.
export type { ContentKey };
