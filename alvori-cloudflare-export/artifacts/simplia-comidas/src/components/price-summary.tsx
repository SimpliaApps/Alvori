import { CircleHelp, Info } from 'lucide-react';
import type { ShoppingItem } from '@/lib/meal-planning';
import { formatObservedAt, formatPackage, formatPrice, type PriceLookup } from '@/lib/store-prices';
import { referenceListLabel, type ProjectedCost } from '@/lib/projected-prices';

const projectedCard = 'rounded-[17px] border border-dashed border-[#e0be7d] bg-[#fdf6e6] p-4';
const projectedLabel = 'text-[#a1793a]';
const projectedValue = 'text-[#8a5f1c]';

function ProjectedBadge() {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-[#dcb96f] bg-[#fbecc8] px-2 py-0.5 text-[9px] font-bold uppercase tracking-[.08em] text-[#8a5f1c]" data-testid="badge-projected-total">
      <Info size={11} strokeWidth={2.4} /> Precio proyectado
    </span>
  );
}

function priceNotice(
  lookup: PriceLookup | null, loading: boolean, store: string, projectedCount: number,
): { tone: 'wait' | 'good' | 'warn' | 'bad'; text: string } {
  if (loading) return { tone: 'wait', text: `Consultando los precios que ${store} publica en su web…` };
  const quote = lookup?.quote ?? null;
  if (!lookup) {
    return { tone: 'warn', text: `Todavía no consultamos los precios de ${store}. Las cifras en ámbar son proyectadas.` };
  }
  if (lookup.status !== 'ok') {
    return {
      tone: 'bad',
      text: `${lookup.message ?? 'No pudimos leer los precios publicados de la tienda.'} Por eso mostramos un total proyectado con ${referenceListLabel}, no el precio de la tienda.`,
    };
  }
  if (!quote) {
    return { tone: 'bad', text: `No pudimos leer los precios publicados de ${store}. Mostramos un total proyectado.` };
  }
  if (quote.complete) {
    return { tone: 'good', text: `Precios publicados leídos de ${store} el ${formatObservedAt(lookup.observedAt)}. El total de caja incluye envases completos.` };
  }
  // When the store answers but matches nothing, the provider's own explanation of
  // the obstacle (a partial index, for instance) is what the person needs to read.
  if (!quote.lines.length && lookup.message) {
    return { tone: 'warn', text: `${lookup.message} Completamos la lista con precios proyectados.` };
  }
  return {
    tone: 'warn',
    text: `Encontramos ${quote.lines.length} de ${quote.lines.length + quote.missingIngredients.length} ingredientes con precio publicado en ${store}. Los ${projectedCount} que faltan van con precio proyectado, no con el precio de la tienda.`,
  };
}

export function PriceBanner({ lookup, loading, store, projection }: { lookup: PriceLookup | null; loading: boolean; store: string; projection: ProjectedCost }) {
  const notice = priceNotice(lookup, loading, store, projection.projectedIngredients.length);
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

export function PriceAvailability({ lookup, loading, store, projection }: { lookup: PriceLookup | null; loading: boolean; store: string; projection: ProjectedCost }) {
  const quote = lookup?.quote ?? null;
  const complete = Boolean(quote?.complete);
  const projected = !complete;
  const projectedNames = projection.projectedIngredients;
  const waiting = loading && projected;

  return (
    <section className="mb-6 grid gap-3 sm:grid-cols-2" aria-label="Estado de precios">
      <div className={projected ? projectedCard : 'rounded-[17px] border border-[#e2e1d7] bg-[#f8f7f0] p-4'}>
        <span className={`block text-[10px] font-bold uppercase tracking-[.1em] ${projected ? projectedLabel : 'text-[#879185]'}`}>Valor de ingredientes consumidos</span>
        {projected && !waiting && <span className="mt-2 block"><ProjectedBadge /></span>}
        <span className={`serif mt-2 block text-[23px] ${projected ? projectedValue : 'text-[#3e5946]'}`}>
          {waiting
            ? 'Consultando…'
            : complete
              ? formatPrice(quote?.consumedTotal ?? 0)
              : formatPrice(projection.consumedTotal)}
        </span>
        <span className={`mt-1 block text-[11px] leading-4 ${projected ? 'text-[#8f7647]' : 'text-[#7b887e]'}`}>
          {projected ? 'Proyección con precios de referencia, no es el precio de la tienda.' : 'Lo que se usa en las recetas del menú.'}
        </span>
      </div>
      <div className={projected ? projectedCard : 'rounded-[17px] border border-[#e8cdb9] bg-[#fbf1df] p-4'}>
        <span className={`block text-[10px] font-bold uppercase tracking-[.1em] ${projected ? projectedLabel : 'text-[#9a654d]'}`}>Total a pagar en caja</span>
        {projected && !waiting && <span className="mt-2 block"><ProjectedBadge /></span>}
        <span className={`serif mt-2 block text-[23px] ${projected ? projectedValue : 'text-[#76503e]'}`}>
          {waiting
            ? 'Consultando…'
            : complete
              ? formatPrice(quote?.checkoutTotal ?? 0)
              : formatPrice(projection.checkoutTotal)}
        </span>
        <span className={`mt-1 block text-[11px] leading-4 ${projected ? 'text-[#8f7647]' : 'text-[#756b5b]'}`}>
          {projected ? 'Envases completos proyectados, no el precio publicado por la tienda.' : 'Incluye envases completos de cada producto encontrado.'}
        </span>
      </div>
      <p className="text-[11px] leading-5 text-[#7c877d] sm:col-span-2">
        {loading
          ? `Consultando el catálogo publicado por ${store}.`
          : complete
            ? `Precios publicados en ${store} el ${formatObservedAt(lookup?.observedAt ?? null)}. Cada producto de la lista enlaza a su página oficial.`
            : `${store} no nos dio el precio de ${projectedNames.length} ${projectedNames.length === 1 ? 'ingrediente' : 'ingredientes'} justo ahora, así que completamos con ${referenceListLabel}. No son precios de ${store}.`}
      </p>
      {projected && !waiting && projectedNames.length > 0 && (
        <p className="text-[11px] leading-5 text-[#8a5f1c] sm:col-span-2">
          <span className="font-semibold">Proyectados:</span> {projectedNames.slice(0, 8).join(' · ')}{projectedNames.length > 8 ? ` y ${projectedNames.length - 8} más` : ''}
        </p>
      )}
    </section>
  );
}

export function PriceLine({ item, lookup, loading, projection }: { item: ShoppingItem; lookup: PriceLookup | null; loading: boolean; projection: ProjectedCost }) {
  if (loading) return <p className="pl-9 pb-2 text-[11px] leading-4 text-[#98a096]">Buscando precio publicado…</p>;
  const line = projection.lines[item.id];
  if (!line) return null;
  if (!line.published) {
    return (
      <p className="pl-9 pb-2 text-[11px] leading-4 text-[#8a5f1c]" data-testid={`price-projected-${item.id.replaceAll(' ', '-')}`}>
        <span className="mr-1 rounded-full border border-[#dcb96f] bg-[#fbecc8] px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-[.06em]">Proyectado</span>
        {line.productName} · {formatPrice(line.unitPrice)} ({formatPackage(line.packageQuantity, line.unit)})
        {' · '}{line.packages} {line.packages === 1 ? 'envase' : 'envases'} = {formatPrice(line.checkoutCost)}
        {' · '}la tienda no dio precio ahora, es una proyección
      </p>
    );
  }
  return (
    <p className="pl-9 pb-2 text-[11px] leading-4 text-[#7b887e]">
      <a href={line.productUrl} target="_blank" rel="noreferrer" className="font-semibold text-[#3f6b4d] underline decoration-[#c3d2c2] underline-offset-2 hover:text-[#254c3b]" data-testid={`link-product-${item.id.replaceAll(' ', '-')}`}>{line.productName}</a>
      {' · '}{formatPrice(line.unitPrice)} ({formatPackage(line.packageQuantity, line.unit)})
      {' · '}{line.packages} {line.packages === 1 ? 'envase' : 'envases'} = {formatPrice(line.checkoutCost)}
      {' · '}{lookup?.store ?? ''}{line.observedAt ? `, ${formatObservedAt(line.observedAt)}` : ''}
    </p>
  );
}
