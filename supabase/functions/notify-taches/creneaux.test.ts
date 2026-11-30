import { describe, expect, it } from "vitest";

import { desistementsAPrevenir, libelleDeTranche, rappelsDeLaVeille, texteDuDesistement, texteDuRappelDeLaVeille, type InscriptionANotifier } from "./creneaux";

const inscription = (id: number, extra: Partial<InscriptionANotifier> = {}): InscriptionANotifier => ({
  id, tenant_id: "t", jour: "2026-12-12", debut: "10:00:00", membre: "lea", annulee_le: null, annulation_notifiee: true, rappel_veille_le: null,
  poles: { nom: "Gaufres", duree_minutes: 120, actions: { id: 7, titre: "Marché de Noël", date_action: "2026-12-12", date_fin: null, referent: "andy", creneau_duree_minutes: 120 } },
  ...extra,
});

describe("créneaux : notifications", () => {
  it("écrit une tranche comme on la dit", () => {
    expect(libelleDeTranche("09:30:00", 90)).toBe("9 h 30 – 11 h");
  });

  it("prévient le référent d'une désinscription, mais pas quand c'est lui qui se désinscrit", () => {
    const annulee = { annulee_le: "2026-12-01T10:00:00Z", annulation_notifiee: false };
    const desistements = desistementsAPrevenir([inscription(1, annulee), inscription(2, { ...annulee, membre: "andy" }), inscription(3)]);
    expect(desistements).toEqual([{ tenantId: "t", referent: "andy", actionId: 7, membre: "lea", texteDuCreneau: "Gaufres, 10 h – 12 h" }]);
    expect(texteDuDesistement("Léa", "Marché de Noël", "Gaufres, 10 h – 12 h"))
      .toBe("Léa ne peut plus venir à « Marché de Noël » (Gaufres, 10 h – 12 h). La place est de nouveau libre.");
  });

  it("rappelle la veille, une fois par personne et par action, sans les noms écrits à la main", () => {
    const rappels = rappelsDeLaVeille([
      inscription(1),
      inscription(2, { debut: "14:00:00" }),
      inscription(3, { membre: null }),
      inscription(4, { rappel_veille_le: "2026-12-11T09:00:00Z" }),
      inscription(5, { annulee_le: "2026-12-10T09:00:00Z" }),
    ], "2026-12-12");
    expect(rappels).toHaveLength(1);
    expect(rappels[0].ids).toEqual([1, 2]);
    expect(texteDuRappelDeLaVeille(rappels[0])).toBe("Demain, « Marché de Noël » : Gaufres, 10 h – 12 h · Gaufres, 14 h – 16 h. Merci pour votre aide !");
  });

  it("sur plusieurs jours : rappelle la veille de chaque jour, et dit le jour au référent", () => {
    const plusieursJours = { nom: "Buvette", duree_minutes: 60, actions: { id: 9, titre: "Fête", date_action: "2026-12-12", date_fin: "2026-12-13", referent: "andy", creneau_duree_minutes: 120 } };
    const samedi = inscription(1, { poles: plusieursJours });
    const dimanche = inscription(2, { jour: "2026-12-13", debut: "15:00:00", poles: plusieursJours });
    expect(rappelsDeLaVeille([samedi, dimanche], "2026-12-13").map((r) => r.ids)).toEqual([[2]]);
    expect(texteDuRappelDeLaVeille(rappelsDeLaVeille([dimanche], "2026-12-13")[0])).toBe("Demain, « Fête » : Buvette, 15 h – 16 h. Merci pour votre aide !");
    const [d] = desistementsAPrevenir([{ ...dimanche, annulee_le: "2026-12-01T10:00:00Z", annulation_notifiee: false }]);
    expect(d.texteDuCreneau).toBe("dimanche 13, Buvette, 15 h – 16 h");
  });
});
