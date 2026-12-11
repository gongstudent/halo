import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  CalendarDays,
  Eye,
  LayoutGrid,
  ListTree,
  MessageSquare,
  SlidersHorizontal,
} from "lucide-react";
import type { ArticleItem } from "../types/garden";

export interface ArticlesPageProps {
  readonly articles: readonly ArticleItem[];
  readonly loading: boolean;
  readonly initialCategory?: string;
  readonly initialTag?: string;
}

type ViewMode = "timeline" | "cards";

const ALL = "全部";

function CoverImage({
  src,
  className,
}: {
  readonly src: string;
  readonly className: string;
}) {
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setFailed(false);
  }, [src]);
  if (failed) {
    return null;
  }
  return (
    <img
      src={src}
      alt=""
      loading="lazy"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

function formatDate(date: string): string {
  const parsed = new Date(`${date}T00:00:00`);
  return Number.isNaN(parsed.getTime())
    ? date
    : parsed.toLocaleDateString("zh-CN", { month: "2-digit", day: "2-digit" });
}

export function ArticlesPage({
  articles,
  loading,
  initialCategory,
  initialTag,
}: ArticlesPageProps) {
  const [category, setCategory] = useState<string>(initialCategory?.trim() || ALL);
  const [tag, setTag] = useState<string>(initialTag?.trim() || ALL);
  const [view, setView] = useState<ViewMode>("timeline");

  const categories = useMemo(() => {
    const unique = new Set(
      articles
        .map((article) => article.category.trim())
        .filter((item) => item.length > 0),
    );
    return [ALL, ...unique];
  }, [articles]);

  const tags = useMemo(() => {
    const unique = new Set(
      articles.flatMap((article) =>
        article.tags.map((item) => item.trim()).filter((item) => item.length > 0),
      ),
    );
    return [ALL, ...unique];
  }, [articles]);

  useEffect(() => {
    setCategory(initialCategory?.trim() || ALL);
    setTag(initialTag?.trim() || ALL);
  }, [initialCategory, initialTag]);

  const filtered = useMemo(
    () =>
      articles.filter((article) => {
        const categoryMatched = category === ALL || article.category === category;
        const tagMatched = tag === ALL || article.tags.includes(tag);
        return categoryMatched && tagMatched;
      }),
    [articles, category, tag],
  );

  const groups = useMemo(() => {
    const result = new Map<string, ArticleItem[]>();
    filtered.forEach((article) => {
      const year = article.publishedAt.slice(0, 4) || "未知";
      const list = result.get(year) ?? [];
      list.push(article);
      result.set(year, list);
    });
    return [...result.entries()];
  }, [filtered]);

  function clearFilters() {
    setCategory(ALL);
    setTag(ALL);
  }

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pb-10 pt-10 sm:px-6 sm:pt-14">
      <header className="max-w-2xl">
        <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-emerald-600 dark:text-emerald-400">
          Writing Archive
        </p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100 sm:text-3xl">
          文章与笔记
        </h1>
        <p className="mt-2 text-sm leading-6 text-zinc-500 dark:text-zinc-400">
          关于工程实践、系统设计与日常折腾的记录。
        </p>
      </header>

      <div className="mt-8 flex flex-col gap-4 border-y border-black/[0.06] py-4 dark:border-white/[0.06]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1 rounded-lg bg-zinc-100/80 p-1 dark:bg-zinc-900">
            {categories.map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => setCategory(item)}
                className={`rounded-md px-3 py-1.5 text-xs transition-colors ${
                  category === item
                    ? "bg-white text-zinc-900 shadow-sm dark:bg-zinc-800 dark:text-zinc-100"
                    : "text-zinc-500 hover:text-zinc-900 dark:text-zinc-500 dark:hover:text-zinc-200"
                }`}
              >
                {item}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-1 rounded-lg border border-black/[0.07] p-1 dark:border-white/[0.07]">
            <button
              type="button"
              onClick={() => setView("timeline")}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[11px] transition ${view === "timeline" ? "bg-zinc-100 text-zinc-900 dark:bg-zinc-800 dark:text-zinc-100" : "text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"}`}
            >
              <ListTree size={13} /> 年表视图
            </button>
            <button
              type="button"
              onClick={() => setView("cards")}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[11px] transition ${view === "cards" ? "bg-zinc-100 text-zinc-900 dark:bg-zinc-800 dark:text-zinc-100" : "text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"}`}
            >
              <LayoutGrid size={13} /> 卡片视图
            </button>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 inline-flex items-center gap-1 text-[10px] text-zinc-400 dark:text-zinc-600">
            <SlidersHorizontal size={12} /> 标签
          </span>
          {tags.map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => setTag(item)}
              className={`rounded-full border px-2.5 py-1 text-[10px] transition ${
                tag === item
                  ? "border-emerald-500/30 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-300"
                  : "border-black/[0.07] text-zinc-500 hover:border-black/15 dark:border-white/[0.07] dark:text-zinc-500 dark:hover:border-white/15"
              }`}
            >
              {item}
            </button>
          ))}
        </div>
      </div>

      {loading && filtered.length === 0 ? (
        <div className="mt-8 space-y-3">
          {[1, 2, 3].map((item) => (
            <div key={item} className="h-20 animate-pulse rounded-xl bg-zinc-100 dark:bg-zinc-900" />
          ))}
        </div>
      ) : articles.length === 0 ? (
        <div className="mt-16 flex flex-col items-center text-center">
          <CalendarDays size={28} className="text-zinc-300 dark:text-zinc-700" />
          <p className="mt-3 text-sm font-medium text-zinc-600 dark:text-zinc-300">还没有已发布的文章</p>
          <p className="mt-1 text-xs text-zinc-400 dark:text-zinc-600">在 Halo Console 发布文章后，它们会出现在这里。</p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="mt-16 flex flex-col items-center text-center">
          <CalendarDays size={28} className="text-zinc-300 dark:text-zinc-700" />
          <p className="mt-3 text-sm font-medium text-zinc-600 dark:text-zinc-300">没有符合条件的文章</p>
          <p className="mt-1 text-xs text-zinc-400 dark:text-zinc-600">当前分类或标签下没有已发布的文章。</p>
          <button
            type="button"
            onClick={clearFilters}
            className="mt-4 rounded-lg border border-black/[0.08] px-3 py-2 text-xs text-zinc-600 transition hover:border-black/20 hover:text-zinc-950 dark:border-white/[0.08] dark:text-zinc-400 dark:hover:border-white/20 dark:hover:text-zinc-100"
          >
            清除筛选
          </button>
        </div>
      ) : view === "timeline" ? (
        <div className="mt-10 space-y-10">
          {groups.map(([year, items]) => (
            <section key={year}>
              <div className="mb-4 flex items-baseline gap-3">
                <h2 className="font-mono text-xl font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">{year}</h2>
                <span className="font-mono text-[10px] tabular-nums text-zinc-400 dark:text-zinc-600">{items.length} 篇</span>
              </div>
              <div className="border-l border-black/[0.08] pl-5 dark:border-white/[0.08] sm:pl-6">
                {items.map((article) => (
                  <a
                    key={article.slug}
                    href={`#/articles/${encodeURIComponent(article.slug)}`}
                    className="group relative block border-b border-black/[0.06] py-4 first:pt-0 last:border-0 dark:border-white/[0.06]"
                  >
                    <span className="absolute -left-[23px] top-[22px] h-1.5 w-1.5 rounded-full bg-zinc-300 transition group-hover:bg-emerald-500 dark:bg-zinc-700 sm:-left-[27px]" />
                    <div className="flex items-start gap-4">
                      <div className="min-w-0">
                        <div className="flex flex-col gap-1.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-6">
                          <div className="min-w-0">
                            <h3 className="text-[15px] font-medium text-zinc-800 transition group-hover:text-emerald-700 dark:text-zinc-200 dark:group-hover:text-emerald-300">
                              {article.title}
                            </h3>
                            <p className="mt-1 line-clamp-2 text-xs leading-5 text-zinc-500 dark:text-zinc-500">
                              {article.summary}
                            </p>
                          </div>
                          <div className="flex shrink-0 flex-wrap items-center justify-end gap-x-2 gap-y-1 font-mono text-[10px] tabular-nums text-zinc-400 dark:text-zinc-600">
                            <span>{formatDate(article.publishedAt)}</span>
                            <span>·</span>
                            <span>{article.readMinutes} min</span>
                            {(article.visitCount !== undefined ||
                              article.source === "halo") && (
                              <span className="inline-flex items-center gap-0.5">
                                <Eye size={10} aria-hidden="true" />
                                {article.visitCount ?? 0}
                              </span>
                            )}
                            {(article.commentCount !== undefined ||
                              article.source === "halo") && (
                              <span className="inline-flex items-center gap-0.5">
                                <MessageSquare size={10} aria-hidden="true" />
                                {article.commentCount ?? 0}
                              </span>
                            )}
                            <span className="rounded-full bg-zinc-100 px-1.5 py-0.5 text-[9px] text-zinc-500 dark:bg-zinc-900 dark:text-zinc-500">
                              {article.category}
                            </span>
                          </div>
                        </div>
                      </div>
                      {article.cover && (
                        <span className="hidden h-16 w-24 shrink-0 overflow-hidden rounded-lg sm:block">
                          <CoverImage
                            src={article.cover}
                            className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.02]"
                          />
                        </span>
                      )}
                    </div>
                  </a>
                ))}
              </div>
            </section>
          ))}
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((article) => (
            <a
              key={article.slug}
              href={`#/articles/${encodeURIComponent(article.slug)}`}
              className="group flex min-h-44 flex-col overflow-hidden rounded-xl border border-black/[0.07] bg-white transition hover:-translate-y-0.5 hover:border-black/15 dark:border-white/[0.07] dark:bg-zinc-900 dark:hover:border-white/15"
            >
              {article.cover && (
                <div className="aspect-[16/9] overflow-hidden bg-zinc-100 dark:bg-zinc-900">
                  <CoverImage
                    src={article.cover}
                    className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.02]"
                  />
                </div>
              )}
              <div className="flex flex-1 flex-col justify-between p-4">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-[10px] text-zinc-500 dark:bg-zinc-900 dark:text-zinc-500">{article.category}</span>
                    <ArrowRight size={14} className="text-zinc-300 transition group-hover:translate-x-0.5 group-hover:text-emerald-500 dark:text-zinc-700" />
                  </div>
                  <h3 className="mt-3 line-clamp-2 text-sm font-semibold leading-6 text-zinc-800 group-hover:text-emerald-700 dark:text-zinc-200 dark:group-hover:text-emerald-300">
                    {article.title}
                  </h3>
                  <p className="mt-2 line-clamp-2 text-xs leading-5 text-zinc-500 dark:text-zinc-500">{article.summary}</p>
                </div>
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] tabular-nums text-zinc-400 dark:text-zinc-600">
                  <span>{article.publishedAt}</span>
                  <span className="flex items-center gap-2">
                    {(article.visitCount !== undefined ||
                      article.source === "halo") && (
                      <span className="inline-flex items-center gap-0.5">
                        <Eye size={10} aria-hidden="true" />
                        {article.visitCount ?? 0}
                      </span>
                    )}
                    {(article.commentCount !== undefined ||
                      article.source === "halo") && (
                      <span className="inline-flex items-center gap-0.5">
                        <MessageSquare size={10} aria-hidden="true" />
                        {article.commentCount ?? 0}
                      </span>
                    )}
                    <span>{article.readMinutes} min</span>
                  </span>
                </div>
              </div>
            </a>
          ))}
        </div>
      )}
    </div>
  );
}

export default ArticlesPage;
