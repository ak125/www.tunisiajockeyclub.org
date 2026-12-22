import { describe, expect, it } from "vitest";
import { api, internal } from "./_generated/api";
import { preparer } from "./test.setup";

describe("espace.apercu", () => {
  it("compte les fiches pour un opérateur, refuse un membre", async () => {
    const { t, en } = await preparer();
    await t.mutation(internal.demo.remplir, {});
    const a = await en("operateur").query(api.espace.apercu, {});
    expect(a.chevaux).toBeGreaterThan(0);
    expect(a.comptes).toBe(3);
    await expect(en("membre").query(api.espace.apercu, {})).rejects.toThrow(/INTERDIT/);
  });
});
