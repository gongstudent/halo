import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from "react";
import {
  DEFAULT_AUTHOR,
  generateHeatmapDays,
} from "./data/mockData";
import { useCommandPalette } from "./hooks/useCommandPalette";
import { useGardenData } from "./hooks/useGardenData";
import { useHaloPosts } from "./hooks/useHaloPosts";
import { useHaloPrimaryMenu } from "./hooks/useHaloPrimaryMenu";
import { useHaloSinglePages } from "./hooks/useHaloSinglePages";
import { useTheme } from "./hooks/useTheme";
import { useToast } from "./hooks/useToast";
import { FloatingHeader } from "./components/layout/FloatingHeader";
import { MinimalFooter } from "./components/layout/MinimalFooter";
import { MobileDock } from "./components/layout/MobileDock";
import { ToastHost } from "./components/layout/ToastHost";
import { LightboxModal } from "./components/common/LightboxModal";
import { ViewErrorBoundary } from "./components/common/ViewErrorBoundary";
import { ViewLoadingFallback } from "./components/common/ViewLoadingFallback";
import { HomePage } from "./pages/HomePage";
import type {
  HaloInitialContext,
  RouteView,
  SinglePageItem,
  ThemeMode,
} from "./types/garden";

const CommandPaletteModal = lazy(() =>
  import("./components/layout/CommandPaletteModal").then((m) => ({
    default: m.CommandPaletteModal,
  })),
);
const ArticlesPage = lazy(() =>
  import("./pages/ArticlesPage").then((m) => ({ default: m.ArticlesPage })),
);
const ArticleDetailPage = lazy(() =>
  import("./pages/ArticleDetailPage").then((m) => ({ default: m.ArticleDetailPage })),
);
const SinglePageDetailPage = lazy(() =>
  import("./pages/SinglePageDetailPage").then((m) => ({
    default: m.SinglePageDetailPage,
  })),
);
const ToolboxPage = lazy(() =>
  import("./pages/ToolboxPage").then((m) => ({ default: m.ToolboxPage })),
);
const MemosPage = lazy(() =>
  import("./pages/MemosPage").then((m) => ({ default: m.MemosPage })),
);
const NavigationPage = lazy(() =>
  import("./pages/NavigationPage").then((m) => ({ default: m.NavigationPage })),
);
const AboutPage = lazy(() =>
  import("./pages/AboutPage").then((m) => ({ default: m.AboutPage })),
);

export interface AppProps {
  readonly initialContext: HaloInitialContext;
}

interface RouteState {
  readonly view: RouteView;
  readonly slug?: string;
  readonly search?: URLSearchParams;
}

declare global {
  interface Window {
    __HALO_INITIAL_CONTEXT__?: HaloInitialContext;
    __DG_COMMAND_SET_THEME__?: (mode: ThemeMode) => void;
  }
}

const ROUTE_BY_NATIVE_PATH: Readonly<Record<string, RouteView>> = {
  "/archives": "articles",
  "/categories": "articles",
  "/tags": "articles",
};

function pathToHash(): string {
  return nativePathToHash(
    window.location.pathname.replace(/\/+$/, "") || "/",
    BOOTSTRAP_CONTEXT?.routeHint,
    BOOTSTRAP_CONTEXT?.slug,
  );
}

let BOOTSTRAP_CONTEXT: HaloInitialContext | undefined;

function nativePathToHash(
  path: string,
  routeHint?: RouteView,
  slug?: string,
): string {
  if (path === "/archives") {
    return "#/articles";
  }
  if (path.startsWith("/archives/")) {
    return `#/articles/${encodeURIComponent(decodeURIComponent(path.slice("/archives/".length)))}`;
  }
  if (path.startsWith("/categories/") || path.startsWith("/tags/")) {
    return "#/articles";
  }
  const native = ROUTE_BY_NATIVE_PATH[path];
  if (native) {
    return `#/${native}`;
  }
  if (path === "/about") {
    return "#/about";
  }
  if (routeHint === "page" && slug && path === `/${slug}`) {
    return `#/pages/${encodeURIComponent(slug)}`;
  }
  return "";
}

function routeFromHash(
  initialContext: HaloInitialContext,
  hash: string,
  singlePages: readonly SinglePageItem[],
): RouteState {
  const hasExplicitHash = Boolean(hash);
  const raw = (hash || pathToHash()).replace(/^#\/?/, "");
  const [path, queryString = ""] = raw.split("?");
  const search = new URLSearchParams(queryString);
  const segments = path.split("/").filter(Boolean);

  if (segments.length === 0) {
    // An explicit empty/root hash (e.g. clicking "#/") always means Home.
    // Only a missing hash may fall back to the server-provided route hint.
    if (hasExplicitHash) {
      return { view: "home", search };
    }
    if (
      (initialContext.routeHint === "article" || initialContext.routeHint === "page") &&
      initialContext.slug
    ) {
      return {
        view: initialContext.routeHint,
        slug: initialContext.slug,
      };
    }
    return { view: initialContext.routeHint };
  }

  if (segments[0] === "articles") {
    if (!segments[1] && !hasExplicitHash) {
      const nativeSearch = new URLSearchParams(window.location.search);
      if (!search.has("category") && nativeSearch.get("category")) {
        search.set("category", nativeSearch.get("category") ?? "");
      }
      if (!search.has("tag") && nativeSearch.get("tag")) {
        search.set("tag", nativeSearch.get("tag") ?? "");
      }
      if (!search.has("category") && initialContext.categoryFilter) {
        search.set("category", initialContext.categoryFilter);
      }
      if (!search.has("tag") && initialContext.tagFilter) {
        search.set("tag", initialContext.tagFilter);
      }
    }
    return segments[1]
      ? {
          view: "article",
          slug: decodeURIComponent(segments.slice(1).join("/")),
          search,
        }
      : { view: "articles", search };
  }
  if (segments[0] === "toolbox") return { view: "toolbox", search };
  if (segments[0] === "memos") return { view: "memos", search };
  if (segments[0] === "navigation") return { view: "navigation", search };
  if (segments[0] === "about") return { view: "about", search };
  if (segments[0] === "pages") {
    return {
      view: segments[1] === "about" ? "about" : "page",
      slug: segments[1] ? decodeURIComponent(segments.slice(1).join("/")) : undefined,
      search,
    };
  }

  if (!hasExplicitHash) {
    const normalizedPath = path ? `/${path}` : "/";
    const nativePage = singlePages.find((page) =>
      page.permalink
        ? normalizePagePath(page.permalink) === normalizedPath
        : `/${page.slug}` === normalizedPath,
    );
    if (nativePage) {
      return nativePage.slug === "about"
        ? { view: "about", slug: nativePage.slug, search }
        : { view: "page", slug: nativePage.slug, search };
    }
  }
  return { view: "home", search };
}

function normalizePagePath(value: string): string {
  try {
    if (/^https?:\/\//i.test(value)) {
      return new URL(value).pathname.replace(/\/+$/, "") || "/";
    }
  } catch {
    return value;
  }
  return value.split(/[?#]/)[0].replace(/\/+$/, "") || "/";
}

function hydrateContext(context: HaloInitialContext): HaloInitialContext {
  return {
    ...context,
    authorName: context.authorName || DEFAULT_AUTHOR.name,
    tagline: context.tagline || DEFAULT_AUTHOR.tagline,
    statusText: context.statusText || DEFAULT_AUTHOR.statusText,
    githubUrl: context.githubUrl || DEFAULT_AUTHOR.githubUrl,
    email: context.email || DEFAULT_AUTHOR.email,
    siteStartDate: context.siteStartDate || DEFAULT_AUTHOR.siteStartDate,
  };
}

function InitialContextGate({
  initialContext,
}: {
  readonly initialContext: HaloInitialContext;
}) {
  const { articles, loading } = useHaloPosts(initialContext);
  const { singlePages } = useHaloSinglePages(initialContext);
  const { menuItems } = useHaloPrimaryMenu(singlePages);
  const garden = useGardenData();
  const effectiveContext = useMemo<HaloInitialContext>(
    () => ({
      ...initialContext,
      authorName: garden.profile.authorName || initialContext.authorName,
      tagline: garden.profile.tagline || initialContext.tagline,
      statusText: garden.profile.statusText || initialContext.statusText,
      bio:
        typeof garden.profile.bio === "string"
          ? garden.profile.bio
          : initialContext.bio || undefined,
      avatar: garden.profile.avatar || initialContext.avatar,
      githubUrl: garden.profile.githubUrl || initialContext.githubUrl,
      email: garden.profile.email || initialContext.email,
      siteStartDate: garden.profile.siteStartDate || initialContext.siteStartDate,
    }),
    [initialContext, garden.profile],
  );
  const { toasts, showToast } = useToast();
  const theme = useTheme(effectiveContext.defaultTheme);
  BOOTSTRAP_CONTEXT = effectiveContext;
  const routeContext = useMemo<HaloInitialContext>(
    () => ({
      ...effectiveContext,
      routeHint:
        initialContext.routeHint === "page" && initialContext.slug === "about"
          ? "about"
          : initialContext.routeHint,
    }),
    [effectiveContext, initialContext.routeHint, initialContext.slug],
  );
  const [route, setRoute] = useState<RouteState>(() =>
    routeFromHash(routeContext, window.location.hash, singlePages),
  );
  const [images, setImages] = useState<readonly string[]>([]);
  const [imageIndex, setImageIndex] = useState(0);
  const command = useCommandPalette({
    articles,
    tools: garden.profile.tools,
    memos: garden.memos,
    bookmarkGroups: garden.bookmarkGroups,
    singlePages,
  });

  useEffect(() => {
    let nativeHash = nativePathToHash(
      window.location.pathname.replace(/\/+$/, "") || "/",
      routeContext.routeHint,
      routeContext.slug,
    );
    const path = window.location.pathname.replace(/\/+$/, "") || "/";
    if (!nativeHash && !window.location.hash) {
      const nativePage = singlePages.find((page) =>
        page.permalink
          ? normalizePagePath(page.permalink) === path
          : `/${page.slug}` === path,
      );
      if (nativePage) {
        nativeHash = nativePage.slug === "about"
          ? "#/about"
          : `#/pages/${encodeURIComponent(nativePage.slug)}`;
      }
    }
    if (!window.location.hash && nativeHash) {
      const nativeSearch = new URLSearchParams(window.location.search);
      if (effectiveContext.categoryFilter && !nativeSearch.has("category")) {
        nativeSearch.set("category", effectiveContext.categoryFilter);
      }
      if (effectiveContext.tagFilter && !nativeSearch.has("tag")) {
        nativeSearch.set("tag", effectiveContext.tagFilter);
      }
      const routeSearch = new URLSearchParams();
      for (const key of ["category", "tag"]) {
        const value = nativeSearch.get(key);
        if (value) {
          routeSearch.set(key, value);
        }
      }
      const nextHash =
        nativeHash === "#/articles" && routeSearch.size > 0
          ? `#/articles?${routeSearch.toString()}`
          : nativeHash;
      const nextUrl = `${window.location.pathname}${nextHash}`;
      const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;
      if (currentUrl !== nextUrl) {
        window.history.replaceState(null, "", nextUrl);
      }
      setRoute(routeFromHash(routeContext, nextHash, singlePages));
    }

    const handleHashChange = () => {
      command.setOpen(false);
      const nextHash = window.location.hash;
      // Clicking "#/" while the URL path is something like "/about" fires a
      // hashchange but leaves the path untouched. Clean the path so a refresh
      // on "/about" doesn't fall back to the About single page.
      if (nextHash.startsWith("#/") && window.location.pathname !== "/") {
        window.history.replaceState(null, "", `/${nextHash}`);
      }
      setRoute(routeFromHash(routeContext, nextHash, singlePages));
    };
    setRoute(routeFromHash(routeContext, window.location.hash, singlePages));
    window.addEventListener("hashchange", handleHashChange);
    return () => window.removeEventListener("hashchange", handleHashChange);
  }, [
    command.setOpen,
    routeContext,
    singlePages,
  ]);

  const openImage = useCallback((src: string) => {
    setImages([src]);
    setImageIndex(0);
  }, []);

  const openImageList = useCallback((nextImages: readonly string[], index: number) => {
    setImages(nextImages);
    setImageIndex(Math.max(0, Math.min(index, nextImages.length - 1)));
  }, []);

  const setTheme = useCallback(
    (mode: ThemeMode) => theme.setTheme(mode),
    [theme],
  );

  useEffect(() => {
    window.__DG_COMMAND_SET_THEME__ = setTheme;
    return () => {
      delete window.__DG_COMMAND_SET_THEME__;
    };
  }, [setTheme]);

  const heatmapDays = useMemo(
    () => generateHeatmapDays(articles, garden.memos),
    [articles, garden.memos],
  );

  useEffect(() => {
    const siteTitle = effectiveContext.siteTitle;
    const activeSlug = route.slug ?? effectiveContext.slug ?? "";
    let pageTitle = "";

    switch (route.view) {
      case "home":
        document.title = siteTitle;
        return;
      case "article":
        pageTitle =
          articles.find((article) => article.slug === activeSlug)?.title ||
          effectiveContext.activePost?.title ||
          "文章";
        break;
      case "page":
      case "about":
        pageTitle =
          singlePages.find((page) => page.slug === activeSlug)?.title ||
          effectiveContext.activeSinglePage?.title ||
          (route.view === "about" ? "关于" : "页面");
        break;
      case "articles":
        pageTitle = "文章";
        break;
      case "toolbox":
        pageTitle = "工具箱";
        break;
      case "memos":
        pageTitle = "碎碎念";
        break;
      case "navigation":
        pageTitle = "导航";
        break;
    }

    document.title = `${pageTitle} - ${siteTitle}`;
  }, [
    route.view,
    route.slug,
    articles,
    singlePages,
    effectiveContext.siteTitle,
    effectiveContext.slug,
    effectiveContext.activePost,
    effectiveContext.activeSinglePage,
  ]);

  let page: React.ReactNode;
  if (route.view === "home") {
    page = (
      <HomePage
        initialContext={effectiveContext}
        articles={articles}
        tools={garden.profile.tools}
        memos={garden.memos}
        bookmarkGroups={garden.bookmarkGroups}
        heatmapDays={heatmapDays}
      />
    );
  } else if (route.view === "articles") {
    page = (
      <ArticlesPage
        articles={articles}
        loading={loading}
        initialCategory={route.search?.get("category") ?? undefined}
        initialTag={route.search?.get("tag") ?? undefined}
      />
    );
  } else if (route.view === "article") {
    page = (
      <ArticleDetailPage
        articles={articles}
        slug={route.slug ?? effectiveContext.slug ?? ""}
        onShowToast={showToast}
        onImageClick={openImage}
      />
    );
  } else if (route.view === "page") {
    page = (
      <SinglePageDetailPage
        singlePages={singlePages}
        slug={route.slug ?? effectiveContext.slug ?? ""}
        onShowToast={showToast}
        onImageClick={openImage}
      />
    );
  } else if (route.view === "toolbox") {
    page = (
      <ToolboxPage
        tools={garden.profile.tools}
        onShowToast={showToast}
        initialToolId={route.search?.get("tool") ?? route.search?.get("t") ?? undefined}
        enableLlmProxy={garden.profile.enableLlmProxy}
      />
    );
  } else if (route.view === "memos") {
    page = (
      <MemosPage
        memos={garden.memos}
        articles={articles}
        onShowToast={showToast}
        onOpenImage={openImageList}
        onReactMemo={garden.reactToMemo}
        initialTag={route.search?.get("tag") ?? undefined}
      />
    );
  } else if (route.view === "navigation") {
    page = (
      <NavigationPage
        groups={garden.bookmarkGroups}
        initialGroup={route.search?.get("group") ?? undefined}
      />
    );
  } else {
    page = (
      <AboutPage
        email={effectiveContext.email}
        githubUrl={effectiveContext.githubUrl}
        authorName={effectiveContext.authorName}
        tagline={effectiveContext.tagline}
        statusText={effectiveContext.statusText}
        bio={effectiveContext.bio}
        location={garden.profile.location}
        avatar={effectiveContext.avatar}
        nowItems={garden.profile.nowItems}
        techStack={garden.profile.techStack}
        uses={garden.profile.uses}
        timeline={garden.profile.timeline}
        friendLinks={garden.profile.friendLinks}
        customPage={singlePages.find((singlePage) => singlePage.slug === "about")}
        onOpenImage={openImage}
        onShowToast={showToast}
      />
    );
  }

  return (
    <div className="min-h-[100dvh] text-zinc-900 transition-colors dark:text-zinc-100">
      <a
        href="#main-content"
        className="fixed left-3 top-3 z-[120] -translate-y-24 rounded-lg bg-zinc-900 px-4 py-2 text-sm text-white transition focus:translate-y-0 dark:bg-zinc-100 dark:text-zinc-900"
      >
        跳到正文
      </a>
      <FloatingHeader
        siteTitle={effectiveContext.siteTitle}
        siteLogo={effectiveContext.siteLogo}
        activeRoute={route.view}
        menuItems={menuItems}
        themeMode={theme.mode}
        resolvedDark={theme.resolvedDark}
        onOpenPalette={() => command.setOpen(true)}
        onCycleTheme={theme.cycleTheme}
      />
      <main id="main-content" className="relative min-h-[65vh]">
        <ViewErrorBoundary resetKey={`${route.view}:${route.slug ?? ""}`}>
          <Suspense fallback={<ViewLoadingFallback />}>{page}</Suspense>
        </ViewErrorBoundary>
      </main>
      <MinimalFooter
        siteStartDate={effectiveContext.siteStartDate}
        githubUrl={effectiveContext.githubUrl}
        email={effectiveContext.email}
        singlePages={singlePages.filter((singlePage) => singlePage.slug !== "about")}
      />
      <MobileDock activeRoute={route.view} menuItems={menuItems} />
      {command.open && (
        <Suspense fallback={null}>
          <CommandPaletteModal
            open={command.open}
            query={command.query}
            results={command.results}
            activeIndex={command.activeIndex}
            onQueryChange={command.setQuery}
            onActiveIndexChange={command.setActiveIndex}
            onClose={() => command.setOpen(false)}
            onKeyDown={command.handleKeyDown}
            onExecute={command.execute}
            onSetTheme={setTheme}
          />
        </Suspense>
      )}
      <ToastHost toasts={toasts} />
      {images.length > 0 && (
        <LightboxModal
          images={images}
          initialIndex={imageIndex}
          onClose={() => setImages([])}
        />
      )}
    </div>
  );
}

export function App({ initialContext }: AppProps) {
  return <InitialContextGate initialContext={hydrateContext(initialContext)} />;
}

export default App;
