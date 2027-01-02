/**
 * Real, published supermarket prices for the Alvori shopping list.
 *
 * Every price returned here is read from the store's own public catalogue at
 * request time: no estimates, no third-party or paid price services. Each
 * observation keeps the product name, the price, the store, the official
 * product URL it came from and the moment it was observed.
 *
 * Sources per store (checked against the live sites, 2027-01-02):
 *  - El Dorado: the store's public VTEX catalogue API (www.eldorado.com.uy).
 *  - Ta-Ta: the public VTEX Intelligent Search API for the `tatauy` account.
 *    That index only carries a small part of the catalogue, so most groceries
 *    come back empty even though the site shows them in a browser session.
 *  - Disco / Devoto: the store's server-rendered keyword search page, whose
 *    product cards already carry the name, the price and the product link.
 *  - Tienda Inglesa: every public page answers behind a Cloudflare bot
 *    challenge (HTTP 403) and its `/api/*` endpoints answer 500 without a
 *    documented contract, so no server-side request can read prices. Reported
 *    as blocked, never faked and never bypassed.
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
    const count = Number(multipack[1]!.replace(',', '.'));
    const each = Number(multipack[2]!.replace(',', '.'));
    const unit = multipack[3]!;
    const total = count * each;
    if (/^k/.test(unit)) return { quantity: total * 1000, unit: 'g' };
    if (/^(g|gr|gramos)/.test(unit)) return { quantity: total, unit: 'g' };
    if (/^(ml|cc)/.test(unit)) return { quantity: total, unit: 'ml' };
    return { quantity: total * 1000, unit: 'ml' };
  }

  const mass = new RegExp(`${number}\\s*(kg|kilos?|gr?|grs|gramos)(?![a-z])`).exec(text);
  if (mass) {
    const value = Number(mass[1]!.replace(',', '.'));
    return /^k/.test(mass[2]!) ? { quantity: value * 1000, unit: 'g' } : { quantity: value, unit: 'g' };
  }

  const volume = new RegExp(`${number}\\s*(ml|cc|l|lt|lts|litros?)(?![a-z])`).exec(text);
  if (volume) {
    const value = Number(volume[1]!.replace(',', '.'));
    return /^(ml|cc)/.test(volume[2]!) ? { quantity: value, unit: 'ml' } : { quantity: value * 1000, unit: 'ml' };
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

/**
 * Words that turn a product into a different one: "Cebolla Knorr deshidratada"
 * is not the fresh onion a recipe needs, and "Ajo en polvo" is not garlic. A
 * candidate carrying one of these is only accepted when the ingredient itself
 * asks for it ("caldo de verduras" may match a broth).
 */
const processedMarkers = new Set([
  'deshidratada', 'deshidratado', 'polvo', 'escama', 'sopa', 'caldo', 'condimento',
  'galleta', 'snack', 'salsa', 'pure', 'conserva', 'jugo', 'bebida', 'premezcla',
  'extracto', 'esencia', 'colorante', 'aromatizante', 'suplemento', 'capsula', 'infusion',
]);

export function isProcessedVariant(productName: string, itemTokens: string[]): boolean {
  return tokensOf(productName).some((token) => processedMarkers.has(token) && !itemTokens.includes(token));
}

function rankCandidates(candidates: Candidate[], itemTokens: string[]): Candidate[] {
  return candidates
    .filter((candidate) => matchesItem(candidate.name, itemTokens))
    .filter((candidate) => !isProcessedVariant(candidate.name, itemTokens))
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
    // request from turning into a "product not published" answer. A 403 is a
    // deliberate block, so it is reported as is and never retried.
    if (attempt < 2 && (response.status === 429 || response.status >= 500)) {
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
  // A wider window (50 products) keeps the matching step from missing the real
  // product when the catalogue search ranks accessories first.
  const url = `${source.base}/api/catalog_system/pub/products/search?ft=${encodeURIComponent(term)}&_from=0&_to=49`;
  const payload = JSON.parse(await fetchText(url, 'application/json')) as unknown;
  return vtexCandidatesFromPayload(payload, (link) => absoluteProductUrl(link, source.base));
}

async function vtexIoSearchCandidates(source: StoreSource, term: string): Promise<Candidate[]> {
  const url = `${source.base}/api/io/_v/api/intelligent-search/product_search/?query=${encodeURIComponent(term)}&count=20&locale=es-UY`;
  const payload = JSON.parse(await fetchText(url, 'application/json')) as { products?: unknown[] };
  return vtexCandidatesFromPayload(payload.products, (link) => {
    // Intelligent Search already returns the full slug, usually ending in "/p".
    const slug = link.replace(/^\//, '').replace(/\/p$/, '');
    return `https://${source.officialHost}/${slug}/p`;
  });
}

function decodeEntities(value: string): string {
  return value
    .replace(/&#x([0-9a-f]+);/gi, (_match, hex: string) => String.fromCodePoint(Number.parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_match, dec: string) => String.fromCodePoint(Number(dec)))
    .replace(/&nbsp;/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&');
}

/**
 * Prices on the Disco/Devoto listing come as "75", "35,00" or "1.990,00":
 * a comma is the decimal separator and dots group thousands.
 */
export function parseGduPrice(raw: string): number | null {
  const text = raw.replace(/[^\d.,]/g, '').trim();
  if (!text) return null;
  let normalized = text;
  if (text.includes(',')) normalized = text.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(text)) normalized = text.replace(/\./g, '');
  const value = Number(normalized);
  return Number.isFinite(value) && value > 0 ? value : null;
}

/**
 * The Disco/Devoto keyword page renders its first twelve product cards with the
 * name, the published price and the product link, so one request per term gives
 * twelve candidates instead of a single product page.
 */
export function parseGduListing(html: string, base: string): Candidate[] {
  const candidates: Candidate[] = [];
  for (const block of html.split('<div class="product-item">').slice(1)) {
    const link = /<h3>\s*<a[^>]*href="([^"]+)"[^>]*>([^<]+)<\/a>/.exec(block);
    if (!link) continue;
    const prices = [...block.matchAll(/<div class="price">[\s\S]*?<span class="mon">([^<]*)<\/span>\s*<span class="val">([^<]*)<\/span>/g)];
    const lastPrice = prices[prices.length - 1];
    const price = lastPrice ? parseGduPrice(lastPrice[2] ?? '') : null;
    if (price === null) continue;
    const href = link[1] ?? '';
    candidates.push({
      name: decodeEntities(link[2] ?? ''),
      price,
      // The listing only renders cards the store sells, and a card without a
      // positive price is skipped above; per-branch stock is not claimed.
      available: true,
      productUrl: `${base}${href.startsWith('/') ? '' : '/'}${href}`,
    });
  }
  return candidates;
}

async function gduCandidates(source: StoreSource, term: string): Promise<Candidate[]> {
  const url = `${source.base}/productos/keyword/${encodeURIComponent(term)}`;
  return parseGduListing(await fetchText(url, 'text/html'), source.base);
}

async function candidatesFor(source: StoreSource, term: string): Promise<Candidate[]> {
  return cached(`${source.label}:${normalize(term)}`, () => {
    if (source.kind === 'gdu') return gduCandidates(source, term);
    return source.kind === 'vtex' ? vtexCandidates(source, term) : vtexIoSearchCandidates(source, term);
  });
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
 * Why a store could not quote the list. A product the store publishes but marks
 * as out of stock is not quotable either, so it must not read as "priced".
 */
function missingMessage(source: StoreSource, products: PriceObservation[]): string | null {
  if (products.some((product) => product.available)) return null;
  if (source.kind === 'vtex-io') {
    return 'La API pública de Ta-Ta devuelve muy pocos productos de su catálogo y los que coinciden figuran sin stock, así que no leemos sus precios.';
  }
  if (products.length) {
    return `Los productos que ${source.label} publica para esta lista figuran sin stock ahora mismo, así que no los cotizamos.`;
  }
  return emptyMessage[source.kind];
}

const emptyMessage: Record<StoreSource['kind'], string> = {
  vtex: 'No encontramos estos ingredientes en la búsqueda pública de la tienda.',
  'vtex-io':
    'La API pública de Ta-Ta respondió, pero su índice de búsqueda solo contiene una parte mínima del catálogo: devuelve vacío para la mayoría de los básicos. El sitio completo los carga únicamente en el navegador, así que no leemos esos precios.',
  gdu: 'No encontramos estos ingredientes en la búsqueda pública de la tienda.',
  blocked: 'La tienda bloquea las consultas automáticas, así que no podemos leer sus precios publicados.',
};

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
      message:
        'Tienda Inglesa responde a las consultas automáticas con un desafío anti-bots (HTTP 403) en todas sus páginas públicas, y sus rutas /api devuelven error 500 sin un contrato público. No leemos sus precios ni intentamos evadir esa protección.',
      observedAt,
      products: [],
      notFound: items.map((item) => item.key),
    };
  }

  // One keyword page per term is enough for Disco/Devoto; the catalogue APIs
  // of El Dorado and Ta-Ta tolerate a bit more concurrency.
  const perItem = await mapLimit(items, 4, async (item) => {
    const itemTokens = tokensOf(item.name);
    // The store search is only a way to reach candidate products: every
    // candidate still has to contain all the item's words, so trying a second,
    // broader term widens recall without loosening the match. Terms go without
    // accents because the Disco/Devoto search treats "Azúcar" and "azucar"
    // differently and only the unaccented form finds the product.
    const attempts = [...new Set([normalize(item.name), itemTokens[0] ?? item.name])].filter(Boolean).slice(0, 2);
    for (const term of attempts) {
      try {
        const ranked = rankCandidates(await candidatesFor(source, term), itemTokens);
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
    message: missingMessage(source, products),
    observedAt,
    products,
    notFound,
  };
}
