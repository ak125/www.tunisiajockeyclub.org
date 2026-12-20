import type { AuthConfig } from "convex/server";
import { convexAuthProvider } from "@convex-dev/auth/server";

/** Jetons d'accès signés par le déploiement lui-même (Convex Auth). */
export default {
  providers: [convexAuthProvider()],
} satisfies AuthConfig;
