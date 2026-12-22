import  { type Config } from "@react-router/dev/config";

// Rendu serveur, sortie dans build/server et build/client (lue par le backend
// via index.cjs). Les routes sont déclarées dans app/routes.ts.
export default {
  ssr: true,
  serverModuleFormat: "esm",
  // Middleware (session Convex par requête, cookies recopiés sur la réponse).
  future: { v8_middleware: true },
} satisfies Config;
