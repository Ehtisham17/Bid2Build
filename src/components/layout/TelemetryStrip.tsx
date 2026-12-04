"use client";

import React, { useState } from "react";
import { Activity, Clock, Database, Layers, X } from "lucide-react";
import type { ShardExecutionStat } from "@/types/search";
import { PulseBeacon } from "@/components/motion/MotionPrimitives";

const STATUS_LABEL: Record<ShardExecutionStat["status"], string> = {
  healthy: "Primary Online",
  degraded_replica: "Replica Failover",
  offline: "Shard Offline",
};

const STATUS_TEXT_COLOR: Record<ShardExecutionStat["status"], string> = {
  healthy: "text-[#2DD4BF]",
  degraded_replica: "text-[#FBBF24]",
  offline: "text-[#F87171]",
};

export function TelemetryStrip({
  totalLatencyMs,
  stageTimingsMs,
  shardTelemetry,
  totalMatched,
}: {
  totalLatencyMs: number;
  stageTimingsMs: {
    parse: number;
    scatterGather: number;
    stage2Coarse: number;
    stage3Rerank: number;
  };
  shardTelemetry: ShardExecutionStat[];
  totalMatched: number;
}) {
  const [pinnedShardId, setPinnedShardId] = useState<number | null>(null);
  const [hoveredShardId, setHoveredShardId] = useState<number | null>(null);

  const activeShardId = pinnedShardId ?? hoveredShardId;
  const inspectedShard =
    activeShardId !== null
      ? shardTelemetry.find((s) => s.shardId === activeShardId) ?? null
      : null;

  const pipelineSum = Math.max(
    0.1,
    stageTimingsMs.parse +
      stageTimingsMs.scatterGather +
      stageTimingsMs.stage2Coarse +
      stageTimingsMs.stage3Rerank
  );

  const stages = [
    {
      key: "parse",
      label: "PARSE",
      ms: stageTimingsMs.parse,
      color: "bg-[#94A3B8]",
    },
    {
      key: "scatter",
      label: "SCATTER",
      ms: stageTimingsMs.scatterGather,
      color: "bg-[#E84A27]",
    },
    {
      key: "coarse",
      label: "COARSE",
      ms: stageTimingsMs.stage2Coarse,
      color: "bg-[#D97706]",
    },
    {
      key: "rerank",
      label: "RERANK",
      ms: stageTimingsMs.stage3Rerank,
      color: "bg-[#0D9488]",
    },
  ];

  return (
    <section
      aria-label="Distributed execution telemetry"
      className="relative border-b border-[#262A34] bg-[#16181D] text-[#F7F5F0]"
    >
      <div className="mx-auto flex max-w-[1440px] flex-col gap-2.5 px-4 py-2 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
        {/* Left: Timing & Multi-Stage Pipeline Telemetry */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <div className="flex items-center gap-2">
            <Activity className="h-3.5 w-3.5 text-[#E84A27]" />
            <span className="font-mono text-[10px] font-medium uppercase tracking-widest text-[#9CA3AF]">
              Telemetry
            </span>
          </div>

          <div className="flex items-center gap-3 font-mono text-[11px] tabular-nums">
            <span className="inline-flex items-center gap-1.5 rounded bg-[#20242C] px-2 py-0.5 text-[#F7F5F0]">
              <Clock className="h-3 w-3 text-[#2DD4BF]" />
              <span className="font-semibold">
                {totalLatencyMs.toFixed(1)} ms
              </span>
            </span>

            <span className="inline-flex items-center gap-1.5 text-[#D1D5DB]">
              <Layers className="h-3 w-3 text-[#9CA3AF]" />
              <span className="font-semibold text-[#FFFFFF]">
                {totalMatched}
              </span>
              <span className="text-[#9CA3AF]">matched</span>
            </span>
          </div>

          {/* Stage proportional micro-timeline + labels */}
          <div className="hidden items-center gap-3 md:flex">
            <div
              className="flex h-1.5 w-28 overflow-hidden rounded-full bg-[#262A34]"
              title="Stage latency distribution"
            >
              {stages.map((st) => {
                const widthPct = Math.max(4, (st.ms / pipelineSum) * 100);
                return (
                  <div
                    key={st.key}
                    style={{ width: `${widthPct}%` }}
                    className={`h-full ${st.color}`}
                  />
                );
              })}
            </div>

            <div className="flex items-center gap-2.5 font-mono text-[10.5px] tabular-nums">
              {stages.map((st) => (
                <span key={st.key} className="inline-flex items-center gap-1">
                  <span className={`h-1.5 w-1.5 rounded-full ${st.color}`} />
                  <span className="text-[#9CA3AF]">{st.label}</span>
                  <span className="text-[#F3F4F6]">{st.ms.toFixed(1)}ms</span>
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* Right: Interactive Shard Health Nodes S0..S3 */}
        <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto">
          <span className="mr-1 hidden items-center gap-1 font-mono text-[10px] uppercase tracking-wider text-[#9CA3AF] xl:inline-flex">
            <Database className="h-3 w-3" />
            Nodes
          </span>
          {shardTelemetry.map((shard) => {
            const isInspected = activeShardId === shard.shardId;
            const isPinned = pinnedShardId === shard.shardId;
            return (
              <button
                key={shard.shardId}
                type="button"
                onClick={() =>
                  setPinnedShardId((prev) =>
                    prev === shard.shardId ? null : shard.shardId
                  )
                }
                onMouseEnter={() => setHoveredShardId(shard.shardId)}
                onMouseLeave={() =>
                  setHoveredShardId((prev) =>
                    prev === shard.shardId ? null : prev
                  )
                }
                aria-expanded={isInspected}
                className={`flex shrink-0 items-center gap-2 rounded-md border px-2.5 py-1 font-mono text-[11px] tabular-nums transition-colors ${
                  isInspected
                    ? "border-[#E84A27]/80 bg-[#232731] text-[#FFFFFF]"
                    : "border-[#2A2F3A] bg-[#1C1F26] text-[#D1D5DB] hover:border-[#3E4554] hover:text-[#FFFFFF]"
                }`}
              >
                <PulseBeacon status={shard.status} />
                <span className="font-semibold text-[#FFFFFF]">
                  S{shard.shardId}
                </span>
                {shard.usedReplica && (
                  <span className="rounded bg-[#D97706]/20 px-1 py-px text-[9px] font-semibold uppercase text-[#FBBF24]">
                    REP
                  </span>
                )}
                <span className="text-[#9CA3AF]">
                  {shard.status === "offline"
                    ? "DOWN"
                    : `${shard.latencyMs.toFixed(1)}ms`}
                </span>
                <span className="text-[#6B7280]">·</span>
                <span
                  className={
                    shard.candidatesMatched > 0
                      ? "text-[#2DD4BF]"
                      : "text-[#9CA3AF]"
                  }
                >
                  {shard.candidatesMatched}
                </span>
                {isPinned && (
                  <span className="h-1 w-1 rounded-full bg-[#E84A27]" />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Inspectable Shard Detail Drawer (on hover or click) */}
      {inspectedShard && (
        <div className="border-t border-[#262A34] bg-[#121418]">
          <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-2 font-mono text-[11px] sm:px-6">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5">
              <div className="flex items-center gap-2">
                <PulseBeacon status={inspectedShard.status} />
                <span className="font-semibold text-[#FFFFFF]">
                  S{inspectedShard.shardId} ({inspectedShard.label})
                </span>
                <span className={STATUS_TEXT_COLOR[inspectedShard.status]}>
                  {STATUS_LABEL[inspectedShard.status]}
                </span>
              </div>

              <span className="text-[#9CA3AF] tabular-nums">
                Docs:{" "}
                <strong className="font-medium text-[#F3F4F6]">
                  {inspectedShard.totalDocs}
                </strong>
              </span>
              <span className="text-[#9CA3AF] tabular-nums">
                Matched:{" "}
                <strong className="font-medium text-[#2DD4BF]">
                  {inspectedShard.candidatesMatched}
                </strong>
              </span>
              <span className="text-[#9CA3AF] tabular-nums">
                Shard Latency:{" "}
                <strong className="font-medium text-[#F3F4F6]">
                  {inspectedShard.latencyMs.toFixed(2)} ms
                </strong>
              </span>
              <span className="text-[#9CA3AF] tabular-nums">
                Top Recall Score:{" "}
                <strong className="font-medium text-[#F3F4F6]">
                  {inspectedShard.topScore.toFixed(3)}
                </strong>
              </span>
              {inspectedShard.usedReplica && (
                <span className="rounded border border-[#D97706]/40 bg-[#D97706]/15 px-1.5 py-0.5 text-[10px] text-[#FBBF24]">
                  Serving via Replica Index
                </span>
              )}
            </div>

            {pinnedShardId !== null && (
              <button
                type="button"
                onClick={() => setPinnedShardId(null)}
                className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] text-[#9CA3AF] hover:bg-[#232731] hover:text-[#FFFFFF]"
              >
                <X className="h-3 w-3" />
                Close
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
