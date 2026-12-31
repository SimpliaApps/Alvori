/**
 * Real, published supermarket prices for the Alvori shopping list.
 *
 * Every price returned here is read from the store's own public catalogue at
 * request time: no estimates, no third-party or paid price services. Each
 * observation keeps the product name, the price, the store, the official
 * product URL it came from and the moment it was observed.
 *
 * Sources per store:
 *  - El Dorado: the store's public VTEX catalogue API (www.eldorado.com.uy).
 *  - Ta-Ta: the store's public VTEX search API for the `tatauy` account; the
 *    product URL always points at www.tata.com.uy.
 *  - Disco / Devoto: the store's server-rendered keyword search page to find
 *    product URLs, then the product page JSON-LD for the price.
 *  - Tienda Inglesa: its site answers behind a Cloudflare bot challenge, so no
 *    server-side request can read prices. Reported as unavailable, never faked.
 */

export type PriceItemRequest = { key: string; name: string };

export type PriceObservation = {
  ingredientKey: string;
  name: string;
  store: string;
  price: number;
  packageQuantity: number;
  unit: 'g' | 'ml' | 'unidades';
  available: boolean;
  productUrl: string;
  observedAt: string;
};

export type StorePriceResult = {
  store: string;
  status: 'ok' | 'blocked' | 'error';
  message: string | null;
  observedAt: string;
  products: PriceObservation[];
  notFound: string[];
};

type Candidate = {
  name: string;
  price: number;
  available: boolean;
  productUrl: string;
};

type StoreSource = {
  label: string;
  officialHost: string;
  kind: 'vtex' | 'vtex-io' | 'gdu' | 'blocked';
  base: string;
};

const userAgent =
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';

const requestTimeoutMs = 12_000;
const cacheTtlMs = 10 * 60 * 1000;

export const storeSources: Record<string, StoreSource> = {
  'Ta-Ta': {
    label: 'Ta-Ta',
    officialHost: 'www.tata.com.uy',
    kind: 'vtex-io',
    base: 'https://tatauy.vtexcommercestable.com.br',
  },
  'Tienda Inglesa': {
    label: 'Tienda Inglesa',
    officialHost: 'www.tiendainglesa.com.uy',
    kind: 'blocked',
    base: 'https://www.tiendainglesa.com.uy',
  },
  Disco: {
    label: 'Disco',
    officialHost: 'www.disco.com.uy',
    kind: 'gdu',
    base: 'https://www.disco.com.uy',
  },
  Devoto: {
    label: 'Devoto',
    officialHost: 'www.devoto.com.uy',
    kind: 'gdu',
    base: 'https://www.devoto.com.uy',
  },
  'El Dorado': {
    label: 'El Dorado',
    officialHost: 'www.eldorado.com.uy',
    kind: 'vtex',
    base: 'https://www.eldorado.com.uy',
  },
};

const cache = new Map<string, { at: number; candidates: Candidate[] }>();

function normalize(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('es-UY')
    .trim();
}

const stopWords = new Set(['de', 'del', 'con', 'sin', 'al', 'la', 'el', 'los', 'las', 'y', 'en', 'para']);

/** Only a trailing "s" is dropped, so "tomates" and "tomate" compare equal. */
function stem(token: string): string {
  return token.length > 3 ? token.replace(/s$/, '') : token;
}

function tokensOf(value: string): string[] {
  return normalize(value)
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .filter((token) => !stopWords.has(token))
    .map(stem);
}

/** Package size written in a product name: "1kg", "500 g", "0.5Lt", "15Un", "6 x 200 ml". */
export function parsePackageSize(name: string): { quantity: number; unit: 'g' | 'ml' | 'unidades' } | null {
  const text = normalize(name);
  const number = '(\\d+(?:[.,]\\d+)?)';

  const multipack = new RegExp(`${number}\\s*x\\s*${number}\\s*(kg|gr?|gramos|ml|cc|l|lt|lts|litros?)(?![a-z])`).exec(text);
  if (multipack) {
    const count = Number(multipack[1].replace(',', '.'));
    const each = Number(multipack[2].replace(',', '.'));
    const unit = multipack[3];
    const total = count * each;
    if (/^k/.test(unit)) return { quantity: total * 1000, unit: 'g' };
    if (/^(g|gr|gramos)/.test(unit)) return { quantity: total, unit: 'g' };
    if (/^(ml|cc)/.test(unit)) return { quantity: total, unit: 'ml' };
    return { quantity: total * 1000, unit: 'ml' };
  }

  const mass = new RegExp(`${number}\\s*(kg|kilos?|gr?|grs|gramos)(?![a-z])`).exec(text);
  if (mass) {
    const value = Number(mass[1].replace(',', '.'));
    return /^k/.test(mass[2]) ? { quantity: value * 1000, unit: 'g' } : { quantity: value, unit: 'g' };
  }

  const volume = new RegExp(`${number}\\s*(ml|cc|l|lt|lts|litros?)(?![a-z])`).exec(text);
  if (volume) {
    const value = Number(volume[1].replace(',', '.'));
    return /^(ml|cc)/.test(volume[2]) ? { quantity: value, unit: 'ml' } : { quantity: value * 1000, unit: 'ml' };
  }

  const count = new RegExp(`${number}\\s*(un|unidades?|u)(?![a-z])`).exec(text) ?? new RegExp(`x\\s*${number}(?![a-z])`).exec(text);
  if (count) {
    const value = Number((count[1] ?? count[0]).replace(/[^0-9.,]/g, '').replace(',', '.'));
    if (Number.isFinite(value) && value > 0) return { quantity: value, unit: 'unidades' };
  }

  return null;
}

/**
 * A product belongs to the ingredient when every word of the ingredient is in
 * its name and the ingredient is the product itself, not a flavour: "Arroz Vida
 * 1kg" is rice, "Galletas Cerealitas Arroz" is not. Names usually start with
 * the product noun (a brand may come first), so the first ingredient word has
 * to appear within the first two words.
 */
function matchesItem(productName: string, itemTokens: string[]): boolean {
  if (!itemTokens.length) return false;
  const productTokens = tokensOf(productName);
  if (!itemTokens.every((token) => productTokens.includes(token))) return false;
  const firstHit = productTokens.findIndex((token) => itemTokens.includes(token));
  return firstHit >= 0 && firstHit <= 1;
}

function rankCandidates(candidates: Candidate[], itemTokens: string[]): Candidate[] {
  return candidates
    .filter((candidate) => matchesItem(candidate.name, itemTokens))
    .map((candidate) => {
      const extra = tokensOf(candidate.name).filter((token) => !itemTokens.includes(token)).length;
      return { candidate, extra };
    })
    .sort((a, b) => Number(b.candidate.available) - Number(a.candidate.available) || a.extra - b.extra || a.candidate.price - b.candidate.price)
    .map((entry) => entry.candidate);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchText(url: string, accept: string, attempt = 0): Promise<string> {
  const response = await fetch(url, {
    headers: { 'user-agent': userAgent, accept, 'accept-language': 'es-UY,es;q=0.9' },
    signal: AbortSignal.timeout(requestTimeoutMs),
    redirect: 'follow',
  });
  if (!response.ok) {
    // The store sites throttle bursts; one short retry keeps a single throttled
    // request from turning into a "product not published" answer.
    if (attempt < 2 && (response.status === 429 || response.status >= 500 || response.status === 403)) {
      await sleep(400 * (attempt + 1));
      return fetchText(url, accept, attempt + 1);
    }
    throw new Error(`${response.status} ${url}`);
  }
  return response.text();
}

async function cached<T>(key: string, load: () => Promise<T[]>): Promise<T[]> {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < cacheTtlMs) return hit.candidates as T[];
  const candidates = await load();
  cache.set(key, { at: Date.now(), candidates: candidates as Candidate[] });
  return candidates;
}

function vtexCandidatesFromPayload(payload: unknown, productUrl: (link: string) => string): Candidate[] {
  if (!Array.isArray(payload)) return [];
  return payload.flatMap((product) => {
    const offer = product?.items?.[0]?.sellers?.[0]?.commertialOffer;
    const link = product?.link ?? product?.linkText;
    const price = Number(offer?.Price);
    if (!product?.productName || !link || !Number.isFinite(price) || price <= 0) return [];
    return [{
      name: String(product.productName),
      price,
      available: Boolean(offer?.IsAvailable) && Number(offer?.AvailableQuantity ?? 1) > 0,
      productUrl: productUrl(String(link)),
    }];
  });
}

function absoluteProductUrl(link: string, base: string): string {
  return /^https?:\/\//.test(link) ? link : `${base}/${link.replace(/^\//, '')}/p`;
}

async function vtexCandidates(source: StoreSource, term: string): Promise<Candidate[]> {
  const url = `${source.base}/api/catalog_system/pub/products/search?ft=${encodeURIComponent(term)}&_from=0&_to=9`;
  const payload = JSON.parse(await fetchText(url, 'application/json')) as unknown;
  return vtexCandidatesFromPayload(payload, (link) => absoluteProductUrl(link, source.base));
}

async function vtexIoSearchCandidates(source: StoreSource, term: string): Promise<Candidate[]> {
  const url = `${source.base}/api/io/_v/api/intelligent-search/product_search/?query=${encodeURIComponent(term)}&count=10&locale=es-UY`;
  const payload = JSON.parse(await fetchText(url, 'application/json')) as { products?: unknown[] };
  return vtexCandidatesFromPayload(payload.products, (link) => `https://${source.officialHost}/${link.replace(/^\//, '')}/p`);
}

function extractProductJsonLd(html: string): Record<string, unknown> | null {
  const marker = '{"@context":"https://schema.org","@type":"Product"';
  const start = html.indexOf(marker);
  if (start < 0) return null;
  let depth = 0;
  for (let index = start; index < html.length; index += 1) {
    const character = html[index];
    if (character === '{') depth += 1;
    else if (character === '}') {
      depth -= 1;
      if (depth === 0) {
        try {
          return JSON.parse(html.slice(start, index + 1)) as Record<string, unknown>;
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}

function gduCandidateFromPage(html: string, productUrl: string): Candidate | null {
  const data = extractProductJsonLd(html);
  if (!data) return null;
  const offers = data.offers as { price?: unknown; availability?: unknown } | undefined;
  const price = Number(offers?.price);
  const name = String(data.name ?? '');
  if (!name || !Number.isFinite(price) || price <= 0) return null;
  return {
    name,
    price,
    // These stores publish a price for every catalogued product and only
    // resolve per-branch stock after a pickup store is chosen, so the published
    // price is what we can honestly read: per-branch stock is not claimed.
    available: price > 0,
    productUrl,
  };
}

const linkCache = new Map<string, { at: number; links: string[] }>();

async function gduLinks(source: StoreSource, term: string): Promise<string[]> {
  const key = `${source.label}:links:${normalize(term)}`;
  const hit = linkCache.get(key);
  if (hit && Date.now() - hit.at < cacheTtlMs) return hit.links;
  const searchUrl = `${source.base}/productos/keyword/${encodeURIComponent(term)}`;
  const html = await fetchText(searchUrl, 'text/html');
  const links = [...new Set([...html.matchAll(/\/product\/[a-z0-9.\-_/]+/g)].map((match) => match[0]))].slice(0, 3);
  linkCache.set(key, { at: Date.now(), links });
  return links;
}

async function gduCandidates(source: StoreSource, term: string, itemTokens: string[]): Promise<Candidate[]> {
  const links = await gduLinks(source, term);
  const matches: Candidate[] = [];
  // Read product pages one by one and stop as soon as the item is matched: the
  // stores throttle bursts of page requests.
  for (const link of links) {
    try {
      const candidate = gduCandidateFromPage(await fetchText(`${source.base}${link}`, 'text/html'), `${source.base}${link}`);
      if (!candidate || !matchesItem(candidate.name, itemTokens)) continue;
      matches.push(candidate);
      if (matches.length >= 2) break;
    } catch {
      // Ignore a single unreadable product page.
    }
  }
  return matches;
}

async function candidatesFor(source: StoreSource, term: string, itemTokens: string[]): Promise<Candidate[]> {
  if (source.kind === 'gdu') return gduCandidates(source, term, itemTokens);
  return cached(`${source.label}:${normalize(term)}`, () => (
    source.kind === 'vtex' ? vtexCandidates(source, term) : vtexIoSearchCandidates(source, term)
  ));
}

async function mapLimit<T, R>(values: T[], limit: number, run: (value: T) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(values.length);
  let cursor = 0;
  const workers = Array.from({ length: Math.min(limit, values.length) }, async () => {
    while (cursor < values.length) {
      const index = cursor;
      cursor += 1;
      results[index] = await run(values[index]!);
    }
  });
  await Promise.all(workers);
  return results;
}

/**
 * Reads the published price of every requested item from one store.
 * Items the store does not publish are listed in `notFound` instead of guessed.
 */
export async function searchStorePrices(store: string, items: PriceItemRequest[]): Promise<StorePriceResult> {
  const source = storeSources[store];
  const observedAt = new Date().toISOString();
  if (!source) {
    return {
      store,
      status: 'error',
      message: 'No hay un proveedor de precios para esa tienda.',
      observedAt,
      products: [],
      notFound: items.map((item) => item.key),
    };
  }
  if (source.kind === 'blocked') {
    return {
      store,
      status: 'blocked',
      message: 'La web de la tienda bloquea las consultas automáticas (protección anti-bots), así que no podemos leer sus precios publicados.',
      observedAt,
      products: [],
      notFound: items.map((item) => item.key),
    };
  }

  // Disco and Devoto rate-limit bursts of product-page requests, so they are
  // read two items at a time; the catalogue APIs tolerate more.
  const perItem = await mapLimit(items, source.kind === 'gdu' ? 2 : 4, async (item) => {
    const itemTokens = tokensOf(item.name);
    // The store search is only a way to reach candidate pages: every candidate
    // still has to contain all the item's words, so trying more terms widens
    // recall without loosening the match.
    const plural = /s$/i.test(item.name) ? [] : [`${item.name}s`];
    const attempts = [...new Set([item.name, ...plural, ...itemTokens])].slice(0, source.kind === 'gdu' ? 3 : 4);
    for (const term of attempts) {
      try {
        const ranked = rankCandidates(await candidatesFor(source, term, itemTokens), itemTokens);
        const usable = ranked.filter((candidate) => parsePackageSize(candidate.name) !== null).slice(0, 3);
        if (usable.length) return { item, candidates: usable };
      } catch (error) {
        // A store hiccup for one term must not fail the whole quote.
        console.warn('[price-provider] term failed', store, term, String(error));
      }
    }
    return { item, candidates: [] as Candidate[] };
  });

  const products: PriceObservation[] = [];
  const notFound: string[] = [];
  for (const entry of perItem) {
    if (!entry.candidates.length) {
      notFound.push(entry.item.key);
      continue;
    }
    for (const candidate of entry.candidates) {
      const size = parsePackageSize(candidate.name);
      if (!size) continue;
      products.push({
        ingredientKey: entry.item.key,
        name: candidate.name,
        store: source.label,
        price: candidate.price,
        packageQuantity: size.quantity,
        unit: size.unit,
        available: candidate.available,
        productUrl: candidate.productUrl,
        observedAt,
      });
    }
  }

  return {
    store: source.label,
    status: 'ok',
    message: products.length
      ? null
      : source.kind === 'vtex-io'
        ? 'La búsqueda pública de Ta-Ta no devolvió estos productos en este momento.'
        : 'La tienda respondió pero no publica estos productos en su catálogo en línea.',
    observedAt,
    products,
    notFound,
  };
}
