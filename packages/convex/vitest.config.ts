import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // Même environnement d'exécution que les fonctions Convex.
    environment: "edge-runtime",
    server: { deps: { inline: ["convex-test"] } },
  },
});
