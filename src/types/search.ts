export type ProductCategory =
  | "Running & Footwear"
  | "Audio & Tech"
  | "Outerwear & Apparel"
  | "Home & Desk"
  | "Mobile Accessories";

export interface Product {
  id: string;
  sku: string;
  title: string;
  brand: string;
  category: ProductCategory;
  attributes: Record<string, string>;
  description: string;
  price: number;
  originalPrice?: number;
  rating: number;
  reviewCount: number;
  conversionRate: number;
  salesVelocity: number;
  stock: number;
  sellerName: string;
  sellerTrust: number;
  isSpam: boolean;
  spamReason?: string;
  imageAccent: string;
  shardId: number;
  createdAtDaysAgo: number;
}

export interface RankingConfig {
  lexicalWeight: number;
  fuzzyWeight: number;
  conversionWeight: number;
  trustWeight: number;
  spamPenaltyWeight: number;
  freshnessWeight: number;
  diversityCap: number;
  enableTypoTolerance: boolean;
  enableSynonymExpansion: boolean;
  enableMultiStage: boolean;
}

export const DEFAULT_RANKING_CONFIG: RankingConfig = {
  lexicalWeight: 1.0,
  fuzzyWeight: 0.85,
  conversionWeight: 0.95,
  trustWeight: 0.9,
  spamPenaltyWeight: 2.1,
  freshnessWeight: 0.25,
  diversityCap: 3,
  enableTypoTolerance: true,
  enableSynonymExpansion: true,
  enableMultiStage: true,
};

export const NAIVE_BASELINE_CONFIG: RankingConfig = {
  lexicalWeight: 1.4,
  fuzzyWeight: 0,
  conversionWeight: 0,
  trustWeight: 0,
  spamPenaltyWeight: 0,
  freshnessWeight: 0,
  diversityCap: 20,
  enableTypoTolerance: false,
  enableSynonymExpansion: false,
  enableMultiStage: false,
};

export interface ScoreBreakdown {
  stage1RecallScore: number;
  bm25Title: number;
  bm25Brand: number;
  bm25Attributes: number;
  bm25Description: number;
  fuzzyBoost: number;
  synonymBoost: number;
  stage2QualityScore: number;
  conversionSignal: number;
  wilsonRatingSignal: number;
  trustSignal: number;
  spamPenalty: number;
  spamFlags: string[];
  stage3FinalScore: number;
  freshnessBoost: number;
  diversityAdjustment: number;
  matchedTokens: string[];
  correctedFrom?: Record<string, string>;
}

export interface SearchResultItem {
  product: Product;
  rank: number;
  naiveRank?: number | null;
  breakdown: ScoreBreakdown;
}

export interface TokenCorrection {
  original: string;
  corrected: string;
  editDistance: number;
  method: "exact" | "damerau-levenshtein" | "phonetic" | "ngram";
}

export interface QueryAnalysis {
  rawQuery: string;
  normalizedQuery: string;
  correctedQuery: string;
  wasCorrected: boolean;
  corrections: TokenCorrection[];
  expandedSynonyms: Record<string, string[]>;
  detectedAttributes: Record<string, string>;
  parseTimeMs: number;
}

export type ShardStatus = "healthy" | "degraded_replica" | "offline";

export interface ShardExecutionStat {
  shardId: number;
  label: string;
  status: ShardStatus;
  usedReplica: boolean;
  totalDocs: number;
  candidatesMatched: number;
  latencyMs: number;
  topScore: number;
}

export interface SearchRequestPayload {
  query: string;
  category?: string;
  brand?: string;
  maxPrice?: number;
  inStockOnly?: boolean;
  limit?: number;
  includeNaiveCompare?: boolean;
  config?: Partial<RankingConfig>;
}

export interface SearchResponse {
  results: SearchResultItem[];
  naiveResults: SearchResultItem[];
  totalMatched: number;
  queryAnalysis: QueryAnalysis;
  shardTelemetry: ShardExecutionStat[];
  totalLatencyMs: number;
  stageTimingsMs: {
    parse: number;
    scatterGather: number;
    stage2Coarse: number;
    stage3Rerank: number;
  };
  facets: {
    categories: { name: string; count: number }[];
    brands: { name: string; count: number }[];
  };
  activeConfig: RankingConfig;
}

export type EvalIntentType = "typo" | "vague" | "brand" | "spam_trap" | "attribute";

export interface EvalQueryCase {
  id: string;
  query: string;
  intentType: EvalIntentType;
  description: string;
  judgments: Record<string, 0 | 1 | 2 | 3>;
}

export interface EvalMetrics {
  ndcg5: number;
  ndcg10: number;
  mrr: number;
  recall10: number;
  zeroResultRate: number;
  spamAt5Rate: number;
  p95LatencyMs: number;
  avgLatencyMs: number;
}

export interface EvalQueryDiff {
  queryId: string;
  query: string;
  intentType: EvalIntentType;
  description: string;
  baselineNdcg10: number;
  candidateNdcg10: number;
  deltaNdcg10: number;
  baselineTop1Title: string;
  candidateTop1Title: string;
  baselineSpamInTop5: number;
  candidateSpamInTop5: number;
  correctedQuery: string;
}

export interface EvalResponse {
  baseline: EvalMetrics;
  candidate: EvalMetrics;
  deltas: Record<keyof EvalMetrics, number>;
  queryDiffs: EvalQueryDiff[];
  totalQueries: number;
  runTimeMs: number;
}

export interface ShardTopologyInfo {
  shardId: number;
  name: string;
  status: ShardStatus;
  primaryOnline: boolean;
  replicaOnline: boolean;
  docCount: number;
  vocabSize: number;
  spamCount: number;
  categories: Record<string, number>;
}
