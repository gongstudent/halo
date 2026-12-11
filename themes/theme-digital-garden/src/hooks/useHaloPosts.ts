import { useEffect, useMemo, useState } from "react";
import { MOCK_ARTICLES } from "../data/mockData";
import type {
  ArticleItem,
  HaloInitialContext,
} from "../types/garden";

interface HaloPostResource {
  readonly metadata?: {
    readonly name?: string;
  };
  readonly spec?: {
    readonly title?: string;
    readonly slug?: string;
    readonly publishTime?: string;
    readonly pinned?: boolean;
    readonly cover?: string;
    readonly allowComment?: boolean;
    readonly excerpt?: {
      readonly raw?: string;
    };
  };
  readonly status?: {
    readonly excerpt?: string;
    readonly permalink?: string;
  };
  readonly categories?: readonly {
    readonly spec?: {
      readonly displayName?: string;
    };
  }[];
  readonly tags?: readonly {
    readonly spec?: {
      readonly displayName?: string;
    };
  }[];
  readonly content?: {
    readonly raw?: string;
    readonly content?: string;
  };
  readonly stats?: {
    readonly visit?: number;
    readonly upvote?: number;
    readonly comment?: number;
    readonly totalComment?: number;
    readonly approvedComment?: number;
  };
}

interface HaloPostListResponse {
  readonly items?: readonly HaloPostResource[];
  readonly total?: number;
}

const PAGE_SIZE = 100;
const MAX_PAGES = 20;

function stripHtml(value: string): string {
  return value
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function estimateMinutes(content: string): number {
  const characters = stripHtml(content).replace(/\s+/g, "").length;
  return Math.max(1, Math.ceil(characters / 450));
}

function mapHaloPost(resource: HaloPostResource): ArticleItem | null {
  const title = resource.spec?.title?.trim();
  const slug = resource.spec?.slug?.trim();
  if (!title || !slug) {
    return null;
  }

  const contentHtml = resource.content?.content ?? "";
  const contentMarkdown = resource.content?.raw ?? "";
  const publishTime = resource.spec?.publishTime ?? "";

  return {
    id: resource.metadata?.name || slug,
    slug,
    title,
    summary:
      resource.status?.excerpt ||
      resource.spec?.excerpt?.raw ||
      stripHtml(contentHtml).slice(0, 150),
    category:
      resource.categories?.[0]?.spec?.displayName ||
      "未分类",
    tags: (resource.tags ?? [])
      .map((tag) => tag.spec?.displayName)
      .filter((tag): tag is string => Boolean(tag)),
    cover: resource.spec?.cover?.trim() || undefined,
    publishedAt: publishTime.slice(0, 10),
    publishedTime: publishTime,
    readMinutes: estimateMinutes(contentMarkdown || contentHtml),
    contentMarkdown,
    contentHtml,
    featured: Boolean(resource.spec?.pinned),
    source: "halo",
    permalink: resource.status?.permalink ?? `/archives/${slug}`,
    visitCount: resource.stats?.visit ?? 0,
    upvoteCount: resource.stats?.upvote ?? 0,
    commentCount:
      resource.stats?.comment ??
      resource.stats?.approvedComment ??
      0,
    allowComment: resource.spec?.allowComment !== false,
  };
}

function sortArticles(a: ArticleItem, b: ArticleItem): number {
  const featuredDifference = Number(Boolean(b.featured)) - Number(Boolean(a.featured));
  if (featuredDifference !== 0) {
    return featuredDifference;
  }
  const publishedDifference = (b.publishedTime ?? b.publishedAt).localeCompare(
    a.publishedTime ?? a.publishedAt,
  );
  if (publishedDifference !== 0) {
    return publishedDifference;
  }
  return a.title.localeCompare(b.title);
}

function mergeArticles(
  baseArticles: readonly ArticleItem[],
  activePost?: ArticleItem,
): readonly ArticleItem[] {
  const bySlug = new Map<string, ArticleItem>();
  baseArticles.forEach((article) => {
    bySlug.set(article.slug, article);
  });

  if (activePost) {
    let existingPost: ArticleItem | undefined;
    for (const [slug, article] of bySlug) {
      if (article.slug === activePost.slug || article.id === activePost.id) {
        existingPost = article;
        bySlug.delete(slug);
      }
    }
    bySlug.set(activePost.slug, {
      ...activePost,
      cover: activePost.cover?.trim() || undefined,
      visitCount: activePost.visitCount ?? existingPost?.visitCount,
      upvoteCount: activePost.upvoteCount ?? existingPost?.upvoteCount,
      commentCount: activePost.commentCount ?? existingPost?.commentCount,
      allowComment: activePost.allowComment ?? existingPost?.allowComment,
    });
  }

  return [...bySlug.values()].sort(sortArticles);
}

export function useHaloPosts(initialContext: HaloInitialContext): {
  articles: readonly ArticleItem[];
  loading: boolean;
} {
  const [haloArticles, setHaloArticles] = useState<readonly ArticleItem[]>([]);
  const [haloLoaded, setHaloLoaded] = useState(false);
  const [haloError, setHaloError] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();

    async function loadPosts() {
      setLoading(true);
      setHaloLoaded(false);
      setHaloError(false);

      try {
        const resources: HaloPostResource[] = [];
        for (let page = 1; page <= MAX_PAGES; page += 1) {
          const response = await fetch(
            `/apis/api.content.halo.run/v1alpha1/posts?page=${page}&size=${PAGE_SIZE}`,
            { signal: controller.signal, headers: { Accept: "application/json" } },
          );
          if (!response.ok) {
            throw new Error(`Halo posts request failed with ${response.status}`);
          }
          const data = (await response.json()) as HaloPostListResponse;
          const items = data.items ?? [];
          resources.push(...items);

          const total = typeof data.total === "number" ? data.total : undefined;
          if (
            items.length === 0 ||
            (total !== undefined
              ? resources.length >= total
              : items.length < PAGE_SIZE)
          ) {
            break;
          }
        }

        const mapped = [...resources]
          .sort((a, b) => {
            const aTime = Date.parse(a.spec?.publishTime ?? "");
            const bTime = Date.parse(b.spec?.publishTime ?? "");
            return (Number.isNaN(bTime) ? 0 : bTime) - (Number.isNaN(aTime) ? 0 : aTime);
          })
          .map(mapHaloPost)
          .filter((article): article is ArticleItem => article !== null);

        if (!controller.signal.aborted) {
          setHaloArticles(mapped);
          setHaloLoaded(true);
        }
      } catch (error) {
        if (!(error instanceof DOMException && error.name === "AbortError")) {
          setHaloArticles([]);
          setHaloLoaded(false);
          setHaloError(true);
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    void loadPosts();
    return () => controller.abort();
  }, []);

  const articles = useMemo<readonly ArticleItem[]>(() => {
    const activePost = initialContext.activePost;
    if (haloLoaded) {
      return mergeArticles(haloArticles, activePost);
    }
    if (haloError && !activePost) {
      return mergeArticles(MOCK_ARTICLES);
    }
    return mergeArticles([], activePost);
  }, [haloArticles, haloError, haloLoaded, initialContext.activePost]);

  return { articles, loading };
}
