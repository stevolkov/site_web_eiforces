import { useCallback, useEffect, useState } from "react";
import {
  NEWS, FORMATIONS, CONCOURS, STATS, RECHERCHE, COOPERATION,
  MISSIONS, VIGIE_ISSUES, NOTES, SITE, DIRECTION, PARTNERS, INFRA
} from "./site";
import { isSupabaseConfigured, supabase } from "../lib/supabase";

// ─── Core persistence helpers (Supabase + cache mémoire) ─────────────────────

export const STORE_EVENT = "eiforces_store_update";
const LOCAL_PREFIX = "eiforces_db_";

// Clés stockées dans la table public.site_content.
export const CONTENT_KEYS = [
  "news", "publications", "formations", "concours", "stats", "vigie", "notes",
  "missions", "cooperation", "infra", "texts", "partners", "media", "documents",
] as const;

type ContentKey = (typeof CONTENT_KEYS)[number];

const cache = new Map<string, unknown>();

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
      const { data, error } = await supabase.from("site_content").select("key,data");
      if (error) throw error;
      cache.clear();
      (data ?? []).forEach((row: { key: string; data: unknown }) => cache.set(row.key, row.data));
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
    const { error } = await supabase.from("site_content").upsert({ key, data }, { onConflict: "key" });
    if (error) throw new Error(error.message);
    patchStatus({ lastSaveError: null });
    emit();
    return true;
  } catch (err) {
    if (hadPrevious) cache.set(key, previous);
    else cache.delete(key);
    const detail = err instanceof Error ? err.message : "erreur inconnue";
    patchStatus({ lastSaveError: `Échec de l'enregistrement « ${key} » : ${detail}` });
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

  // Infos générales
  site_name: SITE.name,
  site_slogan: SITE.slogan,
  site_description: SITE.description,
};

export function useTextsStore() {
  const texts = useStoreValue<Record<string, string>>("texts", DEFAULT_TEXTS);
  return { texts, saveTexts: (d: Record<string, string>) => persist("texts", d) };
}

// Convenience: get all default texts (used for reset)
export const DEFAULT_TEXTS_EXPORT = DEFAULT_TEXTS;

// Re-export pour les écrans d'administration.
export type { ContentKey };
