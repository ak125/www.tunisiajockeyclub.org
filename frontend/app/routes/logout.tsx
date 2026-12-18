import { type ActionFunctionArgs } from "react-router";
import { logout } from "../utils/auth.server";

export const action = async ({ request }: ActionFunctionArgs) => {
  return await logout(request);
};

// Rediriger toute requête GET vers login
export const loader = () => {
  throw new Response("", { status: 302, headers: { Location: "/login" } });
};
