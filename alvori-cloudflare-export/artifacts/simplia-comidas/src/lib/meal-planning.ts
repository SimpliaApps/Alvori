export type Recipe = {
  name: string;
  category: string;
  mealMoments: string[];
  minutes: number;
  calories: number;
  protein: number;
  carbs: number;
  accent: string;
  ingredients: string[];
  steps: string[];
  note: string;
  qualities: string[];
  requiredEquipment?: string[];
};

export type RequestedFood = {
  name: string;
  days: number;
};

export type PlanPreferences = {
  people: number;
  days: number;
  moments: string[];
  momentQualities: string[];
  restrictions: string[];
  tastes: string[];
  dislikes: string;
  calories: string;
  protein: string;
  equipment: string[];
  mustInclude?: RequestedFood[];
};

export type ShoppingItem = {
  id: string;
  label: string;
  category: string;
  amounts: { quantity: number; unit: string }[];
};

export const recipes: Recipe[] = [
  {
    name: 'Guiso de lentejas de olla', category: 'De olla', mealMoments: ['Almuerzo', 'Cena'], minutes: 35, calories: 420, protein: 22, carbs: 56,
    accent: 'saffron', qualities: ['caliente', 'salado'],
    ingredients: ['Lentejas · 250 g', 'Zanahoria · 160 g', 'Cebolla · 100 g', 'Tomate triturado · 240 g', 'Caldo de verduras · 700 ml', 'Aceite · 10 ml', 'Pimentón · 1 g', 'Sal · 2 g'],
    steps: ['Picá la cebolla y la zanahoria en cubos chicos.', 'Rehogá ambas en una olla con un chorrito de aceite durante 5 minutos.', 'Sumá las lentejas, el tomate, el pimentón y el caldo.', 'Cociná tapado a fuego suave, revolviendo cada tanto, hasta que las lentejas estén tiernas.'],
    note: 'Rinde bien, se recalienta sin perder gracia y acepta cualquier verdura que tengas a mano.',
  },
  {
    name: 'Tortilla de papa y cebolla', category: 'Clásico fácil', mealMoments: ['Almuerzo', 'Cena'], minutes: 30, calories: 390, protein: 18, carbs: 42,
    accent: 'tomato', qualities: ['caliente', 'salado'],
    ingredients: ['Papa · 450 g', 'Huevos · 4 unidades', 'Cebolla · 100 g', 'Perejil · 10 g', 'Aceite · 10 ml', 'Sal · 2 g', 'Pimienta · 1 g'],
    steps: ['Cortá las papas finas y cocinalas en sartén hasta que estén tiernas.', 'Agregá la cebolla en pluma y cociná unos minutos más.', 'Batí los huevos con perejil, sal y pimienta. Mezclá con las papas.', 'Volvé todo a la sartén y cociná de ambos lados hasta que quede dorada.'],
    note: 'Con una ensalada simple se convierte en una cena completa.',
  },
  {
    name: 'Arroz salteado con verduras', category: 'Una sartén', mealMoments: ['Almuerzo', 'Cena'], minutes: 25, calories: 365, protein: 14, carbs: 58,
    accent: 'mint', qualities: ['caliente', 'salado'],
    ingredients: ['Arroz · 180 g', 'Morrón · 150 g', 'Zanahoria · 80 g', 'Arvejas · 80 g', 'Huevos · 2 unidades', 'Salsa de soja · 15 ml', 'Aceite · 10 ml'],
    steps: ['Cociná el arroz y dejalo reposar para que quede suelto.', 'Salteá el morrón y la zanahoria en cubitos.', 'Sumá las arvejas y el arroz frío; mezclá a fuego vivo.', 'Hacé un hueco, agregá los huevos batidos y revolvé. Terminá con soja.'],
    note: 'Una buena salida para aprovechar arroz ya cocido y verduras sueltas.',
  },
  {
    name: 'Pasta con salsa de tomate casera', category: 'Sin vueltas', mealMoments: ['Almuerzo', 'Cena'], minutes: 25, calories: 455, protein: 16, carbs: 72,
    accent: 'tomato', qualities: ['caliente', 'salado'],
    ingredients: ['Pasta seca · 250 g', 'Tomates · 360 g', 'Ajo · 3 g', 'Cebolla · 50 g', 'Queso rallado · 15 g', 'Aceite · 10 ml', 'Sal · 2 g'],
    steps: ['Poné a hervir agua con sal y cociná la pasta.', 'Picá el ajo y la cebolla; rehogalos en una sartén.', 'Sumá el tomate en cubos y cociná hasta que se desarme.', 'Mezclá con la pasta y terminá con queso rallado.'],
    note: 'La salsa se puede hacer con tomate fresco o en conserva, según lo que haya.',
  },
  {
    name: 'Pollo al horno con boniato', category: 'Al horno', mealMoments: ['Almuerzo', 'Cena'], minutes: 45, calories: 510, protein: 36, carbs: 40,
    accent: 'saffron', qualities: ['caliente', 'salado'], requiredEquipment: ['Horno'],
    ingredients: ['Muslos de pollo · 2 unidades', 'Boniato · 400 g', 'Jugo de limón · 30 ml', 'Ajo · 6 g', 'Orégano · 1 g', 'Aceite · 10 ml', 'Sal · 2 g', 'Pimienta · 1 g'],
    steps: ['Calentá el horno a 200 °C.', 'Cortá el boniato en gajos y ponelo en una asadera con aceite y orégano.', 'Acomodá el pollo, agregá ajo y limón, y condimentá.', 'Horneá 40–45 minutos, dando vuelta el boniato a mitad de cocción.'],
    note: 'La asadera hace casi todo el trabajo. Guardá una porción para el almuerzo.',
  },
  {
    name: 'Ensalada tibia de garbanzos', category: 'Fresco y llenador', mealMoments: ['Almuerzo', 'Cena'], minutes: 20, calories: 385, protein: 19, carbs: 43,
    accent: 'mint', qualities: ['caliente', 'frío', 'salado'],
    ingredients: ['Garbanzos cocidos · 240 g', 'Tomate · 240 g', 'Pepino · 150 g', 'Hojas verdes · 100 g', 'Jugo de limón · 30 ml', 'Queso fresco · 80 g', 'Aceite · 10 ml', 'Pimentón · 1 g', 'Sal · 2 g'],
    steps: ['Enjuagá y escurrí los garbanzos.', 'Doralos en sartén con aceite y pimentón durante 5 minutos.', 'Cortá tomate, pepino y hojas verdes.', 'Serví los garbanzos tibios sobre la ensalada y aliñá con limón.'],
    note: 'Se arma rápido y funciona igual de bien para llevar al día siguiente.',
  },
  {
    name: 'Bowl de porotos, arroz y tomate', category: 'Completo y vegetal', mealMoments: ['Almuerzo', 'Cena'], minutes: 25, calories: 440, protein: 19, carbs: 68,
    accent: 'mint', qualities: ['caliente', 'frío', 'salado'],
    ingredients: ['Porotos cocidos · 170 g', 'Arroz · 180 g', 'Tomate · 240 g', 'Cebolla · 50 g', 'Jugo de limón · 30 ml', 'Perejil · 10 g', 'Aceite · 10 ml', 'Pimentón · 1 g', 'Sal · 2 g'],
    steps: ['Cociná el arroz hasta que quede tierno.', 'Enjuagá los porotos y calentá una parte con cebolla y pimentón.', 'Cortá el tomate y picá el perejil.', 'Serví el arroz con los porotos, el tomate y unas gotas de limón.'],
    note: 'Una comida vegetal que combina legumbres y cereal. Se puede servir fría o tibia.',
  },
  {
    name: 'Zapallitos rellenos de lentejas', category: 'Vegetal al horno', mealMoments: ['Almuerzo', 'Cena'], minutes: 40, calories: 360, protein: 20, carbs: 45,
    accent: 'saffron', qualities: ['caliente', 'salado'], requiredEquipment: ['Horno'],
    ingredients: ['Zapallitos · 400 g', 'Lentejas cocidas · 200 g', 'Tomate triturado · 120 g', 'Cebolla · 50 g', 'Avena · 20 g', 'Aceite · 5 ml', 'Sal · 2 g'],
    steps: ['Cortá los zapallitos al medio y retirales parte del centro.', 'Picá la pulpa con la cebolla y cocinalas en sartén.', 'Mezclá con las lentejas, el tomate y la avena.', 'Rellená los zapallitos y horneá a 190 °C hasta que estén tiernos.'],
    note: 'Para una opción sin gluten, usá avena certificada o reemplazala por arroz cocido.',
  },
  {
    name: 'Frittata de zapallito y cebolla', category: 'Una sartén', mealMoments: ['Almuerzo', 'Cena'], minutes: 22, calories: 330, protein: 21, carbs: 18,
    accent: 'tomato', qualities: ['caliente', 'salado'],
    ingredients: ['Zapallitos · 400 g', 'Huevos · 4 unidades', 'Cebolla · 50 g', 'Perejil · 10 g', 'Aceite · 5 ml', 'Sal · 2 g'],
    steps: ['Cortá los zapallitos y la cebolla en láminas finas.', 'Cocinalos en una sartén hasta que estén tiernos.', 'Batí los huevos, agregá el perejil y volcá sobre las verduras.', 'Tapá y cociná a fuego bajo hasta que el huevo cuaje.'],
    note: 'No lleva harina ni lácteos. Acompañala con tomate o una ensalada.',
  },
  {
    name: 'Yogur con banana y avena', category: 'Merienda fresca', mealMoments: ['Desayuno', 'Meriendas saludables'], minutes: 5, calories: 245, protein: 12, carbs: 38,
    accent: 'mint', qualities: ['frío', 'dulce'],
    ingredients: ['Yogur natural · 125 g', 'Banana · 1 unidad', 'Avena · 30 g', 'Canela · 1 g'],
    steps: ['Colocá el yogur en un bol.', 'Cortá la banana en rodajas y agregala.', 'Sumá la avena y terminá con canela.'],
    note: 'Una opción rápida con fruta, cereal y proteína del yogur.',
  },
  {
    name: 'Hummus suave con bastones de zanahoria', category: 'Merienda salada', mealMoments: ['Meriendas saludables'], minutes: 12, calories: 205, protein: 8, carbs: 25,
    accent: 'saffron', qualities: ['frío', 'salado'],
    ingredients: ['Garbanzos cocidos · 80 g', 'Zanahoria · 80 g', 'Jugo de limón · 30 ml', 'Aceite · 5 ml', 'Ajo · 2 g'],
    steps: ['Enjuagá y escurrí los garbanzos.', 'Pisalos con limón, aceite y ajo hasta lograr una pasta suave.', 'Cortá la zanahoria en bastones y servila con el hummus.'],
    note: 'Sin lácteos y fácil de preparar. Revisá las etiquetas si necesitás evitar contaminación cruzada.',
  },
  {
    name: 'Tostada integral con huevo y tomate', category: 'Merienda con proteína', mealMoments: ['Desayuno', 'Meriendas saludables'], minutes: 10, calories: 275, protein: 15, carbs: 31,
    accent: 'tomato', qualities: ['caliente', 'salado'],
    ingredients: ['Pan integral · 30 g', 'Huevo · 1 unidad', 'Tomate · 60 g', 'Orégano · 1 g', 'Aceite · 5 ml'],
    steps: ['Tostá el pan.', 'Cociná el huevo a la plancha o hervido.', 'Agregá el tomate cortado y el orégano.'],
    note: 'Si evitás gluten, cambiá el pan por una alternativa certificada que se ajuste a tu alimentación.',
  },
  {
    name: 'Fruta de estación con maní tostado', category: 'Merienda para llevar', mealMoments: ['Desayuno', 'Meriendas saludables'], minutes: 5, calories: 220, protein: 7, carbs: 32,
    accent: 'saffron', qualities: ['frío', 'dulce'],
    ingredients: ['Manzana · 1 unidad', 'Mandarina · 1 unidad', 'Maní tostado sin sal · 20 g'],
    steps: ['Lavá la fruta y cortala en porciones.', 'Acompañá con el maní tostado.'],
    note: 'Práctica para llevar. Si hay alergia al maní, omitilo y elegí una alternativa segura.',
  },
  {
    name: 'Omelette de espinaca', category: 'Merienda con proteína', mealMoments: ['Desayuno', 'Almuerzo', 'Meriendas saludables'], minutes: 12, calories: 240, protein: 20, carbs: 8,
    accent: 'mint', qualities: ['caliente', 'salado'],
    ingredients: ['Huevos · 2 unidades', 'Espinaca · 30 g', 'Cebolla · 25 g', 'Aceite · 5 ml', 'Sal · 1 g'],
    steps: ['Lavá y picá la espinaca y la cebolla.', 'Cocinalas unos minutos en una sartén.', 'Agregá los huevos batidos y cociná hasta que cuajen.'],
    note: 'Una opción salada, sin harina y rápida. Podés sumar otras verduras disponibles.',
  },
];

const forbiddenByRestriction: Record<string, RegExp> = {
  Vegetariana: /\b(pollo|carne|muslo|pescado|atun|atún|jamon|jamón|chorizo)\b/i,
  Vegana: /\b(pollo|carne|muslo|pescado|atun|atún|jamon|jamón|chorizo|huevo|yogur|queso|leche|manteca|crema|miel)\b/i,
  Pescetariana: /\b(pollo|carne|muslo|jamon|jamón|chorizo)\b/i,
  'Sin gluten': /\b(pasta seca|pan integral|avena|salsa de soja)\b/i,
  'Sin lácteos': /\b(yogur|queso|leche|manteca|crema)\b/i,
};

function normalize(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('es-UY');
}

function recipeText(recipe: Recipe): string {
  return normalize(`${recipe.name} ${recipe.ingredients.map((item) => item.split(' · ')[0]).join(' ')}`);
}

// The person names a food in their own words ("pollo", "tomates"), so matching
// has to ignore accents, word endings and partial hits such as "sal" in "salsa".
function foodMatcher(food: string): RegExp | null {
  const term = normalize(food.trim()).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  if (!term) return null;
  return new RegExp(`(^|[^a-z0-9])${term}(s|es)?([^a-z0-9]|$)`);
}

export function recipeMatchesFood(recipe: Recipe, food: string): boolean {
  const matcher = foodMatcher(food);
  return matcher ? matcher.test(recipeText(recipe)) : false;
}

// Spreads the requested days over the week instead of stacking them at the start,
// and skips days that already hold as many foods as the day has meal moments.
function planRequestedDays(requests: RequestedFood[], totalDays: number, momentsPerDay: number): string[][] {
  const perDay: string[][] = Array.from({ length: totalDays }, () => []);
  const capacity = Math.max(momentsPerDay, 1);
  requests.forEach((request, requestIndex) => {
    const food = normalize(request.name.trim());
    if (!food) return;
    const wanted = Math.max(1, Math.min(Math.round(request.days), totalDays));
    let placed = 0;
    for (let step = 0; step < wanted && placed < wanted; step += 1) {
      const dayIndex = (Math.round((step * totalDays) / wanted) + requestIndex) % totalDays;
      if (perDay[dayIndex].length >= capacity || perDay[dayIndex].includes(food)) continue;
      perDay[dayIndex].push(food);
      placed += 1;
    }
    for (let dayIndex = 0; dayIndex < totalDays && placed < wanted; dayIndex += 1) {
      if (perDay[dayIndex].length >= capacity || perDay[dayIndex].includes(food)) continue;
      perDay[dayIndex].push(food);
      placed += 1;
    }
  });
  return perDay;
}

export function requestedFoodCoverage(plan: (Recipe | null)[][], requests: RequestedFood[] = []) {
  return requests
    .filter((request) => request.name.trim().length > 0)
    .map((request) => ({
      name: request.name.trim(),
      requested: Math.max(1, Math.min(Math.round(request.days), plan.length)),
      covered: plan.filter((day) => day.some((recipe) => recipe !== null && recipeMatchesFood(recipe, request.name))).length,
    }));
}

export function recipeFits(recipe: Recipe, preferences: PlanPreferences): boolean {
  const text = recipeText(recipe);
  const restrictions = preferences.restrictions.filter((item) => item !== 'Sin restricciones' && item !== 'Alta en proteína');
  if (restrictions.some((restriction) => forbiddenByRestriction[restriction]?.test(text))) return false;
  if (preferences.restrictions.includes('Baja en carbohidratos') && recipe.carbs > 25) return false;
  if ((recipe.requiredEquipment ?? []).some((item) => !preferences.equipment.includes(item))) return false;

  const avoided = preferences.dislikes.split(',').map((item) => normalize(item.trim())).filter(Boolean);
  if (avoided.some((item) => text.includes(item))) return false;
  return true;
}

function preferenceScore(recipe: Recipe, preferences: PlanPreferences, useCount: number, dayIndex: number, variation: number): number {
  let score = -useCount * 11;
  const text = normalize(`${recipe.name} ${recipe.category} ${recipe.note}`);
  for (const taste of preferences.tastes) {
    if (taste === 'Rápida' && recipe.minutes <= 20) score += 3;
    if (taste === 'De olla' && /olla|guiso|legumbre/.test(text)) score += 4;
    if (taste === 'Fresca' && recipe.qualities.includes('frío')) score += 3;
    if (taste === 'Bien condimentada' && /pimenton|limon|ajo|especias/.test(text)) score += 2;
    if (taste === 'Casera' && /clasico|casera|olla|sarten/.test(normalize(recipe.category))) score += 2;
  }
  if (preferences.restrictions.includes('Alta en proteína')) score += Math.min(recipe.protein, 35) / 5;
  if (preferences.momentQualities.some((quality) => recipe.qualities.includes(normalize(quality)))) score += 2;

  const calorieGoal = Number(preferences.calories);
  const proteinGoal = Number(preferences.protein);
  const slots = Math.max(preferences.moments.length, 1);
  if (calorieGoal > 0) score -= Math.abs(recipe.calories - calorieGoal / slots) / 100;
  if (proteinGoal > 0) score -= Math.abs(recipe.protein - proteinGoal / slots) / 8;
  return score + (((dayIndex * 3 + recipes.indexOf(recipe) * 5 + variation * 7) % 11) / 100);
}

export function generateWeeklyPlan(preferences: PlanPreferences, variation = 0): (Recipe | null)[][] {
  const moments = preferences.moments.length ? preferences.moments : ['Almuerzo'];
  const used = new Map<string, number>();
  const requestedDays = planRequestedDays(preferences.mustInclude ?? [], preferences.days, moments.length);
  return Array.from({ length: preferences.days }, (_, dayIndex) => {
    // Foods still waiting for a spot on this day, in the order they were asked for.
    const pending = [...(requestedDays[dayIndex] ?? [])];
    return moments.map((moment) => {
      const candidates = recipes
        .filter((recipe) => recipe.mealMoments.includes(moment) && recipeFits(recipe, preferences))
        .sort((a, b) => preferenceScore(b, preferences, used.get(b.name) ?? 0, dayIndex, variation) - preferenceScore(a, preferences, used.get(a.name) ?? 0, dayIndex, variation));
      const requested = pending.find((food) => candidates.some((recipe) => recipeMatchesFood(recipe, food)));
      const selected = (requested ? candidates.find((recipe) => recipeMatchesFood(recipe, requested)) : candidates[0]) ?? null;
      if (selected) {
        used.set(selected.name, (used.get(selected.name) ?? 0) + 1);
        for (let index = pending.length - 1; index >= 0; index -= 1) {
          if (recipeMatchesFood(selected, pending[index])) pending.splice(index, 1);
        }
      }
      return selected;
    });
  });
}

const fractionValues: Record<string, number> = { '½': 0.5, '¼': 0.25, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3 };

type ParsedAmount = { value: number; unit: string } | null;

function parseAmount(raw: string): ParsedAmount {
  const match = raw.trim().match(/^(\d+(?:[.,]\d+)?|½|¼|¾|⅓|⅔)\s*(.*)$/);
  if (!match) return null;
  return { value: fractionValues[match[1]] ?? Number(match[1].replace(',', '.')), unit: normalize(match[2].trim()) };
}

function formatNumber(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  return rounded.toLocaleString('es-UY', { maximumFractionDigits: 2 });
}

function formatAmount(value: number, unit: string): string {
  return `${formatNumber(value)}${unit ? ` ${unit}` : ''}`;
}

export function formatIngredientForPeople(ingredient: string, people: number): string {
  const [name, rawAmount = ''] = ingredient.split(' · ');
  const parsed = parseAmount(rawAmount);
  if (!parsed) return rawAmount ? `${rawAmount} ${name.toLocaleLowerCase('es-UY')}` : name;
  return `${formatAmount(parsed.value * people / 2, parsed.unit)} ${name.toLocaleLowerCase('es-UY')}`;
}

const produceTerms = ['papa', 'zanahoria', 'cebolla', 'tomate', 'morrón', 'boniato', 'pepino', 'hojas verdes', 'limón', 'ajo', 'perejil', 'zapallito', 'espinaca', 'banana', 'manzana', 'mandarina'];
const dairyTerms = ['huevo', 'pollo', 'queso', 'yogur'];

function categoryFor(ingredient: string): string {
  const name = normalize(ingredient);
  if (produceTerms.some((term) => name.includes(normalize(term)))) return 'Verdulería';
  if (dairyTerms.some((term) => name.includes(normalize(term)))) return 'Frescos y otros';
  return 'Almacén';
}

export function buildShoppingList(plan: (Recipe | null)[][], people: number): ShoppingItem[] {
  const grouped = new Map<string, { name: string; amounts: Map<string, number>; notes: Set<string> }>();
  plan.flat().filter((recipe): recipe is Recipe => recipe !== null).forEach((recipe) => {
    recipe.ingredients.forEach((ingredient) => {
      const [rawName, rawAmount = ''] = ingredient.split(' · ');
      const name = rawName.trim();
      const key = normalize(name);
      const current = grouped.get(key) ?? { name, amounts: new Map<string, number>(), notes: new Set<string>() };
      const amount = parseAmount(rawAmount);
      if (amount) {
        const unit = amount.unit;
        current.amounts.set(unit, (current.amounts.get(unit) ?? 0) + amount.value * people / 2);
      } else if (rawAmount.trim()) {
        current.notes.add(rawAmount.trim());
      }
      grouped.set(key, current);
    });
  });

  return Array.from(grouped.values())
    .map(({ name, amounts, notes }) => {
      const parts = [
        ...Array.from(amounts.entries()).map(([unit, value]) => formatAmount(value, unit)),
        ...Array.from(notes),
      ];
      return {
        id: normalize(name),
        label: `${parts.length ? `${parts.join(' + ')} ` : ''}${name.toLocaleLowerCase('es-UY')}`,
        category: categoryFor(name),
        amounts: Array.from(amounts.entries()).map(([unit, quantity]) => ({ quantity, unit })),
      };
    })
    .sort((a, b) => a.category.localeCompare(b.category, 'es-UY') || a.id.localeCompare(b.id, 'es-UY'));
}

export function estimateDailyNutrition(day: (Recipe | null)[]): { calories: number; protein: number } {
  return day.reduce((total, recipe) => ({
    calories: total.calories + (recipe?.calories ?? 0),
    protein: total.protein + (recipe?.protein ?? 0),
  }), { calories: 0, protein: 0 });
}
