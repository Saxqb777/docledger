import { clsx } from "clsx";

type Variant = "default" | "review" | "confirmed" | "draft" | "failed" | "processing";

const styles: Record<Variant, string> = {
  default: "bg-ink-100 text-ink-600",
  draft: "bg-ink-100 text-ink-500",
  review: "bg-amber-100 text-amber-700",
  confirmed: "bg-emerald-100 text-emerald-700",
  failed: "bg-red-100 text-red-600",
  processing: "bg-accent-100 text-accent-700",
};

export function Badge({
  children,
  variant = "default",
  className,
}: {
  children: React.ReactNode;
  variant?: Variant;
  className?: string;
}) {
  return (
    <span
      className={clsx(
        "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium",
        styles[variant],
        className,
      )}
    >
      {children}
    </span>
  );
}
