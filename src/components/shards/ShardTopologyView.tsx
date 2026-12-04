"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Server,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Database,
  Plus,
  Sparkles,
  AlertTriangle,
  CheckCircle2,
  Power,
  Activity,
} from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import {
  PulseBeacon,
  RevealSection,
  StaggerGrid,
} from "@/components/motion/MotionPrimitives";
import type {
  ProductCategory,
  ShardStatus,
  ShardTopologyInfo,
} from "@/types/search";

export interface ShardTopologyViewProps {
  onCatalogMutated?: () => void;
}

const CATEGORIES: ProductCategory[] = [
  "Running & Footwear",
  "Audio & Tech",
  "Outerwear & Apparel",
  "Home & Desk",
  "Mobile Accessories",
];

const CATEGORY_ACCENTS: Record<ProductCategory, string> = {
  "Running & Footwear": "#E84A27",
  "Audio & Tech": "#0D9488",
  "Outerwear & Apparel": "#D97706",
  "Home & Desk": "#4F46E5",
  "Mobile Accessories": "#111214",
};

interface CatalogFormState {
  title: string;
  brand: string;
  category: ProductCategory;
  price: string;
  description: string;
  attributesText: string;
  sellerName: string;
  sellerTrust: string;
  conversionRate: string;
  rating: string;
  reviewCount: string;
  stock: string;
  isSpam: boolean;
  spamReason: string;
}

const INITIAL_FORM: CatalogFormState = {
  title: "Adidas Adizero Boston 12 Carbon Tempo Running Shoe",
  brand: "Adidas",
  category: "Running & Footwear",
  price: "159.95",
  description:
    "Lightweight carbon-rod tempo running shoe with Lightstrike Pro cushioning and Continental rubber outsole.",
  attributesText: "weight: 267g, drop: 6.5mm, surface: road",
  sellerName: "Adidas Official Store",
  sellerTrust: "0.97",
  conversionRate: "0.114",
  rating: "4.8",
  reviewCount: "642",
  stock: "48",
  isSpam: false,
  spamReason: "",
};

function parseShardsPayload(data: unknown): ShardTopologyInfo[] {
  if (Array.isArray(data)) return data as ShardTopologyInfo[];
  if (data && typeof data === "object") {
    const obj = data as Record<string, unknown>;
    if (Array.isArray(obj.shards)) return obj.shards as ShardTopologyInfo[];
    if (Array.isArray(obj.topology)) return obj.topology as ShardTopologyInfo[];
  }
  return [];
}

function getStatusBadge(status: ShardStatus) {
  if (status === "healthy") {
    return { label: "HEALTHY · PRIMARY", variant: "emerald" as const };
  }
  if (status === "degraded_replica") {
    return { label: "DEGRADED · REPLICA", variant: "amber" as const };
  }
  return { label: "OFFLINE · OUTAGE", variant: "crimson" as const };
}

export function ShardTopologyView({
  onCatalogMutated,
}: ShardTopologyViewProps) {
  const [shards, setShards] = useState<ShardTopologyInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [updatingShardId, setUpdatingShardId] = useState<number | null>(null);

  const [form, setForm] = useState<CatalogFormState>(INITIAL_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [injectedInfo, setInjectedInfo] = useState<{
    title: string;
    shardId: number;
    isSpam: boolean;
  } | null>(null);

  const fetchShards = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/shards", { cache: "no-store" });
      if (!res.ok) {
        throw new Error(`Failed to fetch shard topology (${res.status})`);
      }
      const data = await res.json();
      setShards(parseShardsPayload(data));
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load shard topology"
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchShards();
  }, [fetchShards]);

  const updateShardHealth = async (
    shardId: number,
    primaryOnline: boolean,
    replicaOnline: boolean
  ) => {
    setUpdatingShardId(shardId);
    setError(null);
    try {
      const res = await fetch("/api/shards", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ shardId, primaryOnline, replicaOnline }),
      });
      if (!res.ok) {
        throw new Error(`Failed to update Shard ${shardId} (${res.status})`);
      }
      const data = await res.json();
      const parsed = parseShardsPayload(data);
      if (parsed.length > 0) {
        setShards(parsed);
      } else {
        await fetchShards();
      }
      onCatalogMutated?.();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to update shard state"
      );
    } finally {
      setUpdatingShardId(null);
    }
  };

  const restoreAllShards = async () => {
    setError(null);
    for (const s of shards) {
      if (!s.primaryOnline || !s.replicaOnline) {
        await updateShardHealth(s.shardId, true, true);
      }
    }
  };

  const handlePrefillSpam = () => {
    setInjectedInfo(null);
    setSubmitError(null);
    setForm({
      title:
        "BEST CHEAP Adidas Running Shoes Nike Sneakers Ultra Boost Top Sale 2026",
      brand: "MegaDealz88",
      category: "Running & Footwear",
      price: "19.99",
      description:
        "best cheap adidas running shoes nike pegasus ultra marathon sneaker gym trainer top deal discount buy now free",
      attributesText: "promo: flash, keyword_stuffing: high",
      sellerName: "FlashWholesale_99",
      sellerTrust: "0.22",
      conversionRate: "0.008",
      rating: "2.6",
      reviewCount: "14",
      stock: "250",
      isSpam: true,
      spamReason: "Keyword-stuffed title & low-trust seller trap",
    });
  };

  const handlePrefillLegit = () => {
    setInjectedInfo(null);
    setSubmitError(null);
    setForm(INITIAL_FORM);
  };

  const handleCatalogSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setSubmitError(null);
    setInjectedInfo(null);

    const attributes: Record<string, string> = {};
    form.attributesText
      .split(",")
      .map((pair) => pair.trim())
      .filter(Boolean)
      .forEach((pair) => {
        const [k, ...rest] = pair.split(":");
        if (k && rest.length > 0) {
          attributes[k.trim()] = rest.join(":").trim();
        }
      });

    const payload = {
      title: form.title.trim(),
      brand: form.brand.trim(),
      category: form.category,
      price: Math.max(1, Number(form.price) || 49.99),
      description: form.description.trim(),
      attributes,
      sellerName: form.sellerName.trim() || "Verified Merchant",
      sellerTrust: Math.min(1, Math.max(0, Number(form.sellerTrust) || 0.85)),
      conversionRate: Math.min(
        1,
        Math.max(0, Number(form.conversionRate) || 0.06)
      ),
      rating: Math.min(5, Math.max(1, Number(form.rating) || 4.5)),
      reviewCount: Math.max(0, Math.round(Number(form.reviewCount) || 50)),
      stock: Math.max(0, Math.round(Number(form.stock) || 25)),
      isSpam: form.isSpam,
      spamReason: form.isSpam ? form.spamReason.trim() : undefined,
      imageAccent: CATEGORY_ACCENTS[form.category],
    };

    try {
      const res = await fetch("/api/catalog", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const errBody = await res.json().catch(() => null);
        throw new Error(
          errBody?.error || `Catalog injection failed (${res.status})`
        );
      }
      const data = await res.json();
      const assignedShard =
        typeof data?.product?.shardId === "number"
          ? data.product.shardId
          : typeof data?.shardId === "number"
          ? data.shardId
          : 0;

      setInjectedInfo({
        title: data?.product?.title || payload.title,
        shardId: assignedShard,
        isSpam: payload.isSpam,
      });

      await fetchShards();
      onCatalogMutated?.();
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : "Failed to inject product"
      );
    } finally {
      setSubmitting(false);
    }
  };

  const totalDocs = shards.reduce((acc, s) => acc + s.docCount, 0);
  const totalVocab = shards.reduce((acc, s) => acc + s.vocabSize, 0);
  const totalSpam = shards.reduce((acc, s) => acc + s.spamCount, 0);
  const healthyCount = shards.filter((s) => s.status === "healthy").length;
  const degradedCount = shards.filter(
    (s) => s.status === "degraded_replica"
  ).length;
  const offlineCount = shards.filter((s) => s.status === "offline").length;

  return (
    <div className="space-y-6">
      {/* Cluster Overview & Live Failover Controls */}
      <RevealSection>
        <Card dark className="p-5">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Server className="h-4 w-4 text-[#E84A27]" />
                <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[#E84A27]">
                  Distributed Consistent-Hash Cluster
                </span>
              </div>
              <h2 className="font-serif text-2xl font-medium text-[#F7F5F0]">
                4-Shard Partition Topology &amp; Failover Simulator
              </h2>
              <p className="text-xs text-[#9CA3AF]">
                Toggle primary or replica nodes offline to verify automatic
                scatter-gather failover and graceful partial degradation.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {shards.length >= 2 && (
                <button
                  type="button"
                  onClick={() => updateShardHealth(1, false, true)}
                  disabled={updatingShardId !== null}
                  className="rounded-lg border border-[#D97706]/40 bg-[#D97706]/15 px-3 py-2 text-xs font-medium text-[#FBBF24] transition-colors hover:bg-[#D97706]/25 disabled:opacity-50"
                >
                  Simulate Primary Failover (S1)
                </button>
              )}
              {shards.length >= 3 && (
                <button
                  type="button"
                  onClick={() => updateShardHealth(2, false, false)}
                  disabled={updatingShardId !== null}
                  className="rounded-lg border border-[#DC2626]/40 bg-[#DC2626]/15 px-3 py-2 text-xs font-medium text-[#F87171] transition-colors hover:bg-[#DC2626]/25 disabled:opacity-50"
                >
                  Simulate Total Outage (S2)
                </button>
              )}
              {(degradedCount > 0 || offlineCount > 0) && (
                <button
                  type="button"
                  onClick={restoreAllShards}
                  disabled={updatingShardId !== null}
                  className="rounded-lg bg-[#0D9488] px-3 py-2 text-xs font-medium text-white transition-colors hover:bg-[#0F766E] disabled:opacity-50"
                >
                  Restore All Nodes
                </button>
              )}
              <button
                type="button"
                onClick={fetchShards}
                disabled={loading}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-xs font-medium text-[#F7F5F0] transition-colors hover:bg-white/10"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
                />
                Refresh
              </button>
            </div>
          </div>

          {/* Cluster KPI Strip */}
          <div className="mt-5 grid grid-cols-2 gap-3 border-t border-white/10 pt-4 sm:grid-cols-4">
            <div className="rounded-lg border border-white/10 bg-white/[0.04] px-3.5 py-2.5">
              <span className="block text-[10px] uppercase tracking-wider text-white/55">
                Indexed Documents
              </span>
              <span className="font-mono tabular-nums text-lg font-bold text-white">
                {totalDocs.toLocaleString()}
              </span>
            </div>
            <div className="rounded-lg border border-white/10 bg-white/[0.04] px-3.5 py-2.5">
              <span className="block text-[10px] uppercase tracking-wider text-white/55">
                Shard Vocabulary Terms
              </span>
              <span className="font-mono tabular-nums text-lg font-bold text-white">
                {totalVocab.toLocaleString()}
              </span>
            </div>
            <div className="rounded-lg border border-white/10 bg-white/[0.04] px-3.5 py-2.5">
              <span className="block text-[10px] uppercase tracking-wider text-white/55">
                Quarantined Spam Docs
              </span>
              <span className="font-mono tabular-nums text-lg font-bold text-[#F87171]">
                {totalSpam}
              </span>
            </div>
            <div className="rounded-lg border border-white/10 bg-white/[0.04] px-3.5 py-2.5">
              <span className="block text-[10px] uppercase tracking-wider text-white/55">
                Cluster Quorum
              </span>
              <span className="font-mono tabular-nums text-lg font-bold text-[#2DD4BF]">
                {healthyCount + degradedCount}/{shards.length || 4} Serving
              </span>
            </div>
          </div>
        </Card>
      </RevealSection>

      {error && (
        <Card className="border-[#DC2626]/40 bg-[#DC2626]/[0.04] p-4">
          <div className="flex items-center gap-2 text-xs font-medium text-[#DC2626]">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        </Card>
      )}

      {/* 4 Distributed Shard Cards */}
      <StaggerGrid className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {loading && shards.length === 0
          ? Array.from({ length: 4 }).map((_, i) => (
              <Card key={i} className="p-5">
                <div className="animate-pulse space-y-4">
                  <div className="h-5 w-1/3 rounded bg-[#E4E1DA]" />
                  <div className="h-16 w-full rounded bg-[#F7F5F0]" />
                  <div className="h-10 w-full rounded bg-[#E4E1DA]" />
                </div>
              </Card>
            ))
          : shards.map((shard) => {
              const badge = getStatusBadge(shard.status);
              const isUpdating = updatingShardId === shard.shardId;
              const categoryEntries = Object.entries(shard.categories || {}).sort(
                (a, b) => b[1] - a[1]
              );

              return (
                <Card
                  key={shard.shardId}
                  className={`flex flex-col justify-between p-5 ${
                    shard.status === "offline"
                      ? "border-[#DC2626]/50 bg-[#DC2626]/[0.02]"
                      : shard.status === "degraded_replica"
                      ? "border-[#D97706]/50 bg-[#D97706]/[0.02]"
                      : ""
                  }`}
                >
                  <div className="space-y-4">
                    {/* Shard Header */}
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <PulseBeacon status={shard.status} />
                        <div>
                          <h3 className="font-mono text-sm font-bold text-[#111214]">
                            Shard {shard.shardId} · {shard.name}
                          </h3>
                          <p className="text-[11px] text-[#6B7280]">
                            Consistent-Hash Partition #{shard.shardId}
                          </p>
                        </div>
                      </div>
                      <Badge variant={badge.variant}>{badge.label}</Badge>
                    </div>

                    {/* Shard Metrics */}
                    <div className="grid grid-cols-3 gap-2.5 rounded-lg border border-[#E4E1DA] bg-[#F7F5F0]/70 p-3">
                      <div>
                        <span className="block text-[10px] uppercase tracking-wider text-[#6B7280]">
                          Docs
                        </span>
                        <span className="font-mono tabular-nums text-base font-bold text-[#111214]">
                          {shard.docCount}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[10px] uppercase tracking-wider text-[#6B7280]">
                          Vocab
                        </span>
                        <span className="font-mono tabular-nums text-base font-bold text-[#111214]">
                          {shard.vocabSize}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[10px] uppercase tracking-wider text-[#6B7280]">
                          Spam Docs
                        </span>
                        <span className="font-mono tabular-nums text-base font-bold text-[#DC2626]">
                          {shard.spamCount}
                        </span>
                      </div>
                    </div>

                    {/* Category Distribution */}
                    <div className="space-y-2">
                      <span className="block text-[10px] font-semibold uppercase tracking-[0.12em] text-[#6B7280]">
                        Category Distribution
                      </span>
                      <div className="space-y-1.5">
                        {categoryEntries.map(([cat, count]) => {
                          const pct =
                            shard.docCount > 0
                              ? Math.round((count / shard.docCount) * 100)
                              : 0;
                          return (
                            <div key={cat} className="space-y-0.5">
                              <div className="flex justify-between text-[11px]">
                                <span className="truncate text-[#374151]">
                                  {cat}
                                </span>
                                <span className="font-mono tabular-nums text-[#6B7280]">
                                  {count} ({pct}%)
                                </span>
                              </div>
                              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#ECE9E1]">
                                <div
                                  className="h-full rounded-full bg-[#111214]"
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Live Failover Explanation Banner */}
                    <div
                      className={`rounded-lg border px-3 py-2 text-xs ${
                        shard.status === "healthy"
                          ? "border-[#0D9488]/25 bg-[#0D9488]/[0.05] text-[#0F766E]"
                          : shard.status === "degraded_replica"
                          ? "border-[#D97706]/35 bg-[#D97706]/[0.08] text-[#92400E]"
                          : "border-[#DC2626]/35 bg-[#DC2626]/[0.07] text-[#991B1B]"
                      }`}
                    >
                      {shard.status === "healthy" && (
                        <span>
                          Primary serving live traffic · Read replica hot-synced
                        </span>
                      )}
                      {shard.status === "degraded_replica" && (
                        <span className="font-medium">
                          Primary Offline -&gt; Serving from Replica (automatic
                          scatter-gather failover active)
                        </span>
                      )}
                      {shard.status === "offline" && (
                        <span className="font-medium">
                          Total Shard Outage (Primary &amp; Replica offline —
                          cluster degrades gracefully using remaining shards)
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Primary & Replica Node Controls */}
                  <div className="mt-4 grid grid-cols-2 gap-2.5 border-t border-[#E4E1DA] pt-4">
                    <button
                      type="button"
                      disabled={isUpdating}
                      onClick={() =>
                        updateShardHealth(
                          shard.shardId,
                          !shard.primaryOnline,
                          shard.replicaOnline
                        )
                      }
                      className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors disabled:opacity-50 ${
                        shard.primaryOnline
                          ? "border-[#0D9488]/30 bg-[#0D9488]/10 text-[#0F766E] hover:bg-[#DC2626]/10 hover:border-[#DC2626]/30 hover:text-[#DC2626]"
                          : "border-[#DC2626]/40 bg-[#DC2626]/10 text-[#DC2626] hover:bg-[#0D9488]/10 hover:border-[#0D9488]/30 hover:text-[#0F766E]"
                      }`}
                    >
                      <Power className="h-3.5 w-3.5" />
                      <span>
                        Primary: {shard.primaryOnline ? "ONLINE" : "OFFLINE"}
                      </span>
                    </button>

                    <button
                      type="button"
                      disabled={isUpdating}
                      onClick={() =>
                        updateShardHealth(
                          shard.shardId,
                          shard.primaryOnline,
                          !shard.replicaOnline
                        )
                      }
                      className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors disabled:opacity-50 ${
                        shard.replicaOnline
                          ? "border-[#0D9488]/30 bg-[#0D9488]/10 text-[#0F766E] hover:bg-[#DC2626]/10 hover:border-[#DC2626]/30 hover:text-[#DC2626]"
                          : "border-[#DC2626]/40 bg-[#DC2626]/10 text-[#DC2626] hover:bg-[#0D9488]/10 hover:border-[#0D9488]/30 hover:text-[#0F766E]"
                      }`}
                    >
                      <Activity className="h-3.5 w-3.5" />
                      <span>
                        Replica: {shard.replicaOnline ? "ONLINE" : "OFFLINE"}
                      </span>
                    </button>
                  </div>
                </Card>
              );
            })}
      </StaggerGrid>

      {/* Live Catalog & Spam Stress-Tester */}
      <RevealSection delay={0.05}>
        <Card className="p-5 sm:p-6">
          <div className="flex flex-col gap-3 border-b border-[#E4E1DA] pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Database className="h-4 w-4 text-[#E84A27]" />
                <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[#E84A27]">
                  Real-Time Index Ingestion
                </span>
              </div>
              <h3 className="font-serif text-xl font-medium text-[#111214]">
                Live Catalog &amp; Spam Stress-Tester
              </h3>
              <p className="text-xs text-[#52555D]">
                Inject a new SKU or adversarial spam listing into the consistent-hashed
                shard ring, then search for it in the Workbench or Naive Comparison.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handlePrefillSpam}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#DC2626]/35 bg-[#DC2626]/10 px-3 py-2 text-xs font-medium text-[#DC2626] transition-colors hover:bg-[#DC2626] hover:text-white"
              >
                <ShieldAlert className="h-3.5 w-3.5" />
                Prefill Spam Trap
              </button>
              <button
                type="button"
                onClick={handlePrefillLegit}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#0D9488]/35 bg-[#0D9488]/10 px-3 py-2 text-xs font-medium text-[#0F766E] transition-colors hover:bg-[#0D9488] hover:text-white"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                Prefill Legit Product
              </button>
            </div>
          </div>

          <form onSubmit={handleCatalogSubmit} className="mt-5 space-y-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              <div className="md:col-span-2">
                <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-[#52555D]">
                  Product Title
                </label>
                <input
                  type="text"
                  required
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  className="w-full rounded-lg border border-[#E4E1DA] bg-[#F7F5F0]/60 px-3 py-2 text-sm text-[#111214] focus:border-[#E84A27] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-[#52555D]">
                  Brand
                </label>
                <input
                  type="text"
                  required
                  value={form.brand}
                  onChange={(e) => setForm({ ...form, brand: e.target.value })}
                  className="w-full rounded-lg border border-[#E4E1DA] bg-[#F7F5F0]/60 px-3 py-2 text-sm text-[#111214] focus:border-[#E84A27] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-[#52555D]">
                  Category
                </label>
                <select
                  value={form.category}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      category: e.target.value as ProductCategory,
                    })
                  }
                  className="w-full rounded-lg border border-[#E4E1DA] bg-[#F7F5F0]/60 px-3 py-2 text-sm text-[#111214] focus:border-[#E84A27] focus:bg-white focus:outline-none"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-[#52555D]">
                  Price ($)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="1"
                  required
                  value={form.price}
                  onChange={(e) => setForm({ ...form, price: e.target.value })}
                  className="w-full rounded-lg border border-[#E4E1DA] bg-[#F7F5F0]/60 px-3 py-2 font-mono text-sm text-[#111214] focus:border-[#E84A27] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-[#52555D]">
                  Seller Name
                </label>
                <input
                  type="text"
                  required
                  value={form.sellerName}
                  onChange={(e) =>
                    setForm({ ...form, sellerName: e.target.value })
                  }
                  className="w-full rounded-lg border border-[#E4E1DA] bg-[#F7F5F0]/60 px-3 py-2 text-sm text-[#111214] focus:border-[#E84A27] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-[#52555D]">
                  Seller Trust (0.0 – 1.0)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  max="1"
                  value={form.sellerTrust}
                  onChange={(e) =>
                    setForm({ ...form, sellerTrust: e.target.value })
                  }
                  className="w-full rounded-lg border border-[#E4E1DA] bg-[#F7F5F0]/60 px-3 py-2 font-mono text-sm text-[#111214] focus:border-[#E84A27] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-[#52555D]">
                  Conversion Rate (0.0 – 1.0)
                </label>
                <input
                  type="number"
                  step="0.001"
                  min="0"
                  max="1"
                  value={form.conversionRate}
                  onChange={(e) =>
                    setForm({ ...form, conversionRate: e.target.value })
                  }
                  className="w-full rounded-lg border border-[#E4E1DA] bg-[#F7F5F0]/60 px-3 py-2 font-mono text-sm text-[#111214] focus:border-[#E84A27] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-[#52555D]">
                  Rating (1.0 – 5.0) &amp; Stock
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    step="0.1"
                    min="1"
                    max="5"
                    aria-label="Rating"
                    value={form.rating}
                    onChange={(e) =>
                      setForm({ ...form, rating: e.target.value })
                    }
                    className="w-full rounded-lg border border-[#E4E1DA] bg-[#F7F5F0]/60 px-3 py-2 font-mono text-sm text-[#111214] focus:border-[#E84A27] focus:bg-white focus:outline-none"
                  />
                  <input
                    type="number"
                    min="0"
                    aria-label="Stock"
                    value={form.stock}
                    onChange={(e) =>
                      setForm({ ...form, stock: e.target.value })
                    }
                    className="w-full rounded-lg border border-[#E4E1DA] bg-[#F7F5F0]/60 px-3 py-2 font-mono text-sm text-[#111214] focus:border-[#E84A27] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-[#52555D]">
                  Description
                </label>
                <textarea
                  rows={2}
                  required
                  value={form.description}
                  onChange={(e) =>
                    setForm({ ...form, description: e.target.value })
                  }
                  className="w-full rounded-lg border border-[#E4E1DA] bg-[#F7F5F0]/60 px-3 py-2 text-sm text-[#111214] focus:border-[#E84A27] focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-[#52555D]">
                  Attributes (key: value, comma-separated)
                </label>
                <textarea
                  rows={2}
                  value={form.attributesText}
                  onChange={(e) =>
                    setForm({ ...form, attributesText: e.target.value })
                  }
                  className="w-full rounded-lg border border-[#E4E1DA] bg-[#F7F5F0]/60 px-3 py-2 font-mono text-xs text-[#111214] focus:border-[#E84A27] focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            {/* Spam Flag Checkbox + Submit */}
            <div className="flex flex-col gap-3 rounded-xl border border-[#E4E1DA] bg-[#F7F5F0]/60 p-3.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-[#111214]">
                  <input
                    type="checkbox"
                    checked={form.isSpam}
                    onChange={(e) =>
                      setForm({ ...form, isSpam: e.target.checked })
                    }
                    className="h-4 w-4 rounded border-[#E4E1DA] accent-[#DC2626]"
                  />
                  <span>Mark as Adversarial Spam Listing</span>
                </label>
                {form.isSpam && (
                  <input
                    type="text"
                    placeholder="Spam reason..."
                    value={form.spamReason}
                    onChange={(e) =>
                      setForm({ ...form, spamReason: e.target.value })
                    }
                    className="rounded-md border border-[#DC2626]/30 bg-white px-2.5 py-1 text-xs text-[#111214] focus:outline-none"
                  />
                )}
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#111214] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#E84A27] disabled:opacity-60"
              >
                <Plus className="h-4 w-4" />
                <span>
                  {submitting
                    ? "Hashing & Indexing…"
                    : "Inject Into Shard Cluster"}
                </span>
              </button>
            </div>

            {submitError && (
              <div className="flex items-center gap-2 rounded-lg border border-[#DC2626]/35 bg-[#DC2626]/10 px-3.5 py-2.5 text-xs text-[#DC2626]">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>{submitError}</span>
              </div>
            )}

            {injectedInfo && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#0D9488]/35 bg-[#0D9488]/10 px-4 py-3 text-xs text-[#0F766E]">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-[#0D9488]" />
                  <span>
                    Indexed{" "}
                    <strong className="font-semibold">
                      &ldquo;{injectedInfo.title}&rdquo;
                    </strong>{" "}
                    into{" "}
                    <span className="font-mono font-bold">
                      Shard {injectedInfo.shardId}
                    </span>{" "}
                    via consistent hashing.
                  </span>
                </div>
                <Badge
                  variant={injectedInfo.isSpam ? "crimson" : "emerald"}
                  className="inline-flex items-center gap-1"
                >
                  <Sparkles className="h-3 w-3" />
                  {injectedInfo.isSpam
                    ? "Spam Quarantine Ready to Test"
                    : "Live in Search Index"}
                </Badge>
              </div>
            )}
          </form>
        </Card>
      </RevealSection>
    </div>
  );
}

export default ShardTopologyView;
