import {
  Compass,
  File,
  FileText,
  Home,
  Link,
  MessageSquare,
  UserRound,
  Wrench,
} from "lucide-react";
import type { HeaderMenuItem } from "../../hooks/useHaloPrimaryMenu";
import type { RouteView } from "../../types/garden";

export interface MobileDockProps {
  readonly activeRoute: RouteView;
  readonly menuItems: readonly HeaderMenuItem[];
}

function iconForItem(item: HeaderMenuItem): typeof Home {
  if (item.routeView === "home") return Home;
  if (item.routeView === "articles" || item.routeView === "article") return FileText;
  if (item.routeView === "page") return File;
  if (item.routeView === "toolbox") return Wrench;
  if (item.routeView === "memos") return MessageSquare;
  if (item.routeView === "navigation") return Compass;
  if (item.routeView === "about") return UserRound;

  const text = `${item.label} ${item.href}`.toLowerCase();
  if (/首页|home/.test(text)) return Home;
  if (/文章|归档|archive|post/.test(text)) return FileText;
  if (/页面|page/.test(text)) return File;
  if (/工具|tool/.test(text)) return Wrench;
  if (/碎碎念|memo/.test(text)) return MessageSquare;
  if (/导航|nav/.test(text)) return Compass;
  if (/关于|about/.test(text)) return UserRound;
  return Link;
}

function itemIsActive(item: HeaderMenuItem, activeRoute: RouteView): boolean {
  if (item.routeView === "page" && activeRoute === "page") {
    return isCurrentHref(item.href);
  }
  const routeMatches =
    item.routeView === activeRoute ||
    (item.routeView === "articles" && activeRoute === "article");
  if (routeMatches) return true;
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

export function MobileDock({ activeRoute, menuItems }: MobileDockProps) {
  return (
    <nav
      aria-label="移动端主导航"
      className="fixed inset-x-3 bottom-3 z-40 mx-auto flex max-w-md items-center justify-between gap-0.5 rounded-2xl border border-black/[0.08] bg-white/90 px-1.5 py-1.5 shadow-xl shadow-zinc-900/5 backdrop-blur-md dark:border-white/[0.08] dark:bg-zinc-950/90 dark:shadow-black/30 md:hidden"
      style={{ paddingBottom: "max(0.375rem, env(safe-area-inset-bottom))" }}
    >
      {menuItems.slice(0, 6).map((item) => {
        const active = itemIsActive(item, activeRoute);
        const Icon = iconForItem(item);
        return (
          <a
            key={item.id}
            href={item.href}
            target={item.openInNewTab ? "_blank" : undefined}
            rel={item.openInNewTab ? "noopener noreferrer" : undefined}
            className={`flex min-w-0 flex-1 flex-col items-center gap-0.5 rounded-xl px-1 py-1.5 text-[10px] transition-colors ${
              active
                ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-300"
                : "text-zinc-500 dark:text-zinc-500"
            }`}
          >
            <Icon size={17} strokeWidth={active ? 2.2 : 1.8} />
            <span className="max-w-full truncate">{item.label}</span>
          </a>
        );
      })}
    </nav>
  );
}

export default MobileDock;
