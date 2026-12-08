import type React from "react";
import { AlertTriangle } from "lucide-react";

export interface ToolFrameProps {
  readonly title: string;
  readonly hint?: string;
  readonly error?: string | null;
  readonly children: React.ReactNode;
  readonly actions?: React.ReactNode;
}

/**
 * Shared chrome for interactive tools: a labelled mono editor surface with
 * an optional toolbar slot and an inline error strip beneath it.
 */
export function ToolFrame({ title, hint, error, children, actions }: ToolFrameProps) {
  return (
    <div className="flex min-h-0 flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-baseline gap-2">
          <h4 className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
            {title}
          </h4>
          {hint && <span className="text-[11px] text-[var(--text-muted)]">{hint}</span>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-1.5">{actions}</div>}
      </div>
      <div
        className={`overflow-hidden rounded-xl border bg-[var(--bg-subtle)] transition-colors duration-150 ${
          error
            ? "border-red-300 dark:border-red-900/70"
            : "border-[var(--border-hairline)] focus-within:border-[var(--accent)]"
        }`}
      >
        {children}
      </div>
      {error && (
        <p
          role="alert"
          className="flex items-start gap-1.5 text-xs text-red-600 dark:text-red-400"
        >
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="font-mono tabular-nums leading-relaxed">{error}</span>
        </p>
      )}
    </div>
  );
}

export default ToolFrame;
