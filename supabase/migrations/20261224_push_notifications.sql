-- Avisos push ao solicitante quando surge doação que pode atender ao pedido.
--
-- O que esta migração cria:
--   1. push_subscriptions      — assinatura de push de cada aparelho
--                                (endpoint + chaves), só do próprio usuário.
--   2. push_notification_log   — deduplicação: um aviso por item+pedido+ciclo.
--   3. Gatilho em items        — ao surgir doação disponível (cadastro novo
--                                ou volta à vitrine), chama a Edge Function
--                                notify-matching-requests via pg_net.
--
-- Segredos fora do repositório: o gatilho lê do Vault os nomes
-- 'push_notify_url' e 'push_webhook_secret'. Enquanto eles não existirem,
-- o gatilho não faz nada (implantação segura em etapas) e nenhum cadastro
-- de doação é bloqueado por falha de aviso.
--
-- Reverter: ver PLANO-IMPLANTACAO.md (drop dos gatilhos/função/tabelas).

CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;

-- ---------------------------------------------------------------------------
-- 1) Assinaturas de push (dado do aparelho; apagar ao desativar/excluir conta)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.push_subscriptions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    endpoint TEXT NOT NULL UNIQUE
        CHECK (endpoint LIKE 'https://%' AND length(endpoint) <= 2048),
    p256dh TEXT NOT NULL CHECK (length(p256dh) BETWEEN 80 AND 200),
    auth TEXT NOT NULL CHECK (length(auth) BETWEEN 16 AND 100),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS push_subscriptions_user_id_idx
    ON public.push_subscriptions (user_id);

ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Dono vê suas assinaturas push" ON public.push_subscriptions;
CREATE POLICY "Dono vê suas assinaturas push"
    ON public.push_subscriptions FOR SELECT
    TO authenticated
    USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Dono cria sua assinatura push" ON public.push_subscriptions;
CREATE POLICY "Dono cria sua assinatura push"
    ON public.push_subscriptions FOR INSERT
    TO authenticated
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Dono atualiza sua assinatura push" ON public.push_subscriptions;
CREATE POLICY "Dono atualiza sua assinatura push"
    ON public.push_subscriptions FOR UPDATE
    TO authenticated
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Dono apaga sua assinatura push" ON public.push_subscriptions;
CREATE POLICY "Dono apaga sua assinatura push"
    ON public.push_subscriptions FOR DELETE
    TO authenticated
    USING (auth.uid() = user_id);

REVOKE ALL ON TABLE public.push_subscriptions FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.push_subscriptions TO authenticated;
GRANT ALL ON TABLE public.push_subscriptions TO service_role;

COMMENT ON TABLE public.push_subscriptions IS
    'Assinatura Web Push de cada aparelho; dado do aparelho, visível só ao dono. Apagar ao desativar avisos ou excluir a conta (cascade pelo perfil).';

-- ---------------------------------------------------------------------------
-- 2) Deduplicação de avisos (só a Edge Function, via service_role, acessa)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.push_notification_log (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    item_id UUID NOT NULL REFERENCES public.items(id) ON DELETE CASCADE,
    request_id UUID NOT NULL REFERENCES public.item_requests(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    dedup_key TEXT NOT NULL UNIQUE,
    status TEXT NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'sent', 'failed', 'no_subscription')),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    sent_at TIMESTAMP WITH TIME ZONE
);

CREATE INDEX IF NOT EXISTS push_notification_log_item_id_idx
    ON public.push_notification_log (item_id);

ALTER TABLE public.push_notification_log ENABLE ROW LEVEL SECURITY;
-- Sem políticas para authenticated/anon de propósito: ninguém lê nem grava
-- direto; a Edge Function usa service_role (que ignora RLS).
REVOKE ALL ON TABLE public.push_notification_log FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.push_notification_log TO service_role;

COMMENT ON TABLE public.push_notification_log IS
    'Um aviso push por item+pedido+ciclo de disponibilidade; impede aviso duplicado quando o gatilho repete.';

-- ---------------------------------------------------------------------------
-- 3) Gatilho: doação disponível chama a Edge Function (assíncrono, pg_net)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.notify_matching_requests_on_item_available()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_url TEXT;
    v_secret TEXT;
    v_event TEXT;
    v_cycle_key TEXT;
BEGIN
    -- Segredos no Vault, fora do repositório. Sem eles, não avisa e não
    -- atrapalha o cadastro da doação.
    SELECT decrypted_secret INTO v_url
      FROM vault.decrypted_secrets WHERE name = 'push_notify_url';
    SELECT decrypted_secret INTO v_secret
      FROM vault.decrypted_secrets WHERE name = 'push_webhook_secret';
    IF v_url IS NULL OR v_secret IS NULL THEN
        RETURN NEW;
    END IF;

    IF TG_OP = 'INSERT' THEN
        v_event := 'insert';
        v_cycle_key := 'insert';
    ELSE
        v_event := 'available_again';
        -- Cada volta à vitrine após uma reserva tem reserved_at próprio;
        -- sem ele, o instante da volta diferencia o ciclo.
        v_cycle_key := COALESCE(OLD.reserved_at::text, clock_timestamp()::text);
    END IF;

    PERFORM net.http_post(
        url := v_url,
        headers := jsonb_build_object(
            'Content-Type', 'application/json',
            'x-push-webhook-secret', v_secret
        ),
        body := jsonb_build_object(
            'item_id', NEW.id,
            'event', v_event,
            'cycle_key', v_cycle_key
        ),
        timeout_milliseconds := 10000
    );
    RETURN NEW;
EXCEPTION WHEN OTHERS THEN
    -- Aviso é acessório: falha aqui nunca pode derrubar a doação.
    RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.notify_matching_requests_on_item_available()
    FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_notify_push_item_insert ON public.items;
CREATE TRIGGER trg_notify_push_item_insert
    AFTER INSERT ON public.items
    FOR EACH ROW
    WHEN (NEW.status = 'available')
    EXECUTE FUNCTION public.notify_matching_requests_on_item_available();

DROP TRIGGER IF EXISTS trg_notify_push_item_available_again ON public.items;
CREATE TRIGGER trg_notify_push_item_available_again
    AFTER UPDATE OF status ON public.items
    FOR EACH ROW
    WHEN (OLD.status IS DISTINCT FROM NEW.status AND NEW.status = 'available')
    EXECUTE FUNCTION public.notify_matching_requests_on_item_available();

COMMENT ON FUNCTION public.notify_matching_requests_on_item_available() IS
    'Chama a Edge Function notify-matching-requests quando uma doação fica disponível. URL e segredo vêm do Vault (push_notify_url, push_webhook_secret); sem eles, não faz nada.';
