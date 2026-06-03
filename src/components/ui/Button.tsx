"use client";

import { clsx } from "clsx";
import { type ButtonHTMLAttributes, forwardRef } from "react";
import { Spinner } from "./Spinner";

type Variant = "primary" | "secondary" | "ghost" | "danger";
type Size = "sm" | "md" | "lg";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  (
    { className, variant = "primary", size = "md", loading, disabled, children, ...props },
    ref,
  ) => (
    <button
      ref={ref}
      disabled={disabled || loading}
      className={clsx(
        "inline-flex items-center justify-center font-medium rounded-lg transition-colors",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-500 focus-visible:ring-offset-2",
        "disabled:pointer-events-none",
        variant === "primary" &&
          "bg-accent-500 text-white hover:bg-accent-600 disabled:bg-accent-300",
        variant === "secondary" &&
          "border border-ink-200 bg-white text-ink-700 hover:bg-ink-50 disabled:text-ink-300",
        variant === "ghost" &&
          "text-ink-600 hover:text-ink-900 hover:bg-ink-100 disabled:text-ink-300",
        variant === "danger" && "bg-red-500 text-white hover:bg-red-600",
        size === "sm" && "text-xs px-2.5 py-1.5 gap-1.5",
        size === "md" && "text-sm px-4 py-2 gap-2",
        size === "lg" && "text-base px-5 py-2.5 gap-2",
        className,
      )}
      {...props}
    >
      {loading && <Spinner className="shrink-0" />}
      {children}
    </button>
  ),
);
Button.displayName = "Button";
