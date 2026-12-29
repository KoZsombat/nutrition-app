import { lookup } from "node:dns/promises";
import { request as httpRequest } from "node:http";
import { request as httpsRequest } from "node:https";
import { BlockList, isIP, type LookupFunction } from "node:net";
import { Readable } from "node:stream";
import { env } from "../config/env.js";
import {
  extractRecipeWithAi,
  inferRecipeSteps,
  resolveAiConfig,
  transcribeAudio,
  type AiConfig,
  type AudioInput,
  type RecipeAiInput,
  type RecipeExtraction,
} from "./recipe-ai.js";
import {
  downloadAudio as downloadAudioDefault,
  isKnownVideoHost,
  loadVideoInfo as loadVideoInfoDefault,
  RecipeMediaError,
  type MediaOptions,
  type VideoInfo,
} from "./recipe-media.js";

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

// --- URL safety -----------------------------------------------------------
// The URL comes from the user, so the server must not be tricked into
// fetching localhost or private-network addresses.

export type LookupAddress = { address: string; family: 4 | 6 };
export type PublicLookup = (
  hostname: string,
  options: { all: true; verbatim: true },
) => Promise<Array<{ address: string; family: number }>>;
export type PageRequest = (
  url: URL,
  addresses: LookupAddress[],
  signal: AbortSignal,
) => Promise<Response>;

// Secure by default: allow only globally routable unicast ranges.
const BLOCKED_ADDRESSES = new BlockList();
for (const [network, prefix] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.31.196.0", 24],
  ["192.52.193.0", 24],
  ["192.88.99.0", 24],
  ["192.168.0.0", 16],
  ["192.175.48.0", 24],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 4],
  ["240.0.0.0", 4],
] as const) {
  BLOCKED_ADDRESSES.addSubnet(network, prefix, "ipv4");
}
for (const [network, prefix] of [
  ["::", 96],
  ["64:ff9b::", 96],
  ["100::", 64],
  ["2001::", 32],
  ["2001:2::", 48],
  ["2001:10::", 28],
  ["2001:20::", 28],
  ["2001:db8::", 32],
  ["2002::", 16],
  ["3fff::", 20],
  ["fc00::", 7],
  ["fe80::", 10],
  ["ff00::", 8],
] as const) {
  BLOCKED_ADDRESSES.addSubnet(network, prefix, "ipv6");
}

// Expands an IPv4-mapped IPv6 address (`::ffff:127.0.0.1` or `::ffff:7f00:1`)
// back to dotted IPv4 so the IPv4 rules apply to either spelling.
function ipv4FromMapped(ip: string): string | null {
  const lower = ip.toLowerCase();
  if (!lower.startsWith("::ffff:")) return null;
  const tail = lower.slice(7);
  if (tail.includes(".")) return isIP(tail) === 4 ? tail : null;
  const groups = tail.split(":");
  if (groups.length !== 2) return null;
  const high = Number.parseInt(groups[0] ?? "", 16);
  const low = Number.parseInt(groups[1] ?? "", 16);
  if (
    !Number.isInteger(high) ||
    !Number.isInteger(low) ||
    high < 0 ||
    high > 0xffff ||
    low < 0 ||
    low > 0xffff
  ) {
    return null;
  }
  return `${high >> 8}.${high & 255}.${low >> 8}.${low & 255}`;
}

export function isPrivateAddress(address: string): boolean {
  const host = address.replace(/^\[|\]$/g, "").trim();
  const version = isIP(host);
  if (version === 6) {
    const mapped = ipv4FromMapped(host);
    if (mapped) return isPrivateAddress(mapped);
    if (host.toLowerCase().startsWith("::ffff:")) return true;
    if (BLOCKED_ADDRESSES.check(host, "ipv6")) return true;
    const first = Number.parseInt(host.split(":")[0] ?? "", 16);
    // Only 2000::/3 is global unicast space in IPv6.
    if (!Number.isFinite(first) || (first & 0xe000) !== 0x2000) return true;
    return false;
  }
  if (version === 4) return BLOCKED_ADDRESSES.check(host, "ipv4");
  return false;
}

export async function resolvePublicUrl(
  url: URL,
  lookupFn: PublicLookup = lookup,
): Promise<LookupAddress[]> {
  if (url.username || url.password) {
    throw new RecipeImportError("That link is not allowed", 400);
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new RecipeImportError("Only http and https links can be imported", 400);
  }

  const host = url.hostname
    .replace(/^\[|\]$/g, "")
    .replace(/\.+$/, "")
    .toLowerCase();
  if (
    !host ||
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".localdomain") ||
    host.endsWith(".internal") ||
    host.endsWith(".home.arpa")
  ) {
    throw new RecipeImportError("That link is not allowed", 400);
  }

  const literalVersion = isIP(host);
  if (literalVersion) {
    if (isPrivateAddress(host)) throw new RecipeImportError("That link is not allowed", 400);
    return [{ address: host, family: literalVersion as 4 | 6 }];
  }

  let addresses: Array<{ address: string; family: number }>;
  try {
    addresses = await lookupFn(host, { all: true, verbatim: true });
  } catch {
    throw new RecipeImportError("Could not reach that link", 422);
  }

  if (addresses.length === 0 || addresses.some((a) => isPrivateAddress(a.address))) {
    throw new RecipeImportError("That link is not allowed", 400);
  }

  const allowed: LookupAddress[] = [];
  for (const entry of addresses) {
    const version = isIP(entry.address);
    if (version === 4 || version === 6) {
      allowed.push({ address: entry.address, family: version });
    }
  }
  if (allowed.length === 0) throw new RecipeImportError("That link is not allowed", 400);
  return allowed;
}

function pinnedLookup(target: LookupAddress): LookupFunction {
  return (_hostname, options, callback) => {
    if (options.all) {
      callback(null, [{ address: target.address, family: target.family }]);
      return;
    }
    callback(null, target.address, target.family);
  };
}

export async function pinnedRequest(
  url: URL,
  addresses: LookupAddress[],
  signal: AbortSignal,
): Promise<Response> {
  const target = addresses[0];
  if (!target) throw new RecipeImportError("That link is not allowed", 400);
  const isHttps = url.protocol === "https:";
  const requestFn = isHttps ? httpsRequest : httpRequest;
  const headers = {
    host: url.host,
    "user-agent": USER_AGENT,
    accept:
      "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
    "accept-language": "en-US,en;q=0.9",
    "cache-control": "no-cache",
  };

  return new Promise<Response>((resolve, reject) => {
    const req = requestFn(
      {
        protocol: url.protocol,
        hostname: url.hostname.replace(/^\[|\]$/g, ""),
        port: url.port || undefined,
        path: `${url.pathname}${url.search}`,
        method: "GET",
        headers,
        lookup: pinnedLookup(target),
        signal,
      },
      (res) => {
        const responseHeaders = new Headers();
        for (const [key, value] of Object.entries(res.headers)) {
          if (value === undefined) continue;
          responseHeaders.set(key, Array.isArray(value) ? value.join(", ") : String(value));
        }
        const status = res.statusCode ?? 502;
        if (status >= 300 && status < 400) {
          res.resume();
          resolve(new Response(null, { status, headers: responseHeaders }));
          return;
        }
        const body = Readable.toWeb(res) as unknown as BodyInit;
        resolve(new Response(body, { status, headers: responseHeaders }));
      },
    );
    req.on("error", (error) => reject(error));
    req.end();
  });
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

export async function fetchPage(
  start: URL,
  deps: { lookup?: PublicLookup; request?: PageRequest } = {},
) {
  const lookupFn = deps.lookup ?? lookup;
  const requestFn = deps.request ?? pinnedRequest;
  let url = start;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    // Check every hop and dial only the address that passed the check
    const addresses = await resolvePublicUrl(url, lookupFn);

    let response: Response;
    try {
      response = await requestFn(url, addresses, AbortSignal.timeout(FETCH_TIMEOUT_MS));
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
// A single line that packs both headings is ambiguous ("Ingredients: 1 egg. Method: ...");
// leave it to the AI fallback instead of guessing one field.
const INLINE_SECTION_HEADING =
  /(?:^|[.!?;]\s+)(?:ingredients?|instructions?|directions?|method|steps?|preparation|how to (?:make|cook|prepare)(?: it| this| them)?)\s*(?::|$)/gi;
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

    if ((heading.match(INLINE_SECTION_HEADING) ?? []).length > 1) continue;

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
  const sourceType = isKnownVideoHost(url.hostname) ? "video" : "link";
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

const FALLBACK_TITLE = "Imported recipe";
const BASE_WARNING_EMPTY =
  "We couldn't find a recipe in that link. Fill in the details below.";
const BASE_WARNING_PARTIAL =
  "We only found part of the recipe. Check the details before saving.";
const NOT_CONFIGURED = " Automatic recipe extraction is not configured on this server.";
const GENERIC_CAUSE = " Automatic extraction couldn't read that link.";
const VIDEO_CAUSE =
  " Automatic video extraction couldn't read that post; it may be private or need cookies.";

export const GENERIC_FALLBACK_STEP =
  "Prepare this recipe using the listed ingredients and your preferred cooking method.";
export const INFERRED_STEPS_WARNING =
  "Some steps were inferred from the available details. Review them before saving.";
export const GENERIC_STEPS_WARNING =
  "Steps were guessed as a fallback. Review them before saving.";

export type RecipeImportDeps = {
  lookup?: PublicLookup;
  request?: PageRequest;
  aiConfig?: AiConfig | null;
  cookiesFile?: string;
  extractRecipe?: (input: RecipeAiInput, config: AiConfig) => Promise<RecipeExtraction>;
  transcribe?: (audio: AudioInput, config: AiConfig) => Promise<string>;
  inferSteps?: (input: RecipeAiInput, config: AiConfig) => Promise<string[]>;
  loadVideoInfo?: (url: URL, options?: MediaOptions) => Promise<VideoInfo>;
  downloadAudio?: (url: URL, options?: MediaOptions) => Promise<AudioInput>;
};

function baseWarning(draft: RecipeDraft): string {
  const missingIngredients = draft.ingredients.length === 0;
  const missingSteps = draft.steps.length === 0;
  if (missingIngredients && missingSteps) return BASE_WARNING_EMPTY;
  return BASE_WARNING_PARTIAL;
}

function buildAiText(draft: RecipeDraft, html: string): string {
  return [
    draft.title === FALLBACK_TITLE ? "" : draft.title,
    draft.description,
    draft.ingredients.join("\n"),
    draft.steps.join("\n"),
    visibleText(html),
  ]
    .filter((part) => part.trim().length > 0)
    .join("\n\n");
}

function toAiInput(draft: RecipeDraft, text: string): RecipeAiInput {
  return {
    url: draft.sourceUrl,
    title: draft.title === FALLBACK_TITLE ? "" : draft.title,
    description: draft.description,
    image: draft.image,
    ingredients: draft.ingredients,
    steps: draft.steps,
    text,
  };
}

// Merge validated AI fields only where the draft has no deterministic value.
// Running this twice preserves fields filled by the first extraction.
function mergeExtraction(draft: RecipeDraft, extraction: RecipeExtraction): void {
  if (draft.title === FALLBACK_TITLE && extraction.title) draft.title = extraction.title;
  if (!draft.description && extraction.description) draft.description = extraction.description;
  if (!draft.image && extraction.image) draft.image = extraction.image;
  if (draft.servings == null && extraction.servings != null) {
    draft.servings = extraction.servings;
  }
  if (draft.ingredients.length === 0 && extraction.ingredients.length > 0) {
    draft.ingredients = extraction.ingredients;
  }
  if (draft.steps.length === 0 && extraction.steps.length > 0) {
    draft.steps = extraction.steps;
  }
}

export async function importRecipeFromUrl(
  rawUrl: string,
  deps: RecipeImportDeps = {},
): Promise<RecipeDraft> {
  let start: URL;
  try {
    start = new URL(rawUrl);
  } catch {
    throw new RecipeImportError("That doesn't look like a valid link", 400);
  }

  const fetchOptions: { lookup?: PublicLookup; request?: PageRequest } = {};
  if (deps.lookup) fetchOptions.lookup = deps.lookup;
  if (deps.request) fetchOptions.request = deps.request;
  const { html, url } = await fetchPage(start, fetchOptions);
  const draft = parseRecipePage(html, url);

  // Complete deterministic drafts never touch AI or media.
  if (draft.ingredients.length > 0 && draft.steps.length > 0) return draft;

  const aiConfig = deps.aiConfig === undefined ? resolveAiConfig(env) : deps.aiConfig;
  const cookiesFile = deps.cookiesFile ?? (env.YTDLP_COOKIES_FILE?.trim() || undefined);
  const mediaOptions: MediaOptions = {};
  if (cookiesFile) mediaOptions.cookiesFile = cookiesFile;
  const isVideo = isKnownVideoHost(url.hostname);
  const loadVideoInfo = deps.loadVideoInfo ?? loadVideoInfoDefault;

  let loadVideoFailed = false;
  let videoDescription: string | null = null;
  let videoSubtitle: string | null = null;

  // Video metadata/subtitles are deterministic sources and are attempted even
  // when AI is not configured; audio download and transcription are not.
  if (isVideo) {
    try {
      const info = await loadVideoInfo(url, mediaOptions);
      if (draft.title === FALLBACK_TITLE && info.title) draft.title = info.title;
      if (!draft.description && info.description) draft.description = info.description;
      if (!draft.image && info.thumbnail) draft.image = info.thumbnail;
      videoDescription = info.description;
      videoSubtitle = info.subtitleText;
      for (const candidate of [info.description, info.subtitleText]) {
        if (!candidate) continue;
        const parsed = extractSections(candidate);
        if (draft.ingredients.length === 0 && parsed.ingredients.length > 0) {
          draft.ingredients = parsed.ingredients;
        }
        if (draft.steps.length === 0 && parsed.steps.length > 0) {
          draft.steps = parsed.steps;
        }
        if (draft.ingredients.length > 0 && draft.steps.length > 0) break;
      }
    } catch {
      loadVideoFailed = true;
    }
  }

  if (draft.ingredients.length > 0 && draft.steps.length > 0) {
    draft.warning = null;
    return draft;
  }

  if (!aiConfig) {
    if (isVideo && draft.ingredients.length > 0 && draft.steps.length === 0) {
      draft.steps = [GENERIC_FALLBACK_STEP];
      draft.warning = GENERIC_STEPS_WARNING;
      return draft;
    }
    draft.warning = baseWarning(draft) + NOT_CONFIGURED;
    return draft;
  }

  const extractRecipe = deps.extractRecipe ?? extractRecipeWithAi;
  const transcribe = deps.transcribe ?? transcribeAudio;
  const downloadAudio = deps.downloadAudio ?? downloadAudioDefault;
  const inferSteps = deps.inferSteps ?? inferRecipeSteps;

  let text = buildAiText(draft, html);
  if (videoDescription && videoDescription !== draft.description) {
    text += `\n\n${videoDescription}`;
  }
  if (videoSubtitle) text += `\n\n${videoSubtitle}`;
  let downloadFailed = false;
  let downloadError: unknown;
  let transcribeFailed = false;
  let extractFailed = false;

  try {
    mergeExtraction(draft, await extractRecipe(toAiInput(draft, text), aiConfig));
  } catch {
    extractFailed = true;
  }

  if (isVideo && (draft.ingredients.length === 0 || draft.steps.length === 0)) {
    let audio: AudioInput | null = null;
    try {
      audio = await downloadAudio(url, mediaOptions);
    } catch (error) {
      downloadFailed = true;
      downloadError = error;
    }

    if (audio) {
      let transcript = "";
      try {
        transcript = (await transcribe(audio, aiConfig)).trim();
      } catch {
        transcribeFailed = true;
      }

      if (transcript) {
        text += `\n\n${transcript}`;
        try {
          mergeExtraction(draft, await extractRecipe(toAiInput(draft, text), aiConfig));
        } catch {
          extractFailed = true;
        }
      }
    }
  }

  if (draft.ingredients.length > 0 && draft.steps.length > 0) {
    draft.warning = null;
    return draft;
  }

  let inferred = false;
  if (draft.ingredients.length > 0 && draft.steps.length === 0) {
    try {
      const steps = await inferSteps(toAiInput(draft, text), aiConfig);
      if (steps.length > 0) {
        draft.steps = steps;
        inferred = true;
      }
    } catch {
      // Inference is best-effort; fall through to warnings or video fallback.
    }
  }

  if (draft.ingredients.length > 0 && draft.steps.length > 0) {
    draft.warning = inferred ? INFERRED_STEPS_WARNING : null;
    return draft;
  }

  if (isVideo && draft.ingredients.length > 0 && draft.steps.length === 0) {
    draft.steps = [GENERIC_FALLBACK_STEP];
    draft.warning = GENERIC_STEPS_WARNING;
    return draft;
  }

  let warning = baseWarning(draft);
  if (downloadFailed) {
    if (
      downloadError instanceof RecipeMediaError &&
      downloadError.code !== "platform"
    ) {
      warning += ` ${downloadError.message}`;
    } else {
      warning += VIDEO_CAUSE;
    }
  } else if (loadVideoFailed) {
    warning += VIDEO_CAUSE;
  } else if (transcribeFailed || extractFailed) {
    warning += GENERIC_CAUSE;
  }
  draft.warning = warning;
  return draft;
}
