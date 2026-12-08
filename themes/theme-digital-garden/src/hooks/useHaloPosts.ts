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
  };
}

interface HaloPostListResponse {
  readonly items?: readonly HaloPostResource[];
}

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
    publishedAt: publishTime.slice(0, 10),
    readMinutes: estimateMinutes(contentMarkdown || contentHtml),
    contentMarkdown,
    contentHtml,
    source: "halo",
    permalink: resource.status?.permalink ?? `/archives/${slug}`,
  };
}

export function useHaloPosts(initialContext: HaloInitialContext): {
  articles: readonly ArticleItem[];
  loading: boolean;
} {
  const [haloArticles, setHaloArticles] = useState<readonly ArticleItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();

    async function loadPosts() {
      try {
        const activePost = initialContext.activePost;
        const response = await fetch(
          `/apis/api.content.halo.run/v1alpha1/posts?page=0&size=50`,
          { signal: controller.signal, headers: { Accept: "application/json" } },
        );
        if (!response.ok) {
          throw new Error(`Halo posts request failed with ${response.status}`);
        }
        const data = (await response.json()) as HaloPostListResponse;
        const mapped = (data.items ?? [])
          .filter((resource) => resource.metadata?.name !== activePost?.id)
          .map(mapHaloPost)
          .filter((article): article is ArticleItem => article !== null);
        if (!controller.signal.aborted) {
          setHaloArticles(mapped);
        }
      } catch (error) {
        if (!(error instanceof DOMException && error.name === "AbortError")) {
          setHaloArticles([]);
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    void loadPosts();
    return () => controller.abort();
  }, [initialContext.activePost]);

  const articles = useMemo<readonly ArticleItem[]>(() => {
    const bySlug = new Map<string, ArticleItem>();
    [...haloArticles, ...MOCK_ARTICLES].forEach((article: ArticleItem) => {
      if (!bySlug.has(article.slug)) {
        bySlug.set(article.slug, article);
      }
    });
    const activePost = initialContext.activePost;
    if (activePost) {
      bySlug.set(activePost.slug, activePost);
    }
    return [...bySlug.values()].sort((a, b) =>
      b.publishedAt.localeCompare(a.publishedAt),
    );
  }, [haloArticles, initialContext.activePost]);

  return { articles, loading };
}
