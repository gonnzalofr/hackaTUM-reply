"use client";

import { ToggleGroupPrimitive } from "@/components/ui/toggle-group";
import { TogglePrimitive } from "@/components/ui/toggle";
import { motion } from "motion/react";
import type * as React from "react";
import { cn } from "@/lib/utils";

/**
 * Segmented control (Linear pill tabs): items 24/28px, 13px/510, active = selected tint, no underline.
 * The active background slides between items (decision "the mode control slides its indicator").
 * Built on Base UI's toggle group (coss toggle-group); the sliding indicator is ours (motion layoutId).
 */
type Item = {
  value: string;
  label: React.ReactNode;
  icon?: React.ReactNode;
  title?: string;
};

export function Segmented({
  items,
  value,
  onValueChange,
  size = "sm",
  className,
  layoutId,
  "aria-label": ariaLabel,
}: {
  items: Item[];
  value: string;
  onValueChange: (v: string) => void;
  size?: "xs" | "sm";
  className?: string;
  layoutId: string;
  "aria-label": string;
}): React.ReactElement {
  return (
    <ToggleGroupPrimitive
      aria-label={ariaLabel}
      className={cn(
        "inline-flex items-center gap-0.5 rounded-lg bg-accent p-0.5 surface-ring",
        className,
      )}
      data-slot="segmented"
      onValueChange={(v) => v[0] && onValueChange(v[0])}
      value={[value]}
    >
      {items.map((it) => {
        const active = it.value === value;
        return (
          <TogglePrimitive
            className={cn(
              "relative inline-flex cursor-pointer items-center gap-1.5 rounded-md font-medium outline-none transition-colors duration-100 focus-visible:ring-2 focus-visible:ring-ring [&_svg]:size-3.5",
              size === "xs" ? "h-6 px-2 text-xs" : "h-7 px-2.5 text-sm",
              active
                ? "text-foreground"
                : "text-muted-foreground hover:text-text-secondary",
            )}
            key={it.value}
            title={it.title}
            value={it.value}
          >
            {active && (
              <motion.span
                className="absolute inset-0 rounded-md bg-selected shadow-[0_1px_1px_#0000001f] surface-ring"
                layoutId={layoutId}
                transition={{
                  type: "tween",
                  duration: 0.2,
                  ease: [0.25, 0.46, 0.45, 0.94],
                }}
              />
            )}
            <span className="relative inline-flex items-center gap-1.5">
              {it.icon}
              {it.label}
            </span>
          </TogglePrimitive>
        );
      })}
    </ToggleGroupPrimitive>
  );
}
