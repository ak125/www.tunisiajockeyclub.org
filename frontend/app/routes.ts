import { type RouteConfig } from "@remix-run/route-config";
import { remixRoutesOptionAdapter } from "@remix-run/routes-option-adapter";
import { flatRoutes } from "remix-flat-routes";

// Même convention qu'avant (remix-flat-routes), déclarée via la configuration de routes
// attendue par React Router 7.
export default remixRoutesOptionAdapter((defineRoutes) =>
	flatRoutes("routes", defineRoutes, {
		ignoredRouteFiles: [".*", "**/*.css", "**/*.test.{js,jsx,ts,tsx}", "**/__*.*"],
	}),
) satisfies RouteConfig;
