export type RouteView =
  | "home"
  | "articles"
  | "article"
  | "page"
  | "toolbox"
  | "memos"
  | "navigation"
  | "about";

export type ThemeMode = "light" | "dark" | "system";

export interface HaloInitialContext {
  readonly routeHint: RouteView;
  readonly slug?: string;
  readonly siteTitle: string;
  readonly siteSubtitle: string;
  readonly siteLogo?: string;
  readonly authorName: string;
  readonly tagline: string;
  readonly statusText: string;
  readonly bio?: string;
  readonly avatar?: string;
  readonly githubUrl: string;
  readonly email: string;
  readonly siteStartDate: string;
  readonly defaultTheme: ThemeMode;
  readonly categoryFilter?: string;
  readonly tagFilter?: string;
  readonly activePost?: ArticleItem;
  readonly activeSinglePage?: SinglePageItem;
}

/** Optional server-provided appearance/policy switches for the garden UI. */
export interface GardenProfile {
  readonly enableLlmProxy?: boolean;
}

export interface ArticleItem {
  readonly id: string;
  readonly slug: string;
  readonly title: string;
  readonly summary: string;
  readonly cover?: string;
  readonly category: "技术实战" | "架构思考" | "折腾笔记" | string;
  readonly tags: readonly string[];
  readonly publishedAt: string; // YYYY-MM-DD
  readonly publishedTime?: string; // Full Halo publish timestamp for stable ordering
  readonly readMinutes: number;
  readonly featured?: boolean;
  readonly contentMarkdown?: string;
  readonly contentHtml?: string;
  readonly source: "halo" | "garden";
  readonly permalink?: string;
  readonly visitCount?: number;
  readonly upvoteCount?: number;
  readonly commentCount?: number;
  readonly allowComment?: boolean;
}

export interface SinglePageItem {
  readonly id: string;
  readonly slug: string;
  readonly title: string;
  readonly summary: string;
  readonly publishedAt: string;
  readonly publishedTime?: string;
  readonly readMinutes: number;
  readonly contentMarkdown?: string;
  readonly contentHtml?: string;
  readonly permalink?: string;
}

export interface ToolItem {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly category: "开发调试" | "文本处理" | "效率换算" | "AI 辅助";
  readonly iconName: string;
  readonly interactiveId?: "json-formatter" | "llm-health-check" | "text-diff";
  readonly badge?: string;
}

export interface MemoReaction {
  readonly emoji: "👍" | "💡" | "🔥";
  readonly count: number;
}

export interface MemoItem {
  readonly id: string;
  readonly displayId?: string;
  readonly content: string;
  readonly tags: readonly string[];
  readonly createdAt: string; // YYYY-MM-DD HH:mm
  readonly device: string;
  readonly location: string;
  readonly images?: readonly string[];
  readonly reactions: readonly MemoReaction[];
}

export interface BookmarkItem {
  readonly id: string;
  readonly name: string;
  readonly url: string;
  readonly comment: string;
  readonly tags: readonly string[];
  readonly faviconUrl?: string;
}

export interface BookmarkGroup {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly items: readonly BookmarkItem[];
}

export interface NowItem {
  readonly label: string;
  readonly title: string;
  readonly status: string;
  readonly progress: number;
}

export interface TechStackGroup {
  readonly title: string;
  readonly items: readonly {
    readonly name: string;
    readonly note: string;
  }[];
}

export interface UsesCategory {
  readonly id: string;
  readonly title: string;
  readonly items: readonly {
    readonly name: string;
    readonly spec: string;
  }[];
}

export interface TimelineEvent {
  readonly year: string;
  readonly title: string;
  readonly description: string;
}

export interface FriendLink {
  readonly name: string;
  readonly url: string;
  readonly bio: string;
}

export interface ToastMessage {
  readonly id: string;
  readonly text: string;
}

export interface HeatmapDay {
  readonly date: string; // YYYY-MM-DD
  readonly count: number;
  readonly articles: number;
  readonly memos: number;
}
