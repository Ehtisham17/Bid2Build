import React from "react";

type BadgeVariant =
  | "default"
  | "vermilion"
  | "emerald"
  | "amber"
  | "crimson"
  | "dark"
  | "outline";

const VARIANT_CLASSES: Record<BadgeVariant, string> = {
  default: "bg-[#EFECE4] text-[#111214] border-[#E4E1DA]",
  vermilion: "bg-[#E84A27]/10 text-[#C93818] border-[#E84A27]/25",
  emerald: "bg-[#0D9488]/10 text-[#0F766E] border-[#0D9488]/25",
  amber: "bg-[#D97706]/10 text-[#B45309] border-[#D97706]/25",
  crimson: "bg-[#DC2626]/10 text-[#B91C1C] border-[#DC2626]/25",
  dark: "bg-[#16181D] text-[#F7F5F0] border-[#2A2D36]",
  outline: "bg-transparent text-[#5C606A] border-[#E4E1DA]",
};

export function Badge({
  children,
  variant = "default",
  className = "",
}: {
  children: React.ReactNode;
  variant?: BadgeVariant;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium leading-4 tracking-wide transition-colors ${VARIANT_CLASSES[variant]} ${className}`}
    >
      {children}
    </span>
  );
}
