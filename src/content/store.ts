import { useCallback, useEffect, useMemo, useState } from "react";
import {
  NEWS, FORMATIONS, CONCOURS, STATS, RECHERCHE, COOPERATION,
  MISSIONS, VIGIE_ISSUES, NOTES, SITE, DIRECTION, PARTNERS, INFRA,
  TIMELINE,
} from "./site";
import { isSupabaseConfigured, supabase } from "../lib/supabase";
import { EDITORIAL_IMAGES } from "./siteImages";
import {
  ALLOWED_CONTENT_KEYS,
  filterAllowedTexts,
  isAllowedContentKey,
  validateSocialUrls,
  type AllowedContentKey,
} from "./editorialSchema";

// ─── Core persistence helpers (Supabase + cache mémoire) ─────────────────────

export const STORE_EVENT = "eiforces_store_update";
const LOCAL_PREFIX = "eiforces_db_";

// Clés éditoriales autorisées dans la table public.site_content.
export const CONTENT_KEYS = ALLOWED_CONTENT_KEYS;

type ContentKey = AllowedContentKey;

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
      // Filtre sans effet sur les données (aucune clé ne porte ce nom) mais qui
      // rend l'URL unique : le navigateur ne peut pas resservir une ancienne
      // réponse mise en cache après une publication ou un remplacement d'image.
      const cacheBuster = `__eiforces_cache_${Date.now()}_${Math.random().toString(36).slice(2)}__`;
      const { data, error } = await supabase
        .from("site_content")
        .select("key,data,updated_at,updated_by")
        .neq("key", cacheBuster);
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

function sanitizePayloadForKey(key: string, data: unknown): { ok: true; data: unknown } | { ok: false; error: string } {
  if (!isAllowedContentKey(key)) {
    return { ok: false, error: `La clé « ${key} » relève de la structure fixe du site et n'est pas modifiable.` };
  }
  if (key === "texts") {
    if (!data || typeof data !== "object" || Array.isArray(data)) {
      return { ok: false, error: "Format de textes éditoriaux invalide." };
    }
    const filtered = filterAllowedTexts(data as Record<string, unknown>);
    const socialError = validateSocialUrls(filtered);
    if (socialError) {
      return { ok: false, error: socialError };
    }
    return { ok: true, data: filtered };
  }
  if (key === "stats") {
    if (!Array.isArray(data)) {
      return { ok: false, error: "Format des chiffres clés invalide." };
    }
    // Seules les valeurs numériques des statistiques existantes sont modifiables ;
    // les libellés, suffixes et icônes restent fixes.
    const normalized = STATS.map((base, idx) => {
      const incoming = data[idx] as { value?: unknown } | undefined;
      const num = Number(incoming?.value);
      const value = Number.isFinite(num) && num >= 0 ? Math.round(num) : base.value;
      return { ...base, value };
    });
    return { ok: true, data: normalized };
  }
  return { ok: true, data };
}

/**
 * Enregistre une section dans Supabase (ou en local si Supabase n'est pas configuré).
 * Retourne true en cas de succès ; false en cas d'échec (lastSaveError renseigné).
 */
export async function saveStoredData(key: string, data: unknown): Promise<boolean> {
  const checked = sanitizePayloadForKey(key, data);
  if (!checked.ok) {
    patchStatus({ lastSaveError: checked.error });
    emit();
    return false;
  }
  const cleanData = checked.data;

  const hadPrevious = cache.has(key);
  const previous = cache.get(key);
  cache.set(key, cleanData);

  if (!supabase) {
    try {
      if (typeof localStorage !== "undefined") {
        localStorage.setItem(`${LOCAL_PREFIX}${key}`, JSON.stringify(cleanData));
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
      .upsert({ key, data: cleanData, updated_by: currentUserId }, { onConflict: "key" })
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

const DEFAULT_TIMELINE = TIMELINE;
const DEFAULT_FORMATIONS_FONDAMENTAL = FORMATIONS.fondamental;
const DEFAULT_FORMATIONS_THEMATIQUE = FORMATIONS.thematique;
const DEFAULT_HOME_GALLERY = [
  { id: "gallery-1", image: EDITORIAL_IMAGES.gouvernanceTribune, caption: "Allocution officielle du Général de Brigade, Directeur Général de l'EIFORCES" },
  { id: "gallery-2", image: EDITORIAL_IMAGES.jpoCooperationPresidium, caption: "Présidium et délégation d'officiers internationaux lors de la Journée Portes Ouvertes" },
  { id: "gallery-3", image: EDITORIAL_IMAGES.formationsSalleCours, caption: "Stagiaires et auditeurs internationaux en session d'enseignement supérieur à l'EIFORCES" },
  { id: "gallery-4", image: EDITORIAL_IMAGES.jpoCeremonieOfficiels, caption: "Cérémonie officielle et autorités au siège de l'EIFORCES" },
  { id: "gallery-5", image: EDITORIAL_IMAGES.jpoAccueilFanfare, caption: "Accueil protocolaire et honneurs militaires lors des événements institutionnels" },
];
const DEFAULT_HOME_VIDEOS = [
  { id: "video-1", title: "Cérémonie de fin de stages BESS", image: EDITORIAL_IMAGES.actualitesCeremonie, url: "" },
  { id: "video-2", title: "Formation pratique Conduite 4x4", image: EDITORIAL_IMAGES.actualitesFormation, url: "" },
  { id: "video-3", title: "Stage SCUS 7 — Module tactique", image: EDITORIAL_IMAGES.actualitesEvenement, url: "" },
  { id: "video-4", title: "Instruction sur le campus d'Awaé", image: EDITORIAL_IMAGES.actualitesGouvernance, url: "" },
];
const DEFAULT_HOME_PILLARS = [
  { id: "pillar-1", icon: "shield", num: "01", tag: "Axe Stratégique", title: "Stabilité régionale & Prévention des conflits", desc: "Contribuer au renforcement opérationnel des capacités africaines de maintien de la paix par une formation interdisciplinaire exigeante." },
  { id: "pillar-2", icon: "scale", num: "02", tag: "Doctrine & Normes", title: "Gouvernance sécuritaire & État de droit", desc: "Améliorer les doctrines d'emploi et l'encadrement juridique des forces de sécurité dans les contextes de crises complexes." },
  { id: "pillar-3", icon: "users", num: "03", tag: "Standardisation", title: "Standards interarmées & Interopérabilité ONU/UA", desc: "Harmoniser les procédures tactiques au sein des contingents de Police, Gendarmerie et composantes civiles avant leur déploiement." },
];
const DEFAULT_ORG_BOARD = DIRECTION.board;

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
  dg_photo: EDITORIAL_IMAGES.gouvernanceDirecteurGeneral,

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
  hero_image: EDITORIAL_IMAGES.gouvernanceTribune,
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
  home_intro_image: EDITORIAL_IMAGES.gouvernanceTribune,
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
  org_quick_raw: "8 189+ stagiaires formés\n26 pays partenaires\nCentre d'Excellence CEEAC + UA\nProcessus de certification ONU",
  org_missions_strip_title: "Stabilité régionale · Gouvernance · Standards communs",
  org_direction_title: "Direction",
  org_coordinates_title: "Coordonnées",
  missions_tasks_title: "Cinq missions principales",
  missions_pillars_title: "Triple objectif",
  missions_formations_title: "Formation — objectifs concrets",
  missions_formations_raw: "Constituer et maintenir un réservoir d'unités polyvalentes et interopérables\nEnseigner une méthode unique de commandement et parfaire les aptitudes opérationnelles\nFormer des formateurs en ordre public (doctrine d'emploi rénovée)\nFormer des experts en ordre public aptes à diriger une équipe pédagogique\nParticiper à la conception de la doctrine de l'ordre public\nCertifier les unités de sécurité intérieure à l'échelle continentale",
  genese_page_title: "Genèse et évolution",
  genese_page_subtitle: "De la réflexion initiale en 2005 à l'École Internationale des Forces de Sécurité d'aujourd'hui.",
  genese_page_intro: "L'histoire de l'EIFORCES est celle d'une réponse africaine aux besoins de formation des forces de sécurité pour les opérations de soutien à la paix.",
  genese_timeline_title: "Les grandes étapes",
  org_chart_page_title: "Organigramme",
  org_chart_page_subtitle: "Une chaîne de commandement claire : tutelle étatique, conseil d'administration, direction générale et divisions opérationnelles.",
  org_chart_title: "La chaîne de commandement",
  infra_page_title: "Ressources infrastructurelles",
  infra_page_subtitle: "~42 hectares dédiés à la formation, à 50 km au sud-ouest de Yaoundé dans la Mefou-Afamba.",
  infra_campus_title: "Un campus pensé pour l'opérationnel",
  infra_campus_text: "Le campus d'Awaé couvre environ 42 hectares au cœur de la subdivision d'Awaé, département de la Mefou-Afamba. Il accueille chaque année plusieurs promotions simultanées : enseignement supérieur, fondamental et thématique.",
  infra_image: EDITORIAL_IMAGES.jpoCeremonieOfficiels,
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
  recherche_crd_axes_title: "Axes de recherche",
  recherche_themes_title: "Thèmes récents",
  recherche_publications_title: "Publications",
  recherche_vigie_title: "Bulletin d'analyse stratégique et prospective",
  recherche_notes_title: "Notes d'éclairage",
  recherche_cta_title: "Consulter toutes les publications",

  // Coopération
  cooperation_bilaterale_title: "Partenariats bilatéraux",
  cooperation_multilaterale_title: "Partenariats multilatéraux",
  cooperation_autres_title: "Autres partenariats",
  cooperation_intro_text: "L'EIFORCES coopère avec des États et des organisations internationales pour renforcer les capacités des forces de sécurité africaines.",

  // Actualités
  actualites_ops_title: "Opérations grand public",
  actualites_ops_text: "L'EIFORCES s'ouvre aux citoyens : journées portes ouvertes, actions civiques, expositions, stages grand public. Une école tournée vers la société camerounaise.",
  actualites_ops_tags_raw: "Actions civiques & citoyennes\nJournées Portes ouvertes\nExpositions\nStages",
  actualites_ops_image: EDITORIAL_IMAGES.actualitesOperations,
  actualites_ops_image_alt: "Opérations grand public de l'EIFORCES",
  actualites_filter_label: "Filtrer :",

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
  contact_form_title: "Envoyer un message",
  contact_form_intro: "Pour toute question sur les formations, les concours ou les partenariats, utilisez le formulaire ci-dessous.",
  contact_signal_title: "Signaler un incident",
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

  // Harmonisation éditeur / site
  home_ticker_label: "Dernière actualité",
  home_ticker_cta: "Toutes les actualités",
  home_intro_decree_label: "FONDEMENT JURIDIQUE",
  home_crd_item_cta: "Consulter",

  org_eyebrow: "Présentation",
  org_quick_cta: "Découvrir la genèse",
  org_chart_section_title: "Organigramme",
  org_missions_strip_eyebrow: "Notre triple objectif",
  genese_page_eyebrow: "Organisation",
  genese_timeline_eyebrow: "Genèse & évolution",
  genese_timeline_description: "Dix-sept années au service de la paix et de la sécurité sur le continent africain.",
  genese_cta_title: "Un héritage pour le continent",
  genese_cta_button: "Lire nos missions et objectifs",
  missions_page_eyebrow: "Organisation",
  org_chart_page_eyebrow: "Organisation",
  infra_page_eyebrow: "Campus d'Awaé",
  formations_page_eyebrow: "Catalogue Officiel & Cursus",
  formations_fondamental_pole_ordre_public_title: "Pôle Ordre Public",
  formations_fondamental_pole_ordre_public_subtitle: "Maintien de l'ordre, protection des institutions & gestion des crises",
  formations_fondamental_pole_ordre_public_desc: "Formation des formateurs, pré-déploiement, commandement opérationnel, neutralisation des explosifs et protection des hautes personnalités.",
  formations_fondamental_pole_judiciaire_title: "Pôle Police Judiciaire",
  formations_fondamental_pole_judiciaire_subtitle: "Investigations spécialisées, criminalistique & police scientifique",
  formations_fondamental_pole_judiciaire_desc: "Investigation approfondie, police technique et scientifique, prévôté — pour renforcer l'efficacité de la chaîne pénale.",
  formations_candidature_cta: "Dossier de Candidature",
  formations_tuition_label: "Frais d'inscription",
  formations_skills_label: "Compétences clés & Sanction",
  formations_thematique_item_meta: "Stage Spécialisé · Niveau Intermédiaire & Stratégique",
  formations_documents_eyebrow: "DOCUMENTATION COMPLÉMENTAIRE",
  formations_documents_download_cta: "Télécharger le document PDF →",
  formations_documents_unavailable: "Document bientôt disponible en ligne",
  recherche_page_eyebrow: "Centre de Recherche et de Documentation",
  recherche_vigie_eyebrow: "Archive VIGIE",
  recherche_vigie_description: "VIGIE publie trimestriellement les analyses prospectives du CRD/EIFORCES.",
  recherche_vigie_cta: "Toutes les publications",
  recherche_notes_heading: "+25 publications thématiques",
  recherche_notes_description: "Le CRD publie régulièrement des notes d'éclairage sur l'actualité géopolitique et sécuritaire. Sélection ci-dessous.",
  recherche_cta_text: "VIGIE, RASI, Notes d'éclairage, actes de colloques — accédez à l'intégralité de la production du CRD.",
  recherche_cta_button: "Voir les publications",
  publications_page_eyebrow: "Bibliothèque & Production scientifique",
  publications_catalog_title: "Catalogue des publications officielles",
  publications_item_download_cta: "Télécharger le document complet (PDF)",
  publications_item_unavailable: "Document bientôt disponible en ligne",
  publications_abonnement_cta: "S'abonner à la revue",
  publications_last_update_label: "Dernière mise à jour",
  cooperation_page_eyebrow: "Coopération internationale",
  cooperation_bilaterale_eyebrow: "Bilateral",
  cooperation_multilaterale_eyebrow: "Multilateral",
  cooperation_autres_eyebrow: "Networks",
  actualites_page_eyebrow: "Actualités",
  actualites_read_cta: "Lire l'article",
  actualites_filter_all: "Toutes",
  actualites_ops_card_label: "Programmes ouverts au public",
  concours_page_eyebrow: "Recrutement",
  concours_communique_cta: "Communiqué",
  concours_seealso_actualites_cta: "Toutes les actualités",
  concours_seealso_publications_cta: "Communiqués officiels",
  mediatheque_page_eyebrow: "Médiathèque",
  contact_page_eyebrow: "Contact",
  contact_info_address_title: "Adresse",
  contact_info_phone_title: "Téléphone",
  contact_info_email_title: "E-mails",
  contact_report_description: "Comptes fictifs, arnaques ou contenus suspects ?",
  contact_map_caption: "Carte Google Maps — Awaé, Cameroun",
  contact_form_submit_label: "Envoyer le message",
  contact_report_submit_label: "Signaler",
  forum_page_eyebrow: "Communauté",
  forum_page_heading: "Le forum sera bientôt rouvert",
  forum_cta_label: "Demander un accès",
  legal_mentions_eyebrow: "Informations Légales",
  legal_mentions_subtitle: "Cadre juridique, responsabilités et conditions d'utilisation de la plateforme EIFORCES.",
  legal_mentions_card_title: "Éditeur du site et conditions d'utilisation",
  legal_privacy_eyebrow: "Vie Privée & Données",
  legal_privacy_subtitle: "Engagements de l'EIFORCES concernant la protection, la collecte et l'utilisation de vos données.",
  legal_privacy_card_title: "Protection de vos données personnelles",
  footer_location: "Yaoundé, Cameroun",
  footer_copyright_label: "Tous droits réservés",
};

export function useTextsStore() {
  const stored = useStoreValue<Record<string, string>>("texts", DEFAULT_TEXTS);
  // Seules les clés éditoriales autorisées peuvent surcharger DEFAULT_TEXTS ;
  // les mentions fixes, boutons et libellés d'interface restent immuables.
  const texts = useMemo(() => ({ ...DEFAULT_TEXTS, ...filterAllowedTexts(stored) }), [stored]);
  return { texts, saveTexts: (d: Record<string, string>) => persist("texts", d) };
}

// Convenience: get all default texts (used for reset)
export const DEFAULT_TEXTS_EXPORT = DEFAULT_TEXTS;

// Re-export pour les écrans d'administration.
export type { ContentKey };
