// Avisa por push, com o aplicativo fechado, quem tem pedido aberto que uma
// doação recém-disponível pode atender.
//
// Quem chama: gatilho no banco (migração 20261224_push_notifications.sql)
// ao surgir doação disponível — cadastro novo ou volta à vitrine.
// Autenticação: segredo compartilhado no cabeçalho x-push-webhook-secret,
// conferido contra o segredo PUSH_WEBHOOK_SECRET desta função. Por isso a
// implantação é com a verificação de JWT DESLIGADA (quem chama é o banco,
// não um usuário logado); sem o segredo certo, nada acontece.
//
// Segredos (painel do Supabase > Edge Functions > Secrets, nunca no repo):
//   VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT, PUSH_WEBHOOK_SECRET
// SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY já são injetados pelo Supabase.
//
// Privacidade: log só com contagens e códigos HTTP — sem endpoint, sem
// nome, sem título, sem endereço/telefone. A notificação leva só o título
// do item e o do pedido, já visíveis no aplicativo.
import { createClient } from "jsr:@supabase/supabase-js@2";
import { findRequestsMatchingDonation, groupRequestsByUser } from "./matching.ts";
import { buildPushPayload, sendWebPush } from "./webpush.ts";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_USERS_PER_ITEM = 100;
const MAX_SUBSCRIPTIONS_PER_USER = 5;

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

/** Comparação em tempo constante para o segredo do gatilho. */
function secretMatches(received: string, expected: string): boolean {
  const a = new TextEncoder().encode(received);
  const b = new TextEncoder().encode(expected);
  if (a.length !== b.length || a.length === 0) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return jsonResponse({ error: "method_not_allowed" }, 405);

  const expectedSecret = (Deno.env.get("PUSH_WEBHOOK_SECRET") ?? "").trim();
  const receivedSecret = req.headers.get("x-push-webhook-secret") ?? "";
  if (!expectedSecret || !secretMatches(receivedSecret, expectedSecret)) {
    console.error("notify-matching-requests: chamada sem segredo válido");
    return jsonResponse({ error: "unauthorized" }, 401);
  }

  const vapid = {
    publicKeyB64: (Deno.env.get("VAPID_PUBLIC_KEY") ?? "").trim(),
    privateKeyB64: (Deno.env.get("VAPID_PRIVATE_KEY") ?? "").trim(),
    subject: (Deno.env.get("VAPID_SUBJECT") ?? "").trim(),
  };
  if (!vapid.publicKeyB64 || !vapid.privateKeyB64 || !vapid.subject) {
    // Sem segredos configurados, não reivindica deduplicação: quando os
    // segredos entrarem, o próximo gatilho ainda consegue avisar.
    console.error("notify-matching-requests: segredos VAPID ausentes");
    return jsonResponse({ error: "push_not_configured" }, 503);
  }

  let itemId = "";
  let cycleKey = "insert";
  try {
    const body = await req.json();
    itemId = String(body?.item_id ?? body?.record?.id ?? "");
    cycleKey = String(body?.cycle_key ?? "insert").slice(0, 80);
  } catch {
    return jsonResponse({ error: "invalid_body" }, 400);
  }
  if (!UUID_RE.test(itemId)) return jsonResponse({ error: "invalid_item" }, 400);

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL") ?? "",
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
  );

  try {
    const { data: item, error: itemError } = await supabase
      .from("items")
      .select("id, title, description, category, status, user_id")
      .eq("id", itemId)
      .maybeSingle();
    if (itemError) throw itemError;
    if (!item || item.status !== "available") {
      return jsonResponse({ skipped: "item_not_available" });
    }

    const { data: requests, error: requestsError } = await supabase
      .from("item_requests")
      .select("id, user_id, category, title, status")
      .eq("status", "open")
      .eq("category", item.category)
      .neq("user_id", item.user_id)
      .limit(500);
    if (requestsError) throw requestsError;

    const matched = findRequestsMatchingDonation(requests ?? [], item);
    const byUser = groupRequestsByUser(matched);
    const userIds = [...byUser.keys()].slice(0, MAX_USERS_PER_ITEM);
    if (userIds.length === 0) return jsonResponse({ matched_users: 0, sent: 0 });

    const { data: subscriptions, error: subsError } = await supabase
      .from("push_subscriptions")
      .select("id, user_id, endpoint, p256dh, auth")
      .in("user_id", userIds);
    if (subsError) throw subsError;

    let sent = 0;
    let failed = 0;
    let withoutSubscription = 0;
    let deduplicated = 0;

    for (const userId of userIds) {
      const userRequests = byUser.get(userId) ?? [];

      // Reivindica a deduplicação antes de enviar: gatilho repetido para o
      // mesmo item+pedido+ciclo não gera segundo aviso. Se o item voltar à
      // vitrine depois de reservado, o cycle_key muda e avisa de novo.
      const claimRows = userRequests.map((request) => ({
        item_id: item.id,
        request_id: request.id,
        user_id: userId,
        dedup_key: `${item.id}:${request.id}:${cycleKey}`,
        status: "pending",
      }));
      const { data: claimed, error: claimError } = await supabase
        .from("push_notification_log")
        .upsert(claimRows, { onConflict: "dedup_key", ignoreDuplicates: true })
        .select("id");
      if (claimError) throw claimError;
      if (!claimed || claimed.length === 0) {
        deduplicated++;
        continue;
      }
      const claimedIds = claimed.map((row: { id: string }) => row.id);

      const userSubs = (subscriptions ?? [])
        .filter((sub: { user_id: string }) => sub.user_id === userId)
        .slice(0, MAX_SUBSCRIPTIONS_PER_USER);

      let finalStatus = "no_subscription";
      if (userSubs.length === 0) {
        withoutSubscription++;
      } else {
        const payload = buildPushPayload(item, userRequests.map((r) => r.title ?? ""));
        let delivered = false;
        for (const sub of userSubs) {
          try {
            const result = await sendWebPush(sub, payload, vapid);
            if (result.ok) delivered = true;
            if (result.gone) {
              // Assinatura expirada/revogada: apaga para não tentar de novo.
              await supabase.from("push_subscriptions").delete().eq("id", sub.id);
            } else if (!result.ok) {
              console.error(
                `notify-matching-requests: push recusado HTTP ${result.status}`,
              );
            }
          } catch (sendError) {
            const message = sendError instanceof Error ? sendError.message : "erro";
            console.error(`notify-matching-requests: falha ao enviar (${message})`);
          }
        }
        finalStatus = delivered ? "sent" : "failed";
        if (delivered) sent++;
        else failed++;
      }

      await supabase
        .from("push_notification_log")
        .update({
          status: finalStatus,
          sent_at: finalStatus === "sent" ? new Date().toISOString() : null,
        })
        .in("id", claimedIds);
    }

    console.log(
      `notify-matching-requests: usuários=${userIds.length} enviados=${sent} ` +
        `falhas=${failed} sem_assinatura=${withoutSubscription} duplicados=${deduplicated}`,
    );
    return jsonResponse({
      matched_users: userIds.length,
      sent,
      failed,
      without_subscription: withoutSubscription,
      deduplicated,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "erro desconhecido";
    console.error(`notify-matching-requests: erro inesperado: ${message}`);
    return jsonResponse({ error: "internal_error" }, 500);
  }
});
