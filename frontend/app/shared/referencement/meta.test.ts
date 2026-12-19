import { describe, expect, it } from "vitest";
import { metaPage } from "./meta";

describe("metaPage", () => {
  it("donne un titre et une description propres à la fiche", () => {
    const m = metaPage("Éclair", "Fiche du cheval Éclair.");
    expect(m).toContainEqual({ title: "Éclair | Tunisia Jockey Club" });
    expect(m).toContainEqual({ name: "description", content: "Fiche du cheval Éclair." });
  });
  it("n'indexe pas une fiche introuvable ou indisponible", () => {
    expect(metaPage(null, "")).toContainEqual({ name: "robots", content: "noindex" });
  });
});
