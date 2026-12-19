import { type MetaDescriptor } from "react-router";

export const NOM_DU_SITE = "Tunisia Jockey Club";

/**
 * Titre et description d'une page publique. Sans nom (fiche introuvable
 * ou indisponible), la page n'est pas indexée.
 */
export function metaPage(nom: string | null | undefined, description: string): MetaDescriptor[] {
  if (!nom) {
    return [{ title: NOM_DU_SITE }, { name: "robots", content: "noindex" }];
  }
  return [
    { title: `${nom} | ${NOM_DU_SITE}` },
    { name: "description", content: description },
    { property: "og:title", content: nom },
    { property: "og:description", content: description },
    { property: "og:site_name", content: NOM_DU_SITE },
  ];
}
