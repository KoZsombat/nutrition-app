import express from "express";
import { z } from "zod";
import { env } from "../config/env.js";

// Product search proxied from Open Food Facts (data licensed ODbL).
// Proxied so we can send the identifying User-Agent OFF asks for and
// cache results instead of hitting their rate limits from every client.
export const offRouter = express.Router();

const SEARCH_URL = "https://search.openfoodfacts.org/search";
const PRODUCT_URL = "https://world.openfoodfacts.org/api/v2/product";
const USER_AGENT = `NutritionApp/1.0 (${env.FRONTEND_URL})`;
const CACHE_TTL = 60 * 60 * 1000;
const PRODUCT_CACHE_TTL = 24 * 60 * 60 * 1000;
const CACHE_MAX = 500;
const PRODUCT_CACHE_MAX = 1000;

const searchSchema = z.object({
  q: z.string().trim().min(2).max(100),
  lang: z
    .string()
    .regex(/^[a-z]{2}$/)
    .optional(),
});

// EAN-8, UPC-A/E, EAN-13 and ITF-14 all fit in 8-14 digits
const codeSchema = z.string().regex(/^\d{8,14}$/);

type OffHit = {
  code?: string;
  product_name?: string;
  brands?: string[] | string;
  nutriments?: Record<string, number | undefined>;
};

export type OffProduct = {
  code: string;
  name: string;
  brand: string | null;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
};

const cache = new Map<string, { at: number; products: OffProduct[] }>();
const productCache = new Map<string, { at: number; product: OffProduct }>();

const round = (n: number) => Math.round(n * 10) / 10;

// Drops products without a name or a complete set of per-100 g macros
function toProduct(hit: OffHit): OffProduct | null {
  const n = hit.nutriments ?? {};
  const kcal = n["energy-kcal_100g"] ?? (n["energy-kj_100g"] !== undefined ? n["energy-kj_100g"] / 4.184 : undefined);
  const macros = [kcal, n.proteins_100g, n.carbohydrates_100g, n.fat_100g];
  const name = hit.product_name?.trim();

  if (!hit.code || !name) return null;
  if (macros.some((v) => typeof v !== "number" || !Number.isFinite(v) || v < 0)) return null;

  const [calories, protein, carbs, fat] = macros as number[];
  const brands = Array.isArray(hit.brands) ? hit.brands : hit.brands?.split(",");

  return {
    code: hit.code,
    name,
    brand: brands?.[0]?.trim() || null,
    calories: Math.round(calories!),
    protein: round(protein!),
    carbs: round(carbs!),
    fat: round(fat!),
  };
}

offRouter.get("/search", async (req, res) => {
  const parsed = searchSchema.safeParse(req.query);
  if (!parsed.success) {
    return res.status(400).json({ errors: z.flattenError(parsed.error) });
  }

  const { q, lang } = parsed.data;
  const key = `${lang ?? ""}:${q.toLowerCase()}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_TTL) return res.status(200).json(hit.products);

  const url = new URL(SEARCH_URL);
  url.searchParams.set("q", q);
  url.searchParams.set("page_size", "40");
  url.searchParams.set("fields", "code,product_name,brands,nutriments");
  url.searchParams.set("langs", lang && lang !== "en" ? `${lang},en` : "en");

  let response: Response;
  try {
    response = await fetch(url, {
      headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
      signal: AbortSignal.timeout(8000),
    });
  } catch {
    return res.status(502).json({ error: "Open Food Facts is not responding" });
  }

  if (!response.ok) {
    return res.status(502).json({ error: `Open Food Facts search failed (${response.status})` });
  }

  const body = (await response.json().catch(() => null)) as { hits?: OffHit[] } | null;
  const seen = new Set<string>();
  const products = (body?.hits ?? [])
    .map(toProduct)
    .filter((p): p is OffProduct => p !== null && !seen.has(p.code) && !!seen.add(p.code))
    .slice(0, 25);

  if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value!);
  cache.set(key, { at: Date.now(), products });

  return res.status(200).json(products);
});

// Looks a single product up by the barcode scanned in the client.
// The v2 product endpoint has stricter rate limits than search, so cache
// results longer; products' nutrition data rarely changes.
offRouter.get("/product/:code", async (req, res) => {
  const parsed = codeSchema.safeParse(req.params.code);
  if (!parsed.success) {
    return res.status(400).json({ error: "Barcode must be 8 to 14 digits" });
  }

  const code = parsed.data;
  const hit = productCache.get(code);
  if (hit && Date.now() - hit.at < PRODUCT_CACHE_TTL) {
    return res.status(200).json(hit.product);
  }

  const url = new URL(`${PRODUCT_URL}/${code}.json`);
  url.searchParams.set("fields", "code,product_name,brands,nutriments,status");

  let response: Response;
  try {
    response = await fetch(url, {
      headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
      signal: AbortSignal.timeout(8000),
    });
  } catch {
    return res.status(502).json({ error: "Open Food Facts is not responding" });
  }

  if (response.status === 404) {
    return res.status(404).json({ error: "No product found for this barcode" });
  }
  if (!response.ok) {
    return res.status(502).json({ error: `Open Food Facts lookup failed (${response.status})` });
  }

  const body = (await response.json().catch(() => null)) as {
    status?: number;
    product?: OffHit;
  } | null;

  if (body?.status !== 1 || !body.product) {
    return res.status(404).json({ error: "No product found for this barcode" });
  }

  const product = toProduct(body.product);
  if (!product) {
    return res
      .status(404)
      .json({ error: "Product found, but its nutrition data is incomplete" });
  }

  if (productCache.size >= PRODUCT_CACHE_MAX) {
    productCache.delete(productCache.keys().next().value!);
  }
  productCache.set(code, { at: Date.now(), product });

  return res.status(200).json(product);
});
