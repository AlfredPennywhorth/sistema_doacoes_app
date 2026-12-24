// Combinação pedido x doação no servidor (push).
//
// ATENÇÃO: esta é a mesma regra de src/utils/requestMatches.ts (cartão no
// aplicativo). A Edge Function é implantada a partir desta pasta e não
// importa código de src/, então a regra existe nos dois lugares.
// __tests__/request-matches.test.ts roda os mesmos casos nos dois lados:
// se mudar a regra, mude nos dois arquivos e o teste acusa divergência.
//
// Regra conservadora: mesma categoria + pelo menos uma palavra
// significativa do título do pedido no título/descrição da doação,
// ignorando acentos, maiúsculas, plural simples e palavras de ligação,
// com sinônimos comuns. O aviso diz "pode atender", sem garantia.

const STOPWORDS = new Set([
  "de", "da", "do", "das", "dos", "e", "para", "com", "sem", "um", "uma",
  "uns", "umas", "ao", "aos", "na", "no", "nas", "nos", "em", "por", "pelo",
  "pela", "que", "seu", "sua", "meu", "minha",
]);

const SYNONYM_GROUPS: string[][] = [
  ["geladeira", "refrigerador"],
  ["fogao", "cooktop"],
  ["televisao", "tv"],
  ["guarda", "roupeiro"],
];

const SYNONYMS = new Map<string, string>();
for (const group of SYNONYM_GROUPS) {
  for (const word of group) SYNONYMS.set(word, group[0]);
}

export function normalizeWords(text?: string | null): string[] {
  if (!text) return [];
  const plain = text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
  return plain
    .split(/[^a-z0-9]+/)
    // Sinônimo curto reconhecido (ex.: "tv") sobrevive ao filtro de
    // tamanho; sem isso, televisão/TV nunca combinaria.
    .filter((word) => (word.length >= 3 || SYNONYMS.has(word)) && !STOPWORDS.has(word))
    .map((word) => (word.length > 4 && word.endsWith("s") ? word.slice(0, -1) : word))
    .map((word) => SYNONYMS.get(word) ?? word);
}

export type ServerRequest = {
  id: string;
  user_id: string;
  category?: string;
  title?: string;
  status?: string;
};

export type ServerDonation = {
  id: string;
  user_id?: string;
  category?: string;
  title?: string;
  description?: string;
  status?: string;
};

/** Pedidos abertos, de outras pessoas, que a doação pode atender. */
export function findRequestsMatchingDonation(
  requests: ServerRequest[],
  donation: ServerDonation,
): ServerRequest[] {
  if (donation.status && donation.status !== "available") return [];
  const donationWords = new Set([
    ...normalizeWords(donation.title),
    ...normalizeWords(donation.description),
  ]);
  if (donationWords.size === 0) return [];

  return requests.filter((request) => {
    if (request.status !== "open") return false;
    if (donation.user_id && request.user_id === donation.user_id) return false;
    if (request.category && donation.category && request.category !== donation.category) {
      return false;
    }
    return normalizeWords(request.title).some((word) => donationWords.has(word));
  });
}

/** Agrupa os pedidos combinados por solicitante (um aviso por pessoa). */
export function groupRequestsByUser(
  requests: ServerRequest[],
): Map<string, ServerRequest[]> {
  const grouped = new Map<string, ServerRequest[]>();
  for (const request of requests) {
    const list = grouped.get(request.user_id) ?? [];
    list.push(request);
    grouped.set(request.user_id, list);
  }
  return grouped;
}
