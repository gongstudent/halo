import { useEffect, useState } from "react";
import type {
  RouteView,
  SinglePageItem,
} from "../types/garden";

interface HaloMenuItemResource {
  readonly metadata?: {
    readonly name?: string;
  };
  readonly displayName?: string;
  readonly href?: string;
  readonly spec?: {
    readonly displayName?: string;
    readonly href?: string;
    readonly target?: string;
    readonly priority?: number;
    readonly targetRef?: {
      readonly kind?: string;
      readonly name?: string;
    };
  };
  readonly status?: {
    readonly displayName?: string;
    readonly href?: string;
  };
  readonly children?: readonly HaloMenuItemResource[];
}

interface HaloMenuResponse {
  readonly menuItems?: readonly HaloMenuItemResource[];
}

export interface HeaderMenuItem {
  readonly id: string;
  readonly label: string;
  readonly href: string;
  readonly spaRoute?: string;
  readonly routeView?: RouteView;
  readonly openInNewTab: boolean;
  readonly children: readonly HeaderMenuItem[];
}

const DEFAULT_MENU_ITEMS: readonly HeaderMenuItem[] = [
  { id: "default-home", label: "首页", href: "#/", spaRoute: "#/", routeView: "home", openInNewTab: false, children: [] },
  { id: "default-articles", label: "文章", href: "#/articles", spaRoute: "#/articles", routeView: "articles", openInNewTab: false, children: [] },
  { id: "default-toolbox", label: "工具箱", href: "#/toolbox", spaRoute: "#/toolbox", routeView: "toolbox", openInNewTab: false, children: [] },
  { id: "default-memos", label: "碎碎念", href: "#/memos", spaRoute: "#/memos", routeView: "memos", openInNewTab: false, children: [] },
  { id: "default-navigation", label: "导航", href: "#/navigation", spaRoute: "#/navigation", routeView: "navigation", openInNewTab: false, children: [] },
  { id: "default-about", label: "关于", href: "#/about", spaRoute: "#/about", routeView: "about", openInNewTab: false, children: [] },
];

function normalizePath(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) {
    return "";
  }
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      return new URL(trimmed).pathname.replace(/\/+$/, "") || "/";
    } catch {
      return "";
    }
  }
  return trimmed.split(/[?#]/)[0].replace(/\/+$/, "") || "/";
}

function findSinglePage(
  href: string,
  targetName: string | undefined,
  singlePages: readonly SinglePageItem[],
): SinglePageItem | undefined {
  const path = normalizePath(href);
  return singlePages.find((page) => {
    if (targetName && (page.id === targetName || page.slug === targetName)) {
      return true;
    }
    return path === `/${page.slug}` || (page.permalink ? normalizePath(page.permalink) === path : false);
  });
}

function knownRoute(rawHref: string): { href: string; spaRoute: string; routeView: RouteView } | null {
  const href = rawHref.trim();
  const path = normalizePath(href);
  if (path === "/about" || href === "/about" || href === "/#/about") {
    return { href: "#/about", spaRoute: "#/about", routeView: "about" };
  }
  if (href === "/#" || href === "/#/") {
    return { href: "#/", spaRoute: "#/", routeView: "home" };
  }
  if (href === "/archives" || href === "/#/articles" || path === "/archives") {
    return { href: "#/articles", spaRoute: "#/articles", routeView: "articles" };
  }
  if (href === "/toolbox" || href === "/#/toolbox" || path === "/toolbox") {
    return { href: "#/toolbox", spaRoute: "#/toolbox", routeView: "toolbox" };
  }
  if (href === "/memos" || href === "/#/memos" || path === "/memos") {
    return { href: "#/memos", spaRoute: "#/memos", routeView: "memos" };
  }
  if (href === "/navigation" || href === "/#/navigation" || path === "/navigation") {
    return { href: "#/navigation", spaRoute: "#/navigation", routeView: "navigation" };
  }
  if (href === "/" || path === "/") {
    return { href: "#/", spaRoute: "#/", routeView: "home" };
  }
  if (/^\/(?:posts|archives)\/[^/]+$/.test(path)) {
    const slug = decodeURIComponent(path.split("/").pop() ?? "");
    return {
      href: `#/articles/${encodeURIComponent(slug)}`,
      spaRoute: `#/articles/${encodeURIComponent(slug)}`,
      routeView: "article",
    };
  }
  return null;
}

function mapMenuItem(
  item: HaloMenuItemResource,
  index: number,
  singlePages: readonly SinglePageItem[],
): HeaderMenuItem | null {
  const rawHref = item.status?.href ?? item.spec?.href ?? item.href ?? "";
  const targetName = item.spec?.targetRef?.name;
  const singlePage = findSinglePage(rawHref, targetName, singlePages);
  const openInNewTab = item.spec?.target === "_blank" || /^https?:\/\//i.test(rawHref);
  const mappedRoute = !openInNewTab ? knownRoute(rawHref) : null;
  let href = rawHref;
  let spaRoute: string | undefined;
  let routeView: RouteView | undefined;

  if (mappedRoute && !singlePage) {
    href = mappedRoute.href;
    spaRoute = mappedRoute.spaRoute;
    routeView = mappedRoute.routeView;
  } else if (singlePage && !openInNewTab) {
    if (singlePage.slug === "about") {
      href = "#/about";
      spaRoute = "#/about";
      routeView = "about";
    } else {
      href = `#/pages/${encodeURIComponent(singlePage.slug)}`;
      spaRoute = href;
      routeView = "page";
    }
  } else if (!openInNewTab && !rawHref && item.spec?.targetRef?.kind === "SinglePage") {
    return null;
  }

  const children = mapMenuItems(item.children ?? [], singlePages);

  const label = item.status?.displayName || item.displayName || item.spec?.displayName || item.metadata?.name || "未命名";

  return {
    id: item.metadata?.name || `menu-item-${index}`,
    label,
    href: href || "#/",
    spaRoute,
    routeView,
    openInNewTab,
    children,
  };
}

function mapMenuItems(
  items: readonly HaloMenuItemResource[],
  singlePages: readonly SinglePageItem[],
): readonly HeaderMenuItem[] {
  return items
    .map((item, index) => ({ item, index, priority: item.spec?.priority ?? index }))
    .sort((left, right) => left.priority - right.priority || left.index - right.index)
    .map(({ item, index }) => mapMenuItem(item, index, singlePages))
    .filter((item): item is HeaderMenuItem => item !== null);
}

export function useHaloPrimaryMenu(singlePages: readonly SinglePageItem[]): {
  menuItems: readonly HeaderMenuItem[];
  loading: boolean;
} {
  const [menuItems, setMenuItems] = useState<readonly HeaderMenuItem[]>(DEFAULT_MENU_ITEMS);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();

    async function loadMenu() {
      setLoading(true);
      try {
        const response = await fetch("/apis/api.halo.run/v1alpha1/menus/-", {
          signal: controller.signal,
          headers: { Accept: "application/json" },
        });
        if (!response.ok) {
          throw new Error(`Halo primary menu request failed with ${response.status}`);
        }
        const data = (await response.json()) as HaloMenuResponse;
        const rawItems = data.menuItems ?? [];
        if (!controller.signal.aborted && rawItems.length > 0) {
          const mapped = mapMenuItems(rawItems, singlePages);
          setMenuItems(mapped.length > 0 ? mapped : DEFAULT_MENU_ITEMS);
        } else if (!controller.signal.aborted) {
          setMenuItems(DEFAULT_MENU_ITEMS);
        }
      } catch (error) {
        if (!(error instanceof DOMException && error.name === "AbortError")) {
          setMenuItems(DEFAULT_MENU_ITEMS);
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    void loadMenu();
    return () => controller.abort();
  }, [singlePages]);

  return { menuItems, loading };
}
