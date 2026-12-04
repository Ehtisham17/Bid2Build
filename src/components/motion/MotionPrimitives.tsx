"use client";

import React from "react";
import { motion, useReducedMotion } from "motion/react";

const EASE_SWISS = [0.22, 1, 0.36, 1] as const;

export function RevealSection({
  children,
  className = "",
  delay = 0,
}: {
  children: React.ReactNode;
  className?: string;
  delay?: number;
}) {
  const shouldReduceMotion = useReducedMotion();

  if (shouldReduceMotion) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.34, delay, ease: EASE_SWISS }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

const staggerContainerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.045,
      delayChildren: 0.02,
    },
  },
};

export function StaggerGrid({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const shouldReduceMotion = useReducedMotion();

  if (shouldReduceMotion) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      variants={staggerContainerVariants}
      initial="hidden"
      animate="visible"
      className={className}
    >
      {children}
    </motion.div>
  );
}

type ScoreBarColor = "vermilion" | "emerald" | "amber" | "crimson" | "slate";

const BAR_COLORS: Record<ScoreBarColor, string> = {
  vermilion: "bg-[#E84A27]",
  emerald: "bg-[#0D9488]",
  amber: "bg-[#D97706]",
  crimson: "bg-[#DC2626]",
  slate: "bg-[#5C606A]",
};

export function ScoreBar({
  label,
  value,
  max = 1,
  color = "vermilion",
  monoValue,
}: {
  label: string;
  value: number;
  max?: number;
  color?: ScoreBarColor;
  monoValue?: string;
}) {
  const shouldReduceMotion = useReducedMotion();
  const safeMax = max > 0 && Number.isFinite(max) ? max : 1;
  const safeValue = Number.isFinite(value) ? value : 0;
  const ratio = Math.min(1, Math.max(0, Math.abs(safeValue) / safeMax));
  const widthPct = `${(ratio * 100).toFixed(1)}%`;

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-2 text-[11px] leading-4">
        <span className="truncate font-medium text-[#5C606A]">{label}</span>
        <span className="shrink-0 font-mono text-[11px] font-medium text-[#111214] tabular-nums">
          {monoValue ?? safeValue.toFixed(2)}
        </span>
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#ECE9E1]">
        {shouldReduceMotion ? (
          <div
            style={{ width: widthPct }}
            className={`h-full rounded-full ${BAR_COLORS[color]}`}
          />
        ) : (
          <motion.div
            initial={{ width: 0 }}
            animate={{ width: widthPct }}
            transition={{ duration: 0.45, ease: EASE_SWISS }}
            className={`h-full rounded-full ${BAR_COLORS[color]}`}
          />
        )}
      </div>
    </div>
  );
}

const BEACON_CORE: Record<"healthy" | "degraded_replica" | "offline", string> = {
  healthy: "bg-[#0D9488]",
  degraded_replica: "bg-[#D97706]",
  offline: "bg-[#DC2626]",
};

const BEACON_RING: Record<"healthy" | "degraded_replica" | "offline", string> = {
  healthy: "bg-[#0D9488]/45",
  degraded_replica: "bg-[#D97706]/45",
  offline: "bg-[#DC2626]/30",
};

export function PulseBeacon({
  status,
}: {
  status: "healthy" | "degraded_replica" | "offline";
}) {
  const shouldReduceMotion = useReducedMotion();

  return (
    <span className="relative inline-flex h-2.5 w-2.5 shrink-0 items-center justify-center">
      {status !== "offline" && !shouldReduceMotion && (
        <motion.span
          aria-hidden="true"
          animate={{ scale: [1, 1.9, 1], opacity: [0.75, 0, 0.75] }}
          transition={{
            duration: status === "degraded_replica" ? 1.4 : 2.2,
            repeat: Infinity,
            ease: "easeInOut",
          }}
          className={`absolute inline-flex h-full w-full rounded-full ${BEACON_RING[status]}`}
        />
      )}
      <span
        className={`relative inline-flex h-2 w-2 rounded-full ${BEACON_CORE[status]}`}
      />
    </span>
  );
}
