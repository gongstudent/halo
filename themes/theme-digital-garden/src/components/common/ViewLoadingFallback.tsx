import { LoaderCircle } from "lucide-react";

export interface ViewLoadingFallbackProps {
  readonly label?: string;
  readonly compact?: boolean;
}

/** Minimal theme-matching skeleton used by route and tool lazy boundaries. */
export function ViewLoadingFallback({
  label = "正在加载",
  compact = false,
}: ViewLoadingFallbackProps) {
  if (compact) {
    return (
      <div
        className="flex items-center justify-center gap-2 py-10 text-xs text-zinc-400 dark:text-zinc-500"
        role="status"
        aria-live="polite"
      >
        <LoaderCircle size={14} className="animate-spin" aria-hidden="true" />
        <span>{label}</span>
      </div>
    );
  }
  return (
    <div
      className="mx-auto w-full max-w-6xl px-4 pt-10 pb-8 sm:px-6 lg:px-8"
      role="status"
      aria-live="polite"
      aria-label={label}
    >
      <div className="flex items-center gap-2 text-xs text-zinc-400 dark:text-zinc-500">
        <LoaderCircle size={14} className="animate-spin" aria-hidden="true" />
        <span>{label}</span>
      </div>
      <div className="mt-6 h-7 w-40 animate-pulse rounded-md bg-zinc-100 dark:bg-zinc-900" />
      <div className="mt-3 h-3 w-64 max-w-full animate-pulse rounded bg-zinc-100 dark:bg-zinc-900" />
      <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2, 3, 4, 5].map((item) => (
          <div
            key={item}
            className="h-28 animate-pulse rounded-xl border border-black/[0.06] bg-zinc-50 dark:border-white/[0.06] dark:bg-zinc-900/50"
          />
        ))}
      </div>
    </div>
  );
}

export default ViewLoadingFallback;
