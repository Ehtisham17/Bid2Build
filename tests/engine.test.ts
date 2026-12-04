import assert from "node:assert/strict";
import { INITIAL_CATALOG } from "../src/data/catalog";
import { DistributedShardCluster, computeShardId } from "../src/engine/shardCluster";
import { executeSearch } from "../src/engine/ranker";
import { runAutomatedEval } from "../src/engine/evalRunner";
import {
  DEFAULT_RANKING_CONFIG,
  NAIVE_BASELINE_CONFIG,
} from "../src/types/search";

async function runTests() {
  const cluster = new DistributedShardCluster(INITIAL_CATALOG);

  // 1. Distributed 4-shard partitioning
  const topology = cluster.getTopology();
  assert.equal(topology.length, 4, "Cluster should have 4 shards");
  const totalDocs = topology.reduce((acc, s) => acc + s.docCount, 0);
  assert.equal(totalDocs, INITIAL_CATALOG.length, "All catalog docs indexed across shards");
  for (const s of topology) {
    assert.ok(s.docCount > 40, `Shard ${s.shardId} should hold balanced documents`);
  }

  // 2. Typo tolerance recovery ("adiddas runing shos" and "wntr wtrprof jcket")
  const typoSearch = await executeSearch(
    cluster,
    { query: "adiddas runing shos", includeNaiveCompare: true, limit: 10 },
    DEFAULT_RANKING_CONFIG
  );
  assert.equal(typoSearch.queryAnalysis.wasCorrected, true, "Should detect & correct typos");
  assert.ok(typoSearch.results.length >= 3, "Should recover relevant results on misspelled query");
  assert.equal(
    typoSearch.results[0].product.brand.toLowerCase(),
    "adidas",
    "Top result should be genuine Adidas product"
  );

  const zeroRecallTypo = await executeSearch(
    cluster,
    { query: "wntr wtrprof jcket", includeNaiveCompare: true, limit: 10 },
    DEFAULT_RANKING_CONFIG
  );
  assert.ok(zeroRecallTypo.results.length >= 3, "Typo tolerance should recover winter waterproof jackets");
  assert.equal(
    zeroRecallTypo.naiveResults.length,
    0,
    "Naive keyword search without typo tolerance should return 0 results on multi-typo query"
  );

  // 3. Anti-spam suppression ("best cheap adidas running shoes")
  const spamTrap = await executeSearch(
    cluster,
    { query: "best cheap adidas running shoes", includeNaiveCompare: true, limit: 10 },
    DEFAULT_RANKING_CONFIG
  );
  assert.ok(spamTrap.results.length >= 5, "Should return results for spam trap query");
  const top5SpamRanked = spamTrap.results.slice(0, 5).filter((r) => r.product.isSpam);
  const top5SpamNaive = spamTrap.naiveResults.slice(0, 5).filter((r) => r.product.isSpam);
  assert.equal(top5SpamRanked.length, 0, "ShardRank should suppress all spam from top 5");
  assert.ok(top5SpamNaive.length > 0, "Naive keyword search should fall for spam trap");

  // 4. Shard failover simulation (Primary offline -> Replica fallback, Both offline -> Graceful degradation)
  cluster.setShardFault(0, false, true);
  const replicaSearch = await executeSearch(
    cluster,
    { query: "sony wireless headphones", limit: 10 },
    DEFAULT_RANKING_CONFIG
  );
  const shard0Stat = replicaSearch.shardTelemetry.find((s) => s.shardId === 0);
  assert.equal(shard0Stat?.status, "degraded_replica");
  assert.equal(shard0Stat?.usedReplica, true);

  cluster.setShardFault(0, false, false);
  const offlineSearch = await executeSearch(
    cluster,
    { query: "sony wireless headphones", limit: 10 },
    DEFAULT_RANKING_CONFIG
  );
  assert.equal(
    offlineSearch.shardTelemetry.find((s) => s.shardId === 0)?.status,
    "offline"
  );
  cluster.setShardFault(0, true, true);

  // 5. Live catalog ingestion
  const newId = "prod-test-live-999";
  const expectedShard = computeShardId(newId);
  const added = cluster.addProduct({
    id: newId,
    sku: "LIVE-TEST-999",
    title: "Zephyr Titanium Ergonomic Split Keyboard",
    brand: "Zephyr",
    category: "Home & Desk",
    attributes: { layout: "split", wireless: "true" },
    description: "Low-profile mechanical split keyboard with silent tactile switches.",
    price: 229,
    rating: 4.9,
    reviewCount: 180,
    conversionRate: 0.14,
    salesVelocity: 90,
    stock: 20,
    sellerName: "Zephyr Official",
    sellerTrust: 0.96,
    isSpam: false,
    imageAccent: "#4F46E5",
    shardId: expectedShard,
    createdAtDaysAgo: 0,
  });
  assert.equal(added.shardId, expectedShard);
  const liveSearch = await executeSearch(
    cluster,
    { query: "zephyr split keyboard", limit: 5 },
    DEFAULT_RANKING_CONFIG
  );
  assert.equal(liveSearch.results[0]?.product.id, newId);

  // 6. Automated NDCG@10 evaluation
  const evalRes = await runAutomatedEval(
    cluster,
    NAIVE_BASELINE_CONFIG,
    DEFAULT_RANKING_CONFIG
  );
  assert.equal(evalRes.totalQueries, 20);
  assert.ok(
    evalRes.candidate.ndcg10 > evalRes.baseline.ndcg10 + 0.25,
    `Expected strong NDCG@10 lift, got ${evalRes.baseline.ndcg10} -> ${evalRes.candidate.ndcg10}`
  );
  assert.equal(evalRes.candidate.spamAt5Rate, 0, "Candidate should have 0% spam in top 5");
  assert.equal(evalRes.candidate.zeroResultRate, 0, "Candidate should have 0% zero-result rate");

  console.log("ALL ENGINE TESTS PASSED:", {
    totalDocs,
    baselineNdcg10: evalRes.baseline.ndcg10.toFixed(4),
    candidateNdcg10: evalRes.candidate.ndcg10.toFixed(4),
    spamAt5: `${(evalRes.baseline.spamAt5Rate * 100).toFixed(0)}% -> ${(evalRes.candidate.spamAt5Rate * 100).toFixed(0)}%`,
    zeroResult: `${(evalRes.baseline.zeroResultRate * 100).toFixed(0)}% -> ${(evalRes.candidate.zeroResultRate * 100).toFixed(0)}%`,
  });
}

runTests().catch((err) => {
  console.error("TEST FAILED:", err);
  process.exit(1);
});
