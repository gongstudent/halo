import { useCallback, useEffect, useState } from "react";
import { Hash, Search, SearchX } from "lucide-react";
import { MOCK_BOOKMARK_GROUPS } from "../data/mockData";
import { BookmarkCard } from "../components/navigation/BookmarkCard";
import { useNavigationFilters } from "../components/navigation/useNavigationFilters";
import type { BookmarkGroup } from "../types/garden";

export interface NavigationPageProps {
  readonly groups?: readonly BookmarkGroup[];
  readonly initialGroup?: string;
}

/** Stable id for a group section so deep links (`#/navigation?group=ai`) can target it. */
function sectionId(groupId: string): string {
  return `nav-group-${groupId}`;
}

export function NavigationPage({ groups = MOCK_BOOKMARK_GROUPS, initialGroup }: NavigationPageProps) {
  const filters = useNavigationFilters(groups);
  const [activeSection, setActiveSection] = useState<string | null>(null);

  const scrollTo = useCallback((groupId: string) => {
    const el = document.getElementById(sectionId(groupId));
    if (!el) {
      return;
    }
    const top = el.getBoundingClientRect().top + window.scrollY - 96;
    window.scrollTo({ top, behavior: "smooth" });
    setActiveSection(groupId);
  }, []);

  // Highlight the directory entry whose section is currently nearest the top.
  useEffect(() => {
    const onScroll = () => {
      let current: string | null = null;
      for (const group of groups) {
        const el = document.getElementById(sectionId(group.id));
        if (el && el.getBoundingClientRect().top <= 120) {
          current = group.id;
        }
      }
      setActiveSection(current);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [groups]);

  useEffect(() => {
    if (initialGroup) {
      // Wait one frame so the section exists before scrolling.
      const id = window.setTimeout(() => scrollTo(initialGroup), 50);
      return () => window.clearTimeout(id);
    }
    return undefined;
  }, [initialGroup, scrollTo]);

  const totalBookmarks = groups.reduce((sum, g) => sum + g.items.length, 0);

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)] sm:text-3xl">
            导航
          </h1>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-[var(--text-secondary)]">
            精挑细选的站点与工具，每一条都附上一句真实的使用感受。
            <span className="ml-1 font-mono text-xs tabular-nums text-[var(--text-muted)]">
              {totalBookmarks} 个站点 · {groups.length} 个分类
            </span>
          </p>
        </div>

        <label className="relative block w-full lg:max-w-sm">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={filters.query}
            onChange={(event) => filters.setQuery(event.target.value)}
            placeholder="搜索站点、评语或标签"
            aria-label="搜索导航"
            className="h-10 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] pr-9 pl-9 text-sm text-[var(--text-primary)] outline-none transition-colors placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] [&::-webkit-search-cancel-button]:hidden"
          />
        </label>
      </header>

      <div className="mt-4 flex flex-wrap items-center gap-1.5">
        <span className="mr-1 inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
          <Hash className="h-3 w-3" aria-hidden="true" />
          标签
        </span>
        {filters.allTags.map((tag) => {
          const active = filters.activeTags.includes(tag);
          return (
            <button
              key={tag}
              type="button"
              onClick={() => filters.toggleTag(tag)}
              aria-pressed={active}
              className={`h-7 rounded-full border px-2.5 text-[11px] transition-all duration-150 active:scale-95 ${
                active
                  ? "border-[var(--accent)] bg-[var(--accent)] text-white"
                  : "border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:border-[var(--border-hover)] hover:text-[var(--text-primary)]"
              }`}
            >
              {tag}
            </button>
          );
        })}
      </div>

      <div className="mt-8 grid gap-8 lg:grid-cols-[220px_minmax(0,1fr)]">
        <nav
          aria-label="分类目录"
          className="lg:sticky lg:top-[88px] lg:self-start"
        >
          <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
            分类目录
          </h2>
          <ul className="flex gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none] lg:flex-col lg:gap-0.5 lg:overflow-visible lg:pb-0 [&::-webkit-scrollbar]:hidden">
            {groups.map((group) => {
              const count = filters.visibleGroups.find((g) => g.id === group.id)?.items.length ?? 0;
              const hidden = filters.hasActiveFilter && count === 0;
              return (
                <li key={group.id} className="shrink-0">
                  <button
                    type="button"
                    onClick={() => scrollTo(group.id)}
                    className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-sm transition-colors ${
                      activeSection === group.id
                        ? "bg-[var(--bg-subtle)] font-medium text-[var(--text-primary)]"
                        : "text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                    } ${hidden ? "opacity-40" : ""}`}
                  >
                    <span className="truncate">{group.title}</span>
                    <span className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                      {count}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="min-w-0">
          {filters.visibleGroups.length > 0 ? (
            <div className="flex flex-col gap-10">
              {filters.visibleGroups.map((group) => (
                <section
                  key={group.id}
                  id={sectionId(group.id)}
                  aria-labelledby={`${sectionId(group.id)}-title`}
                  className="scroll-mt-24"
                >
                  <div className="mb-4 flex items-baseline justify-between gap-3">
                    <h2
                      id={`${sectionId(group.id)}-title`}
                      className="text-lg font-semibold tracking-tight text-[var(--text-primary)]"
                    >
                      {group.title}
                    </h2>
                    <span className="shrink-0 text-xs text-[var(--text-muted)]">{group.description}</span>
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {group.items.map((item) => (
                      <BookmarkCard key={item.id} item={item} />
                    ))}
                  </div>
                </section>
              ))}
            </div>
          ) : (
            <div className="flex flex-col items-center rounded-2xl border border-dashed border-[var(--border-hairline)] bg-[var(--bg-card)] px-6 py-16 text-center">
              <span className="inline-flex h-14 w-14 items-center justify-center rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--text-muted)]">
                <SearchX className="h-6 w-6" aria-hidden="true" />
              </span>
              <h2 className="mt-4 text-sm font-semibold text-[var(--text-primary)]">没有匹配的站点</h2>
              <p className="mt-1.5 max-w-xs text-xs leading-relaxed text-[var(--text-secondary)]">
                试试更换关键词，或取消部分标签筛选。
              </p>
              <button
                type="button"
                onClick={filters.reset}
                className="mt-5 inline-flex h-9 items-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3.5 text-xs font-medium text-[var(--text-primary)] transition-all hover:border-[var(--border-hover)] active:scale-95"
              >
                清除筛选
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default NavigationPage;
