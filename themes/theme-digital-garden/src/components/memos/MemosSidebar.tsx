import { Hash, X } from "lucide-react";
import type { HeatmapDay, MemoItem } from "../../types/garden";
import { HeatmapGrid } from "../common/HeatmapGrid";

export interface MemosSidebarProps {
  readonly memos: readonly MemoItem[];
  readonly heatmapDays: readonly HeatmapDay[];
  readonly activeTag: string | null;
  readonly onTagClick: (tag: string) => void;
  readonly onClearTag: () => void;
}

export function MemosSidebar({
  memos,
  heatmapDays,
  activeTag,
  onTagClick,
  onClearTag,
}: MemosSidebarProps) {
  const tagCounts = new Map<string, number>();
  for (const memo of memos) {
    for (const tag of memo.tags) {
      tagCounts.set(tag, (tagCounts.get(tag) ?? 0) + 1);
    }
  }
  const tags = [...tagCounts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const thisMonth = new Date().toISOString().slice(0, 7);
  const monthCount = memos.filter((memo) => memo.createdAt.startsWith(thisMonth)).length;

  const stats: readonly { label: string; value: number | string }[] = [
    { label: "碎碎念", value: memos.length },
    { label: "标签", value: tags.length },
    { label: "本月", value: monthCount },
  ];

  return (
    <aside className="flex flex-col gap-4 lg:sticky lg:top-[88px]">
      <section className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-card)] p-5">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
          统计
        </h2>
        <dl className="mt-3 grid grid-cols-3 gap-2">
          {stats.map((stat) => (
            <div key={stat.label} className="flex flex-col gap-0.5">
              <dt className="text-[11px] text-[var(--text-muted)]">{stat.label}</dt>
              <dd className="font-mono text-xl font-semibold tabular-nums text-[var(--text-primary)]">
                {stat.value}
              </dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-card)] p-5">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
          最近 12 周
        </h2>
        <div className="mt-3">
          <HeatmapGrid days={heatmapDays} compact />
        </div>
      </section>

      <section className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-card)] p-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
            <Hash className="h-3.5 w-3.5" aria-hidden="true" />
            标签
          </h2>
          {activeTag && (
            <button
              type="button"
              onClick={onClearTag}
              className="inline-flex h-6 items-center gap-1 rounded-full border border-[var(--accent)]/40 bg-[var(--accent)]/10 px-2 text-[11px] text-[var(--accent)] transition-colors hover:bg-[var(--accent)]/20"
            >
              <X className="h-3 w-3" aria-hidden="true" />
              清除筛选
            </button>
          )}
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {tags.map(([tag, count]) => {
            const active = activeTag === tag;
            return (
              <button
                key={tag}
                type="button"
                onClick={() => onTagClick(tag)}
                aria-pressed={active}
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs transition-all duration-150 active:scale-95 ${
                  active
                    ? "border-[var(--accent)] bg-[var(--accent)] text-white"
                    : "border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-hover)] hover:text-[var(--text-primary)]"
                }`}
              >
                <span>{tag}</span>
                <span
                  className={`font-mono text-[10px] tabular-nums ${
                    active ? "text-white/80" : "text-[var(--text-muted)]"
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </section>
    </aside>
  );
}

export default MemosSidebar;
