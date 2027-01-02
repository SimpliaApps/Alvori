import { useEffect, useMemo, useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ErrorBoundary } from '@/components/error-boundary';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import NotFound from '@/pages/not-found';
import { Route, Switch, useLocation, Router as WouterRouter } from 'wouter';
import {
  ArrowLeft, ArrowRight, Check, CheckCircle2, ChefHat,
  ChevronRight, CircleHelp, Clock3, CookingPot, Heart, Leaf, ListChecks, Minus,
  Plus, RotateCcw, ShoppingBasket, Utensils, X,
} from 'lucide-react';
import {
  buildShoppingList, estimateDailyNutrition, formatIngredientForPeople,
  generateWeeklyPlan, requestedFoodCoverage, type Recipe, type RequestedFood, type ShoppingItem,
} from '@/lib/meal-planning';
import { shoppingItemsToRequirements } from '@/lib/pricing-engine';
import {
  emptyLookup, formatObservedAt, formatPackage, formatPrice, lookupStorePrices, type PriceLookup,
} from '@/lib/store-prices';

const queryClient = new QueryClient();

const week = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
const restrictions = ['Sin restricciones', 'Vegetariana', 'Vegana', 'Pescetariana', 'Baja en carbohidratos', 'Sin gluten', 'Sin lácteos', 'Alta en proteína'];
const tastes = ['Casera', 'Bien condimentada', 'Fresca', 'De olla', 'Rápida'];
const equipment = ['Horno', 'Licuadora', 'Microondas', 'Air fryer'];
const stores = ['Ta-Ta', 'Tienda Inglesa', 'Disco', 'Devoto', 'El Dorado', 'Otra tienda'];
const moments = ['Desayuno', 'Almuerzo', 'Meriendas saludables', 'Cena'];
const momentQualities = ['Caliente', 'Frío', 'Dulce', 'Salado'];

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, '')}>
          <ErrorBoundary>
            <Switch>
              <Route path="/" component={Home} />
              <Route component={NotFound} />
            </Switch>
          </ErrorBoundary>
        </WouterRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

type Preferences = {
  budget: string;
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
  mustInclude: RequestedFood[];
  store: string;
  customStoreName: string;
  storeUrl: string;
};

const defaultPreferences: Preferences = {
  budget: '',
  people: 2,
  days: 7,
  moments: ['Almuerzo', 'Meriendas saludables', 'Cena'],
  momentQualities: [],
  restrictions: [],
  tastes: ['Casera', 'Rápida'],
  dislikes: '',
  calories: '',
  protein: '',
  equipment: ['Horno'],
  mustInclude: [],
  store: '',
  customStoreName: '',
  storeUrl: '',
};

function readSaved<T>(key: string, fallback: T): T {
  try {
    const value = localStorage.getItem(key);
    return value === null ? fallback : JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

function isOfficialHttpsUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && url.hostname.includes('.');
  } catch {
    return false;
  }
}

function selectedStoreLabel(prefs: Preferences): string {
  return prefs.store === 'Otra tienda' ? prefs.customStoreName.trim() || 'Otra tienda' : prefs.store;
}

function Home() {
  const [, setLocation] = useLocation();
  // Saved preferences from before this step existed come back without mustInclude.
  const [prefs, setPrefs] = useState<Preferences>(() => ({ ...defaultPreferences, ...readSaved('simplia.preferences', defaultPreferences) }));
  const [foodDraft, setFoodDraft] = useState('');
  const [hasPlan, setHasPlan] = useState(() => readSaved('simplia.hasPlan', false));
  const [isPlanning, setIsPlanning] = useState(false);
  const [shoppingChecked, setShoppingChecked] = useState<string[]>(() => readSaved('simplia.shoppingChecked', []));
  const [activeRecipe, setActiveRecipe] = useState<Recipe | null>(null);
  const [doneSteps, setDoneSteps] = useState<number[]>([]);
  const [planNotice, setPlanNotice] = useState(false);
  const [checkedOnly, setCheckedOnly] = useState(false);
  const [currentStep, setCurrentStep] = useState(() => readSaved('simplia.currentStep', 0));
  const [planVariation, setPlanVariation] = useState(() => readSaved('simplia.planVariation', 0));
  const weeklyPlan = useMemo(() => generateWeeklyPlan(prefs, planVariation), [prefs, planVariation]);

  const update = (key: keyof Preferences, value: Preferences[keyof Preferences]) => {
    setPrefs((current) => ({ ...current, [key]: value }));
  };
  const toggleGroup = (key: 'restrictions' | 'tastes' | 'equipment' | 'moments' | 'momentQualities', item: string) => {
    setPrefs((current) => {
      const list = current[key];
      if (key === 'restrictions' && item === 'Sin restricciones') {
        return { ...current, restrictions: list.includes(item) ? [] : [item] };
      }
      if (key === 'restrictions' && list.includes('Sin restricciones')) {
        return { ...current, restrictions: [item] };
      }
      return { ...current, [key]: list.includes(item) ? list.filter((entry) => entry !== item) : [...list, item] };
    });
  };
  const selectStore = (store: string) => setPrefs((current) => ({ ...current, store }));
  const addWantedFood = () => {
    const name = foodDraft.trim();
    if (name.length < 2) return;
    setPrefs((current) => {
      const exists = current.mustInclude.some((food) => food.name.toLocaleLowerCase('es-UY') === name.toLocaleLowerCase('es-UY'));
      if (exists) return current;
      return { ...current, mustInclude: [...current.mustInclude, { name, days: Math.min(2, current.days) }] };
    });
    setFoodDraft('');
  };
  const setWantedFoodDays = (index: number, days: number) => setPrefs((current) => ({
    ...current,
    mustInclude: current.mustInclude.map((food, position) => position === index ? { ...food, days } : food),
  }));
  const removeWantedFood = (index: number) => setPrefs((current) => ({
    ...current,
    mustInclude: current.mustInclude.filter((_, position) => position !== index),
  }));
  const setDays = (days: number) => setPrefs((current) => ({
    ...current,
    days,
    mustInclude: current.mustInclude.map((food) => ({ ...food, days: Math.min(food.days, days) })),
  }));
  const customStoreValid = prefs.store !== 'Otra tienda' || (prefs.customStoreName.trim().length >= 2 && isOfficialHttpsUrl(prefs.storeUrl));
  const shoppingItems = useMemo(() => buildShoppingList(weeklyPlan, prefs.people), [weeklyPlan, prefs.people]);
  const progress = shoppingItems.length ? Math.round((shoppingChecked.length / shoppingItems.length) * 100) : 0;
  const [priceLookup, setPriceLookup] = useState<PriceLookup | null>(null);
  const [priceLoading, setPriceLoading] = useState(false);

  useEffect(() => {
    if (!hasPlan || !prefs.store) {
      setPriceLookup(null);
      setPriceLoading(false);
      return;
    }
    const controller = new AbortController();
    const store = selectedStoreLabel(prefs);
    setPriceLoading(true);
    lookupStorePrices({
      store,
      storeUrl: prefs.storeUrl,
      budget: Number(prefs.budget) || 0,
      requirements: shoppingItemsToRequirements(shoppingItems),
      signal: controller.signal,
    })
      .then((lookup) => { if (!controller.signal.aborted) setPriceLookup(lookup); })
      .catch(() => {
        if (!controller.signal.aborted) setPriceLookup(emptyLookup(store, 'error', 'No pudimos leer el catálogo de la tienda en este momento.'));
      })
      .finally(() => { if (!controller.signal.aborted) setPriceLoading(false); });
    return () => controller.abort();
  }, [hasPlan, prefs.store, prefs.customStoreName, prefs.storeUrl, prefs.budget, shoppingItems]);

  useEffect(() => {
    try {
      localStorage.setItem('simplia.preferences', JSON.stringify(prefs));
      localStorage.setItem('simplia.hasPlan', JSON.stringify(hasPlan));
      localStorage.setItem('simplia.shoppingChecked', JSON.stringify(shoppingChecked));
      localStorage.setItem('simplia.currentStep', JSON.stringify(currentStep));
      localStorage.setItem('simplia.planVariation', JSON.stringify(planVariation));
    } catch {
      // The planner continues to work when browser storage is disabled or full.
    }
  }, [prefs, hasPlan, shoppingChecked, currentStep, planVariation]);

  const createPlan = () => {
    if (!prefs.store || !customStoreValid) {
      setPlanNotice(true);
      setCurrentStep(0);
      return;
    }
    if (!prefs.budget || Number(prefs.budget) < 1) {
      setPlanNotice(true);
      setCurrentStep(1);
      window.setTimeout(() => document.getElementById('weekly-budget')?.focus(), 0);
      return;
    }
    setPlanNotice(false);
    setIsPlanning(true);
    window.setTimeout(() => {
      setIsPlanning(false);
      setHasPlan(true);
      setShoppingChecked([]);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }, 520);
  };
  const backToPreferences = () => {
    setHasPlan(false);
    setCurrentStep(0);
    setLocation('/');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const flipShopping = (id: string) => setShoppingChecked((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);
  const openRecipe = (recipe: Recipe) => { setActiveRecipe(recipe); setDoneSteps([]); };
  const closeRecipe = () => setActiveRecipe(null);
  const toggleStep = (index: number) => setDoneSteps((current) => current.includes(index) ? current.filter((step) => step !== index) : [...current, index]);

  return (
    <main className="app-shell grain min-h-[100dvh]">
      <div className="relative z-10 mx-auto max-w-[1180px] px-5 pb-16 sm:px-8">
        <header className="flex items-center justify-between border-b border-[#244436]/10 py-5">
          <button className="flex items-center gap-3 text-left" onClick={backToPreferences} aria-label="Volver al inicio de Alvori" data-testid="button-brand-home">
            <span className="grid h-10 w-10 place-items-center rounded-[14px] bg-[#254c3b] text-[#f7e8ce]"><Leaf size={21} strokeWidth={2.1} /></span>
            <span>
              <span className="block font-semibold tracking-[-.04em] text-[#254c3b] text-[21px] leading-5">alvori</span>
              <span className="mt-1 block text-[10px] font-semibold uppercase tracking-[.16em] text-[#829187]">tu semana de comidas y compras</span>
            </span>
          </button>
          <div className="hidden items-center gap-2 rounded-full border border-[#d9dfd1] bg-[#fbfaf5]/75 px-3 py-2 text-xs text-[#65766c] sm:flex">
            <span className="h-2 w-2 rounded-full bg-[#77a57e]" />
            Hecho para Montevideo
          </div>
          <button onClick={() => setPlanNotice((value) => !value)} aria-label="Mostrar información de Alvori" className="grid h-10 w-10 place-items-center rounded-full text-[#61756a] transition hover:bg-[#e8e9de]" data-testid="button-about">
            <CircleHelp size={19} />
          </button>
        </header>

        {planNotice && (
          <div role="status" className="mt-4 flex items-start gap-3 rounded-xl border border-[#e7d4b4] bg-[#fff8e9] px-4 py-3 text-sm text-[#6f5e42]">
            <CircleHelp size={18} className="mt-0.5 shrink-0" />
            <p className="flex-1">Alvori arma una propuesta orientativa con tus preferencias y lee los precios publicados en la web oficial de la tienda que elijas.</p>
            <button onClick={() => setPlanNotice(false)} aria-label="Cerrar aviso" data-testid="button-close-notice"><X size={16} /></button>
          </div>
        )}

        {hasPlan ? (
          <PlanView
            prefs={prefs}
            weeklyPlan={weeklyPlan}
            shoppingItems={shoppingItems}
            priceLookup={priceLookup}
            priceLoading={priceLoading}
            checked={shoppingChecked}
            progress={progress}
            checkedOnly={checkedOnly}
            onToggleItem={flipShopping}
            onToggleCheckedOnly={() => setCheckedOnly((value) => !value)}
            onRecipeClick={openRecipe}
            onBack={backToPreferences}
            onRegenerate={() => {
              setPlanVariation((value) => value + 1);
              setShoppingChecked([]);
            }}
          />
        ) : (
          <section className="mx-auto max-w-[1080px] pt-7 md:pt-10">
            <div className="mb-6 flex flex-col gap-4 border-b border-[#dcded1] pb-5 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <div className="mb-2 inline-flex items-center gap-2 rounded-full bg-[#e8ecdf] px-3 py-1.5 text-[10px] font-bold uppercase tracking-[.13em] text-[#355943]">Montevideo · UYU</div>
                <h1 className="serif text-[36px] leading-none tracking-[-.045em] text-[#244436] sm:text-[44px]">El menú de la semana y la lista <em className="font-medium text-[#d57759]">para tu súper.</em></h1>
                <p className="mt-2 max-w-[640px] text-sm leading-6 text-[#69796e]">Elegí el supermercado, el presupuesto y las preferencias de alimentación. Alvori organiza las recetas y los ingredientes que necesitás para esa semana.</p>
              </div>
              <span className="mono-label inline-flex w-fit items-center gap-2 rounded-full border border-[#e8cdb9] bg-[#fbf1df] px-3 py-2 text-[10px] font-bold uppercase tracking-[.04em] text-[#9a654d]">
                <span className="h-2 w-2 rounded-full bg-[#d87857]" /> Precios publicados en línea
              </span>
            </div>

            <div className="mb-5 grid grid-cols-4 gap-1.5 sm:grid-cols-8" aria-label={`Paso ${currentStep + 1} de 8`}>
              {['Supermercado', 'Presupuesto', 'Comidas', 'Dieta', 'Evitar', 'Favoritos', 'Gustos', 'Cocina'].map((label, index) => (
                <button key={label} onClick={() => index <= currentStep && setCurrentStep(index)} disabled={index > currentStep} aria-current={index === currentStep ? 'step' : undefined} className={`rounded-xl px-2 py-2.5 text-left transition ${index === currentStep ? 'bg-[#254c3b] text-[#f5f0e4]' : index < currentStep ? 'bg-[#e3e9de] text-[#45614a] hover:bg-[#dce5d7]' : 'bg-[#eeede5] text-[#a0a69b]'}`} data-testid={`button-step-${index + 1}`}>
                  <span className="mono-label block text-[9px] font-bold opacity-70">0{index + 1}</span>
                  <span className="mt-0.5 block text-[8px] font-semibold leading-3 sm:text-[10px]">{label}</span>
                </button>
              ))}
            </div>
            <div className="mb-6 h-1 overflow-hidden rounded-full bg-[#e4e3d9]" role="progressbar" aria-valuemin={1} aria-valuemax={8} aria-valuenow={currentStep + 1} aria-label="Avance del configurador">
              <div className="h-full rounded-full bg-[#d87857] transition-all duration-300" style={{ width: `${((currentStep + 1) / 8) * 100}%` }} />
            </div>

            <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
              <section className="rise-in min-h-[390px] rounded-[22px] border border-[#e4e1d5] bg-[#fcfbf6] p-5 shadow-[0_12px_35px_rgba(50,66,49,.035)] sm:p-7" aria-live="polite">
                <div className="mb-6 flex items-start justify-between gap-4">
                  <div>
                    <p className="mono-label mb-2 text-[10px] font-bold uppercase tracking-[.06em] text-[#a27156]">Paso 0{currentStep + 1} <span className="text-[#aab0a5]">/ 08</span></p>
                    <h2 className="serif text-[28px] leading-tight tracking-[-.03em] text-[#284737]">
                      {['¿Dónde querés comprar?', '¿Para cuántos y por cuánto?', '¿Qué momentos querés cubrir?', '¿Cómo comés?', '¿Qué ingredientes evitás?', '¿Qué querés que no falte?', 'Elegí lo que más te gusta', '¿Con qué contás en casa?'][currentStep]}
                    </h2>
                    <p className="mt-1.5 text-sm text-[#7b887e]">
                      {['Elegí el supermercado donde vas a comprar. El menú y la lista se preparan para ese local.', 'Definí cuánto querés gastar. El ajuste al presupuesto dependerá de los precios verificados de esa tienda.', 'Seleccioná los momentos; ajustá el tipo de comida si aplica.', 'Marcá las restricciones que el menú debe respetar.', 'Lo que escribas acá quedará fuera de las recetas sugeridas.', 'Nombrá un alimento y en cuántos días querés verlo. El menú lo busca para esos días.', 'Tus preferencias ayudan a elegir el estilo de las recetas.', 'El equipo y las metas son opcionales.'][currentStep]}
                    </p>
                  </div>
                  <span className="hidden h-11 w-11 shrink-0 place-items-center rounded-[14px] bg-[#f1eee4] text-[#8f9b87] sm:grid"><Utensils size={20} /></span>
                </div>

                {currentStep === 0 && <div className="grid gap-3 sm:grid-cols-2" role="group" aria-label="Elegir el supermercado donde vas a comprar">
                  {stores.map((store, index) => {
                    const active = prefs.store === store;
                    return <button key={store} onClick={() => selectStore(store)} aria-pressed={active} className={`pressable flex min-h-[72px] items-center gap-3 rounded-[16px] border px-4 text-left ${active ? 'border-[#66866a] bg-[#e8eee4] text-[#345840]' : 'border-[#e2e1d7] bg-[#f9f8f2] text-[#66776a] hover:border-[#a5b6a2]'}`} data-testid={`toggle-store-${index}`}>
                      <span className={`grid h-9 w-9 place-items-center rounded-xl ${active ? 'bg-[#d7e3d3]' : 'bg-[#eeede5]'}`}><ShoppingBasket size={17} /></span>
                      <span className="flex-1 text-sm font-semibold">{store}<span className="mt-0.5 block text-[11px] font-normal opacity-70">{store === 'Otra tienda' ? 'Cualquier tienda online' : 'Montevideo'}</span></span>
                      <span className={`grid h-5 w-5 place-items-center rounded-full border ${active ? 'border-[#527557] bg-[#527557] text-white' : 'border-[#c8cec4]'}`}>{active && <Check size={12} />}</span>
                    </button>;
                  })}
                </div>}
                {currentStep === 0 && prefs.store === 'Otra tienda' && <div className="mt-4 grid gap-4 rounded-[16px] border border-[#e4e1d5] bg-[#f8f7f0] p-4 sm:grid-cols-2">
                  <label className="block">
                    <span className="mb-2 block text-sm font-semibold text-[#3f5548]">Nombre del supermercado</span>
                    <input value={prefs.customStoreName} onChange={(event) => update('customStoreName', event.target.value)} placeholder="Ej.: Mercado del barrio" className="h-11 w-full rounded-xl border border-[#dcded1] bg-[#fcfbf6] px-3 text-sm text-[#304c3d] outline-none focus:border-[#65836b]" data-testid="input-custom-store-name" />
                  </label>
                  <label className="block">
                    <span className="mb-2 block text-sm font-semibold text-[#3f5548]">Web oficial del supermercado</span>
                    <input type="url" value={prefs.storeUrl} onChange={(event) => update('storeUrl', event.target.value)} placeholder="https://www.ejemplo.com.uy" className="h-11 w-full rounded-xl border border-[#dcded1] bg-[#fcfbf6] px-3 text-sm text-[#304c3d] outline-none focus:border-[#65836b]" data-testid="input-custom-store-url" />
                  </label>
                  <p className="text-xs leading-5 text-[#7b887e] sm:col-span-2">Ingresá la dirección HTTPS de la tienda. Leemos los precios que publica en su web igual que en las cadenas; si el sitio los muestra solo dentro del navegador o bloquea las consultas, te lo decimos en vez de estimarlos.</p>
                </div>}

                {currentStep === 1 && <div className="grid gap-5 sm:grid-cols-2">
                  <label className="block sm:col-span-2" htmlFor="weekly-budget">
                    <span className="mb-2 block text-sm font-semibold text-[#3f5548]">Presupuesto semanal</span>
                    <span className="flex h-[58px] items-center rounded-xl border border-[#dcded1] bg-[#f8f7f0] px-4 focus-within:border-[#65836b] focus-within:ring-2 focus-within:ring-[#65836b]/15">
                      <span className="mr-3 text-sm font-bold text-[#89958a]">$U</span>
                      <input id="weekly-budget" type="number" min="1" step="100" value={prefs.budget} onChange={(event) => update('budget', event.target.value)} className="w-full bg-transparent text-lg font-semibold text-[#304c3d] outline-none" aria-label="Presupuesto semanal en pesos uruguayos" data-testid="input-weekly-budget" />
                      <span className="ml-2 text-xs text-[#89958a]">UYU</span>
                    </span>
                  </label>
                  <div><span className="mb-2 block text-sm font-semibold text-[#3f5548]">Personas</span><Stepper value={prefs.people} min={1} max={12} onChange={(value) => update('people', value)} label="personas" testId="people" /></div>
                  <div><span className="mb-2 block text-sm font-semibold text-[#3f5548]">Días a planificar</span><Stepper value={prefs.days} min={1} max={7} onChange={setDays} label="días" testId="days" /></div>
                  <div className="rounded-xl border border-[#eee7d6] bg-[#fbf7ea] px-4 py-3 text-xs leading-5 text-[#7f7357] sm:col-span-2"><strong>Importante:</strong> al armar el plan leemos los precios que publica la web de la tienda. Si un producto no aparece, lo indicamos en vez de estimarlo.</div>
                </div>}

                {currentStep === 2 && <div className="space-y-6">
                  <ChipGroup title="Momentos de comida" options={moments} selected={prefs.moments} onToggle={(value) => toggleGroup('moments', value)} testPrefix="moment" />
                  <div className="rounded-[16px] bg-[#f2f0e7] p-4">
                    <p className="mb-3 text-sm font-semibold text-[#3f5548]">Preferencias de preparación y sabor <span className="font-normal text-[#89958a]">(cuando aplique)</span></p>
                    <ChipGroup title="Temperatura y perfil" options={momentQualities} selected={prefs.momentQualities} onToggle={(value) => toggleGroup('momentQualities', value)} testPrefix="moment-quality" />
                  </div>
                </div>}

                {currentStep === 3 && <div className="space-y-4">
                  <ChipGroup title="Elegí una o varias opciones" options={restrictions} selected={prefs.restrictions} onToggle={(value) => toggleGroup('restrictions', value)} testPrefix="restriction" />
                  <p className="rounded-xl bg-[#f2f0e7] px-4 py-3 text-xs leading-5 text-[#738075]">“Sin restricciones” se usa por separado. También podés combinar preferencias dietarias que apliquen a tu casa.</p>
                </div>}

                {currentStep === 4 && <label className="block max-w-[600px]">
                  <span className="mb-2 block text-sm font-semibold text-[#3f5548]">Ingredientes a evitar</span>
                  <textarea value={prefs.dislikes} onChange={(event) => update('dislikes', event.target.value)} placeholder="Por ejemplo: morrón, cilantro, aceitunas" rows={4} className="w-full resize-y rounded-[16px] border border-[#dcded1] bg-[#f8f7f0] px-4 py-3 text-sm text-[#304c3d] placeholder:text-[#a2a99f] outline-none focus:border-[#65836b]" data-testid="input-disliked-ingredients" />
                  <span className="mt-2 block text-xs text-[#89958a]">Separalos con coma. Podés dejarlo vacío.</span>
                </label>}

                {currentStep === 5 && <div className="space-y-5">
                  <div className="max-w-[600px]">
                    <label className="block" htmlFor="wanted-food">
                      <span className="mb-2 block text-sm font-semibold text-[#3f5548]">Alimento que querés en el menú</span>
                      <span className="flex flex-col gap-2 sm:flex-row">
                        <input id="wanted-food" value={foodDraft} onChange={(event) => setFoodDraft(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); addWantedFood(); } }} placeholder="Por ejemplo: pollo" className="h-11 w-full rounded-xl border border-[#dcded1] bg-[#f8f7f0] px-3 text-sm text-[#304c3d] placeholder:text-[#a2a99f] outline-none focus:border-[#65836b]" data-testid="input-wanted-food" />
                        <button onClick={addWantedFood} disabled={foodDraft.trim().length < 2} className="pressable inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-[#254c3b] px-4 text-sm font-bold text-[#f5f0e4] hover:bg-[#315d48] disabled:cursor-not-allowed disabled:opacity-45" data-testid="button-add-wanted-food"><Plus size={15} /> Agregar</button>
                      </span>
                    </label>
                    <span className="mt-2 block text-xs leading-5 text-[#89958a]">Podés nombrar lo que quieras: pollo, lentejas, banana. El menú lo busca dentro de las recetas que respetan tus restricciones.</span>
                  </div>
                  {prefs.mustInclude.length ? <ul className="space-y-2">
                    {prefs.mustInclude.map((food, index) => (
                      <li key={`${food.name}-${index}`} className="flex flex-wrap items-center gap-3 rounded-[16px] border border-[#e2e1d7] bg-[#f9f8f2] px-4 py-3">
                        <span className="min-w-0 flex-1 text-sm font-semibold text-[#3a5142]">{food.name}</span>
                        <span className="text-[11px] font-semibold uppercase tracking-[.08em] text-[#89958a]">Días en el menú</span>
                        <div className="w-[172px]"><Stepper value={food.days} min={1} max={prefs.days} onChange={(value) => setWantedFoodDays(index, value)} label="días" testId={`wanted-${index}`} /></div>
                        <button onClick={() => removeWantedFood(index)} aria-label={`Quitar ${food.name}`} className="grid h-9 w-9 place-items-center rounded-lg text-[#8c9a8d] hover:bg-[#eceade] hover:text-[#9b4f3a]" data-testid={`button-remove-wanted-${index}`}><X size={15} /></button>
                      </li>
                    ))}
                  </ul> : <p className="rounded-xl bg-[#f2f0e7] px-4 py-3 text-xs leading-5 text-[#738075]">Todavía no agregaste ninguno. Si preferís que el menú se arme solo con tus preferencias, continuá sin agregar alimentos.</p>}
                </div>}

                {currentStep === 6 && <div className="grid grid-cols-2 gap-3 sm:grid-cols-3" role="group" aria-label="Preferencias de sabor y estilo">
                  {tastes.map((taste, index) => {
                    const active = prefs.tastes.includes(taste);
                    return <button key={taste} onClick={() => toggleGroup('tastes', taste)} aria-pressed={active} className={`pressable group min-h-[116px] rounded-[17px] border p-4 text-left ${active ? 'border-[#63856a] bg-[#e8eee4]' : 'border-[#e2e1d7] bg-[#f9f8f2] hover:border-[#a5b6a2]'}`} data-testid={`toggle-taste-${taste.toLowerCase().replaceAll(' ', '-')}`}>
                      <span className={`mb-4 block h-7 w-7 rounded-[9px] ${['bg-[#ead9c5]', 'bg-[#f0d8cc]', 'bg-[#dce9d8]', 'bg-[#e8e1c8]', 'bg-[#d8e6e7]'][index]}`} />
                      <span className="flex items-center justify-between text-sm font-semibold text-[#415a48]">{taste}{active && <Check size={15} />}</span>
                    </button>;
                  })}
                </div>}

                {currentStep === 7 && <div className="space-y-6">
                  <ChipGroup title="Equipos que tenés" options={equipment} selected={prefs.equipment} onToggle={(value) => toggleGroup('equipment', value)} testPrefix="equipment" />
                  <div className="grid gap-4 border-t border-[#e8e5db] pt-5 sm:grid-cols-2">
                    <label className="block"><span className="mb-2 block text-sm font-semibold text-[#3f5548]">Meta de calorías <span className="font-normal text-[#89958a]">(opcional)</span></span><span className="flex h-[48px] items-center rounded-xl border border-[#dcded1] bg-[#f8f7f0] px-3"><input type="number" min="0" value={prefs.calories} onChange={(event) => update('calories', event.target.value)} placeholder="Por persona / día" className="w-full bg-transparent text-sm text-[#304c3d] outline-none placeholder:text-[#a2a99f]" data-testid="input-calorie-goal" /><span className="text-xs text-[#89958a]">kcal</span></span></label>
                    <label className="block"><span className="mb-2 block text-sm font-semibold text-[#3f5548]">Meta de proteína <span className="font-normal text-[#89958a]">(opcional)</span></span><span className="flex h-[48px] items-center rounded-xl border border-[#dcded1] bg-[#f8f7f0] px-3"><input type="number" min="0" value={prefs.protein} onChange={(event) => update('protein', event.target.value)} placeholder="Por persona / día" className="w-full bg-transparent text-sm text-[#304c3d] outline-none placeholder:text-[#a2a99f]" data-testid="input-protein-goal" /><span className="text-xs text-[#89958a]">g</span></span></label>
                  </div>
                </div>}

                {planNotice && <p role="alert" className="mt-5 rounded-xl bg-[#fbebe4] px-4 py-3 text-sm text-[#9b4f3a]">{!prefs.store ? 'Elegí el supermercado donde vas a comprar.' : !customStoreValid ? 'Completá el nombre y la web oficial HTTPS del supermercado.' : 'Ingresá un presupuesto semanal válido para continuar.'}</p>}
                <div className="mt-8 flex items-center justify-between border-t border-[#e8e5db] pt-5">
                  <button onClick={() => setCurrentStep((step) => Math.max(0, step - 1))} disabled={currentStep === 0 || isPlanning} className="inline-flex h-11 items-center gap-2 rounded-xl px-4 text-sm font-semibold text-[#66776a] hover:bg-[#f0efe7] disabled:cursor-not-allowed disabled:opacity-35" data-testid="button-step-back"><ArrowLeft size={16} /> Volver</button>
                  {currentStep < 7 ? <button onClick={() => setCurrentStep((step) => Math.min(7, step + 1))} disabled={(currentStep === 0 && (!prefs.store || !customStoreValid)) || (currentStep === 1 && (!prefs.budget || Number(prefs.budget) < 1)) || (currentStep === 2 && prefs.moments.length === 0)} className="pressable inline-flex h-12 items-center gap-2 rounded-xl bg-[#254c3b] px-5 text-sm font-bold text-[#f5f0e4] hover:bg-[#315d48] disabled:cursor-not-allowed disabled:opacity-45" data-testid="button-step-next">Continuar <ArrowRight size={16} /></button>
                    : <button onClick={createPlan} disabled={isPlanning} className="pressable inline-flex h-12 items-center gap-2 rounded-xl bg-[#df8765] px-5 text-sm font-bold text-[#402d25] shadow-[0_8px_22px_rgba(192,112,82,.15)] hover:bg-[#e49472] disabled:cursor-wait disabled:opacity-75" data-testid="button-create-plan">{isPlanning ? 'Armando el plan…' : <>Ver menú y lista <ArrowRight size={16} /></>}</button>}
                </div>
              </section>

              <aside className="space-y-4 lg:sticky lg:top-5">
                <div className="rounded-[20px] bg-[#254c3b] p-5 text-[#f5f0e4]">
                  <div className="flex items-center justify-between"><span className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[.12em] text-[#d4ddcf]"><ShoppingBasket size={15} /> Tu configuración</span><span className="mono-label text-[10px] text-[#c5d0c2]">{currentStep + 1}/8</span></div>
                  <div className="mt-5 space-y-4 text-[12px]">
                    <div><span className="block text-[10px] uppercase tracking-[.1em] text-[#b4c3b2]">Supermercado</span><span className="mt-1 block font-semibold">{selectedStoreLabel(prefs) || 'Elegí dónde vas a comprar'}</span></div>
                    <div className="grid grid-cols-2 gap-3 border-t border-white/15 pt-3"><div><span className="block text-[10px] uppercase tracking-[.1em] text-[#b4c3b2]">Presupuesto</span><span className="mt-1 block font-semibold">{prefs.budget ? `$U ${Number(prefs.budget).toLocaleString('es-UY')}` : 'Sin definir'}</span></div><div><span className="block text-[10px] uppercase tracking-[.1em] text-[#b4c3b2]">Semana</span><span className="mt-1 block font-semibold">{prefs.days} días · {prefs.people} {prefs.people === 1 ? 'persona' : 'personas'}</span></div></div>
                    <div className="border-t border-white/15 pt-3"><span className="block text-[10px] uppercase tracking-[.1em] text-[#b4c3b2]">Momentos</span><span className="mt-1 block font-semibold">{prefs.moments.length ? prefs.moments.join(' · ') : 'Aún sin elegir'}</span></div>
                    <div className="border-t border-white/15 pt-3"><span className="block text-[10px] uppercase tracking-[.1em] text-[#b4c3b2]">Preferencias</span><span className="mt-1 block font-semibold">{prefs.tastes.length ? prefs.tastes.join(' · ') : 'Sin preferencias marcadas'}</span></div>
                    {prefs.mustInclude.length > 0 && <div className="border-t border-white/15 pt-3"><span className="block text-[10px] uppercase tracking-[.1em] text-[#b4c3b2]">No puede faltar</span><span className="mt-1 block font-semibold">{prefs.mustInclude.map((food) => `${food.name} (${food.days} ${food.days === 1 ? 'día' : 'días'})`).join(' · ')}</span></div>}
                  </div>
                </div>
                <div className="rounded-[20px] border border-[#e8cdb9] bg-[#fbf1df] p-5">
                  <div className="mono-label text-[10px] font-bold uppercase tracking-[.05em] text-[#9a654d]">Precios publicados</div>
                  <p className="serif mt-2 text-[20px] leading-tight text-[#314c3d]">El total sale de la web de la tienda.</p>
                  <p className="mt-2 text-xs leading-5 text-[#756b5b]">Leemos el precio publicado de cada producto y enlazamos su página oficial con la fecha de la consulta.</p>
                </div>
                <p className="px-1 text-[10px] leading-4 text-[#879185]">Tus preferencias y avances se guardan solo en este navegador; no se envían a una base de datos.</p>
              </aside>
            </div>
          </section>
        )}
      </div>
      {activeRecipe && <RecipeDialog recipe={activeRecipe} people={prefs.people} onClose={closeRecipe} doneSteps={doneSteps} onToggleStep={toggleStep} />}
    </main>
  );
}

function Stepper({ value, min, max, onChange, label, testId }: { value: number; min: number; max: number; onChange: (value: number) => void; label: string; testId: string }) {
  return (
    <div className="flex h-[50px] items-center justify-between rounded-xl border border-[#dcded1] bg-[#f8f7f0] px-2" aria-label={`${value} ${label}`}>
      <button onClick={() => onChange(Math.max(min, value - 1))} disabled={value <= min} aria-label={`Quitar una ${label}`} className="grid h-9 w-9 place-items-center rounded-lg text-[#58705e] hover:bg-[#e8ece2] disabled:opacity-35" data-testid={`button-decrease-${testId}`}><Minus size={16} /></button>
      <span className="text-sm font-semibold text-[#304c3d]" data-testid={`text-${testId}-count`}>{value} <span className="font-normal text-[#829084]">{label}</span></span>
      <button onClick={() => onChange(Math.min(max, value + 1))} disabled={value >= max} aria-label={`Agregar una ${label}`} className="grid h-9 w-9 place-items-center rounded-lg text-[#58705e] hover:bg-[#e8ece2] disabled:opacity-35" data-testid={`button-increase-${testId}`}><Plus size={16} /></button>
    </div>
  );
}

function ChipGroup({ title, options, selected, onToggle, testPrefix }: { title: string; options: string[]; selected: string[]; onToggle: (value: string) => void; testPrefix: string }) {
  return (
    <div>
      <span className="mb-2.5 block text-sm font-semibold text-[#3f5548]">{title}</span>
      <div className="flex flex-wrap gap-2" role="group" aria-label={title}>
        {options.map((option) => {
          const active = selected.includes(option);
          return <button key={option} onClick={() => onToggle(option)} aria-pressed={active} className={`pressable inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-[12px] font-medium ${active ? 'border-[#76947a] bg-[#e7eee3] text-[#345840]' : 'border-[#dedfd5] bg-[#faf9f4] text-[#6e7c71] hover:border-[#9eaf9d]'}`} data-testid={`toggle-${testPrefix}-${option.toLowerCase().replaceAll(' ', '-')}`}>
            {active && <Check size={13} strokeWidth={2.5} />}{option}
          </button>;
        })}
      </div>
    </div>
  );
}

function priceNotice(lookup: PriceLookup | null, loading: boolean, store: string): { tone: 'wait' | 'good' | 'warn' | 'bad'; text: string } {
  if (loading) return { tone: 'wait', text: `Consultando los precios que ${store} publica en su web…` };
  if (!lookup) return { tone: 'warn', text: 'Todavía no consultamos precios para esta tienda.' };
  if (lookup.status !== 'ok') {
    return { tone: 'bad', text: lookup.message ?? 'No pudimos leer los precios publicados de la tienda.' };
  }
  const quote = lookup.quote;
  if (!quote) return { tone: 'bad', text: 'No pudimos leer los precios publicados de la tienda.' };
  if (quote.complete) {
    return { tone: 'good', text: `Precios publicados leídos de ${store} el ${formatObservedAt(lookup.observedAt)}. El total de caja incluye envases completos.` };
  }
  // When the store answers but matches nothing, the provider's own explanation of
  // the obstacle (a partial index, for instance) is what the person needs to read.
  if (!quote.lines.length && lookup.message) return { tone: 'warn', text: lookup.message };
  const total = quote.lines.length + quote.missingIngredients.length;
  return {
    tone: 'warn',
    text: `Encontramos ${quote.lines.length} de ${total} ingredientes con precio publicado en ${store}. Sin datos completos no calculamos totales.`,
  };
}

function PriceBanner({ lookup, loading, store }: { lookup: PriceLookup | null; loading: boolean; store: string }) {
  const notice = priceNotice(lookup, loading, store);
  const palette = notice.tone === 'good'
    ? 'border-[#cfe0cc] bg-[#eef4ea] text-[#44634a]'
    : notice.tone === 'wait'
      ? 'border-[#d9ddd2] bg-[#f4f3ec] text-[#6b7a6d]'
      : notice.tone === 'warn'
        ? 'border-[#ecd9b7] bg-[#fff8e9] text-[#74674f]'
        : 'border-[#f0cbbd] bg-[#fbebe4] text-[#8c4f3b]';
  return (
    <div role="status" className={`mb-5 flex items-start gap-3 rounded-2xl border px-4 py-3.5 text-[12px] leading-5 ${palette}`}>
      <CircleHelp size={17} className="mt-0.5 shrink-0" />
      <p>{notice.text}</p>
    </div>
  );
}

function PriceAvailability({ lookup, loading, store }: { lookup: PriceLookup | null; loading: boolean; store: string }) {
  const quote = lookup?.quote ?? null;
  const complete = Boolean(quote?.complete);
  const missing = quote?.missingIngredients ?? [];
  return (
    <section className="mb-6 grid gap-3 sm:grid-cols-2" aria-label="Estado de precios">
      <div className="rounded-[17px] border border-[#e2e1d7] bg-[#f8f7f0] p-4">
        <span className="block text-[10px] font-bold uppercase tracking-[.1em] text-[#879185]">Valor de ingredientes consumidos</span>
        <span className="serif mt-2 block text-[23px] text-[#3e5946]">
          {complete && quote?.consumedTotal !== null && quote?.consumedTotal !== undefined ? formatPrice(quote.consumedTotal) : 'No disponible'}
        </span>
        <span className="mt-1 block text-[11px] leading-4 text-[#7b887e]">Lo que se usa en las recetas del menú.</span>
      </div>
      <div className="rounded-[17px] border border-[#e8cdb9] bg-[#fbf1df] p-4">
        <span className="block text-[10px] font-bold uppercase tracking-[.1em] text-[#9a654d]">Total a pagar en caja</span>
        <span className="serif mt-2 block text-[23px] text-[#76503e]">
          {complete && quote?.checkoutTotal !== null && quote?.checkoutTotal !== undefined ? formatPrice(quote.checkoutTotal) : 'No disponible'}
        </span>
        <span className="mt-1 block text-[11px] leading-4 text-[#756b5b]">Incluye envases completos de cada producto encontrado.</span>
      </div>
      <p className="text-[11px] leading-5 text-[#7c877d] sm:col-span-2">
        {loading
          ? `Consultando el catálogo publicado por ${store}.`
          : complete
            ? `Precios publicados en ${store} el ${formatObservedAt(lookup?.observedAt ?? null)}. Cada producto de la lista enlaza a su página oficial.`
            : missing.length
              ? `Sin precio publicado en ${store}: ${missing.slice(0, 8).join(' · ')}${missing.length > 8 ? ` y ${missing.length - 8} más` : ''}. No estimamos esos montos.`
              : 'Ambas cifras requieren precios publicados de la tienda. No estimamos montos ni confirmamos que el presupuesto alcance.'}
      </p>
    </section>
  );
}

function PlanView({
  prefs, weeklyPlan, shoppingItems, checked, progress, checkedOnly, priceLookup, priceLoading,
  onToggleItem, onToggleCheckedOnly, onRecipeClick, onBack, onRegenerate,
}: {
  prefs: Preferences; weeklyPlan: (Recipe | null)[][]; shoppingItems: ShoppingItem[]; checked: string[]; progress: number; checkedOnly: boolean;
  priceLookup: PriceLookup | null; priceLoading: boolean;
  onToggleItem: (id: string) => void; onToggleCheckedOnly: () => void; onRecipeClick: (recipe: Recipe) => void; onBack: () => void; onRegenerate: () => void;
}) {
  const [tab, setTab] = useState<'menu' | 'list'>('menu');
  const dayMoments = prefs.moments.length ? prefs.moments : ['Almuerzo'];
  const mealsPerDay = dayMoments.length;
  const visibleItems = checkedOnly ? shoppingItems.filter((item) => checked.includes(item.id)) : shoppingItems;
  const missingMeals = weeklyPlan.flat().filter((recipe) => recipe === null).length;
  const dailyEstimates = weeklyPlan.map(estimateDailyNutrition);
  const averageNutrition = dailyEstimates.reduce((sum, day) => ({
    calories: sum.calories + day.calories,
    protein: sum.protein + day.protein,
  }), { calories: 0, protein: 0 });
  const daysWithMeals = dailyEstimates.filter((day) => day.calories > 0).length || 1;
  const caloriesPerPerson = Math.round(averageNutrition.calories / daysWithMeals);
  const proteinPerPerson = Math.round(averageNutrition.protein / daysWithMeals);
  const wantedFoods = requestedFoodCoverage(weeklyPlan, prefs.mustInclude ?? []);

  return (
    <section className="mx-auto max-w-[1020px] pt-8 md:pt-12">
      <button onClick={onBack} className="mb-6 inline-flex items-center gap-2 text-sm font-semibold text-[#617469] hover:text-[#254c3b]" data-testid="button-return-preferences"><ArrowLeft size={16} /> Volver a tus preferencias</button>
      <div className="mb-8 flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
        <div className="rise-in">
          <div className="mb-3 flex items-center gap-2 text-[11px] font-bold uppercase tracking-[.13em] text-[#819084]"><span className="grid h-6 w-6 place-items-center rounded-full bg-[#e8eee2] text-[#416148]"><Check size={13} /></span> Tu plan está listo</div>
          <h1 className="serif text-[42px] leading-[1.04] tracking-[-.04em] text-[#244436] sm:text-[51px]">Una semana con <em className="font-medium text-[#d57759]">menos vueltas.</em></h1>
          <p className="mt-3 text-sm text-[#6c7c70]">{prefs.days} días · {prefs.people} {prefs.people === 1 ? 'persona' : 'personas'} · {dayMoments.join(' y ').toLowerCase()} · Supermercado: {selectedStoreLabel(prefs) || 'sin seleccionar'} · Presupuesto indicado $U {Number(prefs.budget).toLocaleString('es-UY')}</p>
        </div>
        <button onClick={onRegenerate} className="pressable inline-flex h-11 items-center justify-center gap-2 self-start rounded-xl border border-[#d9ddd2] bg-[#fbfaf5] px-4 text-sm font-semibold text-[#506657] hover:bg-[#eff1e9] sm:self-auto" data-testid="button-regenerate-plan"><RotateCcw size={15} /> Probar otro plan</button>
      </div>
      <PriceBanner lookup={priceLookup} loading={priceLoading} store={selectedStoreLabel(prefs) || 'la tienda'} />
      <PriceAvailability lookup={priceLookup} loading={priceLoading} store={selectedStoreLabel(prefs) || 'la tienda'} />
      {wantedFoods.length > 0 && (
        <section className="mb-5 rounded-[17px] border border-[#e2e1d7] bg-[#f8f7f0] p-4" aria-label="Alimentos que pediste">
          <span className="block text-[10px] font-bold uppercase tracking-[.1em] text-[#879185]">Lo que pediste que esté</span>
          <ul className="mt-2 flex flex-wrap gap-2">
            {wantedFoods.map((food) => (
              <li key={food.name} className={`rounded-full px-3 py-1.5 text-xs font-semibold ${food.covered >= food.requested ? 'bg-[#e7eee3] text-[#345840]' : 'bg-[#fbebe4] text-[#9b4f3a]'}`} data-testid={`coverage-${food.name.toLowerCase().replaceAll(' ', '-')}`}>
                {food.name} · {food.covered} de {food.requested} {food.requested === 1 ? 'día' : 'días'}
              </li>
            ))}
          </ul>
          {wantedFoods.some((food) => food.covered < food.requested) && <p className="mt-2 text-[11px] leading-4 text-[#9b4f3a]">No encontramos recetas compatibles para todos los días pedidos. Revisá las restricciones, los momentos de comida o el equipo disponible.</p>}
        </section>
      )}
      <div className="mb-5 flex items-center gap-1 border-b border-[#dcded2]">
        <button onClick={() => setTab('menu')} aria-pressed={tab === 'menu'} className={`relative flex items-center gap-2 px-4 py-3 text-sm font-semibold ${tab === 'menu' ? 'text-[#2e593f]' : 'text-[#89958a]'}`} data-testid="tab-week-menu"><Utensils size={16} /> Menú de la semana {tab === 'menu' && <span className="absolute inset-x-3 bottom-0 h-[2px] rounded-full bg-[#d77e5e]" />}</button>
        <button onClick={() => setTab('list')} aria-pressed={tab === 'list'} className={`relative flex items-center gap-2 px-4 py-3 text-sm font-semibold ${tab === 'list' ? 'text-[#2e593f]' : 'text-[#89958a]'}`} data-testid="tab-shopping-list"><ListChecks size={16} /> Lista de compras <span className="rounded-full bg-[#ebece3] px-2 py-0.5 text-[10px]">{shoppingItems.length - checked.length}</span>{tab === 'list' && <span className="absolute inset-x-3 bottom-0 h-[2px] rounded-full bg-[#d77e5e]" />}</button>
      </div>
      {tab === 'menu' ? (
        <div className="grid items-start gap-5 lg:grid-cols-[1fr_310px]">
          <div className="space-y-3">
            {week.slice(0, prefs.days).map((day, index) => (
              <article key={day} className="overflow-hidden rounded-[19px] border border-[#e5e1d5] bg-[#fcfbf6]">
                <div className="flex items-center justify-between border-b border-[#ece9df] px-4 py-3.5 sm:px-5">
                  <h2 className="serif text-[21px] text-[#2c4c3a]">{day}</h2>
          <span className="text-[11px] font-medium uppercase tracking-[.09em] text-[#8b968c]">{mealsPerDay} {mealsPerDay === 1 ? 'momento' : 'momentos'}</span>
                </div>
                <div className={`grid ${mealsPerDay > 1 ? 'sm:grid-cols-2' : ''}`}>
                  {Array.from({ length: mealsPerDay }, (_, mealIndex) => {
                    const recipe = weeklyPlan[index]?.[mealIndex] ?? null;
                    return recipe
                      ? <RecipeTile key={`${day}-${mealIndex}`} recipe={recipe} mealLabel={dayMoments[mealIndex]} onClick={() => onRecipeClick(recipe)} />
                      : <div key={`${day}-${mealIndex}`} className="m-3 rounded-xl border border-dashed border-[#d8d8cb] bg-[#f7f6ef] px-4 py-4 text-sm text-[#6c7c70]">
                          <span className="block text-[10px] font-bold uppercase tracking-[.1em] text-[#9a8e76]">{dayMoments[mealIndex]}</span>
                          <span className="mt-1 block font-semibold text-[#405746]">No encontramos una receta compatible</span>
                          <span className="mt-1 block text-xs">Probá quitar una restricción o un ingrediente de la lista a evitar.</span>
                        </div>;
                  })}
                </div>
              </article>
            ))}
          </div>
          <aside className="space-y-4 lg:sticky lg:top-5">
            <ShoppingSummary total={shoppingItems.length} checked={checked.length} progress={progress} onOpen={() => setTab('list')} />
            <div className="rounded-[20px] border border-[#e4dfd2] bg-[#f1ede1] p-5">
              <div className="flex items-center gap-2 text-[#49624e]"><Heart size={16} /><span className="text-[11px] font-bold uppercase tracking-[.12em]">Pensado para vos</span></div>
              <p className="serif mt-3 text-[21px] leading-tight text-[#344d3b]">{prefs.tastes.length ? prefs.tastes.join(' · ') : 'Comida de todos los días'}</p>
              <p className="mt-2 text-xs leading-5 text-[#738074]">Podés cambiar tus preferencias en cualquier momento y volver a armar la semana.</p>
              {prefs.dislikes && <div className="mt-4 border-t border-[#dcd7c8] pt-3 text-xs text-[#718074]"><span className="font-semibold text-[#506657]">A evitar:</span> {prefs.dislikes}</div>}
            </div>
            <div className="rounded-[20px] border border-[#e4dfd2] bg-[#fcfbf6] p-5">
              <div className="flex items-center gap-2 text-[#49624e]"><Heart size={16} /><span className="text-[11px] font-bold uppercase tracking-[.12em]">Nutrición aproximada</span></div>
              <p className="serif mt-3 text-[24px] leading-tight text-[#344d3b]">{caloriesPerPerson.toLocaleString('es-UY')} kcal <span className="font-sans text-sm">/ persona</span></p>
              <p className="mt-1 text-xs text-[#738074]">{proteinPerPerson} g de proteína aproximados en los momentos elegidos.</p>
              {(prefs.calories || prefs.protein) && <p className="mt-3 border-t border-[#ece9df] pt-3 text-xs leading-5 text-[#738074]">
                Tus metas: {prefs.calories ? `${Number(prefs.calories).toLocaleString('es-UY')} kcal` : 'sin meta de calorías'} · {prefs.protein ? `${prefs.protein} g de proteína` : 'sin meta de proteína'} por persona/día.
              </p>}
              <p className="mt-2 text-[10px] leading-4 text-[#929c91]">Estimaciones del catálogo, no son una indicación médica.{missingMeals > 0 ? ` ${missingMeals} momento(s) quedaron sin receta compatible.` : ''}</p>
            </div>
            <div className="rounded-[20px] border border-[#e4dfd2] bg-[#fcfbf6] p-5">
              <div className="flex items-center gap-2 text-[#49624e]"><ChefHat size={16} /><span className="text-[11px] font-bold uppercase tracking-[.12em]">Un consejo de cocina</span></div>
              <p className="mt-3 text-[13px] leading-5 text-[#6d7c70]">Cociná un poco más de arroz o legumbres cuando prendas la olla: una base lista puede salvarte el almuerzo de mañana.</p>
            </div>
          </aside>
        </div>
      ) : (
        <ShoppingList items={visibleItems} checked={checked} progress={progress} total={shoppingItems.length} checkedOnly={checkedOnly} lookup={priceLookup} priceLoading={priceLoading} onToggle={onToggleItem} onToggleCheckedOnly={onToggleCheckedOnly} />
      )}
      <div className="mt-8 flex justify-center">
        <button onClick={onBack} className="inline-flex items-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold text-[#617469] hover:bg-[#e9e9df]" data-testid="button-edit-preferences"><ArrowLeft size={15} /> Ajustar preferencias</button>
      </div>
    </section>
  );
}

function RecipeTile({ recipe, mealLabel, onClick }: { recipe: Recipe; mealLabel: string; onClick: () => void }) {
  return (
    <button onClick={onClick} className="group flex w-full items-center gap-3.5 px-4 py-4 text-left transition-colors hover:bg-[#f7f6ef] sm:px-5" data-testid={`button-open-recipe-${recipe.name.toLowerCase().replaceAll(' ', '-')}`}>
      <span className={`relative grid h-[58px] w-[58px] shrink-0 place-items-center overflow-hidden rounded-[16px] ${recipe.accent === 'tomato' ? 'bg-[#f3ddd1] text-[#ba7255]' : recipe.accent === 'mint' ? 'bg-[#e0e9dc] text-[#638166]' : 'bg-[#f0e5c9] text-[#a7813c]'}`}>
        <CookingPot size={22} strokeWidth={1.6} />
        <span className="absolute bottom-1 right-1 h-2 w-2 rounded-full bg-current opacity-40" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="mb-1 block text-[9px] font-bold uppercase tracking-[.12em] text-[#9b8e74]">{mealLabel} · {recipe.category}</span>
        <span className="block truncate text-[14px] font-semibold text-[#3a5142]">{recipe.name}</span>
        <span className="mt-1.5 flex items-center gap-3 text-[11px] text-[#89948a]"><span className="inline-flex items-center gap-1"><Clock3 size={12} />{recipe.minutes} min</span><span>{recipe.protein} g proteína</span></span>
      </span>
      <ChevronRight size={17} className="shrink-0 text-[#a1aa9f] transition-transform group-hover:translate-x-0.5" />
    </button>
  );
}

function PriceLine({ item, lookup, loading }: { item: ShoppingItem; lookup: PriceLookup | null; loading: boolean }) {
  if (loading) return <p className="pl-9 pb-2 text-[11px] leading-4 text-[#98a096]">Buscando precio publicado…</p>;
  if (!lookup || lookup.status !== 'ok') return null;
  const line = lookup.linesByIngredient[item.id];
  if (!line) return <p className="pl-9 pb-2 text-[11px] leading-4 text-[#a4805f]">Sin precio publicado en {lookup.store}</p>;
  return (
    <p className="pl-9 pb-2 text-[11px] leading-4 text-[#7b887e]">
      <a href={line.productUrl} target="_blank" rel="noreferrer" className="font-semibold text-[#3f6b4d] underline decoration-[#c3d2c2] underline-offset-2 hover:text-[#254c3b]" data-testid={`link-product-${item.id.replaceAll(' ', '-')}`}>{line.productName}</a>
      {' · '}{formatPrice(line.unitPrice)} ({formatPackage(line.packageQuantity, line.unit)})
      {' · '}{line.packages} {line.packages === 1 ? 'envase' : 'envases'} = {formatPrice(line.checkoutCost)}
      {' · '}{lookup.store}, {formatObservedAt(line.observedAt)}
    </p>
  );
}

function ShoppingSummary({ total, checked, progress, onOpen }: { total: number; checked: number; progress: number; onOpen: () => void }) {
  return <button onClick={onOpen} className="w-full rounded-[20px] bg-[#254c3b] p-5 text-left text-[#f5f0e4] transition hover:bg-[#2d5944]" data-testid="button-open-list-summary">
    <div className="flex items-center justify-between"><span className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[.12em] text-[#d4ddcf]"><ShoppingBasket size={15} /> Tu lista</span><ArrowRight size={16} /></div>
    <div className="mt-5 flex items-end justify-between"><span className="serif text-[35px] leading-none">{total}</span><span className="pb-1 text-[12px] text-[#cad5c7]">ingredientes para revisar</span></div>
    <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-[#ffffff]/20"><span className="block h-full rounded-full bg-[#e2b577] transition-all duration-500" style={{ width: `${progress}%` }} /></div>
    <div className="mt-2 flex justify-between text-[10px] text-[#c5d0c2]"><span>{checked} marcados</span><span>{progress}%</span></div>
  </button>;
}

function ShoppingList({ items, checked, progress, total, checkedOnly, lookup, priceLoading, onToggle, onToggleCheckedOnly }: { items: ShoppingItem[]; checked: string[]; progress: number; total: number; checkedOnly: boolean; lookup: PriceLookup | null; priceLoading: boolean; onToggle: (id: string) => void; onToggleCheckedOnly: () => void }) {
  const sections = ['Verdulería', 'Almacén', 'Frescos y otros'].map((name) => ({
    name,
    items: items.filter((item) => item.category === name),
  }));
  return (
    <div className="grid items-start gap-5 lg:grid-cols-[1fr_310px]">
      <section className="rounded-[21px] border border-[#e5e1d5] bg-[#fcfbf6] p-5 sm:p-7">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
          <div>
            <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[.12em] text-[#819084]"><ShoppingBasket size={15} /> Lista de compras</div>
            <h2 className="serif mt-2 text-[30px] tracking-[-.03em] text-[#284737]">Lo que vas a necesitar</h2>
            <p className="mt-1 text-sm text-[#7a887e]">Una lista práctica, organizada para recorrer el súper.</p>
          </div>
          <button onClick={onToggleCheckedOnly} aria-pressed={checkedOnly} className={`inline-flex h-9 items-center gap-2 self-start rounded-full border px-3 text-xs font-semibold ${checkedOnly ? 'border-[#63836a] bg-[#e7eee3] text-[#345840]' : 'border-[#dedfd5] text-[#738075] hover:bg-[#f3f3eb]'}`} data-testid="toggle-show-checked">
            <CheckCircle2 size={14} /> {checkedOnly ? 'Viendo marcados' : 'Ver marcados'}
          </button>
        </div>
        <div className="mt-6 rounded-[16px] bg-[#f0eee5] p-4">
          <div className="mb-2 flex items-center justify-between text-xs font-semibold text-[#59705e]"><span>{checked.length} de {total} ingredientes listos</span><span>{progress}%</span></div>
          <div className="h-2 overflow-hidden rounded-full bg-[#d9ddcf]"><span className="block h-full rounded-full bg-[#718f6e] transition-all duration-500" style={{ width: `${progress}%` }} /></div>
        </div>
        <div className="mt-5 space-y-6">
          {sections.map((section) => {
            const group = section.items;
            if (!group.length) return null;
            return <div key={section.name}>
              <h3 className="mb-2 border-b border-[#ece9df] pb-2 text-[11px] font-bold uppercase tracking-[.12em] text-[#9a8e76]">{section.name}</h3>
              <ul className="space-y-1">
                {group.map((item) => {
                  const isChecked = checked.includes(item.id);
                  return <li key={item.id}>
                    <label className={`check-row flex cursor-pointer items-center gap-3 rounded-xl px-2.5 py-2.5 hover:bg-[#f5f4ec] ${isChecked ? 'opacity-55' : ''}`}>
                      <input type="checkbox" checked={isChecked} onChange={() => onToggle(item.id)} className="peer sr-only" data-testid={`checkbox-shopping-${item.id.replaceAll(' ', '-')}`} />
                      <span aria-hidden="true" className={`grid h-[19px] w-[19px] shrink-0 place-items-center rounded-[6px] border ${isChecked ? 'border-[#527557] bg-[#527557] text-white' : 'border-[#bbc3b7] bg-[#fbfaf5]'}`}>{isChecked && <Check size={13} strokeWidth={2.8} />}</span>
                      <span className={`text-sm capitalize ${isChecked ? 'text-[#88958a] line-through' : 'text-[#526657]'}`}>{item.label}</span>
                    </label>
                    <PriceLine item={item} lookup={lookup} loading={priceLoading} />
                  </li>;
                })}
              </ul>
            </div>;
          })}
          {!items.length && <div className="rounded-xl bg-[#f2f0e7] p-5 text-sm text-[#6c7c70]">Todavía no marcaste ingredientes. Volvé a mostrar toda la lista para elegir.</div>}
        </div>
      </section>
      <aside className="space-y-4 lg:sticky lg:top-5">
        <div className="rounded-[20px] bg-[#254c3b] p-5 text-[#f5f0e4]">
          <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[.12em] text-[#d4ddcf]"><ListChecks size={15} /> Avance de compra</div>
          <p className="serif mt-4 text-[31px] leading-tight">{progress === 100 ? '¡Lista completa!' : `${progress}% listo`}</p>
          <p className="mt-2 text-xs leading-5 text-[#c5d0c2]">{progress === 100 ? 'Ya tenés todo marcado. ¡A cocinar!' : 'Marcá cada ingrediente a medida que lo sumás al carrito.'}</p>
          {progress > 0 && <button onClick={() => { checked.forEach(onToggle); }} className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-[#e2b577] hover:text-[#f2c98f]" data-testid="button-clear-checked"><RotateCcw size={13} /> Desmarcar todo</button>}
        </div>
        <div className="rounded-[20px] border border-[#ecd9b7] bg-[#fff8e9] p-5 text-[#74674f]">
          <div className="flex items-center gap-2 text-[#9e7845]"><CircleHelp size={16} /><span className="text-[11px] font-bold uppercase tracking-[.11em]">Sobre esta lista</span></div>
          <p className="mt-3 text-xs leading-5">Las cantidades son orientativas para las recetas. Los precios salen de la web oficial de la tienda elegida y pueden cambiar.</p>
        </div>
      </aside>
    </div>
  );
}

function RecipeDialog({ recipe, people, onClose, doneSteps, onToggleStep }: { recipe: Recipe; people: number; onClose: () => void; doneSteps: number[]; onToggleStep: (index: number) => void }) {
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-[#1b3028]/45 p-0 backdrop-blur-[3px] sm:items-center sm:p-5" role="presentation" onKeyDown={(event) => { if (event.key === 'Escape') onClose(); }} onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section role="dialog" aria-modal="true" aria-labelledby="recipe-dialog-title" className="rise-in max-h-[92dvh] w-full max-w-[620px] overflow-y-auto rounded-t-[26px] bg-[#fcfbf6] shadow-[0_22px_75px_rgba(18,39,28,.24)] sm:rounded-[26px]">
        <div className="sticky top-0 z-10 flex items-start justify-between border-b border-[#e9e5da] bg-[#fcfbf6]/95 px-5 py-4 backdrop-blur sm:px-7">
          <div className="pr-4">
            <div className="mb-1 text-[10px] font-bold uppercase tracking-[.14em] text-[#998b71]">{recipe.category} · {recipe.minutes} min</div>
            <h2 id="recipe-dialog-title" className="serif text-[27px] leading-tight tracking-[-.03em] text-[#284737]">{recipe.name}</h2>
          </div>
          <button onClick={onClose} aria-label="Cerrar receta" className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#eeeee5] text-[#607367] hover:bg-[#e3e7dc]" data-testid="button-close-recipe"><X size={18} /></button>
        </div>
        <div className="px-5 pb-7 pt-5 sm:px-7">
          <div className="mb-5 flex flex-wrap gap-2">
            <span className="rounded-full bg-[#e7eee3] px-3 py-1.5 text-xs font-medium text-[#4d6b52]">{recipe.calories} kcal aprox. / porción</span>
            <span className="rounded-full bg-[#f5e8dd] px-3 py-1.5 text-xs font-medium text-[#a7654d]">{recipe.protein} g proteína aprox. / porción</span>
          </div>
          <p className="mb-6 rounded-xl bg-[#f1eee4] px-4 py-3 text-[13px] leading-5 text-[#68786b]">{recipe.note}</p>
          <div className="grid gap-7 sm:grid-cols-[.8fr_1.2fr]">
            <div>
              <h3 className="mb-3 flex items-center gap-2 text-[11px] font-bold uppercase tracking-[.12em] text-[#89947f]"><ShoppingBasket size={14} /> Ingredientes</h3>
              <ul className="space-y-2.5">
                {recipe.ingredients.map((ingredient) => <li key={ingredient} className="flex gap-2 text-[13px] text-[#4c6151]"><span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#d78662]" />{formatIngredientForPeople(ingredient, people)}</li>)}
              </ul>
            </div>
            <div>
              <h3 className="mb-3 flex items-center gap-2 text-[11px] font-bold uppercase tracking-[.12em] text-[#89947f]"><ChefHat size={14} /> Cómo se hace</h3>
              <ol className="space-y-2">
                {recipe.steps.map((step, index) => {
                  const done = doneSteps.includes(index);
                  return <li key={step}>
                    <button onClick={() => onToggleStep(index)} aria-pressed={done} className={`flex w-full items-start gap-2.5 rounded-lg py-1 text-left ${done ? 'text-[#8c9a8d]' : 'text-[#4c6151]'}`} data-testid={`toggle-recipe-step-${index + 1}`}>
                      <span className={`mt-0.5 grid h-[20px] w-[20px] shrink-0 place-items-center rounded-full text-[10px] font-bold ${done ? 'bg-[#66836a] text-white' : 'bg-[#edf0e7] text-[#708276]'}`}>{done ? <Check size={12} /> : index + 1}</span>
                      <span className={`text-[12px] leading-[1.55] ${done ? 'line-through' : ''}`}>{step}</span>
                    </button>
                  </li>;
                })}
              </ol>
              {doneSteps.length === recipe.steps.length && <p role="status" className="mt-3 rounded-lg bg-[#e8efe4] px-3 py-2 text-xs font-medium text-[#416148]">¡Listo! Ya tenés esta receta encaminada.</p>}
            </div>
          </div>
          <div className="mt-6 border-t border-[#ece8dc] pt-4 text-[11px] text-[#929c91]">Cantidades ajustadas para {people} {people === 1 ? 'persona' : 'personas'}. Los aportes nutricionales son aproximados por porción. Si tenés alergias o celiaquía, confirmá siempre los ingredientes y las etiquetas.</div>
        </div>
      </section>
    </div>
  );
}

export default App;
