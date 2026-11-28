"use client";

import { mergeProps } from "@base-ui/react/merge-props";
import { useRender } from "@base-ui/react/use-render";
import { cva, type VariantProps } from "class-variance-authority";
import type * as React from "react";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/utils";

/**
 * Linear buttons (measured): 13px/510, radius 6 in the app (pill on marketing), heights 24/28/32/40,
 * transition .16s ease-out-quad, press = scale(.97) + brightness(98%). Hover on ghost surfaces is instant.
 * coss's Button structure (Base UI `render`, `loading`), Linear's variants.
 */
export const buttonVariants = cva(
  "relative inline-flex shrink-0 cursor-pointer select-none items-center justify-center gap-1.5 whitespace-nowrap font-medium text-sm outline-none transition-[background-color,color,box-shadow,transform,filter,opacity] duration-160 ease-out focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background active:scale-[.97] active:brightness-[.98] disabled:pointer-events-none disabled:opacity-40 data-loading:select-none data-loading:text-transparent [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-3.5",
  {
    defaultVariants: { size: "sm", variant: "secondary", shape: "default" },
    variants: {
      variant: {
        primary:
          "bg-primary text-primary-foreground shadow-[0_.5px_1px_1px_#0000004c] hover:brightness-110 *:data-[slot=button-loading-indicator]:text-primary-foreground",
        secondary:
          "bg-accent text-text-secondary surface-ring hover:bg-selected hover:text-foreground *:data-[slot=button-loading-indicator]:text-foreground",
        ghost:
          "text-muted-foreground hover:bg-accent hover:text-foreground hover:duration-0 *:data-[slot=button-loading-indicator]:text-foreground",
        invert:
          "bg-invert text-invert-foreground hover:bg-invert-hover *:data-[slot=button-loading-indicator]:text-invert-foreground",
        danger:
          "bg-destructive text-primary-foreground hover:brightness-90 *:data-[slot=button-loading-indicator]:text-primary-foreground",
        link: "h-auto px-0 text-link underline-offset-4 hover:underline",
      },
      size: {
        xs: "h-6 rounded-md px-2 text-xs",
        sm: "h-7 rounded-md px-2.5",
        md: "h-8 rounded-md px-3",
        lg: "h-10 rounded-lg px-4 text-base",
        icon: "size-7 rounded-full",
        "icon-sm": "size-6 rounded-md",
      },
      shape: { default: "", pill: "rounded-full" },
    },
  },
);

export interface ButtonProps extends useRender.ComponentProps<"button"> {
  variant?: VariantProps<typeof buttonVariants>["variant"];
  size?: VariantProps<typeof buttonVariants>["size"];
  shape?: VariantProps<typeof buttonVariants>["shape"];
  loading?: boolean;
}

export function Button({
  className,
  variant,
  size,
  shape,
  render,
  children,
  loading = false,
  disabled: disabledProp,
  ...props
}: ButtonProps): React.ReactElement {
  const defaultProps = {
    children: (
      <>
        {children}
        {loading && (
          <Spinner
            className="pointer-events-none absolute"
            data-slot="button-loading-indicator"
          />
        )}
      </>
    ),
    className: cn(buttonVariants({ className, size, variant, shape })),
    "aria-disabled": loading || undefined,
    "data-loading": loading ? "" : undefined,
    "data-slot": "button",
    disabled: Boolean(loading || disabledProp),
    type: render ? undefined : ("button" as const),
  };

  return useRender({
    defaultTagName: "button",
    props: mergeProps<"button">(defaultProps, props),
    render,
  });
}
