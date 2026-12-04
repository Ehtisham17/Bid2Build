"use client";

import React from "react";
import { motion } from "motion/react";
import { Search, GitCompareArrows, Server, Gauge } from "lucide-react";
import { PulseBeacon } from "@/components/motion/MotionPrimitives";

export type WorkbenchTab = "search" | "compare" | "shards" | "eval";

const TABS: {
  id: WorkbenchTab;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    id: "search",
    label: "Search Workbench",
    shortLabel: "Search",
    icon: Search,
  },
  {
    id: "compare",
    label: "A/B Diff",
    shortLabel: "A/B Diff",
    icon: GitCompareArrows,
  },
  {
    id: "shards",
    label: "Shard Topology",
    shortLabel: "Shards",
    icon: Server,
  },
  {
    id: "eval",
    label: "Offline Eval",
    shortLabel: "Eval",
    icon: Gauge,
  },
];

export function TopNav({
  activeTab,
  onTabChange,
  activeShardCount,
  totalShards = 4,
  liveNdcg10,
}: {
  activeTab: WorkbenchTab;
  onTabChange: (tab: WorkbenchTab) => void;
  activeShardCount: number;
  totalShards?: number;
  liveNdcg10?: number | null;
}) {
  const clusterStatus: "healthy" | "degraded_replica" | "offline" =
    activeShardCount === 0
      ? "offline"
      : activeShardCount < totalShards
        ? "degraded_replica"
        : "healthy";

  return (
    <header className="sticky top-0 z-40 border-b border-[#E4E1DA] bg-[#F7F5F0]/92 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1440px] flex-col gap-2 px-4 py-2.5 sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:gap-4 lg:py-3">
        {/* Brand + Mobile Right Status */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              aria-hidden="true"
              className="relative flex h-8 w-8 items-center justify-center rounded-lg border border-[#E4E1DA] bg-[#FFFFFF] shadow-[0_1px_2px_rgba(17,18,20,0.04)]"
            >
              <span className="grid grid-cols-2 gap-0.5">
                <span className="h-1.5 w-1.5 rounded-[2px] bg-[#111214]" />
                <span className="h-1.5 w-1.5 rounded-[2px] bg-[#E84A27]" />
                <span className="h-1.5 w-1.5 rounded-[2px] bg-[#111214]" />
                <span className="h-1.5 w-1.5 rounded-[2px] bg-[#111214]/30" />
              </span>
            </div>

            <div className="flex items-baseline gap-2.5">
              <span className="font-serif text-[23px] leading-none tracking-[-0.02em] text-[#111214]">
                Shard<span className="italic text-[#E84A27]">Rank</span>
              </span>
              <span className="hidden rounded border border-[#E4E1DA] bg-[#FFFFFF] px-1.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wider text-[#5C606A] sm:inline-flex">
                Relevance Studio
              </span>
            </div>
          </div>

          {/* Mobile compact status readouts */}
          <div className="flex items-center gap-2 lg:hidden">
            {liveNdcg10 != null && (
              <div className="flex items-center gap-1.5 rounded-full border border-[#E4E1DA] bg-[#FFFFFF] px-2.5 py-1 text-[11px]">
                <span className="font-mono text-[10px] uppercase tracking-wider text-[#5C606A]">
                  nDCG@10
                </span>
                <span className="font-mono font-semibold text-[#0D9488] tabular-nums">
                  {liveNdcg10.toFixed(3)}
                </span>
              </div>
            )}
            <div className="flex items-center gap-1.5 rounded-full border border-[#E4E1DA] bg-[#FFFFFF] px-2.5 py-1 text-[11px]">
              <PulseBeacon status={clusterStatus} />
              <span className="font-mono font-medium text-[#111214] tabular-nums">
                {activeShardCount}/{totalShards}
              </span>
            </div>
          </div>
        </div>

        {/* Center Navigation Pill Bar */}
        <nav
          aria-label="Workbench navigation"
          className="no-scrollbar grid grid-cols-4 gap-1 rounded-full border border-[#E4E1DA] bg-[#ECE9E1]/85 p-1 sm:flex sm:items-center sm:overflow-x-auto"
        >
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onTabChange(tab.id)}
                className={`relative flex shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-full px-2 py-1.5 text-[11.5px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E84A27] sm:gap-1.5 sm:px-3.5 sm:text-[12.5px] ${
                  isActive
                    ? "text-[#111214]"
                    : "text-[#5C606A] hover:text-[#111214]"
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId="activeTabPill"
                    transition={{
                      type: "spring",
                      stiffness: 420,
                      damping: 34,
                    }}
                    className="absolute inset-0 rounded-full border border-[#E4E1DA]/90 bg-[#FFFFFF] shadow-[0_1px_3px_rgba(17,18,20,0.06)]"
                  />
                )}
                <Icon
                  className={`relative z-10 h-3.5 w-3.5 ${
                    isActive ? "text-[#E84A27]" : "text-current"
                  }`}
                />
                <span className="relative z-10 hidden sm:inline">
                  {tab.label}
                </span>
                <span className="relative z-10 sm:hidden">
                  {tab.shortLabel}
                </span>
              </button>
            );
          })}
        </nav>

        {/* Desktop Right Telemetry Pills */}
        <div className="hidden items-center gap-2.5 lg:flex">
          {liveNdcg10 != null && (
            <div className="flex items-center gap-2 rounded-full border border-[#E4E1DA] bg-[#FFFFFF] px-3 py-1.5 shadow-[0_1px_2px_rgba(17,18,20,0.03)]">
              <span className="font-mono text-[10px] font-medium uppercase tracking-wider text-[#5C606A]">
                nDCG@10
              </span>
              <span className="h-3 w-px bg-[#E4E1DA]" />
              <span className="font-mono text-xs font-semibold text-[#0D9488] tabular-nums">
                {liveNdcg10.toFixed(3)}
              </span>
            </div>
          )}

          <button
            type="button"
            onClick={() => onTabChange("shards")}
            className="flex items-center gap-2 rounded-full border border-[#E4E1DA] bg-[#FFFFFF] px-3 py-1.5 shadow-[0_1px_2px_rgba(17,18,20,0.03)] transition-colors hover:border-[#C8C3B8]"
            title="Inspect shard cluster topology"
          >
            <PulseBeacon status={clusterStatus} />
            <span className="font-mono text-[10px] font-medium uppercase tracking-wider text-[#5C606A]">
              Shards
            </span>
            <span className="h-3 w-px bg-[#E4E1DA]" />
            <span className="font-mono text-xs font-semibold text-[#111214] tabular-nums">
              {activeShardCount}/{totalShards}
            </span>
          </button>
        </div>
      </div>
    </header>
  );
}
