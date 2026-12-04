"use client";

import React, { useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  X,
  ShieldCheck,
  ShieldAlert,
  Sparkles,
  Layers,
  Tag,
  TrendingUp,
  Star,
  AlertOctagon,
} from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { ScoreBar } from "@/components/motion/MotionPrimitives";
import type { SearchResultItem } from "@/types/search";

export interface ScoreWaterfallDrawerProps {
  item: SearchResultItem | null;
  onClose: () => void;
}

export function ScoreWaterfallDrawer({
  item,
  onClose,
}: ScoreWaterfallDrawerProps) {
  useEffect(() => {
    if (!item) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [item, onClose]);

  const stage1Max = item
    ? Math.max(
        2.5,
        item.breakdown.bm25Title,
        item.breakdown.bm25Brand,
        item.breakdown.bm25Attributes,
        item.breakdown.bm25Description,
        item.breakdown.fuzzyBoost,
        item.breakdown.synonymBoost
      )
    : 3;

  const stage2Max = item
    ? Math.max(
        1.5,
        item.breakdown.conversionSignal,
        item.breakdown.wilsonRatingSignal,
        item.breakdown.trustSignal,
        item.breakdown.spamPenalty
      )
    : 2;

  const stage3Max = item
    ? Math.max(
        3.0,
        Math.abs(item.breakdown.stage3FinalScore),
        Math.abs(item.breakdown.freshnessBoost),
        Math.abs(item.breakdown.diversityAdjustment)
      )
    : 5;

  return (
    <AnimatePresence>
      {item && (
        <div
          className="fixed inset-0 z-50 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-label="Ranking Score Waterfall"
        >
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
            className="fixed inset-0 bg-[#111214]/45 backdrop-blur-[2px]"
          />

          {/* Slide-over Panel */}
          <motion.aside
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "spring", damping: 30, stiffness: 320 }}
            className="relative z-10 flex h-full w-full max-w-xl flex-col border-l border-[#E4E1DA] bg-[#F7F5F0] shadow-2xl"
          >
            {/* Category Accent Top Bar */}
            <div
              className="h-2 w-full shrink-0"
              style={{ backgroundColor: item.product.imageAccent || "#E84A27" }}
            />

            {/* Header */}
            <div className="shrink-0 border-b border-[#E4E1DA] bg-white px-6 py-5">
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="vermilion" className="font-mono tabular-nums">
                      Rank #{item.rank}
                    </Badge>
                    <Badge variant="outline" className="font-mono tabular-nums">
                      Naive:{" "}
                      {item.naiveRank != null ? `#${item.naiveRank}` : "Not Recalled"}
                    </Badge>
                    <Badge variant="dark" className="font-mono tabular-nums">
                      Shard {item.product.shardId}
                    </Badge>
                    {item.product.isSpam && (
                      <Badge variant="crimson">SPAM FLAGGED</Badge>
                    )}
                  </div>

                  <h2 className="font-serif text-xl font-medium leading-snug text-[#111214]">
                    {item.product.title}
                  </h2>

                  <div className="flex flex-wrap items-center gap-2 font-mono text-xs text-[#6B7280]">
                    <span className="font-semibold text-[#111214]">
                      {item.product.brand}
                    </span>
                    <span>·</span>
                    <span>SKU {item.product.sku}</span>
                    <span>·</span>
                    <span>{item.product.category}</span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close score waterfall drawer"
                  className="rounded-lg border border-[#E4E1DA] bg-[#F7F5F0] p-2 text-[#111214] transition-colors hover:bg-[#111214] hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* 3-Stage Pipeline Summary Strip */}
              <div className="mt-4 grid grid-cols-3 gap-2 rounded-lg border border-[#E4E1DA] bg-[#F7F5F0] p-2.5">
                <div className="rounded-md bg-white px-2.5 py-2">
                  <span className="block text-[10px] font-semibold uppercase tracking-wider text-[#6B7280]">
                    Stage 1 · Recall
                  </span>
                  <span className="font-mono tabular-nums text-base font-bold text-[#111214]">
                    {item.breakdown.stage1RecallScore.toFixed(3)}
                  </span>
                </div>
                <div className="rounded-md bg-white px-2.5 py-2">
                  <span className="block text-[10px] font-semibold uppercase tracking-wider text-[#6B7280]">
                    Stage 2 · Quality
                  </span>
                  <span className="font-mono tabular-nums text-base font-bold text-[#0D9488]">
                    {item.breakdown.stage2QualityScore >= 0 ? "+" : ""}
                    {item.breakdown.stage2QualityScore.toFixed(3)}
                  </span>
                </div>
                <div className="rounded-md bg-[#111214] px-2.5 py-2 text-white">
                  <span className="block text-[10px] font-semibold uppercase tracking-wider text-white/70">
                    Stage 3 · Final
                  </span>
                  <span className="font-mono tabular-nums text-base font-bold text-[#E84A27]">
                    {item.breakdown.stage3FinalScore.toFixed(3)}
                  </span>
                </div>
              </div>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 space-y-5 overflow-y-auto p-6">
              {/* Stage 1: Lexical & Fuzzy Recall */}
              <section className="rounded-xl border border-[#E4E1DA] bg-white p-4 space-y-4">
                <div className="flex items-center justify-between border-b border-[#E4E1DA] pb-2.5">
                  <div className="flex items-center gap-2">
                    <Sparkles className="h-4 w-4 text-[#E84A27]" />
                    <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-[#111214]">
                      Stage 1 · Lexical &amp; Fuzzy Recall
                    </h3>
                  </div>
                  <span className="font-mono tabular-nums text-xs font-semibold text-[#111214]">
                    Σ {item.breakdown.stage1RecallScore.toFixed(3)}
                  </span>
                </div>

                <div className="space-y-3">
                  <ScoreBar
                    label="Title BM25"
                    value={Math.max(0, item.breakdown.bm25Title)}
                    max={stage1Max}
                    color="vermilion"
                    monoValue={item.breakdown.bm25Title.toFixed(3)}
                  />
                  <ScoreBar
                    label="Brand BM25"
                    value={Math.max(0, item.breakdown.bm25Brand)}
                    max={stage1Max}
                    color="vermilion"
                    monoValue={item.breakdown.bm25Brand.toFixed(3)}
                  />
                  <ScoreBar
                    label="Attributes BM25"
                    value={Math.max(0, item.breakdown.bm25Attributes)}
                    max={stage1Max}
                    color="slate"
                    monoValue={item.breakdown.bm25Attributes.toFixed(3)}
                  />
                  <ScoreBar
                    label="Description BM25"
                    value={Math.max(0, item.breakdown.bm25Description)}
                    max={stage1Max}
                    color="slate"
                    monoValue={item.breakdown.bm25Description.toFixed(3)}
                  />
                  <ScoreBar
                    label="Fuzzy Edit-Distance Boost"
                    value={Math.max(0, item.breakdown.fuzzyBoost)}
                    max={stage1Max}
                    color="emerald"
                    monoValue={`+${item.breakdown.fuzzyBoost.toFixed(3)}`}
                  />
                  <ScoreBar
                    label="Synonym Expansion Boost"
                    value={Math.max(0, item.breakdown.synonymBoost)}
                    max={stage1Max}
                    color="amber"
                    monoValue={`+${item.breakdown.synonymBoost.toFixed(3)}`}
                  />
                </div>

                {/* Matched Tokens & Typo Map */}
                <div className="space-y-2 border-t border-[#E4E1DA] pt-3">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
                    <Tag className="h-3 w-3" />
                    <span>Matched Index Tokens</span>
                  </div>
                  {item.breakdown.matchedTokens.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {item.breakdown.matchedTokens.map((tok, i) => (
                        <span
                          key={`${tok}-${i}`}
                          className="rounded-md border border-[#E4E1DA] bg-[#F7F5F0] px-2 py-0.5 font-mono text-[11px] text-[#111214]"
                        >
                          {tok}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-[#6B7280]">
                      No direct token overlap recorded.
                    </p>
                  )}

                  {item.breakdown.correctedFrom &&
                    Object.keys(item.breakdown.correctedFrom).length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {Object.entries(item.breakdown.correctedFrom).map(
                          ([corrected, orig]) => (
                            <span
                              key={`${orig}-${corrected}`}
                              className="rounded-full border border-[#0D9488]/30 bg-[#0D9488]/10 px-2.5 py-0.5 font-mono text-[11px] text-[#0D9488]"
                            >
                              {orig} → {corrected}
                            </span>
                          )
                        )}
                      </div>
                    )}
                </div>
              </section>

              {/* Stage 2: Quality & Anti-Spam Gate */}
              <section className="rounded-xl border border-[#E4E1DA] bg-white p-4 space-y-4">
                <div className="flex items-center justify-between border-b border-[#E4E1DA] pb-2.5">
                  <div className="flex items-center gap-2">
                    {item.breakdown.spamPenalty > 0 ? (
                      <ShieldAlert className="h-4 w-4 text-[#DC2626]" />
                    ) : (
                      <ShieldCheck className="h-4 w-4 text-[#0D9488]" />
                    )}
                    <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-[#111214]">
                      Stage 2 · Quality &amp; Anti-Spam Gate
                    </h3>
                  </div>
                  <span className="font-mono tabular-nums text-xs font-semibold text-[#111214]">
                    Net {item.breakdown.stage2QualityScore >= 0 ? "+" : ""}
                    {item.breakdown.stage2QualityScore.toFixed(3)}
                  </span>
                </div>

                <div className="space-y-3">
                  <ScoreBar
                    label="Conversion Velocity Signal"
                    value={Math.max(0, item.breakdown.conversionSignal)}
                    max={stage2Max}
                    color="emerald"
                    monoValue={`+${item.breakdown.conversionSignal.toFixed(3)}`}
                  />
                  <ScoreBar
                    label="Wilson Confidence Rating"
                    value={Math.max(0, item.breakdown.wilsonRatingSignal)}
                    max={stage2Max}
                    color="emerald"
                    monoValue={`+${item.breakdown.wilsonRatingSignal.toFixed(3)}`}
                  />
                  <ScoreBar
                    label="Seller Trust Signal"
                    value={Math.max(0, item.breakdown.trustSignal)}
                    max={stage2Max}
                    color={item.product.sellerTrust >= 0.7 ? "emerald" : "amber"}
                    monoValue={`+${item.breakdown.trustSignal.toFixed(3)}`}
                  />
                  <ScoreBar
                    label="Anti-Spam Penalty"
                    value={Math.max(0, item.breakdown.spamPenalty)}
                    max={stage2Max}
                    color="crimson"
                    monoValue={
                      item.breakdown.spamPenalty > 0
                        ? `-${item.breakdown.spamPenalty.toFixed(3)}`
                        : "0.000"
                    }
                  />
                </div>

                {/* Spam Flags */}
                <div className="border-t border-[#E4E1DA] pt-3">
                  {item.breakdown.spamFlags.length > 0 ? (
                    <div className="space-y-2 rounded-lg border border-[#DC2626]/30 bg-[#DC2626]/[0.04] p-3">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-[#DC2626]">
                        <AlertOctagon className="h-4 w-4" />
                        <span>Triggered Anti-Spam Signals</span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {item.breakdown.spamFlags.map((flag, i) => (
                          <Badge key={`${flag}-${i}`} variant="crimson">
                            {flag}
                          </Badge>
                        ))}
                      </div>
                      {item.product.spamReason && (
                        <p className="text-xs text-[#7F1D1D]">
                          {item.product.spamReason}
                        </p>
                      )}
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 rounded-lg border border-[#0D9488]/25 bg-[#0D9488]/[0.05] px-3 py-2 text-xs text-[#0D9488]">
                      <ShieldCheck className="h-4 w-4 shrink-0" />
                      <span>Clean · Zero anti-spam violations detected</span>
                    </div>
                  )}
                </div>
              </section>

              {/* Stage 3: Final Re-Ranker */}
              <section className="rounded-xl border border-[#E4E1DA] bg-white p-4 space-y-4">
                <div className="flex items-center justify-between border-b border-[#E4E1DA] pb-2.5">
                  <div className="flex items-center gap-2">
                    <Layers className="h-4 w-4 text-[#E84A27]" />
                    <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-[#111214]">
                      Stage 3 · Final Re-Ranker
                    </h3>
                  </div>
                  <span className="font-mono tabular-nums text-xs font-bold text-[#E84A27]">
                    {item.breakdown.stage3FinalScore.toFixed(3)}
                  </span>
                </div>

                <div className="space-y-3">
                  <ScoreBar
                    label="Freshness Boost"
                    value={Math.max(0, item.breakdown.freshnessBoost)}
                    max={stage3Max}
                    color="amber"
                    monoValue={`+${item.breakdown.freshnessBoost.toFixed(3)}`}
                  />
                  <ScoreBar
                    label="Brand Diversity Adjustment"
                    value={Math.abs(item.breakdown.diversityAdjustment)}
                    max={stage3Max}
                    color={
                      item.breakdown.diversityAdjustment < 0 ? "crimson" : "slate"
                    }
                    monoValue={`${
                      item.breakdown.diversityAdjustment >= 0 ? "+" : ""
                    }${item.breakdown.diversityAdjustment.toFixed(3)}`}
                  />
                  <ScoreBar
                    label="Final Composite Score"
                    value={Math.max(0, item.breakdown.stage3FinalScore)}
                    max={stage3Max}
                    color="vermilion"
                    monoValue={item.breakdown.stage3FinalScore.toFixed(3)}
                  />
                </div>
              </section>

              {/* Product Telemetry Metadata */}
              <section className="rounded-xl border border-[#E4E1DA] bg-white p-4">
                <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-[#111214]">
                  <TrendingUp className="h-4 w-4 text-[#6B7280]" />
                  <span>Catalog Signal Telemetry</span>
                </div>
                <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-3">
                  <div className="rounded-lg bg-[#F7F5F0] p-2.5">
                    <span className="block text-[10px] uppercase text-[#6B7280]">
                      Price
                    </span>
                    <span className="font-mono tabular-nums font-semibold text-[#111214]">
                      ${item.product.price.toFixed(2)}
                    </span>
                  </div>
                  <div className="rounded-lg bg-[#F7F5F0] p-2.5">
                    <span className="block text-[10px] uppercase text-[#6B7280]">
                      Rating
                    </span>
                    <span className="inline-flex items-center gap-1 font-mono tabular-nums font-semibold text-[#111214]">
                      <Star className="h-3 w-3 fill-[#D97706] text-[#D97706]" />
                      {item.product.rating.toFixed(1)} ({item.product.reviewCount})
                    </span>
                  </div>
                  <div className="rounded-lg bg-[#F7F5F0] p-2.5">
                    <span className="block text-[10px] uppercase text-[#6B7280]">
                      Conversion Rate
                    </span>
                    <span className="font-mono tabular-nums font-semibold text-[#111214]">
                      {(item.product.conversionRate * 100).toFixed(1)}%
                    </span>
                  </div>
                  <div className="rounded-lg bg-[#F7F5F0] p-2.5">
                    <span className="block text-[10px] uppercase text-[#6B7280]">
                      Seller
                    </span>
                    <span className="block truncate font-medium text-[#111214]">
                      {item.product.sellerName}
                    </span>
                  </div>
                  <div className="rounded-lg bg-[#F7F5F0] p-2.5">
                    <span className="block text-[10px] uppercase text-[#6B7280]">
                      Seller Trust
                    </span>
                    <span className="font-mono tabular-nums font-semibold text-[#111214]">
                      {Math.round(item.product.sellerTrust * 100)}%
                    </span>
                  </div>
                  <div className="rounded-lg bg-[#F7F5F0] p-2.5">
                    <span className="block text-[10px] uppercase text-[#6B7280]">
                      Stock · Age
                    </span>
                    <span className="font-mono tabular-nums font-semibold text-[#111214]">
                      {item.product.stock} · {item.product.createdAtDaysAgo}d
                    </span>
                  </div>
                </div>
              </section>
            </div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}

export default ScoreWaterfallDrawer;
