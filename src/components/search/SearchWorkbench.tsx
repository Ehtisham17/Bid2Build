"use client";

import React, { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  Search,
  X,
  Sparkles,
  SlidersHorizontal,
  AlertTriangle,
  ShieldCheck,
  ShieldAlert,
  ArrowUpRight,
  Star,
  RotateCcw,
  Cpu,
  Layers,
  Check,
} from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import type {
  SearchResponse,
  SearchResultItem,
} from "@/types/search";

export interface SearchFilters {
  category: string;
  brand: string;
  maxPrice: number;
  inStockOnly: boolean;
}

export interface SearchWorkbenchProps {
  searchData: SearchResponse | null;
  loading: boolean;
  error: string | null;
  query: string;
  onQueryChange: (q: string) => void;
  onSearch: (
    q?: string,
    filters?: {
      category?: string;
      brand?: string;
      maxPrice?: number;
      inStockOnly?: boolean;
    }
  ) => void;
  onSelectProduct: (item: SearchResultItem) => void;
  filters: SearchFilters;
  onFiltersChange: (f: SearchFilters) => void;
}

const ADVERSARIAL_CHIPS: {
  query: string;
  tag: string;
  hint: string;
}[] = [
  {
    query: "adiddas runing shos",
    tag: "Typo recovery",
    hint: "Edit-distance + phonetic repair",
  },
  {
    query: "iphne 15 chager",
    tag: "Brand + model typo",
    hint: "Apple accessory recall",
  },
  {
    query: "best cheap adidas running shoes",
    tag: "Spam trap",
    hint: "Suppresses keyword-stuffed fakes",
  },
  {
    query: "wntr wtrprof jcket",
    tag: "Multi-typo + synonym",
    hint: "Outerwear synonym expansion",
  },
  {
    query: "sny wireles headphnes",
    tag: "Audio typo",
    hint: "Multi-token fuzzy match",
  },
  {
    query: "usb-c 65w gan charger",
    tag: "Spec/attribute",
    hint: "Structured wattage & port match",
  },
];

function getTrustVariant(trust: number): "emerald" | "amber" | "crimson" {
  if (trust >= 0.8) return "emerald";
  if (trust >= 0.55) return "amber";
  return "crimson";
}

function getRankDeltaInfo(
  item: SearchResultItem,
  wasCorrected: boolean
): {
  label: string;
  variant: "emerald" | "amber" | "outline";
} {
  if (item.naiveRank == null) {
    return {
      label: wasCorrected ? "New from typo" : "Recovered",
      variant: "emerald",
    };
  }
  const diff = item.naiveRank - item.rank;
  if (diff > 0) {
    return {
      label: `↑ +${diff}`,
      variant: "emerald",
    };
  }
  if (diff < 0) {
    return {
      label: `↓ ${diff}`,
      variant: "amber",
    };
  }
  return {
    label: `= #${item.rank}`,
    variant: "outline",
  };
}

export function SearchWorkbench({
  searchData,
  loading,
  error,
  query,
  onQueryChange,
  onSearch,
  onSelectProduct,
  filters,
  onFiltersChange,
}: SearchWorkbenchProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const priceDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Keyboard "/" shortcut to focus the search command bar
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select" || target?.isContentEditable) {
        return;
      }
      e.preventDefault();
      inputRef.current?.focus();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    return () => {
      if (priceDebounceRef.current) {
        clearTimeout(priceDebounceRef.current);
      }
    };
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSearch(query, filters);
  };

  const handleClearQuery = () => {
    onQueryChange("");
    onSearch("", filters);
    inputRef.current?.focus();
  };

  const handleChipClick = (chipQuery: string) => {
    onQueryChange(chipQuery);
    onSearch(chipQuery, filters);
  };

  const applyFilterChange = (next: SearchFilters) => {
    onFiltersChange(next);
    onSearch(query, next);
  };

  const handlePriceSlider = (nextPrice: number) => {
    const next = { ...filters, maxPrice: nextPrice };
    onFiltersChange(next);
    if (priceDebounceRef.current) {
      clearTimeout(priceDebounceRef.current);
    }
    priceDebounceRef.current = setTimeout(() => {
      onSearch(query, next);
    }, 140);
  };

  const sliderMax = Math.max(500, filters.maxPrice || 500);
  const activeFilterCount =
    (filters.category ? 1 : 0) +
    (filters.brand ? 1 : 0) +
    (filters.inStockOnly ? 1 : 0) +
    (filters.maxPrice < sliderMax ? 1 : 0);

  const handleResetFilters = () => {
    const reset: SearchFilters = {
      category: "",
      brand: "",
      maxPrice: sliderMax,
      inStockOnly: false,
    };
    applyFilterChange(reset);
  };

  const qa = searchData?.queryAnalysis;
  const hasQueryRewrite = Boolean(
    qa &&
      (qa.wasCorrected ||
        qa.corrections.length > 0 ||
        Object.keys(qa.expandedSynonyms).length > 0 ||
        Object.keys(qa.detectedAttributes).length > 0)
  );

  const results = searchData?.results ?? [];
  const categories = searchData?.facets.categories ?? [];
  const brands = searchData?.facets.brands ?? [];

  const renderFacetPanel = () => (
    <div className="space-y-6">
      <div className="flex items-center justify-between border-b border-[#E4E1DA] pb-3">
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="h-4 w-4 text-[#E84A27]" />
          <span className="text-xs font-semibold uppercase tracking-[0.14em] text-[#111214]">
            Index Facets
          </span>
        </div>
        {activeFilterCount > 0 && (
          <button
            type="button"
            onClick={handleResetFilters}
            className="inline-flex items-center gap-1 text-xs font-medium text-[#E84A27] hover:underline"
          >
            <RotateCcw className="h-3 w-3" />
            Reset ({activeFilterCount})
          </button>
        )}
      </div>

      {/* Category Facets */}
      <div className="space-y-2">
        <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#6B7280]">
          Category
        </p>
        <div className="space-y-1">
          <button
            type="button"
            onClick={() => applyFilterChange({ ...filters, category: "" })}
            className={`flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left text-xs transition-colors ${
              filters.category === ""
                ? "bg-[#111214] font-medium text-white"
                : "text-[#374151] hover:bg-[#F7F5F0]"
            }`}
          >
            <span>All Categories</span>
            <span className="font-mono tabular-nums text-[11px] opacity-75">
              {searchData?.totalMatched ?? "—"}
            </span>
          </button>
          {categories.map((cat) => {
            const active = filters.category === cat.name;
            return (
              <button
                key={cat.name}
                type="button"
                onClick={() =>
                  applyFilterChange({
                    ...filters,
                    category: active ? "" : cat.name,
                  })
                }
                className={`flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left text-xs transition-colors ${
                  active
                    ? "bg-[#E84A27] font-medium text-white"
                    : "text-[#374151] hover:bg-[#F7F5F0]"
                }`}
              >
                <span className="truncate pr-2">{cat.name}</span>
                <span className="font-mono tabular-nums text-[11px] opacity-80">
                  {cat.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Brand Facets */}
      <div className="space-y-2">
        <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#6B7280]">
          Brand
        </p>
        <div className="max-h-48 space-y-1 overflow-y-auto pr-1">
          <button
            type="button"
            onClick={() => applyFilterChange({ ...filters, brand: "" })}
            className={`flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left text-xs transition-colors ${
              filters.brand === ""
                ? "bg-[#111214] font-medium text-white"
                : "text-[#374151] hover:bg-[#F7F5F0]"
            }`}
          >
            <span>All Brands</span>
            <span className="font-mono tabular-nums text-[11px] opacity-75">
              {brands.length}
            </span>
          </button>
          {brands.map((b) => {
            const active = filters.brand === b.name;
            return (
              <button
                key={b.name}
                type="button"
                onClick={() =>
                  applyFilterChange({
                    ...filters,
                    brand: active ? "" : b.name,
                  })
                }
                className={`flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left text-xs transition-colors ${
                  active
                    ? "bg-[#E84A27] font-medium text-white"
                    : "text-[#374151] hover:bg-[#F7F5F0]"
                }`}
              >
                <span className="truncate pr-2">{b.name}</span>
                <span className="font-mono tabular-nums text-[11px] opacity-80">
                  {b.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Max Price Slider */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#6B7280]">
            Max Price
          </p>
          <span className="font-mono tabular-nums text-xs font-semibold text-[#111214]">
            {filters.maxPrice >= sliderMax ? `$${sliderMax}+` : `≤ $${filters.maxPrice}`}
          </span>
        </div>
        <input
          type="range"
          min={20}
          max={sliderMax}
          step={10}
          value={filters.maxPrice}
          onChange={(e) => handlePriceSlider(Number(e.target.value))}
          aria-label="Maximum price filter"
          className="h-1.5 w-full cursor-pointer appearance-none rounded-lg bg-[#E4E1DA] accent-[#E84A27]"
        />
        <div className="flex justify-between font-mono tabular-nums text-[10px] text-[#6B7280]">
          <span>$20</span>
          <span>${Math.round(sliderMax / 2)}</span>
          <span>${sliderMax}+</span>
        </div>
      </div>

      {/* In-Stock Only Toggle */}
      <div className="border-t border-[#E4E1DA] pt-4">
        <button
          type="button"
          role="switch"
          aria-checked={filters.inStockOnly}
          onClick={() =>
            applyFilterChange({ ...filters, inStockOnly: !filters.inStockOnly })
          }
          className="flex w-full items-center justify-between rounded-lg border border-[#E4E1DA] bg-[#F7F5F0]/70 px-3 py-2.5 text-left transition-colors hover:border-[#111214]/30"
        >
          <div>
            <p className="text-xs font-medium text-[#111214]">In-Stock Only</p>
            <p className="text-[11px] text-[#6B7280]">
              Exclude zero-inventory SKUs
            </p>
          </div>
          <span
            className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
              filters.inStockOnly ? "bg-[#0D9488]" : "bg-[#D1CDC4]"
            }`}
          >
            <span
              className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${
                filters.inStockOnly ? "translate-x-4" : "translate-x-1"
              }`}
            />
          </span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="space-y-6">
      {/* Command Search Console */}
      <Card className="p-4 sm:p-5">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4.5 w-4.5 -translate-y-1/2 text-[#6B7280]" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => onQueryChange(e.target.value)}
                placeholder="Query distributed shards (typos, attributes, or spam traps)..."
                className="w-full rounded-lg border border-[#E4E1DA] bg-[#F7F5F0]/60 py-3 pl-11 pr-24 text-sm text-[#111214] placeholder:text-[#6B7280] focus:border-[#E84A27] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#E84A27]/15"
              />
              <div className="absolute right-3 top-1/2 flex -translate-y-1/2 items-center gap-1.5">
                {query && (
                  <button
                    type="button"
                    onClick={handleClearQuery}
                    aria-label="Clear search query"
                    className="rounded-md p-1 text-[#6B7280] transition-colors hover:bg-[#E4E1DA]/60 hover:text-[#111214]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
                <kbd className="hidden rounded border border-[#E4E1DA] bg-white px-1.5 py-0.5 font-mono text-[11px] text-[#6B7280] sm:inline-block">
                  /
                </kbd>
              </div>
            </div>
            <button
              type="submit"
              disabled={loading}
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-[#111214] px-5 py-3 text-sm font-medium text-white transition-colors hover:bg-[#E84A27] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? (
                <>
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                  <span>Ranking…</span>
                </>
              ) : (
                <>
                  <Cpu className="h-4 w-4" />
                  <span>Execute Query</span>
                </>
              )}
            </button>
          </div>

          {/* Adversarial Test Query Chips */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#6B7280]">
                Adversarial Test Queries
              </span>
              {searchData && (
                <div className="hidden flex-wrap items-center gap-2 font-mono tabular-nums text-[11px] text-[#6B7280] md:flex">
                  <span>
                    Parse{" "}
                    <strong className="text-[#111214]">
                      {searchData.stageTimingsMs.parse.toFixed(1)}ms
                    </strong>
                  </span>
                  <span>·</span>
                  <span>
                    Scatter{" "}
                    <strong className="text-[#111214]">
                      {searchData.stageTimingsMs.scatterGather.toFixed(1)}ms
                    </strong>
                  </span>
                  <span>·</span>
                  <span>
                    Stage 2+3{" "}
                    <strong className="text-[#111214]">
                      {(
                        searchData.stageTimingsMs.stage2Coarse +
                        searchData.stageTimingsMs.stage3Rerank
                      ).toFixed(1)}
                      ms
                    </strong>
                  </span>
                  <span>·</span>
                  <span className="text-[#0D9488] font-semibold">
                    Total {searchData.totalLatencyMs.toFixed(1)}ms
                  </span>
                </div>
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              {ADVERSARIAL_CHIPS.map((chip) => {
                const isActive =
                  query.trim().toLowerCase() === chip.query.toLowerCase();
                return (
                  <button
                    key={chip.query}
                    type="button"
                    onClick={() => handleChipClick(chip.query)}
                    title={chip.hint}
                    className={`group inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs transition-all ${
                      isActive
                        ? "border-[#E84A27] bg-[#E84A27]/10 text-[#111214]"
                        : "border-[#E4E1DA] bg-[#F7F5F0]/70 text-[#374151] hover:border-[#111214]/40 hover:bg-white"
                    }`}
                  >
                    <span className="font-mono text-[11px] font-medium">
                      &ldquo;{chip.query}&rdquo;
                    </span>
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                        chip.tag === "Spam trap"
                          ? "bg-[#DC2626]/10 text-[#DC2626]"
                          : isActive
                          ? "bg-[#E84A27] text-white"
                          : "bg-white text-[#6B7280] border border-[#E4E1DA]"
                      }`}
                    >
                      {chip.tag}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </form>
      </Card>

      {/* Query Rewrite / Correction / Synonym Banner */}
      <AnimatePresence mode="wait">
        {hasQueryRewrite && qa && (
          <motion.div
            key={`${qa.rawQuery}-${qa.correctedQuery}`}
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2 }}
            className="rounded-xl border border-[#0D9488]/30 bg-white px-4 py-3 shadow-xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2 text-sm text-[#111214]">
                <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#0D9488]/10 text-[#0D9488]">
                  <Sparkles className="h-3.5 w-3.5" />
                </span>
                <span>
                  Showing results for{" "}
                  <strong className="font-serif text-base font-semibold text-[#111214]">
                    &ldquo;{qa.correctedQuery}&rdquo;
                  </strong>
                </span>
                <span className="font-mono tabular-nums text-xs text-[#6B7280]">
                  ·{" "}
                  {qa.corrections.length > 0
                    ? `Corrected ${qa.corrections.length} typo${
                        qa.corrections.length === 1 ? "" : "s"
                      }`
                    : "Query normalized"}{" "}
                  in {qa.parseTimeMs.toFixed(1)}ms
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {qa.corrections.map((c, idx) => (
                  <span
                    key={`${c.original}-${c.corrected}-${idx}`}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#E84A27]/30 bg-[#E84A27]/5 px-2.5 py-0.5 font-mono text-[11px] text-[#111214]"
                  >
                    <span className="line-through text-[#6B7280]">
                      {c.original}
                    </span>
                    <span className="text-[#E84A27]">→</span>
                    <span className="font-semibold text-[#E84A27]">
                      {c.corrected}
                    </span>
                  </span>
                ))}
                {Object.entries(qa.expandedSynonyms).map(([token, syns]) => (
                  <span
                    key={token}
                    className="inline-flex items-center gap-1 rounded-full border border-[#0D9488]/30 bg-[#0D9488]/5 px-2.5 py-0.5 font-mono text-[11px] text-[#0D9488]"
                  >
                    <span>{token}</span>
                    <span>≈</span>
                    <span>{syns.slice(0, 3).join(", ")}</span>
                  </span>
                ))}
                {Object.entries(qa.detectedAttributes).map(([k, v]) => (
                  <span
                    key={`${k}-${v}`}
                    className="inline-flex items-center gap-1 rounded-full border border-[#D97706]/30 bg-[#D97706]/10 px-2.5 py-0.5 font-mono text-[11px] text-[#92400E]"
                  >
                    {k}: {v}
                  </span>
                ))}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Shard Scatter-Gather Telemetry Strip */}
      {searchData?.shardTelemetry && searchData.shardTelemetry.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E4E1DA] bg-white/80 px-4 py-2.5 text-xs">
          <div className="flex items-center gap-2 text-[#52555D]">
            <Layers className="h-3.5 w-3.5 text-[#E84A27]" />
            <span className="font-medium text-[#111214]">
              Scatter-Gather Execution:
            </span>
            <span className="font-mono tabular-nums">
              {searchData.totalMatched} matched across{" "}
              {searchData.shardTelemetry.filter((s) => s.status !== "offline").length}/
              {searchData.shardTelemetry.length} online shards
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {searchData.shardTelemetry.map((st) => (
              <span
                key={st.shardId}
                className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 font-mono tabular-nums text-[11px] ${
                  st.status === "healthy"
                    ? "border-[#0D9488]/25 bg-[#0D9488]/5 text-[#0D9488]"
                    : st.status === "degraded_replica"
                    ? "border-[#D97706]/30 bg-[#D97706]/10 text-[#B45309]"
                    : "border-[#DC2626]/30 bg-[#DC2626]/10 text-[#DC2626]"
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    st.status === "healthy"
                      ? "bg-[#0D9488]"
                      : st.status === "degraded_replica"
                      ? "bg-[#D97706]"
                      : "bg-[#DC2626]"
                  }`}
                />
                <span>S{st.shardId}</span>
                <span className="opacity-75">
                  {st.status === "offline"
                    ? "OFFLINE"
                    : `${st.candidatesMatched} hits · ${st.latencyMs.toFixed(1)}ms`}
                </span>
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Mobile Facet Toggle */}
      <div className="flex items-center justify-between lg:hidden">
        <button
          type="button"
          onClick={() => setMobileFiltersOpen((prev) => !prev)}
          className="inline-flex items-center gap-2 rounded-lg border border-[#E4E1DA] bg-white px-3.5 py-2 text-xs font-medium text-[#111214]"
        >
          <SlidersHorizontal className="h-3.5 w-3.5 text-[#E84A27]" />
          <span>
            {mobileFiltersOpen ? "Hide Facets" : "Filter Facets"}
            {activeFilterCount > 0 ? ` (${activeFilterCount})` : ""}
          </span>
        </button>
        {searchData && (
          <span className="font-mono tabular-nums text-xs text-[#6B7280]">
            {results.length} shown · {searchData.totalLatencyMs.toFixed(1)}ms
          </span>
        )}
      </div>

      {/* Main Split: Sticky Facet Sidebar + Animated Product Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <aside
          className={`${
            mobileFiltersOpen ? "block" : "hidden"
          } lg:col-span-3 lg:block`}
        >
          <div className="lg:sticky lg:top-20">
            <Card className="p-4">{renderFacetPanel()}</Card>
          </div>
        </aside>

        <section className="lg:col-span-9">
          {/* Error State */}
          {error && (
            <Card className="border-[#DC2626]/40 bg-[#DC2626]/[0.03] p-6">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3">
                  <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#DC2626]" />
                  <div>
                    <h3 className="text-sm font-semibold text-[#111214]">
                      Search Execution Error
                    </h3>
                    <p className="mt-1 text-xs text-[#52555D]">{error}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onSearch(query, filters)}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[#DC2626] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#B91C1C]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Retry Query
                </button>
              </div>
            </Card>
          )}

          {/* Loading Skeleton */}
          {loading && !searchData && !error && (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {Array.from({ length: 6 }).map((_, idx) => (
                <Card key={idx} className="overflow-hidden p-4">
                  <div className="animate-pulse space-y-3">
                    <div className="h-1.5 w-full rounded bg-[#E4E1DA]" />
                    <div className="flex justify-between">
                      <div className="h-4 w-16 rounded bg-[#E4E1DA]" />
                      <div className="h-4 w-10 rounded bg-[#E4E1DA]" />
                    </div>
                    <div className="h-4 w-3/4 rounded bg-[#E4E1DA]" />
                    <div className="h-4 w-1/2 rounded bg-[#E4E1DA]" />
                    <div className="h-8 w-full rounded bg-[#F7F5F0]" />
                  </div>
                </Card>
              ))}
            </div>
          )}

          {/* Empty State */}
          {!loading && !error && searchData && results.length === 0 && (
            <Card className="p-8 text-center">
              <div className="mx-auto flex max-w-md flex-col items-center space-y-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-full border border-[#E4E1DA] bg-[#F7F5F0] text-[#6B7280]">
                  <Search className="h-5 w-5" />
                </div>
                <h3 className="font-serif text-lg font-medium text-[#111214]">
                  No indexed products matched these constraints
                </h3>
                <p className="text-xs leading-relaxed text-[#52555D]">
                  Check if shards are offline in Shard Topology, relax your active
                  facet filters, or run one of the adversarial test queries above.
                </p>
                <div className="flex flex-wrap justify-center gap-2 pt-2">
                  {activeFilterCount > 0 && (
                    <button
                      type="button"
                      onClick={handleResetFilters}
                      className="rounded-lg border border-[#E4E1DA] bg-white px-3.5 py-2 text-xs font-medium text-[#111214] hover:bg-[#F7F5F0]"
                    >
                      Clear Active Filters
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleChipClick("adiddas runing shos")}
                    className="rounded-lg bg-[#111214] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#E84A27]"
                  >
                    Try &ldquo;adiddas runing shos&rdquo;
                  </button>
                </div>
              </div>
            </Card>
          )}

          {/* Product Results Grid */}
          {!error && results.length > 0 && (
            <div
              className={`grid grid-cols-1 gap-4 transition-opacity md:grid-cols-2 xl:grid-cols-3 ${
                loading ? "opacity-65" : "opacity-100"
              }`}
            >
              <AnimatePresence mode="popLayout">
                {results.map((item) => {
                  const { product, breakdown } = item;
                  const delta = getRankDeltaInfo(
                    item,
                    Boolean(qa?.wasCorrected)
                  );
                  const trustPct = Math.round(product.sellerTrust * 100);
                  const cvrPct = (product.conversionRate * 100).toFixed(1);
                  const hasDiscount =
                    product.originalPrice != null &&
                    product.originalPrice > product.price;
                  const discountPct = hasDiscount
                    ? Math.round(
                        ((product.originalPrice! - product.price) /
                          product.originalPrice!) *
                          100
                      )
                    : 0;

                  return (
                    <motion.div
                      key={product.id}
                      layout
                      initial={{ opacity: 0, scale: 0.97 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.97 }}
                      transition={{ duration: 0.2 }}
                    >
                      <Card
                        hoverable
                        className={`flex h-full flex-col overflow-hidden ${
                          product.isSpam
                            ? "border-[#DC2626]/40 bg-[#DC2626]/[0.02]"
                            : ""
                        }`}
                      >
                        {/* Geometric Category Accent Strip */}
                        <div className="flex h-2 w-full">
                          <div
                            className="h-full flex-1"
                            style={{
                              backgroundColor: product.imageAccent || "#E84A27",
                            }}
                          />
                          <div className="h-full w-10 bg-[#111214]/15" />
                          <div className="h-full w-4 bg-[#111214]/30" />
                        </div>

                        <div className="flex flex-1 flex-col justify-between p-4">
                          <div className="space-y-3">
                            {/* Top Telemetry Row: Rank, Delta, Shard */}
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5">
                                <Badge
                                  variant={item.rank === 1 ? "vermilion" : "dark"}
                                  className="font-mono tabular-nums"
                                >
                                  #{item.rank}
                                </Badge>
                                <Badge
                                  variant={delta.variant}
                                  className="font-mono tabular-nums"
                                >
                                  {delta.label}
                                </Badge>
                              </div>
                              <Badge
                                variant="outline"
                                className="font-mono tabular-nums"
                              >
                                S{product.shardId}
                              </Badge>
                            </div>

                            {/* Brand, Category & Title */}
                            <div>
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-[#6B7280]">
                                  {product.brand}
                                </span>
                                <span className="truncate text-[11px] text-[#6B7280]">
                                  {product.category}
                                </span>
                              </div>
                              <h3 className="mt-1 line-clamp-2 text-sm font-semibold leading-snug text-[#111214]">
                                {product.title}
                              </h3>
                            </div>

                            {/* Price & Rating */}
                            <div className="flex items-baseline justify-between gap-2">
                              <div className="flex items-baseline gap-1.5">
                                <span className="font-mono tabular-nums text-lg font-bold text-[#111214]">
                                  ${product.price.toFixed(2)}
                                </span>
                                {hasDiscount && (
                                  <>
                                    <span className="font-mono tabular-nums text-xs text-[#6B7280] line-through">
                                      ${product.originalPrice!.toFixed(2)}
                                    </span>
                                    <span className="font-mono tabular-nums text-[10px] font-semibold text-[#E84A27]">
                                      -{discountPct}%
                                    </span>
                                  </>
                                )}
                              </div>
                              <div className="flex items-center gap-1 font-mono tabular-nums text-xs text-[#111214]">
                                <Star className="h-3.5 w-3.5 fill-[#D97706] text-[#D97706]" />
                                <span className="font-semibold">
                                  {product.rating.toFixed(1)}
                                </span>
                                <span className="text-[#6B7280]">
                                  ({product.reviewCount.toLocaleString()})
                                </span>
                              </div>
                            </div>

                            {/* Trust, CVR & Stock Badges */}
                            <div className="flex flex-wrap items-center gap-1.5">
                              <Badge
                                variant={getTrustVariant(product.sellerTrust)}
                                className="inline-flex items-center gap-1 font-mono tabular-nums"
                              >
                                {product.sellerTrust >= 0.8 ? (
                                  <ShieldCheck className="h-3 w-3" />
                                ) : (
                                  <ShieldAlert className="h-3 w-3" />
                                )}
                                Trust {trustPct}%
                              </Badge>
                              <Badge
                                variant="default"
                                className="font-mono tabular-nums"
                              >
                                {cvrPct}% CVR
                              </Badge>
                              {product.stock <= 0 ? (
                                <Badge variant="crimson">Out of stock</Badge>
                              ) : product.stock <= 5 ? (
                                <Badge variant="amber">
                                  {product.stock} left
                                </Badge>
                              ) : (
                                <span className="inline-flex items-center gap-0.5 text-[11px] text-[#0D9488]">
                                  <Check className="h-3 w-3" />
                                  In stock
                                </span>
                              )}
                              {product.isSpam && (
                                <Badge variant="crimson">SPAM FLAGGED</Badge>
                              )}
                            </div>
                          </div>

                          {/* Footer: Score & Inspect Action */}
                          <div className="mt-4 flex items-center justify-between border-t border-[#E4E1DA] pt-3">
                            <div>
                              <span className="block text-[10px] uppercase tracking-wider text-[#6B7280]">
                                Composite Score
                              </span>
                              <span className="font-mono tabular-nums text-sm font-semibold text-[#111214]">
                                {breakdown.stage3FinalScore.toFixed(3)}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => onSelectProduct(item)}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-[#111214]/15 bg-[#F7F5F0] px-3 py-1.5 text-xs font-medium text-[#111214] transition-colors hover:border-[#E84A27] hover:bg-[#E84A27] hover:text-white"
                            >
                              <span>Inspect Score</span>
                              <ArrowUpRight className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      </Card>
                    </motion.div>
                  );
                })}
              </AnimatePresence>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
export default SearchWorkbench;
