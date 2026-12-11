import { useCallback, useEffect, useState } from "react";
import {
  DEFAULT_AUTHOR,
  MOCK_BOOKMARK_GROUPS,
  MOCK_FRIEND_LINKS,
  MOCK_MEMOS,
  MOCK_NOW_ITEMS,
  MOCK_TECH_STACK,
  MOCK_TIMELINE,
  MOCK_TOOLS,
  MOCK_USES,
} from "../data/mockData";
import type {
  BookmarkGroup,
  BookmarkItem,
  FriendLink,
  MemoItem,
  MemoReaction,
  NowItem,
  TechStackGroup,
  TimelineEvent,
  ToolItem,
  UsesCategory,
} from "../types/garden";
import type { ReactionEmoji } from "../components/memos/useMemoReactions";

export interface GardenProfileData {
  readonly enableLlmProxy: boolean;
  readonly authorName?: string;
  readonly tagline?: string;
  readonly statusText?: string;
  readonly bio?: string;
  readonly location?: string;
  readonly avatar?: string;
  readonly githubUrl?: string;
  readonly email?: string;
  readonly siteStartDate?: string;
  readonly tools: readonly ToolItem[];
  readonly nowItems: readonly NowItem[];
  readonly techStack: readonly TechStackGroup[];
  readonly uses: readonly UsesCategory[];
  readonly timeline: readonly TimelineEvent[];
  readonly friendLinks: readonly FriendLink[];
}

const DEFAULT_PROFILE_DATA: GardenProfileData = {
  enableLlmProxy: true,
  location: "南京 · 中国",
  tools: MOCK_TOOLS,
  nowItems: MOCK_NOW_ITEMS,
  techStack: MOCK_TECH_STACK,
  uses: MOCK_USES,
  timeline: MOCK_TIMELINE,
  friendLinks: MOCK_FRIEND_LINKS,
};

const VALID_TOOL_CATEGORIES = new Set<ToolItem["category"]>([
  "开发调试",
  "文本处理",
  "效率换算",
  "AI 辅助",
]);

const VALID_INTERACTIVE_IDS = new Set<NonNullable<ToolItem["interactiveId"]>>([
  "json-formatter",
  "llm-health-check",
  "text-diff",
]);

function normalizeReactions(raw: unknown): readonly MemoReaction[] {
  const counts = new Map<ReactionEmoji, number>([
    ["👍", 0],
    ["💡", 0],
    ["🔥", 0],
  ]);
  if (Array.isArray(raw)) {
    for (const entry of raw) {
      if (entry && typeof entry === "object") {
        const emoji = (entry as { emoji?: unknown }).emoji;
        const count = Number((entry as { count?: unknown }).count ?? 0);
        if (emoji === "👍" || emoji === "💡" || emoji === "🔥") {
          counts.set(emoji, Number.isFinite(count) ? count : 0);
        }
      }
    }
  }
  return Array.from(counts.entries()).map(([emoji, count]) => ({ emoji, count }));
}

function normalizeMemo(raw: unknown): MemoItem | null {
  if (!raw || typeof raw !== "object") {
    return null;
  }
  const item = raw as Record<string, unknown>;
  const id = typeof item.id === "string" ? item.id.trim() : "";
  const content = typeof item.content === "string" ? item.content : "";
  if (!id || !content) {
    return null;
  }
  return {
    id,
    displayId:
      typeof item.displayId === "string" && item.displayId.trim()
        ? item.displayId.trim()
        : undefined,
    content,
    tags: Array.isArray(item.tags)
      ? item.tags.filter((tag): tag is string => typeof tag === "string" && tag.trim().length > 0)
      : [],
    createdAt: typeof item.createdAt === "string" ? item.createdAt : "",
    device: typeof item.device === "string" && item.device ? item.device : "Web",
    location: typeof item.location === "string" && item.location ? item.location : "",
    images: Array.isArray(item.images)
      ? item.images.filter((src): src is string => typeof src === "string" && src.trim().length > 0)
      : [],
    reactions: normalizeReactions(item.reactions),
  };
}

function normalizeBookmarkGroup(raw: unknown): BookmarkGroup | null {
  if (!raw || typeof raw !== "object") {
    return null;
  }
  const group = raw as Record<string, unknown>;
  const id = typeof group.id === "string" ? group.id.trim() : "";
  const title = typeof group.title === "string" ? group.title.trim() : "";
  if (!id || !title) {
    return null;
  }
  const rawItems = Array.isArray(group.items) ? group.items : [];
  const items: BookmarkItem[] = rawItems
    .map((entry): BookmarkItem | null => {
      if (!entry || typeof entry !== "object") return null;
      const bm = entry as Record<string, unknown>;
      const bmId = typeof bm.id === "string" ? bm.id : "";
      const name = typeof bm.name === "string" ? bm.name : "";
      const url = typeof bm.url === "string" ? bm.url : "";
      if (!bmId || !name || !url) return null;
      return {
        id: bmId,
        name,
        url,
        comment: typeof bm.comment === "string" ? bm.comment : "",
        tags: Array.isArray(bm.tags)
          ? bm.tags.filter((t): t is string => typeof t === "string" && t.trim().length > 0)
          : [],
        faviconUrl: typeof bm.faviconUrl === "string" && bm.faviconUrl ? bm.faviconUrl : undefined,
      };
    })
    .filter((entry): entry is BookmarkItem => entry !== null);

  return {
    id,
    title,
    description: typeof group.description === "string" ? group.description : "",
    items,
  };
}

function normalizeTools(raw: unknown): readonly ToolItem[] | null {
  if (!Array.isArray(raw)) {
    return null;
  }
  return raw
    .map((entry): ToolItem | null => {
      if (!entry || typeof entry !== "object") return null;
      const t = entry as Record<string, unknown>;
      const id = typeof t.id === "string" ? t.id.trim() : "";
      const name = typeof t.name === "string" ? t.name.trim() : "";
      if (!id || !name) return null;
      const category = VALID_TOOL_CATEGORIES.has(t.category as ToolItem["category"])
        ? (t.category as ToolItem["category"])
        : "开发调试";
      const interactiveId = VALID_INTERACTIVE_IDS.has(
        t.interactiveId as NonNullable<ToolItem["interactiveId"]>,
      )
        ? (t.interactiveId as NonNullable<ToolItem["interactiveId"]>)
        : undefined;
      return {
        id,
        name,
        description: typeof t.description === "string" ? t.description : "",
        category,
        iconName: typeof t.iconName === "string" && t.iconName ? t.iconName : "Wrench",
        interactiveId,
        badge: typeof t.badge === "string" && t.badge ? t.badge : undefined,
      };
    })
    .filter((entry): entry is ToolItem => entry !== null);
}

export function useGardenData() {
  const [memos, setMemos] = useState<readonly MemoItem[]>(MOCK_MEMOS);
  const [bookmarkGroups, setBookmarkGroups] =
    useState<readonly BookmarkGroup[]>(MOCK_BOOKMARK_GROUPS);
  const [profile, setProfile] = useState<GardenProfileData>(DEFAULT_PROFILE_DATA);
  const [liveMemos, setLiveMemos] = useState(false);

  useEffect(() => {
    const controller = new AbortController();

    async function loadGarden() {
      const [memosRes, bookmarksRes, profileRes] = await Promise.allSettled([
        fetch("/apis/api.garden.halo.run/v1alpha1/memos", {
          headers: { Accept: "application/json" },
          signal: controller.signal,
        }),
        fetch("/apis/api.garden.halo.run/v1alpha1/bookmarks", {
          headers: { Accept: "application/json" },
          signal: controller.signal,
        }),
        fetch("/apis/api.garden.halo.run/v1alpha1/profile", {
          headers: { Accept: "application/json" },
          signal: controller.signal,
        }),
      ]);

      if (controller.signal.aborted) {
        return;
      }

      if (memosRes.status === "fulfilled" && memosRes.value.ok) {
        try {
          const payload = (await memosRes.value.json()) as { items?: unknown };
          if (Array.isArray(payload.items)) {
            setMemos(
              payload.items
                .map(normalizeMemo)
                .filter((item): item is MemoItem => item !== null),
            );
            setLiveMemos(true);
          }
        } catch {
          // Keep fallback mock memos
        }
      }

      if (bookmarksRes.status === "fulfilled" && bookmarksRes.value.ok) {
        try {
          const payload = (await bookmarksRes.value.json()) as { groups?: unknown };
          if (Array.isArray(payload.groups)) {
            setBookmarkGroups(
              payload.groups
                .map(normalizeBookmarkGroup)
                .filter((group): group is BookmarkGroup => group !== null),
            );
          }
        } catch {
          // Keep fallback mock bookmark groups
        }
      }

      if (profileRes.status === "fulfilled" && profileRes.value.ok) {
        try {
          const raw = (await profileRes.value.json()) as Record<string, unknown>;
          const parsedTools = normalizeTools(raw.tools);
          setProfile({
            enableLlmProxy: raw.enableLlmProxy !== false,
            authorName:
              typeof raw.authorName === "string" && raw.authorName.trim()
                ? raw.authorName.trim()
                : DEFAULT_AUTHOR.name,
            tagline:
              typeof raw.tagline === "string" && raw.tagline.trim()
                ? raw.tagline.trim()
                : DEFAULT_AUTHOR.tagline,
            statusText:
              typeof raw.statusText === "string" && raw.statusText.trim()
                ? raw.statusText.trim()
                : DEFAULT_AUTHOR.statusText,
            bio: typeof raw.bio === "string" ? raw.bio.trim() : undefined,
            location:
              typeof raw.location === "string" && raw.location.trim()
                ? raw.location.trim()
                : DEFAULT_PROFILE_DATA.location,
            avatar: typeof raw.avatar === "string" ? raw.avatar.trim() : undefined,
            githubUrl:
              typeof raw.githubUrl === "string" && raw.githubUrl.trim()
                ? raw.githubUrl.trim()
                : DEFAULT_AUTHOR.githubUrl,
            email:
              typeof raw.email === "string" && raw.email.trim()
                ? raw.email.trim()
                : DEFAULT_AUTHOR.email,
            siteStartDate:
              typeof raw.siteStartDate === "string" && raw.siteStartDate.trim()
                ? raw.siteStartDate.trim()
                : DEFAULT_AUTHOR.siteStartDate,
            tools: parsedTools && parsedTools.length > 0 ? parsedTools : MOCK_TOOLS,
            nowItems: Array.isArray(raw.nowItems)
              ? (raw.nowItems as NowItem[])
              : MOCK_NOW_ITEMS,
            techStack: Array.isArray(raw.techStack)
              ? (raw.techStack as TechStackGroup[])
              : MOCK_TECH_STACK,
            uses: Array.isArray(raw.uses)
              ? (raw.uses as UsesCategory[])
              : MOCK_USES,
            timeline: Array.isArray(raw.timeline)
              ? (raw.timeline as TimelineEvent[])
              : MOCK_TIMELINE,
            friendLinks: Array.isArray(raw.friendLinks)
              ? (raw.friendLinks as FriendLink[])
              : MOCK_FRIEND_LINKS,
          });
        } catch {
          // Keep fallback mock profile
        }
      }
    }

    void loadGarden();
    return () => controller.abort();
  }, []);

  const reactToMemo = useCallback(
    async (
      memoId: string,
      emoji: ReactionEmoji,
      delta: 1 | -1 = 1,
    ): Promise<boolean> => {
      try {
        const response = await fetch(
          `/apis/api.garden.halo.run/v1alpha1/memos/${encodeURIComponent(memoId)}/reactions`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Accept: "application/json",
            },
            body: JSON.stringify({ emoji, delta }),
          },
        );
        if (!response.ok) {
          return false;
        }
        const updated = normalizeMemo(await response.json());
        if (!updated) {
          return false;
        }
        setMemos((prev) => prev.map((item) => (item.id === memoId ? updated : item)));
        setLiveMemos(true);
        return true;
      } catch {
        return false;
      }
    },
    [],
  );

  return {
    memos,
    bookmarkGroups,
    profile,
    liveMemos,
    reactToMemo,
  };
}
