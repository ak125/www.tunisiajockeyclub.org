import { describe, expect, test } from "vitest";
import { api, internal } from "./_generated/api";
import { base, connecter, creerCompte, MOT_DE_PASSE_TEST, preparer } from "./test.setup";

const NOUVEAU = "TEST-nouveau-mot-de-passe";

describe("connexion", () => {
  test("refuse un mauvais mot de passe et un identifiant inconnu", async () => {
    const t = base();
    await creerCompte(t, "test-a", "membre");
    const mauvais = await t.mutation(api.auth.signInWithUsernamePassword, { username: "test-a", password: "faux-faux-faux" });
    expect(mauvais.status).toBe("error");
    const inconnu = await t.mutation(api.auth.signInWithUsernamePassword, { username: "personne", password: MOT_DE_PASSE_TEST });
    expect(inconnu.status).toBe("error");
  });

  test("l'inscription libre n'existe pas", () => {
    expect(Object.keys(api.auth)).not.toContain("signUpWithUsernamePassword");
  });

  test("un visiteur n'a pas de compte", async () => {
    const t = base();
    expect(await t.query(api.comptes.moi, {})).toBeNull();
  });

  test("un compte désactivé ne peut plus se connecter", async () => {
    const { t, en, comptes } = await preparer();
    await en("administrateur").mutation(api.comptes.changerActivation, { profilId: comptes.membre, actif: false });
    await expect(connecter(t, "test-membre")).rejects.toThrow(/COMPTE_DESACTIVE/);
  });
});

describe("mot de passe provisoire", () => {
  test("un nouveau compte doit changer son mot de passe avant tout", async () => {
    const { t } = await preparer();
    await creerCompte(t, "test-nouveau", "operateur", { provisoire: true });
    const nouveau = await connecter(t, "test-nouveau");
    expect(await nouveau.query(api.comptes.moi, {})).toMatchObject({ motDePasseProvisoire: true, identifiant: "test-nouveau" });
    const hippodromeId = await t.run((c) => c.db.insert("hippodromes", { nom: "TEST", code: "TST", pistes: ["plat"] }));
    await expect(
      nouveau.mutation(api.courses.creerReunion, { hippodromeId, date: "2026-12-20" }),
    ).rejects.toThrow(/MOT_DE_PASSE_A_CHANGER/);

    expect(await nouveau.mutation(api.comptes.changerMotDePasse, { actuel: MOT_DE_PASSE_TEST, nouveau: NOUVEAU })).toEqual({ ok: true });
    await expect(nouveau.mutation(api.courses.creerReunion, { hippodromeId, date: "2026-12-20" })).resolves.toBeDefined();
  });

  test("le changement vérifie l'actuel et les règles, sans rien écrire en cas d'erreur", async () => {
    const { en } = await preparer();
    const m = en("membre");
    expect(await m.mutation(api.comptes.changerMotDePasse, { actuel: MOT_DE_PASSE_TEST, nouveau: "court" })).toEqual({ ok: false, erreur: "TROP_COURT" });
    expect(await m.mutation(api.comptes.changerMotDePasse, { actuel: MOT_DE_PASSE_TEST, nouveau: ` ${NOUVEAU}` })).toEqual({ ok: false, erreur: "ESPACES_AUTOUR" });
    expect(await m.mutation(api.comptes.changerMotDePasse, { actuel: MOT_DE_PASSE_TEST, nouveau: MOT_DE_PASSE_TEST })).toEqual({ ok: false, erreur: "IDENTIQUE" });
    expect(await m.mutation(api.comptes.changerMotDePasse, { actuel: "pas-le-bon-du-tout", nouveau: NOUVEAU })).toEqual({
      ok: false,
      erreur: "MOT_DE_PASSE_ACTUEL_INCORRECT",
    });
  });

  test("changer son mot de passe ferme ses autres sessions, pas la sienne", async () => {
    const { t } = await preparer();
    await creerCompte(t, "test-double", "membre");
    const ici = await connecter(t, "test-double");
    const ailleurs = await connecter(t, "test-double");
    expect(await ici.mutation(api.comptes.changerMotDePasse, { actuel: MOT_DE_PASSE_TEST, nouveau: NOUVEAU })).toEqual({ ok: true });
    expect(await ici.query(api.comptes.moi, {})).not.toBeNull();
    expect(await ailleurs.query(api.comptes.moi, {})).toBeNull();
    await expect(connecter(t, "test-double")).rejects.toThrow();
    await expect(connecter(t, "test-double", NOUVEAU)).resolves.toBeDefined();
  });
});

describe("administration des comptes", () => {
  test("seul l'administrateur crée un compte ; le mot de passe provisoire fonctionne", async () => {
    const { t, en } = await preparer();
    const args = { identifiant: "Test-Cree", nomAffiche: "TEST Créé", role: "membre" as const };
    await expect(en("operateur").action(api.comptes.creer, args)).rejects.toThrow(/INTERDIT/);
    const { motDePasseProvisoire } = await en("administrateur").action(api.comptes.creer, args);
    expect(motDePasseProvisoire).toHaveLength(16);
    const cree = await connecter(t, "test-cree", motDePasseProvisoire);
    expect(await cree.query(api.comptes.moi, {})).toMatchObject({ identifiant: "test-cree", motDePasseProvisoire: true });
    await expect(en("administrateur").action(api.comptes.creer, args)).rejects.toThrow(/IDENTIFIANT_PRIS/);
  });

  test("la liste et le journal sont réservés à l'administrateur, sans mot de passe", async () => {
    const { en, comptes } = await preparer();
    await expect(en("operateur").query(api.comptes.liste, {})).rejects.toThrow(/INTERDIT/);
    const liste = await en("administrateur").query(api.comptes.liste, {});
    expect(liste).toHaveLength(3);
    await en("administrateur").mutation(api.comptes.changerRole, { profilId: comptes.membre, role: "operateur" });
    const journal = await en("administrateur").query(api.comptes.journal, { profilId: comptes.membre });
    expect(journal.map((e) => e.evenement)).toEqual(expect.arrayContaining(["creation", "role"]));
    expect(JSON.stringify([liste, journal])).not.toContain(MOT_DE_PASSE_TEST);
  });

  test("un changement de rôle s'applique sans reconnexion", async () => {
    const { t, en, comptes } = await preparer();
    const hippodromeId = await t.run((c) => c.db.insert("hippodromes", { nom: "TEST", code: "TST", pistes: ["plat"] }));
    await expect(en("membre").mutation(api.courses.creerReunion, { hippodromeId, date: "2026-12-20" })).rejects.toThrow(/INTERDIT/);
    await en("administrateur").mutation(api.comptes.changerRole, { profilId: comptes.membre, role: "operateur" });
    await expect(en("membre").mutation(api.courses.creerReunion, { hippodromeId, date: "2026-12-20" })).resolves.toBeDefined();
  });

  test("désactiver un compte ferme ses sessions", async () => {
    const { en, comptes } = await preparer();
    await en("administrateur").mutation(api.comptes.changerActivation, { profilId: comptes.operateur, actif: false });
    expect(await en("operateur").query(api.comptes.moi, {})).toBeNull();
  });

  test("il reste toujours un administrateur actif, et on ne se retire pas ses droits", async () => {
    const { t, en, comptes } = await preparer();
    const admin = en("administrateur");
    await expect(admin.mutation(api.comptes.changerRole, { profilId: comptes.administrateur, role: "membre" })).rejects.toThrow(/PROPRE_COMPTE/);
    await expect(admin.mutation(api.comptes.changerActivation, { profilId: comptes.administrateur, actif: false })).rejects.toThrow(/PROPRE_COMPTE/);

    await creerCompte(t, "test-admin-2", "administrateur");
    const admin2 = await connecter(t, "test-admin-2");
    // Avec deux administrateurs actifs, l'un peut retirer les droits de l'autre.
    await admin2.mutation(api.comptes.changerRole, { profilId: comptes.administrateur, role: "membre" });
    await expect(admin.query(api.comptes.liste, {})).rejects.toThrow(/INTERDIT/);
  });

  test("réinitialiser un mot de passe ferme les sessions et impose un nouveau changement", async () => {
    const { t, en, comptes } = await preparer();
    const { motDePasseProvisoire } = await en("administrateur").action(api.comptes.reinitialiserMotDePasse, { profilId: comptes.membre });
    expect(await en("membre").query(api.comptes.moi, {})).toBeNull();
    await expect(connecter(t, "test-membre")).rejects.toThrow();
    const m = await connecter(t, "test-membre", motDePasseProvisoire);
    expect(await m.query(api.comptes.moi, {})).toMatchObject({ motDePasseProvisoire: true });
  });

  test("le premier administrateur ne s'amorce qu'une fois", async () => {
    const t = base();
    const { motDePasseProvisoire } = await t.action(internal.comptes.amorcer, { identifiant: "test-premier", nomAffiche: "TEST Premier" });
    await expect(connecter(t, "test-premier", motDePasseProvisoire)).resolves.toBeDefined();
    await expect(t.action(internal.comptes.amorcer, { identifiant: "test-autre", nomAffiche: "TEST Autre" })).rejects.toThrow(/ADMINISTRATEUR_EXISTANT/);
  });
});

describe("fiche et modification d'un compte", () => {
  test("fiche : réservée aux administrateurs, signale son propre compte", async () => {
    const { en, comptes } = await preparer();
    const a = en("administrateur");
    expect((await a.query(api.comptes.fiche, { profilId: comptes.membre }))?.estMoi).toBe(false);
    expect((await a.query(api.comptes.fiche, { profilId: comptes.administrateur }))?.estMoi).toBe(true);
    await expect(en("operateur").query(api.comptes.fiche, { profilId: comptes.membre })).rejects.toThrow(/INTERDIT/);
  });

  test("modifier : nom, rôle et activation en une fois, chacun journalisé", async () => {
    const { en, comptes } = await preparer();
    const a = en("administrateur");
    await a.mutation(api.comptes.modifier, { profilId: comptes.membre, nomAffiche: "TEST Renommé", role: "operateur", actif: false });
    const f = await a.query(api.comptes.fiche, { profilId: comptes.membre });
    expect(f).toMatchObject({ nomAffiche: "TEST Renommé", role: "operateur", actif: false });
    const evenements = (await a.query(api.comptes.journal, { profilId: comptes.membre })).map((l) => l.evenement);
    expect(evenements).toEqual(expect.arrayContaining(["identite", "role", "desactivation"]));
  });

  test("modifier : rien n'est écrit si un garde-fou refuse", async () => {
    const { en, comptes } = await preparer();
    const a = en("administrateur");
    await expect(
      a.mutation(api.comptes.modifier, { profilId: comptes.administrateur, nomAffiche: "TEST Autre nom", role: "membre" }),
    ).rejects.toThrow(/PROPRE_COMPTE/);
    expect((await a.query(api.comptes.fiche, { profilId: comptes.administrateur }))?.nomAffiche).toBe("TEST test-administrateur");
    // Son propre nom, sans rôle ni activation : permis.
    await a.mutation(api.comptes.modifier, { profilId: comptes.administrateur, nomAffiche: "TEST Admin" });
    expect((await a.query(api.comptes.moi, {}))?.nomAffiche).toBe("TEST Admin");
  });
});

describe("format de l'identifiant", () => {
  test("refuse les identifiants hors règle, accepte prenom.nom", async () => {
    const { en } = await preparer();
    const a = en("administrateur");
    for (const identifiant of ["ab", "avec espace", "é.accent", ".point-devant", "a".repeat(65)]) {
      await expect(a.action(api.comptes.creer, { identifiant, nomAffiche: "TEST X", role: "membre" })).rejects.toThrow(
        /IDENTIFIANT_INVALIDE/,
      );
    }
    const r = await a.action(api.comptes.creer, { identifiant: "test.prenom-nom_2", nomAffiche: "TEST Y", role: "membre" });
    expect(r.motDePasseProvisoire).toHaveLength(16);
  });
});

test("fiche : un identifiant mal formé donne null", async () => {
  const { en } = await preparer();
  expect(await en("administrateur").query(api.comptes.fiche, { profilId: "pas-un-id" })).toBeNull();
});
