import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  Heart,
  Link2,
  List,
} from "lucide-react";
import { MarkdownRenderer } from "../components/common/MarkdownRenderer";
import type { ArticleItem } from "../types/garden";

export interface ArticleDetailPageProps {
  readonly articles: readonly ArticleItem[];
  readonly slug: string;
  readonly onShowToast: (msg: string) => void;
  readonly onImageClick: (src: string) => void;
}

interface TocHeading {
  readonly id: string;
  readonly text: string;
  readonly level: number;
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

export function ArticleDetailPage({
  articles,
  slug,
  onShowToast,
  onImageClick,
}: ArticleDetailPageProps) {
  const [progress, setProgress] = useState(0);
  const [headings, setHeadings] = useState<readonly TocHeading[]>([]);
  const [activeHeading, setActiveHeading] = useState("");
  const [liked, setLiked] = useState(false);
  const [copied, setCopied] = useState(false);
  const [hydratedArticle, setHydratedArticle] = useState<ArticleItem | null>(null);

  const articleIndex = articles.findIndex((article) => article.slug === slug);
  const baseArticle = articleIndex >= 0 ? articles[articleIndex] : undefined;
  const article =
    hydratedArticle?.slug === slug ? hydratedArticle : baseArticle;
  const previous = articleIndex > 0 ? articles[articleIndex - 1] : undefined;
  const next =
    articleIndex >= 0 && articleIndex < articles.length - 1
      ? articles[articleIndex + 1]
      : undefined;

  const markdown = useMemo(() => {
    if (
      article?.source === "halo" &&
      article.contentHtml &&
      article.contentHtml.trim()
    ) {
      return undefined;
    }
    if (article?.contentMarkdown?.trim().startsWith("<")) {
      return undefined;
    }
    if (/^\s*\{\s*"type"\s*:\s*"doc"/.test(article?.contentMarkdown ?? "")) {
      return undefined;
    }
    if (article?.contentMarkdown) {
      return article.contentMarkdown;
    }
    if (article?.contentHtml) {
      return undefined;
    }
    return (
      article?.summary ||
      [
        "这篇文章似乎还没有内容。",
        "",
        "## 从这里继续",
        "",
        "回到文章列表，挑一篇感兴趣的内容继续阅读。",
      ].join("\n")
    );
  }, [article]);

  const html = useMemo(() => {
    if (
      article?.source === "halo" &&
      article.contentHtml &&
      article.contentHtml.trim()
    ) {
      return article.contentHtml;
    }
    if (
      article?.contentHtml &&
      (!article.contentMarkdown ||
        article.contentMarkdown.trim().startsWith("<") ||
        /^\s*\{\s*"type"\s*:\s*"doc"/.test(article.contentMarkdown))
    ) {
      return article.contentHtml;
    }
    return undefined;
  }, [article]);

  useEffect(() => {
    if (
      !baseArticle ||
      baseArticle.source !== "halo" ||
      baseArticle.contentHtml ||
      baseArticle.contentMarkdown ||
      !baseArticle.id
    ) {
      setHydratedArticle(null);
      return;
    }

    const controller = new AbortController();
    fetch(
      `/apis/api.content.halo.run/v1alpha1/posts/${encodeURIComponent(baseArticle.id)}`,
      { signal: controller.signal, headers: { Accept: "application/json" } },
    )
      .then((response) => {
        if (!response.ok) {
          throw new Error(`Post detail request failed with ${response.status}`);
        }
        return response.json() as Promise<{
          readonly content?: { readonly html?: string; readonly raw?: string; readonly content?: string };
        }>;
      })
      .then((data) => {
        const contentHtml = data.content?.content ?? data.content?.html ?? "";
        const contentMarkdown = data.content?.raw ?? "";
        if (contentHtml || contentMarkdown) {
          setHydratedArticle({ ...baseArticle, contentHtml, contentMarkdown });
        }
      })
      .catch((error: unknown) => {
        if (!(error instanceof DOMException && error.name === "AbortError")) {
          setHydratedArticle(null);
        }
      });
    return () => controller.abort();
  }, [baseArticle]);

  const parsedHeadings = useCallback((nextHeadings: readonly TocHeading[]) => {
    setHeadings(nextHeadings);
    setActiveHeading(nextHeadings[0]?.id ?? "");
  }, []);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "auto" });
  }, [slug]);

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

  if (!article) {
    return (
      <div className="mx-auto flex min-h-[55vh] w-full max-w-xl flex-col items-center justify-center px-4 text-center">
        <p className="font-mono text-sm tabular-nums text-zinc-400">404</p>
        <h1 className="mt-3 text-xl font-semibold text-zinc-900 dark:text-zinc-100">没有找到这篇文章</h1>
        <a
          href="#/articles"
          className="mt-5 inline-flex items-center gap-2 rounded-lg border border-black/[0.08] px-3 py-2 text-xs text-zinc-600 dark:border-white/[0.08] dark:text-zinc-400"
        >
          <ArrowLeft size={14} /> 返回文章列表
        </a>
      </div>
    );
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      onShowToast("文章链接已复制");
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
            href="#/articles"
            className="inline-flex items-center gap-1.5 text-xs text-zinc-400 transition hover:text-zinc-900 dark:text-zinc-600 dark:hover:text-zinc-200"
          >
            <ArrowLeft size={14} /> 文章
          </a>

          <header className="mt-8 border-b border-black/[0.07] pb-7 dark:border-white/[0.07]">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full border border-black/[0.07] px-2.5 py-1 text-[10px] text-zinc-500 dark:border-white/[0.07] dark:text-zinc-400">
                {article.category}
              </span>
              {article.tags.slice(0, 4).map((tag) => (
                <span key={tag} className="text-[10px] text-zinc-400 dark:text-zinc-600">#{tag}</span>
              ))}
            </div>
            <h1 className="mt-4 text-[1.65rem] font-semibold leading-[1.25] tracking-tight text-zinc-950 dark:text-zinc-50 sm:text-[2rem]">
              {article.title}
            </h1>
            <p className="mt-3 text-sm leading-6 text-zinc-500 dark:text-zinc-400">{article.summary}</p>
            <div className="mt-4 flex flex-wrap items-center gap-2 font-mono text-[11px] tabular-nums text-zinc-400 dark:text-zinc-600">
              <time dateTime={article.publishedAt}>{formattedDate(article.publishedAt)}</time>
              <span>·</span>
              <span>{article.readMinutes} min read</span>
              {article.source === "halo" && (
                <>
                  <span>·</span>
                  <span className="text-emerald-600 dark:text-emerald-400">Halo</span>
                </>
              )}
            </div>
          </header>

          <div className="mt-7">
            <MarkdownRenderer
              markdown={markdown}
              html={html}
              onShowToast={onShowToast}
              onImageClick={onImageClick}
              onHeadingsParsed={parsedHeadings}
            />
          </div>

          <div className="mt-10 flex flex-wrap items-center justify-between gap-3 border-y border-black/[0.06] py-4 dark:border-white/[0.06]">
            <button
              type="button"
              onClick={() => {
                const nextLiked = !liked;
                setLiked(nextLiked);
                onShowToast(nextLiked ? "感谢你的喜欢" : "已取消喜欢");
                if (nextLiked && article.source === "halo" && article.id) {
                  void fetch("/apis/api.halo.run/v1alpha1/trackers/upvote", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                      group: "content.halo.run",
                      plural: "posts",
                      name: article.id,
                    }),
                  }).catch(() => undefined);
                }
              }}
              className={`inline-flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs transition ${
                liked
                  ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-300"
                  : "text-zinc-500 hover:bg-zinc-100 dark:text-zinc-500 dark:hover:bg-zinc-900"
              }`}
            >
              <Heart size={15} fill={liked ? "currentColor" : "none"} />
              {liked ? "已喜欢" : "喜欢"}
            </button>
            <button
              type="button"
              onClick={() => void copyLink()}
              className="inline-flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-500 dark:hover:bg-zinc-900 dark:hover:text-zinc-200"
            >
              {copied ? <Check size={15} /> : <Copy size={15} />}
              {copied ? "已复制" : "复制链接"}
            </button>
          </div>

          <nav aria-label="相邻文章" className="mt-7 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {previous ? (
              <a
                href={`#/articles/${encodeURIComponent(previous.slug)}`}
                className="group rounded-xl border border-black/[0.07] p-4 transition hover:border-black/15 dark:border-white/[0.07] dark:hover:border-white/15"
              >
                <span className="inline-flex items-center gap-1 text-[10px] text-zinc-400 dark:text-zinc-600">
                  <ArrowLeft size={12} /> 上一篇
                </span>
                <span className="mt-2 line-clamp-2 block text-xs font-medium leading-5 text-zinc-700 transition group-hover:text-emerald-700 dark:text-zinc-300 dark:group-hover:text-emerald-300">
                  {previous.title}
                </span>
              </a>
            ) : <span className="hidden sm:block" />}
            {next ? (
              <a
                href={`#/articles/${encodeURIComponent(next.slug)}`}
                className="group rounded-xl border border-black/[0.07] p-4 text-right transition hover:border-black/15 dark:border-white/[0.07] dark:hover:border-white/15"
              >
                <span className="inline-flex items-center gap-1 text-[10px] text-zinc-400 dark:text-zinc-600">
                  下一篇 <ArrowRight size={12} />
                </span>
                <span className="mt-2 line-clamp-2 block text-xs font-medium leading-5 text-zinc-700 transition group-hover:text-emerald-700 dark:text-zinc-300 dark:group-hover:text-emerald-300">
                  {next.title}
                </span>
              </a>
            ) : <span className="hidden sm:block" />}
          </nav>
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
              href={window.location.href}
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

export default ArticleDetailPage;
