// Geocodificação de endereço via Nominatim (OpenStreetMap), somente para
// usuários autenticados. Contrato com o cliente:
//   entrada:  { address: { street, number, city, state, cep } } ou { query }
//   saída:    { latitude, longitude, displayName, source } ou null (200)
// Endereço não encontrado e falha transitória do serviço externo respondem
// null com 200 (registrando o erro no servidor), para nunca derrubar o
// cadastro de doação no aplicativo.
import { createClient } from "jsr:@supabase/supabase-js@2";

// Simple in-memory cache for edge function instances (resets when instances are scaled/restarted)
type GeocodeResult = {
  latitude: number;
  longitude: number;
  displayName: string;
  source: string;
};
const cache = new Map<string, { data: GeocodeResult; timestamp: number }>();
const CACHE_TTL = 1000 * 60 * 60 * 24; // 24 hours

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

// Identificação exigida pela política de uso do Nominatim: User-Agent
// válido com o aplicativo e contato, e e-mail também como parâmetro.
const CONTACT_EMAIL = "andre.w.souza@outlook.com.br"; // e-mail público de suporte
const USER_AGENT = `SistemaDeDoacoesApp/1.0 (${CONTACT_EMAIL})`;

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function fetchNominatim(url: string): Promise<GeocodeResult | null> {
  // Até 2 tentativas para falha transitória (rede, 429, 5xx), respeitando
  // o limite de 1 requisição/segundo da política do Nominatim.
  for (let attempt = 1; attempt <= 2; attempt++) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 6000);
    try {
      const response = await fetch(url, {
        headers: {
          "User-Agent": USER_AGENT,
          "Accept": "application/json",
          "Accept-Language": "pt-BR",
        },
        signal: controller.signal,
      });

      if (!response.ok) {
        // Corpo truncado só para diagnóstico; sem dados do usuário.
        const detail = (await response.text().catch(() => "")).slice(0, 200);
        console.error(
          `geocode-address: Nominatim HTTP ${response.status} (tentativa ${attempt}): ${detail}`,
        );
        const transient = response.status === 429 || response.status >= 500;
        if (transient && attempt < 2) {
          await sleep(1100);
          continue;
        }
        return null;
      }

      const data: unknown = await response.json().catch(() => null);
      if (!Array.isArray(data)) {
        console.error("geocode-address: resposta do Nominatim não é uma lista JSON");
        return null;
      }
      if (data.length === 0) {
        return null; // endereço não encontrado: null com 200, como o cliente espera
      }

      const latitude = Number.parseFloat(data[0]?.lat);
      const longitude = Number.parseFloat(data[0]?.lon);
      if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
        console.error("geocode-address: coordenadas inválidas na resposta do Nominatim");
        return null;
      }
      return {
        latitude,
        longitude,
        displayName: String(data[0]?.display_name ?? ""),
        source: "nominatim",
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error(
        `geocode-address: falha ao consultar o Nominatim (tentativa ${attempt}): ${message}`,
      );
      if (attempt < 2) {
        await sleep(1100);
        continue;
      }
      return null;
    } finally {
      clearTimeout(timeoutId);
    }
  }
  return null;
}

Deno.serve(async (req) => {
  // Handle CORS preflight
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    // Exige JWT de usuário autenticado (mesmo padrão da função delete-user:
    // validar o token no servidor via auth.getUser). A chave anônima sozinha
    // não identifica usuário e é rejeitada, evitando abuso da cota do
    // Nominatim por terceiros sem conta.
    const authorization = req.headers.get("Authorization") ?? "";
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_ANON_KEY") ?? "",
      { global: { headers: { Authorization: authorization } } },
    );
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) {
      return jsonResponse({ error: "Unauthorized" }, 401);
    }

    const body = await req.json().catch(() => null);
    const address = body?.address;
    const freeTextQuery = typeof body?.query === "string" ? body.query.trim() : "";

    if (!address && !freeTextQuery) {
      return jsonResponse({ error: "Address is required" }, 400);
    }

    // Build Nominatim query
    // Supports either free-text `query` (preserves full address/municipality)
    // or structured `address` ({ street, number, city, state, cep }).
    const qParams = new URLSearchParams();
    if (freeTextQuery) {
      qParams.append("q", freeTextQuery);
      qParams.append("countrycodes", "br");
    } else {
      if (address.street) {
        qParams.append(
          "street",
          `${address.number ? address.number + " " : ""}${address.street}`,
        );
      }
      if (address.city) qParams.append("city", address.city);
      if (address.state) qParams.append("state", address.state);
      if (address.cep) qParams.append("postalcode", address.cep);
      qParams.append("country", "Brazil");
    }
    qParams.append("format", "jsonv2");
    qParams.append("limit", "1");
    qParams.append("email", CONTACT_EMAIL);

    const cacheKey = qParams.toString();

    // Check cache
    const cached = cache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
      return jsonResponse(cached.data);
    }

    // Delay to respect Nominatim 1 req/sec policy across rapid requests
    // (per instance; global rate limiting would require shared storage).
    await sleep(1000);

    const result = await fetchNominatim(
      `https://nominatim.openstreetmap.org/search?${cacheKey}`,
    );
    if (result) {
      cache.set(cacheKey, { data: result, timestamp: Date.now() });
    }
    return jsonResponse(result);
  } catch (error) {
    // Nunca falhar em silêncio: registra no servidor (sem dados pessoais
    // nem tokens) e responde null para não derrubar o cadastro.
    const message = error instanceof Error ? error.message : String(error);
    console.error(`geocode-address: erro inesperado: ${message}`);
    return jsonResponse(null);
  }
});
