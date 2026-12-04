import React from "react";

export function Card({
  children,
  className = "",
  hoverable = false,
  dark = false,
  onClick,
}: {
  children: React.ReactNode;
  className?: string;
  hoverable?: boolean;
  dark?: boolean;
  onClick?: () => void;
}) {
  const surfaceClasses = dark
    ? "bg-[#16181D] text-[#F7F5F0] border-[#272B35] shadow-[0_1px_2px_rgba(0,0,0,0.28)]"
    : "bg-[#FFFFFF] text-[#111214] border-[#E4E1DA] shadow-[0_1px_2px_rgba(17,18,20,0.03)]";

  const hoverClasses = hoverable
    ? dark
      ? "transition-all duration-200 hover:border-[#3D4352] hover:shadow-[0_12px_28px_-10px_rgba(0,0,0,0.45)]"
      : "transition-all duration-200 hover:border-[#C8C3B8] hover:shadow-[0_10px_24px_-10px_rgba(17,18,20,0.09)]"
    : "";

  const interactiveClasses = onClick ? "cursor-pointer" : "";

  return (
    <div
      onClick={onClick}
      className={`rounded-xl border ${surfaceClasses} ${hoverClasses} ${interactiveClasses} ${className}`}
    >
      {children}
    </div>
  );
}
