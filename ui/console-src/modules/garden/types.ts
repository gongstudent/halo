export type MemoReactionEmoji = "👍" | "💡" | "🔥";

export interface ToolItem {
  id: string;
  name: string;
  description: string;
  category: string;
  iconName: string;
  interactiveId?:
    | "json-formatter"
    | "timestamp-converter"
    | "prompt-builder"
    | "base64-codec";
  badge?: string;
}

export interface NowItem {
  label: string;
  title: string;
  status: string;
  progress: number;
}

export interface TechStackGroup {
  title: string;
  items: Array<{
    name: string;
    note: string;
  }>;
}

export interface UsesCategory {
  id: string;
  title: string;
  items: Array<{
    name: string;
    spec: string;
  }>;
}

export interface TimelineEvent {
  year: string;
  title: string;
  description: string;
}

export interface FriendLink {
  name: string;
  url: string;
  bio: string;
}

export interface GardenProfileSpec {
  showMemoId?: boolean;
  authorName: string;
  tagline: string;
  statusText: string;
  location: string;
  avatar: string;
  githubUrl: string;
  email: string;
  siteStartDate: string;
  tools: ToolItem[];
  nowItems: NowItem[];
  techStack: TechStackGroup[];
  uses: UsesCategory[];
  timeline: TimelineEvent[];
  friendLinks: FriendLink[];
}

export interface GardenMemoSpec {
  content: string;
  tags: string[];
  device: string;
  location: string;
  images: string[];
  publishedAt?: string;
  thumbsUp: number;
  idea: number;
  fire: number;
}

export interface GardenBookmarkSpec {
  groupId: string;
  groupTitle: string;
  groupDescription: string;
  groupOrder: number;
  name: string;
  url: string;
  comment: string;
  tags: string[];
  faviconUrl: string;
  order: number;
}

export interface GardenMetadata {
  name?: string;
  generateName?: string;
  version?: number;
  creationTimestamp?: string;
  deletionTimestamp?: string;
}

export interface GardenExtension<TSpec> {
  apiVersion?: string;
  kind?: string;
  metadata: GardenMetadata;
  spec: TSpec;
}

export type GardenMemo = GardenExtension<GardenMemoSpec>;
export type GardenBookmark = GardenExtension<GardenBookmarkSpec>;
export type GardenProfile = GardenExtension<GardenProfileSpec>;

export interface GardenMemoList {
  items: GardenMemo[];
  total: number;
}

export interface GardenBookmarkList {
  items: GardenBookmark[];
  total: number;
}

export function emptyMemo(): GardenMemo {
  return {
    apiVersion: "garden.halo.run/v1alpha1",
    kind: "GardenMemo",
    metadata: { generateName: "garden-memo-" },
    spec: {
      content: "",
      tags: [],
      device: "",
      location: "",
      images: [],
      thumbsUp: 0,
      idea: 0,
      fire: 0,
    },
  };
}

export function emptyBookmark(): GardenBookmark {
  return {
    apiVersion: "garden.halo.run/v1alpha1",
    kind: "GardenBookmark",
    metadata: { generateName: "garden-bookmark-" },
    spec: {
      groupId: "",
      groupTitle: "",
      groupDescription: "",
      groupOrder: 1,
      name: "",
      url: "",
      comment: "",
      tags: [],
      faviconUrl: "",
      order: 1,
    },
  };
}

export function emptyProfile(): GardenProfile {
  return {
    apiVersion: "garden.halo.run/v1alpha1",
    kind: "GardenProfile",
    metadata: { name: "default" },
    spec: {
      authorName: "",
      tagline: "",
      statusText: "",
      location: "",
      avatar: "",
      githubUrl: "",
      email: "",
      siteStartDate: "",
      showMemoId: false,
      tools: [],
      nowItems: [],
      techStack: [],
      uses: [],
      timeline: [],
      friendLinks: [],
    },
  };
}
