// Geocodificação de endereço, somente para usuários autenticados.
// Provedor principal: Geoapify (chave no segredo GEOAPIFY_API_KEY).
// Reserva: BrasilAPI CEP v2, quando houver CEP válido.
// Contrato com o cliente:
//   entrada:  { address: { street, number, city, state, cep } } ou { query }
//   saída:    { latitude, longitude, displayName, source } ou null (200)
// Endereço não encontrado e falha transitória do serviço externo respondem
// null com 200 (registrando o erro no servidor), para nunca derrubar o
// cadastro de doação no aplicativo.
//
// Histórico: o Nominatim público passou a recusar (HTTP 403) as
// requisições vindas desta Edge Function, mesmo identificada conforme a
// política de uso; por isso a troca de provedor em 23/12/2026.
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

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function fetchJson(
  url: string,
  provider: string,
): Promise<unknown | null> {
  // Até 2 tentativas para falha transitória (rede, 429, 5xx).
  for (let attempt = 1; attempt <= 2; attempt++) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 6000);
    try {
      const response = await fetch(url, {
        headers: { "Accept": "application/json" },
        signal: controller.signal,
      });

      if (!response.ok) {
        // Corpo truncado só para diagnóstico; sem dados do usuário e
        // sem a chave (a URL nunca é registrada).
        const detail = (await response.text().catch(() => "")).slice(0, 200);
        console.error(
          `geocode-address: ${provider} HTTP ${response.status} (tentativa ${attempt}): ${detail}`,
        );
        const transient = response.status === 429 || response.status >= 500;
        if (transient && attempt < 2) {
          await sleep(1100);
          continue;
        }
        return null;
      }

      return await response.json().catch(() => null);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error(
        `geocode-address: falha ao consultar ${provider} (tentativa ${attempt}): ${message}`,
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

async function fetchGeoapify(
  text: string,
  apiKey: string,
): Promise<GeocodeResult | null> {
  const params = new URLSearchParams({
    text,
    lang: "pt",
    filter: "countrycode:br",
    limit: "1",
    format: "json",
    apiKey,
  });
  const data = await fetchJson(
    `https://api.geoapify.com/v1/geocode/search?${params.toString()}`,
    "Geoapify",
  ) as { results?: Array<Record<string, unknown>> } | null;

  const first = data?.results?.[0];
  if (!first) {
    return null; // não encontrado ou falha: tenta a reserva por CEP
  }
  const latitude = Number(first.lat);
  const longitude = Number(first.lon);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    console.error("geocode-address: coordenadas inválidas na resposta da Geoapify");
    return null;
  }
  return {
    latitude,
    longitude,
    displayName: String(first.formatted ?? ""),
    source: "geoapify",
  };
}

async function fetchBrasilApiCep(
  cepDigits: string,
): Promise<GeocodeResult | null> {
  const data = await fetchJson(
    `https://brasilapi.com.br/api/cep/v2/${cepDigits}`,
    "BrasilAPI",
  ) as {
    street?: string;
    neighborhood?: string;
    city?: string;
    state?: string;
    location?: { coordinates?: { latitude?: string; longitude?: string } };
  } | null;

  const coords = data?.location?.coordinates;
  const latitude = Number.parseFloat(coords?.latitude ?? "");
  const longitude = Number.parseFloat(coords?.longitude ?? "");
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    return null; // CEP sem coordenadas: null com 200, como o cliente espera
  }
  const parts = [data?.street, data?.neighborhood, data?.city, data?.state]
    .filter(Boolean)
    .join(", ");
  return {
    latitude,
    longitude,
    displayName: parts,
    // Coordenada do trecho do CEP, não necessariamente do número do imóvel.
    source: "brasilapi-cep",
  };
}

Deno.serve(async (req) => {
  // Handle CORS preflight
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    // Exige JWT de usuário autenticado (mesmo padrão da função delete-user:
    // validar o token no servidor via auth.getUser). A chave anônima sozinha
    // não identifica usuário e é rejeitada, evitando abuso da cota da
    // Geoapify por terceiros sem conta.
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

    // Texto de busca: livre (`query`) ou montado do endereço estruturado
    // ({ street, number, city, state, cep }).
    let searchText = freeTextQuery;
    let cepDigits = "";
    if (!searchText && address) {
      const streetLine = [address.street, address.number]
        .filter(Boolean)
        .join(", ");
      searchText = [
        streetLine,
        address.neighborhood,
        address.city,
        address.state,
        address.cep,
        "Brasil",
      ].filter(Boolean).join(", ");
    }
    const rawCep = address?.cep ?? freeTextQuery;
    const cepMatch = String(rawCep ?? "").match(/\d{5}-?\d{3}/);
    if (cepMatch) {
      cepDigits = cepMatch[0].replace(/\D/g, "");
    }

    const cacheKey = searchText.toLowerCase();
    const cached = cache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
      return jsonResponse(cached.data);
    }

    let result: GeocodeResult | null = null;
    const apiKey = Deno.env.get("GEOAPIFY_API_KEY") ?? "";
    if (apiKey) {
      result = await fetchGeoapify(searchText, apiKey);
    } else {
      // Sem a chave configurada, não derruba o cadastro: registra e
      // tenta a reserva por CEP.
      console.error(
        "geocode-address: segredo GEOAPIFY_API_KEY não configurado no Supabase",
      );
    }

    if (!result && cepDigits.length === 8) {
      result = await fetchBrasilApiCep(cepDigits);
    }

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
