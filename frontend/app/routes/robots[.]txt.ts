import { type LoaderFunctionArgs } from "react-router";
import { adresseDuSite, construireRobots } from "~/server/referencement/plan-du-site.server";

export function loader({ request }: LoaderFunctionArgs) {
  return new Response(construireRobots(adresseDuSite(request)), {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=86400",
    },
  });
}
