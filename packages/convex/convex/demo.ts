import { ConvexError, v } from "convex/values";
import { components, internal } from "./_generated/api";
import { internalAction, internalMutation, internalQuery } from "./_generated/server";
import { normaliserNom } from "./lib/formats";
import { calculerApresCourse } from "./ratings";

/**
 * Données fictives de démonstration pour le déploiement de développement.
 * Tous les noms commencent par TEST. Rejouable : ne fait rien si les données
 * existent déjà. Lancement : `npx convex run demo:remplir`.
 *
 * Les premiers éléments portent les anciens identifiants du jeu de
 * démonstration PostgreSQL : la recette et les tests navigateur ouvrent
 * ainsi des adresses stables, comme le ferait un ancien lien.
 */
const ANCIEN = (type: number, n: number) => `00000000-0000-4000-800${type}-${String(n).padStart(12, "0")}`;

export const remplir = internalMutation({
  args: {},
  handler: async (ctx) => {
    const deja = await ctx.db.query("hippodromes").withIndex("par_code", (q) => q.eq("code", "TST")).unique();
    if (deja) return { cree: false, courseIds: [] };

    const hippodromeId = await ctx.db.insert("hippodromes", {
      nom: "TEST Hippodrome", code: "TST", ville: "TEST Ville", pistes: ["plat"],
    });
    const reunionId = await ctx.db.insert("reunions", {
      hippodromeId, date: "2026-12-20", etatTerrain: "bon", statut: "courue",
    });
    const jockeys = [];
    for (const nom of ["Jockey Un", "Jockey Deux", "Jockey Trois", "Jockey Quatre"]) {
      const personneId = await ctx.db.insert("personnes", { type: "personne", prenom: "TEST", nom, nomAffiche: `TEST ${nom}` });
      await ctx.db.insert("licences", {
        personneId, type: "jockey", numero: `TEST-J-${jockeys.length + 1}`, statut: "active",
        ancienId: `jockey:${ANCIEN(4, jockeys.length + 1)}`,
      });
      jockeys.push(personneId);
    }
    const entraineurId = await ctx.db.insert("personnes", { type: "personne", prenom: "TEST", nom: "Entraîneur", nomAffiche: "TEST Entraîneur" });
    await ctx.db.insert("licences", {
      personneId: entraineurId, type: "entraineur", numero: "TEST-E-1", statut: "active", ancienId: `entraineur:${ANCIEN(3, 1)}`,
    });
    const chevaux = [];
    for (const nom of ["TEST Étoile", "TEST Vent", "TEST Sirocco", "TEST Oasis"]) {
      chevaux.push(await ctx.db.insert("chevaux", {
        nom, nomNormalise: normaliserNom(nom), immatriculation: `TEST-${chevaux.length + 1}`, statut: "actif",
        entraineurId, ancienId: ANCIEN(5, chevaux.length + 1),
      }));
    }

    const officielle = await ctx.db.insert("courses", {
      reunionId, date: "2026-12-20", numero: 1, nom: "TEST Prix de démonstration", heureDepart: "14:35", distanceM: 1600,
      piste: "plat", categorie: "Pur Sang Arabe", allocationMillimes: 12_000_000, partantsMax: 12,
      statut: "officielle", officialiseeLe: Date.parse("2026-12-20T14:45:00+01:00"), ancienId: ANCIEN(6, 1),
    });
    const arrivee = [
      { place: 1, tempsMs: 98_420, ecart: undefined },
      { place: 2, tempsMs: undefined, ecart: "courte tête" },
      { place: 2, tempsMs: undefined, ecart: "ex æquo" },
      { place: undefined, tempsMs: undefined, ecart: undefined },
    ];
    for (const [i, a] of arrivee.entries()) {
      await ctx.db.insert("partants", {
        courseId: officielle, chevalId: chevaux[i]!, jockeyId: jockeys[i], entraineurId, dossard: i + 1, poidsG: 57_500,
        statut: a.place ? "couru" : "non_partant",
        placeArrivee: a.place, placeOfficielle: a.place, exAequo: a.place === 2,
        tempsMs: a.tempsMs, ecartTexte: a.ecart,
      });
    }
    // Ratings de démonstration calculés comme à une vraie officialisation.
    await calculerApresCourse(ctx, (await ctx.db.get(officielle))!, undefined);
    const programmee = await ctx.db.insert("courses", {
      reunionId, date: "2026-12-20", numero: 2, nom: "TEST Prix à venir", heureDepart: "15:10", distanceM: 2000,
      piste: "plat", allocationMillimes: 8_500_000, partantsMax: 10, statut: "programmee", ancienId: ANCIEN(6, 2),
    });
    for (const [i, chevalId] of chevaux.slice(0, 3).entries()) {
      await ctx.db.insert("partants", { courseId: programmee, chevalId, jockeyId: jockeys[i], dossard: i + 1, statut: "declare" });
    }
    return { cree: true, courseIds: [officielle, programmee] };
  },
});

/** Identifiants des comptes déjà en base (pour la garde de comptesRecette). */
export const identifiants = internalQuery({
  args: {},
  handler: async (ctx) => {
    const profils = await ctx.db.query("profils").take(1000);
    return await Promise.all(
      profils.map((p) => ctx.runQuery(components.authUsername.public.getUsername, { userId: p.userId })),
    );
  },
});

const ROLES_RECETTE = ["membre", "operateur", "administrateur"] as const;

/**
 * Comptes fictifs de recette (test-membre, test-operateur,
 * test-administrateur), avec un mot de passe définitif donné. Pour une base
 * de test jetable seulement : refuse dès qu'un autre compte existe.
 * Lancement : `npx convex run demo:comptesRecette '{"motDePasse":"…"}'`.
 */
export const comptesRecette = internalAction({
  args: { motDePasse: v.string() },
  handler: async (ctx, { motDePasse }) => {
    const existants = await ctx.runQuery(internal.demo.identifiants, {});
    if (existants.some((id) => id === null || !id.startsWith("test-"))) {
      throw new ConvexError({ code: "BASE_NON_FICTIVE" });
    }
    for (const role of ROLES_RECETTE) {
      const identifiant = `test-${role}`;
      if (existants.includes(identifiant)) continue;
      await ctx.runMutation(internal.comptes.creerInterne, {
        identifiant,
        nomAffiche: `TEST ${role}`,
        role,
        motDePasse,
        definitif: true,
      });
    }
    return null;
  },
});
