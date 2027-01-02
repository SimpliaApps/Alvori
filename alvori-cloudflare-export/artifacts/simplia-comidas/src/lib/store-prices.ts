import {
  quoteVerifiedProducts, type LiveStoreProduct, type ShoppingRequirement, type VerifiedQuote,
} from './pricing-engine';

/**
 * In the sandbox and in any single-origin deployment the price API answers on
 * `/api` (the Vite dev server proxies it). Cloudflare Pages serves only static
 * files, so a production build points at the Worker with VITE_API_BASE_URL.
 */
const apiBase = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/+$/, '');

export const storeOfficialHosts: Record<string, string> = {
  'Ta-Ta': 'www.tata.com.uy',
  'Tienda Inglesa': 'www.tiendainglesa.com.uy',
  Disco: 'www.disco.com.uy',
  Devoto: 'www.devoto.com.uy',
  'El Dorado': 'www.eldorado.com.uy',
};

export type PriceLookup = {
  store: string;
  status: 'ok' | 'blocked' | 'error' | 'unsupported';
  message: string | null;
  observedAt: string | null;
  quote: VerifiedQuote | null;
  linesByIngredient: Record<string, VerifiedQuote['lines'][number]>;
  missing: string[];
};

type ApiProduct = {
  ingredientKey: string;
  name: string;
  store: string;
  price: number;
  packageQuantity: number;
  unit: string;
  available: boolean;
  productUrl: string;
  observedAt: string;
};

export function emptyLookup(store: string, status: PriceLookup['status'], message: string | null): PriceLookup {
  return { store, status, message, observedAt: null, quote: null, linesByIngredient: {}, missing: [] };
}

/** Host of a store the person pasted; the chains keep their curated host. */
function hostFromUrl(value: string | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' ? url.hostname : null;
  } catch {
    return null;
  }
}

/**
 * Asks the server for the prices the selected store publishes today and turns
 * them into a quote. Totals only exist when every ingredient was matched.
 * A store outside the chains is read from the address the person pasted.
 */
export async function lookupStorePrices({
  store, storeUrl, budget, requirements, signal,
}: {
  store: string;
  storeUrl?: string;
  budget: number;
  requirements: ShoppingRequirement[];
  signal?: AbortSignal;
}): Promise<PriceLookup> {
  const officialHost = storeOfficialHosts[store] ?? hostFromUrl(storeUrl);
  if (!officialHost) {
    return emptyLookup(store, 'unsupported', 'Todavía no tenemos un proveedor de precios para esa tienda.');
  }

  const response = await fetch(`${apiBase}/api/prices`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      store,
      storeUrl,
      items: requirements.map((requirement) => ({ key: requirement.ingredientKey, name: requirement.name })),
    }),
    signal,
  });
  if (!response.ok) {
    return emptyLookup(store, 'error', 'No pudimos leer el catálogo de la tienda en este momento.');
  }

  const payload = await response.json() as {
    status?: string; message?: string | null; observedAt?: string; products?: ApiProduct[];
  };
  if (payload.status === 'blocked') {
    return emptyLookup(store, 'blocked', payload.message ?? 'La tienda bloquea las consultas automáticas.');
  }
  if (payload.status !== 'ok') {
    return emptyLookup(store, 'error', payload.message ?? 'No pudimos leer el catálogo de la tienda.');
  }

  const products: LiveStoreProduct[] = (payload.products ?? []).map((product, index) => ({
    id: `${product.ingredientKey}-${index}`,
    ingredientKey: product.ingredientKey,
    name: product.name,
    store: product.store,
    price: product.price,
    packageQuantity: product.packageQuantity,
    unit: product.unit,
    available: product.available,
    productUrl: product.productUrl,
    observedAt: product.observedAt,
  }));

  const quote = quoteVerifiedProducts({
    store,
    officialHost,
    budget,
    requirements,
    products,
    now: Date.now(),
  });

  return {
    store,
    status: 'ok',
    message: payload.message ?? null,
    observedAt: quote.observedAt,
    quote,
    linesByIngredient: Object.fromEntries(quote.lines.map((line) => [line.ingredientKey, line])),
    missing: quote.missingIngredients,
  };
}

export function formatPrice(value: number): string {
  return `$U ${value.toLocaleString('es-UY', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function formatObservedAt(value: string | null): string {
  if (!value) return 'sin fecha';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'sin fecha';
  return date.toLocaleString('es-UY', { dateStyle: 'short', timeStyle: 'short' });
}

export function formatPackage(quantity: number, unit: string): string {
  if (unit === 'g' && quantity >= 1000) return `${(quantity / 1000).toLocaleString('es-UY')} kg`;
  if (unit === 'ml' && quantity >= 1000) return `${(quantity / 1000).toLocaleString('es-UY')} L`;
  return `${quantity.toLocaleString('es-UY')} ${unit}`;
}
