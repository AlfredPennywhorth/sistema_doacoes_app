// Correspondência entre um pedido aberto ("Eu preciso...") e uma doação
// disponível na vitrine, para avisar o solicitante dentro do aplicativo.
//
// Regra conservadora, para não gerar aviso errado:
// - mesma categoria nos dois cadastros (a lista de categorias é a mesma
//   no pedido e na doação);
// - pelo menos uma palavra significativa do título do pedido aparece no
//   título ou na descrição da doação, ignorando acentos, maiúsculas,
//   plural simples e palavras de ligação ("de", "e", "para"...);
// - alguns sinônimos comuns contam como a mesma palavra.
//
// O aviso é uma sugestão ("pode atender"), não uma garantia: quem reserva
// primeiro fica com o item, pela trava de reserva que já existe.

const STOPWORDS = new Set([
  'de', 'da', 'do', 'das', 'dos', 'e', 'para', 'com', 'sem', 'um', 'uma',
  'uns', 'umas', 'ao', 'aos', 'na', 'no', 'nas', 'nos', 'em', 'por', 'pelo',
  'pela', 'que', 'seu', 'sua', 'meu', 'minha',
]);

// Sinônimos frequentes nos pedidos/doações: cada grupo vira a primeira palavra.
const SYNONYM_GROUPS: string[][] = [
  ['geladeira', 'refrigerador'],
  ['fogao', 'cooktop'],
  ['televisao', 'tv'],
  ['guarda', 'roupeiro'],
];

const SYNONYMS = new Map<string, string>();
for (const group of SYNONYM_GROUPS) {
  for (const word of group) SYNONYMS.set(word, group[0]);
}

export function normalizeWords(text?: string | null): string[] {
  if (!text) return [];
  const plain = text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  return plain
    .split(/[^a-z0-9]+/)
    // Sinônimo curto reconhecido (ex.: "tv") sobrevive ao filtro de
    // tamanho; sem isso, televisão/TV nunca combinaria.
    .filter((word) => (word.length >= 3 || SYNONYMS.has(word)) && !STOPWORDS.has(word))
    .map((word) => (word.length > 4 && word.endsWith('s') ? word.slice(0, -1) : word))
    .map((word) => SYNONYMS.get(word) ?? word);
}

export type MatchableRequest = {
  id: string;
  user_id?: string;
  category?: string;
  title?: string;
  status?: string;
};

export type MatchableDonation = {
  id: string;
  user_id?: string;
  category?: string;
  title?: string;
  description?: string;
  status?: string;
};

export type DonationMatch = {
  donation: MatchableDonation;
  requests: MatchableRequest[];
};

/**
 * Doações disponíveis que podem atender aos pedidos abertos do usuário.
 * Ignora as doações do próprio usuário e pedidos que não estejam abertos.
 * Uma doação que combina com mais de um pedido aparece uma vez só,
 * com todos os pedidos combinados.
 */
export function findDonationMatches(
  myRequests: MatchableRequest[],
  donations: MatchableDonation[],
  userId?: string | null,
): DonationMatch[] {
  const openRequests = myRequests.filter(
    (request) => request.status === 'open' && (!userId || request.user_id === userId),
  );
  if (openRequests.length === 0) return [];

  const matches: DonationMatch[] = [];
  for (const donation of donations) {
    if (donation.status && donation.status !== 'available') continue;
    if (userId && donation.user_id === userId) continue;

    const donationWords = new Set([
      ...normalizeWords(donation.title),
      ...normalizeWords(donation.description),
    ]);
    if (donationWords.size === 0) continue;

    const matched = openRequests.filter((request) => {
      if (request.category && donation.category && request.category !== donation.category) {
        return false;
      }
      return normalizeWords(request.title).some((word) => donationWords.has(word));
    });

    if (matched.length > 0) matches.push({ donation, requests: matched });
  }
  return matches;
}
