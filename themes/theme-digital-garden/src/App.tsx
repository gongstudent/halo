import { useCallback, useEffect, useMemo, useState } from "react";
import {
  DEFAULT_AUTHOR,
  generateHeatmapDays,
} from "./data/mockData";
import { useCommandPalette } from "./hooks/useCommandPalette";
import { useGardenData } from "./hooks/useGardenData";
import { useHaloPosts } from "./hooks/useHaloPosts";
import { useTheme } from "./hooks/useTheme";
import { useToast } from "./hooks/useToast";
import { CommandPaletteModal } from "./components/layout/CommandPaletteModal";
import { FloatingHeader } from "./components/layout/FloatingHeader";
import { MinimalFooter } from "./components/layout/MinimalFooter";
import { MobileDock } from "./components/layout/MobileDock";
import { ToastHost } from "./components/layout/ToastHost";
import { LightboxModal } from "./components/common/LightboxModal";
import { HomePage } from "./pages/HomePage";
import { ArticlesPage } from "./pages/ArticlesPage";
import { ArticleDetailPage } from "./pages/ArticleDetailPage";
import { ToolboxPage } from "./pages/ToolboxPage";
import { MemosPage } from "./pages/MemosPage";
import { NavigationPage } from "./pages/NavigationPage";
import { AboutPage } from "./pages/AboutPage";
import type {
  HaloInitialContext,
  RouteView,
  ThemeMode,
} from "./types/garden";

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
  const path = window.location.pathname.replace(/\/+$/, "") || "/";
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
  return "";
}

function routeFromHash(initialContext: HaloInitialContext, hash: string): RouteState {
  const hasExplicitHash = Boolean(hash);
  const raw = (hash || pathToHash()).replace(/^#\/?/, "");
  const [path, queryString = ""] = raw.split("?");
  const search = new URLSearchParams(queryString);
  const segments = path.split("/").filter(Boolean);

  if (segments.length === 0) {
    return initialContext.routeHint === "article" && initialContext.slug
      ? { view: "article", slug: initialContext.slug }
      : { view: initialContext.routeHint };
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
  return { view: "home", search };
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
  const garden = useGardenData();
  const effectiveContext = useMemo<HaloInitialContext>(
    () => ({
      ...initialContext,
      authorName: garden.profile.authorName || initialContext.authorName,
      tagline: garden.profile.tagline || initialContext.tagline,
      statusText: garden.profile.statusText || initialContext.statusText,
      avatar: garden.profile.avatar || initialContext.avatar,
      githubUrl: garden.profile.githubUrl || initialContext.githubUrl,
      email: garden.profile.email || initialContext.email,
      siteStartDate: garden.profile.siteStartDate || initialContext.siteStartDate,
    }),
    [initialContext, garden.profile],
  );
  const { toasts, showToast } = useToast();
  const theme = useTheme(effectiveContext.defaultTheme);
  const [route, setRoute] = useState<RouteState>(() =>
    routeFromHash(effectiveContext, window.location.hash),
  );
  const [images, setImages] = useState<readonly string[]>([]);
  const [imageIndex, setImageIndex] = useState(0);
  const command = useCommandPalette({
    articles,
    tools: garden.profile.tools,
    memos: garden.memos,
    bookmarkGroups: garden.bookmarkGroups,
  });

  useEffect(() => {
    const nativeHash = pathToHash();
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
      window.history.replaceState(
        null,
        "",
        `${window.location.pathname}${nextHash}`,
      );
    }

    const handleHashChange = () => {
      command.setOpen(false);
      setRoute(routeFromHash(effectiveContext, window.location.hash));
    };
    window.addEventListener("hashchange", handleHashChange);
    return () => window.removeEventListener("hashchange", handleHashChange);
  }, [
    command.setOpen,
    effectiveContext.categoryFilter,
    effectiveContext.routeHint,
    effectiveContext.slug,
    effectiveContext.tagFilter,
  ]);

  const handleRss = useCallback(() => {
    window.open("/feed.xml", "_blank", "noopener,noreferrer");
    showToast("正在打开 RSS 订阅");
  }, [showToast]);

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

  let page: React.ReactNode;
  if (route.view === "home") {
    page = (
      <HomePage
        initialContext={effectiveContext}
        articles={articles}
        tools={garden.profile.tools}
        memos={garden.memos}
        heatmapDays={heatmapDays}
        nowItems={garden.profile.nowItems}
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
  } else if (route.view === "toolbox") {
    page = (
      <ToolboxPage
        tools={garden.profile.tools}
        onShowToast={showToast}
        initialToolId={route.search?.get("tool") ?? route.search?.get("t") ?? undefined}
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
        location={garden.profile.location}
        avatar={effectiveContext.avatar}
        nowItems={garden.profile.nowItems}
        techStack={garden.profile.techStack}
        uses={garden.profile.uses}
        timeline={garden.profile.timeline}
        friendLinks={garden.profile.friendLinks}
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
        activeRoute={route.view}
        themeMode={theme.mode}
        resolvedDark={theme.resolvedDark}
        onOpenPalette={() => command.setOpen(true)}
        onCycleTheme={theme.cycleTheme}
        onRss={handleRss}
      />
      <main id="main-content" className="relative min-h-[65vh]">
        {page}
      </main>
      <MinimalFooter
        siteStartDate={effectiveContext.siteStartDate}
        githubUrl={effectiveContext.githubUrl}
        email={effectiveContext.email}
        onRss={handleRss}
      />
      <MobileDock activeRoute={route.view} />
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
