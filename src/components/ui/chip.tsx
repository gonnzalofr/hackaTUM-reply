import type * as React from "react";
import { cn } from "@/lib/utils";

/** Linear label/property chip (measured): 24px, pill, hairline, 12px, leading 8px dot or 14px icon. */
export function Chip({
  className,
  dot,
  icon,
  size = "md",
  children,
  ...props
}: React.ComponentProps<"span"> & {
  dot?: string;
  icon?: React.ReactNode;
  size?: "sm" | "md";
}): React.ReactElement {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full font-medium text-text-secondary surface-ring [&_svg]:size-3.5",
        size === "md" ? "h-6 pl-2 pr-2.5 text-xs" : "h-5 px-1.5 text-[11px]",
        className,
      )}
      data-slot="chip"
      {...props}
    >
      {dot && <span className="size-2 rounded-full" style={{ background: dot }} />}
      {icon}
      {children}
    </span>
  );
}

/** Small square tag (Linear's model tag "Opus 5.5"): 11px, radius 4, hairline, tertiary. */
export function Tag({
  className,
  ...props
}: React.ComponentProps<"span">): React.ReactElement {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-sm px-1 py-px font-medium text-[11px] text-muted-foreground surface-ring",
        className,
      )}
      data-slot="tag"
      {...props}
    />
  );
}
