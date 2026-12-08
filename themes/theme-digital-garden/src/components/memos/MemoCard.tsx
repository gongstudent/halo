import { Calendar, Flame, Lightbulb, MapPin, Smartphone, ThumbsUp } from "lucide-react";
import type { MemoItem } from "../../types/garden";
import { MemoContent } from "./MemoContent";
import { REACTION_EMOJIS, type ReactionEmoji } from "./useMemoReactions";

const REACTION_ICON: Record<ReactionEmoji, typeof ThumbsUp> = {
  "👍": ThumbsUp,
  "💡": Lightbulb,
  "🔥": Flame,
};

export interface MemoCardProps {
  readonly memo: MemoItem;
  readonly activeTag?: string;
  readonly deltaFor: (memoId: string, emoji: ReactionEmoji) => number;
  readonly hasReacted: (memoId: string, emoji: ReactionEmoji) => boolean;
  readonly popping: ReactionEmoji | null;
  readonly onTagClick: (tag: string) => void;
  readonly onReact: (memo: MemoItem, emoji: ReactionEmoji) => void;
  readonly onOpenImage: (images: readonly string[], index: number) => void;
  /** Whether to expose the raw memo ID in the card footer. Off by default. */
  readonly showMemoId?: boolean;
}

/** 1 → single, 2 → two-up, 3 → one large + two stacked, 4 → 2×2. */
const GRID_BY_COUNT: Record<number, string> = {
  1: "grid-cols-1",
  2: "grid-cols-2",
  3: "grid-cols-2",
  4: "grid-cols-2",
};

export function MemoCard({
  memo,
  activeTag,
  deltaFor,
  hasReacted,
  popping,
  onTagClick,
  onReact,
  onOpenImage,
  showMemoId = false,
}: MemoCardProps) {
  const images = memo.images ?? [];
  const [date, time = ""] = memo.createdAt.split(" ");

  return (
    <article className="group relative rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-card)] p-5 transition-colors duration-200 hover:border-[var(--border-hover)] sm:p-6">
      <header className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
        <span className="inline-flex items-center gap-1">
          <Calendar className="h-3 w-3" aria-hidden="true" />
          <time dateTime={memo.createdAt.replace(" ", "T")}>{date}</time>
          <span>{time}</span>
        </span>
        <span className="inline-flex items-center gap-1">
          <Smartphone className="h-3 w-3" aria-hidden="true" />
          {memo.device}
        </span>
        <span className="inline-flex items-center gap-1">
          <MapPin className="h-3 w-3" aria-hidden="true" />
          {memo.location}
        </span>
      </header>

      <div className="mt-3">
        <MemoContent content={memo.content} onTagClick={onTagClick} />
      </div>

      {memo.tags.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {memo.tags.map((tag) => {
            const active = activeTag === tag;
            return (
              <button
                key={tag}
                type="button"
                onClick={() => onTagClick(tag)}
                aria-pressed={active}
                className={`rounded-full border px-2 py-0.5 text-[11px] transition-colors ${
                  active
                    ? "border-[var(--accent)] bg-[var(--accent)]/10 text-[var(--accent)]"
                    : "border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--text-muted)] hover:border-[var(--border-hover)] hover:text-[var(--text-secondary)]"
                }`}
              >
                #{tag}
              </button>
            );
          })}
        </div>
      )}

      {images.length > 0 && (
        <div className={`mt-4 grid gap-2 ${GRID_BY_COUNT[images.length] ?? "grid-cols-2"}`}>
          {images.map((src, index) => {
            const spanTwo = images.length === 3 && index === 0;
            return (
              <button
                key={`${src.slice(-16)}-${index}`}
                type="button"
                onClick={() => onOpenImage(images, index)}
                aria-label={`查看第 ${index + 1} 张图片`}
                className={`group/img relative aspect-[4/3] overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] outline-none transition-opacity focus-visible:ring-2 focus-visible:ring-[var(--accent)]/50 ${
                  spanTwo ? "col-span-2 aspect-[16/9]" : ""
                }`}
              >
                <img
                  src={src}
                  alt=""
                  loading="lazy"
                  decoding="async"
                  className="h-full w-full object-cover transition-transform duration-300 ease-out group-hover/img:scale-[1.03]"
                />
              </button>
            );
          })}
        </div>
      )}

      <footer className="mt-4 flex items-center justify-between gap-3 border-t border-[var(--border-hairline)] pt-3">
        <div className="flex items-center gap-1.5">
          {REACTION_EMOJIS.map((emoji) => {
            const seed = memo.reactions.find((r) => r.emoji === emoji)?.count ?? 0;
            const mine = hasReacted(memo.id, emoji);
            const count = seed + deltaFor(memo.id, emoji);
            const isPopping = popping === emoji;
            const Icon = REACTION_ICON[emoji];
            return (
              <button
                key={emoji}
                type="button"
                onClick={() => onReact(memo, emoji)}
                aria-pressed={mine}
                aria-label={`${mine ? "取消" : ""}${emoji}，当前 ${count} 个`}
                className={`inline-flex h-8 items-center gap-1.5 rounded-full border px-2.5 text-xs tabular-nums transition-all duration-200 ease-out active:scale-90 ${
                  mine
                    ? "border-[var(--accent)]/50 bg-[var(--accent)]/10 text-[var(--accent)]"
                    : "border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-muted)] hover:border-[var(--border-hover)] hover:text-[var(--text-secondary)]"
                } ${isPopping ? "scale-110" : ""}`}
              >
                <Icon
                  className={`h-3.5 w-3.5 transition-transform duration-300 ${
                    isPopping ? "scale-125" : "scale-100"
                  }`}
                  aria-hidden="true"
                />
                <span className="font-mono">{count > 0 ? count : ""}</span>
              </button>
            );
          })}
        </div>
        {showMemoId && (
          <span className="font-mono text-[10px] text-[var(--text-muted)] opacity-0 transition-opacity group-hover:opacity-100">
            {memo.id}
          </span>
        )}
      </footer>
    </article>
  );
}

export default MemoCard;
