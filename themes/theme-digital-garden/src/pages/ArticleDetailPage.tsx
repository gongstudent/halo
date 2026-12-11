import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Eye,
  Heart,
  MessageSquare,
} from "lucide-react";
import { ArticleComments } from "../components/comments/ArticleComments";
import {
  ContentReadingPage,
  resolveShareUrl,
} from "../components/common/ContentReadingPage";
import type { ArticleItem } from "../types/garden";

export interface ArticleDetailPageProps {
  readonly articles: readonly ArticleItem[];
  readonly slug: string;
  readonly onShowToast: (msg: string) => void;
  readonly onImageClick: (src: string) => void;
}

interface LikedArticleState {
  readonly id: string;
  readonly liked: boolean;
}

interface HaloPostDetailResponse {
  readonly content?: {
    readonly html?: string;
    readonly raw?: string;
    readonly content?: string;
  };
  readonly spec?: {
    readonly cover?: string;
    readonly allowComment?: boolean;
  };
  readonly stats?: {
    readonly visit?: number;
    readonly upvote?: number;
    readonly comment?: number;
    readonly totalComment?: number;
    readonly approvedComment?: number;
  };
}

const LIKED_POSTS_KEY = "dg:liked-posts";

function readLikedPosts(): string[] {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(LIKED_POSTS_KEY) ?? "[]");
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === "string")
      : [];
  } catch {
    return [];
  }
}

function writeLikedPosts(ids: readonly string[]) {
  try {
    window.localStorage.setItem(LIKED_POSTS_KEY, JSON.stringify([...new Set(ids)]));
  } catch {
    // Storage can be unavailable in privacy modes; the UI still works for this visit.
  }
}

function countValue(value: number | undefined): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

/** Recompute a realistic read time from the hydrated content, if available. */
function estimateReadMinutes(
  contentMarkdown: string | undefined,
  contentHtml: string | undefined,
  fallback: number,
): number {
  const source = (contentMarkdown?.trim() || contentHtml?.trim() || "").replace(
    /<[^>]+>/g,
    " ",
  );
  const characters = source.replace(/\s+/g, "").length;
  if (characters === 0) {
    return fallback;
  }
  return Math.max(1, Math.ceil(characters / 450));
}

export function ArticleDetailPage({
  articles,
  slug,
  onShowToast,
  onImageClick,
}: ArticleDetailPageProps) {
  const [likedArticle, setLikedArticle] = useState<LikedArticleState | null>(
    null,
  );
  const [likePending, setLikePending] = useState(false);
  const [upvoteDelta, setUpvoteDelta] = useState(0);
  const [displayVisitCount, setDisplayVisitCount] = useState(0);
  const [hydratedArticle, setHydratedArticle] = useState<ArticleItem | null>(null);
  const mountedRef = useRef(true);
  const syncTimerRef = useRef<number | null>(null);
  const voteSyncTimerRef = useRef<number | null>(null);
  const voteRequestRef = useRef(0);
  const trackedViewKeysRef = useRef(new Set<string>());

  const articleIndex = articles.findIndex((article) => article.slug === slug);
  const baseArticle = articleIndex >= 0 ? articles[articleIndex] : undefined;
  const article = hydratedArticle?.slug === slug ? hydratedArticle : baseArticle;
  const currentArticleId = article?.id ?? "";
  const liked =
    likedArticle?.id === currentArticleId
      ? likedArticle.liked
      : currentArticleId
        ? readLikedPosts().includes(currentArticleId)
        : false;
  const previous = articleIndex > 0 ? articles[articleIndex - 1] : undefined;
  const next =
    articleIndex >= 0 && articleIndex < articles.length - 1
      ? articles[articleIndex + 1]
      : undefined;
  const displayUpvoteCount = Math.max(
    0,
    countValue(article?.upvoteCount) + upvoteDelta,
  );
  const displayCommentCount = countValue(article?.commentCount);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (syncTimerRef.current !== null) {
        window.clearTimeout(syncTimerRef.current);
        syncTimerRef.current = null;
      }
      if (voteSyncTimerRef.current !== null) {
        window.clearTimeout(voteSyncTimerRef.current);
        voteSyncTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    voteRequestRef.current += 1;
    setDisplayVisitCount(countValue(article?.visitCount));
    setUpvoteDelta(0);
    setLikedArticle(null);
  }, [slug, article?.id]);

  useEffect(() => {
    voteRequestRef.current += 1;
    if (voteSyncTimerRef.current !== null) {
      window.clearTimeout(voteSyncTimerRef.current);
      voteSyncTimerRef.current = null;
    }
  }, [slug, article?.id]);

  useEffect(() => {
    if (!baseArticle || baseArticle.source !== "halo" || !baseArticle.id) {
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
        return response.json() as Promise<HaloPostDetailResponse>;
      })
      .then((data) => {
        const contentHtml =
          data.content?.content ??
          data.content?.html ??
          baseArticle.contentHtml ??
          "";
        const contentMarkdown =
          data.content?.raw ?? baseArticle.contentMarkdown ?? "";
        const cover = data.spec?.cover?.trim() || baseArticle.cover;
        const nextVisitCount = data.stats?.visit ?? baseArticle.visitCount;
        setHydratedArticle({
          ...baseArticle,
          contentHtml,
          contentMarkdown,
          cover,
          allowComment: data.spec?.allowComment ?? baseArticle.allowComment,
          visitCount: nextVisitCount,
          upvoteCount: data.stats?.upvote ?? baseArticle.upvoteCount,
          commentCount:
            data.stats?.comment ??
            data.stats?.approvedComment ??
            baseArticle.commentCount,
        });
        if (typeof nextVisitCount === "number") {
          setDisplayVisitCount((current) => Math.max(current, nextVisitCount));
        }
      })
      .catch((error: unknown) => {
        if (!(error instanceof DOMException && error.name === "AbortError")) {
          setHydratedArticle(null);
        }
      });
    return () => controller.abort();
  }, [baseArticle]);

  useEffect(() => {
    if (!article || article.source !== "halo" || !article.id) {
      return;
    }
    const viewKey = `${article.id}:${slug}`;
    if (trackedViewKeysRef.current.has(viewKey)) {
      return;
    }
    trackedViewKeysRef.current.add(viewKey);

    void fetch("/apis/api.halo.run/v1alpha1/trackers/counter", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        group: "content.halo.run",
        plural: "posts",
        name: article.id,
      }),
    })
      .then(async (response) => {
        if (!response.ok) {
          throw new Error(`Visit tracking failed with ${response.status}`);
        }
        const text = await response.text();
        if (!text.trim()) {
          return true;
        }
        try {
          const payload = JSON.parse(text) as { readonly counted?: boolean };
          return payload.counted ?? true;
        } catch {
          return true;
        }
      })
      .then((counted) => {
        if (!mountedRef.current || counted !== true) {
          return;
        }
        setDisplayVisitCount((current) => current + 1);
        syncTimerRef.current = window.setTimeout(() => {
          void fetch(
            `/apis/api.content.halo.run/v1alpha1/posts/${encodeURIComponent(article.id)}`,
            { headers: { Accept: "application/json" } },
          )
            .then((response) =>
              response.ok
                ? (response.json() as Promise<HaloPostDetailResponse>)
                : undefined,
            )
            .then((data) => {
              if (
                data &&
                mountedRef.current &&
                typeof data.stats?.visit === "number"
              ) {
                setDisplayVisitCount(data.stats.visit);
              }
            })
            .catch(() => undefined);
        }, 3500);
      })
      .catch(() => undefined);
  }, [article?.id, article?.source, slug]);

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

  const showStats = article.source === "halo" || article.visitCount !== undefined;
  const readMinutes = estimateReadMinutes(
    article.contentMarkdown,
    article.contentHtml,
    article.readMinutes,
  );
  const shareUrl = resolveShareUrl(article.permalink);

  return (
    <ContentReadingPage
      title={article.title}
      summary={article.summary}
      cover={article.cover}
      publishedAt={article.publishedAt}
      publishedTime={article.publishedTime}
      readMinutes={readMinutes}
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
      shareUrl={shareUrl}
      metaExtra={
        showStats ? (
          <>
            <span className="inline-flex items-center gap-1.5 text-[11px]">
              <Eye size={12} aria-hidden="true" />
              <span>{displayVisitCount} 阅读</span>
            </span>
            <span className="inline-flex items-center gap-1.5 text-[11px]">
              <MessageSquare size={12} aria-hidden="true" />
              <span>{displayCommentCount} 评论</span>
            </span>
          </>
        ) : undefined
      }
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
          disabled={likePending}
          onClick={() => {
            const nextLiked = !liked;
            const delta = nextLiked ? 1 : -1;
            const articleId = article.id;
            const likedPosts = readLikedPosts();
            const nextLikedPosts = nextLiked
              ? [...likedPosts, articleId]
              : likedPosts.filter((id) => id !== articleId);
            const voteRequestId = voteRequestRef.current + 1;
            voteRequestRef.current = voteRequestId;
            setLikedArticle({ id: articleId, liked: nextLiked });
            setUpvoteDelta((current) => current + delta);
            onShowToast(nextLiked ? "感谢你的喜欢" : "已取消喜欢");

            if (articleId) {
              writeLikedPosts(nextLikedPosts);
            }

            if (article.source !== "halo" || !articleId) {
              return;
            }

            setLikePending(true);
            void fetch(
              "/apis/api.halo.run/v1alpha1/trackers/upvote",
              {
                method: "POST",
                credentials: "same-origin",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  group: "content.halo.run",
                  plural: "posts",
                  name: articleId,
                  delta,
                }),
              },
            )
              .then(async (response) => {
                if (!response.ok) {
                  throw new Error(`Vote request failed with ${response.status}`);
                }
                await response.text();
                if (
                  !mountedRef.current ||
                  voteRequestRef.current !== voteRequestId
                ) {
                  return;
                }
                if (voteSyncTimerRef.current !== null) {
                  window.clearTimeout(voteSyncTimerRef.current);
                }
                voteSyncTimerRef.current = window.setTimeout(() => {
                  voteSyncTimerRef.current = null;
                  void fetch(
                    `/apis/api.content.halo.run/v1alpha1/posts/${encodeURIComponent(articleId)}`,
                    {
                      credentials: "same-origin",
                      headers: { Accept: "application/json" },
                    },
                  )
                    .then((syncResponse) =>
                      syncResponse.ok
                        ? (syncResponse.json() as Promise<HaloPostDetailResponse>)
                        : undefined,
                    )
                    .then((data) => {
                      if (
                        !mountedRef.current ||
                        voteRequestRef.current !== voteRequestId
                      ) {
                        return;
                      }
                      const nextUpvote = data?.stats?.upvote;
                      if (typeof nextUpvote !== "number") {
                        return;
                      }
                      setHydratedArticle((current) => {
                        if (current && current.slug === slug) {
                          return { ...current, upvoteCount: nextUpvote };
                        }
                        return baseArticle && baseArticle.slug === slug
                          ? { ...baseArticle, upvoteCount: nextUpvote }
                          : current;
                      });
                      setUpvoteDelta(0);
                    })
                    .catch(() => undefined);
                }, 600);
              })
              .catch(() => {
                if (
                  !mountedRef.current ||
                  voteRequestRef.current !== voteRequestId
                ) {
                  return;
                }
                setLikedArticle({ id: articleId, liked: !nextLiked });
                setUpvoteDelta((current) => current - delta);
                writeLikedPosts(likedPosts);
                onShowToast("操作失败，请稍后再试");
              })
              .finally(() => {
                if (mountedRef.current) {
                  setLikePending(false);
                }
              });
          }}
          aria-pressed={liked}
          className={`mr-auto inline-flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs transition disabled:cursor-wait disabled:opacity-70 ${
            liked
              ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-300"
              : "text-zinc-500 hover:bg-zinc-100 dark:text-zinc-500 dark:hover:bg-zinc-900"
          }`}
        >
          <Heart size={15} fill={liked ? "currentColor" : "none"} />
          <span>{liked ? "已喜欢" : "喜欢"}</span>
          <span className="font-mono tabular-nums text-[10px] opacity-70">{displayUpvoteCount}</span>
        </button>
      )}
      afterContent={(
        <>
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
          <ArticleComments article={article} onShowToast={onShowToast} />
        </>
      )}
    />
  );
}

export default ArticleDetailPage;
