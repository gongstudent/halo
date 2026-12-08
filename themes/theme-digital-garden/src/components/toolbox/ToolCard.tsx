import { memo } from "react";
import { ExternalLink, Star } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import {
  ArrowLeftRight,
  Binary,
  Braces,
  CalendarClock,
  Clock,
  Fingerprint,
  MessageSquareCode,
  Regex,
  Wrench,
} from "lucide-react";
import type { ToolItem } from "../../types/garden";

export interface ToolCardProps {
  readonly tool: ToolItem;
  readonly starred: boolean;
  readonly onOpen: (tool: ToolItem) => void;
  readonly onToggleStar: (tool: ToolItem) => void;
}

const ICONS: Record<string, LucideIcon> = {
  Braces,
  Clock,
  MessageSquareCode,
  Binary,
  Fingerprint,
  ArrowLeftRight,
  CalendarClock,
  Regex,
};

export function toolIcon(iconName: string): LucideIcon {
  return ICONS[iconName] ?? Wrench;
}

function ToolCardComponent({ tool, starred, onOpen, onToggleStar }: ToolCardProps) {
  const Icon = toolIcon(tool.iconName);
  const interactive = Boolean(tool.interactiveId);

  return (
    <article
      className="group relative flex flex-col rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-card)] p-5 transition-[transform,border-color,background-color] duration-150 ease-out hover:-translate-y-0.5 hover:border-[var(--border-hover)]"
    >
      <button
        type="button"
        onClick={() => onToggleStar(tool)}
        aria-pressed={starred}
        aria-label={starred ? `取消收藏 ${tool.name}` : `收藏 ${tool.name}`}
        className={`absolute top-3 right-3 inline-flex h-8 w-8 items-center justify-center rounded-full transition-[transform,color,opacity] duration-150 active:scale-90 ${
          starred
            ? "text-[var(--accent)]"
            : "text-[var(--text-muted)] opacity-0 group-hover:opacity-100 focus-visible:opacity-100 hover:text-[var(--text-primary)]"
        }`}
      >
        <Star className={`h-4 w-4 ${starred ? "fill-current" : ""}`} aria-hidden="true" />
      </button>

      <button
        type="button"
        onClick={() => onOpen(tool)}
        className="flex flex-1 flex-col text-left outline-none transition-transform duration-150 active:scale-[0.99]"
      >
        <div className="flex items-start justify-between gap-3">
          <span
            className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${
              interactive
                ? "border-[var(--accent)]/30 bg-[var(--accent)]/10 text-[var(--accent)]"
                : "border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]"
            }`}
          >
            <Icon className="h-5 w-5" aria-hidden="true" />
          </span>
          <span className="rounded-full border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2 py-0.5 text-[10px] text-[var(--text-muted)] transition-colors group-hover:border-[var(--border-hover)]">
            {tool.category}
          </span>
        </div>

        <h3 className="mt-4 flex items-center gap-1.5 text-sm font-semibold tracking-tight text-[var(--text-primary)]">
          {tool.name}
          <ExternalLink
            className="h-3 w-3 -translate-x-1 text-[var(--accent)] opacity-0 transition-[transform,opacity] duration-150 group-hover:translate-x-0 group-hover:opacity-100"
            aria-hidden="true"
          />
        </h3>
        <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[var(--text-secondary)]">
          {tool.description}
        </p>

        <div className="mt-4 flex items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
          <span>{tool.badge ?? (interactive ? "可直接使用" : "即将上线")}</span>
          <span className="font-mono tabular-nums">{interactive ? "在线工具" : "规划中"}</span>
        </div>
      </button>
    </article>
  );
}

export const ToolCard = memo(ToolCardComponent);

export default ToolCard;
