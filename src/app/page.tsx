"use client";

import React, { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { TopNav, type WorkbenchTab } from "@/components/layout/TopNav";
import { TelemetryStrip } from "@/components/layout/TelemetryStrip";
import {
  SearchWorkbench,
  type SearchFilters,
} from "@/components/search/SearchWorkbench";
import { ScoreWaterfallDrawer } from "@/components/search/ScoreWaterfallDrawer";
import { NaiveVsRankedView } from "@/components/compare/NaiveVsRankedView";
import { ShardTopologyView } from "@/components/shards/ShardTopologyView";
import { EvalLabView } from "@/components/eval/EvalLabView";
import {
  DEFAULT_RANKING_CONFIG,
  type EvalResponse,
  type RankingConfig,
  type SearchResponse,
  type SearchResultItem,
} from "@/types/search";

const DEFAULT_FILTERS: SearchFilters = {
  category: "",
  brand: "",
  maxPrice: 500,
  inStockOnly: false,
};

export default function ShardRankWorkbenchPage() {
  const [activeTab, setActiveTab] = useState<WorkbenchTab>("search");
  const [query, setQuery] = useState<string>("adiddas runing shos");
  const [filters, setFilters] = useState<SearchFilters>(DEFAULT_FILTERS);
  const [activeConfig, setActiveConfig] = useState<RankingConfig>(
    DEFAULT_RANKING_CONFIG
  );

  const [searchData, setSearchData] = useState<SearchResponse | null>(null);
  const [searchLoading, setSearchLoading] = useState<boolean>(true);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [selectedItem, setSelectedItem] = useState<SearchResultItem | null>(
    null
  );
  const [liveNdcg10, setLiveNdcg10] = useState<number | null>(null);

  const runSearch = useCallback(
    async (
      nextQuery?: string,
      nextFilters?: Partial<SearchFilters>,
      configOverride?: RankingConfig
    ) => {
      const q = nextQuery !== undefined ? nextQuery : query;
      const f = {
        ...filters,
        ...(nextFilters ?? {}),
      };
      const cfg = configOverride ?? activeConfig;

      setSearchLoading(true);
      setSearchError(null);

      try {
        const res = await fetch("/api/search", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            query: q,
            category: f.category || undefined,
            brand: f.brand || undefined,
            maxPrice: f.maxPrice < 500 ? f.maxPrice : undefined,
            inStockOnly: f.inStockOnly || undefined,
            limit: 24,
            includeNaiveCompare: true,
            config: cfg,
          }),
        });

        if (!res.ok) {
          const errBody = await res.json().catch(() => null);
          throw new Error(
            errBody?.error || `Search request failed (${res.status})`
          );
        }

        const data: SearchResponse = await res.json();
        setSearchData(data);
      } catch (err) {
        setSearchError(
          err instanceof Error ? err.message : "Failed to execute search"
        );
      } finally {
        setSearchLoading(false);
      }
    },
    [query, filters, activeConfig]
  );

  const refreshLiveNdcg = useCallback(async (cfg: RankingConfig) => {
    try {
      const res = await fetch("/api/eval", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ candidateConfig: cfg }),
      });
      if (!res.ok) return;
      const data: EvalResponse = await res.json();
      setLiveNdcg10(data.candidate.ndcg10);
    } catch {
      // Non-blocking telemetry update
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    (async () => {
      let initialCfg = DEFAULT_RANKING_CONFIG;
      try {
        const cfgRes = await fetch("/api/config", { cache: "no-store" });
        if (cfgRes.ok) {
          const cfgJson = await cfgRes.json();
          if (cfgJson && typeof cfgJson === "object") {
            initialCfg =
              "config" in cfgJson
                ? (cfgJson.config as RankingConfig)
                : "activeConfig" in cfgJson
                  ? (cfgJson.activeConfig as RankingConfig)
                  : (cfgJson as RankingConfig);
            if (mounted) setActiveConfig(initialCfg);
          }
        }
      } catch {
        // Fallback to DEFAULT_RANKING_CONFIG
      }

      if (!mounted) return;
      await Promise.all([
        runSearch("adiddas runing shos", DEFAULT_FILTERS, initialCfg),
        refreshLiveNdcg(initialCfg),
      ]);
    })();

    return () => {
      mounted = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const shardTelemetry = searchData?.shardTelemetry ?? [];
  const activeShardCount =
    shardTelemetry.length > 0
      ? shardTelemetry.filter((s) => s.status !== "offline").length
      : 4;

  const handleTabSearch = (q: string) => {
    setQuery(q);
    void runSearch(q, filters);
  };

  const handleConfigPromoted = (cfg: RankingConfig) => {
    setActiveConfig(cfg);
    void runSearch(query, filters, cfg);
    void refreshLiveNdcg(cfg);
  };

  const handleCatalogOrShardMutated = () => {
    void runSearch(query, filters, activeConfig);
  };

  return (
    <div className="min-h-screen bg-[#F7F5F0] text-[#111214]">
      <TopNav
        activeTab={activeTab}
        onTabChange={setActiveTab}
        activeShardCount={activeShardCount}
        totalShards={4}
        liveNdcg10={liveNdcg10}
      />

      <TelemetryStrip
        totalLatencyMs={searchData?.totalLatencyMs ?? 0}
        stageTimingsMs={
          searchData?.stageTimingsMs ?? {
            parse: 0,
            scatterGather: 0,
            stage2Coarse: 0,
            stage3Rerank: 0,
          }
        }
        shardTelemetry={shardTelemetry}
        totalMatched={searchData?.totalMatched ?? 0}
      />

      <main className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:py-8">
        {/* Compact Editorial Workbench Header */}
        <div className="mb-6 flex flex-col gap-3 border-b border-[#E4E1DA] pb-5 md:flex-row md:items-end md:justify-between">
          <div className="max-w-2xl">
            <p className="font-mono text-[11px] font-medium uppercase tracking-[0.16em] text-[#E84A27]">
              Distributed Catalog Search &amp; Relevance Engine
            </p>
            <h1 className="mt-1 font-serif text-3xl leading-[1.08] tracking-[-0.02em] text-[#111214] sm:text-[38px]">
              Sub-10ms scatter-gather retrieval,{" "}
              <span className="italic text-[#5C606A]">
                calibrated against spam &amp; typos.
              </span>
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs text-[#5C606A]">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E4E1DA] bg-[#FFFFFF] px-3 py-1 font-mono text-[11px] text-[#111214]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#0D9488]" />
              4-Shard Consistent Hash
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E4E1DA] bg-[#FFFFFF] px-3 py-1 font-mono text-[11px] text-[#111214]">
              3-Stage BM25F + Anti-Spam
            </span>
          </div>
        </div>

        <AnimatePresence mode="wait">
          {activeTab === "search" && (
            <motion.div
              key="tab-search"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            >
              <SearchWorkbench
                searchData={searchData}
                loading={searchLoading}
                error={searchError}
                query={query}
                onQueryChange={setQuery}
                onSearch={(q, f) => runSearch(q, f)}
                onSelectProduct={setSelectedItem}
                filters={filters}
                onFiltersChange={setFilters}
              />
            </motion.div>
          )}

          {activeTab === "compare" && (
            <motion.div
              key="tab-compare"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            >
              <NaiveVsRankedView
                searchData={searchData}
                query={query}
                onSearch={handleTabSearch}
                onSelectProduct={setSelectedItem}
              />
            </motion.div>
          )}

          {activeTab === "shards" && (
            <motion.div
              key="tab-shards"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            >
              <ShardTopologyView
                onCatalogMutated={handleCatalogOrShardMutated}
              />
            </motion.div>
          )}

          {activeTab === "eval" && (
            <motion.div
              key="tab-eval"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            >
              <EvalLabView
                activeConfig={activeConfig}
                onConfigPromoted={handleConfigPromoted}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      <ScoreWaterfallDrawer
        item={selectedItem}
        onClose={() => setSelectedItem(null)}
      />
    </div>
  );
}
