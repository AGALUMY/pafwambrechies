import { describe, expect, it } from "vitest";

import { abonnementsASignaler, corpsDeLAlerte, sujetDeLAlerte, type AbonnementASignaler } from "./message";

const abonnement = (extra: Partial<AbonnementASignaler> = {}): AbonnementASignaler => ({
  tenant_id: "t1", association: "PAF Wambrechies", formule: "annuel", fin: "2026-12-30", alerte_envoyee_pour: null, ...extra,
});

describe("alerte de renouvellement", () => {
  it("annuel : signalé à 30 jours, pas à 31", () => {
    expect(abonnementsASignaler([abonnement()], "2026-11-30")).toHaveLength(1);
    expect(abonnementsASignaler([abonnement({ fin: "2026-12-31" })], "2026-11-30")).toHaveLength(0);
  });
  it("mensuel : signalé à 7 jours, pas à 8", () => {
    expect(abonnementsASignaler([abonnement({ formule: "mensuel", fin: "2026-12-07" })], "2026-11-30")).toHaveLength(1);
    expect(abonnementsASignaler([abonnement({ formule: "mensuel", fin: "2026-12-08" })], "2026-11-30")).toHaveLength(0);
  });
  it("une seule alerte par fin", () => {
    expect(abonnementsASignaler([abonnement({ alerte_envoyee_pour: "2026-12-30" })], "2026-11-30")).toHaveLength(0);
  });
  it("une fin déjà passée et jamais signalée l'est", () => {
    expect(abonnementsASignaler([abonnement({ fin: "2026-11-01" })], "2026-11-30")).toHaveLength(1);
  });
  it("le sujet et le texte nomment l'association et la date", () => {
    expect(sujetDeLAlerte([abonnement()])).toBe("À facturer : renouvellement de PAF Wambrechies");
    expect(corpsDeLAlerte([abonnement()], "2026-11-30")).toContain("PAF Wambrechies (annuel) : se termine le 30 décembre 2026 (dans 30 jours)");
  });
});
