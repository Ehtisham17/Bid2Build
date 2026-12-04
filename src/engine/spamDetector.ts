import type { Product } from "../types/search";
import { normalizeText, tokenizeRaw } from "./tokenizer";

const COMPETITOR_BRANDS = [
  "adidas",
  "nike",
  "puma",
  "asics",
  "hoka",
  "brooks",
  "reebok",
  "saucony",
  "apple",
  "samsung",
  "anker",
  "belkin",
  "ugreen",
  "spigen",
  "sony",
  "bose",
  "sennheiser",
  "jabra",
  "soundcore",
  "patagonia",
  "columbia",
  "arcteryx",
  "north face",
  "marmot",
  "benq",
  "dyson",
  "flexispot",
  "autonomous",
  "keychron",
  "logitech",
];

const HARD_PROMO_BUZZWORDS = new Set<string>([
  "best",
  "cheap",
  "cheapest",
  "top",
  "rated",
  "oem",
  "original",
  "2025",
  "2026",
  "hot",
  "sale",
  "deal",
  "mega",
  "super",
  "discount",
  "guaranteed",
  "genuine",
  "100%",
  "authentic",
  "wholesale",
  "bulk",
]);

const SOFT_HYPE_WORDS = new Set<string>([
  "fast",
  "new",
  "ultra",
  "pro",
  "max",
  "plus",
  "official",
]);

export interface SpamAnalysisResult {
  penalty: number;
  flags: string[];
}

/**
 * Evaluates a product listing for keyword stuffing, multi-brand hijacking,
 * promo buzzword density, token repetition, and seller trust/conversion anomalies.
 */
export function detectSpamSignals(product: Product): SpamAnalysisResult {
  const flags: string[] = [];
  let penalty = 0;

  const normalizedTitle = normalizeText(product.title);
  const titleTokens = tokenizeRaw(normalizedTitle, { removeStopwords: true });

  // (a) Excessive token repetition
  if (titleTokens.length >= 5) {
    const counts = new Map<string, number>();
    for (const tok of titleTokens) {
      counts.set(tok, (counts.get(tok) ?? 0) + 1);
    }
    const repeatRatio = 1 - counts.size / titleTokens.length;
    const hasRepeatedWord = Array.from(counts.values()).some((c) => c >= 2);
    if (repeatRatio >= 0.2 || (hasRepeatedWord && titleTokens.length >= 8 && repeatRatio >= 0.14)) {
      flags.push("token_repetition");
      penalty += 0.55 + Math.min(0.45, repeatRatio);
    }
  }

  // (b) Multi-brand stuffing in title
  const matchedBrands = new Set<string>();
  for (const brand of COMPETITOR_BRANDS) {
    if (brand.includes(" ")) {
      if (normalizedTitle.includes(brand)) matchedBrands.add(brand);
    } else if (titleTokens.includes(brand)) {
      matchedBrands.add(brand);
    }
  }
  if (matchedBrands.size >= 2) {
    flags.push(`multi_brand_stuffing(${matchedBrands.size})`);
    penalty += 0.85 + (matchedBrands.size - 2) * 0.35;
  }

  // (c) Promo/spam buzzword density
  let hardPromoCount = 0;
  let softHypeCount = 0;
  for (const tok of titleTokens) {
    if (HARD_PROMO_BUZZWORDS.has(tok)) hardPromoCount++;
    else if (SOFT_HYPE_WORDS.has(tok)) softHypeCount++;
  }
  const promoDensity =
    titleTokens.length > 0 ? hardPromoCount / titleTokens.length : 0;

  if (
    hardPromoCount >= 2 ||
    promoDensity >= 0.22 ||
    (hardPromoCount >= 1 && hardPromoCount + softHypeCount >= 3)
  ) {
    flags.push(`promo_buzzword_stuffing(${hardPromoCount})`);
    penalty += 0.6 + Math.min(0.6, hardPromoCount * 0.16);
  }

  // Long title stuffing check
  if (titleTokens.length >= 11 && (matchedBrands.size >= 2 || hardPromoCount >= 2)) {
    flags.push("excessive_keyword_stuffing");
    penalty += 0.35;
  }

  // (d) Suspicious trust / conversion mismatch
  if (product.sellerTrust < 0.35) {
    flags.push("low_seller_trust");
    penalty += 0.65 + (0.35 - product.sellerTrust);
  }
  if (product.conversionRate < 0.03) {
    flags.push("low_conversion_anomaly");
    penalty += 0.5 + (0.03 - product.conversionRate) * 10;
  }
  if (product.rating < 3.2 && product.reviewCount < 40 && (hardPromoCount >= 1 || product.sellerTrust < 0.4)) {
    flags.push("low_rating_risk");
    penalty += 0.3;
  }

  return {
    penalty: Number(penalty.toFixed(4)),
    flags,
  };
}
