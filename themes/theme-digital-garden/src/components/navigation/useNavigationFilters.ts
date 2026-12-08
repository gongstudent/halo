import { useCallback, useMemo, useState } from "react";
import type { BookmarkGroup, BookmarkItem } from "../../types/garden";

export interface NavigationFilters {
  readonly query: string;
  readonly setQuery: (value: string) => void;
  readonly activeTags: readonly string[];
  readonly toggleTag: (tag: string) => void;
  readonly reset: () => void;
  readonly hasActiveFilter: boolean;
  readonly visibleGroups: readonly BookmarkGroup[];
  readonly allTags: readonly string[];
  readonly totalVisible: number;
}

/** Keyword + tag filtering for the navigation page; empty groups are dropped. */
export function useNavigationFilters(groups: readonly BookmarkGroup[]): NavigationFilters {
  const [query, setQuery] = useState("");
  const [activeTags, setActiveTags] = useState<readonly string[]>([]);

  const allTags = useMemo(() => {
    const counts = new Map<string, number>();
    for (const group of groups) {
      for (const item of group.items) {
        for (const tag of item.tags) {
          counts.set(tag, (counts.get(tag) ?? 0) + 1);
        }
      }
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([tag]) => tag);
  }, [groups]);

  const toggleTag = useCallback((tag: string) => {
    setActiveTags((current) =>
      current.includes(tag) ? current.filter((item) => item !== tag) : [...current, tag],
    );
  }, []);

  const reset = useCallback(() => {
    setQuery("");
    setActiveTags([]);
  }, []);

  const hasActiveFilter = query.trim().length > 0 || activeTags.length > 0;

  const visibleGroups = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const matches = (item: BookmarkItem): boolean => {
      const tagOk = activeTags.every((tag) => item.tags.includes(tag));
      if (!tagOk) {
        return false;
      }
      if (!needle) {
        return true;
      }
      return (
        item.name.toLowerCase().includes(needle) ||
        item.comment.toLowerCase().includes(needle) ||
        item.url.toLowerCase().includes(needle) ||
        item.tags.some((tag) => tag.toLowerCase().includes(needle))
      );
    };
    return groups
      .map((group) => ({ ...group, items: group.items.filter(matches) }))
      .filter((group) => group.items.length > 0);
  }, [groups, query, activeTags]);

  const totalVisible = visibleGroups.reduce((sum, group) => sum + group.items.length, 0);

  return {
    query,
    setQuery,
    activeTags,
    toggleTag,
    reset,
    hasActiveFilter,
    visibleGroups,
    allTags,
    totalVisible,
  };
}

export default useNavigationFilters;
