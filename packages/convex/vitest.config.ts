import wasmModule from "vite-plugin-wasm-module";
import { defineConfig } from "vitest/config";

// Même réglage que les tests de Convex Auth : les fonctions tournent dans
// l'environnement d'exécution de Convex, et chaque import `.wasm` (hachage des
// mots de passe) est chargé en `WebAssembly.Module`, comme le fait le CLI Convex.
export default defineConfig({
  plugins: [wasmModule()],
  test: {
    environment: "edge-runtime",
    // Posée par le déploiement ; Convex Auth vérifie l'émetteur des jetons.
    env: { CONVEX_CLOUD_URL: "https://test.convex.cloud" },
    server: { deps: { inline: ["convex-test", "password-hash-wasm"] } },
  },
});
