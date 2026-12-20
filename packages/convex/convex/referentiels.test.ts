import { describe, expect, test } from "vitest";
import { api } from "./_generated/api";
import { preparer } from "./test.setup";

const jockey = (numero: string, nom = "Jockey") => ({
  personne: { type: "personne" as const, prenom: "TEST", nom },
  licence: { type: "jockey" as const, numero, statut: "active" as const },
});

describe("référentiels", () => {
  test("réservés aux opérateurs et administrateurs", async () => {
    const { en } = await preparer();
    await expect(en("membre").query(api.referentiels.liste, { type: "chevaux" })).rejects.toThrow(/INTERDIT/);
    await expect(
      en("membre").mutation(api.referentiels.enregistrerHippodrome, { nom: "TEST", code: "T", pistes: ["plat"] }),
    ).rejects.toThrow(/INTERDIT/);
  });

  test("chevaux : immatriculation unique, champs vidés effacés, retrait sans suppression", async () => {
    const { en } = await preparer();
    const op = en("operateur");
    const id = await op.mutation(api.referentiels.enregistrerCheval, {
      nom: "  TEST Éclair ",
      immatriculation: "TEST-1",
      robe: "Bai",
      actif: true,
    });
    await expect(
      op.mutation(api.referentiels.enregistrerCheval, { nom: "TEST Autre", immatriculation: "TEST-1", actif: true }),
    ).rejects.toThrow(/IMMATRICULATION_DEJA_PRISE/);
    await op.mutation(api.referentiels.enregistrerCheval, { id, nom: "TEST Éclair", immatriculation: "TEST-1", robe: " ", actif: false });
    const c = await op.query(api.referentiels.cheval, { id });
    expect(c).toMatchObject({ nom: "TEST Éclair", nomNormalise: "TEST ECLAIR", statut: "retire" });
    expect(c?.robe).toBeUndefined();
    expect(await op.query(api.referentiels.liste, { type: "chevaux" })).toEqual([
      { id, libelle: "TEST Éclair", detail: "TEST-1", actif: false },
    ]);
  });

  test("le propriétaire et l'entraîneur d'un cheval doivent être licenciés comme tels", async () => {
    const { en } = await preparer();
    const op = en("operateur");
    const licenceId = await op.mutation(api.referentiels.enregistrerLicencie, jockey("TEST-J-1"));
    const personneId = (await op.query(api.referentiels.licencie, { id: licenceId }))!.personne!._id;
    await expect(
      op.mutation(api.referentiels.enregistrerCheval, { nom: "TEST", immatriculation: "TEST-9", entraineurId: personneId, actif: true }),
    ).rejects.toThrow(/ENTRAINEUR_SANS_LICENCE/);
    // La même personne peut aussi devenir entraîneur.
    await op.mutation(api.referentiels.enregistrerLicencie, {
      personneId,
      personne: { type: "personne", prenom: "TEST", nom: "Jockey" },
      licence: { type: "entraineur", numero: "TEST-E-1", statut: "active" },
    });
    await expect(
      op.mutation(api.referentiels.enregistrerCheval, { nom: "TEST", immatriculation: "TEST-9", entraineurId: personneId, actif: true }),
    ).resolves.toBeDefined();
    const fiche = await op.query(api.referentiels.licencie, { id: licenceId });
    expect(fiche!.autresLicences.map((l) => l.type)).toEqual(["entraineur"]);
  });

  test("licenciés : numéro unique (en majuscules), une licence par type et par personne", async () => {
    const { en } = await preparer();
    const op = en("operateur");
    const id = await op.mutation(api.referentiels.enregistrerLicencie, jockey("test-j-1"));
    await expect(op.mutation(api.referentiels.enregistrerLicencie, jockey("TEST-J-1", "Autre"))).rejects.toThrow(/NUMERO_LICENCE_DEJA_PRIS/);
    const personneId = (await op.query(api.referentiels.licencie, { id }))!.personne!._id;
    await expect(op.mutation(api.referentiels.enregistrerLicencie, { ...jockey("TEST-J-2"), personneId })).rejects.toThrow(/LICENCE_DEJA_TENUE/);
    await op.mutation(api.referentiels.enregistrerLicencie, { ...jockey("TEST-J-1", "Renommé"), id });
    const liste = await op.query(api.referentiels.liste, { type: "licencies", typeLicence: "jockey" });
    expect(liste).toMatchObject([{ id, libelle: "TEST Renommé", detail: "Jockey TEST-J-1", actif: true }]);
  });

  test("hippodromes : code en majuscules, unique, au moins une piste", async () => {
    const { en } = await preparer();
    const op = en("operateur");
    await op.mutation(api.referentiels.enregistrerHippodrome, { nom: "TEST Ksar Saïd", code: "ksr", pistes: ["plat", "plat"] });
    await expect(op.mutation(api.referentiels.enregistrerHippodrome, { nom: "TEST", code: "KSR", pistes: ["plat"] })).rejects.toThrow(/CODE_DEJA_PRIS/);
    await expect(op.mutation(api.referentiels.enregistrerHippodrome, { nom: "TEST", code: "K S", pistes: ["plat"] })).rejects.toThrow(/CODE_INVALIDE/);
    await expect(op.mutation(api.referentiels.enregistrerHippodrome, { nom: "TEST", code: "X", pistes: [] })).rejects.toThrow(/PISTE_MANQUANTE/);
    expect(await op.query(api.referentiels.liste, { type: "hippodromes" })).toMatchObject([{ libelle: "TEST Ksar Saïd", detail: "KSR" }]);
  });
});
