import { Router, type IRouter } from "express";
import { searchStorePrices, storeSources, type PriceItemRequest } from "../lib/price-provider";

const router: IRouter = Router();

function readItems(value: unknown): PriceItemRequest[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is { key: unknown; name: unknown } => Boolean(item) && typeof item === "object")
    .map((item) => ({ key: String(item.key ?? "").trim(), name: String(item.name ?? "").trim() }))
    .filter((item) => item.key && item.name)
    .slice(0, 80);
}

router.get("/prices/stores", (_req, res) => {
  res.json({
    stores: Object.values(storeSources).map((source) => ({
      store: source.label,
      officialHost: source.officialHost,
      available: source.kind !== "blocked",
    })),
  });
});

router.post("/prices", async (req, res) => {
  const store = typeof req.body?.store === "string" ? req.body.store.trim() : "";
  const storeUrl = typeof req.body?.storeUrl === "string" ? req.body.storeUrl.trim() : "";
  const items = readItems(req.body?.items);
  if (!store || items.length === 0) {
    res.status(400).json({ error: "Se requiere la tienda y al menos un producto de la lista." });
    return;
  }

  try {
    const result = await searchStorePrices(store, items, storeUrl || undefined);
    res.json(result);
  } catch (error) {
    req.log?.error({ err: error }, "price search failed");
    res.status(502).json({
      store,
      status: "error",
      message: "No pudimos leer el catálogo de la tienda en este momento.",
      observedAt: new Date().toISOString(),
      products: [],
      notFound: items.map((item) => item.key),
    });
  }
});

export default router;
