import type {
  Product,
  ShardExecutionStat,
  ShardStatus,
  ShardTopologyInfo,
} from "../types/search";
import { tokenize, tokenizeRaw } from "./tokenizer";
import { buildVocabIndex, type VocabIndex } from "./typoCorrector";

export const SHARD_COUNT = 4;

const SHARD_NAMES = [
  "Shard-00 (US-East)",
  "Shard-01 (US-West)",
  "Shard-02 (EU-Central)",
  "Shard-03 (AP-South)",
];

/**
 * Computes consistent FNV-1a 32-bit hash of a product ID mod 4.
 */
export function computeShardId(id: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < id.length; i++) {
    hash ^= id.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0) % SHARD_COUNT;
}

interface FieldInvertedIndex {
  postings: Map<string, Map<string, number>>;
  docLengths: Map<string, number>;
  totalLength: number;
  avgdl: number;
}

function createFieldIndex(): FieldInvertedIndex {
  return {
    postings: new Map(),
    docLengths: new Map(),
    totalLength: 0,
    avgdl: 1,
  };
}

function indexFieldTokens(
  index: FieldInvertedIndex,
  docId: string,
  tokens: string[]
): void {
  const prevLen = index.docLengths.get(docId);
  if (prevLen !== undefined) {
    index.totalLength = Math.max(0, index.totalLength - prevLen);
    for (const map of index.postings.values()) {
      map.delete(docId);
    }
  }

  index.docLengths.set(docId, tokens.length);
  index.totalLength += tokens.length;
  index.avgdl =
    index.docLengths.size > 0
      ? index.totalLength / index.docLengths.size
      : 1;

  for (const tok of tokens) {
    let posting = index.postings.get(tok);
    if (!posting) {
      posting = new Map<string, number>();
      index.postings.set(tok, posting);
    }
    posting.set(docId, (posting.get(docId) ?? 0) + 1);
  }
}

function computeBm25TermScore(
  tf: number,
  dl: number,
  avgdl: number,
  df: number,
  totalDocs: number,
  k1 = 1.2,
  b = 0.75
): number {
  if (tf <= 0 || totalDocs <= 0) return 0;
  const idf = Math.log(1 + (totalDocs - df + 0.5) / (df + 0.5));
  const norm =
    (tf * (k1 + 1)) / (tf + k1 * (1 - b + b * (dl / Math.max(1, avgdl))));
  return idf * norm;
}

export interface ShardQueryTerm {
  raw: string;
  stemmed: string;
  wasCorrected: boolean;
  editDistance: number;
}

export interface ShardSynonymTerm {
  stemmed: string;
  source: string;
}

export interface ShardQueryInput {
  terms: ShardQueryTerm[];
  synonyms: ShardSynonymTerm[];
  detectedAttributes: Record<string, string>;
  filters: {
    category?: string;
    brand?: string;
    maxPrice?: number;
    inStockOnly?: boolean;
  };
}

export interface ShardCandidateHit {
  product: Product;
  bm25Title: number;
  bm25Brand: number;
  bm25Attributes: number;
  bm25Description: number;
  fuzzyBoost: number;
  synonymBoost: number;
  matchedTokens: string[];
  correctedFrom: Record<string, string>;
}

interface ShardState {
  shardId: number;
  name: string;
  primaryOnline: boolean;
  replicaOnline: boolean;
  docs: Map<string, Product>;
  titleIndex: FieldInvertedIndex;
  brandIndex: FieldInvertedIndex;
  attributesIndex: FieldInvertedIndex;
  descriptionIndex: FieldInvertedIndex;
  rawVocab: Set<string>;
}

export class DistributedShardCluster {
  private shards: ShardState[];
  private vocabCache: VocabIndex | null = null;

  constructor(initialProducts: Product[] = []) {
    this.shards = Array.from({ length: SHARD_COUNT }, (_, shardId) => ({
      shardId,
      name: SHARD_NAMES[shardId] ?? `Shard-0${shardId}`,
      primaryOnline: true,
      replicaOnline: true,
      docs: new Map<string, Product>(),
      titleIndex: createFieldIndex(),
      brandIndex: createFieldIndex(),
      attributesIndex: createFieldIndex(),
      descriptionIndex: createFieldIndex(),
      rawVocab: new Set<string>(),
    }));

    for (const product of initialProducts) {
      this.addProduct(product);
    }
  }

  /**
   * Routes a product deterministically via FNV-1a mod 4 and updates
   * the target shard's inverted indices live.
   */
  public addProduct(product: Product): Product {
    const shardId = computeShardId(product.id);
    const normalizedProduct: Product = {
      ...product,
      shardId,
    };

    const shard = this.shards[shardId];
    shard.docs.set(normalizedProduct.id, normalizedProduct);

    const titleTokens = tokenize(normalizedProduct.title, { splitHyphens: true });
    const brandTokens = tokenize(normalizedProduct.brand, { splitHyphens: true });
    const attrText = Object.entries(normalizedProduct.attributes)
      .map(([k, v]) => `${k} ${v}`)
      .join(" ");
    const attrTokens = tokenize(`${normalizedProduct.category} ${attrText}`, {
      splitHyphens: true,
    });
    const descTokens = tokenize(normalizedProduct.description, {
      splitHyphens: true,
    });

    indexFieldTokens(shard.titleIndex, normalizedProduct.id, titleTokens);
    indexFieldTokens(shard.brandIndex, normalizedProduct.id, brandTokens);
    indexFieldTokens(shard.attributesIndex, normalizedProduct.id, attrTokens);
    indexFieldTokens(shard.descriptionIndex, normalizedProduct.id, descTokens);

    const rawToks = tokenizeRaw(
      `${normalizedProduct.title} ${normalizedProduct.brand} ${normalizedProduct.category} ${attrText}`
    );
    for (const tok of rawToks) {
      shard.rawVocab.add(tok);
    }

    this.vocabCache = null;
    return normalizedProduct;
  }

  public setShardFault(
    shardId: number,
    primaryOnline: boolean,
    replicaOnline: boolean
  ): ShardTopologyInfo {
    if (shardId < 0 || shardId >= SHARD_COUNT) {
      throw new Error(`Invalid shardId: ${shardId}`);
    }
    const shard = this.shards[shardId];
    shard.primaryOnline = primaryOnline;
    shard.replicaOnline = replicaOnline;
    return this.buildShardTopologyInfo(shard);
  }

  public getAllProducts(): Product[] {
    const all: Product[] = [];
    for (const shard of this.shards) {
      for (const doc of shard.docs.values()) {
        all.push(doc);
      }
    }
    return all;
  }

  public getVocabIndex(): VocabIndex {
    if (!this.vocabCache) {
      this.vocabCache = buildVocabIndex(this.getAllProducts());
    }
    return this.vocabCache;
  }

  private getShardStatus(shard: ShardState): ShardStatus {
    if (shard.primaryOnline) return "healthy";
    if (shard.replicaOnline) return "degraded_replica";
    return "offline";
  }

  private buildShardTopologyInfo(shard: ShardState): ShardTopologyInfo {
    const categories: Record<string, number> = {};
    let spamCount = 0;

    for (const doc of shard.docs.values()) {
      categories[doc.category] = (categories[doc.category] ?? 0) + 1;
      if (doc.isSpam) spamCount++;
    }

    return {
      shardId: shard.shardId,
      name: shard.name,
      status: this.getShardStatus(shard),
      primaryOnline: shard.primaryOnline,
      replicaOnline: shard.replicaOnline,
      docCount: shard.docs.size,
      vocabSize: shard.rawVocab.size,
      spamCount,
      categories,
    };
  }

  public getTopology(): ShardTopologyInfo[] {
    return this.shards.map((shard) => this.buildShardTopologyInfo(shard));
  }

  public async queryShard(
    shardId: number,
    input: ShardQueryInput
  ): Promise<{ stat: ShardExecutionStat; hits: ShardCandidateHit[] }> {
    if (shardId < 0 || shardId >= SHARD_COUNT) {
      throw new Error(`Invalid shardId: ${shardId}`);
    }

    const start = performance.now();
    await Promise.resolve();

    const shard = this.shards[shardId];
    const status = this.getShardStatus(shard);

    if (status === "offline") {
      return {
        stat: {
          shardId: shard.shardId,
          label: shard.name,
          status: "offline",
          usedReplica: false,
          totalDocs: shard.docs.size,
          candidatesMatched: 0,
          latencyMs: Number((performance.now() - start).toFixed(3)),
          topScore: 0,
        },
        hits: [],
      };
    }

    const usedReplica = status === "degraded_replica";
    const totalDocs = shard.docs.size;
    const isBrowseQuery =
      input.terms.length === 0 && input.synonyms.length === 0;

    const candidateIds = new Set<string>();
    if (isBrowseQuery) {
      for (const id of shard.docs.keys()) {
        candidateIds.add(id);
      }
    } else {
      const lookupIndices = [
        shard.titleIndex,
        shard.brandIndex,
        shard.attributesIndex,
        shard.descriptionIndex,
      ];
      for (const term of input.terms) {
        for (const idx of lookupIndices) {
          const posting = idx.postings.get(term.stemmed);
          if (posting) {
            for (const docId of posting.keys()) candidateIds.add(docId);
          }
        }
      }
      for (const syn of input.synonyms) {
        for (const idx of lookupIndices) {
          const posting = idx.postings.get(syn.stemmed);
          if (posting) {
            for (const docId of posting.keys()) candidateIds.add(docId);
          }
        }
      }
    }

    const hits: ShardCandidateHit[] = [];
    let topScore = 0;

    for (const docId of candidateIds) {
      const product = shard.docs.get(docId);
      if (!product) continue;

      if (input.filters.maxPrice !== undefined && product.price > input.filters.maxPrice) {
        continue;
      }
      if (input.filters.inStockOnly && product.stock <= 0) {
        continue;
      }

      if (isBrowseQuery) {
        hits.push({
          product,
          bm25Title: 0,
          bm25Brand: 0,
          bm25Attributes: 0,
          bm25Description: 0,
          fuzzyBoost: 0,
          synonymBoost: 0,
          matchedTokens: [],
          correctedFrom: {},
        });
        continue;
      }

      let bm25Title = 0;
      let bm25Brand = 0;
      let bm25Attributes = 0;
      let bm25Description = 0;
      let fuzzyBoost = 0;
      let synonymBoost = 0;
      const matchedTokensSet = new Set<string>();
      const correctedFrom: Record<string, string> = {};

      for (const term of input.terms) {
        const key = term.stemmed;
        const titlePosting = shard.titleIndex.postings.get(key);
        const brandPosting = shard.brandIndex.postings.get(key);
        const attrPosting = shard.attributesIndex.postings.get(key);
        const descPosting = shard.descriptionIndex.postings.get(key);

        const tfTitle = titlePosting?.get(docId) ?? 0;
        const tfBrand = brandPosting?.get(docId) ?? 0;
        const tfAttr = attrPosting?.get(docId) ?? 0;
        const tfDesc = descPosting?.get(docId) ?? 0;

        const tScore = computeBm25TermScore(
          tfTitle,
          shard.titleIndex.docLengths.get(docId) ?? 1,
          shard.titleIndex.avgdl,
          titlePosting?.size ?? 0,
          totalDocs,
          1.2,
          0.75
        );
        const bScore = computeBm25TermScore(
          tfBrand,
          shard.brandIndex.docLengths.get(docId) ?? 1,
          shard.brandIndex.avgdl,
          brandPosting?.size ?? 0,
          totalDocs,
          1.2,
          0.35
        );
        const aScore = computeBm25TermScore(
          tfAttr,
          shard.attributesIndex.docLengths.get(docId) ?? 1,
          shard.attributesIndex.avgdl,
          attrPosting?.size ?? 0,
          totalDocs,
          1.2,
          0.45
        );
        const dScore = computeBm25TermScore(
          tfDesc,
          shard.descriptionIndex.docLengths.get(docId) ?? 1,
          shard.descriptionIndex.avgdl,
          descPosting?.size ?? 0,
          totalDocs,
          1.2,
          0.75
        );

        bm25Title += tScore;
        bm25Brand += bScore;
        bm25Attributes += aScore;
        bm25Description += dScore;

        if (tfTitle > 0 || tfBrand > 0 || tfAttr > 0 || tfDesc > 0) {
          matchedTokensSet.add(term.raw);
          if (term.wasCorrected) {
            correctedFrom[term.raw] = term.stemmed;
            fuzzyBoost += Math.max(0.25, 1.15 - term.editDistance * 0.25);
          }
        }
      }

      const matchedStems = new Set(
        input.terms.map((t) => t.stemmed)
      );
      for (const syn of input.synonyms) {
        if (matchedStems.has(syn.stemmed)) continue;
        const titlePosting = shard.titleIndex.postings.get(syn.stemmed);
        const attrPosting = shard.attributesIndex.postings.get(syn.stemmed);
        const descPosting = shard.descriptionIndex.postings.get(syn.stemmed);

        const tfTitle = titlePosting?.get(docId) ?? 0;
        const tfAttr = attrPosting?.get(docId) ?? 0;
        const tfDesc = descPosting?.get(docId) ?? 0;

        if (tfTitle > 0 || tfAttr > 0 || tfDesc > 0) {
          const synScore =
            computeBm25TermScore(
              tfTitle,
              shard.titleIndex.docLengths.get(docId) ?? 1,
              shard.titleIndex.avgdl,
              titlePosting?.size ?? 0,
              totalDocs,
              1.1,
              0.75
            ) *
              0.65 +
            computeBm25TermScore(
              tfAttr,
              shard.attributesIndex.docLengths.get(docId) ?? 1,
              shard.attributesIndex.avgdl,
              attrPosting?.size ?? 0,
              totalDocs,
              1.1,
              0.45
            ) *
              0.55 +
            computeBm25TermScore(
              tfDesc,
              shard.descriptionIndex.docLengths.get(docId) ?? 1,
              shard.descriptionIndex.avgdl,
              descPosting?.size ?? 0,
              totalDocs,
              1.1,
              0.75
            ) *
              0.3;

          synonymBoost += Math.min(1.4, synScore);
          matchedTokensSet.add(`~${syn.stemmed}`);
        }
      }

      // Attribute coverage bonus when query explicitly specifies wattage/brand/material
      let attrMatchCount = 0;
      const detectedEntries = Object.entries(input.detectedAttributes);
      if (detectedEntries.length > 0) {
        const attrBlob = `${product.brand} ${Object.values(product.attributes).join(" ")}`.toLowerCase();
        for (const [, val] of detectedEntries) {
          if (attrBlob.includes(val.toLowerCase())) {
            attrMatchCount++;
          }
        }
        if (attrMatchCount > 0) {
          bm25Attributes += attrMatchCount * 0.45;
        }
      }

      // Query coverage multiplier rewards matching more distinct query tokens
      const rawTermsTotal = Math.max(1, input.terms.length);
      const exactMatchedCount = input.terms.filter((t) => {
        return (
          (shard.titleIndex.postings.get(t.stemmed)?.get(docId) ?? 0) > 0 ||
          (shard.brandIndex.postings.get(t.stemmed)?.get(docId) ?? 0) > 0 ||
          (shard.attributesIndex.postings.get(t.stemmed)?.get(docId) ?? 0) > 0 ||
          (shard.descriptionIndex.postings.get(t.stemmed)?.get(docId) ?? 0) > 0
        );
      }).length;
      const coverageBonus = (exactMatchedCount / rawTermsTotal) * 0.8;

      const combinedRaw =
        bm25Title * 2.4 +
        bm25Brand * 1.9 +
        bm25Attributes * 1.5 +
        bm25Description * 0.7 +
        fuzzyBoost +
        synonymBoost +
        coverageBonus;

      if (combinedRaw > topScore) {
        topScore = combinedRaw;
      }

      hits.push({
        product,
        bm25Title: Number((bm25Title + coverageBonus * 0.4).toFixed(4)),
        bm25Brand: Number(bm25Brand.toFixed(4)),
        bm25Attributes: Number(bm25Attributes.toFixed(4)),
        bm25Description: Number(bm25Description.toFixed(4)),
        fuzzyBoost: Number(fuzzyBoost.toFixed(4)),
        synonymBoost: Number(synonymBoost.toFixed(4)),
        matchedTokens: Array.from(matchedTokensSet),
        correctedFrom,
      });
    }

    const elapsedMs = performance.now() - start + (usedReplica ? 2.5 : 0);

    return {
      stat: {
        shardId: shard.shardId,
        label: shard.name,
        status,
        usedReplica,
        totalDocs: shard.docs.size,
        candidatesMatched: hits.length,
        latencyMs: Number(elapsedMs.toFixed(3)),
        topScore: Number(topScore.toFixed(3)),
      },
      hits,
    };
  }
}
