import { type ActionFunctionArgs } from "react-router";
import { logout } from "../utils/auth.server";

/** Déconnexion (POST seulement) : ferme la session Convex et efface les cookies. */
export const action = async ({ context }: ActionFunctionArgs) => {
  return await logout({ context });
};

// Rediriger toute requête GET vers login
export const loader = () => {
  throw new Response("", { status: 302, headers: { Location: "/login" } });
};
