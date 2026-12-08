import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  MOCK_BOOKMARK_GROUPS,
  MOCK_MEMOS,
  MOCK_TOOLS,
} from "../data/mockData";
import type {
  ArticleItem,
  BookmarkGroup,
  MemoItem,
  SinglePageItem,
  ThemeMode,
  ToolItem,
} from "../types/garden";

export type CommandCategory = "文章" | "页面" | "工具" | "书签" | "标签" | "快捷操作";
const CATEGORY_ORDER: readonly CommandCategory[] = [
  "文章",
  "页面",
  "工具",
  "书签",
  "标签",
  "快捷操作",
];

export interface CommandPaletteItem {
  readonly id: string;
  readonly category: CommandCategory;
  readonly title: string;
  readonly detail: string;
  readonly keywords: string;
  readonly route?: string;
  readonly url?: string;
  readonly themeMode?: ThemeMode;
}

export interface CommandPaletteResult extends CommandPaletteItem {
  readonly score: number;
}

interface UseCommandPaletteOptions {
  readonly articles: readonly ArticleItem[];
  readonly tools?: readonly ToolItem[];
  readonly memos?: readonly MemoItem[];
  readonly bookmarkGroups?: readonly BookmarkGroup[];
  readonly singlePages?: readonly SinglePageItem[];
}

function fuzzyScore(query: string, target: string): number {
  const haystack = target.toLocaleLowerCase();
  const needle = query.toLocaleLowerCase().trim();
  if (!needle) {
    return 1;
  }
  if (haystack.includes(needle)) {
    return 100 + needle.length - Math.abs(haystack.length - needle.length) / 100;
  }

  let queryIndex = 0;
  let score = 0;
  let previous = -2;
  for (let index = 0; index < haystack.length && queryIndex < needle.length; index += 1) {
    if (haystack[index] === needle[queryIndex]) {
      score += index === previous + 1 ? 4 : 1;
      previous = index;
      queryIndex += 1;
    }
  }
  return queryIndex === needle.length ? score : 0;
}

/* Shared command data is derived once; callbacks resolve against the current route set. */
export function useCommandPalette({
  articles,
  tools = MOCK_TOOLS,
  memos = MOCK_MEMOS,
  bookmarkGroups = MOCK_BOOKMARK_GROUPS,
  singlePages = [],
}: UseCommandPaletteOptions) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const activeIndexRef = useRef(0);
  const resultCountRef = useRef(0);

  const allItems = useMemo<readonly CommandPaletteItem[]>(() => {
    const articleItems: CommandPaletteItem[] = articles.map((article) => ({
      id: `article-${article.slug}`,
      category: "文章",
      title: article.title,
      detail: `${article.publishedAt} · ${article.category}`,
      keywords: `${article.title} ${article.summary} ${article.tags.join(" ")}`,
      route: `#/articles/${encodeURIComponent(article.slug)}`,
    }));
    const pageItems: CommandPaletteItem[] = singlePages.map((page) => ({
      id: `page-${page.id}`,
      category: "页面",
      title: page.title,
      detail: page.summary || `/${page.slug}`,
      keywords: `${page.title} ${page.summary} ${page.slug} 页面`,
      route:
        page.slug === "about"
          ? "#/about"
          : `#/pages/${encodeURIComponent(page.slug)}`,
    }));
    const toolItems: CommandPaletteItem[] = tools.map((tool) => ({
      id: `tool-${tool.id}`,
      category: "工具",
      title: tool.name,
      detail: tool.description,
      keywords: `${tool.name} ${tool.description} ${tool.category}`,
      route: `#/toolbox?tool=${encodeURIComponent(tool.id)}`,
    }));
    const bookmarkItems: CommandPaletteItem[] = bookmarkGroups.flatMap(
      (group) =>
        group.items.map((bookmark) => ({
          id: `bookmark-${bookmark.id}`,
          category: "书签" as const,
          title: bookmark.name,
          detail: `${group.title} · ${bookmark.comment}`,
          keywords: `${bookmark.name} ${bookmark.comment} ${bookmark.tags.join(" ")}`,
          url: bookmark.url,
        })),
    );
    const tagNames = new Set(memos.flatMap((memo) => memo.tags));
    const tagItems: CommandPaletteItem[] = [...tagNames].map((tag) => ({
      id: `tag-${tag}`,
      category: "标签",
      title: `#${tag}`,
      detail: "查看包含此标签的碎碎念",
      keywords: tag,
      route: `#/memos?tag=${encodeURIComponent(tag)}`,
    }));
    const actions: CommandPaletteItem[] = [
      {
        id: "action-light",
        category: "快捷操作",
        title: "切换浅色模式",
        detail: "使用温润纸感界面",
        keywords: "浅色 light 主题 theme",
        themeMode: "light",
      },
      {
        id: "action-dark",
        category: "快捷操作",
        title: "切换深色模式",
        detail: "使用深邃炭黑界面",
        keywords: "深色 dark 主题 theme",
        themeMode: "dark",
      },
      {
        id: "action-system",
        category: "快捷操作",
        title: "跟随系统主题",
        detail: "随设备色彩偏好切换",
        keywords: "系统 system 主题 theme",
        themeMode: "system",
      },
      ...[
        ["首页", "#/"],
        ["文章", "#/articles"],
        ["工具箱", "#/toolbox"],
        ["碎碎念", "#/memos"],
        ["导航", "#/navigation"],
        ["关于", "#/about"],
      ].map(([title, route]) => ({
        id: `action-route-${route}`,
        category: "快捷操作" as const,
        title: `前往${title}`,
        detail: route,
        keywords: `${title} 页面 路由 导航`,
        route,
      })),
    ];

    return [
      ...articleItems,
      ...pageItems,
      ...toolItems,
      ...bookmarkItems,
      ...tagItems,
      ...actions,
    ];
  }, [articles, bookmarkGroups, memos, singlePages, tools]);

  const results = useMemo<readonly CommandPaletteResult[]>(() =>
    allItems
      .map((item) => ({
        ...item,
        score: fuzzyScore(query, `${item.title} ${item.keywords} ${item.detail}`),
      }))
      .filter((item) => item.score > 0)
      .sort((a, b) => {
        const categoryDifference =
          CATEGORY_ORDER.indexOf(a.category) - CATEGORY_ORDER.indexOf(b.category);
        return categoryDifference === 0 ? b.score - a.score : categoryDifference;
      })
      .slice(0, 32),
  [allItems, query]);

  const setPaletteOpen = useCallback((nextOpen: boolean) => {
    setOpen(nextOpen);
    if (!nextOpen) {
      setQuery("");
      setActiveIndex(0);
      activeIndexRef.current = 0;
    }
  }, []);

  useEffect(() => {
    resultCountRef.current = results.length;
    setActiveIndex((index) =>
      Math.min(index, Math.max(0, results.length - 1)),
    );
  }, [results.length]);

  const execute = useCallback(
    (item: CommandPaletteResult | undefined, setTheme: (mode: ThemeMode) => void) => {
      if (!item) {
        return;
      }
      setPaletteOpen(false);
      if (item.themeMode) {
        setTheme(item.themeMode);
        return;
      }
      if (item.url) {
        window.open(item.url, "_blank", "noopener,noreferrer");
        return;
      }
      if (item.route) {
        if (window.location.hash === item.route) {
          window.dispatchEvent(new HashChangeEvent("hashchange"));
        } else {
          window.location.hash = item.route.slice(1);
        }
      }
    },
    [setPaletteOpen],
  );

  useEffect(() => {
    activeIndexRef.current = activeIndex;
  }, [activeIndex]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    const handleGlobalKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setPaletteOpen(!open);
        return;
      }
      if (!open) {
        return;
      }
      const setTheme = window.__DG_COMMAND_SET_THEME__;
      if (event.key === "ArrowDown") {
        event.preventDefault();
        setActiveIndex((index) =>
          Math.min(index + 1, Math.max(0, resultCountRef.current - 1)),
        );
      } else if (event.key === "ArrowUp") {
        event.preventDefault();
        setActiveIndex((index) => Math.max(0, index - 1));
      } else if (event.key === "Enter") {
        event.preventDefault();
        execute(results[activeIndexRef.current], setTheme ?? (() => undefined));
      } else if (event.key === "Escape") {
        event.preventDefault();
        setPaletteOpen(false);
      }
    };
    window.addEventListener("keydown", handleGlobalKeyDown);
    return () => window.removeEventListener("keydown", handleGlobalKeyDown);
  }, [execute, open, results, setPaletteOpen]);

  const handleKeyDown = useCallback(
    (
      event: React.KeyboardEvent<HTMLInputElement>,
      selected: CommandPaletteResult | undefined,
      setTheme: (mode: ThemeMode) => void,
    ) => {
      if (event.key === "ArrowDown") {
        event.preventDefault();
        setActiveIndex((index) => Math.min(index + 1, Math.max(0, results.length - 1)));
      } else if (event.key === "ArrowUp") {
        event.preventDefault();
        setActiveIndex((index) => Math.max(0, index - 1));
      } else if (event.key === "Enter") {
        event.preventDefault();
        execute(selected, setTheme);
      } else if (event.key === "Escape") {
        event.preventDefault();
        setPaletteOpen(false);
      }
    },
    [execute, results.length, setPaletteOpen],
  );

  return {
    open,
    setOpen: setPaletteOpen,
    query,
    setQuery,
    activeIndex,
    setActiveIndex,
    activeIndexRef,
    results,
    execute,
    handleKeyDown,
  };
}
