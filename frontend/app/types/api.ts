/**
 * Formes des réponses JSON de l'API Nest consommées par les loaders.
 * Ces types décrivent ce que les écrans lisent ; ils ne valident pas la réponse.
 * La validation à l'exécution viendra avec la refonte des données (étape 04).
 */

export interface HomeCourseResult {
  horse: string;
  jockey: string;
}

/** Élément de `GET /api/courses` tel qu'affiché sur l'accueil. */
export interface HomeCourse {
  id: string;
  name: string;
  status: string;
  date: string;
  time?: string;
  location?: string;
  distance?: number;
  surface?: string;
  category?: string;
  participants?: number;
  results?: HomeCourseResult[];
}

export interface CoursesResponse {
  courses?: HomeCourse[];
}

/** Élément de `GET /api/horses` (liste du tableau de bord). */
export interface ApiHorse {
  id: string | number;
  name: string;
  age?: number;
  sex?: string;
  color?: string;
  breed?: string;
  origin?: string;
  status?: string;
  rating: number;
  races: number;
  wins: number;
  lastRace?: string;
  dateOfBirth?: string;
  registrationNumber?: string;
  ownerId?: string;
  trainerId?: string;
  height?: string;
  weight?: string;
  isActive?: boolean;
  [key: string]: unknown;
}

export interface HorsesResponse {
  horses?: ApiHorse[];
  stats?: Record<string, number>;
  meta?: { source?: string };
}

/** Élément de `GET /api/courses` (liste du tableau de bord). */
export interface ApiCourse {
  id: string | number;
  name: string;
  status: string;
  date: string;
  time?: string;
  location?: string;
  category: string;
  distance?: number;
  prize: number;
  participants?: number;
  participantCount?: number;
  winner?: string;
}

export interface DashboardCoursesResponse {
  courses?: ApiCourse[];
  stats?: Record<string, number>;
}

/** Élément de la liste des ratings. */
export interface ApiHorseRating {
  id: string | number;
  horseName: string;
  currentRating: number;
  previousRating?: number;
  change: number;
  trend: string;
  races?: number;
  consistency: string;
  lastUpdated: string;
}

export interface RatingsResponse {
  horses?: ApiHorseRating[];
}

/** Cheval tel que listé par les écrans de calcul et de conversion de rating. */
export interface RatingCandidate {
  id: string;
  name: string;
  currentRating: number;
  lastRace?: string;
  [key: string]: unknown;
}

export interface RatingCandidatesResponse {
  horses?: RatingCandidate[];
}
