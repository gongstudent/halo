import { useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Clock3,
  Github,
  Mail,
  MessageSquare,
  Sparkles,
  Wrench,
} from "lucide-react";
import type {
  ArticleItem,
  HaloInitialContext,
  HeatmapDay,
  MemoItem,
  NowItem,
  ToolItem,
} from "../types/garden";
import { BentoCard } from "../components/common/BentoCard";
import { HeatmapGrid } from "../components/common/HeatmapGrid";
import { MOCK_NOW_ITEMS } from "../data/mockData";

export interface HomePageProps {
  readonly initialContext: HaloInitialContext;
  readonly articles: readonly ArticleItem[];
  readonly tools: readonly ToolItem[];
  readonly memos: readonly MemoItem[];
  readonly heatmapDays: readonly HeatmapDay[];
  readonly nowItems?: readonly NowItem[];
}

function formattedDate(date: string): string {
  const parsed = new Date(`${date}T00:00:00`);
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

function InitialsAvatar({ name }: { readonly name: string }) {
  const initials = name
    .replace(/[^\p{L}\p{N}]/gu, "")
    .slice(0, 2)
    .toUpperCase();
  return (
    <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border border-black/[0.08] bg-zinc-50 text-lg font-semibold tracking-tight text-zinc-700 dark:border-white/[0.08] dark:bg-zinc-900 dark:text-zinc-200">
      {initials || "DG"}
    </span>
  );
}

function formatMemoPreview(content: string): string {
  return content
    .replace(/^>\s?/gm, "")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

export function HomePage({
  initialContext,
  articles,
  tools,
  memos,
  heatmapDays,
  nowItems = MOCK_NOW_ITEMS,
}: HomePageProps) {
  const [avatarFailed, setAvatarFailed] = useState(false);
  const pinnedArticles = articles.filter((article) => article.featured);
  const featuredIds = new Set(pinnedArticles.map((article) => article.slug));
  const featured = [
    ...pinnedArticles,
    ...articles.filter((article) => !featuredIds.has(article.slug)),
  ].slice(0, 4);
  const latestMemo = memos[0];
  const quickTools = tools.slice(0, 4);

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pb-10 pt-8 sm:px-6 sm:pt-12">
      <section className="mb-5 flex items-end justify-between gap-4">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-emerald-600 dark:text-emerald-400">
            Digital Garden
          </p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100 sm:text-[1.7rem]">
            你好，我是{initialContext.authorName.split("·")[0].trim()}。
          </h1>
        </div>
        <span className="hidden font-mono text-[10px] tabular-nums text-zinc-400 dark:text-zinc-600 sm:block">
          {new Date().toLocaleDateString("zh-CN", { year: "numeric", month: "long", day: "numeric" })}
        </span>
      </section>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
        <BentoCard className="relative flex flex-col justify-between p-5 md:col-span-7 md:row-span-2 md:p-6">
          <div>
            <div className="relative flex items-start gap-4">
            {initialContext.avatar && !avatarFailed ? (
              <img
                src={initialContext.avatar}
                alt={initialContext.authorName}
                onError={() => setAvatarFailed(true)}
                className="h-16 w-16 shrink-0 rounded-2xl border border-black/[0.08] object-cover dark:border-white/[0.08]"
              />
            ) : (
              <InitialsAvatar name={initialContext.authorName} />
            )}
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="truncate text-lg font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
                  {initialContext.authorName}
                </h2>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/20 bg-emerald-50/80 px-2 py-0.5 text-[10px] font-medium text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-300">
                  <span className="relative flex h-1.5 w-1.5">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-70" />
                    <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  </span>
                  Live
                </span>
              </div>
              <p className="mt-2 text-sm leading-6 text-zinc-500 dark:text-zinc-400">
                {initialContext.tagline}
              </p>
              <p className="mt-2 font-mono text-[11px] text-zinc-400 dark:text-zinc-600">
                {initialContext.statusText}
              </p>
            </div>
          </div>
          <div className="relative mt-6 flex flex-wrap gap-2">
            <a
              href={initialContext.githubUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-9 items-center gap-2 rounded-lg border border-black/[0.08] px-3 text-xs text-zinc-600 transition hover:border-black/20 hover:text-zinc-950 dark:border-white/[0.08] dark:text-zinc-400 dark:hover:border-white/20 dark:hover:text-zinc-100"
            >
              <Github size={14} /> GitHub
            </a>
            <a
              href={`mailto:${initialContext.email}`}
              className="inline-flex h-9 items-center gap-2 rounded-lg border border-black/[0.08] px-3 text-xs text-zinc-600 transition hover:border-black/20 hover:text-zinc-950 dark:border-white/[0.08] dark:text-zinc-400 dark:hover:border-white/20 dark:hover:text-zinc-100"
            >
              <Mail size={14} /> Email
            </a>
            <a
              href="#/about"
              className="inline-flex h-9 items-center gap-2 rounded-lg px-3 text-xs text-zinc-500 transition hover:text-zinc-950 dark:text-zinc-500 dark:hover:text-zinc-100"
            >
              关于我 <ArrowUpRight size={13} />
            </a>
          </div>
          </div>

          <div className="mt-6 space-y-3 border-t border-black/[0.06] pt-5 dark:border-white/[0.06]">
            <div className="flex items-center justify-between text-[11px] text-zinc-400 dark:text-zinc-500">
              <span className="font-mono uppercase tracking-[0.12em]">Now · 当下焦点</span>
              <a href="#/about" className="transition hover:text-emerald-600 dark:hover:text-emerald-400">
                全部动态
              </a>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {nowItems.slice(0, 2).map((item) => (
                <div
                  key={item.title}
                  className="rounded-xl border border-black/[0.06] bg-zinc-50/70 px-3 py-2.5 dark:border-white/[0.06] dark:bg-zinc-900/50"
                >
                  <div className="flex items-center justify-between gap-2 text-[10px]">
                    <span className="font-mono text-zinc-400 dark:text-zinc-500">{item.label}</span>
                    <span className="font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                      {item.progress}%
                    </span>
                  </div>
                  <p className="mt-1 truncate text-xs font-medium text-zinc-800 dark:text-zinc-200">
                    {item.title}
                  </p>
                  <div className="mt-2 h-1 overflow-hidden rounded-full bg-zinc-200/80 dark:bg-zinc-800">
                    <div
                      className="h-full rounded-full bg-emerald-500"
                      style={{ width: `${item.progress}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="relative mt-5 grid grid-cols-3 gap-3 border-t border-black/[0.06] pt-4 dark:border-white/[0.06]">
            {[
              ["文章", articles.length],
              ["工具", tools.length],
              ["碎碎念", memos.length],
            ].map(([label, value]) => (
              <div key={label}>
                <p className="font-mono text-lg font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">{value}</p>
                <p className="mt-0.5 text-[10px] text-zinc-400 dark:text-zinc-600">{label}</p>
              </div>
            ))}
          </div>
        </BentoCard>

        <BentoCard className="p-5 md:col-span-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              <Sparkles size={15} className="text-emerald-600 dark:text-emerald-400" />
              精选文章
            </div>
            <a href="#/articles" className="group inline-flex items-center gap-1 text-[11px] text-zinc-400 transition hover:text-emerald-600 dark:hover:text-emerald-400">
              全部 <ArrowRight size={13} className="transition-transform group-hover:translate-x-0.5" />
            </a>
          </div>
          <div className="mt-3 divide-y divide-black/[0.06] dark:divide-white/[0.06]">
            {featured.map((article) => (
              <a
                key={article.slug}
                href={`#/articles/${encodeURIComponent(article.slug)}`}
                className="group block py-3 first:pt-0 last:pb-0"
              >
                <div className="flex items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex min-w-0 items-center gap-2">
                      {article.featured && (
                        <span className="shrink-0 rounded border border-emerald-500/20 bg-emerald-50 px-1.5 py-0.5 text-[9px] font-medium text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-300">
                          置顶
                        </span>
                      )}
                      <p className="line-clamp-1 min-w-0 text-[13px] font-medium text-zinc-800 transition-colors group-hover:text-emerald-700 dark:text-zinc-200 dark:group-hover:text-emerald-300">
                        {article.title}
                      </p>
                    </div>
                    <div className="mt-1.5 flex items-center gap-2 text-[10px] text-zinc-400 dark:text-zinc-600">
                      <span className="font-mono tabular-nums">{formattedDate(article.publishedAt)}</span>
                      <span className={`rounded-full px-1.5 py-0.5 text-[9px] ${categoryTone(article.category)}`}>{article.category}</span>
                    </div>
                  </div>
                  <ArrowRight size={14} className="mt-2 shrink-0 text-zinc-300 transition-all group-hover:translate-x-1 group-hover:text-emerald-600 dark:text-zinc-700" />
                </div>
              </a>
            ))}
            {featured.length === 0 && (
              <p className="py-6 text-center text-xs text-zinc-400">文章正在生长中</p>
            )}
          </div>
        </BentoCard>

        <BentoCard
          className="p-5 md:col-span-5"
          onClick={() => {
            window.location.hash = "#/memos";
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              <MessageSquare size={15} className="text-zinc-400" />
              最新碎碎念
            </div>
            <span className="font-mono text-[10px] tabular-nums text-zinc-400 dark:text-zinc-600">
              {latestMemo?.createdAt.split(" ")[0] ?? ""}
            </span>
          </div>
          {latestMemo ? (
            <>
              <p className="mt-3 line-clamp-3 text-[13px] leading-6 text-zinc-600 dark:text-zinc-400">
                {formatMemoPreview(latestMemo.content)}
              </p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {latestMemo.tags.slice(0, 3).map((tag) => (
                  <span key={tag} className="rounded-full bg-zinc-50 px-2 py-0.5 text-[10px] text-zinc-400 dark:bg-zinc-900 dark:text-zinc-600">
                    #{tag}
                  </span>
                ))}
              </div>
            </>
          ) : (
            <p className="mt-3 text-xs text-zinc-400">还没有碎碎念</p>
          )}
        </BentoCard>

        <BentoCard className="p-5 md:col-span-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              <Wrench size={15} className="text-zinc-400" />
              快捷工具箱
            </div>
            <a href="#/toolbox" className="text-[11px] text-zinc-400 transition hover:text-emerald-600 dark:hover:text-emerald-400">
              查看全部
            </a>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2">
            {quickTools.map((tool) => (
              <a
                key={tool.id}
                href={`#/toolbox?tool=${encodeURIComponent(tool.id)}`}
                className="group rounded-xl border border-black/[0.06] bg-zinc-50/50 p-2.5 transition hover:border-black/15 hover:bg-white dark:border-white/[0.06] dark:bg-zinc-900/40 dark:hover:border-white/15 dark:hover:bg-zinc-900"
              >
                <p className="truncate text-xs font-medium text-zinc-700 group-hover:text-emerald-700 dark:text-zinc-300 dark:group-hover:text-emerald-300">
                  {tool.name}
                </p>
                <p className="mt-0.5 truncate text-[10px] text-zinc-400 dark:text-zinc-600">{tool.category}</p>
              </a>
            ))}
          </div>
        </BentoCard>

        <BentoCard className="p-5 md:col-span-7">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">创作热力图</h2>
              <p className="mt-1 flex items-center gap-1.5 text-[11px] text-zinc-400 dark:text-zinc-600">
                <Clock3 size={12} /> 持续记录，慢慢生长
              </p>
            </div>
            <span className="font-mono text-[10px] tabular-nums text-zinc-400 dark:text-zinc-600">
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
