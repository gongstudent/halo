import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  Check,
  Copy,
  Link2,
  List,
} from "lucide-react";
import { MarkdownRenderer } from "./MarkdownRenderer";

export interface TocHeading {
  readonly id: string;
  readonly text: string;
  readonly level: number;
}

export interface ContentReadingPageProps {
  readonly title: string;
  readonly summary: string;
  readonly cover?: string;
  readonly publishedAt: string;
  readonly publishedTime?: string;
  readonly readMinutes: number;
  readonly contentMarkdown?: string;
  readonly contentHtml?: string;
  readonly backHref: string;
  readonly backLabel: string;
  readonly emptyMarkdown: string;
  readonly onShowToast: (msg: string) => void;
  readonly onImageClick: (src: string) => void;
  readonly header?: React.ReactNode;
  readonly footer?: React.ReactNode;
  readonly afterContent?: React.ReactNode;
  readonly metaExtra?: React.ReactNode;
  readonly copySuccessMessage?: string;
  readonly routeKey?: string;
  /** SEO-friendly canonical URL; falls back to the current browser URL. */
  readonly shareUrl?: string;
}

/** Resolve a possibly relative Halo permalink against the current origin. */
export function resolveShareUrl(permalink?: string): string {
  if (typeof window === "undefined") {
    return permalink?.trim() ?? "";
  }
  const value = permalink?.trim();
  if (!value) {
    return window.location.href;
  }
  try {
    return new URL(value, window.location.origin).toString();
  } catch {
    return window.location.href;
  }
}

function formattedDate(date: string): string {
  const parsed = new Date(`${date}T00:00:00`);
  return Number.isNaN(parsed.getTime())
    ? date
    : parsed.toLocaleDateString("zh-CN", { year: "numeric", month: "long", day: "numeric" });
}

function scrollToHeading(id: string) {
  const heading = document.getElementById(id);
  if (heading) {
    heading.scrollIntoView({ behavior: "smooth", block: "start" });
  }
}

export function ContentReadingPage({
  title,
  summary,
  cover,
  publishedAt,
  publishedTime,
  readMinutes,
  contentMarkdown,
  contentHtml,
  backHref,
  backLabel,
  emptyMarkdown,
  onShowToast,
  onImageClick,
  header,
  footer,
  afterContent,
  metaExtra,
  copySuccessMessage = "链接已复制",
  routeKey,
  shareUrl,
}: ContentReadingPageProps) {
  const [progress, setProgress] = useState(0);
  const [headings, setHeadings] = useState<readonly TocHeading[]>([]);
  const [activeHeading, setActiveHeading] = useState("");
  const [copied, setCopied] = useState(false);
  const [coverError, setCoverError] = useState(false);
  const resolvedShareUrl = shareUrl?.trim() || window.location.href;

  const markdown = useMemo(() => {
    if (contentHtml?.trim()) {
      return undefined;
    }
    if (contentMarkdown?.trim().startsWith("<")) {
      return undefined;
    }
    if (/^\s*\{\s*"type"\s*:\s*"doc"/.test(contentMarkdown ?? "")) {
      return undefined;
    }
    return contentMarkdown || emptyMarkdown;
  }, [contentHtml, contentMarkdown, emptyMarkdown]);

  const html = useMemo(() => {
    if (contentHtml?.trim()) {
      return contentHtml;
    }
    if (
      contentMarkdown?.trim().startsWith("<") ||
      /^\s*\{\s*"type"\s*:\s*"doc"/.test(contentMarkdown ?? "")
    ) {
      return contentHtml;
    }
    return undefined;
  }, [contentHtml, contentMarkdown]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "auto" });
  }, [routeKey]);

  useEffect(() => {
    setCoverError(false);
  }, [cover]);

  const parsedHeadings = useCallback((nextHeadings: readonly TocHeading[]) => {
    setHeadings((current) => {
      if (
        current.length === nextHeadings.length &&
        current.every(
          (heading, index) =>
            heading.id === nextHeadings[index]?.id &&
            heading.text === nextHeadings[index]?.text &&
            heading.level === nextHeadings[index]?.level,
        )
      ) {
        return current;
      }
      setActiveHeading(nextHeadings[0]?.id ?? "");
      return nextHeadings;
    });
  }, []);

  useEffect(() => {
    const handleScroll = () => {
      const scrollable = document.documentElement.scrollHeight - window.innerHeight;
      setProgress(scrollable > 0 ? Math.min(1, window.scrollY / scrollable) : 0);

      let current = headings[0]?.id ?? "";
      headings.forEach((heading) => {
        const element = document.getElementById(heading.id);
        if (element && element.getBoundingClientRect().top < 150) {
          current = heading.id;
        }
      });
      setActiveHeading(current);
    };
    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, [headings]);

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(resolvedShareUrl);
      setCopied(true);
      onShowToast(copySuccessMessage);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      onShowToast("复制链接失败");
    }
  }

  return (
    <>
      <div className="fixed inset-x-0 top-0 z-[60] h-[3px] bg-transparent">
        <div
          className="h-full origin-left bg-emerald-500 transition-transform duration-100 ease-out"
          style={{ transform: `scaleX(${progress})` }}
        />
      </div>
      <div className="mx-auto grid w-full max-w-6xl grid-cols-1 gap-12 px-4 pb-8 pt-10 sm:px-6 lg:grid-cols-[minmax(0,720px)_180px] lg:justify-center lg:gap-14">
        <article className="min-w-0">
          <a
            href={backHref}
            className="inline-flex items-center gap-1.5 text-xs text-zinc-400 transition hover:text-zinc-900 dark:text-zinc-600 dark:hover:text-zinc-200"
          >
            <ArrowLeft size={14} /> {backLabel}
          </a>

          <header className="mt-8 border-b border-black/[0.07] pb-7 dark:border-white/[0.07]">
            {header}
            <h1 className="mt-4 text-[1.65rem] font-semibold leading-[1.25] tracking-tight text-zinc-950 dark:text-zinc-50 sm:text-[2rem]">
              {title}
            </h1>
            {summary && (
              <p className="mt-3 text-sm leading-6 text-zinc-500 dark:text-zinc-400">{summary}</p>
            )}
            <div className="mt-4 flex flex-wrap items-center gap-2 font-mono text-[11px] tabular-nums text-zinc-400 dark:text-zinc-600">
              {publishedAt && (
                <>
                  <time dateTime={publishedTime || publishedAt}>{formattedDate(publishedAt)}</time>
                  <span>·</span>
                </>
              )}
              <span>{readMinutes} min read</span>
              {metaExtra && (
                <>
                  <span>·</span>
                  {metaExtra}
                </>
              )}
            </div>
          </header>

          {cover && !coverError && (
            <figure className="mt-7">
              <button
                type="button"
                onClick={() => onImageClick(cover)}
                aria-label="查看封面大图"
                className="group block w-full cursor-zoom-in overflow-hidden rounded-2xl border border-black/[0.08] bg-zinc-100 dark:border-white/[0.08] dark:bg-zinc-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40"
              >
                <img
                  src={cover}
                  alt={title}
                  loading="lazy"
                  onError={() => setCoverError(true)}
                  className="aspect-[16/9] max-h-[420px] w-full object-cover"
                />
              </button>
            </figure>
          )}

          <div className="mt-7">
            <MarkdownRenderer
              markdown={markdown}
              html={html}
              onShowToast={onShowToast}
              onImageClick={onImageClick}
              onHeadingsParsed={parsedHeadings}
            />
          </div>

          <div className="mt-10 flex flex-wrap items-center justify-end gap-3 border-y border-black/[0.06] py-4 dark:border-white/[0.06]">
            {footer}
            <button
              type="button"
              onClick={() => void copyLink()}
              className="inline-flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-500 dark:hover:bg-zinc-900 dark:hover:text-zinc-200"
            >
              {copied ? <Check size={15} /> : <Copy size={15} />}
              {copied ? "已复制" : "复制链接"}
            </button>
          </div>
          {afterContent}
        </article>

        <aside className="hidden lg:block">
          <div className="sticky top-24">
            <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-zinc-400 dark:text-zinc-600">
              <List size={12} /> 目录
            </p>
            {headings.length > 0 ? (
              <nav aria-label="文章目录" className="mt-3 border-l border-black/[0.08] dark:border-white/[0.08]">
                {headings.map((heading) => (
                  <button
                    key={heading.id}
                    type="button"
                    onClick={() => scrollToHeading(heading.id)}
                    className={`-ml-px block w-full border-l py-1.5 text-left text-[11px] leading-5 transition ${
                      heading.level > 2 ? "pl-5" : "pl-3"
                    } ${
                      activeHeading === heading.id
                        ? "border-emerald-500 text-emerald-700 dark:text-emerald-300"
                        : "border-transparent text-zinc-400 hover:text-zinc-700 dark:text-zinc-600 dark:hover:text-zinc-300"
                    }`}
                  >
                    <span className="line-clamp-2">{heading.text}</span>
                  </button>
                ))}
              </nav>
            ) : (
              <p className="mt-3 pl-3 text-[11px] text-zinc-400 dark:text-zinc-600">暂无标题</p>
            )}
            <a
              href={resolvedShareUrl}
              onClick={(event) => {
                event.preventDefault();
                void copyLink();
              }}
              className="mt-8 inline-flex items-center gap-1.5 text-[10px] text-zinc-400 transition hover:text-zinc-700 dark:text-zinc-600 dark:hover:text-zinc-300"
            >
              <Link2 size={12} /> 分享本文
            </a>
          </div>
        </aside>
      </div>
    </>
  );
}

export default ContentReadingPage;
