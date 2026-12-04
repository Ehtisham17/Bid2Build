# ShardRank — Distributed E-Commerce Search & Relevance Optimization Engine

**ShardRank** is a distributed product search engine and relevance workbench featuring 4-shard consistent-hash partitioning, typo-tolerant query understanding, a 3-stage multi-stage ranker with anti-spam suppression, and an automated NDCG/MRR evaluation harness.

## Architecture Overview

- **Distributed Shard Cluster (`src/engine/shardCluster.ts`)**: Partitions 260 messy marketplace SKUs across 4 shards (`Shard 0`–`Shard 3`) using FNV-1a consistent hashing. Each shard maintains independent fielded inverted indices (`title`, `brand`, `attributes`, `description`) and supports async scatter-gather queries plus primary-to-replica failover simulation.
- **Typo Tolerance & Query Understanding (`src/engine/typoCorrector.ts`, `src/engine/tokenizer.ts`)**: Combines Damerau-Levenshtein edit distance, phonetic consonant skeleton matching, character bigram Jaccard similarity, synonym expansion, and structured attribute extraction.
- **3-Stage Multi-Stage Ranker (`src/engine/ranker.ts`, `src/engine/spamDetector.ts`)**:
  1. **Stage 1 (Recall)**: Parallel scatter-gather BM25F + fuzzy + synonym retrieval across shards.
  2. **Stage 2 (Coarse Quality & Anti-Spam)**: Wilson rating confidence, conversion rate, seller trust, and multi-signal spam penalty (token repetition, multi-brand stuffing, promo buzzword density, trust/CVR anomalies).
  3. **Stage 3 (Tunable Re-Ranker)**: Configurable weights, freshness lift, and brand diversity cap (`diversityCap`).
- **Automated Evaluation Lab (`src/engine/evalRunner.ts`, `src/data/evalSet.ts`)**: Evaluates 20 golden queries across `typo`, `vague`, `brand`, `spam_trap`, and `attribute` intents on `NDCG@5`, `NDCG@10`, `MRR`, `Recall@10`, `Zero-Result Rate`, `Spam@5 Rate`, and `P95 Latency`.

## API Endpoints

- `POST /api/search` — Execute distributed scatter-gather search + optional naive baseline comparison
- `POST /api/eval` — Run 20-query automated relevance evaluation (`baselineConfig` vs `candidateConfig`)
- `GET /api/shards` & `POST /api/shards` — Inspect shard topology and inject primary/replica faults
- `GET /api/catalog` & `POST /api/catalog` — Browse catalog or ingest new SKUs live into consistent-hashed shards
- `GET /api/config` & `POST /api/config` — Read or promote production `RankingConfig`

## Local Development & Verification

```bash
npm install
npm run typecheck
npm run test
npm run build
npm run dev
```

## 3-Minute Judge Demo Flow

1. **Search Workbench**: Observe `"adiddas runing shos"` auto-corrected across 4 shards (`S0`–`S3`), click **Inspect Score** to view the 3-stage score waterfall.
2. **A/B Diff**: Run `"best cheap adidas running shoes"` to compare Naive BM25 (5/5 spam traps at top) vs ShardRank (0/5 spam, verified Adidas #1).
3. **Shard Topology**: Toggle Shard 0 Primary Offline to trigger automatic Replica Failover, or inject a live spam SKU and search for it.
4. **Offline Eval**: Tune ranking weights, run the 20-query benchmark (`NDCG@10: 0.477 -> 0.845`, `Spam@5: 28% -> 0%`), and promote config to production.
