import { enTetesVisiteur } from "~/utils/auth.server";


export interface DashboardStats {
  totalCourses: number;
  totalChevaux: number;
  totalJockeys: number;
  totalUtilisateurs: number;
  coursesThisMonth: number;
  coursesCompleted: number;
  coursesScheduled: number;
}

export interface MonthlyRaceData {
  mois: string;
  courses: number;
  participants: number;
}

export interface HorsePerformance {
  nom: string;
  victoires: number;
  courses: number;
  winRate: number;
}

export interface RaceTypeData {
  name: string;
  value: number;
  color: string;
}

export interface CourseRecente {
  id: string;
  name: string;
  date: string;
  time: string;
  status: string;
  racecourse: string;
  participants: number;
}

export interface ResumeTableauDeBord {
  stats: DashboardStats;
  monthlyData: MonthlyRaceData[];
  horsePerformance: HorsePerformance[];
  raceTypes: RaceTypeData[];
  recentRaces: CourseRecente[];
}

/**
 * Résumé du tableau de bord, lu dans l'API (PostgreSQL via Prisma).
 * Les requêtes directes à Supabase ont été retirées : le projet Supabase
 * n'existe plus. En cas d'échec, l'erreur remonte : pas de chiffres inventés ici.
 */
export async function getResumeTableauDeBord(
  request: Request,
  apiUrl = process.env.API_URL_INTERNE || "http://localhost:3000",
): Promise<ResumeTableauDeBord> {
  // Réservé aux administrateurs : on agit avec la session du visiteur.
  const reponse = await fetch(`${apiUrl}/api/dashboard/resume-admin`, {
    headers: { accept: "application/json", ...enTetesVisiteur(request) },
    signal: AbortSignal.timeout(5000),
  });
  if (!reponse.ok) throw new Error(`Résumé du tableau de bord : HTTP ${reponse.status}`);
  return (await reponse.json()) as ResumeTableauDeBord;
}
