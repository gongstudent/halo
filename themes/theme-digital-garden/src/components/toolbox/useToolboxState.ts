import { useCallback, useMemo, useState } from "react";
import type { ToolItem } from "../../types/garden";
import { useLocalStorage } from "../../hooks/useLocalStorage";

export type ToolCategoryFilter =
  | "全部"
  | "开发调试"
  | "文本处理"
  | "效率换算"
  | "AI 辅助";

const STARRED_KEY = "garden:toolbox:starred";

/**
 * Encapsulates toolbox filtering + starred persistence so the page stays a
 * thin layout. Starred tools are sorted to the top, then by original order.
 */
export function useToolboxState(tools: readonly ToolItem[]) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<ToolCategoryFilter>("全部");
  const [starred, setStarred] = useLocalStorage<readonly string[]>(STARRED_KEY, []);

  const isStarred = useCallback((id: string) => starred.includes(id), [starred]);

  const toggleStar = useCallback(
    (id: string): boolean => {
      const wasStarred = starred.includes(id);
      setStarred((prev) => {
        const exists = prev.includes(id);
        return exists ? prev.filter((item) => item !== id) : [...prev, id];
      });
      return !wasStarred;
    },
    [setStarred, starred],
  );

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const filtered = tools.filter((tool) => {
      const inCategory = category === "全部" || tool.category === category;
      const inQuery =
        needle.length === 0 ||
        tool.name.toLowerCase().includes(needle) ||
        tool.description.toLowerCase().includes(needle) ||
        tool.category.toLowerCase().includes(needle);
      return inCategory && inQuery;
    });
    return [...filtered].sort((a, b) => {
      const aStar = isStarred(a.id) ? 0 : 1;
      const bStar = isStarred(b.id) ? 0 : 1;
      return aStar - bStar;
    });
  }, [tools, query, category, isStarred]);

  const hasActiveFilter = query.trim().length > 0 || category !== "全部";

  const reset = useCallback((): void => {
    setQuery("");
    setCategory("全部");
  }, []);

  return {
    query,
    setQuery,
    category,
    setCategory,
    starred,
    isStarred,
    toggleStar,
    visible,
    hasActiveFilter,
    reset,
  };
}

export default useToolboxState;
