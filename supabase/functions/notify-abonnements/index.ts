// Alerte le propriétaire de la plateforme, par e-mail, des abonnements d'associations qui arrivent
// à leur fin (30 jours avant pour l'annuel, 7 pour le mensuel), pour facturer le renouvellement.
// Appelée chaque matin par pg_cron (supabase/abonnements.sql) avec la clé de service.
//
// Secrets : RESEND_API_KEY et MAIL_DOMAIN (les mêmes que send-mail) ; ABONNEMENTS_EMAIL, facultatif,
// change l'adresse qui reçoit (par défaut contact@agalumy.fr).
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

import { abonnementsASignaler, corpsDeLAlerte, sujetDeLAlerte, type AbonnementASignaler } from "./message.ts";

const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY");
const MAIL_DOMAIN = Deno.env.get("MAIL_DOMAIN")?.trim().toLowerCase();
const DESTINATAIRE = Deno.env.get("ABONNEMENTS_EMAIL")?.trim() || "contact@agalumy.fr";

const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

// verify_jwt ne vérifie que la signature : la clé publique anon passerait aussi.
function estLaCleDeService(req: Request): boolean {
  const jwt = req.headers.get("Authorization")?.replace(/^Bearer /i, "") ?? "";
  try {
    const claims = JSON.parse(atob(jwt.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    return claims.role === "service_role";
  } catch {
    return false;
  }
}

/** Les abonnements avec le nom de l'association tel qu'affiché dans l'app. */
async function chargerLesAbonnements(): Promise<AbonnementASignaler[]> {
  const { data, error } = await sb.from("abonnements").select("tenant_id, formule, fin, alerte_envoyee_pour, tenants(name)");
  if (error) throw error;
  const { data: noms } = await sb.from("app_settings").select("tenant_id, value").eq("key", "tenant_name");
  const nomAffiche = new Map((noms ?? []).map((n) => [n.tenant_id, (n.value ?? "").trim()]));
  return (data ?? []).map((a) => ({
    tenant_id: a.tenant_id, formule: a.formule, fin: a.fin, alerte_envoyee_pour: a.alerte_envoyee_pour,
    association: nomAffiche.get(a.tenant_id) || (a.tenants as { name?: string } | null)?.name || "Association",
  }));
}

Deno.serve(async (req) => {
  if (!estLaCleDeService(req)) return new Response("Réservé au serveur", { status: 401 });
  if (!RESEND_API_KEY) return Response.json({ error: "not_configured" }, { status: 501 });

  const aujourdhui = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" });
  const aSignaler = abonnementsASignaler(await chargerLesAbonnements(), aujourdhui);
  if (!aSignaler.length) return Response.json({ ok: true, envoyes: 0 });

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: `"Allianceo" <${MAIL_DOMAIN ? `abonnements@${MAIL_DOMAIN}` : "onboarding@resend.dev"}>`,
      to: [DESTINATAIRE],
      subject: sujetDeLAlerte(aSignaler),
      text: corpsDeLAlerte(aSignaler, aujourdhui),
    }),
  });
  if (!res.ok) {
    console.error("[notify-abonnements] Resend", res.status, await res.text());
    return Response.json({ error: "envoi" }, { status: 502 });
  }
  // Retenir la fin signalée : pas de nouvel e-mail demain pour la même échéance.
  await Promise.all(aSignaler.map((a) =>
    sb.from("abonnements").update({ alerte_envoyee_pour: a.fin }).eq("tenant_id", a.tenant_id)
  ));
  return Response.json({ ok: true, envoyes: aSignaler.length });
});
