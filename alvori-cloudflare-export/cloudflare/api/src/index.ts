import {
  searchStorePrices,
  storeSources,
  type PriceItemRequest,
} from "../../../artifacts/api-server/src/lib/price-provider";

/**
 * Production counterpart of the Express API in `artifacts/api-server`.
 *
 * Both import the same price provider, so a price shown by the Worker comes
 * from the same store catalogue read as the one shown in development. The
 * Worker only exposes public, credential-free endpoints; CORS is open because
 * the price API returns published catalogue data and no user session.
 */

const corsHeaders = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET,POST,OPTIONS",
  "access-control-allow-headers": "content-type",
};

const jsonHeaders = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store",
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...jsonHeaders, ...corsHeaders },
  });
}

function readItems(value: unknown): PriceItemRequest[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is { key: unknown; name: unknown } => Boolean(item) && typeof item === "object")
    .map((item) => ({ key: String(item.key ?? "").trim(), name: String(item.name ?? "").trim() }))
    .filter((item) => item.key && item.name)
    .slice(0, 80);
}

export default {
  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders });
    }

    if (request.method === "GET" && url.pathname === "/api/healthz") {
      return json({ status: "ok" });
    }

    if (request.method === "GET" && url.pathname === "/api/prices/stores") {
      return json({
        stores: Object.values(storeSources).map((source) => ({
          store: source.label,
          officialHost: source.officialHost,
          available: source.kind !== "blocked",
        })),
      });
    }

    if (request.method === "POST" && url.pathname === "/api/prices") {
      let body: unknown;
      try {
        body = await request.json();
      } catch {
        return json({ error: "Cuerpo JSON inválido." }, 400);
      }
      const payload = body as { store?: unknown; storeUrl?: unknown; items?: unknown };
      const store = typeof payload.store === "string" ? payload.store.trim() : "";
      const storeUrl = typeof payload.storeUrl === "string" ? payload.storeUrl.trim() : "";
      const items = readItems(payload.items);
      if (!store || items.length === 0) {
        return json({ error: "Se requiere la tienda y al menos un producto de la lista." }, 400);
      }
      try {
        return json(await searchStorePrices(store, items, storeUrl || undefined));
      } catch {
        return json({
          store,
          status: "error",
          message: "No pudimos leer el catálogo de la tienda en este momento.",
          observedAt: new Date().toISOString(),
          products: [],
          notFound: items.map((item) => item.key),
        }, 502);
      }
    }

    return json({ error: "Not found" }, 404);
  },
};
