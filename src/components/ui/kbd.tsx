import type * as React from "react";
import { cn } from "@/lib/utils";

/** Linear kbd chip: 18px, min-width 18, radius 4, hairline, 11px, tertiary text. Multi-key hints are separate chips. */
export function Kbd({
  className,
  ...props
}: React.ComponentProps<"kbd">): React.ReactElement {
  return (
    <kbd
      className={cn(
        "pointer-events-none inline-flex h-[18px] min-w-[18px] select-none items-center justify-center gap-1 rounded-sm bg-accent px-1 font-medium font-sans text-[11px] text-muted-foreground leading-none surface-ring [&_svg:not([class*='size-'])]:size-3",
        className,
      )}
      data-slot="kbd"
      {...props}
    />
  );
}

export function KbdGroup({
  className,
  ...props
}: React.ComponentProps<"span">): React.ReactElement {
  return (
    <span
      className={cn("inline-flex items-center gap-1", className)}
      data-slot="kbd-group"
      {...props}
    />
  );
}
