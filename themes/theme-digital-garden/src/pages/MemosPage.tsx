import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { MessageSquareDashed } from "lucide-react";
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
  /** Whether memo cards should expose the raw memo ID. Off by default. */
  readonly showMemoId?: boolean;
}

const REACTION_LABEL: Record<ReactionEmoji, string> = {
  "👍": "点赞",
  "💡": "有启发",
  "🔥": "太赞了",
};

export function MemosPage({
  memos = MOCK_MEMOS,
  articles = MOCK_ARTICLES,
  onShowToast,
  onOpenImage,
  onReactMemo,
  initialTag,
  showMemoId = false,
}: MemosPageProps) {
  const [activeTag, setActiveTag] = useState<string | null>(initialTag ?? null);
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

  const visible = useMemo(
    () => (activeTag ? sorted.filter((memo) => memo.tags.includes(activeTag)) : sorted),
    [activeTag, sorted],
  );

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
          {activeTag && (
            <div className="mb-4 flex items-center justify-between rounded-xl border border-[var(--accent)]/30 bg-[var(--accent)]/5 px-4 py-2.5 text-xs text-[var(--text-secondary)]">
              <span>
                正在筛选 <span className="font-medium text-[var(--accent)]">#{activeTag}</span>
                <span className="ml-2 font-mono tabular-nums text-[var(--text-muted)]">
                  {visible.length} 条
                </span>
              </span>
              <button
                type="button"
                onClick={clearTag}
                className="rounded-md px-2 py-1 text-[var(--accent)] transition-colors hover:bg-[var(--accent)]/10"
              >
                显示全部
              </button>
            </div>
          )}

          {visible.length > 0 ? (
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
                  showMemoId={showMemoId}
                />
              ))}
            </div>
          ) : (
            <div className="flex flex-col items-center rounded-2xl border border-dashed border-[var(--border-hairline)] bg-[var(--bg-card)] px-6 py-16 text-center">
              <span className="inline-flex h-14 w-14 items-center justify-center rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--text-muted)]">
                <MessageSquareDashed className="h-6 w-6" aria-hidden="true" />
              </span>
              <h2 className="mt-4 text-sm font-semibold text-[var(--text-primary)]">
                这个标签下还没有碎碎念
              </h2>
              <p className="mt-1.5 text-xs text-[var(--text-secondary)]">换个标签看看，或者清除筛选。</p>
              <button
                type="button"
                onClick={clearTag}
                className="mt-5 inline-flex h-9 items-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3.5 text-xs font-medium text-[var(--text-primary)] transition-all hover:border-[var(--border-hover)] active:scale-95"
              >
                清除筛选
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
