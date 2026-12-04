const STOPWORDS = new Set<string>([
  "a",
  "an",
  "and",
  "are",
  "as",
  "at",
  "be",
  "by",
  "for",
  "from",
  "in",
  "into",
  "is",
  "it",
  "its",
  "of",
  "on",
  "or",
  "our",
  "that",
  "the",
  "this",
  "to",
  "with",
  "your",
]);

const PROTECTED_STEM_WORDS = new Set<string>([
  "adidas",
  "asics",
  "pegasus",
  "nimbus",
  "celsius",
  "stylus",
  "nexus",
  "focus",
  "status",
  "radius",
  "campus",
  "mens",
  "womens",
  "series",
  "plus",
  "bass",
  "glass",
  "pass",
  "class",
  "less",
  "wireless",
  "cordless",
  "stainless",
  "seamless",
  "breathless",
  "noiseless",
  "ios",
  "macos",
  "usb-c",
  "over-ear",
  "in-ear",
  "on-ear",
  "gore-tex",
  "quick-dry",
  "anti-slip",
  "gan",
  "anc",
  "led",
  "oled",
  "uhd",
  "ips",
  "ram",
  "ssd",
  "max",
  "pro",
  "air",
  "ultra",
  "buds",
]);

const IRREGULAR_STEMS: Record<string, string> = {
  shoes: "shoe",
  running: "run",
  jackets: "jacket",
  chargers: "charger",
  headphones: "headphone",
  earbuds: "earbud",
  sneakers: "sneaker",
  adapters: "adapter",
  cables: "cable",
  lamps: "lamp",
  desks: "desk",
  coats: "coat",
  gloves: "glove",
  sleeves: "sleeve",
  cancelling: "cancel",
  canceling: "cancel",
  cancelled: "cancel",
  canceled: "cancel",
  charging: "charge",
  charged: "charge",
  training: "train",
  standing: "stand",
  walking: "walk",
  hiking: "hike",
  cooling: "cool",
  gaming: "game",
  typing: "type",
  insulated: "insulate",
  padded: "pad",
  padding: "pad",
  braided: "braid",
  weighted: "weight",
  polarized: "polarize",
  anodized: "anodize",
  adjustable: "adjust",
  breathable: "breath",
  ergonomic: "ergonomic",
  waterproof: "waterproof",
  lightweight: "lightweight",
  accessories: "accessory",
  batteries: "battery",
  usbc: "usb-c",
};

/**
 * Normalizes text to lowercase alphanumeric + intra-word hyphens (e.g. usb-c, 65w).
 */
export function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9-]+/g, " ")
    .replace(/(^|\s)-+|-+(\s|$)/g, " ")
    .replace(/-{2,}/g, "-")
    .trim();
}

/**
 * Applies deterministic suffix/plural stemming while preserving attribute units
 * (e.g. `65w`, `15`, `usb-c`) and brand names (`adidas`, `pegasus`).
 */
export function stemToken(token: string): string {
  const clean = token.toLowerCase().trim();
  if (!clean) return "";

  if (IRREGULAR_STEMS[clean]) {
    return IRREGULAR_STEMS[clean];
  }
  if (PROTECTED_STEM_WORDS.has(clean)) {
    return clean;
  }
  // Keep numbers and attribute units like 65w, 15, 20000mah, 4k intact
  if (/^\d+[a-z]*$/i.test(clean)) {
    return clean;
  }
  if (clean.length <= 3) {
    return clean;
  }

  if (clean.endsWith("ies") && clean.length > 4) {
    return `${clean.slice(0, -3)}y`;
  }
  if (clean.endsWith("sses") && clean.length > 5) {
    return clean.slice(0, -2);
  }
  if (
    (clean.endsWith("ches") ||
      clean.endsWith("shes") ||
      clean.endsWith("xes") ||
      clean.endsWith("zes")) &&
    clean.length > 4
  ) {
    return clean.slice(0, -2);
  }
  if (clean.endsWith("ing") && clean.length > 5) {
    const base = clean.slice(0, -3);
    if (base.length >= 3 && base[base.length - 1] === base[base.length - 2]) {
      return base.slice(0, -1);
    }
    return base;
  }
  if (clean.endsWith("ed") && clean.length > 5) {
    const base = clean.slice(0, -2);
    if (base.length >= 3 && base[base.length - 1] === base[base.length - 2]) {
      return base.slice(0, -1);
    }
    return base;
  }
  if (
    clean.endsWith("s") &&
    !clean.endsWith("ss") &&
    !clean.endsWith("us") &&
    !clean.endsWith("is") &&
    !clean.endsWith("as") &&
    !clean.endsWith("os")
  ) {
    return clean.slice(0, -1);
  }

  return clean;
}

export function isStopword(token: string): boolean {
  return STOPWORDS.has(token.toLowerCase());
}

/**
 * Returns normalized tokens with stopwords optionally retained and without stemming.
 * Useful for spellcheck, brand/spam detection, and display normalization.
 */
export function tokenizeRaw(
  text: string,
  options: { removeStopwords?: boolean } = {}
): string[] {
  const { removeStopwords = true } = options;
  const normalized = normalizeText(text);
  if (!normalized) return [];

  const parts = normalized.split(/\s+/);
  const tokens: string[] = [];

  for (const part of parts) {
    if (!part) continue;
    if (removeStopwords && STOPWORDS.has(part)) continue;
    tokens.push(part);
  }

  return tokens;
}

/**
 * Full search tokenizer: normalizes, removes stopwords, preserves units/hyphenated
 * compounds, and applies stemming. Also emits sub-tokens for hyphenated compounds
 * (e.g. `usb-c` -> `usb-c`, `usb`) when indexing/querying so partial matches work.
 */
export function tokenize(
  text: string,
  options: { removeStopwords?: boolean; stem?: boolean; splitHyphens?: boolean } = {}
): string[] {
  const {
    removeStopwords = true,
    stem = true,
    splitHyphens = false,
  } = options;

  const rawTokens = tokenizeRaw(text, { removeStopwords });
  const result: string[] = [];

  for (const raw of rawTokens) {
    const normalized = raw === "usbc" ? "usb-c" : raw;
    const stemmed = stem ? stemToken(normalized) : normalized;
    if (stemmed) {
      result.push(stemmed);
    }
    if (splitHyphens && normalized.includes("-")) {
      for (const sub of normalized.split("-")) {
        if (sub.length >= 2 && !(removeStopwords && STOPWORDS.has(sub))) {
          const subStem = stem ? stemToken(sub) : sub;
          if (subStem && subStem !== stemmed) {
            result.push(subStem);
          }
        }
      }
    }
  }

  return result;
}
