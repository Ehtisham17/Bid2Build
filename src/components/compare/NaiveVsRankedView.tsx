"use client";

import React from "react";
import { motion } from "motion/react";
import {
  AlertTriangle,
  ShieldCheck,
  Sparkles,
  ArrowUpRight,
  Ban,
  CheckCircle2,
  Star,
  ArrowRight,
} from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import type { SearchResponse, SearchResultItem } from "@/types/search";

export interface NaiveVsRankedViewProps {
  searchData: SearchResponse | null;
  query: string;
  onSearch: (q: string) => void;
  onSelectProduct: (item: SearchResultItem) => void;
}

const CONTRAST_QUERIES: {
  query: string;
  label: string;
  summary: string;
}[] = [
  {
    query: "adiddas runing shos",
    label: "Typo Zero-Recall",
    summary: "Naive BM25 returns 0 hits; ShardRank repairs 3 tokens",
  },
  {
    query: "best cheap adidas running shoes",
    label: "Spam Trap Hijack",
    summary: "Keyword-stuffed fakes hijack #1/#2 in naive BM25",
  },
  {
    query: "apple iphone fast charger best top",
    label: "Accessory Spam Flood",
    summary: "Trust & conversion gate suppresses low-quality traps",
  },
];

export function NaiveVsRankedView({
  searchData,
  query,
  onSearch,
  onSelectProduct,
}: NaiveVsRankedViewProps) {
  const naiveResults = searchData?.naiveResults ?? [];
  const rankedResults = searchData?.results ?? [];
  const qa = searchData?.queryAnalysis;

  const naiveTop5 = naiveResults.slice(0, 5);
  const rankedTop5 = rankedResults.slice(0, 5);

  const naiveSpamInTop5 = naiveTop5.filter((r) => r.product.isSpam).length;
  const rankedSpamInTop5 = rankedTop5.filter((r) => r.product.isSpam).length;
  const spamSuppressed = naiveSpamInTop5 > rankedSpamInTop5;
  const naiveZeroRecall =
    Boolean(searchData) && naiveResults.length === 0 && rankedResults.length > 0;

  return (
    <div className="space-y-6">
      {/* Header & Quick Contrast Query Switcher */}
      <Card className="p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1">
            <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[#E84A27]">
              Head-to-Head Relevance Diagnostic
            </span>
            <h2 className="font-serif text-2xl font-medium text-[#111214]">
              Naive Keyword BM25 vs. ShardRank 3-Stage Engine
            </h2>
            <p className="text-xs text-[#52555D]">
              Active query:{" "}
              <span className="rounded border border-[#E4E1DA] bg-[#F7F5F0] px-2 py-0.5 font-mono font-semibold text-[#111214]">
                &ldquo;{query || "—"}&rdquo;
              </span>
              {qa?.wasCorrected && (
                <span className="ml-2 inline-flex items-center gap-1 font-mono text-[#0D9488]">
                  <ArrowRight className="h-3 w-3" />
                  &ldquo;{qa.correctedQuery}&rdquo;
                </span>
              )}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {CONTRAST_QUERIES.map((preset) => {
              const active =
                query.trim().toLowerCase() === preset.query.toLowerCase();
              return (
                <button
                  key={preset.query}
                  type="button"
                  onClick={() => onSearch(preset.query)}
                  title={preset.summary}
                  className={`flex flex-col items-start rounded-lg border px-3 py-2 text-left transition-all ${
                    active
                      ? "border-[#E84A27] bg-[#E84A27]/10"
                      : "border-[#E4E1DA] bg-[#F7F5F0]/70 hover:border-[#111214]/40 hover:bg-white"
                  }`}
                >
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-[#E84A27]">
                    {preset.label}
                  </span>
                  <span className="font-mono text-xs font-medium text-[#111214]">
                    &ldquo;{preset.query}&rdquo;
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Contrast Diagnostic Verdict Strip */}
        {searchData && (
          <div className="mt-4 grid grid-cols-1 gap-3 border-t border-[#E4E1DA] pt-4 sm:grid-cols-3">
            <div className="rounded-lg border border-[#E4E1DA] bg-[#F7F5F0]/60 px-3.5 py-2.5">
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-[#6B7280]">
                Naive Top-5 Spam Count
              </span>
              <span
                className={`font-mono tabular-nums text-lg font-bold ${
                  naiveSpamInTop5 > 0 ? "text-[#DC2626]" : "text-[#111214]"
                }`}
              >
                {naiveSpamInTop5} / {Math.min(5, naiveResults.length)}
              </span>
            </div>
            <div className="rounded-lg border border-[#E4E1DA] bg-[#F7F5F0]/60 px-3.5 py-2.5">
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-[#6B7280]">
                ShardRank Top-5 Spam Count
              </span>
              <span className="font-mono tabular-nums text-lg font-bold text-[#0D9488]">
                {rankedSpamInTop5} / {Math.min(5, rankedResults.length)}
              </span>
            </div>
            <div className="rounded-lg border border-[#E4E1DA] bg-[#F7F5F0]/60 px-3.5 py-2.5">
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-[#6B7280]">
                Engine Verdict
              </span>
              <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                {naiveZeroRecall && (
                  <Badge variant="emerald">TYPO RECOVERED</Badge>
                )}
                {spamSuppressed && (
                  <Badge variant="emerald">SPAM SUPPRESSED</Badge>
                )}
                {!naiveZeroRecall && !spamSuppressed && (
                  <Badge variant="default">QUALITY RE-RANKED</Badge>
                )}
              </div>
            </div>
          </div>
        )}
      </Card>

      {/* Two-Column Split Comparison */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* LEFT: Naive Keyword Search (BM25 Only) */}
        <Card className="overflow-hidden border-[#DC2626]/25">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E4E1DA] bg-[#111214] px-5 py-3.5 text-white">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-[#E84A27]" />
              <div>
                <h3 className="text-sm font-semibold">
                  Naive Keyword Search (BM25 Only)
                </h3>
                <p className="text-[11px] text-white/65">
                  No typo tolerance · No trust gate · Vulnerable to keyword stuffing
                </p>
              </div>
            </div>
            <Badge variant="crimson" className="font-mono tabular-nums">
              {naiveResults.length} results
            </Badge>
          </div>

          <div className="space-y-3 p-4">
            {naiveZeroRecall ? (
              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                className="rounded-xl border border-[#DC2626]/40 bg-[#DC2626]/[0.04] p-6 text-center"
              >
                <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-[#DC2626]/10 text-[#DC2626]">
                  <Ban className="h-5 w-5" />
                </div>
                <h4 className="mt-3 font-serif text-lg font-medium text-[#DC2626]">
                  0 Results Returned — Zero-Recall Failure
                </h4>
                <p className="mx-auto mt-1.5 max-w-sm text-xs leading-relaxed text-[#7F1D1D]">
                  Single-stage exact BM25 failed to match raw misspelled tokens in{" "}
                  <span className="font-mono font-semibold">
                    &ldquo;{query}&rdquo;
                  </span>
                  . Shoppers see a dead-end empty catalog page.
                </p>
              </motion.div>
            ) : naiveResults.length === 0 ? (
              <div className="rounded-lg border border-dashed border-[#E4E1DA] p-6 text-center text-xs text-[#6B7280]">
                Run a query above to inspect Naive BM25 behavior.
              </div>
            ) : (
              naiveResults.slice(0, 8).map((item) => {
                const { product, breakdown } = item;
                const isTopSpam = product.isSpam && item.rank <= 2;

                return (
                  <div
                    key={`naive-${product.id}`}
                    onClick={() => onSelectProduct(item)}
                    className={`cursor-pointer rounded-xl border p-3.5 transition-all hover:shadow-sm ${
                      product.isSpam
                        ? "border-[#DC2626]/50 bg-[#DC2626]/[0.05]"
                        : "border-[#E4E1DA] bg-white hover:border-[#111214]/30"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge
                            variant={product.isSpam ? "crimson" : "dark"}
                            className="font-mono tabular-nums"
                          >
                            #{item.rank}
                          </Badge>
                          {product.isSpam && (
                            <Badge variant="crimson">
                              {isTopSpam ? "SPAM TRAP @ TOP" : "SPAM TRAP"}
                            </Badge>
                          )}
                          <span className="font-mono text-[11px] uppercase text-[#6B7280]">
                            {product.brand} · S{product.shardId}
                          </span>
                        </div>

                        <p className="line-clamp-2 text-sm font-semibold text-[#111214]">
                          {product.title}
                        </p>

                        {product.isSpam && (
                          <p className="text-[11px] font-medium text-[#DC2626]">
                            {product.spamReason ||
                              breakdown.spamFlags.join(" · ") ||
                              "Keyword-stuffed title inflated raw BM25 term frequency"}
                          </p>
                        )}
                      </div>

                      <div className="shrink-0 text-right">
                        <div className="font-mono tabular-nums text-sm font-bold text-[#111214]">
                          ${product.price.toFixed(2)}
                        </div>
                        <div className="mt-1 flex items-center justify-end gap-1 font-mono tabular-nums text-[11px] text-[#6B7280]">
                          <Star className="h-3 w-3 fill-[#D97706] text-[#D97706]" />
                          <span>{product.rating.toFixed(1)}</span>
                        </div>
                        <div
                          className={`mt-1 font-mono tabular-nums text-[11px] font-semibold ${
                            product.sellerTrust < 0.55
                              ? "text-[#DC2626]"
                              : "text-[#6B7280]"
                          }`}
                        >
                          Trust {Math.round(product.sellerTrust * 100)}%
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </Card>

        {/* RIGHT: ShardRank Multi-Stage Engine */}
        <Card className="overflow-hidden border-[#0D9488]/30">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E4E1DA] bg-[#0D9488] px-5 py-3.5 text-white">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-white" />
              <div>
                <h3 className="text-sm font-semibold">
                  ShardRank Multi-Stage Engine
                </h3>
                <p className="text-[11px] text-white/80">
                  Damerau-Levenshtein repair · Wilson trust gate · Diversity cap
                </p>
              </div>
            </div>
            <Badge variant="dark" className="font-mono tabular-nums">
              {rankedResults.length} ranked ·{" "}
              {searchData ? `${searchData.totalLatencyMs.toFixed(1)}ms` : "—"}
            </Badge>
          </div>

          <div className="space-y-3 p-4">
            {/* Emerald Summary Banner */}
            {(spamSuppressed || qa?.wasCorrected) && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#0D9488]/35 bg-[#0D9488]/[0.07] px-3.5 py-2.5 text-xs text-[#0F766E]">
                <div className="flex items-center gap-2 font-medium">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-[#0D9488]" />
                  <span>
                    {spamSuppressed &&
                      `SPAM SUPPRESSED · Demoted ${
                        naiveSpamInTop5 - rankedSpamInTop5
                      } spam trap(s) out of Top 5`}
                    {spamSuppressed && qa?.wasCorrected ? " · " : ""}
                    {qa?.wasCorrected &&
                      `Corrected query to "${qa.correctedQuery}"`}
                  </span>
                </div>
                <Badge variant="emerald">VERIFIED</Badge>
              </div>
            )}

            {rankedResults.length === 0 ? (
              <div className="rounded-lg border border-dashed border-[#E4E1DA] p-6 text-center text-xs text-[#6B7280]">
                Run a query above to inspect ShardRank multi-stage results.
              </div>
            ) : (
              rankedResults.slice(0, 8).map((item) => {
                const { product, breakdown } = item;
                const isTypoRecovered =
                  item.naiveRank == null && Boolean(qa?.wasCorrected);
                const rankGain =
                  item.naiveRank != null ? item.naiveRank - item.rank : null;

                return (
                  <div
                    key={`ranked-${product.id}`}
                    onClick={() => onSelectProduct(item)}
                    className="cursor-pointer rounded-xl border border-[#E4E1DA] bg-white p-3.5 transition-all hover:border-[#0D9488] hover:shadow-sm"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge
                            variant={item.rank <= 2 ? "vermilion" : "dark"}
                            className="font-mono tabular-nums"
                          >
                            #{item.rank}
                          </Badge>

                          {isTypoRecovered ? (
                            <Badge
                              variant="emerald"
                              className="inline-flex items-center gap-1"
                            >
                              <Sparkles className="h-3 w-3" />
                              Recovered via Typo Tolerance
                            </Badge>
                          ) : item.naiveRank == null ? (
                            <Badge variant="emerald">Promoted from Recall</Badge>
                          ) : rankGain != null && rankGain > 0 ? (
                            <Badge
                              variant="emerald"
                              className="font-mono tabular-nums"
                            >
                              ↑ +{rankGain} vs Naive
                            </Badge>
                          ) : rankGain != null && rankGain < 0 ? (
                            <Badge
                              variant="amber"
                              className="font-mono tabular-nums"
                            >
                              ↓ {rankGain} vs Naive
                            </Badge>
                          ) : (
                            <Badge
                              variant="outline"
                              className="font-mono tabular-nums"
                            >
                              = #{item.rank}
                            </Badge>
                          )}

                          <span className="font-mono text-[11px] uppercase text-[#6B7280]">
                            {product.brand} · S{product.shardId}
                          </span>
                        </div>

                        <p className="line-clamp-2 text-sm font-semibold text-[#111214]">
                          {product.title}
                        </p>

                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#52555D]">
                          <span className="inline-flex items-center gap-1 font-mono text-[#0D9488]">
                            <ShieldCheck className="h-3 w-3" />
                            Trust {Math.round(product.sellerTrust * 100)}%
                          </span>
                          <span>·</span>
                          <span className="font-mono tabular-nums">
                            {(product.conversionRate * 100).toFixed(1)}% CVR
                          </span>
                          <span>·</span>
                          <span className="font-mono tabular-nums">
                            Score {breakdown.stage3FinalScore.toFixed(2)}
                          </span>
                        </div>
                      </div>

                      <div className="flex shrink-0 flex-col items-end justify-between gap-2">
                        <div className="text-right">
                          <div className="font-mono tabular-nums text-sm font-bold text-[#111214]">
                            ${product.price.toFixed(2)}
                          </div>
                          <div className="mt-0.5 flex items-center justify-end gap-1 font-mono tabular-nums text-[11px] text-[#6B7280]">
                            <Star className="h-3 w-3 fill-[#D97706] text-[#D97706]" />
                            <span>{product.rating.toFixed(1)}</span>
                          </div>
                        </div>

                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#E84A27]">
                          Inspect
                          <ArrowUpRight className="h-3 w-3" />
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}

export default NaiveVsRankedView;
