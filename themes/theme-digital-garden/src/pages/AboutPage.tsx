import { useEffect, useState } from "react";
import { Github, MapPin, Signal } from "lucide-react";
import { BentoCard } from "../components/common/BentoCard";
import { MarkdownRenderer } from "../components/common/MarkdownRenderer";
import { ContactCard } from "../components/about/ContactCard";
import { TechStackList } from "../components/about/TechStackList";
import { TimelineList } from "../components/about/TimelineList";
import { UsesAccordion } from "../components/about/UsesAccordion";
import {
  AUTHOR_AVATAR_SVG,
  MOCK_FRIEND_LINKS,
  MOCK_NOW_ITEMS,
  MOCK_TECH_STACK,
  MOCK_TIMELINE,
  MOCK_USES,
} from "../data/mockData";

import type {
  FriendLink,
  NowItem,
  SinglePageItem,
  TechStackGroup,
  TimelineEvent,
  UsesCategory,
} from "../types/garden";

export interface AboutPageProps {
  readonly email: string;
  readonly githubUrl: string;
  readonly authorName: string;
  readonly tagline: string;
  readonly statusText: string;
  readonly bio?: string;
  readonly location?: string;
  readonly avatar?: string;
  readonly nowItems?: readonly NowItem[];
  readonly techStack?: readonly TechStackGroup[];
  readonly uses?: readonly UsesCategory[];
  readonly timeline?: readonly TimelineEvent[];
  readonly friendLinks?: readonly FriendLink[];
  readonly customPage?: SinglePageItem;
  readonly onOpenImage?: (src: string) => void;
  readonly onShowToast: (msg: string) => void;
}

const STATUS_STYLE: Record<string, string> = {
  进行中: "border-[var(--accent)]/40 bg-[var(--accent)]/10 text-[var(--accent)]",
  刚起步: "border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]",
  持续中: "border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]",
};

function DEFAULT_ABOUT_BIO(authorName: string): string {
  return [
    `你好，我是${authorName.split(" · ")[0]}。白天在南京写 Java 和 TypeScript，晚上在自家阳台上的`,
    "k3s 集群里折腾各种自部署服务。我相信好的软件来自对细节的克制：少一层抽象，多一条测试；",
    "少一个依赖，多一段文档。这座数字花园用来记录那些值得被反复阅读的思考，以及一些不值得写成文章、但舍不得忘掉的日常。",
  ].join(" ");
}

interface SectionTitleProps {
  readonly children: React.ReactNode;
}

function meaningfulPageText(page?: SinglePageItem): boolean {
  if (!page) {
    return false;
  }
  const html = page.contentHtml ?? "";
  if (html.includes("这是一个自定义页面，你可以在后台的")) {
    return false;
  }
  const text = (html || page.contentMarkdown || "")
    .replace(/<[^>]+>/g, " ")
    .replace(/[#>*_`[\]()]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return text.length >= 8;
}

function SectionTitle({ children }: SectionTitleProps) {
  return (
    <h2 className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
      {children}
    </h2>
  );
}

export function AboutPage({
  email,
  githubUrl,
  authorName,
  tagline,
  statusText,
  bio,
  location = "南京 · 中国",
  avatar,
  nowItems = MOCK_NOW_ITEMS,
  techStack = MOCK_TECH_STACK,
  uses = MOCK_USES,
  timeline = MOCK_TIMELINE,
  friendLinks = MOCK_FRIEND_LINKS,
  customPage,
  onOpenImage,
  onShowToast,
}: AboutPageProps) {
  const resolvedBio = bio !== undefined ? bio : DEFAULT_ABOUT_BIO(authorName);
  const [hydratedCustomPage, setHydratedCustomPage] = useState<SinglePageItem | null>(null);
  const page = hydratedCustomPage?.slug === customPage?.slug
    ? hydratedCustomPage
    : customPage;
  const customPageMarkdown =
    page?.contentHtml?.trim() ? undefined : page?.contentMarkdown;
  const customPageHtml =
    page?.contentHtml?.trim() ||
    (customPageMarkdown?.trim().startsWith("<") ||
    /^\s*\{\s*"type"\s*:\s*"doc"/.test(customPageMarkdown ?? "")
      ? customPageMarkdown
      : undefined);
  const showCustomPage = meaningfulPageText(page ?? undefined);

  useEffect(() => {
    if (
      !customPage ||
      customPage.contentHtml?.trim() ||
      customPage.contentMarkdown?.trim() ||
      !customPage.id
    ) {
      setHydratedCustomPage(null);
      return;
    }
    const controller = new AbortController();
    fetch(
      `/apis/api.content.halo.run/v1alpha1/singlepages/${encodeURIComponent(customPage.id)}`,
      { signal: controller.signal, headers: { Accept: "application/json" } },
    )
      .then((response) => {
        if (!response.ok) {
          throw new Error(`About single page request failed with ${response.status}`);
        }
        return response.json() as Promise<{
          readonly content?: { readonly raw?: string; readonly content?: string; readonly html?: string };
        }>;
      })
      .then((data) => {
        const contentHtml = data.content?.content ?? data.content?.html ?? "";
        const contentMarkdown = data.content?.raw ?? "";
        if (contentHtml || contentMarkdown) {
          setHydratedCustomPage({ ...customPage, contentHtml, contentMarkdown });
        }
      })
      .catch((error: unknown) => {
        if (!(error instanceof DOMException && error.name === "AbortError")) {
          setHydratedCustomPage(null);
        }
      });
    return () => controller.abort();
  }, [customPage]);

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-6">
        {/* Intro & ethos */}
        <BentoCard className="p-6 md:col-span-4">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
            <img
              src={avatar || AUTHOR_AVATAR_SVG}
              alt={`${authorName} 的头像`}
              width={72}
              height={72}
              onError={(event) => {
                if (event.currentTarget.src !== AUTHOR_AVATAR_SVG) {
                  event.currentTarget.src = AUTHOR_AVATAR_SVG;
                }
              }}
              className="h-[72px] w-[72px] shrink-0 rounded-2xl border border-[var(--border-hairline)] object-cover"
            />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
                  {authorName}
                </h1>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--accent)]/40 bg-[var(--accent)]/10 px-2.5 py-0.5 text-[11px] text-[var(--accent)]">
                  <span className="relative flex h-1.5 w-1.5">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[var(--accent)] opacity-60" />
                    <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-[var(--accent)]" />
                  </span>
                  {statusText}
                </span>
              </div>
              <p className="mt-2 text-sm font-medium text-[var(--text-primary)]">{tagline}</p>
              {resolvedBio.trim() ? (
                <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-[var(--text-secondary)]">
                  {resolvedBio}
                </p>
              ) : null}
              <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-[var(--text-muted)]">
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3 w-3" aria-hidden="true" />
                  {location}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Github className="h-3 w-3" aria-hidden="true" />
                  <a
                    href={githubUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:text-[var(--text-primary)]"
                  >
                    {githubUrl.replace(/^https?:\/\//, "")}
                  </a>
                </span>
                <span className="inline-flex items-center gap-1">
                  <Signal className="h-3 w-3" aria-hidden="true" />
                  <a
                    href={`mailto:${email}`}
                    className="font-mono hover:text-[var(--text-primary)]"
                  >
                    {email}
                  </a>
                </span>
              </div>
            </div>
          </div>
        </BentoCard>

        {/* Timeline */}
        <BentoCard className="p-6 md:col-span-2">
          <SectionTitle>时间线</SectionTitle>
          <div className="mt-4">
            <TimelineList events={timeline} />
          </div>
        </BentoCard>

        {/* Now */}
        <BentoCard className="p-6 md:col-span-3">
          <SectionTitle>现在</SectionTitle>
          <ul className="mt-4 flex flex-col gap-4">
            {nowItems.map((item) => (
              <li key={item.label}>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[11px] font-medium text-[var(--text-muted)]">{item.label}</span>
                  <span
                    className={`rounded-full border px-2 py-0.5 text-[10px] ${
                      STATUS_STYLE[item.status] ?? STATUS_STYLE["持续中"]
                    }`}
                  >
                    {item.status}
                  </span>
                </div>
                <p className="mt-1 text-sm text-[var(--text-primary)]">{item.title}</p>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                  <div
                    className="h-full rounded-full bg-[var(--accent)] transition-[width] duration-500 ease-out"
                    style={{ width: `${Math.max(4, Math.min(100, item.progress))}%` }}
                    role="progressbar"
                    aria-valuenow={item.progress}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label={item.title}
                  />
                </div>
                <span className="mt-1 block font-mono text-[10px] tabular-nums text-[var(--text-muted)]">
                  {item.progress}%
                </span>
              </li>
            ))}
          </ul>
        </BentoCard>

        {/* Tech Stack */}
        <BentoCard className="p-6 md:col-span-3">
          <SectionTitle>技术栈</SectionTitle>
          <p className="mt-1 text-[11px] text-[var(--text-muted)]">悬停查看熟练度与备注</p>
          <div className="mt-4">
            <TechStackList groups={techStack} />
          </div>
        </BentoCard>

        {/* Uses accordion */}
        <BentoCard className="p-6 md:col-span-3">
          <SectionTitle>装备与日常</SectionTitle>
          <div className="mt-4">
            <UsesAccordion categories={uses} />
          </div>
        </BentoCard>

        {/* Contact & friends */}
        <BentoCard className="p-6 md:col-span-3">
          <ContactCard
            email={email}
            githubUrl={githubUrl}
            friends={friendLinks}
            onShowToast={onShowToast}
          />
        </BentoCard>

        {showCustomPage && page && (
          <BentoCard className="p-6 md:col-span-6">
            <SectionTitle>{page.title || "补充说明"}</SectionTitle>
            {page.summary && (
              <p className="mt-2 text-sm leading-6 text-[var(--text-secondary)]">
                {page.summary}
              </p>
            )}
            <div className="mt-5">
              <MarkdownRenderer
                markdown={customPageMarkdown}
                html={customPageHtml}
                onShowToast={onShowToast}
                onImageClick={onOpenImage ?? (() => undefined)}
              />
            </div>
          </BentoCard>
        )}
      </div>
    </div>
  );
}

export default AboutPage;
