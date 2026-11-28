import { mergeProps } from "@base-ui/react/merge-props";
import { useRender } from "@base-ui/react/use-render";
import type * as React from "react";
import { cn } from "@/lib/utils";

/**
 * Linear nav item / list row (measured): 28px, padding 0 7px, radius 8, gap 8, 13px/510 in text-secondary,
 * 14px icon. Hover and selected share the same tint; hover-in is instant (Linear changelog 2026-06-04).
 * Renders a button; `render` swaps the element (a link, for instance), as for every coss primitive.
 */
export function Row({
  className,
  selected,
  size = "sm",
  render,
  ...props
}: useRender.ComponentProps<"button"> & {
  selected?: boolean;
  size?: "sm" | "md" | "lg";
}): React.ReactElement {
  const defaultProps = {
    "aria-current": selected ? ("true" as const) : undefined,
    className: cn(
      "flex w-full min-w-0 items-center gap-2 rounded-lg px-[7px] text-left font-medium text-sm text-text-secondary outline-none transition-colors duration-100 hover:bg-accent hover:duration-0 focus-visible:ring-2 focus-visible:ring-ring data-selected:bg-selected data-selected:text-foreground [&_svg:not([class*=size-])]:size-3.5",
      size === "sm" && "h-7",
      size === "md" && "h-8",
      size === "lg" && "h-10 px-3",
      className,
    ),
    "data-selected": selected ? "" : undefined,
    "data-slot": "row",
    type: render ? undefined : ("button" as const),
  };

  return useRender({
    defaultTagName: "button",
    props: mergeProps<"button">(defaultProps, props),
    render,
  });
}
