import {
  buildShoppingList, recipes, recipeFits, type PlanPreferences, type Recipe,
} from './meal-planning.ts';

export type ShoppingRequirement = {
  ingredientKey: string;
  name: string;
  amounts: { quantity: number; unit: string }[];
};

export type LiveStoreProduct = {
  id: string;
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

export type VerifiedCartLine = {
  ingredientKey: string;
  ingredientName: string;
  productName: string;
  productUrl: string;
  quantityNeeded: number;
  packageQuantity: number;
  packages: number;
  unit: string;
  unitPrice: number;
  checkoutCost: number;
  consumedCost: number;
  observedAt: string;
};

export type VerifiedQuote = {
  store: string;
  currency: string;
  status: 'verified' | 'over_budget' | 'incomplete';
  complete: boolean;
  budget: number;
  checkoutTotal: number | null;
  consumedTotal: number | null;
  missingIngredients: string[];
  lines: VerifiedCartLine[];
  observedAt: string | null;
};

const freshnessWindowMs = 30 * 60 * 1000;
const unitFamilies: Record<string, { family: string; multiplier: number }> = {
  g: { family: 'mass', multiplier: 1 },
  gr: { family: 'mass', multiplier: 1 },
  kg: { family: 'mass', multiplier: 1000 },
  ml: { family: 'volume', multiplier: 1 },
  l: { family: 'volume', multiplier: 1000 },
  litro: { family: 'volume', multiplier: 1000 },
  unidad: { family: 'count', multiplier: 1 },
  unidades: { family: 'count', multiplier: 1 },
  un: { family: 'count', multiplier: 1 },
  u: { family: 'count', multiplier: 1 },
  taza: { family: 'volume', multiplier: 240 },
  cda: { family: 'volume', multiplier: 15 },
  cucharada: { family: 'volume', multiplier: 15 },
  cdita: { family: 'volume', multiplier: 5 },
  cucharadita: { family: 'volume', multiplier: 5 },
};

function normalize(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLocaleLowerCase('es-UY');
}

export function toBaseQuantity(quantity: number, unit: string): { quantity: number; family: string } | null {
  const normalizedUnit = normalize(unit).replace(/\.$/, '');
  const conversion = unitFamilies[normalizedUnit];
  if (!conversion || !Number.isFinite(quantity) || quantity <= 0) return null;
  return { quantity: quantity * conversion.multiplier, family: conversion.family };
}

export function toBaseRequirement(amounts: ShoppingRequirement['amounts']): { quantity: number; family: string } | null {
  if (amounts.length === 0) return null;
  let family: string | null = null;
  let quantity = 0;
  for (const amount of amounts) {
    const converted = toBaseQuantity(amount.quantity, amount.unit);
    if (!converted || (family !== null && converted.family !== family)) return null;
    family = converted.family;
    quantity += converted.quantity;
  }
  return family ? { quantity, family } : null;
}

function isOfficialHttpsUrl(value: string, officialHost: string): boolean {
  try {
    const url = new URL(value);
    const expectedUrl = new URL(officialHost.includes('://') ? officialHost : `https://${officialHost}`);
    const expected = expectedUrl.hostname.toLocaleLowerCase().replace(/^www\./, '');
    const actual = url.hostname.toLocaleLowerCase().replace(/^www\./, '');
    return url.protocol === 'https:' && (actual === expected || actual.endsWith(`.${expected}`));
  } catch {
    return false;
  }
}

function isFresh(observedAt: string, now: number): boolean {
  const timestamp = Date.parse(observedAt);
  const age = now - timestamp;
  return Number.isFinite(timestamp) && age >= -5 * 60_000 && age <= freshnessWindowMs;
}

/**
 * Turns official-store product observations into a quote. This function never
 * fetches pages or invents missing product data; a future web-search provider
 * must supply each observation and the official host for the selected store.
 */
export function quoteVerifiedProducts({
  store,
  officialHost,
  budget,
  requirements,
  products,
  currency = 'UYU',
  now = Date.now(),
}: {
  store: string;
  officialHost: string;
  budget: number;
  currency?: string;
  requirements: ShoppingRequirement[];
  products: LiveStoreProduct[];
  now?: number;
}): VerifiedQuote {
  if (!store.trim() || !officialHost.trim() || !Number.isFinite(budget) || budget <= 0) {
    throw new RangeError('Se requiere una tienda, su dominio oficial y un presupuesto válido.');
  }
  const usable = products.filter((product) => {
    const productAmount = toBaseQuantity(product.packageQuantity, product.unit);
    return product.store === store
      && product.available
      && Number.isFinite(product.price)
      && product.price > 0
      && productAmount !== null
      && isOfficialHttpsUrl(product.productUrl, officialHost)
      && isFresh(product.observedAt, now);
  });

  const lines: VerifiedCartLine[] = [];
  const missingIngredients: string[] = [];
  for (const requirement of requirements) {
    const needed = toBaseRequirement(requirement.amounts);
    if (!needed) {
      missingIngredients.push(requirement.name);
      continue;
    }

    const candidates = usable
      .filter((product) => normalize(product.ingredientKey) === normalize(requirement.ingredientKey))
      .map((product) => {
        const packageAmount = toBaseQuantity(product.packageQuantity, product.unit);
        if (!packageAmount || packageAmount.family !== needed.family) return null;
        const packages = Math.ceil(needed.quantity / packageAmount.quantity);
        const checkoutCost = packages * product.price;
        return {
          product,
          packageAmount: packageAmount.quantity,
          packages,
          checkoutCost,
          consumedCost: needed.quantity / packageAmount.quantity * product.price,
        };
      })
      .filter((candidate): candidate is NonNullable<typeof candidate> => candidate !== null)
      .sort((a, b) => a.checkoutCost - b.checkoutCost || Date.parse(b.product.observedAt) - Date.parse(a.product.observedAt));

    const selected = candidates[0];
    if (!selected) {
      missingIngredients.push(requirement.name);
      continue;
    }

    lines.push({
      ingredientKey: requirement.ingredientKey,
      ingredientName: requirement.name,
      productName: selected.product.name,
      productUrl: selected.product.productUrl,
      quantityNeeded: needed.quantity,
      packageQuantity: selected.packageAmount,
      packages: selected.packages,
      unit: needed.family === 'mass' ? 'g' : needed.family === 'volume' ? 'ml' : 'unidades',
      unitPrice: selected.product.price,
      checkoutCost: selected.checkoutCost,
      consumedCost: selected.consumedCost,
      observedAt: selected.product.observedAt,
    });
  }

  const complete = missingIngredients.length === 0 && lines.length === requirements.length;
  const checkoutTotal = complete ? lines.reduce((total, line) => total + line.checkoutCost, 0) : null;
  const consumedTotal = complete ? lines.reduce((total, line) => total + line.consumedCost, 0) : null;
  const timestamps = lines.map((line) => Date.parse(line.observedAt)).filter(Number.isFinite);
  const observedAt = timestamps.length ? new Date(Math.min(...timestamps)).toISOString() : null;
  return {
    store,
    currency,
    status: !complete ? 'incomplete' : checkoutTotal! > budget ? 'over_budget' : 'verified',
    complete,
    budget,
    checkoutTotal,
    consumedTotal,
    missingIngredients,
    lines,
    observedAt,
  };
}

export function shoppingItemsToRequirements(
  items: { id: string; label: string; amounts: { quantity: number; unit: string }[] }[],
): ShoppingRequirement[] {
  return items.map((item) => ({
    ingredientKey: item.id,
    name: item.label.replace(/^(?:[\d.,]+\s*(?:g|kg|ml|l|unidad(?:es)?)\s*)+/i, ''),
    amounts: item.amounts,
  }));
}

export function optimizePlanForBudget({
  initialPlan,
  preferences,
  store,
  officialHost,
  budget,
  currency,
  products,
  now,
  candidateRecipes = recipes,
}: {
  initialPlan: (Recipe | null)[][];
  preferences: PlanPreferences;
  store: string;
  officialHost: string;
  budget: number;
  currency?: string;
  products: LiveStoreProduct[];
  now?: number;
  candidateRecipes?: Recipe[];
}): { plan: (Recipe | null)[][]; quote: VerifiedQuote; swaps: number; reachedBudget: boolean } {
  const quotePlan = (plan: (Recipe | null)[][]) => quoteVerifiedProducts({
    store,
    officialHost,
    budget,
    currency,
    products,
    now,
    requirements: shoppingItemsToRequirements(buildShoppingList(plan, preferences.people)),
  });

  let plan = initialPlan.map((day) => [...day]);
  let quote = quotePlan(plan);
  let swaps = 0;
  const numberOfMoments = preferences.moments.length || 1;
  let remaining = Math.max(1, initialPlan.length * numberOfMoments * candidateRecipes.length);

  while (quote.status !== 'verified' && remaining-- > 0) {
    let best: { plan: (Recipe | null)[][]; quote: VerifiedQuote } | null = null;
    const currentCost = quote.checkoutTotal ?? Number.POSITIVE_INFINITY;

    for (let day = 0; day < plan.length; day += 1) {
      for (let slot = 0; slot < (plan[day]?.length ?? 0); slot += 1) {
        const moment = preferences.moments[slot] ?? 'Almuerzo';
        for (const candidate of candidateRecipes) {
          if (!candidate.mealMoments.includes(moment) || !recipeFits(candidate, preferences) || candidate.name === plan[day]?.[slot]?.name) continue;
          const trial = plan.map((entries) => [...entries]);
          if (!trial[day]) continue;
          trial[day]![slot] = candidate;
          const trialQuote = quotePlan(trial);
          if (!trialQuote.complete || trialQuote.checkoutTotal === null) continue;
          const bestCost = best?.quote.checkoutTotal ?? currentCost;
          if (trialQuote.checkoutTotal < bestCost - 0.005) best = { plan: trial, quote: trialQuote };
        }
      }
    }

    if (!best) break;
    plan = best.plan;
    quote = best.quote;
    swaps += 1;
  }

  return { plan, quote, swaps, reachedBudget: quote.status === 'verified' };
}
