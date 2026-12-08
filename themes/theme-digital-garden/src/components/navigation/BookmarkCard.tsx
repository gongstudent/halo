import { memo, useState } from "react";
import { ExternalLink } from "lucide-react";
import type { BookmarkItem } from "../../types/garden";

export interface BookmarkCardProps {
  readonly item: BookmarkItem;
}

/** Stable per-name gradient so the fallback monogram never flickers between renders. */
const GRADIENTS = [
  "from-emerald-500 to-teal-600",
  "from-zinc-600 to-zinc-800",
  "from-cyan-600 to-emerald-700",
  "from-slate-600 to-emerald-700",
  "from-teal-600 to-slate-700",
] as const;

function gradientFor(name: string): string {
  let hash = 0;
  for (const ch of name) {
    hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  }
  return GRADIENTS[hash % GRADIENTS.length];
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

function monogramOf(name: string): string {
  const first = name.trim().charAt(0);
  return /[a-z]/i.test(first) ? first.toUpperCase() : first;
}

export const BookmarkCard = memo(function BookmarkCard({ item }: BookmarkCardProps) {
  const [broken, setBroken] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const showImage = Boolean(item.faviconUrl) && !broken;

  return (
    <a
      href={item.url}
      target="_blank"
      rel="noopener noreferrer"
      className="group relative flex h-full flex-col rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-card)] p-4 transition-all duration-200 ease-out hover:-translate-y-0.5 hover:border-[var(--border-hover)]"
    >
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className={`relative flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-gradient-to-br text-sm font-bold text-white shadow-inner ${gradientFor(
            item.name,
          )}`}
        >
          <span>{monogramOf(item.name)}</span>
          {showImage && (
            <img
              src={item.faviconUrl}
              alt=""
              width={40}
              height={40}
              loading="lazy"
              decoding="async"
              onLoad={(event) => {
                if (event.currentTarget.naturalWidth > 0) {
                  setLoaded(true);
                } else {
                  setBroken(true);
                }
              }}
              onError={() => setBroken(true)}
              className={`absolute inset-0 h-full w-full bg-white object-contain p-1.5 transition-opacity duration-150 dark:bg-[var(--bg-subtle)] ${
                loaded ? "opacity-100" : "opacity-0"
              }`}
            />
          )}
        </span>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <h3 className="truncate text-sm font-semibold tracking-tight text-[var(--text-primary)]">
              {item.name}
            </h3>
            <ExternalLink
              className="h-3 w-3 shrink-0 -translate-x-1 text-[var(--accent)] opacity-0 transition-all duration-150 group-hover:translate-x-0 group-hover:opacity-100"
              aria-hidden="true"
            />
          </div>
          <p className="truncate font-mono text-[10px] text-[var(--text-muted)]">{hostOf(item.url)}</p>
        </div>
      </div>

      <p className="mt-3 line-clamp-2 text-xs leading-relaxed text-[var(--text-secondary)]">
        {item.comment}
      </p>

      <div className="mt-auto flex flex-wrap gap-1.5 pt-3">
        {item.tags.map((tag) => (
          <span
            key={tag}
            className="rounded-full border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2 py-0.5 text-[10px] text-[var(--text-muted)]"
          >
            {tag}
          </span>
        ))}
      </div>
    </a>
  );
});

export default BookmarkCard;
