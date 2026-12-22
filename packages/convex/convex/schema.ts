import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

/**
 * Modèle de données du Tunisia Jockey Club (étape 04).
 *
 * Règles communes (voir docs/MODELE-DONNEES.md) :
 * - grandeurs mesurées en entiers : mètres, grammes, millimes, millisecondes,
 *   centièmes de point de rating ;
 * - dates de réunion en texte AAAA-MM-JJ et heures en HH:MM, heure de Tunis ;
 * - horodatages en millisecondes UTC ;
 * - `ancienId` = UUID de l'ancienne base PostgreSQL/Supabase, pour l'import
 *   et le retour arrière.
 */

export const statutReunion = v.union(
  v.literal("prevue"),
  v.literal("confirmee"),
  v.literal("courue"),
  v.literal("annulee"),
);

export const statutCourse = v.union(
  v.literal("programmee"),
  v.literal("declaree"),
  v.literal("officielle"),
  v.literal("annulee"),
);

export const piste = v.union(v.literal("plat"), v.literal("obstacle"));

export const sexeCheval = v.union(
  v.literal("male"),
  v.literal("femelle"),
  v.literal("hongre"),
);

export const typeLicence = v.union(
  v.literal("jockey"),
  v.literal("apprenti"),
  v.literal("entraineur"),
  v.literal("proprietaire"),
);

export const statutPartant = v.union(
  v.literal("declare"),
  v.literal("non_partant"),
  v.literal("couru"),
  // A pris le départ sans être classé (tombé, arrêté, distancé) : pas de place.
  v.literal("non_classe"),
  v.literal("disqualifie"),
);

export const statutRating = v.union(
  v.literal("calcule"),
  v.literal("enregistre"),
  v.literal("approuve"),
  v.literal("remplace"),
);

export const role = v.union(
  v.literal("membre"),
  v.literal("operateur"),
  v.literal("administrateur"),
);

const ancienId = v.optional(v.string());

export default defineSchema({
  hippodromes: defineTable({
    nom: v.string(),
    code: v.string(),
    ville: v.optional(v.string()),
    pistes: v.array(piste),
    ancienId,
  })
    .index("par_code", ["code"])
    .index("par_ancienId", ["ancienId"]),

  reunions: defineTable({
    hippodromeId: v.id("hippodromes"),
    date: v.string(),
    etatTerrain: v.optional(v.string()),
    statut: statutReunion,
    ancienId,
  })
    .index("par_hippodrome_date", ["hippodromeId", "date"])
    .index("par_date", ["date"]),

  courses: defineTable({
    reunionId: v.id("reunions"),
    numero: v.number(),
    nom: v.string(),
    heureDepart: v.optional(v.string()),
    distanceM: v.number(),
    piste: v.optional(piste),
    type: v.optional(v.string()),
    categorie: v.optional(v.string()),
    conditions: v.optional(v.string()),
    allocationMillimes: v.optional(v.number()),
    partantsMax: v.optional(v.number()),
    statut: statutCourse,
    officialiseeLe: v.optional(v.number()),
    /**
     * Date locale de la réunion, recopiée pour trier et filtrer les listes
     * publiques sans lire chaque réunion. Optionnelle le temps que
     * `entretien:datesCourses` la remplisse sur les données existantes.
     */
    date: v.optional(v.string()),
    ancienId,
  })
    .index("par_reunion_numero", ["reunionId", "numero"])
    .index("par_statut", ["statut"])
    .index("par_date", ["date", "numero"])
    .index("par_statut_date", ["statut", "date"])
    .index("par_ancienId", ["ancienId"]),

  personnes: defineTable({
    type: v.union(v.literal("personne"), v.literal("ecurie")),
    prenom: v.optional(v.string()),
    nom: v.string(),
    nomAffiche: v.string(),
    nationalite: v.optional(v.string()),
    /** Compte de l'ancienne base auquel cette personne était rattachée. */
    ancienUserId: v.optional(v.string()),
  })
    .index("par_nomAffiche", ["nomAffiche"])
    .index("par_ancienUserId", ["ancienUserId"]),

  licences: defineTable({
    personneId: v.id("personnes"),
    type: typeLicence,
    numero: v.string(),
    saison: v.optional(v.number()),
    debut: v.optional(v.string()),
    fin: v.optional(v.string()),
    statut: v.union(v.literal("active"), v.literal("suspendue"), v.literal("expiree")),
    couleurs: v.optional(v.string()),
    ancienId,
  })
    .index("par_numero", ["numero"])
    .index("par_personne", ["personneId"])
    .index("par_type_statut", ["type", "statut"])
    .index("par_ancienId", ["ancienId"]),

  chevaux: defineTable({
    nom: v.string(),
    nomNormalise: v.string(),
    immatriculation: v.string(),
    dateNaissance: v.optional(v.string()),
    sexe: v.optional(sexeCheval),
    robe: v.optional(v.string()),
    race: v.optional(v.string()),
    paysNaissance: v.optional(v.string()),
    pere: v.optional(v.string()),
    mere: v.optional(v.string()),
    proprietaireId: v.optional(v.id("personnes")),
    entraineurId: v.optional(v.id("personnes")),
    ratingCourantId: v.optional(v.id("ratings")),
    statut: v.union(v.literal("actif"), v.literal("retire")),
    ancienId,
  })
    .index("par_immatriculation", ["immatriculation"])
    .index("par_nomNormalise", ["nomNormalise"])
    .index("par_proprietaire", ["proprietaireId"])
    .index("par_entraineur", ["entraineurId"])
    .index("par_ancienId", ["ancienId"]),

  partants: defineTable({
    courseId: v.id("courses"),
    chevalId: v.id("chevaux"),
    dossard: v.optional(v.number()),
    corde: v.optional(v.number()),
    jockeyId: v.optional(v.id("personnes")),
    entraineurId: v.optional(v.id("personnes")),
    proprietaireId: v.optional(v.id("personnes")),
    poidsG: v.optional(v.number()),
    statut: statutPartant,
    placeArrivee: v.optional(v.number()),
    exAequo: v.optional(v.boolean()),
    placeOfficielle: v.optional(v.number()),
    tempsMs: v.optional(v.number()),
    ecartTexte: v.optional(v.string()),
    /** Écart au cheval classé juste avant, en centièmes de longueur (lu dans ecartTexte). */
    ecartCentiemesLongueur: v.optional(v.number()),
    motif: v.optional(v.string()),
    /** Valeur course en centièmes de kilo, calculée à l'officialisation (docs/RATINGS.md). */
    valeurCourseCentiemes: v.optional(v.number()),
    ancienEngagementId: v.optional(v.string()),
    ancienResultatId: v.optional(v.string()),
  })
    .index("par_course_cheval", ["courseId", "chevalId"])
    .index("par_ancienEngagementId", ["ancienEngagementId"])
    .index("par_cheval", ["chevalId"])
    .index("par_jockey", ["jockeyId"])
    .index("par_entraineur", ["entraineurId"]),

  decisionsResultat: defineTable({
    courseId: v.id("courses"),
    type: v.union(
      v.literal("arrivee"),
      v.literal("officialisation"),
      v.literal("reclamation"),
      v.literal("correction"),
    ),
    avant: v.optional(v.any()),
    apres: v.any(),
    motif: v.optional(v.string()),
    auteurProfilId: v.id("profils"),
    le: v.number(),
  }).index("par_course", ["courseId"]),

  ratings: defineTable({
    chevalId: v.id("chevaux"),
    valeurCentiemes: v.number(),
    statut: statutRating,
    dateEffet: v.string(),
    baremeId: v.optional(v.id("baremes")),
    entrees: v.optional(v.any()),
    auteurProfilId: v.optional(v.id("profils")),
    approuveParProfilId: v.optional(v.id("profils")),
    approuveLe: v.optional(v.number()),
    remplaceId: v.optional(v.id("ratings")),
    ancienId,
  })
    .index("par_cheval_dateEffet", ["chevalId", "dateEffet"])
    .index("par_statut", ["statut"])
    .index("par_ancienId", ["ancienId"]),

  baremes: defineTable({
    version: v.string(),
    dateEffet: v.string(),
    parametres: v.any(),
    conversions: v.array(
      v.object({
        tunisieMinCentiemes: v.number(),
        tunisieMaxCentiemes: v.number(),
        franceCentiemes: v.number(),
        royaumeUniCentiemes: v.number(),
        emiratsCentiemes: v.number(),
        ifhaCentiemes: v.number(),
      }),
    ),
    statut: v.union(v.literal("brouillon"), v.literal("actif"), v.literal("retire")),
  })
    .index("par_version", ["version"])
    .index("par_statut", ["statut"]),

  referencesInternationales: defineTable({
    nomCheval: v.string(),
    pays: v.string(),
    ratingOfficielCentiemes: v.number(),
    ratingIfhaCentiemes: v.optional(v.number()),
    source: v.string(),
    verifie: v.boolean(),
    misAJourLe: v.string(),
  })
    .index("par_nom_pays", ["nomCheval", "pays"])
    .index("par_pays", ["pays"]),

  /**
   * Utilisateurs de Convex Auth. Les identifiants de connexion et les mots de
   * passe hachés vivent dans les composants `authUsername` et `authPassword`.
   */
  users: defineTable({
    nomAffiche: v.string(),
  }),

  /** Rôle et état du compte, un profil par utilisateur. */
  profils: defineTable({
    userId: v.id("users"),
    nomAffiche: v.string(),
    role,
    actif: v.boolean(),
    /** Mot de passe donné par un administrateur : à changer avant tout autre accès. */
    motDePasseProvisoire: v.boolean(),
    derniereConnexion: v.optional(v.number()),
    personneId: v.optional(v.id("personnes")),
    ancienId,
  })
    .index("par_user", ["userId"])
    .index("par_role_actif", ["role", "actif"])
    .index("par_personne", ["personneId"]),

  /** Journal des comptes : qui a fait quoi, quand. Jamais de mot de passe. */
  journalComptes: defineTable({
    profilId: v.id("profils"),
    auteurProfilId: v.optional(v.id("profils")),
    evenement: v.union(
      v.literal("creation"),
      v.literal("identite"),
      v.literal("role"),
      v.literal("activation"),
      v.literal("desactivation"),
      v.literal("reinitialisation"),
      v.literal("changement_mot_de_passe"),
    ),
    detail: v.optional(v.string()),
  }).index("par_profil", ["profilId"]),
});
