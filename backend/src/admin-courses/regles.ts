import type { Arrivee, Partants } from './admin-courses.schemas';

/**
 * Règles métier de la saisie, sans base de données : chaque fonction renvoie
 * la liste des erreurs, en français, vide si la saisie est acceptable.
 */

function doublons<T>(valeurs: T[]): T[] {
  const vus = new Set<T>();
  const doubles = new Set<T>();
  for (const v of valeurs) (vus.has(v) ? doubles : vus).add(v);
  return [...doubles];
}

export function verifierPartants(
  saisie: Partants['partants'],
  partantsMax: number | null,
): string[] {
  const erreurs: string[] = [];
  if (doublons(saisie.map((p) => p.chevalId)).length)
    erreurs.push('Un cheval est inscrit deux fois.');
  for (const n of doublons(saisie.map((p) => p.numero)))
    erreurs.push(`Le numéro ${n} est donné à plusieurs chevaux.`);
  for (const c of doublons(
    saisie.map((p) => p.corde).filter((c): c is number => c != null),
  ))
    erreurs.push(`La corde ${c} est donnée à plusieurs chevaux.`);
  const montes = saisie.filter((p) => !p.nonPartant && p.jockeyId);
  if (doublons(montes.map((p) => p.jockeyId)).length)
    erreurs.push('Un jockey monte deux chevaux dans la même course.');
  const partants = saisie.filter((p) => !p.nonPartant).length;
  if (partantsMax != null && partants > partantsMax)
    erreurs.push(
      `${partants} partants pour ${partantsMax} places au maximum dans cette course.`,
    );
  for (const p of saisie)
    if (!p.nonPartant && p.motifNonPartant)
      erreurs.push(
        `Le numéro ${p.numero} a un motif de non-partant mais n'est pas déclaré non partant.`,
      );
  return erreurs;
}

/**
 * Places officielles : la place d'un cheval est 1 + le nombre de chevaux
 * classés strictement devant lui. Deux premiers ex æquo donnent 1, 1, 3.
 */
export function placesCoherentes(places: number[]): boolean {
  const triees = [...places].sort((a, b) => a - b);
  return triees.every(
    (place) => place === 1 + triees.filter((p) => p < place).length,
  );
}

export function verifierArrivee(
  saisie: Arrivee['arrivee'],
  partants: { chevalId: string; nonPartant: boolean }[],
): string[] {
  const erreurs: string[] = [];
  const parCheval = new Map(partants.map((p) => [p.chevalId, p]));
  if (doublons(saisie.map((l) => l.chevalId)).length)
    erreurs.push('Un cheval apparaît deux fois dans l’arrivée.');
  for (const l of saisie) {
    const p = parCheval.get(l.chevalId);
    if (!p)
      erreurs.push('Un cheval de l’arrivée n’est pas inscrit dans la course.');
    else if (p.nonPartant)
      erreurs.push('Un cheval non partant ne peut pas figurer dans l’arrivée.');
    if (!l.disqualifie && l.motifDisqualification)
      erreurs.push(
        'Un motif de disqualification est donné pour un cheval non disqualifié.',
      );
  }
  const classes = saisie.filter((l) => !l.disqualifie).map((l) => l.place);
  if (!classes.includes(1)) erreurs.push('Aucun cheval classé premier.');
  else if (!placesCoherentes(classes))
    erreurs.push(
      'Places incohérentes : après des ex æquo, la place suivante saute (exemple : 1, 1, 3).',
    );
  const nbPartants = partants.filter((p) => !p.nonPartant).length;
  if (saisie.length > nbPartants)
    erreurs.push('Plus de chevaux dans l’arrivée que de partants.');
  return erreurs;
}
