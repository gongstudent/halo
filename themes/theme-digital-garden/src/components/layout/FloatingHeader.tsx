import {
  Compass,
  FileText,
  Home,
  MessageSquare,
  Monitor,
  Moon,
  Rss,
  Search,
  Sun,
  UserRound,
  Wrench,
} from "lucide-react";
import type { RouteView, ThemeMode } from "../../types/garden";

export interface FloatingHeaderProps {
  readonly siteTitle: string;
  readonly activeRoute: RouteView;
  readonly themeMode: ThemeMode;
  readonly resolvedDark: boolean;
  readonly onOpenPalette: () => void;
  readonly onCycleTheme: () => void;
  readonly onRss: () => void;
}

const NAV_ITEMS: readonly {
  readonly label: string;
  readonly route: RouteView;
  readonly hash: string;
  readonly icon: typeof Home;
}[] = [
  { label: "首页", route: "home", hash: "#/", icon: Home },
  { label: "文章", route: "articles", hash: "#/articles", icon: FileText },
  { label: "工具箱", route: "toolbox", hash: "#/toolbox", icon: Wrench },
  { label: "碎碎念", route: "memos", hash: "#/memos", icon: MessageSquare },
  { label: "导航", route: "navigation", hash: "#/navigation", icon: Compass },
  { label: "关于", route: "about", hash: "#/about", icon: UserRound },
];

function isActive(activeRoute: RouteView, route: RouteView): boolean {
  return route === "articles"
    ? activeRoute === "articles" || activeRoute === "article"
    : activeRoute === route;
}

function ThemeIcon({ mode, resolvedDark }: { readonly mode: ThemeMode; readonly resolvedDark: boolean }) {
  if (mode === "system") {
    return <Monitor size={15} />;
  }
  return resolvedDark ? <Moon size={15} /> : <Sun size={15} />;
}

export function FloatingHeader({
  siteTitle,
  activeRoute,
  themeMode,
  resolvedDark,
  onOpenPalette,
  onCycleTheme,
  onRss,
}: FloatingHeaderProps) {
  return (
    <header className="pointer-events-none sticky top-0 z-40 px-3 pt-3 sm:px-6 sm:pt-4">
      <div className="pointer-events-auto mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 rounded-2xl border border-black/[0.08] bg-white/80 px-3 text-zinc-900 backdrop-blur-md transition-colors dark:border-white/[0.08] dark:bg-zinc-950/80 dark:text-zinc-100 sm:px-4">
        <a
          href="#/"
          className="flex min-w-0 shrink-0 items-center gap-2.5 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/50"
          aria-label={`${siteTitle} 首页`}
        >
          <span className="relative flex h-7 w-7 shrink-0 items-center justify-center" aria-hidden="true">
            <svg viewBox="0 0 28 28" className="h-7 w-7">
              <rect x="2.5" y="2.5" width="23" height="23" rx="6" fill="none" stroke="currentColor" strokeWidth="1.4" opacity=".22" />
              <path d="M8 18.5V9.5h5.2c2.2 0 3.6 1.2 3.6 3 0 1.2-.7 2.1-1.8 2.6 1.5.4 2.4 1.5 2.4 3.4H8Z" fill="currentColor" />
              <circle cx="19.5" cy="8.5" r="2.1" fill="#10B981" />
            </svg>
          </span>
          <span className="truncate text-[13px] font-semibold tracking-tight sm:text-sm">
            {siteTitle}
          </span>
        </a>

        <nav className="hidden items-center gap-0.5 md:flex" aria-label="主导航">
          {NAV_ITEMS.map((item) => {
            const active = isActive(activeRoute, item.route);
            return (
              <a
                key={item.route}
                href={item.hash}
                className={`relative rounded-lg px-2.5 py-2 text-[13px] transition-colors ${
                  active
                    ? "text-zinc-950 dark:text-white"
                    : "text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
                }`}
              >
                {item.label}
                {active && (
                  <span className="absolute inset-x-2.5 -bottom-[7px] h-px bg-emerald-500" />
                )}
              </a>
            );
          })}
        </nav>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={onOpenPalette}
            aria-label="打开命令面板"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-black/[0.07] bg-zinc-50 px-2.5 text-[11px] font-medium text-zinc-500 transition hover:border-black/15 hover:text-zinc-800 dark:border-white/[0.08] dark:bg-zinc-900 dark:text-zinc-400 dark:hover:border-white/20 dark:hover:text-zinc-100"
          >
            <Search size={13} />
            <span className="hidden font-mono tabular-nums sm:inline">⌘K</span>
          </button>
          <button
            type="button"
            onClick={onCycleTheme}
            aria-label={`切换主题，当前为${themeMode}`}
            title={`主题：${themeMode === "system" ? "跟随系统" : themeMode === "dark" ? "深色" : "浅色"}`}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
          >
            <span className="inline-flex transition-transform duration-300 hover:rotate-45">
              <ThemeIcon mode={themeMode} resolvedDark={resolvedDark} />
            </span>
          </button>
          <button
            type="button"
            onClick={onRss}
            aria-label="RSS 订阅"
            title="RSS 订阅"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
          >
            <Rss size={15} />
          </button>
        </div>
      </div>
    </header>
  );
}

export default FloatingHeader;
