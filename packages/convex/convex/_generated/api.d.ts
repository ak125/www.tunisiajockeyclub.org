/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as auth from "../auth.js";
import type * as chevaux from "../chevaux.js";
import type * as comptes from "../comptes.js";
import type * as courses from "../courses.js";
import type * as demo from "../demo.js";
import type * as entretien from "../entretien.js";
import type * as espace from "../espace.js";
import type * as importation from "../importation.js";
import type * as lib_acces from "../lib/acces.js";
import type * as lib_calculRating from "../lib/calculRating.js";
import type * as lib_ecarts from "../lib/ecarts.js";
import type * as lib_formats from "../lib/formats.js";
import type * as lib_import from "../lib/import.js";
import type * as publiques from "../publiques.js";
import type * as rapprochement from "../rapprochement.js";
import type * as ratings from "../ratings.js";
import type * as referentiels from "../referentiels.js";
import type * as saisie from "../saisie.js";
import type * as supervision from "../supervision.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  auth: typeof auth;
  chevaux: typeof chevaux;
  comptes: typeof comptes;
  courses: typeof courses;
  demo: typeof demo;
  entretien: typeof entretien;
  espace: typeof espace;
  importation: typeof importation;
  "lib/acces": typeof lib_acces;
  "lib/calculRating": typeof lib_calculRating;
  "lib/ecarts": typeof lib_ecarts;
  "lib/formats": typeof lib_formats;
  "lib/import": typeof lib_import;
  publiques: typeof publiques;
  rapprochement: typeof rapprochement;
  ratings: typeof ratings;
  referentiels: typeof referentiels;
  saisie: typeof saisie;
  supervision: typeof supervision;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {
  auth: import("@convex-dev/auth/_generated/component.js").ComponentApi<"auth">;
  authPassword: import("@convex-dev/auth/components/password/_generated/component.js").ComponentApi<"authPassword">;
  authUsername: import("@convex-dev/auth/components/username/_generated/component.js").ComponentApi<"authUsername">;
};
