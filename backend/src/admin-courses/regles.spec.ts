import { placesCoherentes, verifierArrivee, verifierPartants } from './regles';

const partant = (
  chevalId: string,
  numero: number,
  autres: Record<string, unknown> = {},
) => ({
  chevalId,
  numero,
  jockeyId: `j-${chevalId}`,
  corde: null,
  poidsKg: null,
  nonPartant: false,
  motifNonPartant: null,
  ...autres,
});
const ligne = (chevalId: string, place: number, disqualifie = false) => ({
  chevalId,
  place,
  disqualifie,
  motifDisqualification: null,
  tempsSecondes: null,
  longueurs: null,
});
const inscrits = ['a', 'b', 'c', 'd'].map((c) => ({
  chevalId: c,
  nonPartant: false,
}));

describe('places officielles', () => {
  it.each([
    [[1, 2, 3], true],
    [[1, 1, 3], true],
    [[1, 2, 2, 4], true],
    [[3, 1, 2], true],
    [[1, 1, 2], false],
    [[1, 3], false],
    [[2, 3], false],
  ])('%j → %s', (places, attendu) => {
    expect(placesCoherentes(places)).toBe(attendu);
  });
});

describe('vérification des partants', () => {
  it('liste correcte acceptée', () => {
    expect(verifierPartants([partant('a', 1), partant('b', 2)], 10)).toEqual(
      [],
    );
  });

  it('doublons de cheval, de numéro, de corde et de jockey refusés', () => {
    const erreurs = verifierPartants(
      [
        partant('a', 1, { corde: 4, jockeyId: 'j1' }),
        partant('a', 1, { corde: 4, jockeyId: 'j1' }),
      ],
      null,
    );
    expect(erreurs).toEqual([
      'Un cheval est inscrit deux fois.',
      'Le numéro 1 est donné à plusieurs chevaux.',
      'La corde 4 est donnée à plusieurs chevaux.',
      'Un jockey monte deux chevaux dans la même course.',
    ]);
  });

  it('un jockey peut figurer sur un non-partant et un partant', () => {
    expect(
      verifierPartants(
        [
          partant('a', 1, { jockeyId: 'j1', nonPartant: true }),
          partant('b', 2, { jockeyId: 'j1' }),
        ],
        null,
      ),
    ).toEqual([]);
  });

  it('plus de partants que de places refusé ; les non-partants ne comptent pas', () => {
    expect(
      verifierPartants([partant('a', 1), partant('b', 2), partant('c', 3)], 2),
    ).toEqual(['3 partants pour 2 places au maximum dans cette course.']);
    expect(
      verifierPartants(
        [
          partant('a', 1),
          partant('b', 2),
          partant('c', 3, { nonPartant: true }),
        ],
        2,
      ),
    ).toEqual([]);
  });
});

describe("vérification de l'arrivée", () => {
  it('arrivée simple et ex æquo acceptées', () => {
    expect(verifierArrivee([ligne('a', 1), ligne('b', 2)], inscrits)).toEqual(
      [],
    );
    expect(
      verifierArrivee([ligne('a', 1), ligne('b', 1), ligne('c', 3)], inscrits),
    ).toEqual([]);
  });

  it('disqualifié hors classement : les autres places restent cohérentes', () => {
    expect(
      verifierArrivee(
        [ligne('a', 1, true), ligne('b', 1), ligne('c', 2)],
        inscrits,
      ),
    ).toEqual([]);
  });

  it('places incohérentes, pas de premier, cheval absent ou non partant refusés', () => {
    expect(
      verifierArrivee([ligne('a', 1), ligne('b', 1), ligne('c', 2)], inscrits),
    ).toEqual([
      'Places incohérentes : après des ex æquo, la place suivante saute (exemple : 1, 1, 3).',
    ]);
    expect(verifierArrivee([ligne('a', 2)], inscrits)).toEqual([
      'Aucun cheval classé premier.',
    ]);
    expect(verifierArrivee([ligne('z', 1)], inscrits)).toEqual([
      'Un cheval de l’arrivée n’est pas inscrit dans la course.',
    ]);
    expect(
      verifierArrivee(
        [ligne('a', 1)],
        [{ chevalId: 'a', nonPartant: true }, ...inscrits.slice(1)],
      ),
    ).toEqual(['Un cheval non partant ne peut pas figurer dans l’arrivée.']);
  });

  it('cheval en double refusé', () => {
    expect(verifierArrivee([ligne('a', 1), ligne('a', 2)], inscrits)).toContain(
      'Un cheval apparaît deux fois dans l’arrivée.',
    );
  });
});
