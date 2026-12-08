import { useEffect, useMemo, useState } from "react";
import type {
  HaloInitialContext,
  SinglePageItem,
} from "../types/garden";

interface HaloSinglePageResource {
  readonly metadata?: {
    readonly name?: string;
  };
  readonly spec?: {
    readonly title?: string;
    readonly slug?: string;
    readonly publishTime?: string;
  };
  readonly status?: {
    readonly excerpt?: string;
    readonly permalink?: string;
  };
}

interface HaloSinglePageListResponse {
  readonly items?: readonly HaloSinglePageResource[];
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

function mapHaloSinglePage(resource: HaloSinglePageResource): SinglePageItem | null {
  const title = resource.spec?.title?.trim();
  const slug = resource.spec?.slug?.trim();
  if (!title || !slug) {
    return null;
  }

  const publishTime = resource.spec?.publishTime ?? "";
  const summary = resource.status?.excerpt?.trim() ?? "";

  return {
    id: resource.metadata?.name || slug,
    slug,
    title,
    summary,
    publishedAt: publishTime.slice(0, 10),
    publishedTime: publishTime,
    readMinutes: estimateMinutes(summary),
    permalink: resource.status?.permalink,
  };
}

function mergeSinglePages(
  fetchedPages: readonly SinglePageItem[],
  activeSinglePage?: SinglePageItem,
): readonly SinglePageItem[] {
  const seenIds = new Set<string>();
  const seenSlugs = new Set<string>();
  const merged: SinglePageItem[] = [];

  const add = (page: SinglePageItem) => {
    if (seenIds.has(page.id) || seenSlugs.has(page.slug)) {
      return;
    }
    seenIds.add(page.id);
    seenSlugs.add(page.slug);
    merged.push(page);
  };

  if (activeSinglePage) {
    add(activeSinglePage);
  }
  fetchedPages.forEach(add);
  return merged;
}

export function useHaloSinglePages(initialContext: HaloInitialContext): {
  singlePages: readonly SinglePageItem[];
  loading: boolean;
} {
  const [fetchedPages, setFetchedPages] = useState<readonly SinglePageItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();

    async function loadSinglePages() {
      setLoading(true);
      try {
        const resources: HaloSinglePageResource[] = [];
        for (let page = 1; page <= MAX_PAGES; page += 1) {
          const response = await fetch(
            `/apis/api.content.halo.run/v1alpha1/singlepages?page=${page}&size=${PAGE_SIZE}`,
            { signal: controller.signal, headers: { Accept: "application/json" } },
          );
          if (!response.ok) {
            throw new Error(`Halo single pages request failed with ${response.status}`);
          }
          const data = (await response.json()) as HaloSinglePageListResponse;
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

        if (!controller.signal.aborted) {
          setFetchedPages(
            resources
              .map(mapHaloSinglePage)
              .filter((item): item is SinglePageItem => item !== null),
          );
        }
      } catch (error) {
        if (!(error instanceof DOMException && error.name === "AbortError")) {
          setFetchedPages([]);
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    void loadSinglePages();
    return () => controller.abort();
  }, []);

  const singlePages = useMemo(
    () =>
      mergeSinglePages(fetchedPages, initialContext.activeSinglePage).map((page) =>
        page.slug === "about" && !page.permalink
          ? { ...page, permalink: "/about" }
          : page,
      ),
    [fetchedPages, initialContext.activeSinglePage],
  );

  return { singlePages, loading };
}
