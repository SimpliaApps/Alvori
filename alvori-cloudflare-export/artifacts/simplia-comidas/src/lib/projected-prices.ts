import {
  toBaseQuantity, toBaseRequirement,
  type ShoppingRequirement, type VerifiedQuote,
} from './pricing-engine.ts';

/**
 * Projected prices cover the moment a store does not answer with the price of
 * an ingredient. They are reference retail prices for Montevideo, never the
 * price the store publishes, so every screen that shows them labels them as
 * projected and keeps the published price apart.
 */
export const referenceListLabel = 'precios de referencia de Montevideo (diciembre 2026)';

type ReferencePrice = {
  name: string;
  price: number;
  packageQuantity: number;
  unit: 'g' | 'ml' | 'unidad';
};

function normalize(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLocaleLowerCase('es-UY');
}

const referencePrices: Record<string, ReferencePrice> = {
  aceite: { name: 'Aceite de girasol', price: 150, packageQuantity: 900, unit: 'ml' },
  ajo: { name: 'Ajo', price: 35, packageQuantity: 100, unit: 'g' },
  arroz: { name: 'Arroz blanco', price: 75, packageQuantity: 1000, unit: 'g' },
  arvejas: { name: 'Arvejas en lata', price: 85, packageQuantity: 400, unit: 'g' },
  avena: { name: 'Avena instantánea', price: 95, packageQuantity: 500, unit: 'g' },
  banana: { name: 'Banana', price: 70, packageQuantity: 1000, unit: 'g' },
  boniato: { name: 'Boniato', price: 65, packageQuantity: 1000, unit: 'g' },
  'caldo de verduras': { name: 'Caldo de verduras', price: 110, packageQuantity: 500, unit: 'ml' },
  canela: { name: 'Canela molida', price: 65, packageQuantity: 25, unit: 'g' },
  cebolla: { name: 'Cebolla', price: 55, packageQuantity: 1000, unit: 'g' },
  espinaca: { name: 'Espinaca', price: 55, packageQuantity: 250, unit: 'g' },
  'garbanzos cocidos': { name: 'Garbanzos cocidos', price: 95, packageQuantity: 300, unit: 'g' },
  'hojas verdes': { name: 'Hojas verdes de estación', price: 70, packageQuantity: 250, unit: 'g' },
  huevo: { name: 'Huevos', price: 90, packageQuantity: 6, unit: 'unidad' },
  huevos: { name: 'Huevos', price: 90, packageQuantity: 6, unit: 'unidad' },
  'jugo de limon': { name: 'Jugo de limón', price: 130, packageQuantity: 500, unit: 'ml' },
  lentejas: { name: 'Lentejas secas', price: 100, packageQuantity: 500, unit: 'g' },
  'lentejas cocidas': { name: 'Lentejas cocidas', price: 95, packageQuantity: 300, unit: 'g' },
  mandarina: { name: 'Mandarina', price: 65, packageQuantity: 1000, unit: 'g' },
  'mani tostado sin sal': { name: 'Maní tostado sin sal', price: 130, packageQuantity: 200, unit: 'g' },
  manzana: { name: 'Manzana', price: 85, packageQuantity: 1000, unit: 'g' },
  morron: { name: 'Morrón', price: 170, packageQuantity: 1000, unit: 'g' },
  'muslos de pollo': { name: 'Muslos de pollo', price: 230, packageQuantity: 1000, unit: 'g' },
  oregano: { name: 'Orégano', price: 55, packageQuantity: 20, unit: 'g' },
  'pan integral': { name: 'Pan integral', price: 160, packageQuantity: 500, unit: 'g' },
  papa: { name: 'Papa', price: 65, packageQuantity: 1000, unit: 'g' },
  'pasta seca': { name: 'Pasta seca', price: 95, packageQuantity: 500, unit: 'g' },
  pepino: { name: 'Pepino', price: 90, packageQuantity: 1000, unit: 'g' },
  perejil: { name: 'Perejil', price: 40, packageQuantity: 50, unit: 'g' },
  pimenton: { name: 'Pimentón', price: 55, packageQuantity: 20, unit: 'g' },
  pimienta: { name: 'Pimienta', price: 65, packageQuantity: 20, unit: 'g' },
  'porotos cocidos': { name: 'Porotos cocidos', price: 95, packageQuantity: 300, unit: 'g' },
  'queso fresco': { name: 'Queso fresco', price: 110, packageQuantity: 250, unit: 'g' },
  'queso rallado': { name: 'Queso rallado', price: 70, packageQuantity: 100, unit: 'g' },
  sal: { name: 'Sal fina', price: 45, packageQuantity: 500, unit: 'g' },
  'salsa de soja': { name: 'Salsa de soja', price: 160, packageQuantity: 500, unit: 'ml' },
  tomate: { name: 'Tomate', price: 95, packageQuantity: 1000, unit: 'g' },
  'tomate triturado': { name: 'Tomate triturado', price: 95, packageQuantity: 520, unit: 'g' },
  tomates: { name: 'Tomate', price: 95, packageQuantity: 1000, unit: 'g' },
  'yogur natural': { name: 'Yogur natural', price: 75, packageQuantity: 200, unit: 'g' },
  zanahoria: { name: 'Zanahoria', price: 60, packageQuantity: 1000, unit: 'g' },
  zapallitos: { name: 'Zapallitos', price: 85, packageQuantity: 1000, unit: 'g' },
};

const fallbackByFamily: Record<'mass' | 'volume' | 'count', ReferencePrice> = {
  mass: { name: 'Producto de almacén', price: 120, packageQuantity: 500, unit: 'g' },
  volume: { name: 'Producto de almacén', price: 130, packageQuantity: 500, unit: 'ml' },
  count: { name: 'Producto fresco', price: 90, packageQuantity: 6, unit: 'unidad' },
};

function referenceFor(requirement: ShoppingRequirement): ReferencePrice {
  const known = referencePrices[normalize(requirement.name)];
  if (known) return known;
  const needed = toBaseRequirement(requirement.amounts);
  return needed ? fallbackByFamily[needed.family as 'mass' | 'volume' | 'count'] : fallbackByFamily.count;
}

export type ProjectedLine = {
  ingredientKey: string;
  ingredientName: string;
  productName: string;
  unitPrice: number;
  packageQuantity: number;
  unit: string;
  packages: number;
  checkoutCost: number;
  consumedCost: number;
  published: boolean;
  productUrl?: string;
  observedAt?: string;
};

export type ProjectedCost = {
  consumedTotal: number;
  checkoutTotal: number;
  lines: Record<string, ProjectedLine>;
  projectedIngredients: string[];
  publishedIngredients: string[];
};

/**
 * Completes a quote with projected prices for every ingredient the store did
 * not answer for, so the list never ends up without a number. Ingredients with
 * a published price keep it untouched.
 */
export function projectShoppingCost({
  requirements, quote,
}: {
  requirements: ShoppingRequirement[];
  quote: VerifiedQuote | null;
}): ProjectedCost {
  const lines: Record<string, ProjectedLine> = {};
  const projectedIngredients: string[] = [];
  const publishedIngredients: string[] = [];

  for (const requirement of requirements) {
    const published = quote?.lines.find((line) => line.ingredientKey === requirement.ingredientKey);
    if (published) {
      lines[requirement.ingredientKey] = { ...published, published: true };
      publishedIngredients.push(requirement.name);
      continue;
    }

    const reference = referenceFor(requirement);
    const packageAmount = toBaseQuantity(reference.packageQuantity, reference.unit);
    const needed = toBaseRequirement(requirement.amounts);
    let packages = 1;
    let consumedCost = reference.price;
    if (packageAmount && needed && packageAmount.family === needed.family) {
      packages = Math.max(1, Math.ceil(needed.quantity / packageAmount.quantity));
      consumedCost = needed.quantity / packageAmount.quantity * reference.price;
    }
    lines[requirement.ingredientKey] = {
      ingredientKey: requirement.ingredientKey,
      ingredientName: requirement.name,
      productName: reference.name,
      unitPrice: reference.price,
      packageQuantity: reference.packageQuantity,
      unit: reference.unit,
      packages,
      checkoutCost: packages * reference.price,
      consumedCost,
      published: false,
    };
    projectedIngredients.push(requirement.name);
  }

  const all = Object.values(lines);
  return {
    consumedTotal: all.reduce((total, line) => total + line.consumedCost, 0),
    checkoutTotal: all.reduce((total, line) => total + line.checkoutCost, 0),
    lines,
    projectedIngredients,
    publishedIngredients,
  };
}
