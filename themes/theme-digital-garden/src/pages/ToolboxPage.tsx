import { useCallback, useEffect, useMemo, useState } from "react";
import { Search, SearchX, ShieldCheck, Star } from "lucide-react";
import type { ToolItem } from "../types/garden";
import { MOCK_TOOLS, TOOL_CATEGORIES } from "../data/mockData";
import { ToolCard } from "../components/toolbox/ToolCard";
import { ToolWorkspaceModal } from "../components/toolbox/ToolWorkspaceModal";
import { useToolboxState } from "../components/toolbox/useToolboxState";

export interface ToolboxPageProps {
  readonly tools?: readonly ToolItem[];
  readonly onShowToast: (msg: string) => void;
  readonly initialToolId?: string;
  readonly enableLlmProxy?: boolean;
}

export function ToolboxPage({
  tools = MOCK_TOOLS,
  onShowToast,
  initialToolId,
  enableLlmProxy = true,
}: ToolboxPageProps) {
  const state = useToolboxState(tools);
  // Deep link: `#/toolbox?t=json-formatter` (or the initialToolId prop) opens a tool
  // directly on the first render instead of mounting the page twice.
  const [activeTool, setActiveTool] = useState<ToolItem | null>(() => {
    if (!initialToolId) {
      return null;
    }
    return tools.find((tool) => tool.id === initialToolId) ?? null;
  });

  useEffect(() => {
    if (!initialToolId) {
      return;
    }
    const match = tools.find((tool) => tool.id === initialToolId);
    if (match) {
      setActiveTool(match);
    }
  }, [initialToolId, tools]);

  const starredCount = useMemo(
    () => tools.filter((tool) => state.isStarred(tool.id)).length,
    [state, tools],
  );

  const visibleCategories = useMemo(() => {
    const presentCategories = new Set(tools.map((tool) => tool.category));
    return TOOL_CATEGORIES.filter(
      (item) => item === "全部" || presentCategories.has(item),
    );
  }, [tools]);

  const handleToggleStar = useCallback(
    (tool: ToolItem) => {
      const nowStarred = state.toggleStar(tool.id);
      onShowToast(nowStarred ? `已收藏「${tool.name}」` : `已取消收藏「${tool.name}」`);
    },
    [state, onShowToast],
  );

  const closeModal = useCallback(() => {
    setActiveTool(null);
    // Drop the deep-link query so a later close never re-opens the tool.
    const { hash } = window.location;
    if (hash.includes("?")) {
      window.history.replaceState(null, "", "#/toolbox");
    }
  }, []);

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)] sm:text-3xl">
            工具箱
          </h1>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-[var(--text-secondary)]">
            开发者日常会用到的迷你工具。全部在浏览器本地运行，刷新页面也不会丢失收藏。
          </p>
        </div>
        <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-[var(--accent)]/30 bg-[var(--accent)]/10 px-3 py-1.5 text-xs font-medium text-[var(--accent)]">
          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
          本地纯前端处理 · 零数据上传
        </span>
      </header>

      <div className="sticky top-[72px] z-30 -mx-4 mt-6 border-y border-[var(--border-hairline)] bg-[var(--bg-canvas)]/95 px-4 py-3 sm:mx-0 sm:rounded-2xl sm:border sm:px-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <label className="relative block w-full lg:max-w-md">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={state.query}
              onChange={(event) => state.setQuery(event.target.value)}
              placeholder="搜索工具名称或用途，例如「时间戳」"
              aria-label="搜索工具"
              className="h-10 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] pr-9 pl-9 text-sm text-[var(--text-primary)] outline-none transition-colors placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] [&::-webkit-search-cancel-button]:hidden"
            />
            {state.query && (
              <span className="absolute top-1/2 right-3 -translate-y-1/2 font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                {state.visible.length}
              </span>
            )}
          </label>

          <div
            role="tablist"
            aria-label="工具分类"
            className="flex gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none] lg:pb-0 [&::-webkit-scrollbar]:hidden"
          >
            {visibleCategories.map((item) => {
              const active = state.category === item;
              return (
                <button
                  key={item}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => state.setCategory(item)}
                  className={`h-8 shrink-0 rounded-full border px-3 text-xs font-medium transition-[transform,border-color,background-color,color] duration-150 active:scale-95 ${
                    active
                      ? "border-[var(--accent)] bg-[var(--accent)] text-white"
                      : "border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:border-[var(--border-hover)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {item}
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-2.5 flex items-center justify-between text-[11px] text-[var(--text-muted)]">
          <span className="font-mono tabular-nums">
            共 {state.visible.length} 个工具
            {state.hasActiveFilter && "（已筛选）"}
          </span>
          <span className="inline-flex items-center gap-1 font-mono tabular-nums">
            <Star className="h-3 w-3 text-[var(--accent)]" aria-hidden="true" />
            {starredCount} 已收藏
          </span>
        </div>
      </div>

      {state.visible.length > 0 ? (
        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {state.visible.map((tool) => (
            <ToolCard
              key={tool.id}
              tool={tool}
              starred={state.isStarred(tool.id)}
              onOpen={setActiveTool}
              onToggleStar={handleToggleStar}
            />
          ))}
        </div>
      ) : (
        <div className="mt-10 flex flex-col items-center rounded-2xl border border-dashed border-[var(--border-hairline)] bg-[var(--bg-card)] px-6 py-16 text-center">
          <span className="inline-flex h-14 w-14 items-center justify-center rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--text-muted)]">
            <SearchX className="h-6 w-6" aria-hidden="true" />
          </span>
          <h2 className="mt-4 text-sm font-semibold text-[var(--text-primary)]">没有找到匹配的工具</h2>
          <p className="mt-1.5 max-w-xs text-xs leading-relaxed text-[var(--text-secondary)]">
            换一个关键词试试，或者清除筛选查看全部工具。
          </p>
          <button
            type="button"
            onClick={state.reset}
            className="mt-5 inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3.5 text-xs font-medium text-[var(--text-primary)] transition-[transform,border-color,background-color,color] duration-150 hover:border-[var(--border-hover)] active:scale-95"
          >
            清除筛选
          </button>
        </div>
      )}

      <ToolWorkspaceModal
        tool={activeTool}
        onClose={closeModal}
        onNotify={onShowToast}
        enableLlmProxy={enableLlmProxy}
      />
    </div>
  );
}

export default ToolboxPage;
