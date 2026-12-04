import { EVAL_SET } from "../data/evalSet";
import type {
  EvalMetrics,
  EvalQueryCase,
  EvalQueryDiff,
  EvalResponse,
  RankingConfig,
  SearchResponse,
} from "../types/search";
import { executeSearch } from "./ranker";
import type { DistributedShardCluster } from "./shardCluster";

function computeDcg(relevances: number[], k: number): number {
  let dcg = 0;
  const limit = Math.min(k, relevances.length);
  for (let i = 0; i < limit; i++) {
    const rel = relevances[i] ?? 0;
    if (rel > 0) {
      dcg += (Math.pow(2, rel) - 1) / Math.log2(i + 2);
    }
  }
  return dcg;
}

function computeIdcg(judgments: Record<string, 0 | 1 | 2 | 3>, k: number): number {
  const positives = Object.values(judgments)
    .filter((v) => v > 0)
    .sort((a, b) => b - a);
  return computeDcg(positives, k);
}

interface SingleQueryEval {
  ndcg5: number;
  ndcg10: number;
  rr: number;
  recall10: number;
  isZeroResult: boolean;
  spamInTop5: number;
  spamSlotRate: number;
  latencyMs: number;
  top1Title: string;
  correctedQuery: string;
}

function evaluateSingleResponse(
  evalCase: EvalQueryCase,
  resp: SearchResponse
): SingleQueryEval {
  const top10 = resp.results.slice(0, 10);
  const top5 = resp.results.slice(0, 5);
  const rels10 = top10.map((r) => evalCase.judgments[r.product.id] ?? 0);

  const idcg5 = computeIdcg(evalCase.judgments, 5);
  const idcg10 = computeIdcg(evalCase.judgments, 10);
  const dcg5 = computeDcg(rels10, 5);
  const dcg10 = computeDcg(rels10, 10);

  const ndcg5 = idcg5 > 0 ? dcg5 / idcg5 : 0;
  const ndcg10 = idcg10 > 0 ? dcg10 / idcg10 : 0;

  // Relevant threshold: grade >= 2 if present in judgments, else grade >= 1
  const hasStrongJudgments = Object.values(evalCase.judgments).some(
    (g) => g >= 2
  );
  const relThreshold = hasStrongJudgments ? 2 : 1;

  let rr = 0;
  for (let i = 0; i < top10.length; i++) {
    const grade = evalCase.judgments[top10[i].product.id] ?? 0;
    if (grade >= relThreshold) {
      rr = 1 / (i + 1);
      break;
    }
  }

  const relevantIds = Object.entries(evalCase.judgments)
    .filter(([, g]) => g >= relThreshold)
    .map(([id]) => id);
  const relevantSet = new Set(relevantIds);
  const hitsInTop10 = top10.filter((r) => relevantSet.has(r.product.id)).length;
  const recall10 =
    relevantIds.length > 0 ? hitsInTop10 / relevantIds.length : 0;

  const spamInTop5 = top5.filter((r) => r.product.isSpam).length;
  const spamSlotRate = top5.length > 0 ? spamInTop5 / top5.length : 0;

  return {
    ndcg5,
    ndcg10,
    rr,
    recall10,
    isZeroResult: resp.results.length === 0,
    spamInTop5,
    spamSlotRate,
    latencyMs: resp.totalLatencyMs,
    top1Title: resp.results[0]?.product.title ?? "(No results)",
    correctedQuery: resp.queryAnalysis.correctedQuery,
  };
}

function aggregateMetrics(evals: SingleQueryEval[]): EvalMetrics {
  const n = Math.max(1, evals.length);
  const sum = (fn: (e: SingleQueryEval) => number) =>
    evals.reduce((acc, e) => acc + fn(e), 0);

  const sortedLatencies = evals
    .map((e) => e.latencyMs)
    .sort((a, b) => a - b);
  const p95Idx = Math.min(
    sortedLatencies.length - 1,
    Math.max(0, Math.ceil(0.95 * sortedLatencies.length) - 1)
  );

  return {
    ndcg5: Number((sum((e) => e.ndcg5) / n).toFixed(4)),
    ndcg10: Number((sum((e) => e.ndcg10) / n).toFixed(4)),
    mrr: Number((sum((e) => e.rr) / n).toFixed(4)),
    recall10: Number((sum((e) => e.recall10) / n).toFixed(4)),
    zeroResultRate: Number(
      (sum((e) => (e.isZeroResult ? 1 : 0)) / n).toFixed(4)
    ),
    spamAt5Rate: Number((sum((e) => e.spamSlotRate) / n).toFixed(4)),
    p95LatencyMs: Number((sortedLatencies[p95Idx] ?? 0).toFixed(3)),
    avgLatencyMs: Number((sum((e) => e.latencyMs) / n).toFixed(3)),
  };
}

export async function runAutomatedEval(
  cluster: DistributedShardCluster,
  baselineConfig: RankingConfig,
  candidateConfig: RankingConfig
): Promise<EvalResponse> {
  const start = performance.now();

  const baselineEvals: SingleQueryEval[] = [];
  const candidateEvals: SingleQueryEval[] = [];
  const queryDiffs: EvalQueryDiff[] = [];

  for (const evalCase of EVAL_SET) {
    const [baseResp, candResp] = await Promise.all([
      executeSearch(
        cluster,
        { query: evalCase.query, limit: 10, includeNaiveCompare: false },
        baselineConfig
      ),
      executeSearch(
        cluster,
        { query: evalCase.query, limit: 10, includeNaiveCompare: false },
        candidateConfig
      ),
    ]);

    const baseEval = evaluateSingleResponse(evalCase, baseResp);
    const candEval = evaluateSingleResponse(evalCase, candResp);

    baselineEvals.push(baseEval);
    candidateEvals.push(candEval);

    queryDiffs.push({
      queryId: evalCase.id,
      query: evalCase.query,
      intentType: evalCase.intentType,
      description: evalCase.description,
      baselineNdcg10: Number(baseEval.ndcg10.toFixed(4)),
      candidateNdcg10: Number(candEval.ndcg10.toFixed(4)),
      deltaNdcg10: Number((candEval.ndcg10 - baseEval.ndcg10).toFixed(4)),
      baselineTop1Title: baseEval.top1Title,
      candidateTop1Title: candEval.top1Title,
      baselineSpamInTop5: baseEval.spamInTop5,
      candidateSpamInTop5: candEval.spamInTop5,
      correctedQuery: candEval.correctedQuery,
    });
  }

  const baseline = aggregateMetrics(baselineEvals);
  const candidate = aggregateMetrics(candidateEvals);

  const deltas: Record<keyof EvalMetrics, number> = {
    ndcg5: Number((candidate.ndcg5 - baseline.ndcg5).toFixed(4)),
    ndcg10: Number((candidate.ndcg10 - baseline.ndcg10).toFixed(4)),
    mrr: Number((candidate.mrr - baseline.mrr).toFixed(4)),
    recall10: Number((candidate.recall10 - baseline.recall10).toFixed(4)),
    zeroResultRate: Number(
      (candidate.zeroResultRate - baseline.zeroResultRate).toFixed(4)
    ),
    spamAt5Rate: Number(
      (candidate.spamAt5Rate - baseline.spamAt5Rate).toFixed(4)
    ),
    p95LatencyMs: Number(
      (candidate.p95LatencyMs - baseline.p95LatencyMs).toFixed(3)
    ),
    avgLatencyMs: Number(
      (candidate.avgLatencyMs - baseline.avgLatencyMs).toFixed(3)
    ),
  };

  return {
    baseline,
    candidate,
    deltas,
    queryDiffs,
    totalQueries: EVAL_SET.length,
    runTimeMs: Number((performance.now() - start).toFixed(2)),
  };
}
