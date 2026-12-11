import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Clock3,
  Compass,
  Eye,
  ExternalLink,
  MessageSquare,
  Sparkles,
  Wrench,
} from "lucide-react";
import type {
  ArticleItem,
  BookmarkGroup,
  BookmarkItem,
  HaloInitialContext,
  HeatmapDay,
  MemoItem,
  ToolItem,
} from "../types/garden";
import { BentoCard } from "../components/common/BentoCard";
import { HeatmapGrid } from "../components/common/HeatmapGrid";
import { toolIcon } from "../components/toolbox/ToolCard";

export interface HomePageProps {
  readonly initialContext: HaloInitialContext;
  readonly articles: readonly ArticleItem[];
  readonly tools: readonly ToolItem[];
  readonly memos: readonly MemoItem[];
  readonly bookmarkGroups: readonly BookmarkGroup[];
  readonly heatmapDays: readonly HeatmapDay[];
}

interface GardenStat {
  readonly label: string;
  readonly value: number;
  readonly href: string;
}

const MAX_LATEST_ARTICLES = 5;
const MAX_LATEST_MEMOS = 2;
const MAX_QUICK_TOOLS = 4;
const MAX_BOOKMARKS = 4;

const MONOGRAM_GRADIENTS = [
  "from-emerald-500 to-teal-600",
  "from-zinc-600 to-zinc-800",
  "from-cyan-600 to-emerald-700",
  "from-slate-600 to-emerald-700",
  "from-teal-600 to-slate-700",
] as const;

function ArticleCoverThumb({ src }: { readonly src: string }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setFailed(false);
  }, [src]);
  if (failed) {
    return null;
  }
  return (
    <span className="h-14 w-20 shrink-0 overflow-hidden rounded-lg bg-zinc-100 dark:bg-zinc-900">
      <img
        src={src}
        alt=""
        loading="lazy"
        onError={() => setFailed(true)}
        className="h-full w-full object-cover"
      />
    </span>
  );
}

function formattedDate(date: string): string {
  if (!date) return "";
  const parsed = new Date(`${date.slice(0, 10)}T00:00:00`);
  return Number.isNaN(parsed.getTime())
    ? date
    : parsed.toLocaleDateString("zh-CN", { month: "short", day: "numeric" });
}

function categoryTone(category: string): string {
  if (category === "技术实战") {
    return "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-300";
  }
  if (category === "架构思考") {
    return "bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300";
  }
  return "bg-zinc-100 text-zinc-500 dark:bg-zinc-900 dark:text-zinc-400";
}

function firstInitial(name: string): string {
  return Array.from(name.replace(/\s+/g, ""))[0]?.toUpperCase() ?? "林";
}

/** Strip blockquote markers, inline code, raw quotes and collapse whitespace for previews. */
function formatMemoPreview(content: string): string {
  return content
    .replace(/^>\s?/gm, "")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/["“”]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function bookmarkHost(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

function monogramOf(name: string): string {
  const first = name.trim().charAt(0);
  return /[a-z]/i.test(first) ? first.toUpperCase() : first;
}

function gradientFor(name: string): string {
  let hash = 0;
  for (const char of name) {
    hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  }
  return MONOGRAM_GRADIENTS[hash % MONOGRAM_GRADIENTS.length];
}

function orderedBookmarks(groups: readonly BookmarkGroup[]): readonly BookmarkItem[] {
  const seen = new Set<string>();
  const flattened: BookmarkItem[] = [];
  for (const group of groups) {
    for (const item of group.items) {
      if (seen.has(item.id)) continue;
      seen.add(item.id);
      flattened.push(item);
    }
  }
  // Prefer hand-picked / frequently used links when tags mark them as such.
  const curated = flattened.filter(
    (item) => item.tags.includes("高频使用") || item.tags.includes("精选"),
  );
  return [...curated, ...flattened.filter((item) => !curated.includes(item))].slice(
    0,
    MAX_BOOKMARKS,
  );
}

function sectionLink(href: string, children: React.ReactNode): React.ReactNode {
  return (
    <a
      href={href}
      className="group inline-flex shrink-0 items-center gap-1 text-[11px] text-zinc-400 transition hover:text-emerald-600 dark:hover:text-emerald-400"
    >
      {children}
      <ArrowRight
        size={13}
        className="transition-transform duration-150 group-hover:translate-x-0.5"
        aria-hidden="true"
      />
    </a>
  );
}

export function HomePage({
  initialContext,
  articles,
  tools,
  memos,
  bookmarkGroups,
  heatmapDays,
}: HomePageProps) {
  const [avatarFailed, setAvatarFailed] = useState(false);

  const latestArticles = useMemo(
    () =>
      [...articles]
        .sort((a, b) => {
          const pinned = Number(Boolean(b.featured)) - Number(Boolean(a.featured));
          if (pinned !== 0) return pinned;
          return (b.publishedTime ?? b.publishedAt).localeCompare(
            a.publishedTime ?? a.publishedAt,
          );
        })
        .slice(0, MAX_LATEST_ARTICLES),
    [articles],
  );
  const latestMemos = useMemo(() => memos.slice(0, MAX_LATEST_MEMOS), [memos]);
  const quickTools = useMemo(() => {
    const active = tools.filter((tool) => tool.interactiveId);
    const featured = active.length > 0 ? active : tools;
    return [...featured, ...tools.filter((tool) => !featured.includes(tool))].slice(
      0,
      MAX_QUICK_TOOLS,
    );
  }, [tools]);
  const bookmarks = useMemo(() => orderedBookmarks(bookmarkGroups), [bookmarkGroups]);

  const stats: readonly GardenStat[] = [
    { label: "文章", value: articles.length, href: "#/articles" },
    { label: "碎碎念", value: memos.length, href: "#/memos" },
    { label: "工具", value: tools.length, href: "#/toolbox" },
    {
      label: "书签",
      value: bookmarkGroups.reduce((sum, group) => sum + group.items.length, 0),
      href: "#/navigation",
    },
  ];

  const authorName = initialContext.authorName;
  const avatar = initialContext.avatar;
  const showAvatar = Boolean(avatar) && !avatarFailed;

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pb-10 pt-7 sm:px-6 sm:pt-10">
      {/* Compact garden header */}
      <header className="flex flex-col gap-5 border-b border-black/[0.08] pb-5 dark:border-white/[0.08] lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-emerald-600 dark:text-emerald-400">
            SITE{authorName ? ` · ${authorName}` : ""}
          </p>
          <h1 className="mt-2 truncate text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100 sm:text-[1.65rem]">
            {initialContext.siteTitle || "数字花园"}
          </h1>
          <p className="mt-1 max-w-xl truncate text-sm text-zinc-500 dark:text-zinc-400">
            {initialContext.siteSubtitle?.trim() || initialContext.tagline}
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <a
              href="#/about"
              className="group inline-flex items-center gap-2 rounded-full border border-black/[0.08] bg-white py-1 pr-3 pl-1 text-xs text-zinc-600 transition hover:border-emerald-500/40 hover:text-zinc-900 dark:border-white/[0.08] dark:bg-zinc-950/40 dark:text-zinc-300 dark:hover:text-zinc-100"
              aria-label={`关于作者 ${authorName}`}
            >
              <span className="relative flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-full border border-black/[0.08] bg-zinc-100 dark:border-white/[0.08] dark:bg-zinc-800">
                {showAvatar ? (
                  <img
                    src={avatar}
                    alt=""
                    onError={() => setAvatarFailed(true)}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <span className="text-[10px] font-semibold text-zinc-600 dark:text-zinc-300">
                    {firstInitial(authorName)}
                  </span>
                )}
              </span>
              <span className="truncate">关于作者</span>
              <ArrowRight
                size={12}
                className="text-zinc-400 transition-transform duration-150 group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </a>
            <span className="inline-flex min-w-0 items-center gap-1.5 text-[11px] text-zinc-400 dark:text-zinc-500">
              <span className="relative flex h-1.5 w-1.5 shrink-0">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-70" />
                <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-500" />
              </span>
              <span className="truncate">{initialContext.statusText}</span>
            </span>
          </div>
        </div>

        <nav
          aria-label="内容总览"
          className="grid w-full grid-cols-4 gap-2 lg:w-auto lg:min-w-[320px]"
        >
          {stats.map((stat) => (
            <a
              key={stat.label}
              href={stat.href}
              className="group flex min-w-0 flex-col rounded-xl border border-black/[0.08] bg-white px-2.5 py-2 transition hover:border-black/20 dark:border-white/[0.08] dark:bg-zinc-950/40 dark:hover:border-white/20"
            >
              <span className="font-mono text-lg font-semibold tabular-nums leading-none text-zinc-900 transition group-hover:text-emerald-600 dark:text-zinc-100 dark:group-hover:text-emerald-400">
                {stat.value}
              </span>
              <span className="mt-1.5 truncate text-[10px] text-zinc-400 dark:text-zinc-500">
                {stat.label}
              </span>
            </a>
          ))}
        </nav>
      </header>

      <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-12">
        {/* Latest articles — main focal card */}
        <BentoCard className="flex min-h-full flex-col p-5 md:col-span-7 md:p-6">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              <BookOpen
                size={16}
                className="text-emerald-600 dark:text-emerald-400"
                aria-hidden="true"
              />
              最新文章
              <span className="font-mono text-[10px] font-normal uppercase tracking-[0.12em] text-zinc-400 dark:text-zinc-600">
                Writing
              </span>
            </div>
            {sectionLink("#/articles", "全部文章")}
          </div>

          {latestArticles.length > 0 ? (
            <ol className="mt-3 flex-1 divide-y divide-black/[0.06] dark:divide-white/[0.06]">
              {latestArticles.map((article) => (
                <li key={article.slug}>
                  <a
                    href={`#/articles/${encodeURIComponent(article.slug)}`}
                    className="group block py-3.5 first:pt-1 last:pb-1"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex min-w-0 items-center gap-2">
                          {article.featured && (
                            <span className="shrink-0 rounded border border-emerald-500/20 bg-emerald-50 px-1.5 py-0.5 text-[9px] font-medium text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-300">
                              置顶
                            </span>
                          )}
                          <h3 className="line-clamp-1 min-w-0 text-[13.5px] font-medium text-zinc-800 transition-colors group-hover:text-emerald-700 dark:text-zinc-200 dark:group-hover:text-emerald-300">
                            {article.title}
                          </h3>
                        </div>
                        {article.summary && (
                          <p className="mt-1 line-clamp-2 text-xs leading-5 text-zinc-500 dark:text-zinc-400">
                            {article.summary}
                          </p>
                        )}
                        <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px] text-zinc-400 dark:text-zinc-500">
                          <span className="font-mono tabular-nums">
                            {formattedDate(article.publishedAt)}
                          </span>
                          <span
                            className={`rounded-full px-1.5 py-0.5 text-[9px] ${categoryTone(
                              article.category,
                            )}`}
                          >
                            {article.category}
                          </span>
                          <span className="inline-flex items-center gap-0.5 tabular-nums">
                            <Clock3 size={10} aria-hidden="true" />
                            {article.readMinutes} 分钟
                          </span>
                          {(article.visitCount !== undefined ||
                            article.source === "halo") && (
                            <span className="inline-flex items-center gap-0.5 tabular-nums">
                              <Eye size={10} aria-hidden="true" />
                              {article.visitCount ?? 0}
                            </span>
                          )}
                          {(article.commentCount !== undefined ||
                            article.source === "halo") && (
                            <span className="inline-flex items-center gap-0.5 tabular-nums">
                              <MessageSquare size={10} aria-hidden="true" />
                              {article.commentCount ?? 0}
                            </span>
                          )}
                        </div>
                      </div>
                      {article.cover && <ArticleCoverThumb src={article.cover} />}
                      <ArrowRight
                        size={14}
                        className="mt-1 shrink-0 text-zinc-300 transition-all group-hover:translate-x-1 group-hover:text-emerald-600 dark:text-zinc-700 dark:group-hover:text-emerald-400"
                        aria-hidden="true"
                      />
                    </div>
                  </a>
                </li>
              ))}
            </ol>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center py-10 text-center">
              <BookOpen
                size={20}
                className="text-zinc-300 dark:text-zinc-700"
                aria-hidden="true"
              />
              <p className="mt-2 text-xs text-zinc-400 dark:text-zinc-500">文章正在生长中</p>
            </div>
          )}
        </BentoCard>

        {/* Latest memos */}
        <BentoCard className="flex flex-col p-5 md:col-span-5">
          <div className="flex items-center justify-between gap-2">
            <a
              href="#/memos"
              className="group flex items-center gap-2 text-sm font-semibold text-zinc-900 dark:text-zinc-100"
            >
              <MessageSquare
                size={15}
                className="text-zinc-400 group-hover:text-emerald-600 dark:group-hover:text-emerald-400"
                aria-hidden="true"
              />
              最近碎碎念
              <span className="font-mono text-[10px] font-normal uppercase tracking-[0.12em] text-zinc-400 dark:text-zinc-600">
                Memos
              </span>
            </a>
            {sectionLink("#/memos", "全部")}
          </div>
          {latestMemos.length > 0 ? (
            <div className="mt-3 flex flex-1 flex-col divide-y divide-black/[0.06] dark:divide-white/[0.06]">
              {latestMemos.map((memo) => (
                <a
                  key={memo.id}
                  href="#/memos"
                  className="group block py-3 first:pt-1 last:pb-0"
                >
                  <div className="flex items-center justify-between gap-2 text-[10px]">
                    <span className="font-mono tabular-nums text-zinc-400 dark:text-zinc-500">
                      {memo.createdAt}
                    </span>
                    <ArrowUpRight
                      size={12}
                      className="shrink-0 text-zinc-300 transition-all group-hover:text-emerald-600 dark:text-zinc-700 dark:group-hover:text-emerald-400"
                      aria-hidden="true"
                    />
                  </div>
                  <p className="mt-1.5 line-clamp-2 text-[13px] leading-6 text-zinc-600 transition-colors group-hover:text-zinc-900 dark:text-zinc-400 dark:group-hover:text-zinc-200">
                    {formatMemoPreview(memo.content)}
                  </p>
                  {memo.tags.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {memo.tags.slice(0, 3).map((tag) => (
                        <span
                          key={tag}
                          className="rounded-full bg-zinc-50 px-2 py-0.5 text-[10px] text-zinc-400 dark:bg-zinc-900 dark:text-zinc-500"
                        >
                          #{tag}
                        </span>
                      ))}
                    </div>
                  )}
                </a>
              ))}
            </div>
          ) : (
            <div className="flex flex-1 items-center justify-center py-8">
              <p className="text-xs text-zinc-400 dark:text-zinc-500">还没有碎碎念</p>
            </div>
          )}
        </BentoCard>

        {/* Quick toolbox */}
        <BentoCard className="flex flex-col p-5 md:col-span-5">
          <div className="flex items-center justify-between gap-2">
            <a
              href="#/toolbox"
              className="group flex items-center gap-2 text-sm font-semibold text-zinc-900 dark:text-zinc-100"
            >
              <Wrench
                size={15}
                className="text-zinc-400 group-hover:text-emerald-600 dark:group-hover:text-emerald-400"
                aria-hidden="true"
              />
              快捷工具箱
              <span className="font-mono text-[10px] font-normal uppercase tracking-[0.12em] text-zinc-400 dark:text-zinc-600">
                Toolbox
              </span>
            </a>
            {sectionLink("#/toolbox", "查看全部")}
          </div>
          {quickTools.length > 0 ? (
            <div className="mt-3 grid flex-1 grid-cols-2 gap-2">
              {quickTools.map((tool) => {
                const Icon = toolIcon(tool.iconName);
                return (
                  <a
                    key={tool.id}
                    href={`#/toolbox?tool=${encodeURIComponent(tool.id)}`}
                    className="group flex min-w-0 flex-col rounded-xl border border-black/[0.06] bg-zinc-50/50 p-2.5 transition hover:border-emerald-500/30 hover:bg-white dark:border-white/[0.06] dark:bg-zinc-900/40 dark:hover:bg-zinc-900"
                  >
                    <div className="flex items-center gap-1.5">
                      <Icon
                        size={13}
                        className="shrink-0 text-zinc-400 group-hover:text-emerald-600 dark:group-hover:text-emerald-400"
                        aria-hidden="true"
                      />
                      <span className="truncate text-[10px] text-zinc-400 dark:text-zinc-500">
                        {tool.category}
                      </span>
                    </div>
                    <p className="mt-1.5 line-clamp-2 text-xs font-medium leading-5 text-zinc-700 transition-colors group-hover:text-emerald-700 dark:text-zinc-300 dark:group-hover:text-emerald-300">
                      {tool.name}
                    </p>
                  </a>
                );
              })}
            </div>
          ) : (
            <div className="flex flex-1 items-center justify-center py-8">
              <p className="text-xs text-zinc-400 dark:text-zinc-500">工具箱准备中</p>
            </div>
          )}
        </BentoCard>

        {/* Curated bookmarks */}
        <BentoCard className="flex flex-col p-5 md:col-span-5">
          <div className="flex items-center justify-between gap-2">
            <a
              href="#/navigation"
              className="group flex items-center gap-2 text-sm font-semibold text-zinc-900 dark:text-zinc-100"
            >
              <Compass
                size={15}
                className="text-zinc-400 group-hover:text-emerald-600 dark:group-hover:text-emerald-400"
                aria-hidden="true"
              />
              精选导航
              <span className="font-mono text-[10px] font-normal uppercase tracking-[0.12em] text-zinc-400 dark:text-zinc-600">
                Bookmarks
              </span>
            </a>
            {sectionLink("#/navigation", "全部站点")}
          </div>
          {bookmarks.length > 0 ? (
            <ul className="mt-3 flex flex-1 flex-col divide-y divide-black/[0.06] dark:divide-white/[0.06]">
              {bookmarks.map((bookmark) => (
                <li key={bookmark.id}>
                  <a
                    href={bookmark.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group flex items-center gap-3 py-2.5 first:pt-0.5"
                  >
                    <span
                      aria-hidden="true"
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br text-[11px] font-bold text-white ${gradientFor(
                        bookmark.name,
                      )}`}
                    >
                      {monogramOf(bookmark.name)}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-xs font-medium text-zinc-800 transition-colors group-hover:text-emerald-700 dark:text-zinc-200 dark:group-hover:text-emerald-300">
                        {bookmark.name}
                      </span>
                      <span className="block truncate font-mono text-[10px] text-zinc-400 dark:text-zinc-600">
                        {bookmarkHost(bookmark.url)}
                      </span>
                    </span>
                    <ExternalLink
                      size={12}
                      className="shrink-0 text-zinc-300 opacity-0 transition group-hover:opacity-100 dark:text-zinc-600"
                      aria-hidden="true"
                    />
                  </a>
                </li>
              ))}
            </ul>
          ) : (
            <div className="flex flex-1 items-center justify-center py-8">
              <p className="text-xs text-zinc-400 dark:text-zinc-500">书签整理中</p>
            </div>
          )}
        </BentoCard>

        {/* Activity heatmap */}
        <BentoCard className="flex flex-col p-5 md:col-span-7">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                <Sparkles
                  size={15}
                  className="text-emerald-600 dark:text-emerald-400"
                  aria-hidden="true"
                />
                创作热力图
                <span className="font-mono text-[10px] font-normal uppercase tracking-[0.12em] text-zinc-400 dark:text-zinc-600">
                  Activity
                </span>
              </div>
              <p className="mt-1 flex items-center gap-1.5 text-[11px] text-zinc-400 dark:text-zinc-500">
                <Clock3 size={12} aria-hidden="true" />
                持续记录 · 慢慢生长
              </p>
            </div>
            <span className="shrink-0 font-mono text-[10px] tabular-nums text-zinc-400 dark:text-zinc-600">
              近一年
            </span>
          </div>
          <div className="mt-4">
            <HeatmapGrid days={heatmapDays} />
          </div>
        </BentoCard>
      </div>
    </div>
  );
}

export default HomePage;
