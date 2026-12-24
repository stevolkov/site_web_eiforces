function isValidSocialHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return false;
    if (parsed.username || parsed.password) return false;
    return Boolean(parsed.hostname);
  } catch {
    return false;
  }
}

/**
 * Périmètre éditorial strict de l'administration EIFORCES.
 *
 * Séparation explicite entre :
 * 1. Les clés de contenu éditorial autorisées (ALLOWED_TEXT_KEYS)
 * 2. Les collections dynamiques autorisées (ALLOWED_CONTENT_KEYS)
 * 3. Les paramètres de configuration autorisés (réseaux sociaux, coordonnées)
 * 4. Les constantes d'interface fixes (non modifiables depuis l'administration)
 */

export const ALLOWED_CONTENT_KEYS = [
  "news",
  "publications",
  "formations",
  "concours",
  "stats",
  "vigie",
  "notes",
  "missions",
  "cooperation",
  "infra",
  "texts",
  "partners",
  "documents",
  "timeline",
  "formations_fondamental",
  "formations_thematique",
  "home_gallery",
  "home_videos",
  "home_pillars",
  "org_board",
] as const;

export type AllowedContentKey = (typeof ALLOWED_CONTENT_KEYS)[number];

/**
 * Liste blanche explicite des clés `texts` modifiables par le community manager.
 * Toute autre clé (libellés de boutons, mentions institutionnelles permanentes,
 * accréditations, messages système, navigation, structure) est exclue et reste fixe.
 */
export const ALLOWED_TEXT_KEYS = [
  // Accueil — Hero (strictement titre, sous-titre/texte, photo + titre/description photo)
  "hero_title",
  "hero_subtitle",
  "hero_image",
  "hero_image_kicker",
  "hero_image_caption",
  "hero_image_alt",

  // Accueil — Direction Générale
  "dg_photo",
  "dg_grade",
  "dg_name",
  "dg_title",

  // Accueil — Piliers d'action
  "home_pillars_title",
  "home_pillars_intro",

  // Accueil — Présentation institutionnelle
  "home_intro_title",
  "site_description",
  "home_intro_paragraph",
  "home_intro_image",
  "home_intro_image_alt",

  // Accueil — Formations supérieures
  "missions_section_title",
  "missions_section_desc",

  // Accueil — Rayonnement continental
  "home_reach_title",
  "home_reach_subtitle",
  "home_reach_dg_quote",
  "home_reach_crd_title",

  // Accueil — Actualités institutionnelles
  "home_news_title",

  // Accueil — Recherche & CRD
  "crd_section_title",
  "crd_section_desc",

  // Accueil — Vidéos
  "home_videos_title",

  // Accueil — Mot du Directeur Général
  "dg_word",
  "home_testimonial_text",
  "home_testimonial_badge",
  "home_testimonial_badge_sub",

  // Accueil — Partenaires
  "home_partners_title",
  "home_partners_intro",

  // Accueil — Appel à l'action final
  "home_cta_title",
  "home_cta_title_accent",
  "home_cta_text",

  // Page Organisation
  "org_title",
  "org_subtitle",
  "org_status_title",
  "org_intro",
  "dga_name",
  "dga_role",
  "studies_name",
  "studies_role",
  "org_quick_title",
  "org_quick_raw",
  "org_missions_strip_title",

  // Page Genèse et évolution
  "genese_page_title",
  "genese_page_subtitle",
  "genese_timeline_title",
  "genese_timeline_description",
  "genese_cta_title",
  "genese_page_intro",

  // Page Missions et objectifs
  "missions_page_title",
  "missions_page_subtitle",
  "missions_tasks_title",
  "missions_pillars_title",
  "missions_formations_title",
  "missions_formations_raw",

  // Page Organigramme
  "org_chart_page_title",
  "org_chart_page_subtitle",

  // Page Infrastructures
  "infra_page_title",
  "infra_page_subtitle",
  "infra_campus_title",
  "infra_campus_text",
  "infra_image",
  "infra_image_alt",

  // Page Formations
  "formations_page_title",
  "formations_page_subtitle",
  "formations_superieur_title",
  "formations_superieur_intro",
  "formations_fondamental_title",
  "formations_fondamental_intro",
  "formations_fondamental_pole_ordre_public_title",
  "formations_fondamental_pole_ordre_public_subtitle",
  "formations_fondamental_pole_ordre_public_desc",
  "formations_fondamental_pole_judiciaire_title",
  "formations_fondamental_pole_judiciaire_subtitle",
  "formations_fondamental_pole_judiciaire_desc",
  "formations_thematique_title",
  "formations_thematique_intro",
  "formations_documents_title",

  // Page Recherche & CRD
  "recherche_page_title",
  "recherche_page_subtitle",
  "crd_name",
  "crd_short",
  "crd_desc",
  "recherche_crd_axes_title",
  "crd_axes_raw",
  "recherche_themes_title",
  "recherche_themes_raw",
  "recherche_vigie_title",
  "recherche_vigie_description",
  "recherche_notes_title",
  "recherche_notes_heading",
  "recherche_notes_description",
  "recherche_cta_title",
  "recherche_cta_text",

  // Page Publications
  "publications_page_title",
  "publications_page_subtitle",
  "publications_officiels_title",
  "publications_abonnement_title",
  "publications_abonnement_text",

  // Page Coopération
  "cooperation_page_title",
  "cooperation_page_subtitle",
  "cooperation_bilaterale_title",
  "cooperation_multilaterale_title",
  "cooperation_autres_title",

  // Page Actualités
  "actualites_page_title",
  "actualites_page_subtitle",
  "actualites_ops_title",
  "actualites_ops_text",
  "actualites_ops_tags_raw",
  "actualites_ops_image",
  "actualites_ops_image_alt",

  // Page Concours
  "concours_page_title",
  "concours_page_subtitle",
  "concours_steps_title",
  "concours_steps_raw",
  "concours_apply_title",
  "concours_apply_text",
  "concours_email_1",
  "concours_email_2",
  "concours_calendar_title",
  "concours_calendar_raw",

  // Page Médiathèque
  "mediatheque_page_title",
  "mediatheque_page_subtitle",
  "mediatheque_gallery_title",

  // Page Contact & Coordonnées
  "contact_page_title",
  "contact_page_subtitle",
  "contact_form_title",
  "contact_form_intro",
  "contact_address",
  "contact_campus",
  "contact_phone",
  "contact_phone_alt",
  "contact_email",
  "contact_email2",
  "contact_po_box",
  "contact_signal_title",
  "contact_report_description",
  "contact_map_title",
  "contact_map_caption",

  // Page Forum
  "forum_page_title",
  "forum_page_subtitle",
  "forum_page_heading",
  "forum_page_body",

  // Pages légales
  "legal_mentions_title",
  "legal_mentions_subtitle",
  "legal_mentions_card_title",
  "legal_mentions_body",
  "legal_privacy_title",
  "legal_privacy_subtitle",
  "legal_privacy_card_title",
  "legal_privacy_body",

  // Réseaux sociaux (Pied de page uniquement)
  "social_facebook",
  "social_youtube",
  "social_linkedin",
] as const;

export type AllowedTextKey = (typeof ALLOWED_TEXT_KEYS)[number];

const ALLOWED_TEXT_KEY_SET = new Set<string>(ALLOWED_TEXT_KEYS);
const ALLOWED_CONTENT_KEY_SET = new Set<string>(ALLOWED_CONTENT_KEYS);

export const SOCIAL_URL_KEYS = ["social_facebook", "social_youtube", "social_linkedin"] as const;

export function isAllowedContentKey(key: string): key is AllowedContentKey {
  return ALLOWED_CONTENT_KEY_SET.has(key);
}

export function isAllowedTextKey(key: string): key is AllowedTextKey {
  return ALLOWED_TEXT_KEY_SET.has(key);
}

/**
 * Filtre un objet `texts` pour ne conserver que les clés éditoriales autorisées.
 */
export function filterAllowedTexts(input: Record<string, unknown>): Record<string, string> {
  const result: Record<string, string> = {};
  for (const [key, value] of Object.entries(input)) {
    if (ALLOWED_TEXT_KEY_SET.has(key) && typeof value === "string") {
      result[key] = value;
    }
  }
  return result;
}

/**
 * Valide les URLs des réseaux sociaux avant enregistrement.
 * Une URL vide est autorisée (réseau désactivé / non renseigné), sinon elle doit être http(s) valide.
 */
export function validateSocialUrls(texts: Record<string, string>): string | null {
  const labels: Record<(typeof SOCIAL_URL_KEYS)[number], string> = {
    social_facebook: "Facebook",
    social_youtube: "YouTube",
    social_linkedin: "LinkedIn",
  };
  for (const key of SOCIAL_URL_KEYS) {
    const value = (texts[key] ?? "").trim();
    if (!value) continue;
    if (!isValidSocialHttpUrl(value)) {
      return `L'URL ${labels[key]} est invalide. Saisissez une adresse complète commençant par https:// ou http://.`;
    }
  }
  return null;
}
