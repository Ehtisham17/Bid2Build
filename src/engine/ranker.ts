import {
  NAIVE_BASELINE_CONFIG,
  type RankingConfig,
  type ScoreBreakdown,
  type SearchRequestPayload,
  type SearchResponse,
  type SearchResultItem,
} from "../types/search";
import {
  SHARD_COUNT,
  type DistributedShardCluster,
  type ShardCandidateHit,
  type ShardQueryTerm,
  type ShardSynonymTerm,
} from "./shardCluster";
import { detectSpamSignals } from "./spamDetector";
import { isStopword, stemToken, tokenize } from "./tokenizer";
import { analyzeQuery } from "./typoCorrector";

/**
 * Computes the lower bound of the Wilson score confidence interval (95% CI, z=1.96)
 * for a 1..5 star product rating mapped to p in [0, 1].
 */
function computeWilsonRating(rating: number, reviewCount: number): number {
  if (reviewCount <= 0) return 0;
  const p = Math.min(1, Math.max(0, (rating - 1) / 4));
  const z = 1.96;
  const z2 = z * z;
  const n = reviewCount;
  const numerator =
    p +
    z2 / (2 * n) -
    z * Math.sqrt((p * (1 - p) + z2 / (4 * n)) / n);
  const denominator = 1 + z2 / n;
  return Math.max(0, numerator / denominator);
}

interface ScoredCandidate {
  hit: ShardCandidateHit;
  breakdown: ScoreBreakdown;
}

export async function executeSearch(
  cluster: DistributedShardCluster,
  payload: SearchRequestPayload,
  config: RankingConfig
): Promise<SearchResponse> {
  const totalStart = performance.now();
  const effectiveConfig: RankingConfig = payload.config
    ? { ...config, ...payload.config }
    : { ...config };

  const limit = Math.min(100, Math.max(1, payload.limit ?? 20));
  const rawQuery = payload.query ?? "";

  // 1. Parse & Query Analysis
  const vocab = cluster.getVocabIndex();
  const queryAnalysis = analyzeQuery(rawQuery, vocab, {
    enableTypoTolerance: effectiveConfig.enableTypoTolerance,
    enableSynonymExpansion: effectiveConfig.enableSynonymExpansion,
  });

  const queryTerms: ShardQueryTerm[] = [];
  const seenStemmed = new Set<string>();

  for (const corr of queryAnalysis.corrections) {
    if (!corr.corrected || isStopword(corr.corrected)) continue;
    const normalizedCorr = corr.corrected === "usbc" ? "usb-c" : corr.corrected;
    const stemmed = stemToken(normalizedCorr);
    if (!stemmed || seenStemmed.has(stemmed)) continue;
    seenStemmed.add(stemmed);

    queryTerms.push({
      raw: corr.original,
      stemmed,
      wasCorrected: corr.editDistance > 0 && corr.corrected !== corr.original,
      editDistance: corr.editDistance,
    });

    if (normalizedCorr.includes("-")) {
      for (const sub of normalizedCorr.split("-")) {
        if (sub.length >= 2 && !isStopword(sub)) {
          const subStem = stemToken(sub);
          if (subStem && !seenStemmed.has(subStem)) {
            seenStemmed.add(subStem);
            queryTerms.push({
              raw: corr.original,
              stemmed: subStem,
              wasCorrected: corr.editDistance > 0,
              editDistance: corr.editDistance,
            });
          }
        }
      }
    }
  }

  const synonymTerms: ShardSynonymTerm[] = [];
  const seenSynStems = new Set<string>();
  if (effectiveConfig.enableSynonymExpansion) {
    for (const [source, synList] of Object.entries(
      queryAnalysis.expandedSynonyms
    )) {
      for (const synWord of synList) {
        for (const synStem of tokenize(synWord, { splitHyphens: true })) {
          if (seenStemmed.has(synStem) || seenSynStems.has(synStem)) continue;
          seenSynStems.add(synStem);
          synonymTerms.push({ stemmed: synStem, source });
        }
      }
    }
  }

  const isBrowseQuery = queryTerms.length === 0 && synonymTerms.length === 0;

  // 2. Stage 1: Scatter-Gather across all 4 shards
  const scatterStart = performance.now();
  const shardPromises = Array.from({ length: SHARD_COUNT }, (_, shardId) =>
    cluster.queryShard(shardId, {
      terms: queryTerms,
      synonyms: synonymTerms,
      detectedAttributes: queryAnalysis.detectedAttributes,
      filters: {
        category: payload.category,
        brand: payload.brand,
        maxPrice: payload.maxPrice,
        inStockOnly: payload.inStockOnly,
      },
    })
  );
  const shardResponses = await Promise.all(shardPromises);
  const scatterGatherMs = Number((performance.now() - scatterStart).toFixed(3));

  const shardTelemetry = shardResponses.map((r) => r.stat);
  const allHits: ShardCandidateHit[] = shardResponses.flatMap((r) => r.hits);

  // Build facets over all query-matched items before category/brand slicing
  const categoryCounts = new Map<string, number>();
  const brandCounts = new Map<string, number>();
  for (const hit of allHits) {
    categoryCounts.set(
      hit.product.category,
      (categoryCounts.get(hit.product.category) ?? 0) + 1
    );
    brandCounts.set(
      hit.product.brand,
      (brandCounts.get(hit.product.brand) ?? 0) + 1
    );
  }

  const facets = {
    categories: Array.from(categoryCounts.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
    brands: Array.from(brandCounts.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
  };

  // Apply category and brand filters
  const filteredHits = allHits.filter((hit) => {
    if (
      payload.category &&
      payload.category !== "all" &&
      hit.product.category.toLowerCase() !== payload.category.toLowerCase()
    ) {
      return false;
    }
    if (
      payload.brand &&
      payload.brand !== "all" &&
      hit.product.brand.toLowerCase() !== payload.brand.toLowerCase()
    ) {
      return false;
    }
    return true;
  });

  // 3. Stage 2: Coarse Quality & Anti-Spam Scoring
  const stage2Start = performance.now();
  const stage2Candidates: ScoredCandidate[] = filteredHits.map((hit) => {
    const rawLexical =
      hit.bm25Title * 2.4 +
      hit.bm25Brand * 1.9 +
      hit.bm25Attributes * 1.5 +
      hit.bm25Description * 0.7;

    const fuzzyPart = effectiveConfig.fuzzyWeight * hit.fuzzyBoost;
    const synonymPart = effectiveConfig.enableSynonymExpansion
      ? hit.synonymBoost
      : 0;

    const stage1RecallScore = Number(
      (
        effectiveConfig.lexicalWeight * rawLexical +
        fuzzyPart +
        synonymPart
      ).toFixed(4)
    );

    if (!effectiveConfig.enableMultiStage) {
      const browseTiebreak = isBrowseQuery ? hit.product.salesVelocity * 0.01 : 0;
      const stage2QualityScore = Number(
        (stage1RecallScore + browseTiebreak).toFixed(4)
      );
      const breakdown: ScoreBreakdown = {
        stage1RecallScore,
        bm25Title: hit.bm25Title,
        bm25Brand: hit.bm25Brand,
        bm25Attributes: hit.bm25Attributes,
        bm25Description: hit.bm25Description,
        fuzzyBoost: Number(fuzzyPart.toFixed(4)),
        synonymBoost: Number(synonymPart.toFixed(4)),
        stage2QualityScore,
        conversionSignal: 0,
        wilsonRatingSignal: 0,
        trustSignal: 0,
        spamPenalty: 0,
        spamFlags: [],
        stage3FinalScore: stage2QualityScore,
        freshnessBoost: 0,
        diversityAdjustment: 0,
        matchedTokens: hit.matchedTokens,
        correctedFrom:
          Object.keys(hit.correctedFrom).length > 0
            ? hit.correctedFrom
            : undefined,
      };
      return { hit, breakdown };
    }

    const wilsonRatingSignal = Number(
      (
        computeWilsonRating(hit.product.rating, hit.product.reviewCount) * 1.6
      ).toFixed(4)
    );
    const conversionSignal = Number(
      (
        Math.min(1, hit.product.conversionRate / 0.12) *
        effectiveConfig.conversionWeight *
        2.0
      ).toFixed(4)
    );
    const trustSignal = Number(
      (hit.product.sellerTrust * effectiveConfig.trustWeight * 2.0).toFixed(4)
    );

    const spamAnalysis = detectSpamSignals(hit.product);
    // Scale spam penalty with both raw spam severity and stuffed Stage-1 recall
    // so keyword-stuffed spam listings cannot outrank genuine items via BM25 inflation.
    const spamPenalty = Number(
      (
        spamAnalysis.penalty *
        effectiveConfig.spamPenaltyWeight *
        (1 + stage1RecallScore * 0.14)
      ).toFixed(4)
    );
    const stockPenalty = hit.product.stock > 0 ? 0 : -1.5;

    const stage2QualityScore = Number(
      (
        stage1RecallScore +
        wilsonRatingSignal +
        conversionSignal +
        trustSignal -
        spamPenalty +
        stockPenalty
      ).toFixed(4)
    );

    const breakdown: ScoreBreakdown = {
      stage1RecallScore,
      bm25Title: hit.bm25Title,
      bm25Brand: hit.bm25Brand,
      bm25Attributes: hit.bm25Attributes,
      bm25Description: hit.bm25Description,
      fuzzyBoost: Number(fuzzyPart.toFixed(4)),
      synonymBoost: Number(synonymPart.toFixed(4)),
      stage2QualityScore,
      conversionSignal,
      wilsonRatingSignal,
      trustSignal,
      spamPenalty,
      spamFlags: spamAnalysis.flags,
      stage3FinalScore: stage2QualityScore,
      freshnessBoost: 0,
      diversityAdjustment: 0,
      matchedTokens: hit.matchedTokens,
      correctedFrom:
        Object.keys(hit.correctedFrom).length > 0
          ? hit.correctedFrom
          : undefined,
    };

    return { hit, breakdown };
  });

  stage2Candidates.sort((a, b) => {
    if (b.breakdown.stage2QualityScore !== a.breakdown.stage2QualityScore) {
      return b.breakdown.stage2QualityScore - a.breakdown.stage2QualityScore;
    }
    if (b.hit.product.salesVelocity !== a.hit.product.salesVelocity) {
      return b.hit.product.salesVelocity - a.hit.product.salesVelocity;
    }
    return a.hit.product.id.localeCompare(b.hit.product.id);
  });
  const stage2CoarseMs = Number((performance.now() - stage2Start).toFixed(3));

  // 4. Stage 3: Rerank, Freshness & Brand Diversity
  const stage3Start = performance.now();
  const rerankPoolSize = Math.max(limit * 3, 80);
  const rerankPool = stage2Candidates.slice(0, rerankPoolSize);

  for (const item of rerankPool) {
    const freshnessBoost = effectiveConfig.enableMultiStage
      ? Number(
          (
            Math.exp(-item.hit.product.createdAtDaysAgo / 90) *
            effectiveConfig.freshnessWeight *
            1.2
          ).toFixed(4)
        )
      : 0;
    item.breakdown.freshnessBoost = freshnessBoost;
    item.breakdown.stage3FinalScore = Number(
      (item.breakdown.stage2QualityScore + freshnessBoost).toFixed(4)
    );
  }

  rerankPool.sort((a, b) => {
    if (b.breakdown.stage3FinalScore !== a.breakdown.stage3FinalScore) {
      return b.breakdown.stage3FinalScore - a.breakdown.stage3FinalScore;
    }
    return a.hit.product.id.localeCompare(b.hit.product.id);
  });

  // Apply brand diversity cap across top candidates
  const diversityCap = Math.max(1, effectiveConfig.diversityCap);
  const seenBrandCount = new Map<string, number>();

  for (const item of rerankPool) {
    const brandKey = item.hit.product.brand.toLowerCase();
    const prevCount = seenBrandCount.get(brandKey) ?? 0;
    seenBrandCount.set(brandKey, prevCount + 1);

    if (prevCount >= diversityCap) {
      const overflow = prevCount - diversityCap + 1;
      const diversityAdjustment = Number((-2.75 * overflow).toFixed(4));
      item.breakdown.diversityAdjustment = diversityAdjustment;
      item.breakdown.stage3FinalScore = Number(
        (
          item.breakdown.stage2QualityScore +
          item.breakdown.freshnessBoost +
          diversityAdjustment
        ).toFixed(4)
      );
    }
  }

  rerankPool.sort((a, b) => {
    if (b.breakdown.stage3FinalScore !== a.breakdown.stage3FinalScore) {
      return b.breakdown.stage3FinalScore - a.breakdown.stage3FinalScore;
    }
    if (b.breakdown.stage2QualityScore !== a.breakdown.stage2QualityScore) {
      return b.breakdown.stage2QualityScore - a.breakdown.stage2QualityScore;
    }
    return a.hit.product.id.localeCompare(b.hit.product.id);
  });

  const stage3RerankMs = Number((performance.now() - stage3Start).toFixed(3));
  const totalMatched = filteredHits.length;

  const finalSlice = rerankPool.slice(0, limit);
  const results: SearchResultItem[] = finalSlice.map((item, index) => ({
    product: item.hit.product,
    rank: index + 1,
    breakdown: item.breakdown,
  }));

  // 5. Optional Naive Baseline Comparison
  let naiveResults: SearchResultItem[] = [];
  if (payload.includeNaiveCompare !== false) {
    const naiveResp = await executeSearch(
      cluster,
      {
        query: payload.query,
        category: payload.category,
        brand: payload.brand,
        maxPrice: payload.maxPrice,
        inStockOnly: payload.inStockOnly,
        limit: Math.max(limit, 60),
        includeNaiveCompare: false,
      },
      NAIVE_BASELINE_CONFIG
    );

    const naiveRankMap = new Map<string, number>();
    for (const nr of naiveResp.results) {
      naiveRankMap.set(nr.product.id, nr.rank);
    }

    for (const res of results) {
      res.naiveRank = naiveRankMap.get(res.product.id) ?? null;
    }

    naiveResults = naiveResp.results.slice(0, limit);
  }

  const totalLatencyMs = Number((performance.now() - totalStart).toFixed(3));

  return {
    results,
    naiveResults,
    totalMatched,
    queryAnalysis,
    shardTelemetry,
    totalLatencyMs,
    stageTimingsMs: {
      parse: queryAnalysis.parseTimeMs,
      scatterGather: scatterGatherMs,
      stage2Coarse: stage2CoarseMs,
      stage3Rerank: stage3RerankMs,
    },
    facets,
    activeConfig: effectiveConfig,
  };
}
