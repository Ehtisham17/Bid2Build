"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  FlaskConical,
  Play,
  Rocket,
  RotateCcw,
  CheckCircle2,
  AlertTriangle,
  Sliders,
  ArrowRight,
  Filter,
} from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { RevealSection } from "@/components/motion/MotionPrimitives";
import {
  DEFAULT_RANKING_CONFIG,
  NAIVE_BASELINE_CONFIG,
  type EvalIntentType,
  type EvalMetrics,
  type EvalResponse,
  type RankingConfig,
} from "@/types/search";

export interface EvalLabViewProps {
  activeConfig: RankingConfig;
  onConfigPromoted: (cfg: RankingConfig) => void;
}

type IntentFilter = "all" | EvalIntentType;

const INTENT_FILTERS: { id: IntentFilter; label: string }[] = [
  { id: "all", label: "All Intents" },
  { id: "typo", label: "Typo" },
  { id: "vague", label: "Vague" },
  { id: "brand", label: "Brand" },
  { id: "spam_trap", label: "Spam Trap" },
  { id: "attribute", label: "Attribute" },
];

const SLIDER_SPECS: {
  key: keyof Pick<
    RankingConfig,
    | "lexicalWeight"
    | "fuzzyWeight"
    | "conversionWeight"
    | "trustWeight"
    | "spamPenaltyWeight"
    | "freshnessWeight"
    | "diversityCap"
  >;
  label: string;
  description: string;
  min: number;
  max: number;
  step: number;
  isInt?: boolean;
}[] = [
  {
    key: "lexicalWeight",
    label: "Lexical BM25 Weight",
    description: "Fielded title, brand & attribute BM25 importance",
    min: 0,
    max: 2.5,
    step: 0.05,
  },
  {
    key: "fuzzyWeight",
    label: "Fuzzy & Typo Weight",
    description: "Damerau-Levenshtein & phonetic boost multiplier",
    min: 0,
    max: 2.0,
    step: 0.05,
  },
  {
    key: "conversionWeight",
    label: "Conversion Signal Weight",
    description: "Historical CVR & sales velocity lift",
    min: 0,
    max: 2.0,
    step: 0.05,
  },
  {
    key: "trustWeight",
    label: "Seller Trust & Wilson Weight",
    description: "Confidence-adjusted rating + verified merchant trust",
    min: 0,
    max: 2.0,
    step: 0.05,
  },
  {
    key: "spamPenaltyWeight",
    label: "Anti-Spam Penalty Weight",
    description: "Demotion multiplier for keyword stuffing & traps",
    min: 0,
    max: 4.0,
    step: 0.1,
  },
  {
    key: "freshnessWeight",
    label: "Freshness Boost Weight",
    description: "Recency lift for newly launched catalog SKUs",
    min: 0,
    max: 1.5,
    step: 0.05,
  },
  {
    key: "diversityCap",
    label: "Brand Diversity Cap",
    description: "Max consecutive / top-window results per brand",
    min: 1,
    max: 10,
    step: 1,
    isInt: true,
  },
];

const TOGGLE_SPECS: {
  key: keyof Pick<
    RankingConfig,
    "enableTypoTolerance" | "enableSynonymExpansion" | "enableMultiStage"
  >;
  label: string;
  description: string;
}[] = [
  {
    key: "enableTypoTolerance",
    label: "Typo Tolerance",
    description: "Correct misspellings via edit-distance & phonetic matching",
  },
  {
    key: "enableSynonymExpansion",
    label: "Synonym Expansion",
    description: "Expand apparel, tech & accessory domain synonyms",
  },
  {
    key: "enableMultiStage",
    label: "Multi-Stage Re-Ranker",
    description: "Enable Stage 2 quality gate & Stage 3 diversity pass",
  },
];

function getIntentBadgeVariant(
  intent: EvalIntentType
): "vermilion" | "emerald" | "amber" | "crimson" | "dark" {
  switch (intent) {
    case "typo":
      return "vermilion";
    case "spam_trap":
      return "crimson";
    case "attribute":
      return "emerald";
    case "brand":
      return "dark";
    case "vague":
      return "amber";
  }
}

function formatMetricDelta(
  key: keyof EvalMetrics,
  delta: number
): { text: string; variant: "emerald" | "crimson" | "outline" } {
  const lowerIsBetter =
    key === "zeroResultRate" ||
    key === "spamAt5Rate" ||
    key === "p95LatencyMs" ||
    key === "avgLatencyMs";

  if (Math.abs(delta) < 0.0005) {
    return { text: "0.00", variant: "outline" };
  }

  const improved = lowerIsBetter ? delta < 0 : delta > 0;
  const variant = improved ? "emerald" : "crimson";

  if (key === "zeroResultRate" || key === "spamAt5Rate") {
    const pct = Math.round(delta * 100);
    const suffix = key === "spamAt5Rate" ? "% Spam" : "%";
    return {
      text: `${pct > 0 ? "+" : ""}${pct}${suffix}`,
      variant,
    };
  }

  if (key === "p95LatencyMs" || key === "avgLatencyMs") {
    return {
      text: `${delta > 0 ? "+" : ""}${delta.toFixed(1)}ms`,
      variant,
    };
  }

  return {
    text: `${delta > 0 ? "+" : ""}${delta.toFixed(2)}`,
    variant,
  };
}

export function EvalLabView({
  activeConfig,
  onConfigPromoted,
}: EvalLabViewProps) {
  const [candidateConfig, setCandidateConfig] =
    useState<RankingConfig>(activeConfig);
  const [evalResult, setEvalResult] = useState<EvalResponse | null>(null);
  const [running, setRunning] = useState(false);
  const [evalError, setEvalError] = useState<string | null>(null);

  const [promoting, setPromoting] = useState(false);
  const [promoteError, setPromoteError] = useState<string | null>(null);
  const [promoteSuccess, setPromoteSuccess] = useState(false);

  const [intentFilter, setIntentFilter] = useState<IntentFilter>("all");

  // Sync when activeConfig changes from outside
  useEffect(() => {
    setCandidateConfig(activeConfig);
  }, [activeConfig]);

  const runEvaluation = useCallback(
    async (cfg: RankingConfig) => {
      setRunning(true);
      setEvalError(null);
      try {
        const res = await fetch("/api/eval", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ candidateConfig: cfg }),
        });
        if (!res.ok) {
          const errBody = await res.json().catch(() => null);
          throw new Error(
            errBody?.error || `Evaluation failed (${res.status})`
          );
        }
        const data: EvalResponse = await res.json();
        setEvalResult(data);
      } catch (err) {
        setEvalError(
          err instanceof Error ? err.message : "Failed to run eval harness"
        );
      } finally {
        setRunning(false);
      }
    },
    []
  );

  // Run initial golden-query benchmark on mount
  useEffect(() => {
    runEvaluation(activeConfig);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handlePromoteConfig = async () => {
    setPromoting(true);
    setPromoteError(null);
    setPromoteSuccess(false);
    try {
      const res = await fetch("/api/config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(candidateConfig),
      });
      if (!res.ok) {
        const errBody = await res.json().catch(() => null);
        throw new Error(
          errBody?.error || `Failed to promote config (${res.status})`
        );
      }
      const data = await res.json().catch(() => null);
      const promoted: RankingConfig =
        data && typeof data === "object" && "activeConfig" in data
          ? (data.activeConfig as RankingConfig)
          : data && typeof data === "object" && "config" in data
          ? (data.config as RankingConfig)
          : candidateConfig;

      onConfigPromoted(promoted);
      setPromoteSuccess(true);
    } catch (err) {
      setPromoteError(
        err instanceof Error ? err.message : "Failed to promote configuration"
      );
    } finally {
      setPromoting(false);
    }
  };

  const applyPreset = (preset: RankingConfig) => {
    setPromoteSuccess(false);
    setCandidateConfig(preset);
  };

  const filteredDiffs = (evalResult?.queryDiffs ?? []).filter((d) =>
    intentFilter === "all" ? true : d.intentType === intentFilter
  );

  const kpiCards: {
    key: keyof EvalMetrics;
    label: string;
    format: (v: number) => string;
  }[] = [
    {
      key: "ndcg10",
      label: "NDCG@10",
      format: (v) => v.toFixed(3),
    },
    {
      key: "ndcg5",
      label: "NDCG@5",
      format: (v) => v.toFixed(3),
    },
    {
      key: "mrr",
      label: "MRR",
      format: (v) => v.toFixed(3),
    },
    {
      key: "zeroResultRate",
      label: "Zero-Result Rate",
      format: (v) => `${(v * 100).toFixed(1)}%`,
    },
    {
      key: "spamAt5Rate",
      label: "Spam@5 Rate",
      format: (v) => `${(v * 100).toFixed(1)}%`,
    },
    {
      key: "p95LatencyMs",
      label: "P95 Latency",
      format: (v) => `${v.toFixed(1)}ms`,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header + Primary Actions */}
      <RevealSection>
        <Card className="p-5">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <FlaskConical className="h-4 w-4 text-[#E84A27]" />
                <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[#E84A27]">
                  Offline Relevance Evaluation Harness
                </span>
              </div>
              <h2 className="font-serif text-2xl font-medium text-[#111214]">
                Ranking Weight Tuner &amp; 20-Query Regression Lab
              </h2>
              <p className="text-xs text-[#52555D]">
                Tune candidate weights against the Naive BM25 baseline across 20
                graded golden queries, inspect per-query regressions, and promote to
                production.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => runEvaluation(candidateConfig)}
                disabled={running}
                className="inline-flex items-center gap-2 rounded-lg bg-[#111214] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#E84A27] disabled:opacity-60"
              >
                <Play className="h-3.5 w-3.5" />
                <span>
                  {running
                    ? "Running 20 Golden Queries…"
                    : "Run Automated Eval (20 Golden Queries)"}
                </span>
              </button>

              <button
                type="button"
                onClick={handlePromoteConfig}
                disabled={promoting}
                className="inline-flex items-center gap-2 rounded-lg bg-[#0D9488] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#0F766E] disabled:opacity-60"
              >
                <Rocket className="h-3.5 w-3.5" />
                <span>
                  {promoting ? "Promoting…" : "Promote Config to Production"}
                </span>
              </button>
            </div>
          </div>

          {promoteSuccess && (
            <div className="mt-4 flex items-center gap-2 rounded-lg border border-[#0D9488]/35 bg-[#0D9488]/10 px-4 py-2.5 text-xs font-medium text-[#0F766E]">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[#0D9488]" />
              <span>
                Candidate ranking configuration promoted to production! All live
                Search Workbench queries now use these weights.
              </span>
            </div>
          )}

          {promoteError && (
            <div className="mt-4 flex items-center gap-2 rounded-lg border border-[#DC2626]/35 bg-[#DC2626]/10 px-4 py-2.5 text-xs text-[#DC2626]">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>{promoteError}</span>
            </div>
          )}

          {evalError && (
            <div className="mt-4 flex items-center gap-2 rounded-lg border border-[#DC2626]/35 bg-[#DC2626]/10 px-4 py-2.5 text-xs text-[#DC2626]">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>{evalError}</span>
            </div>
          )}
        </Card>
      </RevealSection>

      {/* Main Layout: Tuner Sidebar + KPI & Diff Table */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Weight Tuner Panel */}
        <div className="lg:col-span-4">
          <Card className="p-5 space-y-5">
            <div className="flex items-center justify-between border-b border-[#E4E1DA] pb-3">
              <div className="flex items-center gap-2">
                <Sliders className="h-4 w-4 text-[#E84A27]" />
                <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#111214]">
                  Candidate Parameters
                </h3>
              </div>
              <button
                type="button"
                onClick={() => applyPreset(DEFAULT_RANKING_CONFIG)}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#E84A27] hover:underline"
              >
                <RotateCcw className="h-3 w-3" />
                Defaults
              </button>
            </div>

            {/* Quick Presets */}
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => applyPreset(DEFAULT_RANKING_CONFIG)}
                className="rounded-md border border-[#E4E1DA] bg-[#F7F5F0] px-2.5 py-1 text-[11px] font-medium text-[#111214] hover:border-[#111214]/40"
              >
                Production Default
              </button>
              <button
                type="button"
                onClick={() =>
                  applyPreset({
                    ...DEFAULT_RANKING_CONFIG,
                    spamPenaltyWeight: 3.4,
                    trustWeight: 1.3,
                    diversityCap: 2,
                  })
                }
                className="rounded-md border border-[#E4E1DA] bg-[#F7F5F0] px-2.5 py-1 text-[11px] font-medium text-[#111214] hover:border-[#0D9488]"
              >
                Strict Anti-Spam
              </button>
              <button
                type="button"
                onClick={() => applyPreset(NAIVE_BASELINE_CONFIG)}
                className="rounded-md border border-[#E4E1DA] bg-[#F7F5F0] px-2.5 py-1 text-[11px] font-medium text-[#DC2626] hover:border-[#DC2626]"
              >
                Naive Baseline
              </button>
            </div>

            {/* Sliders */}
            <div className="space-y-4">
              {SLIDER_SPECS.map((spec) => {
                const value = candidateConfig[spec.key];
                return (
                  <div key={spec.key} className="space-y-1">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-medium text-[#111214]">
                        {spec.label}
                      </label>
                      <span className="font-mono tabular-nums text-xs font-bold text-[#E84A27]">
                        {spec.isInt ? value : Number(value).toFixed(2)}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={spec.min}
                      max={spec.max}
                      step={spec.step}
                      value={value}
                      onChange={(e) => {
                        setPromoteSuccess(false);
                        setCandidateConfig((prev) => ({
                          ...prev,
                          [spec.key]: spec.isInt
                            ? Math.round(Number(e.target.value))
                            : Number(e.target.value),
                        }));
                      }}
                      className="h-1.5 w-full cursor-pointer appearance-none rounded-lg bg-[#E4E1DA] accent-[#E84A27]"
                    />
                    <p className="text-[11px] text-[#6B7280]">
                      {spec.description}
                    </p>
                  </div>
                );
              })}
            </div>

            {/* Feature Toggles */}
            <div className="space-y-2.5 border-t border-[#E4E1DA] pt-4">
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#6B7280]">
                Pipeline Stage Toggles
              </p>
              {TOGGLE_SPECS.map((toggle) => {
                const enabled = candidateConfig[toggle.key];
                return (
                  <button
                    key={toggle.key}
                    type="button"
                    role="switch"
                    aria-checked={enabled}
                    onClick={() => {
                      setPromoteSuccess(false);
                      setCandidateConfig((prev) => ({
                        ...prev,
                        [toggle.key]: !prev[toggle.key],
                      }));
                    }}
                    className="flex w-full items-center justify-between gap-3 rounded-lg border border-[#E4E1DA] bg-[#F7F5F0]/60 px-3 py-2.5 text-left transition-colors hover:border-[#111214]/30"
                  >
                    <div>
                      <p className="text-xs font-medium text-[#111214]">
                        {toggle.label}
                      </p>
                      <p className="text-[11px] text-[#6B7280]">
                        {toggle.description}
                      </p>
                    </div>
                    <span
                      className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                        enabled ? "bg-[#0D9488]" : "bg-[#D1CDC4]"
                      }`}
                    >
                      <span
                        className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${
                          enabled ? "translate-x-4" : "translate-x-1"
                        }`}
                      />
                    </span>
                  </button>
                );
              })}
            </div>
          </Card>
        </div>

        {/* Right: Baseline vs Candidate KPIs & Per-Query Regression Diff Table */}
        <div className="space-y-6 lg:col-span-8">
          {/* KPI Metrics Grid */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {kpiCards.map((metric) => {
              const baselineVal = evalResult?.baseline[metric.key];
              const candidateVal = evalResult?.candidate[metric.key];
              const deltaVal = evalResult?.deltas[metric.key];
              const deltaBadge =
                deltaVal != null
                  ? formatMetricDelta(metric.key, deltaVal)
                  : null;

              return (
                <Card key={metric.key} className="p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#6B7280]">
                      {metric.label}
                    </span>
                    {deltaBadge ? (
                      <Badge
                        variant={deltaBadge.variant}
                        className="font-mono tabular-nums"
                      >
                        {deltaBadge.text}
                      </Badge>
                    ) : (
                      <Badge variant="outline">—</Badge>
                    )}
                  </div>

                  <div className="mt-3 flex items-baseline justify-between gap-2">
                    <div>
                      <span className="block text-[10px] uppercase text-[#6B7280]">
                        Candidate
                      </span>
                      <span className="font-mono tabular-nums text-2xl font-bold text-[#111214]">
                        {candidateVal != null ? metric.format(candidateVal) : "—"}
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="block text-[10px] uppercase text-[#6B7280]">
                        Baseline
                      </span>
                      <span className="font-mono tabular-nums text-sm font-medium text-[#6B7280]">
                        {baselineVal != null ? metric.format(baselineVal) : "—"}
                      </span>
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>

          {/* Per-Query Regression Diff Table */}
          <Card className="overflow-hidden">
            <div className="flex flex-col gap-3 border-b border-[#E4E1DA] bg-white px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="text-sm font-semibold text-[#111214]">
                  Per-Query Regression Diff (
                  {evalResult
                    ? `${filteredDiffs.length} / ${evalResult.totalQueries} queries`
                    : "Pending"}
                  )
                </h3>
                <p className="text-[11px] text-[#6B7280]">
                  {evalResult
                    ? `Evaluated in ${evalResult.runTimeMs.toFixed(1)}ms`
                    : "Run the automated eval to inspect query-level NDCG@10 deltas"}
                </p>
              </div>

              {/* Intent Filter Pills */}
              <div className="flex flex-wrap items-center gap-1.5">
                <Filter className="mr-1 h-3.5 w-3.5 text-[#6B7280]" />
                {INTENT_FILTERS.map((f) => {
                  const active = intentFilter === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setIntentFilter(f.id)}
                      className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                        active
                          ? "border-[#111214] bg-[#111214] text-white"
                          : "border-[#E4E1DA] bg-[#F7F5F0] text-[#52555D] hover:border-[#111214]/40"
                      }`}
                    >
                      {f.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {running && !evalResult ? (
              <div className="space-y-3 p-5">
                {Array.from({ length: 5 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-12 animate-pulse rounded-lg bg-[#F7F5F0]"
                  />
                ))}
              </div>
            ) : filteredDiffs.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#6B7280]">
                No evaluation rows match the selected intent filter.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#E4E1DA] bg-[#F7F5F0]/80 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#6B7280]">
                      <th className="px-4 py-3">Query &amp; Intent</th>
                      <th className="px-3 py-3 text-right">Base NDCG</th>
                      <th className="px-3 py-3 text-right">Cand NDCG</th>
                      <th className="px-3 py-3 text-right">Delta</th>
                      <th className="px-4 py-3">Top-1 Result Change</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E4E1DA] bg-white">
                    {filteredDiffs.map((row) => {
                      const deltaPositive = row.deltaNdcg10 > 0.0005;
                      const deltaNegative = row.deltaNdcg10 < -0.0005;
                      const topChanged =
                        row.baselineTop1Title !== row.candidateTop1Title;

                      return (
                        <tr
                          key={row.queryId}
                          className="transition-colors hover:bg-[#F7F5F0]/50"
                        >
                          <td className="px-4 py-3 align-top">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-mono font-semibold text-[#111214]">
                                &ldquo;{row.query}&rdquo;
                              </span>
                              <Badge
                                variant={getIntentBadgeVariant(row.intentType)}
                              >
                                {row.intentType.replace("_", " ")}
                              </Badge>
                            </div>
                            <p className="mt-1 text-[11px] text-[#6B7280]">
                              {row.description}
                            </p>
                            {row.correctedQuery &&
                              row.correctedQuery !== row.query && (
                                <p className="mt-0.5 font-mono text-[10px] text-[#0D9488]">
                                  → corrected: &ldquo;{row.correctedQuery}&rdquo;
                                </p>
                              )}
                          </td>

                          <td className="px-3 py-3 text-right align-top font-mono tabular-nums text-[#6B7280]">
                            {row.baselineNdcg10.toFixed(3)}
                          </td>

                          <td className="px-3 py-3 text-right align-top font-mono tabular-nums font-semibold text-[#111214]">
                            {row.candidateNdcg10.toFixed(3)}
                          </td>

                          <td className="px-3 py-3 text-right align-top">
                            <Badge
                              variant={
                                deltaPositive
                                  ? "emerald"
                                  : deltaNegative
                                  ? "crimson"
                                  : "outline"
                              }
                              className="font-mono tabular-nums"
                            >
                              {row.deltaNdcg10 > 0 ? "+" : ""}
                              {row.deltaNdcg10.toFixed(3)}
                            </Badge>
                          </td>

                          <td className="px-4 py-3 align-top">
                            <div className="space-y-1">
                              <div className="flex items-center gap-1.5 text-[11px]">
                                <span className="max-w-[170px] truncate text-[#6B7280]">
                                  {row.baselineTop1Title || "— (0 hits)"}
                                </span>
                                <ArrowRight className="h-3 w-3 shrink-0 text-[#E84A27]" />
                                <span
                                  className={`max-w-[190px] truncate font-medium ${
                                    topChanged
                                      ? "text-[#0D9488]"
                                      : "text-[#111214]"
                                  }`}
                                >
                                  {row.candidateTop1Title || "—"}
                                </span>
                              </div>
                              {(row.baselineSpamInTop5 > 0 ||
                                row.candidateSpamInTop5 > 0) && (
                                <div className="font-mono text-[10px] text-[#52555D]">
                                  Spam@5: {row.baselineSpamInTop5} →{" "}
                                  <span
                                    className={
                                      row.candidateSpamInTop5 === 0
                                        ? "font-semibold text-[#0D9488]"
                                        : "font-semibold text-[#DC2626]"
                                    }
                                  >
                                    {row.candidateSpamInTop5}
                                  </span>
                                </div>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}

export default EvalLabView;
