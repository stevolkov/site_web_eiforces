# Inventaire de la couverture éditoriale du site public

Audit du 23/12/2026 (dépôt `eiforces-redesign`). Légende : ✅ éditable via l’admin ; ⚠️ clé existante mais non reliée ou sans UI ; ❌ statique en dur.

## Transverse

| Élément | Fichier | État initial | Traitement |
| --- | --- | --- | --- |
| Titre / description SEO, nom du site | `index.html`, `store.ts` (`site_name`, `site_slogan`, `site_description`) | ⚠️ clés non lues par le public | Relier au document + éditeur |
| Navigation principale | `site.ts` (`NAV`), `Header.tsx` | ❌ | Éditable (libellés/groupes) via store `navigation` |
| Coordonnées, réseaux | `SITE.contact`, `SITE.social`, `Header`, `Footer`, pages légales | ❌ (ignorent `texts.contact_*`) | Relier partout à `texts` |
| Pied de page (description, titres des blocs, blocs de liens, accréditations, mentions) | `Footer.tsx` | ❌ | Relier aux textes éditables |
| Bandeau d’accréditations / newsletter | `Footer.tsx` | ❌ | Textes éditables |

## Accueil

| Section | Élément | État initial | Traitement |
| --- | --- | --- | --- |
| Ticker / Hero | titre, sous-titre, chiffres | ✅ `texts`, `stats` | conservé |
| Hero | eyebrows, CTA, légende, image de fond | ❌ | textes + image éditable |
| Mot du DG | photo, nom, grade, titre, mot | ✅ `texts` | champ image visuel |
| Photo & calendrier | 5 photos + légendes | ❌ | store `home_gallery` éditable |
| Liens rapides | 3 colonnes / 9 liens | ❌ | store `quick_links` éditable |
| Piliers | 3 piliers | ❌ | store `pillars` éditable |
| Formations courtes | titres/descriptions section + catalogue | ✅ `texts` + `formations` | conservé |
| CRD | titres/descriptions + publications | ✅ | conservé |
| Actualités | liste + image à la une | ⚠️ image en dur | image pilotée par l’actualité |
| Vidéos / annonces | 4 vidéos | ❌ (images absentes) | store `videos` éditable |
| Témoignage DG | photo, mot, nom, badge | ⚠️ badge/paragraphe en dur | complété dans `texts` |
| Partenaires | liste `partners` | ⚠️ sans UI admin | onglet/section admin + textes |
| CTA final | titres, textes, boutons | ❌ | textes éditables |

## Pages institutionnelles

| Page | Éléments | État initial | Traitement |
| --- | --- | --- | --- |
| Organisation | titre, sous-titre, intro, coordonnées, direction | ✅ | conservé ; labels complétés |
| Organisation | statut, présentation rapide, missions strip | ❌ | textes éditables |
| Organigramme | arborescence complète | ❌ | store `org_chart` éditable (membres, directions) |
| Genèse | titre, sous-titre, timeline | ❌ | textes + store `timeline` éditable |
| Missions | titre, sous-titre, tâches, piliers | ✅ `texts` + `missions` | conservé ; titres complétés |
| Infrastructures | titre, sous-titre, paragraphe, image | ⚠️ image absente | textes + image éditables, fallback visuel |
| Formations | titre/sous-titre (⚠️ en dur), supérieur, fondamental, thématique, documents | ✅/⚠️/❌ | relier titre ; stores `formations_fondamental`, `formations_thematique` |
| Recherche | titre, CRD, axes, thèmes, publications, VIGIE, notes | ✅ | conservé ; labels complétés |
| Coopération | titre, sous-titre, listes | ✅ | conservé ; titres complétés |
| Actualités | titre/sous-titre (⚠️ en dur), liste, bloc opérations grand public | ✅/❌ | relier titre ; textes éditables |
| Concours | titre/sous-titre (⚠️ en dur), annonces, étapes, calendrier, contacts | ✅/❌ | relier titre ; textes éditables |
| Publications | titre, publications, documents officiels | ✅/⚠️ | titre éditable |
| Médiathèque | titre, galerie, filtres | ⚠️ | titre éditable, filtres fonctionnels |
| Contact | titre, sous-titre, coordonnées | ✅ | labels complétés |
| Forum | contenu complet | ❌ | textes éditables |
| Mentions légales / Politique de confidentialité | contenu complet | ❌ | textes éditables |
| Page 404 | message | ❌ | texte éditable |

## Médias et documents

- 6 médias par défaut pointent vers `/images/stages/...` (absents de `public/images`).
- 14 images locales disponibles dans `public/images` (actualités, gouvernance, JPO, formations).
- Documents par défaut sans URL : éditables via l’onglet Documents.
- Aucune table média, version, usage ou historique avant refonte.

## Textes de formulaire

- Messages de validation/erreur des formulaires : `src/lib/validation.ts`, `src/lib/forms.ts` — textes fonctionnels (UI), conservés hors contenu éditorial.
