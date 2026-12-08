import {
  Compass,
  FileText,
  Home,
  MessageSquare,
  UserRound,
  Wrench,
} from "lucide-react";
import type { RouteView } from "../../types/garden";

export interface MobileDockProps {
  readonly activeRoute: RouteView;
}

const ITEMS: readonly {
  readonly label: string;
  readonly route: RouteView;
  readonly hash: string;
  readonly icon: typeof Home;
}[] = [
  { label: "首页", route: "home", hash: "#/", icon: Home },
  { label: "文章", route: "articles", hash: "#/articles", icon: FileText },
  { label: "工具", route: "toolbox", hash: "#/toolbox", icon: Wrench },
  { label: "碎碎念", route: "memos", hash: "#/memos", icon: MessageSquare },
  { label: "导航", route: "navigation", hash: "#/navigation", icon: Compass },
  { label: "关于", route: "about", hash: "#/about", icon: UserRound },
];

export function MobileDock({ activeRoute }: MobileDockProps) {
  return (
    <nav
      aria-label="移动端主导航"
      className="fixed inset-x-3 bottom-3 z-40 mx-auto flex max-w-md items-center justify-between gap-0.5 rounded-2xl border border-black/[0.08] bg-white/90 px-1.5 py-1.5 shadow-xl shadow-zinc-900/5 backdrop-blur-md dark:border-white/[0.08] dark:bg-zinc-950/90 dark:shadow-black/30 md:hidden"
      style={{ paddingBottom: "max(0.375rem, env(safe-area-inset-bottom))" }}
    >
      {ITEMS.map((item) => {
        const active =
          item.route === "articles"
            ? activeRoute === "articles" || activeRoute === "article"
            : activeRoute === item.route;
        const Icon = item.icon;
        return (
          <a
            key={item.route}
            href={item.hash}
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
