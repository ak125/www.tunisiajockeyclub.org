import { type LoaderFunctionArgs } from "react-router";
import {
  adresseDuSite,
  construirePlanXml,
  lirePlanDuSite,
} from "~/server/referencement/plan-du-site.server";

export async function loader({ request }: LoaderFunctionArgs) {
  const plan = await lirePlanDuSite();
  return new Response(construirePlanXml(adresseDuSite(request), plan), {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
