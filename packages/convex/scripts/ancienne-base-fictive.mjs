// Ancienne base FICTIVE, au format de la sauvegarde Supabase (tables et
// colonnes de l'époque). Sert à répéter le transfert sur le déploiement de
// développement sans aucune donnée réelle : tous les noms commencent par
// TEST, aucun e-mail, aucun téléphone. Déterministe.

const id = (type, n) => `00000000-0000-4000-a${String(type).padStart(3, "0")}-${String(n).padStart(12, "0")}`;

export function ancienneBaseFictive({ hippodromes = 3, dates = 3, coursesParReunion = 4, chevaux = 240, partantsParCourse = 10 } = {}) {
  const users = [];
  const personnes = (type, nombre, champsLicence) =>
    Array.from({ length: nombre }, (_, i) => {
      const n = i + 1;
      const userId = n % 2 === 0 || type !== 3 ? id(1, type * 1000 + n) : null;
      if (userId) users.push({ id: userId, first_name: "TEST", last_name: `${["", "Jockey", "Entraîneur", "Propriétaire"][type]} ${n}` });
      return { id: id(10 + type, n), user_id: userId, is_active: n % 17 !== 0, ...champsLicence(n) };
    });
  const jockeys = personnes(1, 30, (n) => ({ license_number: `TEST-J-${n}` }));
  const trainers = personnes(2, 12, (n) => ({ license_number: `TEST-E-${n}` }));
  const owners = personnes(3, 20, (n) => ({ registration_number: `TEST-P-${n}`, stable_name: `TEST Écurie ${n}`, colors_description: "TEST casaque" }));

  const racecourses = Array.from({ length: hippodromes }, (_, i) => ({
    id: id(20, i + 1), name: `TEST Hippodrome ${i + 1}`, code: `TF${i + 1}`, location: `TEST Ville ${i + 1}`,
  }));
  const horses = Array.from({ length: chevaux }, (_, i) => ({
    id: id(30, i + 1),
    name: `TEST Cheval ${i + 1}`,
    registration_number: `TEST-CH-${i + 1}`,
    sex: ["stallion", "mare", "gelding"][i % 3],
    owner_id: owners[i % owners.length].id,
    trainer_id: trainers[i % trainers.length].id,
    current_rating: i % 4 === 0 ? `${50 + (i % 30)}.25` : null,
    updated_at: "2026-11-01T10:00:00",
  }));

  const races = [];
  const race_entries = [];
  const race_results = [];
  let h = 0;
  for (let c = 0; c < hippodromes; c++) {
    for (let d = 0; d < dates; d++) {
      for (let numero = 1; numero <= coursesParReunion; numero++) {
        const n = races.length + 1;
        const terminee = d < dates - 1;
        const course = {
          id: id(40, n), racecourse_id: racecourses[c].id, race_date: `2026-11-${String(10 + d * 7).padStart(2, "0")}`,
          race_number: numero, race_time: `${13 + numero}:30:00`, name: `TEST Prix ${n}`, distance_meters: 1200 + 200 * numero,
          prize_money: `${3000 + n * 125}.500`, status: terminee ? "finished" : "scheduled", race_type: "flat",
        };
        races.push(course);
        const arrivants = [];
        for (let p = 0; p < partantsParCourse; p++) {
          const cheval = horses[h++ % horses.length];
          const nonPartant = p === partantsParCourse - 1 && n % 5 === 0;
          race_entries.push({
            id: id(50, race_entries.length + 1), race_id: course.id, horse_id: cheval.id, jockey_id: jockeys[(n + p) % jockeys.length].id,
            weight_carried_kg: `${54 + (p % 4)}.5`, cloth_number: p + 1, odds: "9.9", scratched: nonPartant,
          });
          if (terminee && !nonPartant) arrivants.push(cheval);
        }
        // Arrivée : un ex æquo à la 1re place toutes les 6 courses, un disqualifié toutes les 7.
        arrivants.forEach((cheval, k) => {
          const position = n % 6 === 0 && k === 1 ? 1 : k + 1;
          race_results.push({
            id: id(60, race_results.length + 1), race_id: course.id, horse_id: cheval.id, position,
            time_seconds: `${80 + k * 0.35}`, lengths_behind: k === 0 ? "0" : `${k * 0.75}`, disqualified: n % 7 === 0 && k === 2,
          });
        });
      }
    }
  }
  return { users, racecourses, jockeys, trainers, owners, horses, races, race_entries, race_results };
}
