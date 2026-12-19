import { defineApp } from "convex/server";
import auth from "@convex-dev/auth/convex.config.js";
import authPassword from "@convex-dev/auth/components/password/convex.config.js";
import authUsername from "@convex-dev/auth/components/username/convex.config.js";

/**
 * Composants Convex Auth : sessions (`auth`), mots de passe hachés et limite
 * des tentatives (`authPassword`), identifiants de connexion (`authUsername`).
 * Remplacent Passport, bcrypt et les sessions Redis.
 */
const app = defineApp();
app.use(auth);
app.use(authPassword);
app.use(authUsername);
export default app;
