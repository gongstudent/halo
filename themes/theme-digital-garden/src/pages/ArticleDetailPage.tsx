import { useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Heart,
} from "lucide-react";
import { ContentReadingPage } from "../components/common/ContentReadingPage";
import type { ArticleItem } from "../types/garden";

export interface ArticleDetailPageProps {
  readonly articles: readonly ArticleItem[];
  readonly slug: string;
  readonly onShowToast: (msg: string) => void;
  readonly onImageClick: (src: string) => void;
}

export function ArticleDetailPage({
  articles,
  slug,
  onShowToast,
  onImageClick,
}: ArticleDetailPageProps) {
  const [liked, setLiked] = useState(false);
  const [hydratedArticle, setHydratedArticle] = useState<ArticleItem | null>(null);

  const articleIndex = articles.findIndex((article) => article.slug === slug);
  const baseArticle = articleIndex >= 0 ? articles[articleIndex] : undefined;
  const article = hydratedArticle?.slug === slug ? hydratedArticle : baseArticle;
  const previous = articleIndex > 0 ? articles[articleIndex - 1] : undefined;
  const next =
    articleIndex >= 0 && articleIndex < articles.length - 1
      ? articles[articleIndex + 1]
      : undefined;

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
          readonly spec?: { readonly cover?: string };
        }>;
      })
      .then((data) => {
        const contentHtml = data.content?.content ?? data.content?.html ?? "";
        const contentMarkdown = data.content?.raw ?? "";
        const cover = data.spec?.cover?.trim() || baseArticle.cover;
        setHydratedArticle({ ...baseArticle, contentHtml, contentMarkdown, cover });
      })
      .catch((error: unknown) => {
        if (!(error instanceof DOMException && error.name === "AbortError")) {
          setHydratedArticle(null);
        }
      });
    return () => controller.abort();
  }, [baseArticle]);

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

  return (
    <ContentReadingPage
      title={article.title}
      summary={article.summary}
      cover={article.cover}
      publishedAt={article.publishedAt}
      publishedTime={article.publishedTime}
      readMinutes={article.readMinutes}
      contentMarkdown={article.contentMarkdown}
      contentHtml={article.contentHtml}
      backHref="#/articles"
      backLabel="文章"
      emptyMarkdown={[
        "这篇文章似乎还没有内容。",
        "",
        "## 从这里继续",
        "",
        "回到文章列表，挑一篇感兴趣的内容继续阅读。",
      ].join("\n")}
      onShowToast={onShowToast}
      onImageClick={onImageClick}
      routeKey={slug}
      copySuccessMessage="文章链接已复制"
      header={(
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full border border-black/[0.07] px-2.5 py-1 text-[10px] text-zinc-500 dark:border-white/[0.07] dark:text-zinc-400">
            {article.category}
          </span>
          {article.tags.slice(0, 4).map((tag) => (
            <span key={tag} className="text-[10px] text-zinc-400 dark:text-zinc-600">#{tag}</span>
          ))}
          {article.source === "halo" && (
            <span className="font-mono text-[10px] text-emerald-600 dark:text-emerald-400">Halo</span>
          )}
        </div>
      )}
      footer={(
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
          className={`mr-auto inline-flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs transition ${
            liked
              ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-300"
              : "text-zinc-500 hover:bg-zinc-100 dark:text-zinc-500 dark:hover:bg-zinc-900"
          }`}
        >
          <Heart size={15} fill={liked ? "currentColor" : "none"} />
          {liked ? "已喜欢" : "喜欢"}
        </button>
      )}
      afterContent={(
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
      )}
    />
  );
}

export default ArticleDetailPage;
