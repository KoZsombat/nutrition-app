import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

// Turns a recipe page or cooking video into an editable draft. Most recipe
// sites publish schema.org Recipe JSON-LD; when that is missing we fall back
// to Open Graph metadata and text heuristics (ingredient/instruction headings,
// which is also how video descriptions are parsed).

export type RecipeDraft = {
  title: string;
  description: string;
  image: string | null;
  servings: number | null;
  ingredients: string[];
  steps: string[];
  sourceUrl: string;
  sourceType: "link" | "video";
  warning: string | null;
};

export class RecipeImportError extends Error {
  status: number;

  constructor(message: string, status = 422) {
    super(message);
    this.name = "RecipeImportError";
    this.status = status;
  }
}

const MAX_HTML_BYTES = 2_000_000;
const MAX_REDIRECTS = 4;
const FETCH_TIMEOUT_MS = 12_000;
const USER_AGENT =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

const VIDEO_HOSTS =
  /(^|\.)(youtube\.com|youtu\.be|vimeo\.com|tiktok\.com|instagram\.com|facebook\.com|twitch\.tv)$/i;

// --- URL safety -----------------------------------------------------------
// The URL comes from the user, so the server must not be tricked into
// fetching localhost or private-network addresses.

function isPrivateAddress(address: string) {
  const version = isIP(address);
  if (version === 4) {
    const octets = address.split(".").map(Number);
    const [a = 0, b = 0] = octets;
    return (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      a >= 224 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 198 && (b === 18 || b === 19))
    );
  }
  if (version === 6) {
    const ip = address.toLowerCase();
    if (ip === "::" || ip === "::1") return true;
    if (/^(fe[89ab]|fc|fd)/.test(ip)) return true;
    if (ip.startsWith("::ffff:")) return isPrivateAddress(ip.slice(7));
  }
  return false;
}

async function assertPublicUrl(url: URL) {
  if (url.username || url.password) {
    throw new RecipeImportError("That link is not allowed", 400);
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new RecipeImportError("Only http and https links can be imported", 400);
  }

  const host = url.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (
    !host ||
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal")
  ) {
    throw new RecipeImportError("That link is not allowed", 400);
  }

  if (isIP(host)) {
    if (isPrivateAddress(host)) throw new RecipeImportError("That link is not allowed", 400);
    return;
  }

  let addresses: { address: string }[];
  try {
    addresses = await lookup(host, { all: true, verbatim: true });
  } catch {
    throw new RecipeImportError("Could not reach that link", 422);
  }

  if (addresses.length === 0 || addresses.some((a) => isPrivateAddress(a.address))) {
    throw new RecipeImportError("That link is not allowed", 400);
  }
}

async function readLimited(response: Response) {
  const reader = response.body?.getReader();
  if (!reader) return "";

  const chunks: Uint8Array[] = [];
  let total = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_HTML_BYTES) {
      await reader.cancel();
      throw new RecipeImportError("That page is too large to read", 422);
    }
    chunks.push(value);
  }

  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder("utf-8").decode(bytes);
}

async function fetchPage(start: URL) {
  let url = start;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    // Check every hop so a redirect cannot point at a private address
    await assertPublicUrl(url);

    let response: Response;
    try {
      response = await fetch(url, {
        redirect: "manual",
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
        headers: {
          "user-agent": USER_AGENT,
          accept:
            "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
          "accept-language": "en-US,en;q=0.9",
          "cache-control": "no-cache",
        },
      });
    } catch {
      throw new RecipeImportError("Could not reach that link", 422);
    }

    if (response.status >= 300 && response.status < 400) {
      await response.body?.cancel();
      const location = response.headers.get("location");
      if (!location) break;
      url = new URL(location, url);
      continue;
    }

    if (!response.ok) {
      throw new RecipeImportError(`That link returned ${response.status}`, 422);
    }

    const contentType = response.headers.get("content-type") ?? "";
    if (!contentType.includes("text/html") && !contentType.includes("application/xhtml")) {
      throw new RecipeImportError("That link is not a web page", 422);
    }

    return { html: await readLimited(response), url };
  }

  throw new RecipeImportError("That link redirects too many times", 422);
}

// --- HTML helpers ---------------------------------------------------------

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  rsquo: "'",
  lsquo: "'",
  rdquo: '"',
  ldquo: '"',
  hellip: "…",
  ndash: "–",
  mdash: "—",
  deg: "°",
  frac12: "½",
  frac14: "¼",
  frac34: "¾",
};

function decodeEntities(value: string) {
  return value.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (match, entity: string) => {
    if (entity.startsWith("#")) {
      const hex = entity[1]?.toLowerCase() === "x";
      const code = Number.parseInt(hex ? entity.slice(2) : entity.slice(1), hex ? 16 : 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : match;
    }
    return NAMED_ENTITIES[entity.toLowerCase()] ?? match;
  });
}

// Converts an HTML fragment to plain text, one element per line
function htmlToText(value: string) {
  return decodeEntities(
    value
      .replace(/<!--[\s\S]*?-->/g, "")
      .replace(/<(script|style|template|svg)[^>]*>[\s\S]*?<\/\1>/gi, "")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/(p|div|li|ul|ol|h[1-6]|tr|section|article|pre|blockquote)>/gi, "\n")
      .replace(/<[^>]+>/g, " "),
  )
    .split("\n")
    .map((line) => line.replace(/[ \t]+/g, " ").trim())
    .filter(Boolean)
    .join("\n");
}

function cleanText(value: string) {
  return htmlToText(value).replace(/\s+/g, " ").trim();
}

function truncate(value: string, max: number) {
  const chars = [...value];
  return chars.length > max ? `${chars.slice(0, max - 1).join("").trimEnd()}…` : value;
}

function metaContent(html: string, key: string) {
  for (const tag of html.matchAll(/<meta\b[^>]*>/gi)) {
    const attrs = tag[0];
    const name = attrs.match(/\b(?:property|name)\s*=\s*["']([^"']+)["']/i)?.[1];
    if (!name || name.toLowerCase() !== key.toLowerCase()) continue;
    const content = attrs.match(/\bcontent\s*=\s*["']([\s\S]*?)["']/i)?.[1];
    if (content) {
      const text = cleanText(content);
      if (text) return text;
    }
  }
  return null;
}

function titleTag(html: string) {
  const match = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1];
  return match ? cleanText(match) : null;
}

function absoluteImage(value: string, base: URL) {
  try {
    const url = new URL(value, base);
    return url.protocol === "http:" || url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}

function imageFrom(value: unknown): string | null {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) {
    for (const item of value) {
      const image = imageFrom(item);
      if (image) return image;
    }
    return null;
  }
  if (value && typeof value === "object") {
    const obj = value as Record<string, unknown>;
    for (const key of ["url", "contentUrl", "thumbnailUrl"]) {
      if (typeof obj[key] === "string") return obj[key] as string;
    }
  }
  return null;
}

// --- JSON-LD --------------------------------------------------------------

function parseJsonLd(html: string) {
  const documents: unknown[] = [];
  const pattern =
    /<script[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;

  for (const match of html.matchAll(pattern)) {
    const raw = match[1]?.trim();
    if (!raw) continue;
    try {
      documents.push(JSON.parse(raw.replace(/^\uFEFF/, "")));
    } catch {
      // Ignore malformed blocks; sites often have one broken script
    }
  }
  return documents;
}

function findRecipeNode(value: unknown, depth = 0): Record<string, unknown> | null {
  if (value === null || typeof value !== "object" || depth > 8) return null;

  if (Array.isArray(value)) {
    for (const item of value) {
      const found = findRecipeNode(item, depth + 1);
      if (found) return found;
    }
    return null;
  }

  const obj = value as Record<string, unknown>;
  const type = obj["@type"];
  if (type === "Recipe" || (Array.isArray(type) && type.includes("Recipe"))) return obj;

  for (const child of Object.values(obj)) {
    if (child && typeof child === "object") {
      const found = findRecipeNode(child, depth + 1);
      if (found) return found;
    }
  }
  return null;
}

function stringValue(value: unknown) {
  if (typeof value === "string") return cleanText(value) || null;
  if (typeof value === "number") return String(value);
  return null;
}

function servingsFrom(value: unknown) {
  const first = Array.isArray(value) ? value[0] : value;
  if (typeof first === "number") {
    return Number.isInteger(first) && first > 0 && first <= 1000 ? first : null;
  }
  if (typeof first === "string") {
    const match = /\d{1,4}/.exec(first);
    const count = match ? Number(match[0]) : NaN;
    return Number.isInteger(count) && count > 0 && count <= 1000 ? count : null;
  }
  return null;
}

// --- Text heuristics ------------------------------------------------------

const INGREDIENT_HEADING =
  /^(?:ingredients?(?:\s+list)?|you(?:'|’)ll need|you will need|what you need|shopping list)\s*(?::|$)\s*(.*)$/i;
const STEP_HEADING =
  /^(?:instructions?|directions?|method|steps?|preparation|how to (?:make|cook|prepare)(?: it| this| them)?)\s*(?::|$)\s*(.*)$/i;
const QUANTITY =
  /^(?:\d+(?:[.,/]\d+)?(?:\s*[-–]\s*\d+)?|[¼½¾⅓⅔⅛])\s*(?:cups?|tbsp|tablespoons?|tsp|teaspoons?|g|grams?|kg|ml|l|liters?|oz|ounces?|lbs?|pounds?|cloves?|cans?|slices?|pieces?|pinch(?:es)?|handfuls?)?\b/i;
const TIMESTAMP = /^\d{1,2}:\d{2}(?::\d{2})?\s*[-–—:)]?\s*/;
const NOISE =
  /^(?:subscribe|follow|like|share|comment|instagram|tiktok|facebook|twitter|threads|patreon|sign up|download|listen|watch|check out|link in bio)\b|^(?:https?:\/\/|www\.)\S+$|^#\w+/i;

function stripIngredientBullet(line: string) {
  return line.replace(/^\s*(?:[-*•·–—]\s+)/, "").trim();
}

function stripStepBullet(line: string) {
  return line
    .replace(TIMESTAMP, "")
    .replace(/^\s*(?:[-*•·–—]\s+|\d{1,3}[.)]\s+)/, "")
    .trim();
}

function dedupe(lines: string[], maxLength = 2000) {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of lines) {
    const line = raw.replace(/\s+/g, " ").trim();
    const key = line.toLowerCase();
    if (!line || line.length > maxLength || seen.has(key)) continue;
    seen.add(key);
    out.push(line);
  }
  return out;
}

function extractSections(text: string) {
  const ingredients: string[] = [];
  const steps: string[] = [];
  let section: "none" | "ingredients" | "steps" = "none";

  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (!line) continue;

    // Headings often start with an emoji or symbol
    const heading = line.replace(/^[^\p{L}\p{N}]+/u, "");

    const ingredientsHeading = INGREDIENT_HEADING.exec(heading);
    if (ingredientsHeading) {
      section = "ingredients";
      const rest = stripIngredientBullet(ingredientsHeading[1]?.trim() ?? "");
      if (rest) ingredients.push(rest);
      continue;
    }

    const stepsHeading = STEP_HEADING.exec(heading);
    if (stepsHeading) {
      section = "steps";
      const rest = stripStepBullet(stepsHeading[1]?.trim() ?? "");
      if (rest) steps.push(rest);
      continue;
    }

    if (section === "ingredients") {
      const item = stripIngredientBullet(line);
      if (item && !NOISE.test(item)) ingredients.push(item);
      continue;
    }

    if (section === "steps") {
      const step = stripStepBullet(line);
      if (step && !NOISE.test(step)) steps.push(step);
      continue;
    }

    // No heading yet: numbered or timestamped lines read as steps,
    // bulleted or quantity-led lines as ingredients
    if (TIMESTAMP.test(line) || /^\s*\d{1,3}[.)]\s+/.test(line)) {
      const step = stripStepBullet(line);
      if (step && !NOISE.test(step)) steps.push(step);
    } else if (/^\s*[-*•]\s+/.test(line) || QUANTITY.test(line)) {
      const item = stripIngredientBullet(line);
      if (item && !NOISE.test(item)) ingredients.push(item);
    }
  }

  return { ingredients: dedupe(ingredients).slice(0, 80), steps: dedupe(steps).slice(0, 60) };
}

function visibleText(html: string) {
  const body = /<body[^>]*>([\s\S]*?)<\/body>/i.exec(html)?.[1] ?? html;
  return htmlToText(
    body.replace(
      /<(script|style|noscript|svg|nav|header|footer|template|form)[^>]*>[\s\S]*?<\/\1>/gi,
      "",
    ),
  );
}

function youtubeDescription(html: string) {
  const match = /"shortDescription"\s*:\s*"((?:[^"\\]|\\.)*)"/.exec(html);
  if (!match?.[1]) return null;
  try {
    return JSON.parse(`"${match[1]}"`) as string;
  } catch {
    return null;
  }
}

function stepsFrom(value: unknown) {
  const steps: string[] = [];

  const walk = (node: unknown, depth: number) => {
    if (node == null || depth > 4) return;
    if (typeof node === "string") {
      for (const line of htmlToText(node).split("\n")) {
        const step = stripStepBullet(line);
        if (step && !NOISE.test(step)) steps.push(step);
      }
      return;
    }
    if (Array.isArray(node)) {
      node.forEach((item) => walk(item, depth + 1));
      return;
    }
    if (typeof node === "object") {
      const obj = node as Record<string, unknown>;
      if (obj.itemListElement != null) walk(obj.itemListElement, depth + 1);
      else if (typeof obj.text === "string") walk(obj.text, depth + 1);
      else if (typeof obj.name === "string") walk(obj.name, depth + 1);
    }
  };

  walk(value, 0);
  return dedupe(steps).slice(0, 60);
}

function ingredientsFrom(value: unknown) {
  const items: string[] = [];

  const walk = (node: unknown, depth: number) => {
    if (node == null || depth > 4) return;
    if (typeof node === "string") {
      for (const line of htmlToText(node).split("\n")) {
        const item = stripIngredientBullet(line);
        if (item) items.push(item);
      }
      return;
    }
    if (Array.isArray(node)) {
      node.forEach((item) => walk(item, depth + 1));
      return;
    }
    if (typeof node === "object") {
      const obj = node as Record<string, unknown>;
      if (typeof obj.name === "string") walk(obj.name, depth + 1);
    }
  };

  walk(value, 0);
  return dedupe(items, 500).slice(0, 80);
}

// --- Entry points ---------------------------------------------------------

export function parseRecipePage(html: string, url: URL): RecipeDraft {
  const sourceType = VIDEO_HOSTS.test(url.hostname) ? "video" : "link";
  const jsonLd = findRecipeNode(parseJsonLd(html));
  const videoDescription = sourceType === "video" ? youtubeDescription(html) : null;

  const title = truncate(
    stringValue(jsonLd?.name) ??
      metaContent(html, "og:title") ??
      titleTag(html) ??
      "Imported recipe",
    120,
  );

  const description = truncate(
    stringValue(jsonLd?.description) ??
      metaContent(html, "og:description") ??
      metaContent(html, "description") ??
      "",
    2000,
  );

  const rawImage =
    imageFrom(jsonLd?.image) ??
    metaContent(html, "og:image") ??
    metaContent(html, "twitter:image");

  let ingredients = ingredientsFrom(jsonLd?.recipeIngredient);
  let steps = stepsFrom(jsonLd?.recipeInstructions);

  // Video descriptions usually carry the ingredient list and method, and
  // long text on normal pages can too when the site has no Recipe JSON-LD
  if (ingredients.length === 0 || steps.length === 0) {
    const candidates = [
      videoDescription,
      description,
      ingredients.length === 0 || steps.length === 0 ? visibleText(html) : null,
    ];

    for (const candidate of candidates) {
      if (!candidate) continue;
      const parsed = extractSections(candidate);
      if (ingredients.length === 0) ingredients = parsed.ingredients;
      if (steps.length === 0) steps = parsed.steps;
      if (ingredients.length > 0 && steps.length > 0) break;
    }
  }

  return {
    title,
    description,
    image: rawImage ? absoluteImage(rawImage, url) : null,
    servings: servingsFrom(jsonLd?.recipeYield),
    ingredients,
    steps,
    sourceUrl: url.toString(),
    sourceType,
    warning:
      ingredients.length === 0 && steps.length === 0
        ? "We couldn't find a recipe in that link. Fill in the details below."
        : ingredients.length === 0 || steps.length === 0
          ? "We only found part of the recipe. Check the details before saving."
          : null,
  };
}

export async function importRecipeFromUrl(rawUrl: string): Promise<RecipeDraft> {
  let start: URL;
  try {
    start = new URL(rawUrl);
  } catch {
    throw new RecipeImportError("That doesn't look like a valid link", 400);
  }

  const { html, url } = await fetchPage(start);
  return parseRecipePage(html, url);
}
