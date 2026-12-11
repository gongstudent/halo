import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { MessageSquareDashed, Search, X } from "lucide-react";
import { MOCK_ARTICLES, MOCK_MEMOS, generateHeatmapDays } from "../data/mockData";
import { MemoCard } from "../components/memos/MemoCard";
import { MemosSidebar } from "../components/memos/MemosSidebar";
import {
  useMemoReactions,
  usePopScale,
  type ReactionEmoji,
} from "../components/memos/useMemoReactions";
import type { ArticleItem, MemoItem } from "../types/garden";

export interface MemosPageProps {
  readonly memos?: readonly MemoItem[];
  readonly articles?: readonly ArticleItem[];
  readonly onShowToast: (msg: string) => void;
  readonly onOpenImage: (images: readonly string[], index: number) => void;
  readonly onReactMemo?: (
    memoId: string,
    emoji: ReactionEmoji,
    delta: 1 | -1,
  ) => Promise<boolean>;
  readonly initialTag?: string;
}

const REACTION_LABEL: Record<ReactionEmoji, string> = {
  "👍": "点赞",
  "💡": "有启发",
  "🔥": "太赞了",
};

const PAGE_STEP = 15;

export function MemosPage({
  memos = MOCK_MEMOS,
  articles = MOCK_ARTICLES,
  onShowToast,
  onOpenImage,
  onReactMemo,
  initialTag,
}: MemosPageProps) {
  const [activeTag, setActiveTag] = useState<string | null>(initialTag ?? null);
  const [query, setQuery] = useState("");
  const [visibleCount, setVisibleCount] = useState(PAGE_STEP);
  const reactions = useMemoReactions();
  const pop = usePopScale();
  // Guards each `${memo.id}:${emoji}` pair while its request is in flight so
  // rapid double-clicks cannot enqueue a second, contradictory toggle.
  const pendingRef = useRef(new Set<string>());

  useEffect(() => {
    if (initialTag !== undefined) {
      setActiveTag(initialTag);
    }
  }, [initialTag]);

  const heatmapDays = useMemo(
    () => generateHeatmapDays(articles, memos),
    [articles, memos],
  );

  const sorted = useMemo(
    () => [...memos].sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1)),
    [memos],
  );

  const filtered = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    return sorted.filter((memo) => {
      if (activeTag && !memo.tags.includes(activeTag)) {
        return false;
      }
      if (!keyword) {
        return true;
      }
      const haystack = [
        memo.content,
        memo.tags.join(" "),
        memo.location,
        memo.device,
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(keyword);
    });
  }, [activeTag, query, sorted]);

  const visible = useMemo(
    () => filtered.slice(0, visibleCount),
    [filtered, visibleCount],
  );

  // A new filter or search always starts at the first page of results.
  useEffect(() => {
    setVisibleCount(PAGE_STEP);
  }, [activeTag, query]);

  const handleTagClick = useCallback(
    (tag: string) => {
      setActiveTag((current) => {
        const next = current === tag ? null : tag;
        if (next) {
          onShowToast(`正在查看 #${next}`);
        }
        return next;
      });
    },
    [onShowToast],
  );

  const clearTag = useCallback(() => setActiveTag(null), []);
  const clearFilters = useCallback(() => {
    setActiveTag(null);
    setQuery("");
  }, []);
  const hasActiveFilter = Boolean(activeTag) || Boolean(query.trim());
  const remaining = filtered.length - visible.length;

  const handleReact = useCallback(
    (memo: MemoItem, emoji: ReactionEmoji) => {
      const pendingKey = `${memo.id}:${emoji}`;
      if (pendingRef.current.has(pendingKey)) {
        return;
      }

      // Each visitor may hold at most one reaction per (memo, emoji): an
      // already-reacted pill cancels (delta -1), otherwise it reacts (delta 1).
      const currentlyReacted = reactions.hasReacted(memo.id, emoji);
      const delta: 1 | -1 = currentlyReacted ? -1 : 1;
      const added = delta === 1;
      const message = added
        ? `已${REACTION_LABEL[emoji]}`
        : `已取消${REACTION_LABEL[emoji]}`;

      if (onReactMemo) {
        pendingRef.current.add(pendingKey);
        if (added) {
          pop.trigger(emoji);
        }
        void onReactMemo(memo.id, emoji, delta)
          .then((ok) => {
            if (ok) {
              // The server count is authoritative; only record our own state.
              reactions.setServerReacted(memo.id, emoji, added);
            } else {
              // Offline / mock fallback: toggle the local 0 <-> 1 offset.
              reactions.toggle(memo.id, emoji);
            }
            onShowToast(message);
          })
          .finally(() => {
            pendingRef.current.delete(pendingKey);
          });
        return;
      }

      // No backend at all: toggle the local 0 <-> 1 offset directly.
      const toggledOn = reactions.toggle(memo.id, emoji);
      if (toggledOn) {
        pop.trigger(emoji);
      }
      onShowToast(toggledOn ? `已${REACTION_LABEL[emoji]}` : `已取消${REACTION_LABEL[emoji]}`);
    },
    [onReactMemo, reactions, pop, onShowToast],
  );

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <header className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)] sm:text-3xl">
          碎碎念
        </h1>
        <p className="mt-2 text-sm text-[var(--text-secondary)]">
          零散的想法、读到的好句子和日常折腾，比文章更轻，比朋友圈更长。
        </p>
      </header>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,7fr)_minmax(0,3fr)]">
        <section className="min-w-0" aria-label="碎碎念时间轴">
          <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center">
            <label className="relative block w-full sm:max-w-xs">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="搜索内容、标签、地点或设备"
                aria-label="搜索碎碎念"
                className="h-9 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] pr-8 pl-9 text-xs text-[var(--text-primary)] outline-none transition-colors placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] [&::-webkit-search-cancel-button]:hidden"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  aria-label="清除搜索"
                  className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-1 text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)]"
                >
                  <X className="h-3 w-3" aria-hidden="true" />
                </button>
              )}
            </label>
            <span className="font-mono text-[11px] tabular-nums text-[var(--text-muted)] sm:ml-auto">
              {filtered.length} 条
              {hasActiveFilter ? "（已筛选）" : ""}
            </span>
          </div>

          {hasActiveFilter && (
            <div className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-[var(--accent)]/30 bg-[var(--accent)]/5 px-4 py-2.5 text-xs text-[var(--text-secondary)]">
              <span className="min-w-0 truncate">
                {activeTag && (
                  <>
                    标签 <span className="font-medium text-[var(--accent)]">#{activeTag}</span>
                  </>
                )}
                {activeTag && query.trim() && <span className="mx-1.5">·</span>}
                {query.trim() && (
                  <>
                    关键词 <span className="font-medium text-[var(--text-primary)]">“{query.trim()}”</span>
                  </>
                )}
              </span>
              <button
                type="button"
                onClick={clearFilters}
                className="shrink-0 rounded-md px-2 py-1 text-[var(--accent)] transition-colors hover:bg-[var(--accent)]/10"
              >
                显示全部
              </button>
            </div>
          )}

          {filtered.length > 0 ? (
            <div className="flex flex-col gap-4">
              {visible.map((memo) => (
                <MemoCard
                  key={memo.id}
                  memo={memo}
                  activeTag={activeTag ?? undefined}
                  deltaFor={reactions.deltaFor}
                  hasReacted={reactions.hasReacted}
                  popping={pop.popping}
                  onTagClick={handleTagClick}
                  onReact={handleReact}
                  onOpenImage={onOpenImage}
                />
              ))}
              {remaining > 0 && (
                <button
                  type="button"
                  onClick={() => setVisibleCount((current) => current + PAGE_STEP)}
                  className="mx-auto mt-1 inline-flex h-9 items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] px-4 text-xs font-medium text-[var(--text-primary)] transition-all hover:border-[var(--border-hover)] active:scale-95"
                >
                  显示更多碎碎念
                  <span className="ml-2 font-mono tabular-nums text-[var(--text-muted)]">
                    +{Math.min(PAGE_STEP, remaining)}
                  </span>
                </button>
              )}
            </div>
          ) : (
            <div className="flex flex-col items-center rounded-2xl border border-dashed border-[var(--border-hairline)] bg-[var(--bg-card)] px-6 py-16 text-center">
              <span className="inline-flex h-14 w-14 items-center justify-center rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--text-muted)]">
                <MessageSquareDashed className="h-6 w-6" aria-hidden="true" />
              </span>
              <h2 className="mt-4 text-sm font-semibold text-[var(--text-primary)]">
                {hasActiveFilter ? "没有匹配的碎碎念" : "还没有碎碎念"}
              </h2>
              <p className="mt-1.5 text-xs text-[var(--text-secondary)]">
                {hasActiveFilter ? "换个关键词或标签看看，或者清除筛选。" : "新的碎片会出现在这里。"}
              </p>
              <button
                type="button"
                onClick={clearFilters}
                className="mt-5 inline-flex h-9 items-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3.5 text-xs font-medium text-[var(--text-primary)] transition-all hover:border-[var(--border-hover)] active:scale-95"
              >
                {hasActiveFilter ? "清除筛选" : "刷新看看"}
              </button>
            </div>
          )}
        </section>

        <MemosSidebar
          memos={memos}
          heatmapDays={heatmapDays}
          activeTag={activeTag}
          onTagClick={handleTagClick}
          onClearTag={clearTag}
        />
      </div>
    </div>
  );
}

export default MemosPage;
