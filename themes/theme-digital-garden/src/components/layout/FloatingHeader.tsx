import { useEffect, useRef, useState } from "react";
import {
  ChevronDown,
  ExternalLink,
  Monitor,
  Moon,
  Search,
  Sun,
} from "lucide-react";
import type { HeaderMenuItem } from "../../hooks/useHaloPrimaryMenu";
import type { RouteView, ThemeMode } from "../../types/garden";

export interface FloatingHeaderProps {
  readonly siteTitle: string;
  readonly siteLogo?: string;
  readonly activeRoute: RouteView;
  readonly menuItems: readonly HeaderMenuItem[];
  readonly themeMode: ThemeMode;
  readonly resolvedDark: boolean;
  readonly onOpenPalette: () => void;
  readonly onCycleTheme: () => void;
}

function itemIsActive(
  item: HeaderMenuItem,
  activeRoute: RouteView,
): boolean {
  // Multiple single pages share `routeView: "page"`; only match by URL then.
  if (item.routeView === "page" && activeRoute === "page") {
    return isCurrentHref(item.href);
  }
  // The resolved route is the source of truth while its pathname is "/".
  // A stale pathname like "/about" must never highlight About on Home.
  const routeMatches =
    item.routeView === activeRoute ||
    (item.routeView === "articles" && activeRoute === "article");
  if (routeMatches) return true;

  // Only native-path aliases (e.g. "/about" from a single page menu entry)
  // fall back to comparing the URL when no route view is known.
  if (item.routeView === undefined && window.location.pathname === "/") {
    return isCurrentHref(item.href);
  }
  return item.children.some((child) => itemIsActive(child, activeRoute));
}

function isCurrentHref(href: string): boolean {
  if (/^https?:\/\//i.test(href)) {
    return false;
  }
  const current = `${window.location.pathname}${window.location.hash}`;
  return href === current || href === window.location.hash;
}

function ThemeIcon({ mode, resolvedDark }: { readonly mode: ThemeMode; readonly resolvedDark: boolean }) {
  if (mode === "system") {
    return <Monitor size={15} />;
  }
  return resolvedDark ? <Moon size={15} /> : <Sun size={15} />;
}

interface DropdownItemProps {
  readonly item: HeaderMenuItem;
  readonly activeRoute: RouteView;
  readonly nested?: boolean;
}

function DropdownItem({ item, activeRoute, nested = false }: DropdownItemProps) {
  const active = itemIsActive(item, activeRoute);
  return (
    <a
      href={item.href}
      target={item.openInNewTab ? "_blank" : undefined}
      rel={item.openInNewTab ? "noopener noreferrer" : undefined}
      className={`flex items-center justify-between gap-3 rounded-lg px-3 py-2 text-xs transition ${
        active
          ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-200"
          : "text-zinc-600 hover:bg-zinc-50 hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-zinc-900 dark:hover:text-zinc-100"
      } ${nested ? "pl-5" : ""}`}
    >
      <span className="truncate">{item.label}</span>
      {item.openInNewTab && <ExternalLink size={11} className="shrink-0" />}
    </a>
  );
}

export function FloatingHeader({
  siteTitle,
  siteLogo,
  activeRoute,
  menuItems,
  themeMode,
  resolvedDark,
  onOpenPalette,
  onCycleTheme,
}: FloatingHeaderProps) {
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [logoFailed, setLogoFailed] = useState(false);
  const navRef = useRef<HTMLElement>(null);

  useEffect(() => {
    setLogoFailed(false);
  }, [siteLogo]);

  const showLogo = Boolean(siteLogo?.trim()) && !logoFailed;

  useEffect(() => {
    const handlePointerDown = (event: PointerEvent) => {
      if (navRef.current?.contains(event.target as Node)) {
        return;
      }
      setOpenMenuId(null);
    };
    window.addEventListener("pointerdown", handlePointerDown);
    return () => window.removeEventListener("pointerdown", handlePointerDown);
  }, []);

  return (
    <header className="pointer-events-none sticky top-0 z-40 px-3 pt-3 sm:px-6 sm:pt-4">
      <div className="pointer-events-auto mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 rounded-2xl border border-black/[0.08] bg-white/80 px-3 text-zinc-900 backdrop-blur-md transition-colors dark:border-white/[0.08] dark:bg-zinc-950/80 dark:text-zinc-100 sm:px-4">
        <a
          href="#/"
          className="flex min-w-0 shrink-0 items-center gap-2.5 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/50"
          aria-label={`${siteTitle} 首页`}
        >
          <span className="relative flex h-7 w-7 shrink-0 items-center justify-center" aria-hidden="true">
            {showLogo ? (
              <img
                src={siteLogo}
                alt={siteTitle}
                onError={() => setLogoFailed(true)}
                className="h-7 w-7 shrink-0 rounded-lg object-cover"
              />
            ) : (
              <svg viewBox="0 0 28 28" className="h-7 w-7">
                <rect x="2.5" y="2.5" width="23" height="23" rx="6" fill="none" stroke="currentColor" strokeWidth="1.4" opacity=".22" />
                <path d="M8 18.5V9.5h5.2c2.2 0 3.6 1.2 3.6 3 0 1.2-.7 2.1-1.8 2.6 1.5.4 2.4 1.5 2.4 3.4H8Z" fill="currentColor" />
                <circle cx="19.5" cy="8.5" r="2.1" fill="#10B981" />
              </svg>
            )}
          </span>
          <span className="truncate text-[13px] font-semibold tracking-tight sm:text-sm">
            {siteTitle}
          </span>
        </a>

        <nav ref={navRef} className="hidden items-center gap-0.5 md:flex" aria-label="主导航">
          {menuItems.map((item) => {
            const active = itemIsActive(item, activeRoute);
            const hasChildren = item.children.length > 0;
            const dropdownOpen = openMenuId === item.id;
            return (
              <div
                key={item.id}
                className="relative"
                onMouseEnter={() => hasChildren && setOpenMenuId(item.id)}
                onMouseLeave={() => hasChildren && setOpenMenuId(null)}
              >
                <a
                  href={item.href}
                  target={item.openInNewTab ? "_blank" : undefined}
                  rel={item.openInNewTab ? "noopener noreferrer" : undefined}
                  aria-haspopup={hasChildren ? "menu" : undefined}
                  aria-expanded={hasChildren ? dropdownOpen : undefined}
                  onClick={() => setOpenMenuId(null)}
                  className={`relative inline-flex items-center gap-1 rounded-lg px-2.5 py-2 text-[13px] transition-colors ${
                    active
                      ? "text-zinc-950 dark:text-white"
                      : "text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
                  }`}
                >
                  <span className="max-w-28 truncate">{item.label}</span>
                  {item.openInNewTab && <ExternalLink size={11} aria-label="外部链接" />}
                  {hasChildren && <ChevronDown size={12} className={`transition-transform ${dropdownOpen ? "rotate-180" : ""}`} />}
                  {active && (
                    <span className="absolute inset-x-2.5 -bottom-[7px] h-px bg-emerald-500" />
                  )}
                </a>
                {hasChildren && dropdownOpen && (
                  <div className="absolute left-0 top-full z-50 min-w-44 pt-2">
                    <div
                      role="menu"
                      className="rounded-xl border border-black/[0.08] bg-white p-1.5 shadow-xl shadow-zinc-950/10 dark:border-white/[0.1] dark:bg-zinc-950 dark:shadow-black/30"
                    >
                      {item.children.map((child) => (
                        <DropdownItem key={child.id} item={child} activeRoute={activeRoute} nested />
                      ))}
                    </div>
                  </div>
                )}
              </div>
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
        </div>
      </div>
    </header>
  );
}

export default FloatingHeader;
