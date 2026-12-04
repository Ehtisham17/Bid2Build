import type {
  Product,
  QueryAnalysis,
  TokenCorrection,
} from "../types/search";
import { isStopword, normalizeText, tokenizeRaw } from "./tokenizer";

export interface VocabIndex {
  freq: Map<string, number>;
  words: string[];
  skeletonMap: Map<string, string[]>;
}

const KNOWN_BRANDS = new Set<string>([
  "adidas",
  "nike",
  "asics",
  "hoka",
  "brooks",
  "saucony",
  "sony",
  "bose",
  "apple",
  "samsung",
  "sennheiser",
  "jabra",
  "soundcore",
  "patagonia",
  "arcteryx",
  "columbia",
  "marmot",
  "benq",
  "dyson",
  "autonomous",
  "flexispot",
  "keychron",
  "logitech",
  "anker",
  "belkin",
  "ugreen",
  "spigen",
  "nomad",
]);

export const SYNONYM_MAP: Record<string, string[]> = {
  sneakers: ["running", "shoe"],
  sneaker: ["running", "shoe"],
  footwear: ["running", "shoe", "sneaker"],
  kicks: ["shoe", "sneaker"],
  marathon: ["running", "cushion", "lightweight"],
  earbuds: ["wireless", "headphone", "anc"],
  earbud: ["wireless", "headphone", "anc"],
  buds: ["wireless", "earbud", "bluetooth"],
  audio: ["headphone", "earbud", "wireless"],
  commute: ["wireless", "anc", "noise-cancelling", "headphone"],
  coat: ["jacket", "parka", "shell"],
  coats: ["jacket", "parka", "shell"],
  rain: ["waterproof", "shell", "jacket"],
  adapter: ["charger", "gan", "usb-c"],
  adapters: ["charger", "gan", "usb-c"],
  power: ["charger", "gan", "usb-c", "adapter"],
  cord: ["cable", "usb-c", "braided"],
  fast: ["pd", "gan", "65w"],
  lamp: ["light", "led", "desk"],
  standing: ["ergonomic", "adjustable", "desk"],
  cheap: [],
  best: [],
  top: [],
  rated: [],
  oem: [],
  original: [],
};

/**
 * Computes optimal string alignment (Damerau-Levenshtein) edit distance
 * where adjacent character transpositions have cost 1.
 */
export function damerauLevenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  if (a === b) return 0;

  const dp: number[][] = Array.from({ length: m + 1 }, () =>
    new Array<number>(n + 1).fill(0)
  );

  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let val = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );

      if (
        i > 1 &&
        j > 1 &&
        a[i - 1] === b[j - 2] &&
        a[i - 2] === b[j - 1]
      ) {
        val = Math.min(val, dp[i - 2][j - 2] + 1);
      }
      dp[i][j] = val;
    }
  }

  return dp[m][n];
}

/**
 * Produces a phonetic consonant skeleton (retaining the leading character,
 * stripping interior vowels, and collapsing repeated characters).
 */
export function consonantSkeleton(word: string): string {
  const clean = word.toLowerCase().trim();
  if (clean.length <= 1) return clean;

  let skeleton = clean[0];
  let prev = clean[0];

  for (let i = 1; i < clean.length; i++) {
    const ch = clean[i];
    if ("aeiouy".includes(ch)) continue;
    if (ch !== prev) {
      skeleton += ch;
      prev = ch;
    }
  }

  return skeleton;
}

function charBigrams(word: string): Set<string> {
  const padded = `^${word}$`;
  const bigrams = new Set<string>();
  for (let i = 0; i < padded.length - 1; i++) {
    bigrams.add(padded.slice(i, i + 2));
  }
  return bigrams;
}

/**
 * Computes character bigram Jaccard similarity in [0, 1].
 */
export function bigramJaccard(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a === b) return 1;

  const setA = charBigrams(a);
  const setB = charBigrams(b);
  let intersection = 0;

  for (const bg of setA) {
    if (setB.has(bg)) intersection++;
  }

  const union = setA.size + setB.size - intersection;
  return union > 0 ? intersection / union : 0;
}

/**
 * Builds the spellcheck vocabulary index from non-spam catalog fields
 * (`title`, `brand`, `category`, `attributes`) so spam tokens never corrupt suggestions.
 */
export function buildVocabIndex(products: Product[]): VocabIndex {
  const freq = new Map<string, number>();

  const addTokens = (text: string, weight: number) => {
    const tokens = tokenizeRaw(text, { removeStopwords: true });
    for (const tok of tokens) {
      if (tok.length < 2) continue;
      freq.set(tok, (freq.get(tok) ?? 0) + weight);
      if (tok.includes("-")) {
        for (const sub of tok.split("-")) {
          if (sub.length >= 2) {
            freq.set(sub, (freq.get(sub) ?? 0) + Math.max(1, weight - 1));
          }
        }
      }
    }
  };

  for (const p of products) {
    if (p.isSpam) continue;
    addTokens(p.brand, 4);
    addTokens(p.title, 3);
    addTokens(p.category, 2);
    for (const [k, v] of Object.entries(p.attributes)) {
      addTokens(k, 1);
      addTokens(v, 2);
    }
  }

  const words = Array.from(freq.keys()).sort(
    (a, b) => (freq.get(b) ?? 0) - (freq.get(a) ?? 0)
  );
  const skeletonMap = new Map<string, string[]>();

  for (const word of words) {
    const skel = consonantSkeleton(word);
    if (skel.length < 2) continue;
    const list = skeletonMap.get(skel);
    if (list) {
      list.push(word);
    } else {
      skeletonMap.set(skel, [word]);
    }
  }

  return { freq, words, skeletonMap };
}

const NON_CORRECTABLE_WORDS = new Set<string>([
  "best",
  "cheap",
  "cheapest",
  "top",
  "rated",
  "good",
  "great",
  "budget",
  "affordable",
  "discount",
  "sale",
  "deal",
  "deals",
  "buy",
  "price",
  "low",
  "high",
  "oem",
  "original",
  "official",
  "new",
  "2025",
  "2026",
  "hot",
  "super",
  "mega",
  "free",
]);

export function correctToken(
  token: string,
  vocab: VocabIndex
): TokenCorrection {
  const clean = token.toLowerCase().trim();
  if (!clean) {
    return { original: token, corrected: clean, editDistance: 0, method: "exact" };
  }

  if (clean === "usbc") {
    return {
      original: token,
      corrected: "usb-c",
      editDistance: 1,
      method: "damerau-levenshtein",
    };
  }

  if (
    vocab.freq.has(clean) ||
    NON_CORRECTABLE_WORDS.has(clean) ||
    /^\d+[a-z]*$/i.test(clean) ||
    isStopword(clean) ||
    clean.length < 2
  ) {
    return { original: token, corrected: clean, editDistance: 0, method: "exact" };
  }

  const tokenSkel = consonantSkeleton(clean);
  const maxEditDist = clean.length <= 4 ? 1 : clean.length <= 7 ? 2 : 3;

  // 1. Damerau-Levenshtein pass
  let bestDlWord: string | null = null;
  let bestDlDist = Number.POSITIVE_INFINITY;
  let bestDlScore = Number.NEGATIVE_INFINITY;

  for (const cand of vocab.words) {
    if (Math.abs(cand.length - clean.length) > maxEditDist) continue;
    if (/^\d+$/.test(cand)) continue;

    const dist = damerauLevenshtein(clean, cand);
    if (dist > maxEditDist) continue;

    const candFreq = vocab.freq.get(cand) ?? 1;
    const sameFirst = cand[0] === clean[0] ? 0.45 : 0;
    const skelBonus = consonantSkeleton(cand) === tokenSkel ? 0.6 : 0;
    const score =
      -dist * 3 + sameFirst + skelBonus + Math.log1p(candFreq) * 0.25;

    if (dist < bestDlDist || (dist === bestDlDist && score > bestDlScore)) {
      bestDlDist = dist;
      bestDlScore = score;
      bestDlWord = cand;
    }
  }

  if (bestDlWord) {
    return {
      original: token,
      corrected: bestDlWord,
      editDistance: bestDlDist,
      method: "damerau-levenshtein",
    };
  }

  // 2. Phonetic consonant skeleton pass (catches compressed vowel-dropped typos like "wntr", "wtrprof")
  if (tokenSkel.length >= 2) {
    const skelCandidates = vocab.skeletonMap.get(tokenSkel);
    if (skelCandidates && skelCandidates.length > 0) {
      let bestSkelWord: string | null = null;
      let bestSkelDist = Number.POSITIVE_INFINITY;
      let bestSkelFreq = -1;

      for (const cand of skelCandidates) {
        const dist = damerauLevenshtein(clean, cand);
        const maxPhoneticDist = Math.max(3, Math.ceil(cand.length * 0.5));
        if (dist > maxPhoneticDist) continue;
        const candFreq = vocab.freq.get(cand) ?? 1;
        if (
          dist < bestSkelDist ||
          (dist === bestSkelDist && candFreq > bestSkelFreq)
        ) {
          bestSkelWord = cand;
          bestSkelDist = dist;
          bestSkelFreq = candFreq;
        }
      }

      if (bestSkelWord) {
        return {
          original: token,
          corrected: bestSkelWord,
          editDistance: bestSkelDist,
          method: "phonetic",
        };
      }
    }
  }

  // 3. Character bigram Jaccard fallback for out-of-vocab noisy tokens
  if (clean.length >= 3) {
    let bestNgramWord: string | null = null;
    let bestNgramScore = 0;
    let bestNgramDist = 0;

    for (const cand of vocab.words) {
      if (cand.length < 3 || /^\d+$/.test(cand)) continue;
      if (Math.abs(cand.length - clean.length) > 4) continue;

      const jaccard = bigramJaccard(clean, cand);
      if (jaccard < 0.36) continue;

      const dist = damerauLevenshtein(clean, cand);
      const candFreq = vocab.freq.get(cand) ?? 1;
      const combined = jaccard * 2.5 - dist * 0.15 + Math.log1p(candFreq) * 0.05;

      if (combined > bestNgramScore) {
        bestNgramScore = combined;
        bestNgramWord = cand;
        bestNgramDist = dist;
      }
    }

    if (bestNgramWord) {
      return {
        original: token,
        corrected: bestNgramWord,
        editDistance: bestNgramDist,
        method: "ngram",
      };
    }
  }

  return { original: token, corrected: clean, editDistance: 0, method: "exact" };
}

export function extractAttributes(
  tokens: string[],
  normalizedQuery: string
): Record<string, string> {
  const attrs: Record<string, string> = {};

  const wattMatch = normalizedQuery.match(/\b(\d{2,3}w)\b/i);
  if (wattMatch) {
    attrs.wattage = wattMatch[1].toLowerCase();
  }

  const mahMatch = normalizedQuery.match(/\b(\d{4,5}mah)\b/i);
  if (mahMatch) {
    attrs.capacity = mahMatch[1].toLowerCase();
  }

  for (const tok of tokens) {
    if (KNOWN_BRANDS.has(tok)) {
      attrs.brand = tok;
    }
    if (tok === "usb-c" || tok === "lightning" || tok === "thunderbolt") {
      attrs.connector = tok;
    }
    if (tok === "waterproof" || tok === "water-resistant") {
      attrs.weather = tok;
    }
    if (tok === "breathable" || tok === "mesh" || tok === "insulated" || tok === "braided") {
      attrs.material = tok;
    }
    if (tok === "wireless" || tok === "bluetooth" || tok === "wired") {
      attrs.connectivity = tok;
    }
    if (tok === "anc" || tok === "noise-cancelling") {
      attrs.audioFeature = "anc";
    }
    if (tok === "gan") {
      attrs.architecture = "gan";
    }
    if (tok === "ergonomic" || tok === "adjustable" || tok === "standing") {
      attrs.ergonomics = tok;
    }
    if (tok === "over-ear" || tok === "in-ear" || tok === "on-ear") {
      attrs.fitStyle = tok;
    }
    if (tok === "mens" || tok === "womens" || tok === "unisex") {
      attrs.gender = tok;
    }
  }

  if (normalizedQuery.includes("noise cancelling") || normalizedQuery.includes("noise-cancelling")) {
    attrs.audioFeature = "anc";
  }

  return attrs;
}

export function analyzeQuery(
  rawQuery: string,
  vocab: VocabIndex,
  options: {
    enableTypoTolerance: boolean;
    enableSynonymExpansion: boolean;
  }
): QueryAnalysis {
  const start = performance.now();
  const normalizedQuery = normalizeText(rawQuery);
  const rawTokens = tokenizeRaw(normalizedQuery, { removeStopwords: false });

  const corrections: TokenCorrection[] = [];
  const correctedTokens: string[] = [];
  let wasCorrected = false;

  for (const tok of rawTokens) {
    if (options.enableTypoTolerance && !isStopword(tok)) {
      const corr = correctToken(tok, vocab);
      corrections.push(corr);
      correctedTokens.push(corr.corrected);
      if (corr.corrected !== tok && corr.editDistance > 0) {
        wasCorrected = true;
      }
    } else {
      corrections.push({
        original: tok,
        corrected: tok,
        editDistance: 0,
        method: "exact",
      });
      correctedTokens.push(tok);
    }
  }

  const correctedQuery = correctedTokens.join(" ").trim();
  const expandedSynonyms: Record<string, string[]> = {};

  if (options.enableSynonymExpansion) {
    for (const tok of correctedTokens) {
      const syns = SYNONYM_MAP[tok];
      if (syns && syns.length > 0) {
        expandedSynonyms[tok] = [...syns];
      }
    }
  }

  const detectedAttributes = extractAttributes(correctedTokens, correctedQuery);
  const parseTimeMs = Number((performance.now() - start).toFixed(3));

  return {
    rawQuery,
    normalizedQuery,
    correctedQuery,
    wasCorrected,
    corrections,
    expandedSynonyms,
    detectedAttributes,
    parseTimeMs,
  };
}
