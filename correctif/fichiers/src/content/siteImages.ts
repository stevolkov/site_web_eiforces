import { SUPABASE_URL } from "../lib/supabase";

// ─── Images éditoriales hébergées dans Supabase Storage ──────────────────────
//
// Les chemins ci-dessous sont ceux créés par scripts/media-migration.mjs
// (bucket public « media », préfixe « migrated/ »). Ils sont volontairement
// centralisés ici : aucune image éditoriale du site ne doit plus être servie
// depuis public/images.
//
// Les images techniques (logo, favicon, drapeaux) restent des fichiers locaux.
//
// Pour régénérer un chemin après une modification du script de migration :
//   node -e "…" ou relancer `node scripts/media-migration.mjs --apply --resume`.

const MEDIA_PUBLIC_BASE = SUPABASE_URL
  ? `${SUPABASE_URL}/storage/v1/object/public/media/`
  : "";

function mediaUrl(storagePath: string): string {
  return MEDIA_PUBLIC_BASE ? `${MEDIA_PUBLIC_BASE}${storagePath}` : "";
}

/** Chemins de stockage Supabase (bucket media). */
export const EDITORIAL_IMAGE_PATHS = {
  actualitesCeremonie: "migrated/d2e2011119e96995-public-images-actualites-ceremonie.jpg",
  actualitesConference: "migrated/38279685a5295248-public-images-actualites-conference.jpg",
  actualitesCooperation: "migrated/06f1ccad01f04dd0-public-images-actualites-cooperation.jpg",
  actualitesEvenement: "migrated/15dd69d860ceb3a7-public-images-actualites-evenement.jpg",
  actualitesFormation: "migrated/636d179c3136be2e-public-images-actualites-formation.jpg",
  actualitesGouvernance: "migrated/33675bb54adeed7a-public-images-actualites-gouvernance.jpg",
  actualitesOperations: "migrated/814aa7b751f0c8c3-public-images-actualites-op_public.jpg",
  formationsSalleCours: "migrated/40abda6555a8b5b2-public-images-formations-salle_cours_stagiaires.jpg",
  gouvernanceAudience: "migrated/79f6aabc97b4386a-public-images-gouvernance-audience_autorites.jpg",
  gouvernanceDirecteurGeneral: "migrated/fad11d4fe66bf703-public-images-gouvernance-dg_gb_eiforces.jpg",
  gouvernanceTribune: "migrated/0746f54177fbe3ae-public-images-gouvernance-general_tribune_eiforces.jpg",
  jpoCeremonieOfficiels: "migrated/814aa7b751f0c8c3-public-images-actualites-op_public.jpg",
  jpoCooperationPresidium: "migrated/bfb429f2962b2d78-public-images-jpo-cooperation_presidium.jpg",
  jpoAccueilFanfare: "migrated/15dd69d860ceb3a7-public-images-actualites-evenement.jpg",
} as const;

/**
 * URLs publiques des images éditoriales.
 * Ces URL sont administrées via la médiathèque Supabase (/admin/medias) et
 * remplacées dans le contenu par le community manager.
 */
export const EDITORIAL_IMAGES = {
  actualitesCeremonie: mediaUrl(EDITORIAL_IMAGE_PATHS.actualitesCeremonie),
  actualitesConference: mediaUrl(EDITORIAL_IMAGE_PATHS.actualitesConference),
  actualitesCooperation: mediaUrl(EDITORIAL_IMAGE_PATHS.actualitesCooperation),
  actualitesEvenement: mediaUrl(EDITORIAL_IMAGE_PATHS.actualitesEvenement),
  actualitesFormation: mediaUrl(EDITORIAL_IMAGE_PATHS.actualitesFormation),
  actualitesGouvernance: mediaUrl(EDITORIAL_IMAGE_PATHS.actualitesGouvernance),
  actualitesOperations: mediaUrl(EDITORIAL_IMAGE_PATHS.actualitesOperations),
  formationsSalleCours: mediaUrl(EDITORIAL_IMAGE_PATHS.formationsSalleCours),
  gouvernanceAudience: mediaUrl(EDITORIAL_IMAGE_PATHS.gouvernanceAudience),
  gouvernanceDirecteurGeneral: mediaUrl(EDITORIAL_IMAGE_PATHS.gouvernanceDirecteurGeneral),
  gouvernanceTribune: mediaUrl(EDITORIAL_IMAGE_PATHS.gouvernanceTribune),
  jpoCeremonieOfficiels: mediaUrl(EDITORIAL_IMAGE_PATHS.jpoCeremonieOfficiels),
  jpoCooperationPresidium: mediaUrl(EDITORIAL_IMAGE_PATHS.jpoCooperationPresidium),
  jpoAccueilFanfare: mediaUrl(EDITORIAL_IMAGE_PATHS.jpoAccueilFanfare),
} as const;
